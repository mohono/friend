import {
  normalizeForSearch,
  type RecurrenceRule,
  type RecurrenceUnit,
  type SpaceFilter,
  type Task,
  type TaskStatus,
  type TaskView,
} from '@friend/shared';
import type { Db } from '../../db/client.js';
import { boolToInt, nowMs, parseJsonArray } from '../../db/repo-utils.js';

export interface TaskRow {
  id: number;
  title: string;
  description: string;
  status: TaskStatus;
  space: 'work' | 'personal';
  projectId: number | null;
  projectName: string | null;
  priority: number;
  dueAt: number | null;
  hasDueTime: number;
  estimatedMinutes: number | null;
  recurrence: RecurrenceRule | null;
  recurrenceInterval: number | null;
  recurrenceUnit: RecurrenceUnit | null;
  recurrenceWeekdays: string | null;
  parentId: number | null;
  completedAt: number | null;
  position: number;
  createdAt: number;
  updatedAt: number;
}

export interface TaskFilters {
  view?: TaskView;
  space?: SpaceFilter;
  status?: TaskStatus;
  projectId?: number | null;
  tagId?: number;
  priority?: number;
  q?: string;
  /** Tehran day/week bounds, computed by the client and passed as epoch ranges. */
  from?: number;
  to?: number;
  dueFrom?: number;
  dueTo?: number;
  includeDone?: boolean;
  sort?: 'due' | 'priority' | 'created' | 'manual' | 'title';
  limit?: number;
  offset?: number;
}

export interface NewTask {
  title: string;
  description?: string;
  status?: TaskStatus;
  space: 'work' | 'personal';
  projectId?: number | null;
  priority?: number;
  dueAt?: number | null;
  hasDueTime?: boolean;
  estimatedMinutes?: number | null;
  recurrence?: RecurrenceRule | null;
  recurrenceInterval?: number | null;
  recurrenceUnit?: RecurrenceUnit | null;
  recurrenceWeekdays?: number[] | null;
  parentId?: number | null;
  position?: number;
}

const FROM = `from tasks
  left join projects on projects.id = tasks.project_id`;

const SELECT = `
  select tasks.id,
         tasks.title,
         tasks.description,
         tasks.status,
         tasks.space,
         tasks.project_id as projectId,
         projects.name as projectName,
         tasks.priority,
         tasks.due_at as dueAt,
         tasks.has_due_time as hasDueTime,
         tasks.estimated_minutes as estimatedMinutes,
         tasks.recurrence,
         tasks.recurrence_interval as recurrenceInterval,
         tasks.recurrence_unit as recurrenceUnit,
         tasks.recurrence_weekdays as recurrenceWeekdays,
         tasks.parent_id as parentId,
         tasks.completed_at as completedAt,
         tasks.position,
         tasks.created_at as createdAt,
         tasks.updated_at as updatedAt
`;

const SORTS: Record<NonNullable<TaskFilters['sort']>, string> = {
  due: 'case when tasks.due_at is null then 1 else 0 end, tasks.due_at asc, tasks.priority desc',
  priority: 'tasks.priority desc, case when tasks.due_at is null then 1 else 0 end, tasks.due_at asc',
  created: 'tasks.created_at desc',
  manual: 'tasks.position asc, tasks.created_at desc',
  title: 'tasks.title collate nocase asc',
};

