import type { Db } from '../../db/client.js';
import { nowMs } from '../../db/repo-utils.js';

export interface FolderRow {
  id: number;
  name: string;
  parentId: number;
  noteCount: number;
  createdAt: number;
  updatedAt: number;
}

const SELECT = `select id, name, parent_id as parentId,
  (select count(*) from notes where notes.folder_id = note_folders.id) as noteCount,
  created_at as createdAt, updated_at as updatedAt from note_folders`;

export function list(db: Db): FolderRow[] {
  return db.prepare(`${SELECT} order by name collate nocase`).all() as FolderRow[];
}

export function findById(db: Db, id: number): FolderRow | undefined {
  return db.prepare(`${SELECT} where id = ?`).get(id) as FolderRow | undefined;
}

export function findByName(db: Db, parentId: number, name: string): FolderRow | undefined {
  return db.prepare(`${SELECT} where parent_id = ? and name = ? collate nocase`).get(parentId, name) as FolderRow | undefined;
}

export function insert(db: Db, input: { name: string; parentId?: number | null }): number {
  const created = nowMs();
  const info = db
    .prepare('insert into note_folders (name, parent_id, created_at, updated_at) values (?, ?, ?, ?)')
    .run(input.name, input.parentId ?? 0, created, created);
  return Number(info.lastInsertRowid);
}

export function update(db: Db, id: number, patch: { name?: string; parentId?: number | null }): number {
  const columns: string[] = [];
  const params: Record<string, unknown> = { id, updatedAt: nowMs() };
  if (patch.name !== undefined) {
    params.name = patch.name;
    columns.push('name = @name');
  }
  if (patch.parentId !== undefined) {
    params.parentId = patch.parentId ?? 0;
    columns.push('parent_id = @parentId');
  }
  if (columns.length === 0) return 0;
  columns.push('updated_at = @updatedAt');
  return db.prepare(`update note_folders set ${columns.join(', ')} where id = @id`).run(params).changes;
}

export function remove(db: Db, id: number): number {
  return db.prepare('delete from note_folders where id = ?').run(id).changes;
}

/** True when `candidate` is `id` or one of its descendants, so a folder cannot nest inside itself. */
export function isDescendant(db: Db, candidate: number, id: number): boolean {
  let cursor: number | null = candidate;
  for (let guard = 0; guard < 50 && cursor !== null && cursor !== 0; guard += 1) {
    if (cursor === id) return true;
    const row = db.prepare('select parent_id as parentId from note_folders where id = ?').get(cursor) as
      | { parentId: number }
      | undefined;
    cursor = row?.parentId ?? null;
  }
  return false;
}
