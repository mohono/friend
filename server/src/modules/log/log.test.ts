import { dayRange, jalaliToInstant, todayJalali, addJalaliDays, MINUTE_MS, HOUR_MS } from '@friend/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startTestServer, type TestServer } from '../../test-utils.js';
import { logModule } from './index.js';
import { tasksModule } from '../tasks/index.js';

let server: TestServer;
const today = () => dayRange(todayJalali());
const at = (hour: number, minute = 0) => jalaliToInstant(todayJalali(), { hour, minute });

beforeEach(async () => {
  server = await startTestServer([tasksModule, logModule]);
});

afterEach(async () => {
  await server?.close();
});

async function post(url: string, payload: Record<string, unknown> = {}) {
  const response = await server.app.inject({ method: 'POST', url, payload });
  return { status: response.statusCode, body: response.json(), raw: response.body };
}

/** Fails loudly with the response body instead of a confusing `undefined` further down. */
function entryOf(result: { status: number; body: any; raw: string }) {
  expect(result.status, result.raw).toBe(201);
  return result.body.entry;
}

describe('entry modes', () => {
  it('mode a: a single line starts a block that runs until it is closed', async () => {
    const result = await post('/api/log/quick', { text: 'کد زدن', space: 'work' });
    const entry = entryOf(result);
    expect(entry).toMatchObject({ text: 'کد زدن', space: 'work', endAt: null });
    expect(result.body.overlaps).toEqual([]);

    const ongoing = await server.app.inject({ method: 'GET', url: '/api/log?ongoingOnly=true&from=0&to=' + (Date.now() + HOUR_MS) });
    expect(ongoing.json().items).toHaveLength(1);
  });

  it('mode a: a second quick entry closes the open one instead of overlapping it', async () => {
    const first = entryOf(await post('/api/log/quick', { text: 'جلسه' }));
    const second = entryOf(await post('/api/log/quick', { text: 'کدنویسی' }));

    expect(second.startAt).toBeGreaterThanOrEqual(first.startAt);
    const reloaded = (await server.app.inject({ method: 'GET', url: `/api/log/${first.id}` })).json();
    if (second.startAt > first.startAt) expect(reloaded.endAt).toBe(second.startAt);
    else expect(reloaded.endAt).toBeNull();
  });

  it('mode a: starts right after the previous block when that is later than now', async () => {
    const future = Date.now() + 2 * HOUR_MS;
    await post('/api/log', { text: 'قبلی', startAt: future - 2 * HOUR_MS, endAt: future, space: 'work' });
    const quick = entryOf(await post('/api/log/quick', { text: 'بعدی' }));
    expect(quick.startAt).toBe(future);
  });

  it('mode b: “just finished, took 45 minutes” ends now', async () => {
    const before = Date.now();
    const result = await post('/api/log/finished', { text: 'مرور ایمیل', durationMinutes: 45 });
    const entry = entryOf(result);
    expect(entry.endAt).toBeGreaterThanOrEqual(before);
    expect(entry.endAt - entry.startAt).toBe(45 * MINUTE_MS);
    expect(result.body.overlaps).toEqual([]);
  });

  it('mode c: explicit start and end for something logged after the fact', async () => {
    const entry = entryOf(await post('/api/log', { text: 'تمرین', startAt: at(7), endAt: at(8, 15), space: 'personal' }));
    expect(entry).toMatchObject({ text: 'تمرین', startAt: at(7), endAt: at(8, 15) });
  });

  it('clamps an end before the start instead of storing a negative block', async () => {
    const entry = entryOf(await post('/api/log', { text: 'اشتباه', startAt: at(10), endAt: at(9) }));
    expect(entry.endAt).toBe(entry.startAt);
  });

  it('one tap closes an ongoing block', async () => {
    const entry = entryOf(await post('/api/log/quick', { text: 'مطالعه' }));
    const closed = (await server.app.inject({ method: 'POST', url: `/api/log/${entry.id}/finish`, payload: {} })).json();
    expect(closed.endAt).not.toBeNull();
    expect(closed.endAt).toBeGreaterThanOrEqual(closed.startAt);
  });
});

