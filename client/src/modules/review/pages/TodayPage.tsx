import { ArrowLeft, CheckCheck, Clock3, Flame, ListTodo } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { dayRange, jalaliDateOfInstant, todayJalali, type LogEntry, type Task } from '@friend/shared';
import { useApp } from '../../../app/providers/AppProvider';
import { QuickAddInput } from '../../../components/QuickAddInput';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { SkeletonList } from '../../../components/ui/SkeletonList';
import { SpaceBadge } from '../../../components/SpaceBadge';
import { errorMessage } from '../../../lib/errors';
import { useFormatter } from '../../../lib/use-formatter';
import { useNow } from '../../../lib/use-now';
import { useDayTimeline, useFinishOngoing } from '../../log/hooks';
import { TaskCard } from '../../tasks/components/TaskCard';
import { TaskDetailSheet } from '../../tasks/components/TaskDetailSheet';
import { useSnoozeTask, useTasks, useToggleTaskDone } from '../../tasks/hooks';
import { useDayReview } from '../hooks';

/**
 * The home screen: today's date, one input, today's tasks and today's timeline. It is deliberately
 * the same three things every time, so opening the app costs no thinking.
 */
export function TodayPage() {
  const { space } = useApp();
  const format = useFormatter();
  const [openTask, setOpenTask] = useState<Task | null>(null);
  const now = useNow(30_000);
  const today = dayRange(todayJalali(now));
  const range = { from: today.start, to: today.end };

  const review = useDayReview(range);
  const tasks = useTasks({ view: 'today', from: today.start, to: today.end, space, limit: 6 });
  const overdue = useTasks({ view: 'overdue', from: today.start, space, limit: 3 });
  const timeline = useDayTimeline(range);
  const finish = useFinishOngoing(range);
  const toggle = useToggleTaskDone();
  const snooze = useSnoozeTask();

  const day = jalaliDateOfInstant(now);
  const entries = timeline.isPlaceholderData ? [] : timeline.data?.entries ?? [];
  const openEntries = entries.filter((entry) => entry.endAt === null).reverse();
  const recentEntries = entries
    .filter((entry): entry is LogEntry & { endAt: number } => entry.endAt !== null)
    .slice(-5)
    .reverse();
  const openTasks = tasks.data?.items ?? [];

  return (
    <div className="flex flex-col gap-4">
      <header className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-xs text-ink-faint">{format.day(day, { withWeekday: true })}</p>
          <h2 className="mt-0.5 text-2xl font-extrabold leading-tight">{format.day(day)}</h2>
        </div>
        <div className="flex gap-2 text-center">
          <Metric
            icon={Clock3}
            value={format.duration(review.data?.log.trackedMs ?? 0)}
            label="زمان ثبت‌شده"
          />
          <Metric icon={ListTodo} value={format.number(tasks.data?.total ?? 0)} label="کار باقی‌مانده" />
          <Metric
            icon={Flame}
            value={format.number(overdue.data?.total ?? 0)}
            label="عقب‌افتاده"
            tone={overdue.data?.total ? 'urgent' : 'muted'}
            to="/tasks?view=overdue"
          />
        </div>
      </header>

      <section className="card p-3">
        <QuickAddInput autoFocus={false} />
      </section>

      {openEntries.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionHeader title="گزارش‌های باز" to="/log" count={openEntries.length} actionLabel="تایم‌لاین روز" />
          <ul className="card divide-y divide-line px-3">
            {openEntries.map((entry) => (
              <li key={entry.id} className="flex items-center gap-2 py-2">
                <span className="num shrink-0 text-[11px] text-ink-soft">{format.time(entry.startAt)}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{entry.text}</span>
                <SpaceBadge space={entry.space} size="sm" />
                <button
                  type="button"
                  onClick={() => finish.mutate(entry.id)}
                  disabled={entry.id < 0 || finish.isPending}
                  aria-label={`پایان: ${entry.text}`}
                  className="min-h-9 shrink-0 rounded-lg bg-brand-soft px-3 text-xs font-bold text-brand disabled:opacity-50"
                >
                  {finish.isPending && finish.variables === entry.id ? 'در حال ثبت…' : 'پایان'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <SectionHeader
          title="تسک‌های امروز"
          to="/tasks?view=today"
          count={tasks.data?.total ?? 0}
          actionLabel="همه‌ی تسک‌های امروز"
        />
        {tasks.isLoading || tasks.isPlaceholderData ? (
          <SkeletonList rows={2} />
        ) : tasks.isError ? (
          <ErrorState message={errorMessage(tasks.error)} onRetry={() => void tasks.refetch()} />
        ) : openTasks.length === 0 ? (
          <EmptyState
            icon={CheckCheck}
            title="برای امروز چیزی نیست"
            description="از کادر بالا یک کار اضافه کنید؛ یا یک گزارش زمان ثبت کنید."
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {openTasks.map((task) => (
              <li key={task.id}>
                <div className="card flex items-center gap-1 pe-3 transition hover:shadow-[var(--shadow-lift)]">
                  <button
                    type="button"
                    aria-label={`انجام شد: ${task.title}`}
                    aria-pressed={task.status === 'done'}
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate(task)}
                    className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-surface-2"
                  >
                    <span
                      className={`grid size-6 place-items-center rounded-lg border-2 text-[11px] text-white ${
                        task.status === 'done' ? 'border-good bg-good' : 'border-line'
                      }`}
                      aria-hidden
                    >
                      {task.status === 'done' ? '✓' : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenTask(task)}
                    className={`min-h-11 min-w-0 flex-1 truncate text-start text-sm font-semibold hover:text-brand ${
                      task.status === 'done' ? 'line-through opacity-60' : ''
                    }`}
                  >
                    {task.title}
                  </button>
                  <SpaceBadge space={task.space} size="sm" />
                  {task.hasDueTime && task.dueAt ? <span className="num text-[11px] text-ink-faint">{format.time(task.dueAt)}</span> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {overdue.data && !overdue.isPlaceholderData && overdue.data.items.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionHeader title="تسک‌های عقب‌افتاده" to="/tasks?view=overdue" count={overdue.data.total} actionLabel="همه‌ی عقب‌افتاده‌ها" />
          <ul className="flex flex-col gap-2">
            {overdue.data.items.map((task) => (
              <li key={task.id}>
                <TaskCard
                  task={task}
                  compact
                  done={task.status === 'done'}
                  overdue={task.status !== 'done'}
                  onToggle={() => {
                    if (!toggle.isPending) toggle.mutate(task);
                  }}
                  onOpen={() => setOpenTask(task)}
                  onSnooze={(to) => {
                    if (!snooze.isPending) snooze.mutate({ id: task.id, to });
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <SectionHeader title="گزارش‌های پایان‌یافتهٔ امروز" to="/log" count={entries.length - openEntries.length} actionLabel="تایم‌لاین روز" />
        {timeline.isLoading || timeline.isPlaceholderData ? (
          <SkeletonList rows={2} />
        ) : timeline.isError ? (
          <ErrorState message={errorMessage(timeline.error)} onRetry={() => void timeline.refetch()} />
        ) : recentEntries.length === 0 ? (
          <EmptyState
            icon={Clock3}
            title="هنوز گزارشی پایان نیافته"
            description="در ثبت سریع، «گزارش» را انتخاب کنید یا مدت کار را بنویسید."
          />
        ) : (
          <ol className="card divide-y divide-line px-3">
            {recentEntries.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 py-2.5">
                <span className={`size-2 shrink-0 rounded-full ${entry.space === 'work' ? 'bg-work' : 'bg-personal'}`} aria-hidden />
                <span className="num w-24 shrink-0 text-[11px] text-ink-soft">{format.timeRange(entry.startAt, entry.endAt)}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{entry.text}</span>
                <span className="num text-[11px] text-ink-faint">{format.durationShort(entry.endAt - entry.startAt)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      {openTask && <TaskDetailSheet task={openTask} onClose={() => setOpenTask(null)} />}
    </div>
  );
}

function Metric({
  icon: Icon,
  value,
  label,
  tone = 'default',
  to,
}: {
  icon: typeof Clock3;
  value: string;
  label: string;
  tone?: 'default' | 'urgent' | 'muted';
  to?: string;
}) {
  const tones = {
    default: 'text-ink',
    urgent: 'text-urgent',
    muted: 'text-ink-faint',
  } as const;
  const classes = 'min-w-20 rounded-xl border border-line bg-surface-2/60 px-3 py-2';
  const content = (
    <>
      <p className={`num flex items-center justify-center gap-1 text-sm font-extrabold ${tones[tone]}`}>
        <Icon size={13} aria-hidden />
        {value}
      </p>
      <p className="mt-0.5 text-[10px] text-ink-faint">{label}</p>
    </>
  );
  return to
    ? <Link to={to} className={`${classes} transition hover:border-brand`}>{content}</Link>
    : <div className={classes}>{content}</div>;
}

function SectionHeader({
  title,
  to,
  count,
  actionLabel,
}: {
  title: string;
  to: string;
  count: number;
  actionLabel: string;
}) {
  const format = useFormatter();
  return (
    <div className="flex items-center justify-between px-1">
      <h3 className="text-sm font-bold">
        {title}
        <span className="num ms-2 text-[11px] font-semibold text-ink-faint">{format.number(count)}</span>
      </h3>
      <Link to={to} className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand transition hover:opacity-80">
        {actionLabel}
        <ArrowLeft size={13} aria-hidden />
      </Link>
    </div>
  );
}
