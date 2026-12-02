import { api, queryString } from '../../lib/api';
import type { ListResult, Project, RecurrenceConfig, Task, TaskStats } from '@friend/shared';

export interface TaskListFilters {
  view?: 'today' | 'week' | 'overdue' | 'inbox' | 'done' | 'all';
  space?: 'work' | 'personal' | 'all';
  status?: 'todo' | 'doing' | 'done';
  projectId?: number | null;
  tagId?: number;
  priority?: number;
  q?: string;
  from?: number;
  to?: number;
  includeDone?: boolean;
  sort?: 'due' | 'priority' | 'created' | 'manual' | 'title';
  limit?: number;
  offset?: number;
}

export type TaskPayload = Partial<{
  title: string;
  description: string | null;
  space: 'work' | 'personal';
  status: 'todo' | 'doing' | 'done';
  projectId: number | null;
  priority: 0 | 1 | 2 | 3;
  dueAt: number | null;
  hasDueTime: boolean;
  estimatedMinutes: number | null;
  recurrence?: RecurrenceConfig | null;
  tagIds: number[];
}>;

export const tasksApi = {
  list: (filters: TaskListFilters) => api.get<ListResult<Task>>(`/api/tasks${queryString(filters)}`),
  get: (id: number) => api.get<Task>(`/api/tasks/${id}`),
  create: (payload: { title: string } & TaskPayload) => api.post<Task>('/api/tasks', payload),
  update: (id: number, payload: TaskPayload) => api.patch<Task>(`/api/tasks/${id}`, payload),
  remove: (id: number) => api.del<{ ok: boolean }>(`/api/tasks/${id}`),
  setStatus: (id: number, status: 'todo' | 'doing' | 'done') => api.post<Task>(`/api/tasks/${id}/status`, { status }),
  toggleDone: (id: number, done?: boolean, autoLog?: boolean) =>
    api.post<Task>(`/api/tasks/${id}/done`, { ...(done === undefined ? {} : { done }), ...(autoLog === undefined ? {} : { autoLog }) }),
  snooze: (id: number, to: 'today' | 'tomorrow' | 'none') => api.post<Task>(`/api/tasks/${id}/snooze`, { to }),
  stats: (range?: { from?: number; to?: number }) =>
    api.get<TaskStats & { range: { from: number; to: number } }>(`/api/tasks/stats${queryString(range ?? {})}`),

  addSubtask: (taskId: number, title: string) =>
    api.post<Task['subtasks'][number]>(`/api/tasks/${taskId}/subtasks`, { title }),
  updateSubtask: (id: number, payload: { title?: string; done?: boolean; position?: number }) =>
    api.patch<Task['subtasks'][number]>(`/api/subtasks/${id}`, payload),
  removeSubtask: (id: number) => api.del<{ ok: boolean }>(`/api/subtasks/${id}`),

  projects: (space?: 'work' | 'personal' | 'all') => api.get<Project[]>(`/api/projects${queryString({ space })}`),
  createProject: (payload: { name: string; space: 'work' | 'personal'; color?: string | null }) =>
    api.post<Project>('/api/projects', payload),
  removeProject: (id: number) => api.del<{ ok: boolean }>(`/api/projects/${id}`),
};
