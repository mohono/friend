import { z } from 'zod';
import { booleanish, idList, idParam, optionalId, pagination, spaceValue, stripBlanks, trimmedText } from './common.js';

/** Quick capture needs nothing but text; a title is derived from the first line when absent. */
export const noteCreateSchema = z
  .object({
    title: z.string().trim().max(200).optional(),
    body: z.string().max(500_000).optional(),
    space: spaceValue.optional(),
    folderId: optionalId,
    pinned: booleanish.optional(),
    tagIds: idList,
    taskIds: idList,
    logIds: idList,
  })
  .superRefine((value, ctx) => {
    const hasText = Boolean(value.title?.trim()) || Boolean(value.body?.trim());
    if (!hasText) {
      ctx.addIssue({ code: 'custom', path: ['body'], message: 'note needs a title or some text' });
    }
  });

/** Autosave payload: debounced patches from the editor. */
export const noteUpdateSchema = z
  .object({
    title: z.string().trim().max(200).optional(),
    body: z.string().max(500_000).optional(),
    space: spaceValue.optional(),
    folderId: optionalId,
    pinned: booleanish.optional(),
    tagIds: idList,
    taskIds: idList,
    logIds: idList,
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'no fields to update' });

export const noteListQuerySchema = stripBlanks(
  z.object({
    space: z.enum(['work', 'personal', 'all']).optional(),
    folderId: optionalId,
    tagId: idParam.optional(),
    pinnedOnly: booleanish.optional(),
    uncategorized: booleanish.optional(),
    q: z.string().trim().max(200).optional(),
    sort: z.enum(['recent', 'created', 'title']).optional(),
    ...pagination,
  }),
);

export const noteSearchQuerySchema = stripBlanks(
  z.object({
    q: z.string().trim().min(1).max(200),
    space: z.enum(['work', 'personal', 'all']).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }),
);

export const noteFolderCreateSchema = z.object({
  name: trimmedText(120),
  parentId: optionalId,
});

export const noteFolderUpdateSchema = z
  .object({
    name: trimmedText(120).optional(),
    parentId: optionalId,
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'no fields to update' });
