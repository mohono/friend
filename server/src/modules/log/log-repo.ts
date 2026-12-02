import { normalizeForSearch, type InstantRange, type Space } from '@friend/shared';
import type { Db } from '../../db/client.js';
import { nowMs } from '../../db/repo-utils.js';

export interface LogRow {
  id: number;
  text: string;
  startAt: number;
  endAt: number | null;
  space: Space;
  source: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface NewLogEntry {
  text: string;
  startAt: number;
  endAt?: number | null;
  space: Space;
  source?: string | null;
}

export interface LogTotals {
  entryCount: number;
  trackedMs: number;
  ongoingCount: number;
  workMs: number;
  personalMs: number;
}

/** Overlapping entries are allowed, so the range query uses `start_at < to AND (end IS NULL OR end > from)`. */
const WHERE_OVERLAP = 'start_at < @to and (end_at is null or end_at > @from)';

/** Duration counted inside the window: an entry crossing midnight only contributes its share. */
const CLAMPED_MS = `(min(coalesce(end_at, @now), @to) - max(start_at, @from))`;

export function insert(db: Db, entry: NewLogEntry): number {
  const created = nowMs();
  const info = db
    .prepare(
      `insert into log_entries (text, start_at, end_at, space, source, search_text, created_at, updated_at)
       values (@text, @startAt, @endAt, @space, @source, @searchText, @createdAt, @updatedAt)`,
    )
    .run({
      text: entry.text,
      startAt: entry.startAt,
      endAt: entry.endAt ?? null,
      space: entry.space,
      source: entry.source ?? null,
      searchText: normalizeForSearch(entry.text),
      createdAt: created,
      updatedAt: created,
    });
  return Number(info.lastInsertRowid);
}

export function findById(db: Db, id: number): LogRow | undefined {
  return db.prepare(SELECT + ' where log_entries.id = ?').get(id) as LogRow | undefined;
}

const SELECT = `select id, text, start_at as startAt, end_at as endAt, space, source,
       created_at as createdAt, updated_at as updatedAt from log_entries`;

export function list(
  db: Db,
  range: InstantRange,
  filters: { space?: Space | 'all'; q?: string; tagId?: number; ongoingOnly?: boolean; limit?: number } = {},
): LogRow[] {
  const params: Record<string, unknown> = { from: range.start, to: range.end, limit: filters.limit ?? 400 };
  const where = [WHERE_OVERLAP];
  if (filters.space && filters.space !== 'all') {
    where.push('space = @space');
    params.space = filters.space;
  }
  if (filters.ongoingOnly) where.push('end_at is null');
  if (filters.tagId !== undefined) {
    where.push('exists (select 1 from log_entry_tags where log_entry_tags.log_id = log_entries.id and log_entry_tags.tag_id = @tagId)');
    params.tagId = filters.tagId;
  }
  if (filters.q) {
    where.push('search_text like @term escape \'\\\'');
    params.term = `%${normalizeForSearch(filters.q)}%`;
  }
  return db
    .prepare(`${SELECT} where ${where.join(' and ')} order by start_at asc, id asc limit @limit`)
    .all(params) as LogRow[];
}

/** The latest block end before a moment, used to chain quick entries back to back. */
export function lastEntryEnd(db: Db, beforeMs: number): number | null {
  const row = db
    .prepare('select max(coalesce(end_at, start_at)) as endedAt from log_entries where start_at <= ?')
    .get(beforeMs) as { endedAt: number | null } | undefined;
  return row?.endedAt ?? null;
}

export function update(db: Db, id: number, patch: Partial<NewLogEntry>): number {
  const columns: string[] = [];
  const params: Record<string, unknown> = { id, updatedAt: nowMs() };
  if (patch.text !== undefined) {
    params.text = patch.text;
    params.searchText = normalizeForSearch(patch.text);
    columns.push('text = @text', 'search_text = @searchText');
  }
  if (patch.startAt !== undefined) {
    params.startAt = patch.startAt;
    columns.push('start_at = @startAt');
  }
  if ('endAt' in patch) {
    params.endAt = patch.endAt ?? null;
    columns.push('end_at = @endAt');
  }
  if (patch.space !== undefined) {
    params.space = patch.space;
    columns.push('space = @space');
  }
  if (columns.length === 0) return 0;
  columns.push('updated_at = @updatedAt');
  return db.prepare(`update log_entries set ${columns.join(', ')} where id = @id`).run(params).changes;
}

export function remove(db: Db, id: number): number {
  return db.prepare('delete from log_entries where id = ?').run(id).changes;
}

/** Entries that nothing has edited since they were auto-created. */
export function findBySourceAndText(db: Db, source: string, text: string): LogRow[] {
  return db
    .prepare(`${SELECT} where source = ? and text = ? and end_at is not null`)
    .all(source, text) as LogRow[];
}

export function totals(db: Db, range: InstantRange, space?: Space | 'all'): LogTotals {
  const params: Record<string, unknown> = { from: range.start, to: range.end, now: nowMs() };
  let clause = WHERE_OVERLAP;
  if (space && space !== 'all') {
    clause = `${WHERE_OVERLAP} and space = @space`;
    params.space = space;
  }
  const row = db
    .prepare(
      `select
         count(*) as entryCount,
         coalesce(sum(case when ${CLAMPED_MS} > 0 then ${CLAMPED_MS} else 0 end), 0) as trackedMs,
         coalesce(sum(case when end_at is null then 1 else 0 end), 0) as ongoingCount,
         coalesce(sum(case when space = 'work' and ${CLAMPED_MS} > 0 then ${CLAMPED_MS} else 0 end), 0) as workMs,
         coalesce(sum(case when space = 'personal' and ${CLAMPED_MS} > 0 then ${CLAMPED_MS} else 0 end), 0) as personalMs
       from log_entries where ${clause}`,
    )
    .get(params) as LogTotals;
  return row;
}

export function topTags(db: Db, range: InstantRange, limit = 5) {
  return db
    .prepare(
      `select tags.name as name, count(*) as count
       from log_entry_tags
       join tags on tags.id = log_entry_tags.tag_id
       join log_entries on log_entries.id = log_entry_tags.log_id
       where ${WHERE_OVERLAP.replace('start_at', 'log_entries.start_at').replace('end_at', 'log_entries.end_at')}
       group by tags.name
       order by count desc, tags.name collate nocase
       limit @limit`,
    )
    .all({ from: range.start, to: range.end, limit }) as { name: string; count: number }[];
}

export function tagPairs(db: Db, ids: number[]): Map<number, { id: number; name: string }[]> {
  const result = new Map<number, { id: number; name: string }[]>();
  if (ids.length === 0) return result;
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(
      `select log_entry_tags.log_id as logId, tags.id, tags.name
       from log_entry_tags join tags on tags.id = log_entry_tags.tag_id
       where log_entry_tags.log_id in (${placeholders})
       order by tags.name collate nocase`,
    )
    .all(...ids) as { logId: number; id: number; name: string }[];
  for (const row of rows) {
    const list = result.get(row.logId) ?? [];
    list.push({ id: row.id, name: row.name });
    result.set(row.logId, list);
  }
  return result;
}

/** Repeated activities: most-used texts, newest first as the tie-breaker. */
export function suggestions(db: Db, query: string | undefined, limit: number) {
  const params: Record<string, unknown> = { limit };
  let where = '';
  if (query) {
    where = 'where search_text like @term escape \'\\\'';
    params.term = `%${normalizeForSearch(query)}%`;
  }
  return db
    .prepare(
      `select text, count(*) as uses, max(start_at) as lastAt
       from log_entries ${where}
       group by text
       order by uses desc, lastAt desc
       limit @limit`,
    )
    .all(params) as { text: string; uses: number; lastAt: number }[];
}
