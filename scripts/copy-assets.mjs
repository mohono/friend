/**
 * Migration SQL lives next to the TypeScript that registers it, but `tsc` does not copy it.
 * Run after the server build to keep `dist/modules/<name>/migrations/*.sql` in place.
 */
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';

const serverRoot = path.resolve(import.meta.dirname, '..', 'server');
const srcModules = path.join(serverRoot, 'src', 'modules');
const distModules = path.join(serverRoot, 'dist', 'modules');

if (!existsSync(distModules)) {
  console.error(`[copy-assets] ${distModules} is missing — build the server before copying assets.`);
  process.exit(1);
}

let copied = 0;
for (const moduleId of readdirSync(srcModules)) {
  const migrations = path.join(srcModules, moduleId, 'migrations');
  if (!existsSync(migrations)) continue;
  const target = path.join(distModules, moduleId, 'migrations');
  mkdirSync(target, { recursive: true });
  for (const file of readdirSync(migrations)) {
    if (!file.endsWith('.sql')) continue;
    cpSync(path.join(migrations, file), path.join(target, file));
    copied += 1;
  }
}

console.log(`[copy-assets] copied ${copied} migration file(s)`);
