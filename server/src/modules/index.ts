import type { ServerModule } from './types.js';
import { coreModule } from './core/index.js';
import { dataModule } from './data/index.js';
import { logModule } from './log/index.js';
import { notesModule } from './notes/index.js';
import { reviewModule } from './review/index.js';
import { tasksModule } from './tasks/index.js';

/**
 * The server-side module registry. Adding a section means creating a folder under `modules/` and
 * appending it here: its migrations run, its routes mount and nothing else has to be edited.
 * Order matters — core first (it owns the tables everyone else references), then features.
 */
export const serverModules: ServerModule[] = [
  coreModule,
  tasksModule,
  logModule,
  notesModule,
  reviewModule,
  dataModule,
];

export type { ServerModule } from './types.js';
