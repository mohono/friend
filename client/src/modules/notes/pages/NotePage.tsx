import { ArrowRight, Check, Clock3, FolderOpen, Loader2, Pin, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { SegmentedControl, type SegmentOption } from '../../../components/ui/SegmentedControl';
import { TagPicker } from '../../../components/TagPicker';
import { ErrorState } from '../../../components/ui/ErrorState';
import { SkeletonList } from '../../../components/ui/SkeletonList';
import { useApp } from '../../../app/providers/AppProvider';
import { useFormatter } from '../../../lib/use-formatter';
import { notesApi } from '../api';
import { NoteEditor } from '../components/NoteEditor';
import { useDeleteNote, useFolders, useNote, useUpdateNote } from '../hooks';

const SPACE_OPTIONS: SegmentOption<'work' | 'personal'>[] = [
  { value: 'work', label: 'کاری' },
  { value: 'personal', label: 'غیرکاری' },
];

/**
 * The note screen. A new note is not written to the database until the user types something, so an
 * accidental tap on «یادداشت جدید» never fills the list with empty rows.
 */
export function NotePage() {
  const { id } = useParams();
  const isNew = id === 'new';
  const numericId = isNew ? null : Number(id);
  const navigate = useNavigate();
  const { settings } = useApp();
  const format = useFormatter();

  const detail = useNote(numericId);
  const folders = useFolders();
  const update = useUpdateNote();
  const remove = useDeleteNote();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [space, setSpace] = useState<'work' | 'personal'>(settings.lastUsedSpace ?? settings.defaultSpace);
  const [folderId, setFolderId] = useState<number | null>(null);
  const [tags, setTags] = useState<{ id: number; name: string }[]>([]);
  const [saved, setSaved] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const created = useRef<number | null>(numericId);
  const loaded = useRef(false);
  const timer = useRef<number | null>(null);
  const latest = useRef({ title, body, space, folderId, tags });
  latest.current = { title, body, space, folderId, tags };

  useEffect(() => {
    if (isNew || loaded.current || !detail.data) return;
    loaded.current = true;
    setTitle(detail.data.title);
    setBody(detail.data.body);
    setSpace(detail.data.space);
    setFolderId(detail.data.folderId);
    setTags(detail.data.tags);
  }, [detail.data, isNew]);

  const push = () => {
    const value = latest.current;
    const html = value.body.trim();
    if (!created.current) {
      // First real change creates the note, then the URL swaps to its id.
      if (!html && !value.title.trim()) return;
      setSaving(true);
      notesApi
        .create({ title: value.title, body: html, space: value.space, folderId: value.folderId, tagIds: value.tags.map((tag) => tag.id) })
        .then((note) => {
          created.current = note.id;
          setSaved(Date.now());
          navigate(`/notes/${note.id}`, { replace: true });
          void folders.refetch();
        })
        .finally(() => setSaving(false));
      return;
    }
    setSaving(true);
    notesApi
      .update(created.current, {
        title: value.title,
        body: html,
        space: value.space,
        folderId: value.folderId,
        tagIds: value.tags.map((tag) => tag.id),
      })
      .then((note) => {
        setSaved(Date.now());
        if (note.title !== value.title) setTitle(note.title);
      })
      .catch(() => {})
      .finally(() => setSaving(false));
  };

  const queue = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(push, 700);
  };

  // Flush pending edits when leaving the screen, so the last typed lines are never lost.
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    push();
  }, []);

  if (!isNew && detail.isLoading && !detail.data) {
    return (
      <div className="flex flex-col gap-3">
        <SkeletonList rows={1} />
        <SkeletonList rows={4} />
      </div>
    );
  }
  if (!isNew && detail.isError) {
    return <ErrorState message="این یادداشت باز نشد." onRetry={() => void detail.refetch()} />;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate('/notes')}
          className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-ink-soft transition hover:text-ink"
          aria-label="بازگشت به یادداشت‌ها"
        >
          <ArrowRight size={16} aria-hidden />
        </button>
        <span className="num inline-flex items-center gap-1.5 text-[11px] text-ink-faint">
          {saving ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <Check size={12} aria-hidden />}
          {saving ? 'در حال ذخیره…' : saved ? `ذخیره شد ${format.time(saved)}` : 'خودکار ذخیره می‌شود'}
        </span>

        <button
          type="button"
          onClick={() => {
            if (!created.current) return;
            update.mutate({ id: created.current, patch: { pinned: !detail.data?.pinned } });
          }}
          aria-pressed={Boolean(detail.data?.pinned)}
          aria-label="سنجاق کردن"
          className={`ms-auto grid size-9 place-items-center rounded-xl border transition ${
            detail.data?.pinned ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-ink-faint hover:text-ink'
          }`}
        >
          <Pin size={15} aria-hidden className={detail.data?.pinned ? 'fill-current' : ''} />
        </button>

        {created.current ? (
          <button
            type="button"
            onClick={() => remove.mutate(created.current as number, { onSuccess: () => navigate('/notes', { replace: true }) })}
            aria-label="حذف یادداشت"
            className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-ink-faint transition hover:text-urgent"
          >
            <Trash2 size={15} aria-hidden />
          </button>
        ) : null}
      </div>

      <input
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
          queue();
        }}
        placeholder="عنوان یادداشت"
        aria-label="عنوان یادداشت"
        className="w-full rounded-xl bg-transparent px-1 py-1 text-xl font-extrabold outline-none placeholder:text-ink-faint"
      />

      <NoteEditor
        noteId={created.current ?? -1}
        initialHtml={isNew ? '' : (detail.data?.body ?? '')}
        onChange={(html) => {
          setBody(html);
          queue();
        }}
      />

      <aside className="card flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl options={SPACE_OPTIONS} value={space} onChange={(next) => { setSpace(next); queue(); }} ariaLabel="فضای یادداشت" size="sm" />
          <label className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
            <FolderOpen size={14} aria-hidden />
            <select
              value={folderId ?? ''}
              onChange={(event) => {
                setFolderId(event.target.value ? Number(event.target.value) : null);
                queue();
              }}
              className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs font-semibold"
              aria-label="پوشه"
            >
              <option value="">بدون پوشه</option>
              {(folders.data ?? []).map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </label>
          <span className="num ms-auto inline-flex items-center gap-1 text-[11px] text-ink-faint">
            <Clock3 size={12} aria-hidden />
            {detail.data ? format.dateTime(detail.data.updatedAt) : 'ذخیره‌نشده'}
          </span>
        </div>

        <TagPicker kind="note" value={tags} onChange={(next) => { setTags(next); queue(); }} space={space} />
      </aside>
    </div>
  );
}
