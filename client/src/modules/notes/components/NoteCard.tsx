import { motion } from 'framer-motion';
import { FileText, Pin } from 'lucide-react';
import type { NoteSummary } from '@friend/shared';
import { SpaceBadge } from '../../../components/SpaceBadge';
import { useFormatter } from '../../../lib/use-formatter';

export function NoteCard({
  note,
  folderName,
  onOpen,
  onTogglePin,
}: {
  note: NoteSummary;
  folderName?: string;
  onOpen: () => void;
  onTogglePin: () => void;
}) {
  const format = useFormatter();

  return (
    <motion.article
      layout
      className="card group flex h-full flex-col gap-2 p-3.5 transition-all duration-200 hover:shadow-[var(--shadow-lift)] animate-[var(--animate-rise)]"
    >
      <div className="flex items-start gap-2">
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-start">
          <h3 className="truncate text-[15px] font-bold leading-snug">{note.title || 'بی‌عنوان'}</h3>
        </button>
        <button
          type="button"
          onClick={onTogglePin}
          aria-pressed={note.pinned}
          aria-label={note.pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}
          className={`grid size-7 shrink-0 place-items-center rounded-lg transition ${
            note.pinned ? 'text-brand' : 'text-ink-faint opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink'
          }`}
        >
          <Pin size={14} aria-hidden className={note.pinned ? 'fill-current' : ''} />
        </button>
      </div>

      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-start">
        <p className="line-clamp-3 text-[13px] leading-relaxed text-ink-soft">
          {note.preview || <span className="text-ink-faint">یادداشت خالی</span>}
        </p>
      </button>

      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
        <SpaceBadge space={note.space} size="sm" />
        {folderName ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 font-semibold text-ink-soft">
            <FileText size={11} aria-hidden />
            {folderName}
          </span>
        ) : null}
        {note.tags.slice(0, 2).map((tag) => (
          <span key={tag.id} className="text-ink-faint">
            #{tag.name}
          </span>
        ))}
        <span className="num ms-auto text-ink-faint">{format.date(note.updatedAt, { withYear: false })}</span>
      </div>
    </motion.article>
  );
}
