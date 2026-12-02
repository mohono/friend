import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../app/providers/ToastProvider';
import { errorMessage } from '../../lib/errors';
import { notesApi, type NoteFilters } from './api';

export const noteKeys = {
  all: ['notes'] as const,
  list: (filters: NoteFilters) => ['notes', 'list', filters] as const,
  detail: (id: number) => ['notes', 'detail', id] as const,
  folders: ['note-folders'] as const,
};

export type NotePatch = Parameters<typeof notesApi.update>[1];

export function useNotes(filters: NoteFilters) {
  return useQuery({
    queryKey: noteKeys.list(filters),
    queryFn: () => notesApi.list(filters),
    placeholderData: keepPreviousData,
  });
}

export function useNote(id: number | null) {
  return useQuery({
    queryKey: noteKeys.detail(id ?? 0),
    queryFn: () => notesApi.get(id as number),
    enabled: id !== null,
  });
}

export function useFolders() {
  return useQuery({ queryKey: noteKeys.folders, queryFn: notesApi.folders, staleTime: 30_000 });
}

export function useUpdateNote() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: NotePatch }) => notesApi.update(id, patch),
    onError: (error) => toast.error(errorMessage(error)),
    onSuccess: (note) => {
      queryClient.setQueryData(noteKeys.detail(note.id), note);
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
    },
  });
}

export function useTogglePin() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, pinned }: { id: number; pinned: boolean }) => notesApi.update(id, { pinned }),
    onError: (error) => toast.error(errorMessage(error)),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: noteKeys.all }),
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (id: number) => notesApi.remove(id),
    onError: (error) => toast.error(errorMessage(error)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
      void queryClient.invalidateQueries({ queryKey: noteKeys.folders });
      toast.success('یادداشت حذف شد.');
    },
  });
}

export function useFolderMutations() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: noteKeys.folders });

  return {
    create: useMutation({
      mutationFn: notesApi.createFolder,
      onError: (error) => toast.error(errorMessage(error)),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: number) => notesApi.removeFolder(id),
      onError: (error) => toast.error(errorMessage(error)),
      onSuccess: () => {
        refresh();
        void queryClient.invalidateQueries({ queryKey: noteKeys.all });
      },
    }),
  };
}
