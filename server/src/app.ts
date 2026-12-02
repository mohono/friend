import fastifyStatic from '@fastify/static';
import { formatJalaliDateTime } from '@friend/shared';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import path from 'node:path';
import { assertUsable, openDatabase, type Db } from './db/client.js';
import { migrationVersions, runMigrations } from './db/migrator.js';
import { EventBus } from './events/bus.js';
import { HttpError } from './errors.js';
import { LinkService, SettingsService, TagService } from './modules/core/services.js';
import { serverModules } from './modules/index.js';
import { migrationSources, type ModuleContext, type ServerModule } from './modules/types.js';

export interface BuildServerOptions {
  db?: Db;
  dbPath?: string;
  clientDir?: string | null;
  modules?: readonly ServerModule[];
  logger?: boolean | Record<string, unknown>;
}

export interface BuiltServer {
  app: FastifyInstance;
  db: Db;
  ctx: ModuleContext;
  close: () => Promise<void>;
}

/**
 * The app has no accounts, so a request from another website is the one thing that must never
 * reach it. Browsers send `Origin` on every cross-origin fetch, which is what this checks.
 */
function sameOriginOnly(request: FastifyRequest, reply: FastifyReply, done: () => void): void {
  const origin = request.headers.origin;
  if (!origin) return done();
  let host: string | null = null;
  try {
    host = new URL(origin).host;
  } catch {
    host = null;
  }
  if (host !== request.headers.host) {
    void reply.code(403).send({ error: { message: 'این درخواست از وب‌سایت دیگری فرستاده شده است.' } });
    return;
  }
  done();
}

export async function buildServer(options: BuildServerOptions = {}): Promise<BuiltServer> {
  const modules = options.modules ?? serverModules;
  const db = options.db ?? openDatabase(options.dbPath ?? ':memory:');
  assertUsable(db);
  runMigrations(
    db,
    migrationSources(modules),
  );

  const app = Fastify({
    logger: options.logger ?? false,
    // Notes carry a rich-text body, so the default 1 MiB limit is too small.
    bodyLimit: 32 * 1024 * 1024,
    trustProxy: false,
  });

  const ctx: ModuleContext = {
    db,
    bus: new EventBus((error) => app.log.warn({ err: error }, 'domain event listener failed')),
    settings: new SettingsService(db),
    tags: new TagService(db),
    links: new LinkService(db),
    modules,
  };

  app.addHook('preHandler', sameOriginOnly);

  app.setErrorHandler((error: unknown, request, reply) => {
    const failure = error instanceof HttpError ? error : null;
    const statusCode = failure ? failure.statusCode : 500;
    if (statusCode >= 500) request.log.error(error);
    const message =
      statusCode >= 500
        ? 'یک خطای غیرمنتظره رخ داد. دوباره تلاش کنید.'
        : (failure?.message ?? 'درخواست نامعتبر است.');
    void reply.code(statusCode).send({
      error: { message, ...(failure?.details ? { details: failure.details } : {}) },
    });
  });

  for (const module of modules) module.setup?.(ctx);
  for (const module of modules) module.routes?.(app, ctx);

  app.get('/api/health', () => ({
    ok: true,
    now: Date.now(),
    localTime: formatJalaliDateTime(Date.now()),
    modules: modules.map((module) => module.id),
    migrations: Object.fromEntries(modules.map((module) => [module.id, migrationVersions(db, module.id)])),
  }));

  const clientDir = options.clientDir ?? null;
  if (clientDir) {
    await app.register(fastifyStatic, {
      root: path.resolve(clientDir),
      prefix: '/',
      index: ['index.html'],
      wildcard: false,
    });
  }

  app.setNotFoundHandler((request, reply) => {
    const isApi = request.url.startsWith('/api/') || request.method !== 'GET';
    if (isApi) {
      return reply.code(404).send({ error: { message: 'این مسیر وجود ندارد.' } });
    }
    if (clientDir) return reply.sendFile('index.html');
    return reply.code(404).send({ error: { message: 'نسخه‌ی ساخته‌شده‌ی کلاینت پیدا نشد. ابتدا `npm run build` را اجرا کنید.' } });
  });

  await app.ready();

  return {
    app,
    db,
    ctx,
    close: async () => {
      await app.close();
      db.close();
    },
  };
}
