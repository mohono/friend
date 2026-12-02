import { z } from 'zod';
import { booleanish, epochMs, idList, idParam, optionalId, optionalText, pagination, spaceValue, stripBlanks, taskPriority, trimmedText } from './common.js';
import { TASK_STATUSES } from '../types/task.js';
import { RECURRENCE_RULES, RECURRENCE_UNITS } from '../time/recurrence.js';

export const taskPriorityValue = taskPriority;

export const taskStatusValue = z.enum(TASK_STATUSES);

export const recurrenceSchema = z
  .object({
    rule: z.enum(RECURRENCE_RULES),
    interval: z.coerce.number().int().min(1).max(365).nullish(),
    unit: z.enum(RECURRENCE_UNITS).nullish(),
    weekdays: z.array(z.coerce.number().int().min(0).max(6)).max(7).nullish(),
  })
  .superRefine((value, ctx) => {
    if (value.rule === 'custom' && !value.unit) {
      ctx.addIssue({ code: 'custom', path: ['unit'], message: 'custom recurrence needs a unit' });
    }
    if (value.rule === 'custom' && value.unit === 'week' && (value.interval ?? 1) > 52) {
      ctx.addIssue({ code: 'custom', path: ['interval'], message: 'weekly interval is too large' });
    }
  });

const body = {
  title: trimmedText(300),
  description: optionalText(20_000),
  space: spaceValue.optional(),
  projectId: optionalId,
  priority: taskPriorityValue.optional(),
  status: taskStatusValue.optional(),
  dueAt: epochMs.nullish(),
  hasDueTime: booleanish.optional(),
  estimatedMinutes: z.coerce.number().int().min(1).max(100_000).nullish(),
  recurrence: recurrenceSchema.nullish(),
  tagIds: idList,
  position: z.coerce.number().int().min(0).optional(),
};

/** Only `title` is required: quick add must never block on a missing field. */
export const taskCreateSchema = z.object(body);

export const taskUpdateSchema = z
  .object({
    ...body,
    title: trimmedText(300).optional(),
    tagIds: idList,
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'no fields to update' });

export const taskStatusUpdateSchema = z.object({ status: taskStatusValue });

/** Overdue action target: today, tomorrow, or drop the deadline entirely. */
export const taskSnoozeSchema = z.object({ to: z.enum(['today', 'tomorrow', 'none']) });

export const taskStatsQuerySchema = stripBlanks(z.object({ from: epochMs.optional(), to: epochMs.optional() }));

export const taskListQuerySchema = stripBlanks(
  z.object({
    view: z.enum(['today', 'week', 'overdue', 'inbox', 'done', 'all']).optional(),
    space: z.enum(['work', 'personal', 'all']).optional(),
    status: taskStatusValue.optional(),
    projectId: optionalId,
    tagId: idParam.optional(),
    priority: taskPriorityValue.optional(),
    q: z.string().trim().max(200).optional(),
    from: epochMs.optional(),
    to: epochMs.optional(),
    dueFrom: epochMs.optional(),
    dueTo: epochMs.optional(),
    includeDone: booleanish.optional(),
    sort: z.enum(['due', 'priority', 'created', 'manual', 'title']).optional(),
    ...pagination,
  }),
);

export const subtaskCreateSchema = z.object({
  title: trimmedText(300),
  done: booleanish.optional(),
  position: z.coerce.number().int().min(0).optional(),
});
export type SubtaskCreateInput = z.infer<typeof subtaskCreateSchema>;

export const subtaskUpdateSchema = z
  .object({
    title: trimmedText(300).optional(),
    done: booleanish.optional(),
    position: z.coerce.number().int().min(0).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'no fields to update' });

export const projectCreateSchema = z.object({
  name: trimmedText(120),
  space: spaceValue,
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).nullish(),
});
export type ProjectCreateInput = z.infer<typeof projectCreateSchema>;

export const projectUpdateSchema = z
  .object({
    name: trimmedText(120).optional(),
    color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).nullish(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'no fields to update' });

export const taskDoneCommandSchema = z.object({
  /** Overrides the settings default for this single check-off. */
  autoLog: booleanish.optional(),
  done: booleanish.optional(),
});
