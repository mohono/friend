import { z } from 'zod';
import { digitStyle, idParam, pagination, spaceValue, stripBlanks, taskPriority, themeSetting, trimmedText } from './common.js';
import { LINK_KINDS, TAG_KINDS } from '../types/settings.js';

export const settingsUpdateSchema = z
  .object({
    theme: themeSetting.optional(),
    digits: digitStyle.optional(),
    defaultSpace: spaceValue.optional(),
    autoLogOnTaskDone: z.boolean().optional(),
    lastUsedSpace: spaceValue.optional(),
    defaultTaskPriority: taskPriority.optional(),
    gapHighlightMinutes: z.coerce.number().int().min(0).max(480).optional(),
    taskDoneLogMinutes: z.coerce.number().int().min(1).max(600).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'no settings to update' });

export const tagCreateSchema = z.object({
  name: trimmedText(60),
  kind: z.enum(TAG_KINDS).default('task'),
  space: z.enum(['work', 'personal', 'any']).nullish(),
});

export const tagListQuerySchema = stripBlanks(
  z.object({
    kind: z.enum(TAG_KINDS).optional(),
    space: z.enum(['work', 'personal', 'all']).optional(),
    q: z.string().trim().max(60).optional(),
    ...pagination,
  }),
);

export const linkCreateSchema = z
  .object({
    fromKind: z.enum(LINK_KINDS),
    fromId: idParam,
    toKind: z.enum(LINK_KINDS),
    toId: idParam,
  })
  .refine((value) => !(value.fromKind === value.toKind && value.fromId === value.toId), {
    message: 'cannot link an item to itself',
  });

export const linkListQuerySchema = stripBlanks(
  z.object({
    fromKind: z.enum(LINK_KINDS).optional(),
    fromId: idParam.optional(),
    toKind: z.enum(LINK_KINDS).optional(),
    toId: idParam.optional(),
  }),
);

export const importSchema = z.object({
  version: z.literal(1),
  data: z.record(z.string(), z.unknown()),
  mode: z.enum(['replace', 'merge']).default('replace'),
});
