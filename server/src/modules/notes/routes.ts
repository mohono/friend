import {
  noteCreateSchema,
  noteFolderCreateSchema,
  noteFolderUpdateSchema,
  noteListQuerySchema,
  noteSearchQuerySchema,
  noteUpdateSchema,
} from '@friend/shared';
import type { FastifyInstance } from 'fastify';
import { parseIdParam, parseOr } from '../../http/validate.js';
import type { ModuleContext } from '../types.js';
import { NoteService } from './note-service.js';

export function registerNoteRoutes(app: FastifyInstance, ctx: ModuleContext): void {
  const service = new NoteService(ctx);
  const idOf = (params: unknown) => parseIdParam((params as { id: string }).id);

  app.get('/api/notes', (request) => service.list(parseOr(noteListQuerySchema, request.query)));

  app.get('/api/notes/search', (request) => {
    const query = parseOr(noteSearchQuerySchema, request.query);
    return service.list({ q: query.q, space: query.space, limit: query.limit ?? 50 });
  });

  app.post('/api/notes', (request, reply) => {
    reply.code(201);
    return service.create(parseOr(noteCreateSchema, request.body));
  });

  app.get('/api/notes/:id', (request) => service.get(idOf(request.params)));

  app.patch('/api/notes/:id', (request) => service.update(idOf(request.params), parseOr(noteUpdateSchema, request.body)));

  app.post('/api/notes/:id/pin', (request) => {
    const body = parseOr(noteUpdateSchema, request.body ?? {});
    return service.setPinned(idOf(request.params), Boolean(body.pinned));
  });

  app.delete('/api/notes/:id', (request) => {
    service.remove(idOf(request.params));
    return { ok: true };
  });

  app.get('/api/note-folders', () => service.folders());

  app.post('/api/note-folders', (request, reply) => {
    reply.code(201);
    return service.createFolder(parseOr(noteFolderCreateSchema, request.body));
  });

  app.patch('/api/note-folders/:id', (request) => service.updateFolder(idOf(request.params), parseOr(noteFolderUpdateSchema, request.body)));

  app.delete('/api/note-folders/:id', (request) => {
    service.removeFolder(idOf(request.params));
    return { ok: true };
  });
}
