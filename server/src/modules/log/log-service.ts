import {
  DEFAULT_SETTINGS,
  MINUTE_MS,
  findGaps,
  findOverlaps,
  isTodayJalali,
  jalaliDateOfInstant,
  type InstantRange,
  type LogEntry,
  type Space,
} from '@friend/shared';
import { notFound } from '../../errors.js';
import type { ModuleContext } from '../types.js';
import * as repo from './log-repo.js';
import type { LogRow } from './log-repo.js';

export interface CreateLogInput {
  text: string;
  startAt: number;
  endAt?: number | null;
  space?: Space;
  tagIds?: number[];
  taskIds?: number[];
  noteIds?: number[];
  source?: string | null;
}

export interface LogWriteResult {
  entry: LogEntry;
  /** Ids already occupying part of this block. Overlaps are allowed, only flagged. */
  overlaps: number[];
}

export class LogService {
  constructor(private readonly ctx: ModuleContext) {}

  private get db() {
    return this.ctx.db;
  }

  private spaceFor(space?: Space): Space {
    if (space) return space;
    const settings = this.ctx.settings.getAll();
    return settings.lastUsedSpace ?? settings.defaultSpace ?? DEFAULT_SETTINGS.defaultSpace;
  }

  toEntry(row: LogRow, withTags = true): LogEntry {
    const tags = withTags ? repo.tagPairs(this.db, [row.id]).get(row.id) ?? [] : [];
    return {
      id: row.id,
      text: row.text,
      startAt: row.startAt,
      endAt: row.endAt,
      space: row.space,
      tags,
      taskIds: this.ctx.links.relatedIds('log', row.id, 'task'),
      noteIds: this.ctx.links.relatedIds('log', row.id, 'note'),
      source: row.source,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  list(
    range: InstantRange,
    filters: { space?: Space | 'all'; q?: string; tagId?: number; ongoingOnly?: boolean; limit?: number } = {},
  ): LogEntry[] {
    const rows = repo.list(this.db, range, filters);
    const tags = repo.tagPairs(this.db, rows.map((row) => row.id));
    return rows.map((row) => ({
      id: row.id,
      text: row.text,
      startAt: row.startAt,
      endAt: row.endAt,
      space: row.space,
      tags: tags.get(row.id) ?? [],
      taskIds: this.ctx.links.relatedIds('log', row.id, 'task'),
      noteIds: this.ctx.links.relatedIds('log', row.id, 'note'),
      source: row.source,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  }

  get(id: number): LogEntry {
    const row = repo.findById(this.db, id);
    if (!row) throw notFound('گزارش');
    return this.toEntry(row);
  }

  /** Mode (c): explicit start and end, for logging something after the fact. */
  create(input: CreateLogInput): LogWriteResult {
    return this.write(input);
  }

  private write(input: CreateLogInput): LogWriteResult {
    const space = this.spaceFor(input.space);
    const startAt = input.startAt;
    // A block cannot end before it starts; an inverted range collapses to a point.
    const endAt = input.endAt == null ? null : Math.max(startAt, input.endAt);

    const neighbours = repo.list(this.db, {
      start: startAt - 24 * 3_600_000,
      end: (endAt ?? Date.now()) + 24 * 3_600_000,
    });
    const overlaps = findOverlaps(
      neighbours.map((row) => ({ id: row.id, startAt: row.startAt, endAt: row.endAt })),
      { startAt, endAt },
    ).map((item) => item.id);

    const id = repo.insert(this.db, {
      text: input.text,
      startAt,
      endAt,
      space,
      source: input.source ?? null,
    });
    if (input.tagIds?.length) this.ctx.tags.replace('log', id, input.tagIds);
    for (const taskId of input.taskIds ?? []) this.ctx.links.create({ fromKind: 'log', fromId: id, toKind: 'task', toId: taskId });
    for (const noteId of input.noteIds ?? []) this.ctx.links.create({ fromKind: 'log', fromId: id, toKind: 'note', toId: noteId });

    if (this.ctx.settings.get('lastUsedSpace') !== space) this.ctx.settings.patch({ lastUsedSpace: space });

    return { entry: this.get(id), overlaps };
  }

  /**
   * Mode (a): one line + Enter. The block starts now, or right after the previous one ended, and
   * stays ongoing. Starting a new block closes the open one, so the day never doubles up.
   */
  quick(input: { text: string; startAt?: number; space?: Space; tagIds?: number[] }): LogWriteResult {
    const requested = input.startAt ?? Date.now();
    const lastEnd = repo.lastEntryEnd(this.db, requested);
    const startAt = lastEnd && lastEnd > requested ? lastEnd : requested;

    for (const row of this.openEntries()) {
      if (row.startAt < startAt) repo.update(this.db, row.id, { endAt: startAt });
    }
    return this.write({ ...input, startAt, endAt: null });
  }

  /** Mode (b): “this just finished, it took N minutes” → the block ends now. */
  finished(input: { text: string; durationMinutes: number; endAt?: number; space?: Space; tagIds?: number[] }): LogWriteResult {
    const endAt = input.endAt ?? Date.now();
    return this.write({
      text: input.text,
      startAt: endAt - input.durationMinutes * MINUTE_MS,
      endAt,
      space: input.space,
      tagIds: input.tagIds,
    });
  }

  private openEntries(): LogRow[] {
    return this.db
      .prepare('select id, text, start_at as startAt, end_at as endAt, space, source, created_at as createdAt, updated_at as updatedAt from log_entries where end_at is null order by start_at asc')
      .all() as LogRow[];
  }

  ongoing(): LogEntry[] {
    return this.openEntries().map((row) => this.toEntry(row));
  }

  finishOngoing(id: number, endAt = Date.now()): LogEntry {
    const row = repo.findById(this.db, id);
    if (!row) throw notFound('گزارش');
    repo.update(this.db, id, { endAt: Math.max(row.startAt, endAt) });
    return this.get(id);
  }

  update(
    id: number,
    patch: {
      text?: string;
      startAt?: number;
      endAt?: number | null;
      clearEnd?: boolean;
      space?: Space;
      tagIds?: number[];
      taskIds?: number[];
      noteIds?: number[];
    },
  ): LogWriteResult {
    const before = repo.findById(this.db, id);
    if (!before) throw notFound('گزارش');

    const startAt = patch.startAt ?? before.startAt;
    const rawEnd = patch.clearEnd ? null : patch.endAt === undefined ? before.endAt : patch.endAt;
    const endAt = rawEnd == null ? null : Math.max(startAt, rawEnd);
    repo.update(this.db, id, { text: patch.text, startAt, endAt, space: patch.space });

    if (patch.tagIds) this.ctx.tags.replace('log', id, patch.tagIds);
    if (patch.taskIds) this.ctx.links.replace('log', id, 'task', patch.taskIds);
    if (patch.noteIds) this.ctx.links.replace('log', id, 'note', patch.noteIds);

    const others = repo.list(this.db, {
      start: startAt - 24 * 3_600_000,
      end: (endAt ?? Date.now()) + 24 * 3_600_000,
    });
    const overlaps = findOverlaps(
      others.filter((row) => row.id !== id).map((row) => ({ id: row.id, startAt: row.startAt, endAt: row.endAt })),
      { startAt, endAt },
    ).map((item) => item.id);

    return { entry: this.get(id), overlaps };
  }

  remove(id: number): void {
    if (!repo.findById(this.db, id)) throw notFound('گزارش');
    repo.remove(this.db, id);
    this.ctx.links.removeAllFor('log', id);
    this.ctx.bus.emit('log.deleted', { logId: id });
  }

  summary(range: InstantRange, space?: Space | 'all') {
    const totals = repo.totals(this.db, range, space);
    return {
      range,
      entryCount: totals.entryCount,
      trackedMs: totals.trackedMs,
      ongoingCount: totals.ongoingCount,
      split: { workMs: totals.workMs, personalMs: totals.personalMs },
      topTags: repo.topTags(this.db, range),
    };
  }

  /** Everything the day timeline needs in one response: entries, gaps, totals. */
  day(range: InstantRange, filters: { space?: Space | 'all' } = {}) {
    const now = Date.now();
    const entries = this.list(range, filters);
    const allGaps = findGaps(entries, range, {
      minMinutes: this.ctx.settings.get('gapHighlightMinutes'),
      horizon: Math.min(range.end, now),
    });
    // Only gaps *between* blocks and the still-open tail are a cue. The hours before the first
    // entry of a partly-logged day are sleep, not something to flag in warning colours; a day
    // with nothing logged at all still shows its open space, so there is something to tap.
    const gaps = allGaps.filter(
      (gap) => gap.edge === 'between' || gap.edge === 'end' || (entries.length === 0 && gap.edge === 'start'),
    );
    const summary = this.summary(range, filters.space);
    return {
      range,
      entries,
      gaps,
      summary,
      isToday: isTodayJalali(jalaliDateOfInstant(range.start), now),
    };
  }

  suggestions(query: string | undefined, limit = 8) {
    return repo.suggestions(this.db, query, limit);
  }

  /** Auto-logging: a checked-off task files itself as a block ending now. */
  subscribeToTaskEvents(): void {
    this.ctx.bus.on('task.completed', (payload) => {
      const settings = this.ctx.settings.getAll();
      const enabled = payload.autoLog ?? settings.autoLogOnTaskDone;
      if (!enabled) return;
      const minutes = payload.estimatedMinutes ?? settings.taskDoneLogMinutes;
      const endAt = payload.completedAt;
      repo.insert(this.db, {
        text: payload.title,
        startAt: endAt - minutes * MINUTE_MS,
        endAt,
        space: payload.space,
        source: `task:${payload.taskId}`,
      });
    });

    this.ctx.bus.on('task.reopened', (payload) => {
      // Undo removes only an auto entry the user has not touched.
      const title = this.taskTitle(payload.taskId);
      if (!title) return;
      for (const row of repo.findBySourceAndText(this.db, `task:${payload.taskId}`, title)) {
        repo.remove(this.db, row.id);
      }
    });
  }

  private taskTitle(taskId: number): string | null {
    const row = this.db.prepare('select title from tasks where id = ?').get(taskId) as { title: string } | undefined;
    return row?.title ?? null;
  }
}
