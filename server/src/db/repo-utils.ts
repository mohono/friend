import type { Db } from './client.js';

export function nowMs(): number {
  return Date.now();
}

export function boolToInt(value: boolean | null | undefined): number {
  return value ? 1 : 0;
}

export function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function parseJsonValue<T>(raw: string | null | undefined, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Runs `fn` inside a transaction, rolling the whole thing back when it throws. */
export function transact<T>(db: Db, fn: () => T): T {
  return db.transaction(fn)();
}

/** Keeps a `where` clause honest: only defined values are turned into column predicates. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (char) => `\\${char}`).toLowerCase()}%`;
}
