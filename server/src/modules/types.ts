import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/client.js';
import type { EventBus } from '../events/bus.js';
import type { LinkService, SettingsService, TagService } from './core/services.js';
import type { MigrationSource } from '../db/migrator.js';

/** What every feature module may reach. Core owns the cross-cutting services. */
export interface ModuleContext {
  db: Db;
  bus: EventBus;
  settings: SettingsService;
  tags: TagService;
  links: LinkService;
  /** The full registry, so a module like `data` can dump every module's tables. */
  modules: readonly ServerModule[];
}

export interface ServerModule {
  /** Used for the migration namespace and route prefix; keep it lowercase. */
  id: string;
  /** Absolute path to this module's `.sql` migration folder, when it owns tables. */
  migrationsDir?: string;
  /** Runs before any module's routes, so services can register their tag tables. */
  setup?: (ctx: ModuleContext) => void;
  routes?: (app: FastifyInstance, ctx: ModuleContext) => void;
}

export function migrationSources(modules: readonly ServerModule[]): MigrationSource[] {
  return modules
    .filter((module): module is ServerModule & { migrationsDir: string } => Boolean(module.migrationsDir))
    .map((module) => ({ moduleId: module.id, dir: module.migrationsDir }));
}
