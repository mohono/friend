import { fileURLToPath } from 'node:url';
import type { ServerModule } from '../types.js';
import { LogService } from './log-service.js';
import { registerLogRoutes } from './routes.js';

/** Owns the daily timeline and answers `task.completed` by filing an automatic block. */
export const logModule: ServerModule = {
  id: 'log',
  migrationsDir: fileURLToPath(new URL('./migrations', import.meta.url)),
  setup: (ctx) => {
    ctx.tags.registerUsage({ kind: 'log', table: 'log_entry_tags', entityColumn: 'log_id' });
    new LogService(ctx).subscribeToTaskEvents();
  },
  routes: registerLogRoutes,
};
