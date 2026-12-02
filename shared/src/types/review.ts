import type { InstantRange } from './common.js';
import type { Space } from './space.js';

/** One Jalali day of activity, used by the weekly review chart. */
export interface DayBucket {
  from: InstantRange['start'];
  to: InstantRange['end'];
  dayKey: string;
  tasksCompleted: number;
  tasksCreated: number;
  trackedMs: number;
  workMs: number;
  personalMs: number;
  noteCount: number;
}

export interface DayReview {
  range: InstantRange;
  tasks: {
    /** Everything planned for the window, done or not. */
    due: number;
    /** The part of `due` that is still open. */
    openDue: number;
    open: number;
    completed: number;
    overdue: number;
    bySpace: Record<Space, number>;
    estimatedMinutes: number;
  };
  log: {
    entries: number;
    trackedMs: number;
    ongoing: number;
    split: { workMs: number; personalMs: number };
  };
  notes: { created: number };
}

export interface RangeReview {
  range: InstantRange;
  buckets: DayBucket[];
  totals: {
    tasksCompleted: number;
    tasksCreated: number;
    trackedMs: number;
    workMs: number;
    personalMs: number;
    noteCount: number;
  };
}
