import { DEFAULT_SETTINGS, normalizeForSearch, type AppSettings, type Tag, type TagKind } from '@friend/shared';
import type { Db } from '../../db/client.js';
import { badRequest, notFound } from '../../errors.js';
import * as linkRepo from './link-repo.js';
import type { LinkKind, LinkRecord } from './link-repo.js';
import * as settingsRepo from './settings-repo.js';
import * as tagRepo from './tag-repo.js';
import type { TagRecord } from './tag-repo.js';
import { parseJsonValue } from '../../db/repo-utils.js';

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

/** A feature module's tag join table, declared at startup so core never names it directly. */
export interface TagUsage {
  kind: TagKind;
  table: string;
  entityColumn: string;
}

export class SettingsService {
  constructor(private readonly db: Db) {}

  getAll(): AppSettings {
    const stored: Record<string, unknown> = {};
    for (const row of settingsRepo.readAll(this.db)) {
      stored[row.key] = parseJsonValue(row.value, row.value);
    }
    return { ...DEFAULT_SETTINGS, ...pickKnown(stored) };
  }

  get<K extends keyof AppSettings>(key: K): AppSettings[K] {
    return this.getAll()[key];
  }

  patch(partial: Partial<AppSettings>): AppSettings {
    for (const [key, value] of Object.entries(partial)) {
      if (!(key in DEFAULT_SETTINGS)) continue;
      settingsRepo.upsert(this.db, key, JSON.stringify(value ?? null));
    }
    return this.getAll();
  }

  replaceAll(values: AppSettings): AppSettings {
    for (const [key, value] of Object.entries(values)) {
      settingsRepo.upsert(this.db, key, JSON.stringify(value));
    }
    return this.getAll();
  }
}

function pickKnown(input: Record<string, unknown>): Partial<AppSettings> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (key in input && input[key] !== undefined) out[key] = input[key];
  }
  return out as Partial<AppSettings>;
}

export class TagService {
  private readonly usages: TagUsage[] = [];

  constructor(private readonly db: Db) {}

  registerUsage(usage: TagUsage): void {
    if (!IDENTIFIER.test(usage.table) || !IDENTIFIER.test(usage.entityColumn)) {
      throw badRequest('registered tag table names must be plain identifiers');
    }
    if (!this.usages.some((item) => item.kind === usage.kind && item.table === usage.table)) {
      this.usages.push(usage);
    }
  }

  list(filters: { kind?: TagKind; space?: string; q?: string; limit?: number; offset?: number }): (Tag & { usageCount: number })[] {
    const counts = this.usageCounts();
    return tagRepo
      .list(this.db, {
        kind: filters.kind,
        space: filters.space as TagRecord['space'] | 'all' | undefined,
        q: filters.q ? normalizeForSearch(filters.q) : undefined,
        limit: filters.limit,
        offset: filters.offset,
      })
      .map((tag) => ({ ...tag, usageCount: counts.get(tag.id) ?? 0 }));
  }

  get(id: number): Tag {
    const tag = tagRepo.findById(this.db, id);
    if (!tag) throw notFound('برچسب');
    return { ...tag, usageCount: 0 };
  }

  /** Idempotent create used by quick add, where a tag may appear for the first time inline. */
  ensure(name: string, kind: TagKind, space: TagRecord['space'] = 'any'): TagRecord {
    const clean = normalizeForSearch(name) || name.trim();
    if (!clean) throw badRequest('نام برچسب خالی است');
    const existing = tagRepo.findByName(this.db, kind, space, clean) ?? tagRepo.findByName(this.db, kind, 'any', clean);
    if (existing) return existing;
    return tagRepo.insert(this.db, { kind, space, name: clean });
  }

  create(input: { name: string; kind: TagKind; space?: TagRecord['space'] | null }): Tag {
    const space = input.space ?? 'any';
    const existing = tagRepo.findByName(this.db, input.kind, space, normalizeForSearch(input.name));
    if (existing) return { ...existing, usageCount: 0 };
    const created = this.ensure(input.name, input.kind, space);
    return { ...created, usageCount: 0 };
  }

  remove(id: number): void {
    if (tagRepo.remove(this.db, id) === 0) throw notFound('برچسب');
  }

  /** Replaces an entity's tag set through the table the owning module registered. */
  replace(kind: TagKind, entityId: number, tagIds: readonly number[]): void {
    const usage = this.requireUsage(kind);
    this.db.prepare(`delete from ${usage.table} where ${usage.entityColumn} = ?`).run(entityId);
    for (const tagId of new Set(tagIds)) {
      if (!tagRepo.findById(this.db, tagId)) continue;
      this.db
        .prepare(`insert or ignore into ${usage.table} (${usage.entityColumn}, tag_id) values (?, ?)`)
        .run(entityId, tagId);
    }
  }

  tagsFor(kind: TagKind, entityId: number): { id: number; name: string }[] {
    const usage = this.requireUsage(kind);
    return this.db
      .prepare(
        `select tags.id, tags.name from tags
         join ${usage.table} on ${usage.table}.tag_id = tags.id
         where ${usage.table}.${usage.entityColumn} = ?
         order by tags.name collate nocase`,
      )
      .all(entityId) as { id: number; name: string }[];
  }

  idsFor(kind: TagKind, entityId: number): number[] {
    return this.tagsFor(kind, entityId).map((tag) => tag.id);
  }

  private requireUsage(kind: TagKind): TagUsage {
    const usage = this.usages.find((item) => item.kind === kind);
    if (!usage) throw badRequest(`هیچ ماژولی برچسب‌های «${kind}» را ثبت نکرده است`);
    return usage;
  }

  private usageCounts(): Map<number, number> {
    if (this.usages.length === 0) return new Map();
    const query = this.usages
      .map((usage) => `select tag_id as id, count(*) as total from ${usage.table} group by tag_id`)
      .join(' union all ');
    const rows = this.db.prepare(`select id, sum(total) as total from (${query}) group by id`).all() as {
      id: number;
      total: number;
    }[];
    return new Map(rows.map((row) => [row.id, row.total]));
  }
}

export class LinkService {
  constructor(private readonly db: Db) {}

  list(filters: { fromKind?: LinkKind; fromId?: number; toKind?: LinkKind; toId?: number }): LinkRecord[] {
    return linkRepo.list(this.db, filters);
  }

  forEntity(kind: LinkKind, id: number): LinkRecord[] {
    return linkRepo.listFor(this.db, kind, id);
  }

  /** Ids of everything linked to the given entity, in the requested direction. */
  relatedIds(kind: LinkKind, id: number, toKind: LinkKind): number[] {
    return this.forEntity(kind, id)
      .map((link) => (link.fromKind === toKind ? link.fromId : link.toKind === toKind ? link.toId : null))
      .filter((value): value is number => value !== null);
  }

  create(input: { fromKind: LinkKind; fromId: number; toKind: LinkKind; toId: number }): LinkRecord {
    if (input.fromKind === input.toKind && input.fromId === input.toId) {
      throw badRequest('یک آیتم را نمی‌توان به خودش متصل کرد');
    }
    return linkRepo.insert(this.db, input);
  }

  replace(kind: LinkKind, id: number, toKind: LinkKind, toIds: readonly number[]): void {
    linkRepo.replaceFor(this.db, kind, id, toKind, [...toIds]);
  }

  remove(id: number): void {
    if (linkRepo.remove(this.db, id) === 0) throw notFound('اتصال');
  }

  removeAllFor(kind: LinkKind, id: number): void {
    linkRepo.removeForEntity(this.db, kind, id);
  }
}