describe('overlaps', () => {
  it('warns but still saves when a block collides with existing ones', async () => {
    await post('/api/log', { text: 'اول', startAt: at(9), endAt: at(10) });
    await post('/api/log', { text: 'دوم', startAt: at(11), endAt: at(12) });
    const result = await post('/api/log', { text: 'سوم', startAt: at(9, 30), endAt: at(11, 30) });
    entryOf(result);
    expect(result.body.overlaps.length).toBe(2);
    const stored = (await server.app.inject({ method: 'GET', url: '/api/log?from=0&to=' + (today().end + 1) })).json();
    expect(stored.items).toHaveLength(3);
  });

  it('reports overlaps when editing an entry too', async () => {
    const first = entryOf(await post('/api/log', { text: 'ثابت', startAt: at(14), endAt: at(15) }));
    const second = entryOf(await post('/api/log', { text: 'متحرک', startAt: at(16), endAt: at(17) }));
    const patched = await server.app.inject({
      method: 'PATCH',
      url: `/api/log/${second.id}`,
      payload: { startAt: at(14, 30), endAt: at(15, 30) },
    });
    expect(patched.json().overlaps).toEqual([first.id]);
  });
});

describe('day timeline', () => {
  it('returns entries, highlighted gaps and totals for a past Jalali day', async () => {
    // A finished day keeps the test independent of the wall clock: no partial "up to now" tail.
    const yesterday = dayRange(addJalaliDays(todayJalali(), -1));
    const atYesterday = (hour: number, minute = 0) => yesterday.start + hour * HOUR_MS + minute * MINUTE_MS;

    entryOf(await post('/api/log', { text: 'صبح', startAt: atYesterday(8), endAt: atYesterday(10), space: 'work' }));
    entryOf(await post('/api/log', { text: 'عصر', startAt: atYesterday(12), endAt: atYesterday(13, 30), space: 'personal' }));

    const day = (await server.app.inject({ method: 'GET', url: `/api/log/day?from=${yesterday.start}&to=${yesterday.end}` })).json();
    expect(day.entries).toHaveLength(2);
    expect(day.range).toEqual({ start: yesterday.start, end: yesterday.end });
    expect(day.isToday).toBe(false);

    const between = day.gaps.filter((gap: { edge: string }) => gap.edge === 'between');
    expect(between).toEqual([{ start: atYesterday(10), end: atYesterday(12), minutes: 120, edge: 'between' }]);
    // The midnight-to-08:00 stretch is sleep, not an unlogged gap, so it is never highlighted.
    expect(day.gaps.some((gap: { edge: string }) => gap.edge === 'start')).toBe(false);
    expect(day.gaps.map((gap: { edge: string }) => gap.edge)).toEqual(['between', 'end']);
    expect(day.summary).toMatchObject({ entryCount: 2, trackedMs: 210 * MINUTE_MS });
    expect(day.summary.split).toEqual({ workMs: 120 * MINUTE_MS, personalMs: 90 * MINUTE_MS });
  });

  it('marks the current day and stops its trailing gap at now', async () => {
    const range = today();
    const day = (await server.app.inject({ method: 'GET', url: `/api/log/day?from=${range.start}&to=${range.end}` })).json();
    expect(day.isToday).toBe(true);
    expect(day.entries).toEqual([]);
    // The open day is one big gap up to now, never into the future.
    expect(day.gaps).toHaveLength(1);
    expect(day.gaps[0].end).toBeLessThanOrEqual(range.end);
  });

  it('honours the gap threshold from settings', async () => {
    const range = today();
    await server.app.inject({ method: 'PUT', url: '/api/settings', payload: { gapHighlightMinutes: 180 } });
    entryOf(await post('/api/log', { text: 'الف', startAt: at(8), endAt: at(10) }));
    entryOf(await post('/api/log', { text: 'ب', startAt: at(11), endAt: at(12) }));

    const day = (await server.app.inject({ method: 'GET', url: `/api/log/day?from=${range.start}&to=${range.end}` })).json();
    expect(day.gaps.filter((gap: { edge: string }) => gap.edge === 'between')).toHaveLength(0);
  });

  it('sums a range in SQL and splits it by space', async () => {
    entryOf(await post('/api/log', { text: 'کاری', startAt: at(9), endAt: at(12), space: 'work' }));
    entryOf(await post('/api/log', { text: 'غیرکاری', startAt: at(18), endAt: at(19), space: 'personal' }));
    const range = today();
    const summary = (await server.app.inject({ method: 'GET', url: `/api/log/summary?from=${range.start}&to=${range.end}` })).json();
    expect(summary).toMatchObject({ entryCount: 2, trackedMs: 4 * HOUR_MS, ongoingCount: 0 });
    expect(summary.split).toEqual({ workMs: 3 * HOUR_MS, personalMs: HOUR_MS });
  });

  it('only counts the part of a block that falls inside the day', async () => {
    const range = today();
    const previous = dayRange(addJalaliDays(todayJalali(), -1));
    entryOf(await post('/api/log', { text: 'شب‌کاری', startAt: previous.end - 2 * HOUR_MS, endAt: range.start + HOUR_MS }));

    const summary = (await server.app.inject({ method: 'GET', url: `/api/log/summary?from=${range.start}&to=${range.end}` })).json();
    expect(summary.trackedMs).toBe(HOUR_MS);
  });
});

