import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Db } from './client.js';

export interface MigrationFile {
  version: number;
  name: string;
  sql: string;
}

export interface MigrationSource {
  moduleId: string;
  dir: string;
}

export interface MigrationResult {
  applied: { moduleId: string; version: number; name: string }[];
  skipped: number;
}

const FILE_PATTERN = /^(\d{4,})_([a-z0-9_]+)\.sql$/;

/** Migration files are `<version>_<name>.sql` inside a module folder, applied in that order. */
export function readMigrations(dir: string): MigrationFile[] {
  const entries = readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile());
  const files = entries.flatMap((entry) => {
    const match = FILE_PATTERN.exec(entry.name);
    if (!match) return [];
    const version = Number(match[1]);
    const name = match[2] ?? entry.name;
    if (!Number.isFinite(version)) return [];
    return [{ version, name, sql: readFileSync(path.join(dir, entry.name), 'utf8') }];
  });
  return files.sort((a, b) => a.version - b.version);
}

/**
 * Applies pending migrations module by module. Each file runs in its own transaction, so a
 * failure leaves the database at the last good version instead of half-upgraded.
 */
export function runMigrations(db: Db, sources: MigrationSource[]): MigrationResult {
  db.exec(`
    create table if not exists schema_migrations (
      module text not null,
      version integer not null,
      name text not null,
      applied_at integer not null,
      primary key (module, version)
    );
  `);

  const applied = db.prepare('select module, version from schema_migrations').all() as {
    module: string;
    version: number;
  }[];
  const done = new Set(applied.map((row) => `${row.module}:${row.version}`));

  const result: MigrationResult = { applied: [], skipped: 0 };
  const record = db.prepare('insert into schema_migrations (module, version, name, applied_at) values (?, ?, ?, ?)');

  for (const source of sources) {
    for (const migration of readMigrations(source.dir)) {
      const key = `${source.moduleId}:${migration.version}`;
      if (done.has(key)) {
        result.skipped += 1;
        continue;
      }
      db.transaction(() => {
        db.exec(migration.sql);
        record.run(source.moduleId, migration.version, migration.name, Date.now());
      })();
      result.applied.push({ moduleId: source.moduleId, version: migration.version, name: migration.name });
      done.add(key);
    }
  }
  return result;
}

export function migrationVersions(db: Db, moduleId: string): number[] {
  const rows = db.prepare('select version from schema_migrations where module = ? order by version').all(moduleId) as {
    version: number;
  }[];
  return rows.map((row) => row.version);
}
