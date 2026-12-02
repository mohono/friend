import { dayRange, todayJalali, weekRange, addJalaliDays, jalaliToInstant } from '@friend/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startTestServer, type TestServer } from '../../test-utils.js';
import { tasksModule } from './index.js';

let server: TestServer;

beforeEach(async () => {
  server = await startTestServer([tasksModule]);
});

afterEach(async () => {
  await server?.close();
});

const now = () => Date.now();
const today = () => dayRange(todayJalali(now()));

async function create(payload: Record<string, unknown>) {
  const response = await server.app.inject({ method: 'POST', url: '/api/tasks', payload });
  expect(response.statusCode, JSON.stringify(response.json())).toBe(201);
  return response.json();
}

async function list(query = '') {
  const response = await server.app.inject({ method: 'GET', url: `/api/tasks${query}` });
  expect(response.statusCode).toBe(200);
  return response.json() as { items: unknown[]; total: number };
}

describe('creating tasks', () => {
  it('accepts a title alone and applies smart defaults', async () => {
    const task = await create({ title: 'فرستادن گزارش' });
    expect(task).toMatchObject({
      title: 'فرستادن گزارش',
      status: 'todo',
      space: 'personal',
      priority: 0,
      dueAt: null,
      hasDueTime: false,
      tags: [],
      subtasks: [],
      subtaskCount: 0,
    });
  });

  it('remembers the space it last used for the next quick entry', async () => {
    await create({ title: 'جلسه با تیم', space: 'work' });
    const next = await create({ title: 'خرید نان' });
    expect(next.space).toBe('work');
    const settings = (await server.app.inject({ method: 'GET', url: '/api/settings' })).json();
    expect(settings.lastUsedSpace).toBe('work');
  });

  it('rejects an empty title', async () => {
    const response = await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: ' ' } });
    expect(response.statusCode).toBe(400);
  });

  it('stores a full task with recurrence and tags', async () => {
    const tag = (await server.app.inject({ method: 'POST', url: '/api/tags', payload: { name: 'مهم', kind: 'task' } })).json();
    const range = today();
    const task = await create({
      title: 'مرور هفتگی',
      description: 'چک کردن کارهای باز',
      space: 'work',
      priority: 3,
      dueAt: range.end - 3_600_000,
      hasDueTime: true,
      estimatedMinutes: 45,
      recurrence: { rule: 'weekly', weekdays: [0, 3] },
      tagIds: [tag.id],
    });

    expect(task).toMatchObject({ priority: 3, estimatedMinutes: 45, hasDueTime: true });
    expect(task.recurrence).toEqual({ rule: 'weekly', interval: 1, unit: 'week', weekdays: [0, 3] });
    expect(task.tags).toEqual([{ id: tag.id, name: 'مهم' }]);
  });

  it('refuses a task pointing at a missing project', async () => {
    const response = await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'x', projectId: 999 } });
    expect(response.statusCode).toBe(404);
  });
});

describe('views and filters', () => {
  it('splits today, overdue and inbox by the epoch range sent from the client', async () => {
    const range = today();
    const week = weekRange(todayJalali(now()));
    const yesterday = jalaliToInstant(addJalaliDays(todayJalali(now()), -2), { hour: 9 });
    const inThreeDays = jalaliToInstant(addJalaliDays(todayJalali(now()), 3), { hour: 9 });

    await create({ title: 'امروزی', dueAt: range.end - 60_000 });
    await create({ title: 'عقب‌افتاده', dueAt: yesterday });
    await create({ title: 'بی‌تاریخ' });
    await create({ title: 'بعدی', dueAt: inThreeDays, space: 'work' });

    expect((await list('?view=today')).items.map((item: any) => item.title)).toEqual(['امروزی']);
    expect((await list('?view=overdue')).items.map((item: any) => item.title)).toEqual(['عقب‌افتاده']);
    expect((await list('?view=inbox')).items.map((item: any) => item.title)).toEqual(['بی‌تاریخ']);
    expect((await list('?view=all')).total).toBe(4);
    expect((await list(`?view=week&from=${week.start}&to=${week.end}`)).total).toBeGreaterThanOrEqual(2);

    // Explicit ranges override the derived ones.
    const narrow = await list(`?view=today&from=${range.start}&to=${range.start + 1000}`);
    expect(narrow.items).toHaveLength(0);
  });

  it('filters by space, priority and status', async () => {
    await create({ title: 'کاری', space: 'work', priority: 3 });
    await create({ title: 'شخصی', space: 'personal', priority: 1 });
    expect((await list('?space=work')).items).toHaveLength(1);
    expect((await list('?space=personal')).items).toHaveLength(1);
    expect((await list('?priority=3')).items.map((item: any) => item.title)).toEqual(['کاری']);
    expect((await list('?status=done')).items).toHaveLength(0);
  });

  it('filters by project and tag', async () => {
    const project = (await server.app.inject({
      method: 'POST',
      url: '/api/projects',
      payload: { name: 'سایت', space: 'work' },
    })).json();
    const tag = (await server.app.inject({ method: 'POST', url: '/api/tags', payload: { name: 'فوری', kind: 'task' } })).json();

    await create({ title: 'طراحی', space: 'work', projectId: project.id, tagIds: [tag.id] });
    await create({ title: 'دیگر', space: 'work' });

    expect((await list(`?projectId=${project.id}`)).items.map((item: any) => item.title)).toEqual(['طراحی']);
    expect((await list(`?tagId=${tag.id}`)).items.map((item: any) => item.title)).toEqual(['طراحی']);
    const tagged = (await list(`?tagId=${tag.id}`)).items[0] as any;
    expect(tagged.projectName).toBe('سایت');

    const usage = (await server.app.inject({ method: 'GET', url: '/api/tags' })).json();
    expect(usage.find((item: any) => item.id === tag.id).usageCount).toBe(1);
  });

  it('searches with FTS and survives persian letter variants', async () => {
    await create({ title: 'کلید اتاق سرور', description: 'پشت میز' });
    await create({ title: 'خرید نان' });

    expect((await list('?q=کلید')).items).toHaveLength(1);
    // Arabic kaf instead of the Persian one still matches, because search mirrors are folded.
    expect((await list('?q=كلید')).items).toHaveLength(1);
    expect((await list('?q=اتاق')).items).toHaveLength(1);
    expect((await list('?q=نان')).items).toHaveLength(1);
    expect((await list('?q=ناموجود'))).toMatchObject({ items: [], total: 0 });
    // Punctuation-only queries must not break the match syntax.
    expect((await list('?q="')).items).toHaveLength(0);
  });

  it('paginates and reports the unpaginated total', async () => {
    for (let index = 0; index < 5; index += 1) await create({ title: `تسک ${index}`, dueAt: today().start + index * 60_000 });
    const page = await list('?limit=2&offset=2&sort=due');
    expect(page.total).toBe(5);
    expect(page.items).toHaveLength(2);
  });
});

