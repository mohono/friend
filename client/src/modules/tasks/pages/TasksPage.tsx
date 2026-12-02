import { Filter, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  dayRange,
  TASK_VIEW_LABELS,
  todayJalali,
  weekRange,
  type Task,
  type TaskView,
} from '@friend/shared';
import { SegmentedControl, type SegmentOption } from '../../../components/ui/SegmentedControl';
import { QuickAddInput } from '../../../components/QuickAddInput';
import { Sheet } from '../../../components/ui/Sheet';
import { useApp } from '../../../app/providers/AppProvider';
import { useFormatter } from '../../../lib/use-formatter';
import { useTags } from '../../../lib/use-tags';
import { TaskCalendar } from '../components/TaskCalendar';
import { TaskDetailSheet } from '../components/TaskDetailSheet';
import { TaskList } from '../components/TaskList';
import { KanbanBoard } from '../components/KanbanBoard';
import { errorMessage } from '../../../lib/errors';
import { useProjects, useSnoozeTask, useTasks, useToggleTaskDone } from '../hooks';

const VIEWS: SegmentOption<TaskView>[] = (Object.keys(TASK_VIEW_LABELS) as TaskView[]).map((value) => ({
  value,
  label: TASK_VIEW_LABELS[value],
}));

const LAYOUTS: SegmentOption<'list' | 'board' | 'calendar'>[] = [
  { value: 'list', label: 'فهرست' },
  { value: 'board', label: 'کانبان' },
  { value: 'calendar', label: 'تقویم' },
];

const PRIORITIES: SegmentOption<'0' | '1' | '2' | '3'>[] = [
  { value: '0', label: 'بی‌اولویت' },
  { value: '1', label: 'کم' },
  { value: '2', label: 'متوسط' },
  { value: '3', label: 'فوری' },
];

