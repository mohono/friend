import type { EpochMs, Id } from './common.js';
import type { Space } from './space.js';
import type { TaskPriority } from './task.js';

/** Link kinds are the module ids that own the referenced table. */
export const LINK_KINDS = ['task', 'log', 'note'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export interface Link {
  id: Id;
  fromKind: LinkKind;
  fromId: Id;
  toKind: LinkKind;
  toId: Id;
  createdAt: EpochMs;
}

export const TAG_KINDS = ['task', 'note', 'log'] as const;
export type TagKind = (typeof TAG_KINDS)[number];

export interface Tag {
  id: Id;
  kind: TagKind;
  name: string;
  /** 'any' means the tag is shared by both spaces; NULL is never stored, so uniqueness works. */
  space: Space | 'any';
  createdAt: EpochMs;
  usageCount: number;
}

export type ThemeSetting = 'system' | 'light' | 'dark';
export type DigitStyle = 'fa' | 'en';

export interface AppSettings {
  theme: ThemeSetting;
  digits: DigitStyle;
  defaultSpace: Space;
  autoLogOnTaskDone: boolean;
  /** Space used when a quick-add has no explicit space: the last one the user picked. */
  lastUsedSpace: Space;
  defaultTaskPriority: TaskPriority;
  /** Minutes a timeline gap must reach before it is highlighted. */
  gapHighlightMinutes: number;
  taskDoneLogMinutes: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  digits: 'fa',
  defaultSpace: 'personal',
  autoLogOnTaskDone: true,
  lastUsedSpace: 'personal',
  defaultTaskPriority: 0,
  gapHighlightMinutes: 15,
  taskDoneLogMinutes: 15,
};
