import { z } from 'zod';
import { booleanish, epochMs, idList, idParam, optionalId, pagination, spaceValue, stripBlanks, trimmedText } from './common.js';

/** Full form: the user picked both ends explicitly. */
export const logCreateSchema = z.object({
  text: trimmedText(500),
  startAt: epochMs,
  endAt: epochMs.nullish(),
  space: spaceValue.optional(),
  tagIds: idList,
  taskIds: idList,
  noteIds: idList,
  source: z.string().trim().max(40).nullish(),
});

/** Mode (a): one line + Enter. Start defaults to now, or just after the previous entry ended. */
export const logQuickSchema = z.object({
  text: trimmedText(500),
  startAt: epochMs.optional(),
  space: spaceValue.optional(),
  tagIds: idList,
});

/** Mode (b): «انجام دادم و تمام شد» — duration in, start/end computed so the block ends now. */
export const logFinishedSchema = z.object({
  text: trimmedText(500),
  durationMinutes: z.coerce.number().int().min(1).max(24 * 60),
  endAt: epochMs.optional(),
  space: spaceValue.optional(),
  tagIds: idList,
});

export const logUpdateSchema = z
  .object({
    text: trimmedText(500).optional(),
    startAt: epochMs.optional(),
    endAt: epochMs.nullish(),
    clearEnd: z.boolean().optional(),
    space: spaceValue.optional(),
    tagIds: idList,
    taskIds: idList,
    noteIds: idList,
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'no fields to update' })
  .superRefine((value, ctx) => {
    if (typeof value.startAt === 'number' && typeof value.endAt === 'number' && value.endAt < value.startAt) {
      ctx.addIssue({ code: 'custom', path: ['endAt'], message: 'end time is before start time' });
    }
  });

/** Closing an ongoing entry with one tap. */
export const logFinishSchema = z.object({ endAt: epochMs.optional() });

export const logListQuerySchema = stripBlanks(
  z.object({
    from: epochMs.optional(),
    to: epochMs.optional(),
    space: z.enum(['work', 'personal', 'all']).optional(),
    tagId: idParam.optional(),
    projectId: optionalId,
    q: z.string().trim().max(200).optional(),
    ongoingOnly: booleanish.optional(),
    ...pagination,
  }),
);

export const logSummaryQuerySchema = stripBlanks(
  z.object({
    from: epochMs,
    to: epochMs,
    space: z.enum(['work', 'personal', 'all']).optional(),
  }),
);

export const logSuggestionsQuerySchema = stripBlanks(
  z.object({
    q: z.string().trim().max(120).optional(),
    limit: z.coerce.number().int().min(1).max(20).optional(),
  }),
);
