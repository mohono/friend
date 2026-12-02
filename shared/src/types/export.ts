import { z } from 'zod';

/** Tables in an export, in the order they must be re-inserted for foreign keys to hold. */
export const APP_DATA_TABLES = [
  'settings',
  'tags',
  'links',
  'projects',
  'tasks',
  'task_tags',
  'subtasks',
  'log_entries',
  'log_entry_tags',
  'note_folders',
  'notes',
  'note_tags',
] as const;

export type AppDataTable = (typeof APP_DATA_TABLES)[number];

export const EXPORT_VERSION = 1;

export interface ExportEnvelope {
  app: 'yar';
  version: number;
  exportedAt: number;
  /** Applied migration versions per module, so a mismatch is visible in the file itself. */
  schema: Record<string, number[]>;
  data: Record<AppDataTable, Record<string, unknown>[]>;
}

export const importEnvelopeSchema = z.object({
  app: z.literal('yar').optional(),
  version: z.literal(EXPORT_VERSION),
  exportedAt: z.coerce.number().int().optional(),
  schema: z.record(z.string(), z.array(z.number())).optional(),
  data: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))).refine(
    (value) => Array.isArray(value.tasks) || Array.isArray(value.notes) || Array.isArray(value.log_entries),
    { message: 'این فایل شبیه پشتیبان این برنامه نیست' },
  ),
});

export type ImportEnvelope = z.infer<typeof importEnvelopeSchema>;

export interface ImportResult {
  inserted: Record<string, number>;
  skippedTables: string[];
}