describe('status changes and recurrence', () => {
  it('marks done, stamps completedAt and emits the completion event', async () => {
    const events: unknown[] = [];
    server.ctx.bus.on('task.completed', (payload) => events.push(payload));

    const task = await create({ title: 'تمام شد', estimatedMinutes: 30 });
    const response = await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/done`, payload: {} });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'done', completedAt: expect.any(Number) });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ taskId: task.id, title: 'تمام شد', estimatedMinutes: 30, recurring: false });
  });

  it('reopening clears completedAt and emits reopened', async () => {
    const events: unknown[] = [];
    server.ctx.bus.on('task.reopened', (payload) => events.push(payload));
    const task = await create({ title: 'برگشت' });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/status`, payload: { status: 'done' } });
    const back = await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/status`, payload: { status: 'todo' } });
    expect(back.json().completedAt).toBeNull();
    expect(events).toEqual([{ taskId: task.id, status: 'todo' }]);
  });

  it('files the next occurrence when a recurring task is completed', async () => {
    const range = today();
    const task = await create({
      title: 'جلسه‌ی روزانه',
      dueAt: range.end - 3_600_000,
      hasDueTime: true,
      recurrence: { rule: 'daily' },
    });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/done`, payload: {} });

    const all = await list('?view=all');
    expect(all.total).toBe(2);
    const next = all.items.find((item: any) => item.parentId === task.id) as any;
    expect(next).toMatchObject({ status: 'todo', title: 'جلسه‌ی روزانه', space: task.space });
    // Next day, same wall-clock time.
    expect(new Date(next.dueAt).toISOString()).toBe(new Date(task.dueAt + 86_400_000).toISOString());
  });

  it('deletes only an untouched generated occurrence when reopening', async () => {
    const task = await create({ title: 'هر هفته', recurrence: { rule: 'weekly' }, dueAt: today().end - 60_000 });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/done`, payload: {} });
    const generated = (await list('?view=all')).items.find((item: any) => item.parentId === task.id) as any;
    expect(generated).toBeTruthy();

    await server.app.inject({ method: 'PATCH', url: `/api/tasks/${generated.id}`, payload: { title: 'ویرایش‌شده' } });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/status`, payload: { status: 'todo' } });

    const stillThere = await server.app.inject({ method: 'GET', url: `/api/tasks/${generated.id}` });
    expect(stillThere.statusCode).toBe(200);
  });
});

