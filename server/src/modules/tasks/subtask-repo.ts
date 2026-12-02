import type { Db } from '../../db/client.js';
import { boolToInt, nowMs } from '../../db/repo-utils.js';

export interface SubtaskRow {
  id: number;
  taskId: number;
  title: string;
  done: number;
  doneAt: number | null;
  position: number;
}

export function list(db: Db, taskId: number): SubtaskRow[] {
  return db
    .prepare('select id, task_id as taskId, title, done, done_at as doneAt, position from subtasks where task_id = ? order by position asc, id asc')
    .all(taskId) as SubtaskRow[];
}

export function findById(db: Db, id: number): SubtaskRow | undefined {
  return db
    .prepare('select id, task_id as taskId, title, done, done_at as doneAt, position from subtasks where id = ?')
    .get(id) as SubtaskRow | undefined;
}

export function insert(db: Db, input: { taskId: number; title: string; done?: boolean; position?: number }): number {
  const position = input.position ?? ((db.prepare('select coalesce(max(position), -1) as top from subtasks where task_id = ?').get(input.taskId) as { top: number }).top + 1);
  const created = nowMs();
  const info = db
    .prepare('insert into subtasks (task_id, title, done, done_at, position, created_at) values (?, ?, ?, ?, ?, ?)')
    .run(input.taskId, input.title, boolToInt(input.done), input.done ? created : null, position, created);
  return Number(info.lastInsertRowid);
}

export function update(
  db: Db,
  id: number,
  patch: { title?: string; done?: boolean; position?: number },
): number {
  const columns: string[] = [];
  const params: Record<string, unknown> = { id };
  if (patch.title !== undefined) {
    params.title = patch.title;
    columns.push('title = @title');
  }
  if (patch.done !== undefined) {
    params.done = boolToInt(patch.done);
    params.doneAt = patch.done ? nowMs() : null;
    columns.push('done = @done', 'done_at = @doneAt');
  }
  if (patch.position !== undefined) {
    params.position = patch.position;
    columns.push('position = @position');
  }
  if (columns.length === 0) return 0;
  return db.prepare(`update subtasks set ${columns.join(', ')} where id = @id`).run(params).changes;
}

export function remove(db: Db, id: number): number {
  return db.prepare('delete from subtasks where id = ?').run(id).changes;
}
