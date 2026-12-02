import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import type { ListResult, Project, Task } from '@friend/shared';
import { errorMessage } from '../../lib/errors';
import { useToast } from '../../app/providers/ToastProvider';
import { tasksApi, type TaskListFilters, type TaskPayload } from './api';

type TaskList = ListResult<Task>;
type Snapshot = [key: QueryKey, data: TaskList | undefined][];

const LIST_PREFIX = ['tasks', 'list'] as const;

export const taskKeys = {
  all: ['tasks'] as const,
  list: (filters: TaskListFilters) => [...LIST_PREFIX, filters] as const,
  detail: (id: number) => ['tasks', 'detail', id] as const,
  stats: (range: { from?: number; to?: number }) => ['tasks', 'stats', range] as const,
};

export const projectKeys = {
  all: ['projects'] as const,
  list: (space: string) => ['projects', space] as const,
};

export function useTasks(filters: TaskListFilters) {
  return useQuery({
    queryKey: taskKeys.list(filters),
    queryFn: () => tasksApi.list(filters),
    placeholderData: (previous) => previous,
  });
}

export function useTask(id: number | null) {
  return useQuery({
    queryKey: taskKeys.detail(id ?? 0),
    queryFn: () => tasksApi.get(id as number),
    enabled: id !== null,
  });
}

function takeSnapshot(queryClient: ReturnType<typeof useQueryClient>): Snapshot {
  return queryClient.getQueriesData<TaskList>({ queryKey: LIST_PREFIX });
}

function restoreSnapshot(queryClient: ReturnType<typeof useQueryClient>, snapshot: Snapshot) {
  for (const [key, data] of snapshot) queryClient.setQueryData(key, data);
}

function patchLists(queryClient: ReturnType<typeof useQueryClient>, patch: (list: TaskList) => TaskList) {
  queryClient.setQueriesData<TaskList>({ queryKey: LIST_PREFIX }, (current) => (current ? patch(current) : current));
}

/** Shared invalidation after any task write, so counts and other views stay honest. */
function useSettled() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    void queryClient.invalidateQueries({ queryKey: ['tags'] });
    void queryClient.invalidateQueries({ queryKey: ['log'] });
    void queryClient.invalidateQueries({ queryKey: ['review'] });
  };
}

export function useUpdateTask() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const settle = useSettled();

  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: TaskPayload }) => tasksApi.update(id, patch),
    onMutate: ({ id, patch }) => {
      const snapshot = takeSnapshot(queryClient);
      patchLists(queryClient, (list) => ({
        ...list,
        // Optimistic merge; `onSettled` replaces it with what the server actually stored.
        items: list.items.map((task) => (task.id === id ? ({ ...task, ...patch, id } as Task) : task)),
      }));
      return { snapshot };
    },
    onError: (error, _vars, context) => {
      if (context) restoreSnapshot(queryClient, context.snapshot);
      toast.error(errorMessage(error));
    },
    onSuccess: (task) => queryClient.setQueryData(taskKeys.detail(task.id), task),
    onSettled: settle,
  });
}

export function useToggleTaskDone() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const settle = useSettled();

  return useMutation({
    mutationFn: ({ id, status }: Pick<Task, 'id' | 'status'>) => tasksApi.toggleDone(id, status !== 'done'),
    onMutate: ({ id, status }) => {
      const done = status !== 'done';
      const snapshot = takeSnapshot(queryClient);
      patchLists(queryClient, (list) => ({
        ...list,
        items: list.items.map((task) =>
          task.id === id ? { ...task, status: done ? 'done' : 'todo', completedAt: done ? Date.now() : null } : task,
        ),
      }));
      return { snapshot };
    },
    onSuccess: (_task, { id, status }) => {
      if (status === 'done') return;
      toast.success('تسک انجام شد.', {
        label: 'واگرد',
        onClick: () => {
          void tasksApi.setStatus(id, status)
            .then(settle)
            .catch((error) => toast.error(errorMessage(error)));
        },
      });
    },
    onError: (error, _vars, context) => {
      if (context) restoreSnapshot(queryClient, context.snapshot);
      toast.error(errorMessage(error));
    },
    onSettled: settle,
  });
}

export function useSetTaskStatus() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const settle = useSettled();

  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'todo' | 'doing' | 'done' }) => tasksApi.setStatus(id, status),
    onMutate: ({ id, status }) => {
      const snapshot = takeSnapshot(queryClient);
      patchLists(queryClient, (list) => ({
        ...list,
        items: list.items.map((task) => (task.id === id ? { ...task, status } : task)),
      }));
      return { snapshot };
    },
    onError: (error, _vars, context) => {
      if (context) restoreSnapshot(queryClient, context.snapshot);
      toast.error(errorMessage(error));
    },
    onSettled: (result, error, variables) => {
      settle();
      // A done → todo flip can spawn a new occurrence, so every list needs a refresh.
      if (!error && result && variables.status !== 'done') void queryClient.refetchQueries({ queryKey: LIST_PREFIX });
    },
  });
}

export function useSnoozeTask() {
  const toast = useToast();
  const settle = useSettled();

  // Snoozing moves the deadline to a computed day, so the server decides the value.
  return useMutation({
    mutationFn: ({ id, to }: { id: number; to: 'today' | 'tomorrow' | 'none' }) => tasksApi.snooze(id, to),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: settle,
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const settle = useSettled();

  return useMutation({
    mutationFn: (id: number) => tasksApi.remove(id),
    onMutate: (id) => {
      const snapshot = takeSnapshot(queryClient);
      patchLists(queryClient, (list) => ({
        items: list.items.filter((task) => task.id !== id),
        total: Math.max(0, list.total - 1),
      }));
      queryClient.removeQueries({ queryKey: taskKeys.detail(id) });
      return { snapshot };
    },
    onError: (error, _id, context) => {
      if (context) restoreSnapshot(queryClient, context.snapshot);
      toast.error(errorMessage(error));
    },
    onSuccess: () => toast.success('تسک حذف شد.'),
    onSettled: settle,
  });
}

export function useSubtaskMutations(taskId: number) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) });
    void queryClient.invalidateQueries({ queryKey: LIST_PREFIX });
  };

  return {
    add: useMutation({
      mutationFn: (title: string) => tasksApi.addSubtask(taskId, title),
      onError: (error) => toast.error(errorMessage(error)),
      onSuccess: refresh,
    }),
    toggle: useMutation({
      mutationFn: ({ id, done }: { id: number; done: boolean }) => tasksApi.updateSubtask(id, { done }),
      onError: (error) => toast.error(errorMessage(error)),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: number) => tasksApi.removeSubtask(id),
      onError: (error) => toast.error(errorMessage(error)),
      onSuccess: refresh,
    }),
  };
}

export function useProjects(space: 'work' | 'personal' | 'all') {
  return useQuery({ queryKey: projectKeys.list(space), queryFn: () => tasksApi.projects(space) });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (payload: { name: string; space: 'work' | 'personal'; color?: string | null }) => tasksApi.createProject(payload),
    onError: (error) => toast.error(errorMessage(error)),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useRemoveProject() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (id: number) => tasksApi.removeProject(id),
    onError: (error) => toast.error(errorMessage(error)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}
