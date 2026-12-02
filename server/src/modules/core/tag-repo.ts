import type { Db } from '../../db/client.js';
import { nowMs } from '../../db/repo-utils.js';

export interface TagRecord {
  id: number;
  kind: 'task' | 'note' | 'log';
  space: 'work' | 'personal' | 'any';
  name: string;
  createdAt: number;
}

interface TagFilters {
  kind?: TagRecord['kind'];
  space?: 'work' | 'personal' | 'any' | 'all';
  q?: string;
  limit?: number;
  offset?: number;
}

export function list(db: Db, filters: TagFilters): TagRecord[] {
  const where: string[] = [];
  const params: Record<string, unknown> = {};
  if (filters.kind) {
    where.push('kind = @kind');
    params.kind = filters.kind;
  }
  if (filters.space && filters.space !== 'all') {
    where.push('(space = @space or space = \'any\')');
    params.space = filters.space;
  }
  if (filters.q) {
    where.push('lower(name) like @pattern escape \'\\\\\'');
    params.pattern = `%${filters.q.toLowerCase()}%`;
  }
  params.limit = filters.limit ?? 200;
  params.offset = filters.offset ?? 0;

  const clause = where.length ? `where ${where.join(' and ')}` : '';
  return db
    .prepare(`select id, kind, space, name, created_at as createdAt from tags ${clause} order by name collate nocase limit @limit offset @offset`)
    .all(params) as TagRecord[];
}

export function findById(db: Db, id: number): TagRecord | undefined {
  return db
    .prepare('select id, kind, space, name, created_at as createdAt from tags where id = ?')
    .get(id) as TagRecord | undefined;
}

export function findByName(db: Db, kind: TagRecord['kind'], space: TagRecord['space'], name: string): TagRecord | undefined {
  return db
    .prepare('select id, kind, space, name, created_at as createdAt from tags where kind = ? and space = ? and name = ? collate nocase')
    .get(kind, space, name) as TagRecord | undefined;
}

export function insert(db: Db, tag: Omit<TagRecord, 'id' | 'createdAt'> & { createdAt?: number }): TagRecord {
  const createdAt = tag.createdAt ?? nowMs();
  const info = db
    .prepare('insert into tags (kind, space, name, created_at) values (?, ?, ?, ?)')
    .run(tag.kind, tag.space, tag.name, createdAt);
  return { ...tag, id: Number(info.lastInsertRowid), createdAt };
}

export function remove(db: Db, id: number): number {
  return db.prepare('delete from tags where id = ?').run(id).changes;
}
