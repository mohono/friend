import {
  DEFAULT_SETTINGS,
  addJalaliDays,
  jalaliDateOfInstant,
  jalaliStartOfDay,
  nextOccurrenceMs,
  todayJalali,
  type AppSettings,
  type RecurrenceConfig,
  type RecurrenceUnit,
  type Subtask,
  type Task,
  type TaskPriority,
  type TaskStats,
  type TaskStatus,
} from '@friend/shared';
import { notFound } from '../../errors.js';
import type { ModuleContext } from '../types.js';
import * as projects from './project-repo.js';
import * as repo from './task-repo.js';
import type { NewTask, TaskFilters, TaskRow } from './task-repo.js';
import * as subtasks from './subtask-repo.js';

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  space?: 'work' | 'personal';
  status?: TaskStatus;
  projectId?: number | null;
  priority?: TaskPriority;
  dueAt?: number | null;
  hasDueTime?: boolean;
  estimatedMinutes?: number | null;
  recurrence?: RecurrenceConfig | null;
  tagIds?: number[];
  position?: number;
}

export type UpdateTaskInput = Partial<CreateTaskInput>;

/** The API carries recurrence as one object; the table keeps four flat columns. */
function flattenRecurrence(config: RecurrenceConfig | null | undefined): Partial<NewTask> {
  if (!config || config.rule === 'none') {
    return { recurrence: null, recurrenceInterval: null, recurrenceUnit: null, recurrenceWeekdays: null };
  }
  const unit: RecurrenceUnit =
    config.unit ?? (config.rule === 'weekly' ? 'week' : config.rule === 'monthly' ? 'month' : 'day');
  return {
    recurrence: config.rule,
    recurrenceInterval: Math.max(1, Math.floor(config.interval ?? 1)),
    recurrenceUnit: unit,
    recurrenceWeekdays: config.rule === 'weekly' ? (config.weekdays ?? null) : null,
  };
}

function mapSubtask(row: { id: number; taskId: number; title: string; done: number; doneAt: number | null; position: number }): Subtask {
  return { id: row.id, taskId: row.taskId, title: row.title, done: row.done === 1, doneAt: row.doneAt, position: row.position };
}

function toTask(row: TaskRow, tags: Task['tags'], totals: { total: number; done: number }, items: Subtask[]): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    space: row.space,
    projectId: row.projectId,
    projectName: row.projectName,
    priority: row.priority as TaskPriority,
    dueAt: row.dueAt,
    hasDueTime: row.hasDueTime === 1,
    estimatedMinutes: row.estimatedMinutes,
    recurrence: row.recurrence
      ? {
          rule: row.recurrence,
          interval: row.recurrenceInterval ?? 1,
          unit: row.recurrenceUnit ?? undefined,
          weekdays: repo.parseWeekdays(row.recurrenceWeekdays) ?? undefined,
        }
      : null,
    parentId: row.parentId,
    completedAt: row.completedAt,
    position: row.position,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tags,
    subtasks: items,
    subtaskCount: totals.total,
    subtaskDoneCount: totals.done,
  };
}

export class TaskService {
  constructor(private readonly ctx: ModuleContext) {}

  private get db() {
    return this.ctx.db;
  }

  private settings(): AppSettings {
    return this.ctx.settings.getAll();
  }

  /** Explicit space wins; otherwise the last one the user worked in, then the default. */
  private spaceFor(space?: 'work' | 'personal'): 'work' | 'personal' {
    if (space) return space;
    const settings = this.settings();
    return settings.lastUsedSpace ?? settings.defaultSpace ?? DEFAULT_SETTINGS.defaultSpace;
  }

  list(filters: TaskFilters): { items: Task[]; total: number } {
    const { rows, total } = repo.query(this.db, filters);
    const ids = rows.map((row) => row.id);
    const tags = repo.tagPairs(this.db, ids);
    const totals = repo.subtaskTotals(this.db, ids);
    return {
      total,
      items: rows.map((row) => toTask(row, tags.get(row.id) ?? [], totals.get(row.id) ?? { total: 0, done: 0 }, [])),
    };
  }

