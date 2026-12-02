import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../types/settings.js';
import {
  booleanish,
  linkCreateSchema,
  logCreateSchema,
  logFinishedSchema,
  logQuickSchema,
  logUpdateSchema,
  noteCreateSchema,
  noteListQuerySchema,
  projectCreateSchema,
  quickAddSchema,
  recurrenceSchema,
  settingsUpdateSchema,
  subtaskCreateSchema,
  tagCreateSchema,
  taskCreateSchema,
  taskListQuerySchema,
  taskUpdateSchema,
} from './index.js';

describe('task schemas', () => {
  it('accepts a one-field quick add', () => {
    const parsed = taskCreateSchema.parse({ title: '  نوشتن گزارش  ' });
    expect(parsed).toEqual({ title: 'نوشتن گزارش' });
  });

  it('rejects an empty title', () => {
    expect(taskCreateSchema.safeParse({ title: '   ' }).success).toBe(false);
    expect(taskCreateSchema.safeParse({}).success).toBe(false);
  });

  it('rejects an update with no fields', () => {
    expect(taskUpdateSchema.safeParse({}).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ priority: 3 }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({ priority: 9 }).success).toBe(false);
  });

  it('keeps due dates as epoch milliseconds', () => {
    const parsed = taskCreateSchema.parse({ title: 'a', dueAt: '1764500000000', hasDueTime: 'true' });
    expect(parsed.dueAt).toBe(1764500000000);
    expect(parsed.hasDueTime).toBe(true);
    expect(taskCreateSchema.safeParse({ title: 'a', dueAt: '1404-09-09' }).success).toBe(false);
  });

  it('validates recurrence configuration', () => {
    expect(recurrenceSchema.safeParse({ rule: 'weekly', weekdays: [0, 6] }).success).toBe(true);
    expect(recurrenceSchema.safeParse({ rule: 'custom' }).success).toBe(false);
    expect(recurrenceSchema.safeParse({ rule: 'custom', unit: 'week', interval: 2 }).success).toBe(true);
    expect(recurrenceSchema.safeParse({ rule: 'yearly' }).success).toBe(false);
  });

  it('coerces query strings from the URL', () => {
    const parsed = taskListQuerySchema.parse({
      view: 'today',
      space: 'work',
      limit: '25',
      offset: '0',
      from: '1764400000000',
      includeDone: 'true',
      projectId: '',
    });
    expect(parsed.limit).toBe(25);
    expect(parsed.includeDone).toBe(true);
    expect(parsed.projectId).toBeUndefined();
    expect(taskListQuerySchema.safeParse({ view: 'someday' }).success).toBe(false);
  });

  it('validates subtasks and projects', () => {
    expect(subtaskCreateSchema.safeParse({ title: 'چک کردن' }).success).toBe(true);
    expect(subtaskCreateSchema.safeParse({ title: '' }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ name: 'پروژه', space: 'work' }).success).toBe(true);
    expect(projectCreateSchema.safeParse({ name: 'پروژه', space: 'side' }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ name: 'پروژه', space: 'work', color: 'red' }).success).toBe(false);
  });
});

describe('log schemas', () => {
  it('requires text and an explicit start for the full form', () => {
    expect(logCreateSchema.safeParse({ text: 'جلسه', startAt: 1764500000000 }).success).toBe(true);
    expect(logCreateSchema.safeParse({ text: 'جلسه' }).success).toBe(false);
    expect(logCreateSchema.safeParse({ text: 'جلسه', startAt: 1, endAt: null }).success).toBe(true);
  });

  it('lets quick mode omit the start time', () => {
    expect(logQuickSchema.parse({ text: 'کد زدن' })).toEqual({ text: 'کد زدن' });
  });

  it('bounds a finished duration to a day', () => {
    expect(logFinishedSchema.safeParse({ text: 'خواب', durationMinutes: 480 }).success).toBe(true);
    expect(logFinishedSchema.safeParse({ text: 'x', durationMinutes: 0 }).success).toBe(false);
    expect(logFinishedSchema.safeParse({ text: 'x', durationMinutes: 1441 }).success).toBe(false);
  });

  it('refuses an end before the start', () => {
    expect(logUpdateSchema.safeParse({ startAt: 2000, endAt: 1000 }).success).toBe(false);
    expect(logUpdateSchema.safeParse({ endAt: null }).success).toBe(true);
    expect(logUpdateSchema.safeParse({}).success).toBe(false);
  });
});

describe('note schemas', () => {
  it('accepts quick capture with body text only', () => {
    const parsed = noteCreateSchema.parse({ body: 'یک ایده‌ی سریع' });
    expect(parsed.body).toBe('یک ایده‌ی سریع');
  });

  it('rejects a completely empty note', () => {
    expect(noteCreateSchema.safeParse({}).success).toBe(false);
    expect(noteCreateSchema.safeParse({ title: '   ', body: '' }).success).toBe(false);
  });

  it('parses list filters', () => {
    const parsed = noteListQuerySchema.parse({ q: 'ایده', pinnedOnly: '1', folderId: '3' });
    expect(parsed.pinnedOnly).toBe(true);
    expect(parsed.folderId).toBe(3);
    expect(noteListQuerySchema.safeParse({ space: 'both' }).success).toBe(false);
  });
});

describe('core schemas', () => {
  it('accepts partial settings patches', () => {
    expect(settingsUpdateSchema.safeParse({ theme: 'dark' }).success).toBe(true);
    expect(settingsUpdateSchema.safeParse({ digits: 'fa', autoLogOnTaskDone: false }).success).toBe(true);
    expect(settingsUpdateSchema.safeParse({}).success).toBe(false);
    expect(settingsUpdateSchema.safeParse({ digits: 'ar' }).success).toBe(false);
    expect(DEFAULT_SETTINGS.digits).toBe('fa');
    expect(DEFAULT_SETTINGS.theme).toBe('system');
  });

  it('defaults tag kind', () => {
    expect(tagCreateSchema.parse({ name: 'مهم' })).toMatchObject({ kind: 'task' });
    expect(tagCreateSchema.safeParse({ name: 'برچسب', kind: 'meeting' }).success).toBe(false);
  });

  it('refuses self links', () => {
    expect(linkCreateSchema.safeParse({ fromKind: 'task', fromId: 1, toKind: 'note', toId: 7 }).success).toBe(true);
    expect(linkCreateSchema.safeParse({ fromKind: 'task', fromId: 1, toKind: 'task', toId: 1 }).success).toBe(false);
    expect(linkCreateSchema.safeParse({ fromKind: 'project', fromId: 1, toKind: 'note', toId: 7 }).success).toBe(false);
  });

  it('coerces booleanish query values', () => {
    expect(booleanish.parse('true')).toBe(true);
    expect(booleanish.parse('0')).toBe(false);
    expect(booleanish.parse(true)).toBe(true);
  });
});

describe('quick add schema', () => {
  it('defaults to auto classification', () => {
    expect(quickAddSchema.parse({ text: 'تماس با مشتری' })).toMatchObject({ kind: 'auto' });
    expect(quickAddSchema.safeParse({ text: '' }).success).toBe(false);
    expect(quickAddSchema.safeParse({ text: 'a', kind: 'idea' }).success).toBe(false);
  });
});