describe('suggestions', () => {
  it('ranks repeated activities by use', async () => {
    await post('/api/log/finished', { text: 'جلسه‌ی تیم', durationMinutes: 30 });
    await post('/api/log/finished', { text: 'جلسه‌ی تیم', durationMinutes: 30 });
    await post('/api/log/finished', { text: 'کدنویسی', durationMinutes: 60 });

    const all = (await server.app.inject({ method: 'GET', url: '/api/log/suggestions' })).json();
    expect(all[0]).toMatchObject({ text: 'جلسه‌ی تیم', uses: 2 });

    const filtered = (await server.app.inject({ method: 'GET', url: '/api/log/suggestions?q=کدنوی' })).json();
    expect(filtered.map((item: { text: string }) => item.text)).toEqual(['کدنویسی']);
  });
});

describe('tags and links', () => {
  it('attaches tags and links a block to a task in both directions', async () => {
    const tag = (await server.app.inject({ method: 'POST', url: '/api/tags', payload: { name: 'عمیق', kind: 'log' } })).json();
    const task = (await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'بازنویسی ماژول' } })).json();

    const created = entryOf(await post('/api/log', { text: 'کار عمیق', startAt: at(9), endAt: at(11), tagIds: [tag.id], taskIds: [task.id] }));
    expect(created.tags).toEqual([{ id: tag.id, name: 'عمیق' }]);
    expect(created.taskIds).toEqual([task.id]);

    const fromTask = await server.app.inject({ method: 'GET', url: `/api/links?fromKind=log&fromId=${created.id}` });
    expect(fromTask.json()).toHaveLength(1);
  });
});

