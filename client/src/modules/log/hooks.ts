import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MINUTE_MS, type DayTimeline, type LogEntry } from '@friend/shared';
import { useApp } from '../../app/providers/AppProvider';
import { useToast } from '../../app/providers/ToastProvider';
import { errorMessage } from '../../lib/errors';
import { logApi } from './api';

const DAY_KEY = ['log', 'day'] as const;

export interface DayRange {
  from: number;
  to: number;
}

function dayKey(range: DayRange, space: string) {
  return [...DAY_KEY, range, space] as const;
}

export function useDayTimeline(range: DayRange) {
  const { space } = useApp();
  return useQuery<DayTimeline>({
    queryKey: dayKey(range, space),
    queryFn: () => logApi.day({ ...range, space }),
    placeholderData: keepPreviousData,
  });
}

export function useSuggestions(query: string) {
  return useQuery({
    queryKey: ['log', 'suggestions', query],
    queryFn: () => logApi.suggestions(query || undefined),
    staleTime: 60_000,
  });
}

function draftEntry(text: string, space: 'work' | 'personal', startAt: number, endAt: number | null): LogEntry {
  return {
    id: -Math.floor(Math.random() * 1e9),
    text,
    startAt,
    endAt,
    space,
    tags: [],
    taskIds: [],
    noteIds: [],
    source: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * Writes go through here so the day cache is patched immediately (the entry must appear the moment
 * Enter is pressed) and then reconciled with the server.
 */
function useLogWriter(range: DayRange) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { space, settings } = useApp();
  const key = dayKey(range, space);

  const settle = () => {
    void queryClient.invalidateQueries({ queryKey: DAY_KEY });
    void queryClient.invalidateQueries({ queryKey: ['log', 'suggestions'] });
    void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['review'] });
  };

  const fail = (error: unknown) => toast.error(errorMessage(error));

  const reportOverlaps = (overlaps: number[]) => {
    if (overlaps.length > 0) toast.info('این بازه با ثبت دیگری همپوشانی دارد؛ اشکالی ندارد.');
  };

  const append = (draft: LogEntry) => {
    const current = queryClient.getQueryData<DayTimeline>(key);
    if (!current) return;
    queryClient.setQueryData<DayTimeline>(key, {
      ...current,
      entries: [...current.entries, draft],
      summary: {
        ...current.summary,
        entryCount: current.summary.entryCount + 1,
        trackedMs: current.summary.trackedMs + Math.max(0, (draft.endAt ?? draft.startAt) - draft.startAt),
      },
    });
  };

  const patch = (id: number, changes: Partial<LogEntry>) => {
    const current = queryClient.getQueryData<DayTimeline>(key);
    if (!current) return;
    queryClient.setQueryData<DayTimeline>(key, {
      ...current,
      entries: current.entries.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry)),
    });
  };

  return { settle, fail, reportOverlaps, append, patch, settings };
}

/** Mode (a): one line, Enter. The row appears instantly and stays ongoing. */
export function useQuickLog(range: DayRange) {
  const { settle, fail, reportOverlaps, append, settings } = useLogWriter(range);
  return useMutation({
    mutationFn: (payload: { text: string; space?: 'work' | 'personal' }) => logApi.quick(payload),
    onMutate: ({ text, space }) => {
      append(draftEntry(text, space ?? settings.lastUsedSpace ?? settings.defaultSpace, Date.now(), null));
    },
    onError: fail,
    onSuccess: (result) => reportOverlaps(result.overlaps),
    onSettled: settle,
  });
}

/** Mode (b): “this just finished, it took N minutes”. */
export function useFinishedLog(range: DayRange) {
  const { settle, fail, reportOverlaps, append, settings } = useLogWriter(range);
  return useMutation({
    mutationFn: (payload: { text: string; durationMinutes: number; space?: 'work' | 'personal' }) => logApi.finished(payload),
    onMutate: ({ text, durationMinutes, space }) => {
      const endAt = Date.now();
      append(draftEntry(text, space ?? settings.lastUsedSpace, endAt - durationMinutes * MINUTE_MS, endAt));
    },
    onError: fail,
    onSuccess: (result) => reportOverlaps(result.overlaps),
    onSettled: settle,
  });
}

/** Mode (c): the full form, and edits from the entry sheet. */
export function useCreateLog(range: DayRange) {
  const { settle, fail, reportOverlaps } = useLogWriter(range);
  return useMutation({
    mutationFn: logApi.create,
    onError: fail,
    onSuccess: (result) => reportOverlaps(result.overlaps),
    onSettled: settle,
  });
}

export function useUpdateLog(range: DayRange) {
  const { settle, fail, reportOverlaps } = useLogWriter(range);
  return useMutation({
    mutationFn: ({ id, patch: changes }: { id: number; patch: Parameters<typeof logApi.update>[1] }) =>
      logApi.update(id, changes),
    onError: fail,
    onSuccess: (result) => reportOverlaps(result.overlaps),
    onSettled: settle,
  });
}

export function useFinishOngoing(range: DayRange) {
  const { settle, fail, patch } = useLogWriter(range);
  return useMutation({
    mutationFn: (id: number) => logApi.finish(id),
    onSuccess: (entry) => patch(entry.id, entry),
    onError: fail,
    onSettled: settle,
  });
}

export function useDeleteLog(range: DayRange) {
  const { settle, fail } = useLogWriter(range);
  const toast = useToast();
  return useMutation({
    mutationFn: (id: number) => logApi.remove(id),
    onError: fail,
    onSuccess: () => toast.success('گزارش حذف شد.'),
    onSettled: settle,
  });
}
