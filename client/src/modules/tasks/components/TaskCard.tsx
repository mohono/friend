import { CalendarClock, Flag, Pencil, Repeat } from 'lucide-react';
import { memo } from 'react';
import { describeRecurrence, jalaliDateOfInstant, TASK_PRIORITY_LABELS, type Task } from '@friend/shared';
import { SpaceBadge } from '../../../components/SpaceBadge';
import { useFormatter } from '../../../lib/use-formatter';

export interface TaskCardProps {
  task: Task;
  done: boolean;
  overdue: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onSnooze?: (to: 'today' | 'tomorrow' | 'none') => void;
  compact?: boolean;
}

export const TaskCard = memo(function TaskCard({
  task,
  done,
  overdue,
  onToggle,
  onOpen,
  onSnooze,
  compact = false,
}: TaskCardProps) {
  const format = useFormatter();

  return (
    <article
      className={`card group flex items-start gap-3 px-3 py-3 transition-all duration-200 hover:shadow-[var(--shadow-lift)] animate-[var(--animate-rise)] ${
        done ? 'opacity-60' : ''
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-label={done ? `بازگرداندن ${task.title}` : `انجام ${task.title} انجام شد`}
        aria-pressed={done}
        className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg border-2 transition-all duration-200 active:scale-90 ${
          done ? 'border-good bg-good text-white' : 'border-line text-transparent hover:border-brand'
        }`}
      >
        {done ? (
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
            <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <span className="size-2 rounded-full bg-brand/0" aria-hidden />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <button type="button" onClick={onOpen} className="block w-full text-start">
          <p className={`text-[15px] font-semibold leading-snug ${done ? 'line-through decoration-1' : ''}`}>{task.title}</p>
          {!compact && task.description ? (
            <p className="mt-1 line-clamp-2 text-xs text-ink-soft">{task.description}</p>
          ) : null}
        </button>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <SpaceBadge space={task.space} size="sm" />

          {task.dueAt ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                overdue ? 'bg-urgent/12 text-urgent' : 'bg-surface-2 text-ink-soft'
              }`}
            >
              <CalendarClock size={12} aria-hidden />
              <span className="num">
                {format.relative(jalaliDateOfInstant(task.dueAt))}
                {task.hasDueTime ? ` · ${format.time(task.dueAt)}` : ''}
              </span>
            </span>
          ) : null}

          {task.priority > 0 ? (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
              style={{ background: priorityTint(task.priority), color: priorityColor(task.priority) }}
              title={`اولویت: ${TASK_PRIORITY_LABELS[task.priority]}`}
            >
              <Flag size={11} aria-hidden />
              {TASK_PRIORITY_LABELS[task.priority]}
            </span>
          ) : null}

          {task.projectName ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-soft">
              {task.projectName}
            </span>
          ) : null}

          {task.subtaskCount > 0 ? (
            <span className="num inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-soft">
              {format.number(task.subtaskDoneCount)}/{format.number(task.subtaskCount)}
            </span>
          ) : null}

          {task.recurrence ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand">
              <Repeat size={11} aria-hidden />
              {describeRecurrence(task.recurrence, format.digits)}
            </span>
          ) : null}

          {task.tags.map((tag) => (
            <span key={tag.id} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-ink-soft">
              #{tag.name}
            </span>
          ))}
        </div>

        {overdue && onSnooze ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            <ActionChip onClick={() => onSnooze('today')}>به امروز</ActionChip>
            <ActionChip onClick={() => onSnooze('tomorrow')}>به فردا</ActionChip>
            <ActionChip onClick={() => onSnooze('none')} tone="muted">
              بدون تاریخ
            </ActionChip>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100">
        <button
          type="button"
          onClick={onOpen}
          aria-label="ویرایش تسک"
          className="grid size-8 place-items-center rounded-lg text-ink-faint transition hover:bg-surface-2 hover:text-ink"
        >
          <Pencil size={14} aria-hidden />
        </button>
      </div>
    </article>
  );
});

function ActionChip({
  children,
  onClick,
  tone = 'default',
}: {
  children: React.ReactNode;
  onClick: () => void;
  tone?: 'default' | 'muted';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition active:scale-95 ${
        tone === 'muted'
          ? 'border-line text-ink-faint hover:text-urgent'
          : 'border-line bg-surface text-ink-soft hover:border-brand hover:text-brand'
      }`}
    >
      {children}
    </button>
  );
}

function priorityColor(priority: Task['priority']): string {
  return priority === 3 ? '#e0556b' : priority === 2 ? '#e0982f' : '#5aa9e6';
}

function priorityTint(priority: Task['priority']): string {
  return priority === 3 ? 'rgba(224,85,107,0.12)' : priority === 2 ? 'rgba(224,152,47,0.14)' : 'rgba(90,169,230,0.14)';
}