describe('task completion auto-logging', () => {
  it('files a timeline block when a task is checked off', async () => {
    const task = (await server.app.inject({
      method: 'POST',
      url: '/api/tasks',
      payload: { title: 'فرستادن گزارش', space: 'work', estimatedMinutes: 25 },
    })).json();

    await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/done`, payload: {} });

    const day = (await server.app.inject({ method: 'GET', url: `/api/log?from=0&to=${today().end + 1}` })).json();
    expect(day.items).toHaveLength(1);
    expect(day.items[0]).toMatchObject({ text: 'فرستادن گزارش', space: 'work', source: `task:${task.id}` });
    expect(day.items[0].endAt - day.items[0].startAt).toBe(25 * MINUTE_MS);
  });

  it('uses the configured default duration when the task has no estimate', async () => {
    await server.app.inject({ method: 'PUT', url: '/api/settings', payload: { taskDoneLogMinutes: 40 } });
    const task = (await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'بی‌تخمین' } })).json();
    await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/done`, payload: {} });

    const day = (await server.app.inject({ method: 'GET', url: `/api/log?from=0&to=${today().end + 1}` })).json();
    expect(day.items[0].endAt - day.items[0].startAt).toBe(40 * MINUTE_MS);
  });

  it('skips auto-logging when the setting is off, and honours a per-call override', async () => {
    await server.app.inject({ method: 'PUT', url: '/api/settings', payload: { autoLogOnTaskDone: false } });
    const off = (await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'بدون لاگ' } })).json();
    await server.app.inject({ method: 'POST', url: `/api/tasks/${off.id}/done`, payload: {} });
    expect((await server.app.inject({ method: 'GET', url: `/api/log?from=0&to=${today().end + 1}` })).json().items).toHaveLength(0);

    const forced = (await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'با لاگ' } })).json();
    await server.app.inject({ method: 'POST', url: `/api/tasks/${forced.id}/done`, payload: { autoLog: true } });
    expect((await server.app.inject({ method: 'GET', url: `/api/log?from=0&to=${today().end + 1}` })).json().items).toHaveLength(1);
  });

  it('undoing the check removes the block it created, but not an edited one', async () => {
    const task = (await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'تماس' } })).json();
    await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/done`, payload: {} });
    const auto = (await server.app.inject({ method: 'GET', url: `/api/log?from=0&to=${today().end + 1}` })).json().items[0];

    await server.app.inject({ method: 'PATCH', url: `/api/log/${auto.id}`, payload: { text: 'تماس با پشتیبانی' } });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/status`, payload: { status: 'todo' } });
    expect((await server.app.inject({ method: 'GET', url: `/api/log/${auto.id}` })).statusCode).toBe(200);

    const second = (await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'ایمیل' } })).json();
    await server.app.inject({ method: 'POST', url: `/api/tasks/${second.id}/done`, payload: {} });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${second.id}/status`, payload: { status: 'todo' } });
    const left = (await server.app.inject({ method: 'GET', url: `/api/log?from=0&to=${today().end + 1}` })).json().items;
    expect(left.map((item: { text: string }) => item.text)).toEqual(['تماس با پشتیبانی']);
  });
});

describe('editing and deleting', () => {
  it('updates text, times and space', async () => {
    const entry = entryOf(await post('/api/log', { text: 'اولیه', startAt: at(9), endAt: at(10), space: 'work' }));
    const patched = await server.app.inject({
      method: 'PATCH',
      url: `/api/log/${entry.id}`,
      payload: { text: 'ویرایش', space: 'personal', endAt: at(11) },
    });
    expect(patched.json().entry).toMatchObject({ text: 'ویرایش', space: 'personal', endAt: at(11) });

    const reopened = await server.app.inject({ method: 'PATCH', url: `/api/log/${entry.id}`, payload: { clearEnd: true } });
    expect(reopened.json().entry.endAt).toBeNull();
  });

  it('deletes an entry and drops its links', async () => {
    const task = (await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'مرتبط' } })).json();
    const entry = entryOf(await post('/api/log', { text: 'به‌زودی حذف', startAt: at(9), endAt: at(10), taskIds: [task.id] }));
    expect((await server.app.inject({ method: 'GET', url: `/api/links?fromKind=log&fromId=${entry.id}` })).json()).toHaveLength(1);

    expect((await server.app.inject({ method: 'DELETE', url: `/api/log/${entry.id}` })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'GET', url: `/api/log/${entry.id}` })).statusCode).toBe(404);
    expect((await server.app.inject({ method: 'GET', url: `/api/links?fromKind=log&fromId=${entry.id}` })).json()).toHaveLength(0);
  });

  it('rejects an empty entry text and an unknown id', async () => {
    expect((await post('/api/log', { text: '  ', startAt: at(9) })).status).toBe(400);
    expect((await server.app.inject({ method: 'PATCH', url: '/api/log/999', payload: { text: 'x' } })).statusCode).toBe(404);
  });
});
