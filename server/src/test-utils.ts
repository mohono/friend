import { buildServer, type BuiltServer } from './app.js';
import { openDatabase } from './db/client.js';
import { coreModule } from './modules/core/index.js';
import type { ServerModule } from './modules/types.js';

export interface TestServer extends BuiltServer {}

/** Every test gets its own in-memory database, so no test can see another's rows. */
export async function startTestServer(extraModules: ServerModule[] = []): Promise<TestServer> {
  const db = openDatabase(':memory:');
  return buildServer({
    db,
    modules: [coreModule, ...extraModules],
  });
}
