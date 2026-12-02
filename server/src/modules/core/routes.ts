import { linkCreateSchema, linkListQuerySchema, settingsUpdateSchema, tagCreateSchema, tagListQuerySchema } from '@friend/shared';
import type { FastifyInstance } from 'fastify';
import { parseIdParam, parseOr } from '../../http/validate.js';
import type { ModuleContext } from '../types.js';

export function registerCoreRoutes(app: FastifyInstance, ctx: ModuleContext): void {
  app.get('/api/settings', () => ctx.settings.getAll());

  const saveSettings = (request: { body: unknown }) => ctx.settings.patch(parseOr(settingsUpdateSchema, request.body));
  app.put('/api/settings', saveSettings);
  app.patch('/api/settings', saveSettings);

  app.get('/api/tags', (request) => ctx.tags.list(parseOr(tagListQuerySchema, request.query)));
  app.post('/api/tags', (request, reply) => {
    reply.code(201);
    return ctx.tags.create(parseOr(tagCreateSchema, request.body));
  });
  app.delete('/api/tags/:id', (request) => {
    ctx.tags.remove(parseIdParam((request.params as { id: string }).id));
    return { ok: true };
  });

  app.get('/api/links', (request) => ctx.links.list(parseOr(linkListQuerySchema, request.query)));
  app.post('/api/links', (request, reply) => {
    reply.code(201);
    return ctx.links.create(parseOr(linkCreateSchema, request.body));
  });
  app.delete('/api/links/:id', (request) => {
    ctx.links.remove(parseIdParam((request.params as { id: string }).id));
    return { ok: true };
  });
}
