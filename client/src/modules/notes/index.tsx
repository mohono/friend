import { FileText } from 'lucide-react';
import type { ClientModule } from '../types';
import { NotePage } from './pages/NotePage';
import { NotesPage } from './pages/NotesPage';

export const notesModule: ClientModule = {
  id: 'notes',
  nav: [{ to: '/notes', label: 'یادداشت‌ها', icon: FileText }],
  routes: [
    { path: '/notes', element: <NotesPage /> },
    { path: '/notes/:id', element: <NotePage /> },
  ],
};
