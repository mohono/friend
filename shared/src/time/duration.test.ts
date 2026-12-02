import { describe, expect, it } from 'vitest';
import {
  effectiveEnd,
  entriesOverlap,
  entryDurationMs,
  entryDurationMinutes,
  findGaps,
  findOverlaps,
  isOngoing,
  snapToMinutes,
  sortByStart,
  splitDurationBySpace,
  totalDurationMs,
} from './duration.js';
import { dayRange } from '../jalali/day.js';

const MINUTE = 60_000;
const T0 = Date.UTC(2026, 10, 30, 6, 0); // 09:30 Tehran on 1405-09-09
const entry = (startMin: number, endMin: number | null) => ({
  startAt: T0 + startMin * MINUTE,
  endAt: endMin === null ? null : T0 + endMin * MINUTE,
});

describe('duration', () => {
  it('computes a finished block', () => {
    expect(entryDurationMs(entry(0, 90))).toBe(90 * MINUTE);
    expect(entryDurationMinutes(entry(0, 90))).toBe(90);
  });

  it('treats an ongoing block as running until now', () => {
    const ongoing = entry(0, null);
    expect(isOngoing(ongoing)).toBe(true);
    expect(entryDurationMs(ongoing, T0 + 25 * MINUTE)).toBe(25 * MINUTE);
    expect(effectiveEnd(ongoing, T0 + 25 * MINUTE)).toBe(T0 + 25 * MINUTE);
  });

  it('never returns a negative duration', () => {
    expect(entryDurationMs({ startAt: T0 + 10 * MINUTE, endAt: T0 }, T0)).toBe(0);
  });

  it('detects overlap but not a touching boundary', () => {
    expect(entriesOverlap(entry(0, 60), entry(60, 120))).toBe(false);
    expect(entriesOverlap(entry(0, 61), entry(60, 120))).toBe(true);
    expect(entriesOverlap(entry(0, 10), entry(30, 40))).toBe(false);
    const now = T0 + 60 * MINUTE;
    expect(entriesOverlap(entry(30, null), entry(45, 55), now)).toBe(true);
    expect(entriesOverlap(entry(30, null), entry(45, 55), T0 + 40 * MINUTE)).toBe(false);
  });

  it('lists which existing entries a candidate collides with', () => {
    const entries = [
      { id: 1, ...entry(0, 60) },
      { id: 2, ...entry(90, 120) },
      { id: 3, ...entry(120, 180) },
    ];
    expect(findOverlaps(entries, entry(50, 100)).map((item) => item.id)).toEqual([1, 2]);
    expect(findOverlaps(entries, entry(200, 300))).toEqual([]);
  });

  it('totals tracked time and splits it by space', () => {
    const entries = [
      { ...entry(0, 60), space: 'work' as const },
      { ...entry(70, 100), space: 'personal' as const },
      { ...entry(110, null), space: 'work' as const },
    ];
    expect(totalDurationMs(entries, T0 + 130 * MINUTE)).toBe(110 * MINUTE);
    expect(splitDurationBySpace(entries, T0 + 130 * MINUTE)).toEqual({
      workMs: 80 * MINUTE,
      personalMs: 30 * MINUTE,
    });
  });

  it('sorts ongoing entries last', () => {
    const sorted = sortByStart([entry(100, 120), entry(0, null), entry(50, 60)]);
    expect(sorted[0]?.startAt).toBe(T0);
    expect(sorted.at(-1)?.startAt).toBe(T0 + 100 * MINUTE);
  });
});

describe('gaps in a day', () => {
  const range = dayRange({ jy: 1405, jm: 9, jd: 9 });
  const dayStart = range.start;
  const at = (min: number) => dayStart + min * MINUTE;
  const entries = [{ startAt: at(30), endAt: at(90) }, { startAt: at(150), endAt: at(240) }];

  it('finds leading, middle and trailing gaps', () => {
    const gaps = findGaps(entries, { start: at(0), end: at(600) }, { horizon: at(600), minMinutes: 15 });
    expect(gaps.map((gap) => [gap.minutes, gap.edge])).toEqual([
      [30, 'start'],
      [60, 'between'],
      [360, 'end'],
    ]);
  });

  it('drops gaps shorter than the threshold', () => {
    const gaps = findGaps(entries, { start: at(0), end: at(600) }, { horizon: at(600), minMinutes: 45 });
    expect(gaps.map((gap) => [gap.minutes, gap.edge])).toEqual([
      [60, 'between'],
      [360, 'end'],
    ]);
  });

  it('can ignore the edges of the day', () => {
    const gaps = findGaps(entries, { start: at(0), end: at(600) }, { includeEdges: false });
    expect(gaps).toHaveLength(1);
    expect(gaps[0]?.edge).toBe('between');
  });

  it('reports the whole day as open when nothing is logged', () => {
    const gaps = findGaps([], { start: at(0), end: at(600) }, { horizon: at(600) });
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({ minutes: 600, edge: 'start' });
  });

  it('does not show a gap after an ongoing entry', () => {
    const gaps = findGaps([{ startAt: at(300), endAt: null }], { start: at(0), end: at(600) }, { horizon: at(500) });
    expect(gaps.map((gap) => [gap.minutes, gap.edge])).toEqual([
      [300, 'start'],
    ]);
  });

  it('ignores an entry that starts after the visible horizon', () => {
    const gaps = findGaps([{ startAt: at(700), endAt: at(800) }], { start: at(0), end: at(600) }, { horizon: at(600) });
    expect(gaps).toEqual([{ start: at(0), end: at(600), minutes: 600, edge: 'start' }]);
  });

  it('clamps an entry that started the previous day', () => {
    const gaps = findGaps([{ startAt: at(-120), endAt: at(120) }], { start: at(0), end: at(600) }, { horizon: at(600) });
    expect(gaps.map((gap) => [gap.minutes, gap.edge])).toEqual([[480, 'end']]);
  });
});

describe('snapToMinutes', () => {
  it('rounds to a coarser grid', () => {
    expect(snapToMinutes(8 * MINUTE, 15)).toBe(15 * MINUTE);
    expect(snapToMinutes(7 * MINUTE, 15)).toBe(0);
    expect(snapToMinutes(52 * MINUTE)).toBe(50 * MINUTE);
    expect(snapToMinutes(52 * MINUTE, 15)).toBe(45 * MINUTE);
  });
});
