import { api } from '../../lib/api';
import type { ImportEnvelope, ImportResult } from '@friend/shared';

export const dataApi = {
  exportJson: () => api.download('/api/export/json', 'yar-export.json'),
  exportTasks: () => api.download('/api/export/tasks.csv', 'yar-tasks.csv'),
  exportLog: () => api.download('/api/export/log.csv', 'yar-log.csv'),
  backup: () => api.download('/api/backup', 'yar-backup.db'),
  importJson: (envelope: ImportEnvelope) =>
    api.post<ImportResult>('/api/import/json', { data: envelope, confirm: true }),
};

