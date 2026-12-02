import { useMutation, useQueryClient } from '@tanstack/react-query';
import { dayRange, todayJalali, addJalaliDays, type QuickAddDraft, type Space } from '@friend/shared';
import { useToast } from '../app/providers/ToastProvider';
import { tasksApi } from '../modules/tasks/api';
import { api } from './api';
import { errorMessage } from './errors';

export type QuickTaskDate = 'today' | 'tomorrow' | 'none';

type QuickAddDestination = QuickAddDraft & { space: Space };

export function resolveQuickAdd(
  parsed: QuickAddDraft,
  options: { space: Space; taskDate: QuickTaskDate },
  now: number,
): QuickAddDestination {
  const dueDate = parsed.kind === 'task'
    ? parsed.dueDate ?? (options.taskDate === 'none' ? null : addJalaliDays(todayJalali(now), options.taskDate === 'tomorrow' ? 1 : 0))
    : null;
  return { ...parsed, space: options.space, dueDate };
}

export interface QuickAddOutcome {
  kind: 'task' | 'log' | 'note';
  id: number;
  title: string;
}

/**
 * One line of text, one Enter. Everything here is a guess the user can undo: the parser reads
 * duration/date/space markers out of the sentence and the toast offers to take it back.
 */
export function useQuickAdd() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async ({ draft, projectId }: { draft: QuickAddDestination; projectId?: number }): Promise<QuickAddOutcome> => {
      const { kind, space } = draft;
      if (!draft.text) throw new Error('متنی برای ثبت باقی نمانده است');

      const tagIds: number[] = [];
      for (const name of draft.tagNames) {
        const created = await api.post<{ id: number }>('/api/tags', {
          name,
          kind: kind === 'log' ? 'log' : kind === 'note' ? 'note' : 'task',
          space,
        });
        tagIds.push(created.id);
      }

      if (kind === 'note') {
        const note = await api.post<{ id: number; title: string }>('/api/notes', {
          body: `<p>${escapeHtml(draft.text)}</p>`,
          space,
          tagIds,
        });
        return { kind, id: note.id, title: note.title };
      }

      if (kind === 'log') {
        const payload = draft.durationMinutes
          ? { text: draft.text, durationMinutes: draft.durationMinutes, space, tagIds }
          : { text: draft.text, space, tagIds };
        const url = draft.durationMinutes ? '/api/log/finished' : '/api/log/quick';
        const result = await api.post<{ entry: { id: number; text: string } }>(url, payload);
        return { kind, id: result.entry.id, title: result.entry.text };
      }

      const dueAt = draft.dueDate ? dayRange(draft.dueDate).end - 60_000 : null;
      const task = await tasksApi.create({
        title: draft.text,
        space,
        projectId,
        priority: draft.priority,
        tagIds,
        dueAt,
        hasDueTime: false,
      });
      return { kind, id: task.id, title: task.title };
    },
    onSuccess: (outcome) => {
      queryClient.invalidateQueries();
      const undoPath = outcome.kind === 'task' ? `/api/tasks/${outcome.id}` : outcome.kind === 'log' ? `/api/log/${outcome.id}` : `/api/notes/${outcome.id}`;
      toast.success(
        outcome.kind === 'task' ? 'تسک افزوده شد.' : outcome.kind === 'log' ? 'به گزارش روز اضافه شد.' : 'یادداشت ساخته شد.',
        {
          label: 'واگرد',
          onClick: () => {
            void api.del(undoPath)
              .then(() => queryClient.invalidateQueries())
              .catch((error) => toast.error(errorMessage(error)));
          },
        },
      );
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>]/g, (char) => (char === '&' ? '&amp;' : char === '<' ? '&lt;' : '&gt;'));
}
