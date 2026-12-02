import { afterEach, describe, expect, it } from 'vitest';
import { startTestServer, type TestServer } from './test-utils.js';

let server: TestServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

describe('server shell', () => {
  it('reports health with the core migrations applied', async () => {
    server = await startTestServer();
    const response = await server.app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.ok).toBe(true);
    expect(body.modules).toContain('core');
    expect(body.migrations.core).toEqual([1]);
    // Proves the Jalali engine works on the server too: Persian digits, month name, 24-hour clock.
    expect(body.localTime).toMatch(/^[۰-۹]+ [؀-ۿ]+ [۰-۹]{4} · [۰-۹]{2}:[۰-۹]{2}$/);
  });

  it('404s unknown api routes as json', async () => {
    server = await startTestServer();
    const response = await server.app.inject({ method: 'GET', url: '/api/nope' });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.message).toContain('وجود ندارد');
  });

  it('rejects a request from another website', async () => {
    server = await startTestServer();
    const response = await server.app.inject({
      method: 'PUT',
      url: '/api/settings',
      headers: { origin: 'https://evil.example' },
      payload: { theme: 'dark' },
    });
    expect(response.statusCode).toBe(403);

    const allowed = await server.app.inject({
      method: 'GET',
      url: '/api/settings',
      headers: { origin: 'http://127.0.0.1:8787', host: '127.0.0.1:8787' },
    });
    expect(allowed.statusCode).toBe(200);
  });

  it('serves the built client with an SPA fallback when present', async () => {
    server = await startTestServer();
    const response = await server.app.inject({ method: 'GET', url: '/tasks/12' });
    // No client build in unit tests, so the fallback explains what to do instead of rendering HTML.
    expect(response.statusCode).toBe(404);
    expect(response.json().error.message).toContain('npm run build');
  });
});

describe('settings api', () => {
  it('returns defaults before anything is saved', async () => {
    server = await startTestServer();
    const body = (await server.app.inject({ method: 'GET', url: '/api/settings' })).json();
    expect(body).toMatchObject({ theme: 'system', digits: 'fa', defaultSpace: 'personal', autoLogOnTaskDone: true });
  });

  it('persists patches and merges them on read', async () => {
    server = await startTestServer();
    const saved = await server.app.inject({ method: 'PUT', url: '/api/settings', payload: { digits: 'en' } });
    expect(saved.json().digits).toBe('en');
    expect(saved.json().theme).toBe('system');

    const again = await server.app.inject({ method: 'PATCH', url: '/api/settings', payload: { defaultSpace: 'work' } });
    expect(again.json()).toMatchObject({ digits: 'en', defaultSpace: 'work' });
  });

  it('rejects unknown settings and bad enum values', async () => {
    server = await startTestServer();
    const bad = await server.app.inject({ method: 'PUT', url: '/api/settings', payload: { digits: 'ar' } });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.message).toContain('لطفاً');

    const empty = await server.app.inject({ method: 'PUT', url: '/api/settings', payload: {} });
    expect(empty.statusCode).toBe(400);
  });
});

describe('tags api', () => {
  it('creates, lists and deletes tags', async () => {
    server = await startTestServer();
    const created = await server.app.inject({
      method: 'POST',
      url: '/api/tags',
      payload: { name: 'مهم', kind: 'task', space: 'work' },
    });
    expect(created.statusCode).toBe(201);
    const tag = created.json();
    expect(tag).toMatchObject({ name: 'مهم', kind: 'task', space: 'work', usageCount: 0 });

    const listed = (await server.app.inject({ method: 'GET', url: '/api/tags?kind=task&space=work' })).json();
    expect(listed).toHaveLength(1);

    // The same name in a different space is a different tag.
    const other = await server.app.inject({
      method: 'POST',
      url: '/api/tags',
      payload: { name: 'مهم', kind: 'task', space: 'personal' },
    });
    expect(other.json().id).not.toBe(tag.id);

    const removed = await server.app.inject({ method: 'DELETE', url: `/api/tags/${tag.id}` });
    expect(removed.statusCode).toBe(200);
    expect((await server.app.inject({ method: 'DELETE', url: `/api/tags/${tag.id}` })).statusCode).toBe(404);
  });

  it('is idempotent for a repeated name in the same space', async () => {
    server = await startTestServer();
    const first = await server.app.inject({ method: 'POST', url: '/api/tags', payload: { name: 'خانه', kind: 'task' } });
    const second = await server.app.inject({ method: 'POST', url: '/api/tags', payload: { name: 'خانه', kind: 'task' } });
    expect(second.json().id).toBe(first.json().id);
  });

  it('refuses a tag name that is only whitespace', async () => {
    server = await startTestServer();
    const response = await server.app.inject({ method: 'POST', url: '/api/tags', payload: { name: '   ', kind: 'task' } });
    expect(response.statusCode).toBe(400);
  });
});

describe('links api', () => {
  it('creates a link readable from both ends', async () => {
    server = await startTestServer();
    const created = await server.app.inject({
      method: 'POST',
      url: '/api/links',
      payload: { fromKind: 'task', fromId: 1, toKind: 'note', toId: 7 },
    });
    expect(created.statusCode).toBe(201);

    const forTask = await server.app.inject({ method: 'GET', url: '/api/links?fromKind=task&fromId=1' });
    expect(forTask.json()).toHaveLength(1);

    const forNote = await server.app.inject({ method: 'GET', url: '/api/links?toKind=note&toId=7' });
    expect(forNote.json()).toHaveLength(1);
  });

  it('does not duplicate an existing link and rejects self-links', async () => {
    server = await startTestServer();
    const payload = { fromKind: 'task', fromId: 1, toKind: 'note', toId: 7 };
    await server.app.inject({ method: 'POST', url: '/api/links', payload });
    const again = await server.app.inject({ method: 'POST', url: '/api/links', payload });
    expect(again.json().id).toBe((await server.app.inject({ method: 'GET', url: '/api/links' })).json()[0].id);

    const self = await server.app.inject({
      method: 'POST',
      url: '/api/links',
      payload: { fromKind: 'task', fromId: 3, toKind: 'task', toId: 3 },
    });
    expect(self.statusCode).toBe(400);
  });
});
