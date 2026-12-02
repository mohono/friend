import { ChevronLeft, ChevronRight } from 'lucide-react';
import { TASK_STATUS_LABELS, type Task, type TaskStatus } from '@friend/shared';
import { useFormatter } from '../../../lib/use-formatter';
import { useSetTaskStatus } from '../hooks';

const COLUMNS: { status: TaskStatus; label: string; accent: string }[] = (
  Object.keys(TASK_STATUS_LABELS) as TaskStatus[]
).map((status) => ({
  status,
  label: TASK_STATUS_LABELS[status],
  accent: status === 'todo' ? 'var(--color-ink-faint)' : status === 'doing' ? 'var(--color-brand)' : 'var(--color-good)',
}));

function neighbour(status: TaskStatus, direction: 1 | -1): TaskStatus | null {
  const index = COLUMNS.findIndex((column) => column.status === status);
  const next = COLUMNS[index + direction];
  return next ? next.status : null;
}

/**
 * Kanban by status. Desktop can drag a card between columns; on a phone the chevrons move it one
 * step, which is far easier than dragging on a small screen.
 */
export function KanbanBoard({ tasks, onOpen }: { tasks: Task[]; onOpen: (task: Task) => void }) {
  const format = useFormatter();
  const setStatus = useSetTaskStatus();

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {COLUMNS.map((column) => {
        const items = tasks.filter((task) => task.status === column.status);
        return (
          <section
            key={column.status}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const id = Number(event.dataTransfer.getData('text/plain'));
              const task = tasks.find((item) => item.id === id);
              if (task && task.status !== column.status) setStatus.mutate({ id: task.id, status: column.status });
            }}
            className="rounded-2xl border border-line bg-surface/70 p-2.5"
            aria-label={`ستون ${column.label}`}
          >
            <header className="mb-2 flex items-center justify-between px-1">
              <h3 className="flex items-center gap-2 text-xs font-bold" style={{ color: column.accent }}>
                <span className="size-2 rounded-full" style={{ background: column.accent }} aria-hidden />
                {column.label}
              </h3>
              <span className="num rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-soft">
                {format.number(items.length)}
              </span>
            </header>

            <ul className="flex min-h-24 flex-col gap-2">
              {items.map((task) => (
                <li key={task.id}>
                  <article
                    draggable
                    onDragStart={(event) => event.dataTransfer.setData('text/plain', String(task.id))}
                    className="card animate-[var(--animate-rise)] px-3 py-2.5 transition hover:shadow-[var(--shadow-lift)]"
                  >
                    <button type="button" onClick={() => onOpen(task)} className="flex w-full items-start gap-2 text-start">
                      <span
                        className={`mt-1 size-2 shrink-0 rounded-full ${task.space === 'work' ? 'bg-work' : 'bg-personal'}`}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm font-semibold leading-snug ${task.status === 'done' ? 'line-through opacity-70' : ''}`}>
                          {task.title}
                        </span>
                        {task.dueAt ? (
                          <span className="num mt-1 block text-[11px] text-ink-faint">
                            {format.date(task.dueAt, { withYear: false, withWeekday: true })}
                          </span>
                        ) : null}
                      </span>
                    </button>

                    <div className="mt-2 flex items-center justify-end gap-1">
                      {([-1, 1] as const).map((direction) => {
                        const target = neighbour(task.status, direction);
                        if (!target) return null;
                        const label = COLUMNS.find((item) => item.status === target)?.label ?? '';
                        return (
                          <button
                            key={target}
                            type="button"
                            onClick={() => setStatus.mutate({ id: task.id, status: target })}
                            aria-label={`انتقال به ${label}`}
                            title={`انتقال به ${label}`}
                            className="grid size-7 place-items-center rounded-lg border border-line text-ink-faint transition hover:border-brand hover:text-brand active:scale-95"
                          >
                            {direction === 1 ? <ChevronLeft size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
                          </button>
                        );
                      })}
                    </div>
                  </article>
                </li>
              ))}

              {items.length === 0 ? (
                <li className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-ink-faint">
                  {column.status === 'done' ? 'هنوز چیزی تمام نشده' : 'اینجا خالی است'}
                </li>
              ) : null}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
