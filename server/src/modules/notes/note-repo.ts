import { normalizeForSearch, stripHtml, type Space } from '@friend/shared';
import type { Db } from '../../db/client.js';
import { boolToInt, nowMs } from '../../db/repo-utils.js';

export interface NoteRow {
  id: number;
  title: string;
  titleAuto: number;
  body: string;
  format: 'html';
  space: Space;
  folderId: number | null;
  pinned: number;
  preview: string;
  createdAt: number;
  updatedAt: number;
}

export interface NoteFilters {
  space?: Space | 'all';
  folderId?: number | null;
  tagId?: number;
  pinnedOnly?: boolean;
  uncategorized?: boolean;
  q?: string;
  sort?: 'recent' | 'created' | 'title';
  limit?: number;
  offset?: number;
}

export interface NewNote {
  title: string;
  body: string;
  space: Space;
  folderId?: number | null;
  pinned?: boolean;
}

const COLUMNS = `id, title, title_auto as titleAuto, body, format, space, folder_id as folderId, pinned, preview,
  created_at as createdAt, updated_at as updatedAt`;

const SORTS: Record<NonNullable<NoteFilters['sort']>, string> = {
  recent: 'pinned desc, updated_at desc',
  created: 'created_at desc',
  title: 'title collate nocase asc',
};

/** First line of the plain text becomes the title when quick capture supplies no title. */
export function deriveTitle(body: string, title: string): string {
  if (title.trim()) return title.trim();
  const plain = stripHtml(body).split('\n')[0]?.trim() ?? '';
  return plain.length > 80 ? `${plain.slice(0, 80)}…` : plain;
}

export function previewOf(body: string): string {
  const plain = stripHtml(body);
  return plain.length > 220 ? `${plain.slice(0, 220)}…` : plain;
}

