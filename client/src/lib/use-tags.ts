import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryString } from './api';
import { errorMessage } from './errors';
import { useToast } from '../app/providers/ToastProvider';
import type { Tag, TagKind } from '@friend/shared';

export function useTags(kind: TagKind, space?: 'work' | 'personal' | 'all') {
  return useQuery({
    queryKey: ['tags', kind, space ?? 'all'],
    queryFn: () => api.get<Tag[]>(`/api/tags${queryString({ kind, space })}`),
  });
}

export function useCreateTag(kind: TagKind) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (payload: { name: string; space?: 'work' | 'personal' | null }) =>
      api.post<Tag>('/api/tags', { ...payload, kind }),
    onError: (error) => toast.error(errorMessage(error)),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tags'] }),
  });
}
