import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export type Db = Database.Database;

/**
 * Opens the single-user SQLite file with WAL (so a long read never blocks a quick write) and
 * foreign keys on, which the repository layer relies on for cascade deletes.
 */
export function openDatabase(dbPath: string): Db {
  if (!dbPath.startsWith(':')) {
    mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 4000');
  db.pragma('synchronous = NORMAL');
  return db;
}

/** Fails fast at startup if the SQLite build cannot support the features the schema needs. */
export function assertUsable(db: Db): void {
  const modules = db.prepare('select name from pragma_module_list').all() as { name: string }[];
  if (!modules.some((module) => module.name === 'fts5')) {
    throw new Error('this SQLite build has no fts5 module, which note search requires');
  }
}