describe('overdue actions', () => {
  it('moves a task to today, tomorrow or drops the date', async () => {
    const yesterday = jalaliToInstant(addJalaliDays(todayJalali(now()), -3), { hour: 9 });
    const task = await create({ title: 'عقب‌مانده', dueAt: yesterday, hasDueTime: true });

    const toToday = await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/snooze`, payload: { to: 'today' } });
    const range = today();
    expect(toToday.json().dueAt).toBeGreaterThanOrEqual(range.start);
    expect(toToday.json().dueAt).toBeLessThan(range.end);
    // The chosen time of day survives the move.
    expect(toToday.json().dueAt - range.start).toBe(yesterday - dayRange(addJalaliDays(todayJalali(now()), -3)).start);

    const toTomorrow = await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/snooze`, payload: { to: 'tomorrow' } });
    expect(toTomorrow.json().dueAt).toBeGreaterThanOrEqual(dayRange(addJalaliDays(todayJalali(now()), 1)).start);

    const dropped = await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/snooze`, payload: { to: 'none' } });
    expect(dropped.json()).toMatchObject({ dueAt: null, hasDueTime: false });

    const bad = await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/snooze`, payload: { to: 'nextyear' } });
    expect(bad.statusCode).toBe(400);
  });
});

describe('subtasks', () => {
  it('adds, toggles and removes checklist items with counts on the task', async () => {
    const task = await create({ title: 'چک‌لیست' });
    const first = await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/subtasks`, payload: { title: 'قدم اول' } });
    expect(first.statusCode).toBe(201);
    const second = (await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/subtasks`, payload: { title: 'قدم دوم' } })).json();

    const toggled = await server.app.inject({ method: 'PATCH', url: `/api/subtasks/${second.id}`, payload: { done: true } });
    expect(toggled.json()).toMatchObject({ done: true, doneAt: expect.any(Number) });

    const loaded = (await server.app.inject({ method: 'GET', url: `/api/tasks/${task.id}` })).json();
    expect(loaded.subtasks).toHaveLength(2);
    expect(loaded).toMatchObject({ subtaskCount: 2, subtaskDoneCount: 1 });

    const removed = await server.app.inject({ method: 'DELETE', url: `/api/subtasks/${second.id}` });
    expect(removed.statusCode).toBe(200);
    expect(((await server.app.inject({ method: 'GET', url: `/api/tasks/${task.id}` })).json()).subtaskCount).toBe(1);
  });
});

describe('projects', () => {
  it('creates once per name and space, counts tasks and frees them on delete', async () => {
    const created = await server.app.inject({ method: 'POST', url: '/api/projects', payload: { name: 'اپلیکیشن', space: 'work' } });
    const again = await server.app.inject({ method: 'POST', url: '/api/projects', payload: { name: 'اپلیکیشن', space: 'work' } });
    expect(again.json().id).toBe(created.json().id);

    const other = (await server.app.inject({ method: 'POST', url: '/api/projects', payload: { name: 'اپلیکیشن', space: 'personal' } })).json();
    expect(other.id).not.toBe(created.json().id);

    const task = await create({ title: 'کار پروژه', space: 'work', projectId: created.json().id });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${task.id}/done`, payload: {} });

    const projects = (await server.app.inject({ method: 'GET', url: '/api/projects?space=work' })).json();
    expect(projects[0]).toMatchObject({ name: 'اپلیکیشن', openCount: 0, doneCount: 1 });

    await server.app.inject({ method: 'DELETE', url: `/api/projects/${created.json().id}` });
    const after = (await server.app.inject({ method: 'GET', url: `/api/tasks/${task.id}` })).json();
    expect(after.projectId).toBeNull();
  });
});

describe('deleting and stats', () => {
  it('removes a task, its tag rows and its links', async () => {
    const tag = (await server.app.inject({ method: 'POST', url: '/api/tags', payload: { name: 'پاک‌شدنی', kind: 'task' } })).json();
    const task = await create({ title: 'حذف', tagIds: [tag.id] });
    await server.app.inject({ method: 'POST', url: '/api/links', payload: { fromKind: 'task', fromId: task.id, toKind: 'note', toId: 1 } });

    expect((await server.app.inject({ method: 'DELETE', url: `/api/tasks/${task.id}` })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'GET', url: `/api/tasks/${task.id}` })).statusCode).toBe(404);
    expect((await server.app.inject({ method: 'GET', url: '/api/links' })).json()).toHaveLength(0);

    const tags = (await server.app.inject({ method: 'GET', url: '/api/tags' })).json();
    expect(tags.find((item: any) => item.id === tag.id).usageCount).toBe(0);
  });

  it('reports counts for a range', async () => {
    const range = today();
    await create({ title: 'باز', dueAt: range.start + 60_000, estimatedMinutes: 20, space: 'work' });
    await create({ title: 'قدیمی', dueAt: range.start - 86_400_000 });
    const done = await create({ title: 'تمام', dueAt: range.start + 1000 });
    await server.app.inject({ method: 'POST', url: `/api/tasks/${done.id}/done`, payload: {} });

    const stats = (await server.app.inject({ method: 'GET', url: `/api/tasks/stats?from=${range.start}&to=${range.end}` })).json();
    expect(stats).toMatchObject({
      total: 3,
      completedInRange: 1,
      overdueOpen: 1,
      estimatedMinutes: 20,
    });
    expect(stats.byStatus).toEqual({ todo: 2, doing: 0, done: 1 });
    expect(stats.bySpace.work).toBe(2);
  });
});
