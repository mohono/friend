import { api, queryString } from '../../lib/api';
import type { Note, NoteFolder, NoteSummary } from '@friend/shared';

export interface NoteFilters {
  space?: 'work' | 'personal' | 'all';
  folderId?: number | null;
  tagId?: number;
  pinnedOnly?: boolean;
  uncategorized?: boolean;
  q?: string;
  sort?: 'recent' | 'created' | 'title';
  limit?: number;
}

export const notesApi = {
  list: (filters: NoteFilters) =>
    api.get<{ items: NoteSummary[]; total: number }>(`/api/notes${queryString(filters)}`),
  get: (id: number) => api.get<Note>(`/api/notes/${id}`),
  create: (payload: { title?: string; body?: string; space?: 'work' | 'personal'; folderId?: number | null; tagIds?: number[] }) =>
    api.post<Note>('/api/notes', payload),
  update: (
    id: number,
    payload: {
      title?: string;
      body?: string;
      space?: 'work' | 'personal';
      folderId?: number | null;
      pinned?: boolean;
      tagIds?: number[];
      taskIds?: number[];
      logIds?: number[];
    },
  ) => api.patch<Note>(`/api/notes/${id}`, payload),
  remove: (id: number) => api.del<{ ok: boolean }>(`/api/notes/${id}`),

  folders: () => api.get<NoteFolder[]>('/api/note-folders'),
  createFolder: (payload: { name: string; parentId?: number | null }) => api.post<NoteFolder>('/api/note-folders', payload),
  removeFolder: (id: number) => api.del<{ ok: boolean }>(`/api/note-folders/${id}`),
};
