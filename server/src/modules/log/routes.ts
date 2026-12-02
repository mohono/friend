import {
  dayRange,
  logCreateSchema,
  logFinishSchema,
  logFinishedSchema,
  logListQuerySchema,
  logQuickSchema,
  logSuggestionsQuerySchema,
  logSummaryQuerySchema,
  logUpdateSchema,
  todayJalali,
  type InstantRange,
} from '@friend/shared';
import type { FastifyInstance } from 'fastify';
import { parseIdParam, parseOr } from '../../http/validate.js';
import type { ModuleContext } from '../types.js';
import { LogService } from './log-service.js';

/** Day windows come from the client; these defaults keep direct API use sane. */
function rangeOrDefault(query: { from?: number; to?: number }, now = Date.now()): InstantRange {
  const today = dayRange(todayJalali(now));
  return { start: query.from ?? today.start, end: query.to ?? today.end };
}

export function registerLogRoutes(app: FastifyInstance, ctx: ModuleContext): void {
  const service = new LogService(ctx);
  const idOf = (params: unknown) => parseIdParam((params as { id: string }).id);

  app.get('/api/log', (request) => {
    const query = parseOr(logListQuerySchema, request.query);
    const range = rangeOrDefault(query);
    return { range, items: service.list(range, query) };
  });

  app.get('/api/log/day', (request) => {
    const query = parseOr(logListQuerySchema, request.query);
    return service.day(rangeOrDefault(query), { space: query.space });
  });

  app.get('/api/log/summary', (request) => {
    const query = parseOr(logSummaryQuerySchema, request.query);
    return service.summary({ start: query.from, end: query.to }, query.space);
  });

  app.get('/api/log/suggestions', (request) => {
    const query = parseOr(logSuggestionsQuerySchema, request.query);
    return service.suggestions(query.q, query.limit ?? 8);
  });

  app.get('/api/log/:id', (request) => service.get(idOf(request.params)));

  app.post('/api/log', (request, reply) => {
    reply.code(201);
    return service.create(parseOr(logCreateSchema, request.body));
  });

  /** Mode (a): one line, Enter. Starts now or right after the previous block. */
  app.post('/api/log/quick', (request, reply) => {
    reply.code(201);
    return service.quick(parseOr(logQuickSchema, request.body));
  });

  /** Mode (b): “I just finished this, it took N minutes”. */
  app.post('/api/log/finished', (request, reply) => {
    reply.code(201);
    return service.finished(parseOr(logFinishedSchema, request.body));
  });

  app.post('/api/log/:id/finish', (request) => {
    const body = parseOr(logFinishSchema, request.body ?? {});
    return service.finishOngoing(idOf(request.params), body.endAt);
  });

  app.patch('/api/log/:id', (request) => service.update(idOf(request.params), parseOr(logUpdateSchema, request.body)));

  app.delete('/api/log/:id', (request) => {
    service.remove(idOf(request.params));
    return { ok: true };
  });
}
