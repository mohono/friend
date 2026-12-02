/** Milliseconds since Unix epoch, always UTC. The only time representation stored or transferred. */
export type EpochMs = number;

export type Id = number;

/** A half-open instant range: [start, end). */
export interface InstantRange {
  start: EpochMs;
  end: EpochMs;
}

/** Standard list envelope: rows plus the unpaginated total, so the UI can show "۱۲ تسک". */
export interface ListResult<T> {
  items: T[];
  total: number;
}

export interface Timestamped {
  createdAt: EpochMs;
  updatedAt: EpochMs;
}

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;

export function nowMs(): EpochMs {
  return Date.now();
}

