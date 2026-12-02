import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startTestServer, type TestServer } from '../../test-utils.js';
import { notesModule } from './index.js';
import { tasksModule } from '../tasks/index.js';
import { logModule } from '../log/index.js';

let server: TestServer;

beforeEach(async () => {
  server = await startTestServer([tasksModule, logModule, notesModule]);
});

afterEach(async () => {
  await server?.close();
});

async function createNote(payload: Record<string, unknown>) {
  const response = await server.app.inject({ method: 'POST', url: '/api/notes', payload });
  return { status: response.statusCode, body: response.json(), raw: response.body };
}

async function listNotes(query = '') {
  const response = await server.app.inject({ method: 'GET', url: `/api/notes${query}` });
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as { items: any[]; total: number };
}

const enc = (value: string) => encodeURIComponent(value);

describe('creating notes', () => {
  it('accepts quick capture with text only and derives a title', async () => {
    const { status, body } = await createNote({ body: '<p>ایده‌ی راه‌اندازی کتابخانه‌ی محلی</p>' });
    expect(status).toBe(201);
    expect(body).toMatchObject({
      title: 'ایده‌ی راه‌اندازی کتابخانه‌ی محلی',
      space: 'personal',
      pinned: false,
      folderId: null,
    });
    expect(body.preview).toBe('ایده‌ی راه‌اندازی کتابخانه‌ی محلی');
  });

  it('stores html but never lets tags leak into the preview', async () => {
    const note = (await createNote({ title: 'برنامه', body: '<h2>هفته‌ی آینده</h2><ul><li>تمرین</li><li>خرید</li></ul>' })).body;
    expect(note.body).toContain('<h2>');
    expect(note.preview).toBe('هفته‌ی آینده تمرین خرید');
  });

  it('rejects a note with no text at all', async () => {
    expect((await createNote({})).status).toBe(400);
    expect((await createNote({ title: '  ', body: '<p>  </p>' })).status).toBe(400);
  });
});

describe('search', () => {
  beforeEach(async () => {
    await createNote({ title: 'کلید اتاق سرور', body: '<p>زیر گلدان</p>', space: 'work' });
    await createNote({ title: 'خرید خانه', body: '<p>باغ و <strong>حیاط</strong></p>', space: 'personal' });
    await createNote({ title: 'یادداشت جلسه', body: '<p>بررسی كلید و قفل‌ها</p>', space: 'work' });
  });

  it('finds words in the title and the body', async () => {
    expect((await listNotes(`?q=${enc('کلید')}`)).items).toHaveLength(2);
    expect((await listNotes(`?q=${enc('گلدان')}`)).items.map((item) => item.title)).toEqual(['کلید اتاق سرور']);
    expect((await listNotes(`?q=${enc('حیاط')}`)).items.map((item) => item.title)).toEqual(['خرید خانه']);
  });

  it('folds arabic letter variants', async () => {
    // The third note was written with an arabic kaf in “كلید”.
    expect((await listNotes(`?q=${enc('كلید')}`)).items).toHaveLength(2);
  });

  it('ranks a title match above a body match', async () => {
    const items = (await listNotes(`?q=${enc('کلید')}`)).items;
    expect(items[0].title).toBe('کلید اتاق سرور');
  });

  it('falls back to a substring scan when the index finds nothing', async () => {
    expect((await listNotes(`?q=${enc('ید ات')}`)).items.map((item) => item.title)).toEqual(['کلید اتاق سرور']);
  });

  it('search endpoint takes a query and filters by space', async () => {
    const response = await server.app.inject({ method: 'GET', url: `/api/notes/search?q=${enc('کلید')}&space=work` });
    expect(response.json()).toMatchObject({ total: 2 });
  });

  it('does not search html markup', async () => {
    expect((await listNotes(`?q=${enc('strong')}`)).items).toHaveLength(0);
  });
});

