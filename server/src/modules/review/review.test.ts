import {
  HOUR_MS,
  addJalaliDays,
  dayRange,
  jalaliToInstant,
  todayJalali,
  weekRange,
} from '@friend/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startTestServer, type TestServer } from '../../test-utils.js';
import { logModule } from '../log/index.js';
import { notesModule } from '../notes/index.js';
import { tasksModule } from '../tasks/index.js';
import { reviewModule } from './index.js';

let server: TestServer;

beforeEach(async () => {
  server = await startTestServer([tasksModule, logModule, notesModule, reviewModule]);
});

afterEach(async () => {
  await server?.close();
});

const today = () => dayRange(todayJalali());
const at = (dayOffset: number, hour: number, minute = 0) =>
  jalaliToInstant(addJalaliDays(todayJalali(), dayOffset), { hour, minute });

async function task(payload: Record<string, unknown>) {
  return (await server.app.inject({ method: 'POST', url: '/api/tasks', payload })).json();
}
async function block(payload: Record<string, unknown>) {
  return (await server.app.inject({ method: 'POST', url: '/api/log', payload })).json().entry;
}
async function note(payload: Record<string, unknown>) {
  return (await server.app.inject({ method: 'POST', url: '/api/notes', payload })).json();
}

describe('day review', () => {
  it('combines tasks, logged time and notes for one day', async () => {
    const range = today();
    await task({ title: 'باز', space: 'work', dueAt: range.start + HOUR_MS, estimatedMinutes: 30 });
    const done = await task({ title: 'تمام', space: 'personal', dueAt: range.start + 2 * HOUR_MS });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${done.id}/done`, payload: {} });
    await task({ title: 'عقب‌افتاده', space: 'work', dueAt: at(-3, 9) });

    await block({ text: 'کاری', startAt: range.start + 8 * HOUR_MS, endAt: range.start + 10 * HOUR_MS, space: 'work' });
    await block({ text: 'غیرکاری', startAt: range.start + 20 * HOUR_MS, endAt: range.start + 20.5 * HOUR_MS, space: 'personal' });
    await note({ title: 'خلاصه‌ی روز', body: 'x' });

    const review = (await server.app.inject({ method: 'GET', url: `/api/review/day?from=${range.start}&to=${range.end}` })).json();

    // due counts everything planned today; openDue is the part still to do.
    expect(review.tasks).toMatchObject({ due: 2, openDue: 1, completed: 1, overdue: 1, estimatedMinutes: 30 });
    // bySpace is today's open load; the overdue task is reported separately in `overdue`.
    expect(review.tasks.bySpace).toEqual({ work: 1, personal: 0 });
    // Two manual blocks, plus the 15-minute block the completed (personal) task filed itself.
    expect(review.log).toMatchObject({ entries: 3, trackedMs: 2.75 * HOUR_MS, ongoing: 0 });
    expect(review.log.split).toEqual({ workMs: 2 * HOUR_MS, personalMs: 0.75 * HOUR_MS });
    expect(review.notes.created).toBe(1);
  });

  it('defaults to today when no range is given', async () => {
    const review = (await server.app.inject({ method: 'GET', url: '/api/review/day' })).json();
    expect(review.range).toEqual({ start: today().start, end: today().end });
  });

  it('returns zeros, not nulls, on an empty database', async () => {
    const review = (await server.app.inject({ method: 'GET', url: '/api/review/day' })).json();
    expect(review.tasks).toEqual({ due: 0, openDue: 0, open: 0, completed: 0, overdue: 0, bySpace: { work: 0, personal: 0 }, estimatedMinutes: 0 });
    expect(review.log).toEqual({ entries: 0, trackedMs: 0, ongoing: 0, split: { workMs: 0, personalMs: 0 } });
    expect(review.notes).toEqual({ created: 0 });
  });

  it('counts an ongoing block only up to now', async () => {
    const range = today();
    await server.app.inject({ method: 'POST', url: '/api/log/quick', payload: { text: 'در حال کار', space: 'work' } });
    const review = (await server.app.inject({ method: 'GET', url: `/api/review/day?from=${range.start}&to=${range.end}` })).json();
    expect(review.log.ongoing).toBe(1);
    expect(review.log.trackedMs).toBeLessThan(60_000 * 5);
  });
});

describe('range review', () => {
  it('returns one bucket per Jalali day, including empty ones', async () => {
    // Auto-logging is off here so the totals are only what this test wrote.
    await server.app.inject({ method: 'PUT', url: '/api/settings', payload: { autoLogOnTaskDone: false } });
    const week = weekRange(todayJalali());
    await block({ text: 'شنبه', startAt: at(-1, 10), endAt: at(-1, 12), space: 'work' });
    await block({ text: 'امروز', startAt: today().start + 9 * HOUR_MS, endAt: today().start + 10 * HOUR_MS, space: 'personal' });
    const done = await task({ title: 'دیروزی', space: 'work' });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${done.id}/done`, payload: {} });

    const range = (await server.app.inject({ method: 'GET', url: `/api/review/range?from=${week.start}&to=${week.end}` })).json();

    expect(range.buckets).toHaveLength(7);
    expect(range.buckets.every((bucket: { from: number; to: number }) => bucket.to - bucket.from === 86_400_000)).toBe(true);
    expect(range.buckets.reduce((sum: number, bucket: { trackedMs: number }) => sum + bucket.trackedMs, 0)).toBe(3 * HOUR_MS);
    expect(range.totals).toMatchObject({ trackedMs: 3 * HOUR_MS, workMs: 2 * HOUR_MS, personalMs: HOUR_MS, tasksCompleted: 1 });
    const empty = range.buckets.filter((bucket: { trackedMs: number }) => bucket.trackedMs === 0);
    expect(empty.length).toBe(5);
  });

  it('keeps a block that spans midnight inside its own day', async () => {
    const range = today();
    await block({
      text: 'شب‌کاری',
      startAt: range.start - 3 * HOUR_MS,
      endAt: range.start + HOUR_MS,
      space: 'work',
    });
    const weekly = (await server.app.inject({ method: 'GET', url: `/api/review/range?from=${range.start}&to=${range.end}` })).json();
    expect(weekly.buckets).toHaveLength(1);
    expect(weekly.buckets[0].trackedMs).toBe(HOUR_MS);
  });
});
