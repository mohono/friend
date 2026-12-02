import { CheckCheck, Inbox } from 'lucide-react';
import type { Task } from '@friend/shared';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { SkeletonList } from '../../../components/ui/SkeletonList';
import { TaskCard } from './TaskCard';

const EMPTY_COPY: Record<string, { title: string; description: string }> = {
  today: { title: 'برای امروز چیزی نیست', description: 'یک کار به فهرست امروز اضافه کنید؛ حتی یک خط کافی است.' },
  week: { title: 'این هفته خالی است', description: 'تسک‌هایی که سررسیدشان در این هفته است اینجا دیده می‌شوند.' },
  overdue: { title: 'هیچ کاری عقب نیفتاده', description: 'همه‌چیز به‌موقع است. همین را نگه دارید.' },
  inbox: { title: 'صندوق خالی است', description: 'هر کاری که پروژه و تاریخ نداشته باشد به اینجا می‌آید.' },
  done: { title: 'هنوز چیزی انجام نشده', description: 'وقتی یک کار را تیک بزنید، اینجا ثبت می‌شود.' },
  all: { title: 'هنوز تسکی ندارید', description: 'از بالای همین صفحه شروع کنید؛ فقط نوشتن کافی است.' },
};

export function TaskList({
  tasks,
  view,
  todayStart,
  isLoading,
  error,
  onRetry,
  onToggle,
  onOpen,
  onSnooze,
}: {
  tasks: Task[];
  view: string;
  todayStart: number;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
  onSnooze?: (task: Task, to: 'today' | 'tomorrow' | 'none') => void;
}) {
  if (isLoading && tasks.length === 0) return <SkeletonList rows={4} />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (tasks.length === 0) {
    const copy = EMPTY_COPY[view] ?? EMPTY_COPY['all'];
    return (
      <EmptyState
        icon={view === 'done' ? CheckCheck : Inbox}
        title={copy?.title ?? EMPTY_COPY['all']?.title ?? ''}
        description={copy?.description ?? EMPTY_COPY['all']?.description}
      />
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {tasks.map((task) => (
        <li key={task.id}>
          <TaskCard
            task={task}
            done={task.status === 'done'}
            overdue={task.status !== 'done' && task.dueAt !== null && task.dueAt < todayStart}
            onToggle={() => onToggle(task)}
            onOpen={() => onOpen(task)}
            onSnooze={onSnooze ? (to) => onSnooze(task, to) : undefined}
          />
        </li>
      ))}
    </ul>
  );
}