function ftsMatch(input: string): string | null {
  const terms = normalizeForSearch(input)
    .split(' ')
    .map((term) => term.replace(/["*:()^{}-]/g, ''))
    .filter((term) => /[\p{L}\p{N}]/u.test(term))
    .slice(0, 8);
  if (terms.length === 0) return null;
  return terms.map((term) => `"${term}"*`).join(' ');
}

export function query(db: Db, filters: NoteFilters): { rows: NoteRow[]; total: number } {
  const params: Record<string, unknown> = {};
  const where: string[] = [];

  if (filters.space && filters.space !== 'all') {
    where.push('space = @space');
    params.space = filters.space;
  }
  if (filters.folderId === null) where.push('folder_id is null');
  else if (filters.folderId !== undefined) {
    where.push('folder_id = @folderId');
    params.folderId = filters.folderId;
  }
  if (filters.tagId !== undefined) {
    where.push('exists (select 1 from note_tags where note_tags.note_id = notes.id and note_tags.tag_id = @tagId)');
    params.tagId = filters.tagId;
  }
  if (filters.pinnedOnly) where.push('pinned = 1');
  if (filters.uncategorized) where.push('folder_id is null');
  if (filters.sort === 'title') where.push("title != ''");

  const limit = filters.limit ?? 100;
  const offset = filters.offset ?? 0;
  const sort = SORTS[filters.sort ?? 'recent'];

  /**
   * The ranked FTS rows are joined rather than used as an `in` list, because an outer ORDER BY
   * would otherwise discard the relevance order and sort by recency instead.
   */
  const run = (join: string, order: string) => {
    const clause = where.length > 0 ? `where ${where.join(' and ')}` : '';
    const from = `notes ${join}`;
    const total = (db.prepare(`select count(*) as total from ${from} ${clause}`).get(params) as { total: number }).total;
    const rows = db
      .prepare(`select ${COLUMNS} from ${from} ${clause} order by ${order}, id desc limit @limit offset @offset`)
      .all({ ...params, limit, offset }) as NoteRow[];
    return { rows, total };
  };

  if (!filters.q) return run('', sort);

  const match = ftsMatch(filters.q);
  if (match) {
    params.match = match;
    const result = run(
      'join (select rowid as rid, bm25(notes_fts, 6.0, 1.0) as rank from notes_fts where notes_fts match @match) fts on fts.rid = notes.id',
      'fts.rank asc, pinned desc',
    );
    if (result.rows.length > 0) return result;
    delete params.match;
  }
  params.term = `%${normalizeForSearch(filters.q)}%`;
  where.push("(search_title like @term escape '\\' or search_body like @term escape '\\')");
  return run('', `(case when search_title like @term escape '\\' then 0 else 1 end), ${sort}`);
}

export function findById(db: Db, id: number): NoteRow | undefined {
  return db.prepare(`select ${COLUMNS} from notes where id = ?`).get(id) as NoteRow | undefined;
}

export function insert(db: Db, note: NewNote): number {
  const created = nowMs();
  const title = deriveTitle(note.body, note.title);
  const info = db
    .prepare(
      `insert into notes (title, title_auto, body, format, space, folder_id, pinned, preview, search_title, search_body, created_at, updated_at)
       values (@title, @titleAuto, @body, 'html', @space, @folderId, @pinned, @preview, @searchTitle, @searchBody, @createdAt, @updatedAt)`,
    )
    .run({
      title,
      titleAuto: note.title.trim() ? 0 : 1,
      body: note.body,
      space: note.space,
      folderId: note.folderId ?? null,
      pinned: boolToInt(note.pinned),
      preview: previewOf(note.body),
      searchTitle: normalizeForSearch(title),
      searchBody: normalizeForSearch(stripHtml(note.body)),
      createdAt: created,
      updatedAt: created,
    });
  return Number(info.lastInsertRowid);
}

export function update(
  db: Db,
  id: number,
  patch: { title?: string; body?: string; space?: Space; folderId?: number | null; pinned?: boolean },
): number {
  const columns: string[] = [];
  const params: Record<string, unknown> = { id, updatedAt: nowMs() };

  if (patch.body !== undefined) {
    const plain = stripHtml(patch.body);
    params.body = patch.body;
    params.preview = previewOf(patch.body);
    params.searchBody = normalizeForSearch(plain);
    columns.push('body = @body', 'preview = @preview', 'search_body = @searchBody');
    const current = findById(db, id);
    // A quick capture has no real title yet, so its title keeps following its first line.
    if (current?.titleAuto === 1) {
      params.derived = deriveTitle(patch.body, '');
      params.searchDerived = normalizeForSearch(String(params.derived));
      columns.push('title = @derived', 'search_title = @searchDerived');
    }
  }
  if (patch.title !== undefined) {
    params.title = patch.title;
    params.searchTitle = normalizeForSearch(patch.title);
    params.titleAuto = patch.title.trim() ? 0 : 1;
    columns.push('title = @title', 'search_title = @searchTitle', 'title_auto = @titleAuto');
  }
  if (patch.space !== undefined) {
    params.space = patch.space;
    columns.push('space = @space');
  }
  if ('folderId' in patch) {
    params.folderId = patch.folderId ?? null;
    columns.push('folder_id = @folderId');
  }
  if (patch.pinned !== undefined) {
    params.pinned = boolToInt(patch.pinned);
    columns.push('pinned = @pinned');
  }
  if (columns.length === 0) return 0;
  columns.push('updated_at = @updatedAt');
  return db.prepare(`update notes set ${columns.join(', ')} where id = @id`).run(params).changes;
}

export function remove(db: Db, id: number): number {
  return db.prepare('delete from notes where id = ?').run(id).changes;
}

export function tagPairs(db: Db, ids: number[]): Map<number, { id: number; name: string }[]> {
  const result = new Map<number, { id: number; name: string }[]>();
  if (ids.length === 0) return result;
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(
      `select note_tags.note_id as noteId, tags.id, tags.name
       from note_tags join tags on tags.id = note_tags.tag_id
       where note_tags.note_id in (${placeholders})
       order by tags.name collate nocase`,
    )
    .all(...ids) as { noteId: number; id: number; name: string }[];
  for (const row of rows) {
    const list = result.get(row.noteId) ?? [];
    list.push({ id: row.id, name: row.name });
    result.set(row.noteId, list);
  }
  return result;
}
