import type { Space } from '@friend/shared';
import type { Db } from '../../db/client.js';
import { nowMs } from '../../db/repo-utils.js';

export interface ProjectRow {
  id: number;
  name: string;
  space: Space;
  color: string | null;
  openCount: number;
  doneCount: number;
  createdAt: number;
  updatedAt: number;
}

const SELECT = `
  select projects.id,
         projects.name,
         projects.space,
         projects.color,
         projects.created_at as createdAt,
         projects.updated_at as updatedAt,
         (select count(*) from tasks where tasks.project_id = projects.id and tasks.status != 'done') as openCount,
         (select count(*) from tasks where tasks.project_id = projects.id and tasks.status = 'done') as doneCount
  from projects
`;

export function list(db: Db, filters: { space?: Space | 'all' } = {}): ProjectRow[] {
  if (filters.space && filters.space !== 'all') {
    return db.prepare(`${SELECT} where projects.space = @space order by projects.name collate nocase`).all(filters) as ProjectRow[];
  }
  return db.prepare(`${SELECT} order by projects.space, projects.name collate nocase`).all() as ProjectRow[];
}

export function findById(db: Db, id: number): ProjectRow | undefined {
  return db.prepare(`${SELECT} where projects.id = @id`).get({ id }) as ProjectRow | undefined;
}

export function findByName(db: Db, space: Space, name: string): ProjectRow | undefined {
  return db
    .prepare(`${SELECT} where projects.space = ? and projects.name = ? collate nocase`)
    .get(space, name) as ProjectRow | undefined;
}

export function insert(db: Db, input: { name: string; space: Space; color?: string | null }): number {
  const created = nowMs();
  const info = db
    .prepare('insert into projects (name, space, color, created_at, updated_at) values (?, ?, ?, ?, ?)')
    .run(input.name, input.space, input.color ?? null, created, created);
  return Number(info.lastInsertRowid);
}

export function update(db: Db, id: number, patch: { name?: string; color?: string | null }): number {
  const columns: string[] = [];
  const params: Record<string, unknown> = { id, updatedAt: nowMs() };
  if (patch.name !== undefined) {
    params.name = patch.name;
    columns.push('name = @name');
  }
  if ('color' in patch) {
    params.color = patch.color ?? null;
    columns.push('color = @color');
  }
  if (columns.length === 0) return 0;
  columns.push('updated_at = @updatedAt');
  return db.prepare(`update projects set ${columns.join(', ')} where id = @id`).run(params).changes;
}

export function remove(db: Db, id: number): number {
  return db.prepare('delete from projects where id = ?').run(id).changes;
}
