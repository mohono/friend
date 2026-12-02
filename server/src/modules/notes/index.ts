import { fileURLToPath } from 'node:url';
import type { ServerModule } from '../types.js';
import { registerNoteRoutes } from './routes.js';

/** Owns notes, folders and note tags; FTS5 handles full-text search over title and body. */
export const notesModule: ServerModule = {
  id: 'notes',
  migrationsDir: fileURLToPath(new URL('./migrations', import.meta.url)),
  setup: (ctx) => {
    ctx.tags.registerUsage({ kind: 'note', table: 'note_tags', entityColumn: 'note_id' });
  },
  routes: registerNoteRoutes,
};
