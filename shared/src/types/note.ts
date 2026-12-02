import type { EpochMs, Id, Timestamped } from './common.js';
import type { Space } from './space.js';

export const NOTE_FORMATS = ['html'] as const;
export type NoteFormat = (typeof NOTE_FORMATS)[number];

export interface NoteTag {
  id: Id;
  name: string;
}

export interface NoteSummary extends Timestamped {
  id: Id;
  title: string;
  /** Plain-text preview used by lists and search results. */
  preview: string;
  space: Space;
  folderId: Id | null;
  pinned: boolean;
  tags: NoteTag[];
}

export interface Note extends NoteSummary {
  body: string;
  format: NoteFormat;
  taskIds: Id[];
  logIds: Id[];
}

export interface NoteFolder extends Timestamped {
  id: Id;
  name: string;
  parentId: Id | null;
  noteCount: number;
}
