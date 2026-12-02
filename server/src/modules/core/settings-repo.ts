import type { Db } from '../../db/client.js';
import { nowMs } from '../../db/repo-utils.js';

export interface SettingsRow {
  key: string;
  value: string;
  updatedAt: number;
}

export function readAll(db: Db): SettingsRow[] {
  return db
    .prepare('select key, value, updated_at as updatedAt from settings')
    .all() as SettingsRow[];
}

export function upsert(db: Db, key: string, value: string): void {
  db.prepare(
    `insert into settings (key, value, updated_at) values (@key, @value, @updatedAt)
     on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at`,
  ).run({ key, value, updatedAt: nowMs() });
}

export function remove(db: Db, key: string): void {
  db.prepare('delete from settings where key = ?').run(key);
}
