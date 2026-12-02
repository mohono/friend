import { z } from 'zod';

/**
 * Drops empty-string fields before validation. Fastify hands query parameters over as strings, so
 * `?projectId=` from a cleared filter would otherwise coerce to `0` and fail validation.
 */
export function stripBlanks<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
    const entries: [string, unknown][] = [];
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (typeof item === 'string' && item.trim() === '') continue;
      entries.push([key, item]);
    }
    return Object.fromEntries(entries);
  }, schema);
}

/** Epoch milliseconds, the only time unit crossing the API boundary. */
export const epochMs = z.coerce.number().int().min(0).max(4_102_444_800_000);

export const idParam = z.coerce.number().int().positive();

export const optionalId = z.coerce.number().int().positive().nullable().optional();

/** Query strings arrive as text, so booleans accept the usual spellings. */
export const booleanish = z
  .union([z.boolean(), z.literal('true'), z.literal('false'), z.literal('1'), z.literal('0')])
  .transform((value) => value === true || value === 'true' || value === '1');

export const trimmedText = (max: number, min = 1) => z.string().trim().min(min).max(max);

export const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const idList = z.array(idParam).max(200).optional();

export const pagination = {
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
};

/** Any endpoint that takes a day or week window. */
export const rangeQuerySchema = stripBlanks(z.object({ from: epochMs.optional(), to: epochMs.optional() }));

export const spaceValue = z.enum(['work', 'personal']);

export const digitStyle = z.enum(['fa', 'en']);

/** Priority is a numeric enum (0-3); `pipe` keeps the literal union in the output type. */
export const taskPriority = z.coerce.number().int().pipe(z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]));

export const themeSetting = z.enum(['system', 'light', 'dark']);
