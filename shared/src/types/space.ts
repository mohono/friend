import type { EpochMs } from './common.js';

export const SPACES = ['work', 'personal'] as const;
export type Space = (typeof SPACES)[number];

/** A space filter as used by list endpoints and the global switcher. */
export type SpaceFilter = Space | 'all';

export const SPACE_LABELS: Record<Space, string> = {
  work: 'کاری',
  personal: 'غیرکاری',
};

export const SPACE_FILTER_LABELS: Record<SpaceFilter, string> = {
  work: 'کاری',
  personal: 'غیرکاری',
  all: 'همه',
};

export function isSpace(value: unknown): value is Space {
  return typeof value === 'string' && (SPACES as readonly string[]).includes(value);
}

