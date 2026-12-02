import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from './client.js';
import { migrationVersions, readMigrations, runMigrations } from './migrator.js';

let db: ReturnType<typeof openDatabase> | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

function migrationDir(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'migrations-'));
  for (const [name, sql] of Object.entries(files)) writeFileSync(path.join(dir, name), sql, 'utf8');
  return dir;
}

describe('readMigrations', () => {
  it('parses versioned files and ignores anything else', () => {
    const dir = migrationDir({
      '0002_second.sql': 'select 2;',
      '0001_first.sql': 'select 1;',
      'notes.md': 'ignored',
      'random.sql': 'ignored',
    });
    expect(readMigrations(dir).map((file) => [file.version, file.name])).toEqual([
      [1, 'first'],
      [2, 'second'],
    ]);
  });
});

describe('runMigrations', () => {
  it('applies module migrations in registry order and records them', () => {
    db = openDatabase(':memory:');
    const first = migrationDir({ '0001_create.sql': 'create table alpha (id integer primary key);' });
    const second = migrationDir({ '0001_create.sql': 'create table beta (id integer primary key);' });

    const result = runMigrations(db, [
      { moduleId: 'alpha', dir: first },
      { moduleId: 'beta', dir: second },
    ]);

    expect(result.applied).toHaveLength(2);
    expect(migrationVersions(db, 'alpha')).toEqual([1]);
    expect(db.prepare("select name from sqlite_master where type = 'table' and name in ('alpha','beta')").all()).toHaveLength(2);
  });

  it('is idempotent across restarts', () => {
    db = openDatabase(':memory:');
    const dir = migrationDir({
      '0001_create.sql': 'create table tasks (id integer primary key);',
      '0002_index.sql': 'create index tasks_idx on tasks (id);',
    });

    expect(runMigrations(db, [{ moduleId: 'tasks', dir }]).applied).toHaveLength(2);
    const second = runMigrations(db, [{ moduleId: 'tasks', dir }]);
    expect(second.applied).toHaveLength(0);
    expect(second.skipped).toBe(2);
    expect(migrationVersions(db, 'tasks')).toEqual([1, 2]);
  });

  it('rolls back a failing migration and keeps the previous version', () => {
    db = openDatabase(':memory:');
    const dir = migrationDir({
      '0001_create.sql': 'create table notes (id integer primary key);',
      '0002_broken.sql': 'create table reports (id integer primary key); insert into nope values (1);',
    });

    expect(() => runMigrations(db!, [{ moduleId: 'notes', dir }])).toThrow(/nope/);
    expect(migrationVersions(db, 'notes')).toEqual([1]);
    const tables = db.prepare("select name from sqlite_master where type = 'table'").all() as { name: string }[];
    expect(tables.map((table) => table.name)).toContain('notes');
    expect(tables.map((table) => table.name)).not.toContain('reports');
  });

  it('lets a later version number fill in after a fix', () => {
    db = openDatabase(':memory:');
    const dir = migrationDir({ '0003_third.sql': 'select 1;' });
    expect(runMigrations(db, [{ moduleId: 'sparse', dir }]).applied).toEqual([
      { moduleId: 'sparse', version: 3, name: 'third' },
    ]);
  });
});
