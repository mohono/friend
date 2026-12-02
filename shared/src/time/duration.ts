import { MINUTE_MS } from '../types/common.js';
import type { InstantRange } from '../types/common.js';
import type { Space } from '../types/space.js';
import type { SpaceSplit } from '../types/log.js';

export interface TimedEntry {
  startAt: number;
  endAt: number | null;
}

export interface SpacedEntry extends TimedEntry {
  space: Space;
}

/** An ongoing entry has no end yet; it occupies time up to `now`. */
export function isOngoing(entry: TimedEntry): boolean {
  return entry.endAt === null;
}

export function effectiveEnd(entry: TimedEntry, nowMs: number): number {
  return Math.max(entry.startAt, entry.endAt ?? nowMs);
}

export function entryDurationMs(entry: TimedEntry, nowMs: number = Date.now()): number {
  return Math.max(0, effectiveEnd(entry, nowMs) - entry.startAt);
}

export function entryDurationMinutes(entry: TimedEntry, nowMs: number = Date.now()): number {
  return Math.round(entryDurationMs(entry, nowMs) / MINUTE_MS);
}

/** Overlap means the occupied intervals share more than a boundary instant. */
export function entriesOverlap(a: TimedEntry, b: TimedEntry, nowMs: number = Date.now()): boolean {
  return a.startAt < effectiveEnd(b, nowMs) && b.startAt < effectiveEnd(a, nowMs);
}

export function findOverlaps<T extends TimedEntry>(
  entries: readonly T[],
  candidate: TimedEntry,
  nowMs: number = Date.now(),
): T[] {
  return entries.filter((entry) => entriesOverlap(entry, candidate, nowMs));
}

export function totalDurationMs(entries: readonly TimedEntry[], nowMs: number = Date.now()): number {
  return entries.reduce((sum, entry) => sum + entryDurationMs(entry, nowMs), 0);
}

export function splitDurationBySpace(entries: readonly SpacedEntry[], nowMs: number = Date.now()): SpaceSplit {
  const split: SpaceSplit = { workMs: 0, personalMs: 0 };
  for (const entry of entries) {
    const duration = entryDurationMs(entry, nowMs);
    if (entry.space === 'work') split.workMs += duration;
    else split.personalMs += duration;
  }
  return split;
}

export function sortByStart<T extends TimedEntry>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => a.startAt - b.startAt || (a.endAt ?? Infinity) - (b.endAt ?? Infinity));
}

export interface Gap {
  start: number;
  end: number;
  minutes: number;
  edge: 'start' | 'between' | 'end' | null;
}

export interface GapOptions {
  /** Gaps shorter than this are dropped, keeping the cue gentle. */
  minMinutes?: number;
  /** Include the untimed span before the first entry and after the last one. */
  includeEdges?: boolean;
  /** Trailing edge of the visible day: "now" for today, range end for a past or future day. */
  horizon?: number;
}

/**
 * Untimed spans inside a day, used only as a visual cue. An ongoing entry swallows everything
 * after its start, so the timeline never shows a fake gap while work is in progress.
 */
export function findGaps(entries: readonly TimedEntry[], range: InstantRange, options: GapOptions = {}): Gap[] {
  const minMinutes = options.minMinutes ?? 15;
  const includeEdges = options.includeEdges ?? true;
  const horizon = Math.min(range.end, options.horizon ?? range.end);
  const sorted = sortByStart(entries).filter((entry) => entry.startAt < horizon);
  const gaps: Gap[] = [];

  const push = (start: number, end: number, edge: Gap['edge']) => {
    const minutes = Math.round((end - start) / MINUTE_MS);
    if (minutes >= minMinutes) gaps.push({ start, end, minutes, edge });
  };

  let cursor = range.start;
  for (const entry of sorted) {
    const start = Math.max(entry.startAt, range.start);
    const edge: Gap['edge'] = cursor === range.start ? 'start' : 'between';
    if (start > cursor && (edge === 'between' || includeEdges)) push(cursor, start, edge);
    const end = Math.min(effectiveEnd(entry, Math.min(horizon, range.end)), range.end);
    cursor = Math.max(cursor, end, start);
  }

  if (includeEdges && horizon > cursor) push(cursor, horizon, sorted.length > 0 ? 'end' : 'start');

  return gaps;
}

/** Snaps a duration to a coarser grid so quick entries stay tidy. */
export function snapToMinutes(ms: number, stepMinutes = 5): number {
  const step = stepMinutes * MINUTE_MS;
  return Math.round(ms / step) * step;
}
