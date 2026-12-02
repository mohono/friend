import type { z } from 'zod';
import { badRequest } from '../errors.js';

/** Turns a Zod failure into one friendly Persian message plus structured details for the client. */
export function parseOr<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw badRequest('لطفاً ورودی را بررسی کنید؛ بعضی فیلدها معتبر نیستند', {
      issues: result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    });
  }
  return result.data;
}

export function parseIdParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('شناسه معتبر نیست');
  return id;
}
