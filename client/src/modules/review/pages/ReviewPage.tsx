import { ChevronLeft, ChevronRight, ClipboardList, FileText, ListTodo, Timer } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addJalaliDays, todayJalali, weekOf, weekRange } from '@friend/shared';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { SkeletonList } from '../../../components/ui/SkeletonList';
import { SpaceBadge } from '../../../components/SpaceBadge';
import { TimeBarChart } from '../../../components/TimeBarChart';
import { errorMessage } from '../../../lib/errors';
import { useFormatter } from '../../../lib/use-formatter';
import { useTasks } from '../../tasks/hooks';
import { useRangeReview } from '../hooks';

/** Weekly review: what the time went to, what got finished, and what is still waiting. */
export function ReviewPage() {
  const format = useFormatter();
  const [weekOffset, setWeekOffset] = useState(0);

  const anchor = addJalaliDays(todayJalali(), weekOffset * 7);
  const week = weekRange(weekOf(anchor).start);
  const review = useRangeReview({ from: week.start, to: week.end });
  const completed = useTasks({ view: 'done', sort: 'created', limit: 60 });
  const waiting = useTasks({ view: 'overdue', from: week.start, to: week.end, limit: 20 });

  const doneThisWeek = (completed.data?.items ?? []).filter(
    (task) => task.completedAt !== null && task.completedAt >= week.start && task.completedAt < week.end,
  );
  const buckets = review.data?.buckets ?? [];
  const totals = review.data?.totals;
  const workShare = totals && totals.trackedMs > 0 ? Math.round((totals.workMs / totals.trackedMs) * 100) : 0;

  return (
    <div className="flex flex-col gap-4">
      <header className="card flex items-center gap-2 px-3 py-2.5">
        <button
          type="button"
          onClick={() => setWeekOffset((value) => value - 1)}
          aria-label="هفته‌ی قبل"
          className="grid size-9 place-items-center rounded-xl text-ink-soft transition hover:bg-surface-2 active:scale-95"
        >
          <ChevronRight size={17} aria-hidden />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-sm font-bold">{format.range(week)}</p>
          {weekOffset !== 0 ? (
            <button type="button" onClick={() => setWeekOffset(0)} className="text-[11px] font-semibold text-brand">
              برگشت به این هفته
            </button>
          ) : (
            <p className="text-[11px] text-ink-faint">این هفته</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setWeekOffset((value) => value + 1)}
          aria-label="هفته‌ی بعد"
          className="grid size-9 place-items-center rounded-xl text-ink-soft transition hover:bg-surface-2 active:scale-95"
        >
          <ChevronLeft size={17} aria-hidden />
        </button>
      </header>

      {review.isLoading && !review.data ? (
        <SkeletonList rows={3} />
      ) : review.isError ? (
        <ErrorState message={errorMessage(review.error)} onRetry={() => void review.refetch()} />
      ) : (
        <>
          <section className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Stat icon={Timer} label="زمان ثبت‌شده" value={format.duration(totals?.trackedMs ?? 0)} />
            <Stat icon={ListTodo} label="تسک انجام‌شده" value={format.number(totals?.tasksCompleted ?? 0)} />
            <Stat icon={ClipboardList} label="معوق" value={format.number(waiting.data?.total ?? 0)} tone={waiting.data?.total ? 'urgent' : 'muted'} />
            <Stat icon={FileText} label="یادداشت" value={format.number(totals?.noteCount ?? 0)} />
          </section>

          <section className="card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold">تقسیم زمان</h3>
              <span className="num text-[11px] text-ink-soft">
                <span className="font-bold text-work">کاری {format.number(workShare)}٪</span>
                {' · '}
                <span className="font-bold text-personal">غیرکاری {format.number(100 - workShare)}٪</span>
              </span>
            </div>
            <TimeBarChart bars={buckets.map((bucket) => ({ ...bucket, label: format.date(bucket.from, { withYear: false }) }))} />
            <div className="mt-4 flex flex-wrap gap-3 border-t border-line pt-3 text-[11px] text-ink-soft">
              {buckets.map((bucket) => (
                <span key={bucket.from} className="inline-flex items-center gap-1.5">
                  <span className="num font-semibold">{format.date(bucket.from, { withYear: false })}</span>
                  <span className="num text-ink-faint">{format.durationShort(bucket.trackedMs)}</span>
                </span>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="px-1 text-sm font-bold">آنچه این هفته انجام شد</h3>
            {doneThisWeek.length === 0 ? (
              <EmptyState icon={ClipboardList} title="این هفته هنوز تسکی تمام نشده" description="وقتی چیزی را تیک بزنید، اینجا و در گزارش روز ثبت می‌شود." />
            ) : (
              <ol className="card divide-y divide-line px-3">
                {doneThisWeek.slice(0, 12).map((task) => (
                  <li key={task.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="grid size-5 shrink-0 place-items-center rounded-md bg-good/15 text-[11px] text-good" aria-hidden>
                      ✓
                    </span>
                    <span className="min-w-0 flex-1 truncate">{task.title}</span>
                    <SpaceBadge space={task.space} size="sm" />
                    {task.completedAt ? <span className="num text-[11px] text-ink-faint">{format.date(task.completedAt, { withYear: false })}</span> : null}
                  </li>
                ))}
              </ol>
            )}
          </section>

          {(waiting.data?.items.length ?? 0) > 0 ? (
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-bold">آنچه باقی مانده</h3>
                <Link to="/tasks?view=overdue" className="text-[11px] font-semibold text-brand">
                  رسیدگی
                </Link>
              </div>
              <ol className="card divide-y divide-line px-3">
                {waiting.data?.items.slice(0, 8).map((task) => (
                  <li key={task.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className={`size-2 shrink-0 rounded-full ${task.space === 'work' ? 'bg-work' : 'bg-personal'}`} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{task.title}</span>
                    {task.dueAt ? <span className="num text-[11px] font-semibold text-urgent">{format.date(task.dueAt, { withYear: false })}</span> : null}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  tone = 'default',
}: {
  icon: typeof Timer;
  label: string;
  value: string;
  tone?: 'default' | 'urgent' | 'muted';
}) {
  const tones = { default: 'text-ink', urgent: 'text-urgent', muted: 'text-ink-faint' } as const;
  return (
    <div className="card flex flex-col items-center gap-1 px-3 py-3 text-center">
      <Icon size={15} className="text-ink-faint" aria-hidden />
      <p className={`num text-base font-extrabold ${tones[tone]}`}>{value}</p>
      <p className="text-[10px] text-ink-faint">{label}</p>
    </div>
  );
}