describe('folders', () => {
  it('creates folders, reuses a name inside the same parent and supports nesting', async () => {
    const personal = (await server.app.inject({ method: 'POST', url: '/api/note-folders', payload: { name: 'شخصی' } })).json();
    const again = (await server.app.inject({ method: 'POST', url: '/api/note-folders', payload: { name: 'شخصی' } })).json();
    expect(again.id).toBe(personal.id);

    const child = (await server.app.inject({ method: 'POST', url: '/api/note-folders', payload: { name: 'سفر', parentId: personal.id } })).json();
    expect(child.parentId).toBe(personal.id);

    const all = (await server.app.inject({ method: 'GET', url: '/api/note-folders' })).json();
    expect(all.map((folder: { name: string }) => folder.name).sort()).toEqual(['سفر', 'شخصی'].sort());
    expect(all.find((folder: { name: string }) => folder.name === 'سفر').parentId).toBe(personal.id);
  });

  it('filters notes by folder and finds the uncategorised ones', async () => {
    const folder = (await server.app.inject({ method: 'POST', url: '/api/note-folders', payload: { name: 'کار' } })).json();
    await createNote({ title: 'داخل پوشه', body: 'x', folderId: folder.id });
    await createNote({ title: 'بی‌پوشه', body: 'y' });

    expect((await listNotes(`?folderId=${folder.id}`)).items.map((item) => item.title)).toEqual(['داخل پوشه']);
    expect((await listNotes('?uncategorized=true')).items.map((item) => item.title)).toEqual(['بی‌پوشه']);
    expect(((await server.app.inject({ method: 'GET', url: '/api/note-folders' })).json())[0]).toMatchObject({ noteCount: 1 });
  });

  it('refuses to nest a folder inside itself', async () => {
    const parent = (await server.app.inject({ method: 'POST', url: '/api/note-folders', payload: { name: 'والد' } })).json();
    const child = (await server.app.inject({ method: 'POST', url: '/api/note-folders', payload: { name: 'فرزند', parentId: parent.id } })).json();

    const circular = await server.app.inject({ method: 'PATCH', url: `/api/note-folders/${parent.id}`, payload: { parentId: child.id } });
    expect(circular.statusCode).toBe(400);
  });

  it('frees its notes when deleted', async () => {
    const folder = (await server.app.inject({ method: 'POST', url: '/api/note-folders', payload: { name: 'موقت' } })).json();
    const note = (await createNote({ title: 'زنده می‌ماند', body: 'x', folderId: folder.id })).body;
    await server.app.inject({ method: 'DELETE', url: `/api/note-folders/${folder.id}` });
    expect(((await server.app.inject({ method: 'GET', url: `/api/notes/${note.id}` })).json()).folderId).toBeNull();
  });
});

describe('tags, pinning and links', () => {
  it('attaches tags and filters by them', async () => {
    const tag = (await server.app.inject({ method: 'POST', url: '/api/tags', payload: { name: 'ایده', kind: 'note' } })).json();
    const note = (await createNote({ title: 'ایده‌ی اپ', body: 'z', tagIds: [tag.id] })).body;

    const filtered = await listNotes(`?tagId=${tag.id}`);
    expect(filtered.items.map((item) => item.id)).toEqual([note.id]);
    expect(filtered.items[0].tags).toEqual([{ id: tag.id, name: 'ایده' }]);

    const tags = (await server.app.inject({ method: 'GET', url: '/api/tags?kind=note' })).json();
    expect(tags[0].usageCount).toBe(1);
  });

  it('pins a note to the top of the list', async () => {
    const plain = (await createNote({ title: 'ساده', body: 'a' })).body;
    const pinned = (await createNote({ title: 'مهم', body: 'b' })).body;
    await server.app.inject({ method: 'POST', url: `/api/notes/${pinned.id}/pin`, payload: { pinned: true } });

    const items = (await listNotes()).items;
    expect(items[0].id).toBe(pinned.id);
    expect(items[0].pinned).toBe(true);
    expect((await listNotes('?pinnedOnly=true')).items.map((item) => item.id)).toEqual([pinned.id]);

    await server.app.inject({ method: 'POST', url: `/api/notes/${pinned.id}/pin`, payload: { pinned: false } });
    expect((await listNotes('?pinnedOnly=true')).items).toHaveLength(0);
    void plain;
  });

  it('links a note to a task and to a log entry, both directions', async () => {
    const task = (await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'تحقیق' } })).json();
    const log = (await server.app.inject({ method: 'POST', url: '/api/log/quick', payload: { text: 'خواندن مقاله' } })).json().entry;

    const note = (await createNote({ title: 'خلاصه', body: 'نتیجه', taskIds: [task.id], logIds: [log.id] })).body;
    expect(note.taskIds).toEqual([task.id]);
    expect(note.logIds).toEqual([log.id]);

    const fromTask = (await server.app.inject({ method: 'GET', url: `/api/links?fromKind=note&fromId=${note.id}&toKind=task` })).json();
    expect(fromTask).toHaveLength(1);

    const reloadedLog = (await server.app.inject({ method: 'GET', url: `/api/log/${log.id}` })).json();
    expect(reloadedLog.noteIds).toEqual([note.id]);
  });
});