/** FTS5 phrase-prefix query, or null when nothing searchable is left after normalising. */
export function buildFtsMatch(input: string): string | null {
  const terms = normalizeForSearch(input)
    .split(' ')
    .map((term) => term.replace(/["*:()^{}-]/g, ''))
    .filter((term => /[\p{L}\p{N}]/u.test(term)))
    .slice(0, 8);
  if (terms.length === 0) return null;
  return terms.map((term) => `"${term}"*`).join(' ');
}

function buildWhere(filters: TaskFilters, params: Record<string, unknown>): string[] {
  const where: string[] = [];

  switch (filters.view) {
    case 'done':
      where.push("tasks.status = 'done'");
      break;
    case 'inbox':
      // Uncategorised means neither a project nor a date; anything triaged leaves the inbox.
      where.push('tasks.project_id is null and tasks.due_at is null');
      if (filters.includeDone !== true) where.push("tasks.status != 'done'");
      break;
    case 'today':
    case 'week':
      if (filters.includeDone !== true) where.push("tasks.status != 'done'");
      if (filters.from !== undefined && filters.to !== undefined) {
        where.push('tasks.due_at >= @rangeFrom and tasks.due_at < @rangeTo');
        params.rangeFrom = filters.from;
        params.rangeTo = filters.to;
      }
      break;
    case 'overdue':
      where.push("tasks.status != 'done' and tasks.due_at is not null");
      if (filters.from !== undefined) {
        where.push('tasks.due_at < @overdueBefore');
        params.overdueBefore = filters.from;
      }
      break;
    default:
      if (filters.includeDone === false) where.push("tasks.status != 'done'");
      break;
  }

  if (filters.status) {
    where.push('tasks.status = @status');
    params.status = filters.status;
  }
  if (filters.space && filters.space !== 'all') {
    where.push('tasks.space = @space');
    params.space = filters.space;
  }
  if (filters.projectId === null) where.push('tasks.project_id is null');
  else if (filters.projectId !== undefined) {
    where.push('tasks.project_id = @projectId');
    params.projectId = filters.projectId;
  }
  if (filters.tagId !== undefined) {
    where.push('exists (select 1 from task_tags where task_tags.task_id = tasks.id and task_tags.tag_id = @tagId)');
    params.tagId = filters.tagId;
  }
  if (filters.priority !== undefined) {
    where.push('tasks.priority = @priority');
    params.priority = filters.priority;
  }
  if (filters.dueFrom !== undefined) {
    where.push('tasks.due_at >= @dueFrom');
    params.dueFrom = filters.dueFrom;
  }
  if (filters.dueTo !== undefined) {
    where.push('tasks.due_at < @dueTo');
    params.dueTo = filters.dueTo;
  }

  return where;
}

/**
 * FTS runs first, ordered by relevance; when it finds nothing the query degrades to a normalised
 * substring scan, so a mid-word Persian fragment still returns results instead of an empty list.
 */
export function query(db: Db, filters: TaskFilters): { rows: TaskRow[]; total: number } {
  const params: Record<string, unknown> = {};
  const base = buildWhere(filters, params);
  const sort = SORTS[filters.sort ?? 'due'];
  const limit = filters.limit ?? 200;
  const offset = filters.offset ?? 0;

  const run = (join: string, order: string) => {
    const clause = base.length > 0 ? `where ${base.join(' and ')}` : '';
    const from = `${FROM} ${join}`;
    const total = (db.prepare(`select count(*) as total ${from} ${clause}`).get(params) as { total: number }).total;
    const rows = db
      .prepare(`${SELECT} ${from} ${clause} order by ${order}, tasks.id desc limit @limit offset @offset`)
      .all({ ...params, limit, offset }) as TaskRow[];
    return { rows, total };
  };

  if (!filters.q) return run('', sort);

  const match = buildFtsMatch(filters.q);
  if (match) {
    params.match = match;
    const result = run(
      'join (select rowid as rid, bm25(tasks_fts, 5.0, 1.0) as rank from tasks_fts where tasks_fts match @match) fts on fts.rid = tasks.id',
      'fts.rank asc',
    );
    if (result.rows.length > 0) return result;
    delete params.match;
  }
  params.term = `%${normalizeForSearch(filters.q)}%`;
  base.push("(tasks.search_title like @term escape '\\' or tasks.search_body like @term escape '\\')");
  // Substring fallback: title hits first, then the chosen sort.
  return run('', `(case when tasks.search_title like @term escape '\\' then 0 else 1 end), ${sort}`);
}

export function findById(db: Db, id: number): TaskRow | undefined {
  return db.prepare(`${SELECT} ${FROM} where tasks.id = @id`).get({ id }) as TaskRow | undefined;
}

export function insert(db: Db, task: NewTask): number {
  const created = nowMs();
  const info = db
    .prepare(
      `insert into tasks (
         title, description, status, space, project_id, priority, due_at, has_due_time,
         estimated_minutes, recurrence, recurrence_interval, recurrence_unit, recurrence_weekdays,
         parent_id, position, search_title, search_body, created_at, updated_at
       ) values (
         @title, @description, @status, @space, @projectId, @priority, @dueAt, @hasDueTime,
         @estimatedMinutes, @recurrence, @recurrenceInterval, @recurrenceUnit, @recurrenceWeekdays,
         @parentId, @position, @searchTitle, @searchBody, @createdAt, @updatedAt
       )`,
    )
    .run({
      title: task.title,
      description: task.description ?? '',
      status: task.status ?? 'todo',
      space: task.space,
      projectId: task.projectId ?? null,
      priority: task.priority ?? 0,
      dueAt: task.dueAt ?? null,
      hasDueTime: boolToInt(task.hasDueTime),
      estimatedMinutes: task.estimatedMinutes ?? null,
      recurrence: task.recurrence ?? null,
      recurrenceInterval: task.recurrenceInterval ?? null,
      recurrenceUnit: task.recurrenceUnit ?? null,
      recurrenceWeekdays: task.recurrenceWeekdays ? JSON.stringify(task.recurrenceWeekdays) : null,
      parentId: task.parentId ?? null,
      position: task.position ?? 0,
      searchTitle: normalizeForSearch(task.title),
      searchBody: normalizeForSearch(task.description ?? ''),
      createdAt: created,
      updatedAt: created,
    });
  return Number(info.lastInsertRowid);
}

/** Writes only the keys present in `patch`, keeping the search mirrors in step with the text. */
export function update(db: Db, id: number, patch: Partial<NewTask> & { completedAt?: number | null }): number {
  const columns: string[] = [];
  const params: Record<string, unknown> = { id, updatedAt: nowMs() };
  const direct: Record<string, string> = {
    title: 'title',
    description: 'description',
    status: 'status',
    space: 'space',
    projectId: 'project_id',
    priority: 'priority',
    dueAt: 'due_at',
    estimatedMinutes: 'estimated_minutes',
    recurrence: 'recurrence',
    recurrenceInterval: 'recurrence_interval',
    recurrenceUnit: 'recurrence_unit',
    parentId: 'parent_id',
    position: 'position',
    completedAt: 'completed_at',
  };
  for (const [key, column] of Object.entries(direct)) {
    if (!(key in patch)) continue;
    params[key] = (patch as Record<string, unknown>)[key] ?? null;
    columns.push(`${column} = @${key}`);
  }
  if ('hasDueTime' in patch) {
    params.hasDueTime = boolToInt(patch.hasDueTime);
    columns.push('has_due_time = @hasDueTime');
  }
  if ('recurrenceWeekdays' in patch) {
    params.recurrenceWeekdays = patch.recurrenceWeekdays ? JSON.stringify(patch.recurrenceWeekdays) : null;
    columns.push('recurrence_weekdays = @recurrenceWeekdays');
  }
  if ('title' in patch) {
    params.searchTitle = normalizeForSearch(patch.title ?? '');
    columns.push('search_title = @searchTitle');
  }
  if ('description' in patch) {
    params.searchBody = normalizeForSearch(patch.description ?? '');
    columns.push('search_body = @searchBody');
  }
  if (columns.length === 0) return 0;
  columns.push('updated_at = @updatedAt');
  return db.prepare(`update tasks set ${columns.join(', ')} where id = @id`).run(params).changes;
}

export function remove(db: Db, id: number): number {
  return db.prepare('delete from tasks where id = ?').run(id).changes;
}

/**
 * Reopening a recurring task deletes the occurrence it generated *if the user never touched it*,
 * so undoing a check-off does not leave a duplicate behind. Edited copies are left alone.
 */
export function deleteUntouchedCopies(db: Db, parentId: number, title: string): number {
  return db
    .prepare("delete from tasks where parent_id = ? and status = 'todo' and title = ? and description = ''")
    .run(parentId, title).changes;
}

export function tagPairs(db: Db, ids: number[]): Map<number, { id: number; name: string }[]> {
  const result = new Map<number, { id: number; name: string }[]>();
  if (ids.length === 0) return result;
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(
      `select task_tags.task_id as taskId, tags.id, tags.name
       from task_tags join tags on tags.id = task_tags.tag_id
       where task_tags.task_id in (${placeholders})
       order by tags.name collate nocase`,
    )
    .all(...ids) as { taskId: number; id: number; name: string }[];
  for (const row of rows) {
    const list = result.get(row.taskId) ?? [];
    list.push({ id: row.id, name: row.name });
    result.set(row.taskId, list);
  }
  return result;
}

export function subtaskTotals(db: Db, ids: number[]): Map<number, { total: number; done: number }> {
  const result = new Map<number, { total: number; done: number }>();
  if (ids.length === 0) return result;
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(
      `select task_id as taskId, count(*) as total, coalesce(sum(done), 0) as done
       from subtasks where task_id in (${placeholders}) group by task_id`,
    )
    .all(...ids) as { taskId: number; total: number; done: number }[];
  for (const row of rows) result.set(row.taskId, { total: row.total, done: row.done });
  return result;
}

export interface TaskStatsResult {
  open: number;
  dueInRange: number;
  completedInRange: number;
  overdue: number;
  estimatedMinutes: number;
  byStatus: Record<TaskStatus, number>;
  bySpace: Record<'work' | 'personal', number>;
}

export function stats(db: Db, range: { from: number; to: number }): TaskStatsResult {
  const byStatus: Record<TaskStatus, number> = { todo: 0, doing: 0, done: 0 };
  for (const row of db.prepare('select status, count(*) as total from tasks group by status').all() as {
    status: TaskStatus;
    total: number;
  }[]) {
    byStatus[row.status] = row.total;
  }

  const bySpace = { work: 0, personal: 0 };
  for (const row of db
    .prepare("select space, count(*) as total from tasks where status != 'done' group by space")
    .all() as { space: 'work' | 'personal'; total: number }[]) {
    bySpace[row.space] = row.total;
  }

  const numbers = db
    .prepare(
      `select
         (select count(*) from tasks where status != 'done') as open,
         (select count(*) from tasks where status != 'done' and due_at >= @from and due_at < @to) as dueInRange,
         (select count(*) from tasks where status = 'done' and completed_at >= @from and completed_at < @to) as completedInRange,
         (select count(*) from tasks where status != 'done' and due_at is not null and due_at < @from) as overdue,
         (select coalesce(sum(estimated_minutes), 0) from tasks where status != 'done' and due_at >= @from and due_at < @to) as estimatedMinutes`,
    )
    .get({ from: range.from, to: range.to }) as Pick<
    TaskStatsResult,
    'open' | 'dueInRange' | 'completedInRange' | 'overdue' | 'estimatedMinutes'
  >;

  return { ...numbers, byStatus, bySpace };
}

export function parseWeekdays(raw: string | null | undefined): number[] | null {
  if (!raw) return null;
  const parsed = parseJsonArray<number>(raw);
  return parsed.length > 0 ? parsed : null;
}
