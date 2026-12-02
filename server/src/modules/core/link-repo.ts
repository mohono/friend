import type { Db } from '../../db/client.js';
import { nowMs } from '../../db/repo-utils.js';

export type LinkKind = 'task' | 'log' | 'note';

export interface LinkRecord {
  id: number;
  fromKind: LinkKind;
  fromId: number;
  toKind: LinkKind;
  toId: number;
  createdAt: number;
}

interface LinkFilters {
  fromKind?: LinkKind;
  fromId?: number;
  toKind?: LinkKind;
  toId?: number;
}

export function list(db: Db, filters: LinkFilters): LinkRecord[] {
  const where: string[] = [];
  const params: Record<string, unknown> = {};
  if (filters.fromKind) {
    where.push('from_kind = @fromKind');
    params.fromKind = filters.fromKind;
  }
  if (filters.fromId !== undefined) {
    where.push('from_id = @fromId');
    params.fromId = filters.fromId;
  }
  if (filters.toKind) {
    where.push('to_kind = @toKind');
    params.toKind = filters.toKind;
  }
  if (filters.toId !== undefined) {
    where.push('to_id = @toId');
    params.toId = filters.toId;
  }
  const clause = where.length ? `where ${where.join(' and ')}` : '';
  return db
    .prepare(
      `select id, from_kind as fromKind, from_id as fromId, to_kind as toKind, to_id as toId,
              created_at as createdAt
       from links ${clause} order by created_at desc limit 500`,
    )
    .all(params) as LinkRecord[];
}

/** Links are symmetric in the UI, so a query for one side returns both directions. */
export function listFor(db: Db, kind: LinkKind, id: number): LinkRecord[] {
  return db
    .prepare(
      `select id, from_kind as fromKind, from_id as fromId, to_kind as toKind, to_id as toId,
              created_at as createdAt
       from links
       where (from_kind = @kind and from_id = @id) or (to_kind = @kind and to_id = @id)
       order by created_at desc`,
    )
    .all({ kind, id }) as LinkRecord[];
}

export function insert(db: Db, link: Omit<LinkRecord, 'id' | 'createdAt'>): LinkRecord {
  const existing = db
    .prepare('select id from links where (from_kind = ? and from_id = ? and to_kind = ? and to_id = ?) or (from_kind = ? and from_id = ? and to_kind = ? and to_id = ?)')
    .get(link.fromKind, link.fromId, link.toKind, link.toId, link.toKind, link.toId, link.fromKind, link.fromId) as
    | { id: number }
    | undefined;
  if (existing) {
    return { ...link, id: existing.id, createdAt: nowMs() };
  }
  const createdAt = nowMs();
  const info = db
    .prepare('insert into links (from_kind, from_id, to_kind, to_id, created_at) values (?, ?, ?, ?, ?)')
    .run(link.fromKind, link.fromId, link.toKind, link.toId, createdAt);
  return { ...link, id: Number(info.lastInsertRowid), createdAt };
}

export function remove(db: Db, id: number): number {
  return db.prepare('delete from links where id = ?').run(id).changes;
}

/** Replaces every link hanging off one endpoint, used when a form submits its whole selection. */
export function replaceFor(
  db: Db,
  fromKind: LinkKind,
  fromId: number,
  toKind: LinkKind,
  toIds: number[],
): void {
  db.prepare('delete from links where (from_kind = ? and from_id = ? and to_kind = ?) or (to_kind = ? and to_id = ? and from_kind = ?)').run(
    fromKind,
    fromId,
    toKind,
    fromKind,
    fromId,
    toKind,
  );
  for (const toId of new Set(toIds)) {
    insert(db, { fromKind, fromId, toKind, toId });
  }
}

export function removeForEntity(db: Db, kind: LinkKind, id: number): number {
  return db
    .prepare('delete from links where (from_kind = ? and from_id = ?) or (to_kind = ? and to_id = ?)')
    .run(kind, id, kind, id).changes;
}
