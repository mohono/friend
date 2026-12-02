import { FileText, FolderOpen, Notebook, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { SkeletonList } from '../../../components/ui/SkeletonList';
import { useApp } from '../../../app/providers/AppProvider';
import { useFormatter } from '../../../lib/use-formatter';
import { errorMessage } from '../../../lib/errors';
import { NoteCard } from '../components/NoteCard';
import { useFolderMutations, useFolders, useNotes, useTogglePin } from '../hooks';
export function NotesPage() {
  const navigate = useNavigate();
  const { space } = useApp();
  const format = useFormatter();
  const [params, setParams] = useSearchParams();
  const [term, setTerm] = useState(params.get('q') ?? '');
  const folderId = params.get('folder') === null ? undefined : parseFolder(params.get('folder'));

  const folders = useFolders();
  const pinned = useTogglePin();
  const notes = useNotes({
    space,
    ...(folderId !== undefined ? { folderId } : {}),
    ...(term.trim() ? { q: term.trim() } : {}),
    limit: 100,
  });
  const foldersApi = useFolderMutations();
  const [newFolder, setNewFolder] = useState('');

  const folderName = useMemo(
    () => new Map((folders.data ?? []).map((folder) => [folder.id, folder.name])),
    [folders.data],
  );

  const setFolder = (value: number | null | undefined) => {
    setParams((current) => {
      if (value === undefined || value === null) current.delete('folder');
      else current.set('folder', String(value));
      return current;
    }, { replace: true });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <label className="relative flex min-w-0 flex-1 items-center">
          <Search size={15} className="pointer-events-none absolute start-3 text-ink-faint" aria-hidden />
          <input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="جستجو در یادداشت‌ها…"
            aria-label="جستجوی یادداشت"
            className="w-full rounded-xl border border-line bg-surface py-2.5 pe-9 ps-9 text-sm outline-none transition focus:border-brand placeholder:text-ink-faint"
          />
          {term ? (
            <button
              type="button"
              onClick={() => setTerm('')}
              aria-label="پاک کردن جستجو"
              className="absolute end-2 grid size-6 place-items-center rounded-lg text-ink-faint hover:text-ink"
            >
              <X size={13} />
            </button>
          ) : null}
        </label>
        <button
          type="button"
          onClick={() => navigate('/notes/new')}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2.5 text-sm font-bold text-white transition hover:opacity-90 active:scale-95"
        >
          <Plus size={16} aria-hidden />
          یادداشت
        </button>
      </div>

      <div className="scroll-x no-scrollbar -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
        <FolderChip active={folderId === undefined} onClick={() => setFolder(undefined)} icon={Notebook}>
          همه
        </FolderChip>
        <FolderChip active={folderId === null} onClick={() => setFolder(null)} icon={FileText}>
          بدون پوشه
        </FolderChip>
        {(folders.data ?? []).map((folder) => (
          <FolderChip
            key={folder.id}
            active={folderId === folder.id}
            onClick={() => setFolder(folder.id)}
            icon={FolderOpen}
            count={folder.noteCount}
          >
            {folder.name}
          </FolderChip>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <p className="num text-[11px] text-ink-faint">{format.number(notes.data?.total ?? 0)} یادداشت</p>
        <form
          className="ms-auto flex items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            const name = newFolder.trim();
            if (!name) return;
            foldersApi.create.mutate({ name }, { onSuccess: (folder) => { setFolder(folder.id); setNewFolder(''); } });
          }}
        >
          <input
            value={newFolder}
            onChange={(event) => setNewFolder(event.target.value)}
            placeholder="پوشه‌ی جدید"
            aria-label="نام پوشه‌ی جدید"
            className="w-32 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs outline-none transition focus:border-brand sm:w-40"
          />
          <button
            type="submit"
            disabled={!newFolder.trim()}
            className="rounded-lg border border-line px-2 py-1.5 text-xs font-semibold text-ink-soft transition enabled:hover:border-brand enabled:hover:text-brand disabled:opacity-40"
          >
            افزودن
          </button>
        </form>
      </div>

      {notes.isLoading && !notes.data ? (
        <SkeletonList rows={3} />
      ) : notes.isError ? (
        <ErrorState message={errorMessage(notes.error)} onRetry={() => void notes.refetch()} />
      ) : (notes.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          icon={FileText}
          title={term ? 'چیزی پیدا نشد' : 'هنوز یادداشتی ندارید'}
          description={
            term
              ? 'یک کلمه‌ی دیگر را امتحان کنید؛ جستجو در عنوان و متن یادداشت‌ها می‌گردد.'
              : 'یک یادداشت بسازید — حتی یک خط. بعداً مرتبش می‌کنید.'
          }
          action={
            <button
              type="button"
              onClick={() => navigate('/notes/new')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-sm font-bold text-white transition hover:opacity-90"
            >
              <Plus size={16} aria-hidden />
              یادداشت جدید
            </button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {notes.data?.items.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              folderName={note.folderId ? folderName.get(note.folderId) : undefined}
              onOpen={() => navigate(`/notes/${note.id}`)}
              onTogglePin={() => pinned.mutate({ id: note.id, pinned: !note.pinned })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function parseFolder(raw: string | null): number | null | undefined {
  if (raw === null) return undefined;
  if (raw === 'none') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function FolderChip({
  active,
  onClick,
  icon: Icon,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof FileText;
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
        active ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-ink-soft hover:text-ink'
      }`}
    >
      <Icon size={13} aria-hidden />
      {children}
      {count !== undefined ? <span className="num text-ink-faint">{count}</span> : null}
    </button>
  );
}
