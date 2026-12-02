import type { EpochMs, Id, Timestamped } from './common.js';
import type { Space } from './space.js';
import type { RecurrenceConfig, RecurrenceRule, RecurrenceUnit } from '../time/recurrence.js';

export const TASK_STATUSES = ['todo', 'doing', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'انجام‌نشده',
  doing: 'در حال انجام',
  done: 'انجام‌شده',
};

/** 0 = none, ordered so `>` means more urgent. */
export const TASK_PRIORITIES = [0, 1, 2, 3] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  0: 'بدون اولویت',
  1: 'کم',
  2: 'متوسط',
  3: 'فوری',
};

export interface TaskTag {
  id: Id;
  name: string;
}

export interface Subtask {
  id: Id;
  taskId: Id;
  title: string;
  done: boolean;
  doneAt: EpochMs | null;
  position: number;
}

export interface Task extends Timestamped {
  id: Id;
  title: string;
  description: string;
  status: TaskStatus;
  space: Space;
  projectId: Id | null;
  /** Denormalised for card display, so a list needs no second round trip. */
  projectName: string | null;
  priority: TaskPriority;
  /** Exact instant in UTC. Null means no due date. */
  dueAt: EpochMs | null;
  /** False when the user only picked a day; the UI then hides the time part. */
  hasDueTime: boolean;
  estimatedMinutes: number | null;
  /** Null when the task does not repeat. */
  recurrence: RecurrenceConfig | null;
  parentId: Id | null;
  completedAt: EpochMs | null;
  position: number;
  tags: TaskTag[];
  subtasks: Subtask[];
  subtaskCount: number;
  subtaskDoneCount: number;
}

export type TaskView = 'today' | 'week' | 'overdue' | 'inbox' | 'done' | 'all';

export const TASK_VIEW_LABELS: Record<TaskView, string> = {
  today: 'امروز',
  week: 'این هفته',
  overdue: 'عقب‌افتاده',
  inbox: 'بدون دسته',
  done: 'انجام‌شده',
  all: 'همه',
};

export interface TaskStats {
  total: number;
  byStatus: Record<TaskStatus, number>;
  bySpace: Record<Space, number>;
  completedInRange: number;
  overdueOpen: number;
  estimatedMinutes: number;
}

export interface Project extends Timestamped {
  id: Id;
  name: string;
  space: Space;
  color: string | null;
  openCount: number;
  doneCount: number;
}
