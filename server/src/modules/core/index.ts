import { fileURLToPath } from 'node:url';
import type { ServerModule } from '../types.js';
import { registerCoreRoutes } from './routes.js';

/** Core owns settings, the tag catalogue and cross-links, and is always the first module. */
export const coreModule: ServerModule = {
  id: 'core',
  migrationsDir: fileURLToPath(new URL('./migrations', import.meta.url)),
  routes: registerCoreRoutes,
};
