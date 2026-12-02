import {
  currentWeekRange,
  dayRange,
  projectCreateSchema,
  projectUpdateSchema,
  subtaskCreateSchema,
  subtaskUpdateSchema,
  taskCreateSchema,
  taskDoneCommandSchema,
  taskListQuerySchema,
  taskSnoozeSchema,
  taskStatsQuerySchema,
  taskStatusUpdateSchema,
  taskUpdateSchema,
  todayJalali,
  weekRange,
} from '@friend/shared';
import type { FastifyInstance } from 'fastify';
import { parseIdParam, parseOr } from '../../http/validate.js';
import type { ModuleContext } from '../types.js';
import { TaskService } from './task-service.js';

/** Day-boundary fallbacks, in case a client asks for a view without sending its epoch range. */
function rangeForView(view: string | undefined, nowMs = Date.now()): { start: number; end: number } {
  const today = todayJalali(nowMs);
  if (view === 'week') return weekRange(today);
  if (view === 'today' || view === 'overdue') return dayRange(today);
  return currentWeekRange(nowMs);
}

export function registerTaskRoutes(app: FastifyInstance, ctx: ModuleContext): void {
  const service = new TaskService(ctx);
  const idOf = (params: unknown) => parseIdParam((params as { id: string }).id);

  app.get('/api/tasks', (request) => {
    const query = parseOr(taskListQuerySchema, request.query);
    const needsRange = query.view === 'today' || query.view === 'week' || query.view === 'overdue';
    const fallback = needsRange ? rangeForView(query.view) : null;
    return service.list({ ...query, from: query.from ?? fallback?.start, to: query.to ?? fallback?.end });
  });

  app.post('/api/tasks', (request, reply) => {
    reply.code(201);
    return service.create(parseOr(taskCreateSchema, request.body));
  });

  app.get('/api/tasks/stats', (request) => {
    const query = parseOr(taskStatsQuerySchema, request.query);
    const today = rangeForView('today');
    return service.stats({ from: query.from ?? today.start, to: query.to ?? today.end });
  });

  app.get('/api/tasks/:id', (request) => service.get(idOf(request.params)));

  const editTask = (request: { body: unknown; params: unknown }) =>
    service.update(idOf(request.params), parseOr(taskUpdateSchema, request.body));
  app.patch('/api/tasks/:id', editTask);
  app.put('/api/tasks/:id', editTask);

  app.delete('/api/tasks/:id', (request) => {
    service.remove(idOf(request.params));
    return { ok: true };
  });

  app.post('/api/tasks/:id/status', (request) => {
    const body = parseOr(taskStatusUpdateSchema, request.body);
    return service.setStatus(idOf(request.params), body.status);
  });

  /** The checkbox endpoint: toggles done and carries the per-call auto-log override. */
  app.post('/api/tasks/:id/done', (request) => {
    const id = idOf(request.params);
    const body = parseOr(taskDoneCommandSchema, request.body);
    const current = service.get(id);
    const done = body.done ?? current.status !== 'done';
    if (typeof body.autoLog === 'boolean') {
      return service.setStatus(id, done ? 'done' : 'todo', { autoLog: body.autoLog });
    }
    return service.setStatus(id, done ? 'done' : 'todo');
  });

  app.post('/api/tasks/:id/snooze', (request) => {
    const body = parseOr(taskSnoozeSchema, request.body);
    return service.snooze(idOf(request.params), body.to);
  });

  app.get('/api/tasks/:id/subtasks', (request) => service.get(idOf(request.params)).subtasks);

  app.post('/api/tasks/:id/subtasks', (request, reply) => {
    reply.code(201);
    return service.addSubtask(idOf(request.params), parseOr(subtaskCreateSchema, request.body));
  });

  app.patch('/api/subtasks/:id', (request) => service.updateSubtask(idOf(request.params), parseOr(subtaskUpdateSchema, request.body)));

  app.delete('/api/subtasks/:id', (request) => {
    service.removeSubtask(idOf(request.params));
    return { ok: true };
  });

  app.get('/api/projects', (request) => {
    const raw = (request.query as { space?: string } | undefined)?.space;
    const space = raw === 'work' || raw === 'personal' ? raw : 'all';
    return service.projects(space);
  });

  app.post('/api/projects', (request, reply) => {
    reply.code(201);
    return service.createProject(parseOr(projectCreateSchema, request.body));
  });

  app.patch('/api/projects/:id', (request) => service.updateProject(idOf(request.params), parseOr(projectUpdateSchema, request.body)));

  app.delete('/api/projects/:id', (request) => {
    service.removeProject(idOf(request.params));
    return { ok: true };
  });
}