  get(id: number): Task {
    const row = repo.findById(this.db, id);
    if (!row) throw notFound('تسک');
    return this.hydrate(row);
  }

  private hydrate(row: TaskRow): Task {
    const id = row.id;
    return toTask(
      row,
      repo.tagPairs(this.db, [id]).get(id) ?? [],
      repo.subtaskTotals(this.db, [id]).get(id) ?? { total: 0, done: 0 },
      subtasks.list(this.db, id).map(mapSubtask),
    );
  }

  create(input: CreateTaskInput): Task {
    const settings = this.settings();
    const space = this.spaceFor(input.space);
    const projectId = input.projectId ?? null;
    if (projectId && !projects.findById(this.db, projectId)) throw notFound('پروژه');

    const id = repo.insert(this.db, {
      title: input.title,
      description: input.description ?? '',
      status: input.status ?? 'todo',
      space,
      projectId,
      priority: input.priority ?? settings.defaultTaskPriority,
      dueAt: input.dueAt ?? null,
      hasDueTime: input.hasDueTime ?? false,
      estimatedMinutes: input.estimatedMinutes ?? null,
      ...flattenRecurrence(input.recurrence),
      position: input.position ?? 0,
    });

    if (input.tagIds?.length) this.ctx.tags.replace('task', id, input.tagIds);
    if (settings.lastUsedSpace !== space) this.ctx.settings.patch({ lastUsedSpace: space });

    const task = this.get(id);
    // Creating something already checked off still owes the day a timeline entry.
    if (task.status === 'done') this.announceCompletion(task);
    return task;
  }

  update(id: number, input: UpdateTaskInput): Task {
    const before = repo.findById(this.db, id);
    if (!before) throw notFound('تسک');
    if (input.projectId && !projects.findById(this.db, input.projectId)) throw notFound('پروژه');

    const { tagIds, status, recurrence, ...rest } = input;
    repo.update(
      this.db,
      id,
      { ...rest, ...(recurrence !== undefined ? flattenRecurrence(recurrence) : {}) } as Partial<NewTask>,
    );
    if (tagIds) this.ctx.tags.replace('task', id, tagIds);

    // Status changes carry side effects (auto-log, next occurrence), so they go through setStatus.
    if (status && status !== before.status) return this.setStatus(id, status);
    const after = repo.findById(this.db, id);
    if (!after) throw notFound('تسک');
    return this.hydrate(after);
  }

  setStatus(id: number, status: TaskStatus, options: { autoLog?: boolean } = {}): Task {
    const before = repo.findById(this.db, id);
    if (!before) throw notFound('تسک');
    if (before.status === status) return this.get(id);

    repo.update(this.db, id, { status, completedAt: status === 'done' ? Date.now() : null });
    const task = this.get(id);

    if (status === 'done') {
      this.spawnNextOccurrence(task);
      this.announceCompletion(task, options.autoLog);
      return task;
    }

    // Reopening deletes only a generated copy nobody touched yet, never edited work.
    const generated = this.db
      .prepare("select id, title, description from tasks where parent_id = ? and status = 'todo'")
      .all(id) as { id: number; title: string; description: string }[];
    for (const row of generated) {
      if (row.title === before.title && row.description === before.description) repo.remove(this.db, row.id);
    }
    this.ctx.bus.emit('task.reopened', { taskId: id, status: status === 'doing' ? 'doing' : 'todo' });
    return task;
  }

  private announceCompletion(task: Task, autoLog?: boolean): void {
    this.ctx.bus.emit('task.completed', {
      taskId: task.id,
      title: task.title,
      space: task.space,
      completedAt: task.completedAt ?? Date.now(),
      estimatedMinutes: task.estimatedMinutes,
      recurring: task.recurrence != null,
      autoLog: autoLog ?? null,
    });
  }

