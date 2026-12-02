import { z } from 'zod';
import { epochMs, spaceValue } from './common.js';

/**
 * The global quick-add sends one line of text and a kind guess. `auto` lets the server decide:
 * a trailing time hint like «۲۵ دقیقه» becomes a log entry, otherwise it is a task.
 */
export const quickAddKind = z.enum(['auto', 'task', 'log', 'note']);

export const quickAddSchema = z.object({
  text: z.string().trim().min(1).max(500),
  kind: quickAddKind.default('auto'),
  space: spaceValue.optional(),
  /** Instant the user means by "today/now"; defaults to server time. */
  at: epochMs.optional(),
});
export type QuickAddInput = z.infer<typeof quickAddSchema>;

