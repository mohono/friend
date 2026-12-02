import type { EpochMs, Id, InstantRange, Timestamped } from './common.js';
import type { Space } from './space.js';

export interface LogTag {
  id: Id;
  name: string;
}

export interface LogEntry extends Timestamped {
  id: Id;
  text: string;
  startAt: EpochMs;
  /** Null while the entry is ongoing. */
  endAt: EpochMs | null;
  space: Space;
  tags: LogTag[];
  /** Populated from the links table when the entry is fetched with relations. */
  taskIds: Id[];
  noteIds: Id[];
  /** Set when the entry was created automatically (e.g. a task was checked off). */
  source: string | null;
}

export interface SpaceSplit {
  workMs: number;
  personalMs: number;
}

export interface LogSummary {
  range: InstantRange;
  entryCount: number;
  trackedMs: number;
  ongoingCount: number;
  split: SpaceSplit;
  /** Distinct first characters of entry texts is not useful; keep tag totals instead. */
  topTags: { name: string; count: number }[];
}

export interface TimelineGap {
  start: EpochMs;
  end: EpochMs;
  minutes: number;
  /** 'start' = before the first entry, 'end' = after the last one. */
  edge: 'start' | 'between' | 'end' | null;
}

export interface DayTimeline {
  range: InstantRange;
  entries: LogEntry[];
  gaps: TimelineGap[];
  summary: LogSummary;
  /** True when the selected day is the current day in Asia/Tehran. */
  isToday: boolean;
}