export function TasksPage() {
  const { space } = useApp();
  const format = useFormatter();
  const [params, setParams] = useSearchParams();
  // View and layout live in the URL, so a filtered list can be shared or returned to with Back.
  const urlView = params.get('view');
  const urlLayout = params.get('layout');
  const view = (VIEWS.find((option) => option.value === urlView)?.value ?? 'today') as TaskView;
  const layout = (LAYOUTS.find((option) => option.value === urlLayout)?.value ?? 'list') as 'list' | 'board' | 'calendar';
  const setView = (next: TaskView) => setParams((current) => { current.set('view', next); return current; }, { replace: true });
  const setLayout = (next: 'list' | 'board' | 'calendar') => setParams((current) => { current.set('layout', next); return current; }, { replace: true });
  const [query, setQuery] = useState('');
  const [projectId, setProjectId] = useState<number | null>(null);
  const [tagId, setTagId] = useState<number | undefined>(undefined);
  const [priority, setPriority] = useState<'0' | '1' | '2' | '3' | undefined>(undefined);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openTask, setOpenTask] = useState<Task | null>(null);

  const now = Date.now();
  const today = dayRange(todayJalali(now), undefined);
  const week = weekRange(todayJalali(now), undefined);

  const toggle = useToggleTaskDone();
  const snooze = useSnoozeTask();
  const projects = useProjects(space === 'all' ? 'all' : space);
  const tags = useTags('task', space === 'all' ? 'all' : space);

  // The calendar needs dated work across a window, not just one view slice.
  const filters =
    layout === 'calendar'
      ? {
          view: 'all' as TaskView,
          space,
          includeDone: true,
          dueFrom: today.start - 200 * 86_400_000,
          dueTo: week.end + 200 * 86_400_000,
          limit: 500,
          ...(query.trim() ? { q: query.trim() } : {}),
          ...(projectId !== null ? { projectId } : {}),
          ...(tagId ? { tagId } : {}),
          ...(priority ? { priority: Number(priority) } : {}),
        }
      : {
          view,
          space,
          ...(view === 'today' || view === 'week' ? { from: view === 'today' ? today.start : week.start, to: view === 'today' ? today.end : week.end } : {}),
          ...(view === 'overdue' ? { from: today.start } : {}),
          ...(view === 'all' ? { includeDone: true } : {}),
          limit: 300,
          ...(query.trim() ? { q: query.trim() } : {}),
          ...(projectId !== null ? { projectId } : {}),
          ...(tagId ? { tagId } : {}),
          ...(priority ? { priority: Number(priority) } : {}),
        };

  const tasks = useTasks(filters);
  const items = tasks.data?.items ?? [];
  const activeFilters = [projectId !== null, Boolean(tagId), Boolean(priority), Boolean(query.trim())].filter(Boolean).length;

  return (
    <div className="flex flex-col gap-4">
      <QuickAddInput
        key={view === 'inbox' ? 'inbox' : 'dated'}
        taskOnly
        autoFocus={false}
        defaultTaskDate={view === 'inbox' ? 'none' : 'today'}
        project={view === 'inbox' ? undefined : projects.data?.find((project) => project.id === projectId)}
      />

      <div className="flex flex-col gap-2">
        <div className="scroll-x no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1">
          <SegmentedControl options={VIEWS} value={view} onChange={setView} ariaLabel="نمای تسک‌ها" size="sm" />
          <SegmentedControl options={LAYOUTS} value={layout} onChange={setLayout} ariaLabel="نحوه نمایش" size="sm" />
        </div>

        <div className="flex items-center gap-2">
          <label className="relative flex min-w-0 flex-1 items-center">
            <Search size={15} className="pointer-events-none absolute start-3 text-ink-faint" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جستجو در تسک‌ها…"
              aria-label="جستجو در تسک‌ها"
              className="w-full rounded-xl border border-line bg-surface py-2 pe-3 ps-9 text-sm outline-none transition focus:border-brand placeholder:text-ink-faint"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="پاک کردن جستجو"
                className="absolute end-2 grid size-6 place-items-center rounded-lg text-ink-faint hover:text-ink"
              >
                <X size={13} />
              </button>
            ) : null}
          </label>

          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className={`relative grid size-9 shrink-0 place-items-center rounded-xl border transition ${
              activeFilters ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-ink-soft hover:text-ink'
            }`}
            aria-label="فیلترها"
          >
            <Filter size={15} aria-hidden />
            {activeFilters > 0 ? (
              <span className="num absolute -end-1 -top-1 grid size-4 place-items-center rounded-full bg-brand text-[9px] font-bold text-white">
                {format.number(activeFilters)}
              </span>
            ) : null}
          </button>
        </div>

        <p className="num px-1 text-[11px] text-ink-faint">
          {format.number(tasks.data?.total ?? 0)} مورد
          {tasks.isFetching ? ' · در حال به‌روزرسانی' : ''}
        </p>
      </div>

      {layout === 'list' ? (
        <TaskList
          tasks={items}
          view={view}
          todayStart={today.start}
          isLoading={tasks.isLoading}
          error={tasks.isError ? errorMessage(tasks.error) : null}
          onRetry={() => void tasks.refetch()}
          onToggle={(task) => {
            if (!toggle.isPending) toggle.mutate({ id: task.id, status: task.status });
          }}
          onOpen={setOpenTask}
          onSnooze={(task, to) => snooze.mutate({ id: task.id, to })}
        />
      ) : null}

      {layout === 'board' ? <KanbanBoard tasks={items} onOpen={setOpenTask} /> : null}
      {layout === 'calendar' ? <TaskCalendar tasks={items} onOpen={setOpenTask} /> : null}

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="فیلترها">
        <div className="flex flex-col gap-5">
          <FilterGroup label="پروژه">
            <div className="flex flex-wrap gap-1.5">
              <Chip active={projectId === null} onClick={() => setProjectId(null)}>
                همه
              </Chip>
              {(projects.data ?? []).map((project) => (
                <Chip key={project.id} active={projectId === project.id} onClick={() => setProjectId(project.id)}>
                  {project.name}
                </Chip>
              ))}
            </div>
          </FilterGroup>

          <FilterGroup label="برچسب">
            <div className="flex flex-wrap gap-1.5">
              <Chip active={!tagId} onClick={() => setTagId(undefined)}>
                همه
              </Chip>
              {(tags.data ?? []).map((tag) => (
                <Chip key={tag.id} active={tagId === tag.id} onClick={() => setTagId(tag.id)}>
                  #{tag.name}
                </Chip>
              ))}
            </div>
          </FilterGroup>

          <FilterGroup label="اولویت">
            <SegmentedControl
              options={[{ value: 'none' as const, label: 'همه' }, ...PRIORITIES]}
              value={(priority ?? 'none') as 'none' | '0' | '1' | '2' | '3'}
              onChange={(value) => setPriority(value === 'none' ? undefined : value)}
              ariaLabel="اولویت"
              size="sm"
            />
          </FilterGroup>

          <button
            type="button"
            onClick={() => {
              setProjectId(null);
              setTagId(undefined);
              setPriority(undefined);
              setQuery('');
              setFiltersOpen(false);
            }}
            className="rounded-xl border border-line py-2 text-sm font-semibold text-ink-soft transition hover:text-ink"
          >
            پاک کردن فیلترها
          </button>
        </div>
      </Sheet>

      {openTask ? <TaskDetailSheet task={openTask} onClose={() => setOpenTask(null)} /> : null}
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-bold text-ink-faint">{label}</h3>
      {children}
    </section>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
        active ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-soft hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}