describe('autosave and delete', () => {
  it('accepts partial patches and bumps updated_at', async () => {
    const note = (await createNote({ title: 'پیش‌نویس', body: '<p>نسخه‌ی یک</p>' })).body;
    await new Promise((resolve) => setTimeout(resolve, 5));

    const patched = await server.app.inject({
      method: 'PATCH',
      url: `/api/notes/${note.id}`,
      payload: { body: '<p>نسخه‌ی دو با کلمه‌ی خاص: زرافه</p>' },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ title: 'پیش‌نویس' });
    expect(patched.json().updatedAt).toBeGreaterThan(note.updatedAt);
    expect((await listNotes(`?q=${enc('زرافه')}`)).items).toHaveLength(1);
  });

  it('gives an untitled note a title from its first line', async () => {
    const note = (await createNote({ body: '<p>فقط متن</p>' })).body;
    expect(note.title).toBe('فقط متن');
    const renamed = await server.app.inject({ method: 'PATCH', url: `/api/notes/${note.id}`, payload: { body: '<p>متن جدیدتر</p>' } });
    expect(renamed.json().title).toBe('متن جدیدتر');

    const titled = (await createNote({ title: 'ثابت بمان', body: '<p>خبر</p>' })).body;
    await server.app.inject({ method: 'PATCH', url: `/api/notes/${titled.id}`, payload: { body: '<p>خبر دیگر</p>' } });
    expect(((await server.app.inject({ method: 'GET', url: `/api/notes/${titled.id}` })).json()).title).toBe('ثابت بمان');
  });

  it('deletes a note and drops its links', async () => {
    const task = (await server.app.inject({ method: 'POST', url: '/api/tasks', payload: { title: 'به یادداشت' } })).json();
    const note = (await createNote({ title: 'حذفی', body: 'x', taskIds: [task.id] })).body;
    expect((await server.app.inject({ method: 'GET', url: `/api/links?fromKind=note&fromId=${note.id}` })).json()).toHaveLength(1);

    expect((await server.app.inject({ method: 'DELETE', url: `/api/notes/${note.id}` })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'GET', url: `/api/notes/${note.id}` })).statusCode).toBe(404);
    expect((await server.app.inject({ method: 'GET', url: `/api/links?fromKind=note&fromId=${note.id}` })).json()).toHaveLength(0);
  });

  it('rejects unknown ids and empty patches', async () => {
    expect((await server.app.inject({ method: 'GET', url: '/api/notes/4242' })).statusCode).toBe(404);
    expect((await server.app.inject({ method: 'PATCH', url: '/api/notes/4242', payload: { title: 'x' } })).statusCode).toBe(404);
    const note = (await createNote({ title: 'چیز', body: 'x' })).body;
    expect((await server.app.inject({ method: 'PATCH', url: `/api/notes/${note.id}`, payload: {} })).statusCode).toBe(400);
  });
});
