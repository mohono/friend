import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

export interface ServerConfig {
  host: string;
  port: number;
  dbPath: string;
  /** Built client assets, served in production. Null when they are missing (dev mode). */
  clientDir: string | null;
  logLevel: string;
}

const APP_ROOT = path.resolve(import.meta.dirname, '..', '..');

function resolveClientDir(explicit?: string): string | null {
  const candidates = explicit
    ? [path.resolve(explicit)]
    : [path.join(APP_ROOT, 'dist', 'client'), path.join(APP_ROOT, 'client', 'dist')];
  return candidates.find((candidate) => existsSync(path.join(candidate, 'index.html'))) ?? null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const dbPath = env.DB_PATH ?? path.join(APP_ROOT, 'data', 'app.db');
  if (!dbPath.startsWith(':')) {
    mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  return {
    // Bound to loopback unless HOST is set, so the app is never accidentally on the LAN.
    host: env.HOST ?? '127.0.0.1',
    port: Number(env.PORT ?? 8787),
    dbPath,
    clientDir: resolveClientDir(env.CLIENT_DIST),
    logLevel: env.LOG_LEVEL ?? 'warn',
  };
}

export { APP_ROOT };