  /** A recurring task files itself again at the next due slot; the original stays done. */
  private spawnNextOccurrence(task: Task): void {
    if (!task.recurrence) return;
    const nextDue = nextOccurrenceMs(task.dueAt ?? Date.now(), task.recurrence);
    if (nextDue === null) return;

    const id = repo.insert(this.db, {
      title: task.title,
      description: task.description,
      status: 'todo',
      space: task.space,
      projectId: task.projectId,
      priority: task.priority,
      dueAt: nextDue,
      hasDueTime: task.hasDueTime,
      estimatedMinutes: task.estimatedMinutes,
      ...flattenRecurrence(task.recurrence),
      parentId: task.id,
    });
    this.ctx.tags.replace('task', id, task.tags.map((tag) => tag.id));
  }

  /** Overdue actions: pull the deadline to today/tomorrow, or clear it. */
  snooze(id: number, target: 'today' | 'tomorrow' | 'none', nowMs = Date.now()): Task {
    const row = repo.findById(this.db, id);
    if (!row) throw notFound('تسک');
    if (target === 'none') {
      repo.update(this.db, id, { dueAt: null, hasDueTime: false });
      return this.get(id);
    }

    const date = addJalaliDays(todayJalali(nowMs), target === 'tomorrow' ? 1 : 0);
    const dayStart = jalaliStartOfDay(date);
    const hasTime = row.hasDueTime === 1;
    let dueAt = dayStart;
    if (hasTime && row.dueAt !== null) {
      const previousStart = jalaliStartOfDay(jalaliDateOfInstant(row.dueAt));
      dueAt = dayStart + (row.dueAt - previousStart);
    }
    repo.update(this.db, id, { dueAt, hasDueTime: hasTime });
    return this.get(id);
  }

  remove(id: number): void {
    if (!repo.findById(this.db, id)) throw notFound('تسک');
    repo.remove(this.db, id);
    this.ctx.links.removeAllFor('task', id);
    this.ctx.bus.emit('task.deleted', { taskId: id });
  }

  stats(range: { from: number; to: number }): TaskStats & { range: { from: number; to: number } } {
    const result = repo.stats(this.db, range);
    return {
      range,
      total: result.byStatus.todo + result.byStatus.doing + result.byStatus.done,
      byStatus: result.byStatus,
      bySpace: result.bySpace,
      completedInRange: result.completedInRange,
      overdueOpen: result.overdue,
      estimatedMinutes: result.estimatedMinutes,
    };
  }

  projects(space?: 'work' | 'personal' | 'all') {
    return projects.list(this.db, { space });
  }

  createProject(input: { name: string; space: 'work' | 'personal'; color?: string | null }) {
    const existing = projects.findByName(this.db, input.space, input.name);
    if (existing) return existing;
    const id = projects.insert(this.db, input);
    const created = projects.findById(this.db, id);
    if (!created) throw notFound('پروژه');
    return created;
  }

  updateProject(id: number, patch: { name?: string; color?: string | null }) {
    if (!projects.findById(this.db, id)) throw notFound('پروژه');
    projects.update(this.db, id, patch);
    const row = projects.findById(this.db, id);
    if (!row) throw notFound('پروژه');
    return row;
  }

  removeProject(id: number): void {
    if (!projects.findById(this.db, id)) throw notFound('پروژه');
    projects.remove(this.db, id);
  }

  addSubtask(taskId: number, input: { title: string; done?: boolean; position?: number }): Subtask {
    if (!repo.findById(this.db, taskId)) throw notFound('تسک');
    const id = subtasks.insert(this.db, { taskId, ...input });
    return mapSubtask(subtasks.findById(this.db, id)!);
  }

  updateSubtask(id: number, patch: { title?: string; done?: boolean; position?: number }): Subtask {
    if (!subtasks.findById(this.db, id)) throw notFound('زیرتسک');
    subtasks.update(this.db, id, patch);
    return mapSubtask(subtasks.findById(this.db, id)!);
  }

  removeSubtask(id: number): void {
    if (!subtasks.findById(this.db, id)) throw notFound('زیرتسک');
    subtasks.remove(this.db, id);
  }
}
