import { Play } from 'lucide-react';
import type { DayTimeline } from '@friend/shared';
import { useFormatter } from '../../../lib/use-formatter';

/** End-of-day summary: total tracked, the work/personal split, and what is still running. */
export function DaySummaryCard({
  timeline,
  onFinish,
  finishing,
}: {
  timeline: DayTimeline;
  onFinish: (id: number) => void;
  finishing: boolean;
}) {
  const format = useFormatter();

  const { workMs, personalMs } = timeline.summary.split;
  const total = Math.max(1, workMs + personalMs);
  const workShare = Math.round((workMs / total) * 100);
  const ongoing = timeline.entries.filter((entry) => entry.endAt === null);

  return (
    <section className="card p-3.5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] text-ink-faint">زمان ثبت‌شده</p>
          <p className="num text-2xl font-extrabold leading-tight">{format.duration(timeline.summary.trackedMs)}</p>
        </div>
        <p className="num text-xs text-ink-soft">
          {format.number(timeline.summary.entryCount)} ثبت
          {timeline.summary.ongoingCount > 0 ? ` · ${format.number(timeline.summary.ongoingCount)} باز` : ''}
        </p>
      </div>

      <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`کاری ${workShare} درصد، غیرکاری ${100 - workShare} درصد`}>
        <span className="bg-work transition-all duration-500" style={{ width: `${workShare}%` }} />
        <span className="bg-personal transition-all duration-500" style={{ width: `${100 - workShare}%` }} />
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-work">
          <span className="size-2 rounded-full bg-work" aria-hidden />
          کاری {format.duration(workMs)}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-personal">
          {format.duration(personalMs)} غیرکاری
          <span className="size-2 rounded-full bg-personal" aria-hidden />
        </span>
      </div>

      {ongoing.length > 0 ? (
        <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
          {ongoing.map((entry) => (
            <div key={entry.id} className="flex items-center gap-2 text-sm">
              <Play size={13} className="text-brand" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-semibold">{entry.text}</span>
              <span className="num text-xs text-ink-faint">{format.duration(entry.startAt ? Date.now() - entry.startAt : 0)}</span>
              <button
                type="button"
                onClick={() => onFinish(entry.id)}
                disabled={entry.id < 0 || finishing}
                className="rounded-lg bg-brand px-2.5 py-1 text-[11px] font-bold text-white transition hover:opacity-90 active:scale-95 disabled:opacity-50"
              >
                تمام شد
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
