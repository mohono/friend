import { api, queryString } from '../../lib/api';
import type { DayTimeline, LogEntry } from '@friend/shared';

export interface LogWriteResult {
  entry: LogEntry;
  overlaps: number[];
}

export const logApi = {
  day: (range: { from: number; to: number; space?: string }) =>
    api.get<DayTimeline>(`/api/log/day${queryString(range)}`),
  list: (range: { from: number; to: number; space?: string; q?: string }) =>
    api.get<{ range: unknown; items: LogEntry[] }>(`/api/log${queryString(range)}`),
  summary: (range: { from: number; to: number; space?: string }) =>
    api.get(`/api/log/summary${queryString(range)}`),
  suggestions: (q?: string) => api.get<{ text: string; uses: number; lastAt: number }[]>(`/api/log/suggestions${queryString({ q })}`),

  create: (payload: { text: string; startAt: number; endAt?: number | null; space?: 'work' | 'personal'; tagIds?: number[]; taskIds?: number[]; noteIds?: number[] }) =>
    api.post<LogWriteResult>('/api/log', payload),
  quick: (payload: { text: string; startAt?: number; space?: 'work' | 'personal'; tagIds?: number[] }) =>
    api.post<LogWriteResult>('/api/log/quick', payload),
  finished: (payload: { text: string; durationMinutes: number; endAt?: number; space?: 'work' | 'personal'; tagIds?: number[] }) =>
    api.post<LogWriteResult>('/api/log/finished', payload),
  finish: (id: number) => api.post<LogEntry>(`/api/log/${id}/finish`, {}),
  update: (
    id: number,
    payload: { text?: string; startAt?: number; endAt?: number | null; clearEnd?: boolean; space?: 'work' | 'personal'; tagIds?: number[]; taskIds?: number[]; noteIds?: number[] },
  ) => api.patch<LogWriteResult>(`/api/log/${id}`, payload),
  remove: (id: number) => api.del<{ ok: boolean }>(`/api/log/${id}`),
};
