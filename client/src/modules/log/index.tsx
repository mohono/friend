import { Clock3 } from 'lucide-react';
import type { ClientModule } from '../types';
import { LogPage } from './pages/LogPage';

export const logModule: ClientModule = {
  id: 'log',
  nav: [{ to: '/log', label: 'گزارش روز', icon: Clock3 }],
  routes: [{ path: '/log', element: <LogPage /> }],
};
