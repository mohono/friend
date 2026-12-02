import { LayoutGrid } from 'lucide-react';
import type { ClientModule } from '../types';
import { TasksPage } from './pages/TasksPage';

export const tasksModule: ClientModule = {
  id: 'tasks',
  nav: [{ to: '/tasks', label: 'تسک‌ها', icon: LayoutGrid }],
  routes: [{ path: '/tasks', element: <TasksPage /> }],
};
