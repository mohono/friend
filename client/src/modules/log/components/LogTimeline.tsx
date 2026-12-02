import { motion } from 'framer-motion';
import { AlertTriangle, ArrowUpLeft, Check, Link2, Plus } from 'lucide-react';
import type { LogEntry, TimelineGap } from '@friend/shared';
import { useFormatter } from '../../../lib/use-formatter';
import { useNow } from '../../../lib/use-now';

export interface TimelineItem {
  kind: 'entry' | 'gap';
  start: number;
  end: number;
  entry?: LogEntry;
  gap?: TimelineGap;
}

/** Entries and gaps interleaved, so the empty parts of the day are visible, not just implied. */
export function buildTimeline(entries: LogEntry[], gaps: TimelineGap[]): TimelineItem[] {
  const items: TimelineItem[] = [
    ...entries.map((entry) => ({ kind: 'entry' as const, start: entry.startAt, end: entry.endAt ?? entry.startAt, entry })),
    ...gaps.map((gap) => ({ kind: 'gap' as const, start: gap.start, end: gap.end, gap })),
  ];
  return items.sort((a, b) => a.start - b.start);
}

export function LogTimeline({
  entries,
  gaps,
  onEdit,
  onFinish,
  onFillGap,
}: {
  entries: LogEntry[];
  gaps: TimelineGap[];
  onEdit: (entry: LogEntry) => void;
  onFinish: (id: number) => void;
  onFillGap: (gap: TimelineGap) => void;
}) {
  const items = buildTimeline(entries, gaps);
  const entryIds = new Set(entries.map((entry) => entry.id));

  return (
    <ol className="flex flex-col">
      {items.map((item) => (
        <li key={`${item.kind}-${item.start}-${item.entry?.id ?? 'gap'}`}>
          {item.kind === 'entry' && item.entry ? (
            <EntryRow
              entry={item.entry}
              overlapping={overlappingIds(entries).has(item.entry.id)}
              onEdit={onEdit}
              onFinish={onFinish}
            />
          ) : item.gap ? (
            <GapBlock gap={item.gap} onFill={onFillGap} hasEntries={entryIds.size > 0} />
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function overlappingIds(entries: LogEntry[]): Set<number> {
  const set = new Set<number>();
  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const a = entries[i]!;
      const b = entries[j]!;
      if (a.startAt < (b.endAt ?? Infinity) && b.startAt < (a.endAt ?? Infinity)) {
        set.add(a.id);
        set.add(b.id);
      }
    }
  }
  return set;
}

function EntryRow({
  entry,
  overlapping,
  onEdit,
  onFinish,
}: {
  entry: LogEntry;
  overlapping: boolean;
  onEdit: (entry: LogEntry) => void;
  onFinish: (id: number) => void;
}) {
  const format = useFormatter();
  const now = useNow(30_000);
  const ongoing = entry.endAt === null;
  const duration = (ongoing ? now : entry.endAt!) - entry.startAt;
  const isTask = entry.source?.startsWith('task:');

  return (
    <div className="flex gap-3">
      <div className="num flex w-16 shrink-0 flex-col items-end pt-3 text-[11px] leading-tight text-ink-soft">
        <span className="font-bold">{format.time(entry.startAt)}</span>
        <span className="text-ink-faint">{ongoing ? '…' : format.time(entry.endAt!)}</span>
        <span className={`mt-0.5 font-semibold ${ongoing ? 'text-brand' : 'text-ink-faint'}`}>{format.durationShort(duration)}</span>
      </div>

      <div className="relative flex w-3 shrink-0 justify-center">
        <span className={`absolute inset-y-0 w-[3px] rounded-full ${entry.space === 'work' ? 'bg-work/35' : 'bg-personal/35'}`} aria-hidden />
        <span
          className={`relative mt-3.5 size-3 rounded-full ring-4 ring-bg ${
            ongoing ? 'animate-pulse bg-brand' : entry.space === 'work' ? 'bg-work' : 'bg-personal'
          }`}
          aria-hidden
        />
      </div>

      <motion.button
        type="button"
        layout
        onClick={() => onEdit(entry)}
        className="card mb-2 flex-1 px-3 py-2.5 text-start transition hover:shadow-[var(--shadow-lift)]"
      >
        <div className="flex items-start gap-2">
          <p className={`min-w-0 flex-1 text-[15px] font-semibold leading-snug ${ongoing ? 'text-brand' : ''}`}>{entry.text}</p>
          {overlapping ? (
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warn" aria-label="همپوشانی با ثبت دیگر" />
          ) : null}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className={`rounded-full px-2 py-0.5 font-semibold ${entry.space === 'work' ? 'bg-work-soft text-work' : 'bg-personal-soft text-personal'}`}>
            {entry.space === 'work' ? 'کاری' : 'غیرکاری'}
          </span>
          {ongoing ? <span className="num rounded-full bg-brand-soft px-2 py-0.5 font-semibold text-brand">در حال انجام</span> : null}
          {isTask ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-ink-soft">
              <ArrowUpLeft size={11} aria-hidden /> از تسک
            </span>
          ) : null}
          {entry.taskIds.length + entry.noteIds.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-ink-soft">
              <Link2 size={11} aria-hidden />
              {format.number(entry.taskIds.length + entry.noteIds.length)}
            </span>
          ) : null}
          {entry.tags.map((tag) => (
            <span key={tag.id} className="text-ink-faint">
              #{tag.name}
            </span>
          ))}
        </div>

        {ongoing ? (
          <span
            role="button"
            tabIndex={0}
            onClick={(event) => {
              event.stopPropagation();
              onFinish(entry.id);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                event.stopPropagation();
                onFinish(entry.id);
              }
            }}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-bold text-white"
          >
            <Check size={12} aria-hidden /> تمام شد
          </span>
        ) : null}
      </motion.button>
    </div>
  );
}

function GapBlock({ gap, onFill, hasEntries }: { gap: TimelineGap; onFill: (gap: TimelineGap) => void; hasEntries: boolean }) {
  const format = useFormatter();
  // Height hints at how long the gap is without turning the day into a strict scale.
  const height = Math.max(34, Math.min(96, Math.round(gap.minutes * 0.55)));

  return (
    <div className="flex gap-3">
      <div className="num flex w-16 shrink-0 flex-col items-end pt-2 text-[10px] text-ink-faint">
        <span>{format.time(gap.start)}</span>
      </div>
      <div className="w-3 shrink-0" aria-hidden />
      <button
        type="button"
        onClick={() => onFill(gap)}
        style={{ height }}
        className={`mb-2 flex flex-1 items-center justify-between gap-2 rounded-2xl border border-dashed px-3 text-xs transition hover:border-brand/60 hover:bg-brand-soft/40 ${
          hasEntries && gap.edge === 'between' ? 'border-warn/40 text-warn' : 'border-line text-ink-faint'
        }`}
      >
        <span className="flex items-center gap-1.5">
          <Plus size={13} aria-hidden />
          <span className="num">{format.minutes(gap.minutes)}</span> بی‌ثبت
        </span>
        <span className="num opacity-70">{format.time(gap.end)}</span>
      </button>
    </div>
  );
}
