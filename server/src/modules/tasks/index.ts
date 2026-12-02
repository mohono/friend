import { fileURLToPath } from 'node:url';
import type { ServerModule } from '../types.js';
import { registerTaskRoutes } from './routes.js';

/** Owns tasks, projects, subtasks and task tags; talks to other modules only through events. */
export const tasksModule: ServerModule = {
  id: 'tasks',
  migrationsDir: fileURLToPath(new URL('./migrations', import.meta.url)),
  setup: (ctx) => {
    // Declaring the join table lets core count tag usage and sync links without knowing tasks.
    ctx.tags.registerUsage({ kind: 'task', table: 'task_tags', entityColumn: 'task_id' });
  },
  routes: registerTaskRoutes,
};
