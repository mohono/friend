import { stripHtml, type Note, type NoteFolder, type NoteFormat, type NoteSummary, type Space } from '@friend/shared';
import { badRequest, notFound } from '../../errors.js';
import type { ModuleContext } from '../types.js';
import * as folders from './folder-repo.js';
import * as repo from './note-repo.js';
import type { NoteFilters, NoteRow } from './note-repo.js';

export interface CreateNoteInput {
  title?: string;
  body?: string;
  space?: Space;
  folderId?: number | null;
  pinned?: boolean;
  tagIds?: number[];
  taskIds?: number[];
  logIds?: number[];
}

export type UpdateNoteInput = Partial<CreateNoteInput>;

export class NoteService {
  constructor(private readonly ctx: ModuleContext) {}

  private get db() {
    return this.ctx.db;
  }

  private spaceFor(space?: Space): Space {
    if (space) return space;
    const settings = this.ctx.settings.getAll();
    return settings.lastUsedSpace ?? settings.defaultSpace;
  }

  private summary(row: NoteRow, tags: NoteSummary['tags']): NoteSummary {
    return {
      id: row.id,
      title: row.title,
      preview: row.preview,
      space: row.space,
      folderId: row.folderId,
      pinned: row.pinned === 1,
      tags,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  list(filters: NoteFilters): { items: NoteSummary[]; total: number } {
    const { rows, total } = repo.query(this.db, filters);
    const tags = repo.tagPairs(this.db, rows.map((row) => row.id));
    return {
      total,
      items: rows.map((row) => this.summary(row, tags.get(row.id) ?? [])),
    };
  }

  get(id: number): Note {
    const row = repo.findById(this.db, id);
    if (!row) throw notFound('یادداشت');
    const format: NoteFormat = row.format;
    return {
      ...this.summary(row, repo.tagPairs(this.db, [id]).get(id) ?? []),
      body: row.body,
      format,
      taskIds: this.ctx.links.relatedIds('note', id, 'task'),
      logIds: this.ctx.links.relatedIds('note', id, 'log'),
    };
  }

  create(input: CreateNoteInput): Note {
    const space = this.spaceFor(input.space);
    const body = input.body ?? '';
    const title = (input.title ?? '').trim();
    if (!title && !stripHtml(body).trim()) throw badRequest('یادداشت باید عنوان یا متن داشته باشد');
    if (input.folderId && !folders.findById(this.db, input.folderId)) throw notFound('پوشه');

    const id = repo.insert(this.db, {
      title,
      body,
      space,
      folderId: input.folderId ?? null,
      pinned: input.pinned ?? false,
    });
    this.afterWrite(id, input);
    if (this.ctx.settings.get('lastUsedSpace') !== space) this.ctx.settings.patch({ lastUsedSpace: space });
    this.ctx.bus.emit('note.created', { noteId: id, space });
    return this.get(id);
  }

  /** Autosave lands here on every debounce tick, so all writes must be partial. */
  update(id: number, patch: UpdateNoteInput): Note {
    if (!repo.findById(this.db, id)) throw notFound('یادداشت');
    if (patch.folderId && !folders.findById(this.db, patch.folderId)) throw notFound('پوشه');
    repo.update(this.db, id, {
      title: patch.title,
      body: patch.body,
      space: patch.space,
      folderId: 'folderId' in patch ? patch.folderId ?? null : undefined,
      pinned: patch.pinned,
    });
    this.afterWrite(id, patch);
    return this.get(id);
  }

  private afterWrite(id: number, input: { tagIds?: number[]; taskIds?: number[]; logIds?: number[] }): void {
    if (input.tagIds) this.ctx.tags.replace('note', id, input.tagIds);
    if (input.taskIds) this.ctx.links.replace('note', id, 'task', input.taskIds);
    if (input.logIds) this.ctx.links.replace('note', id, 'log', input.logIds);
  }

  setPinned(id: number, pinned: boolean): Note {
    if (!repo.findById(this.db, id)) throw notFound('یادداشت');
    repo.update(this.db, id, { pinned });
    return this.get(id);
  }

  remove(id: number): void {
    if (!repo.findById(this.db, id)) throw notFound('یادداشت');
    repo.remove(this.db, id);
    this.ctx.links.removeAllFor('note', id);
    this.ctx.bus.emit('note.deleted', { noteId: id });
  }

  folders(): NoteFolder[] {
    return folders.list(this.db).map(mapFolder);
  }

  createFolder(input: { name: string; parentId?: number | null }): NoteFolder {
    const parentId = input.parentId ?? 0;
    if (parentId !== 0 && !folders.findById(this.db, parentId)) throw notFound('پوشه');
    const existing = folders.findByName(this.db, parentId, input.name);
    if (existing) return mapFolder(existing);
    const id = folders.insert(this.db, { name: input.name, parentId });
    return mapFolder(folders.findById(this.db, id)!);
  }

  updateFolder(id: number, patch: { name?: string; parentId?: number | null }): NoteFolder {
    const current = folders.findById(this.db, id);
    if (!current) throw notFound('پوشه');
    const parentId = patch.parentId ?? current.parentId;
    if (parentId !== 0 && (parentId === id || folders.isDescendant(this.db, parentId, id))) {
      throw badRequest('یک پوشه را نمی‌توان داخل خودش قرار داد');
    }
    folders.update(this.db, id, { name: patch.name, parentId: patch.parentId });
    return mapFolder(folders.findById(this.db, id)!);
  }

  removeFolder(id: number): void {
    if (!folders.findById(this.db, id)) throw notFound('پوشه');
    folders.remove(this.db, id);
  }
}

function mapFolder(row: { id: number; name: string; parentId: number; noteCount: number; createdAt: number; updatedAt: number }): NoteFolder {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId === 0 ? null : row.parentId,
    noteCount: row.noteCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
