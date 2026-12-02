import { Settings } from 'lucide-react';
import type { ClientModule } from '../types';
import { SettingsPage } from './pages/SettingsPage';

export const settingsModule: ClientModule = {
  id: 'settings',
  nav: [{ to: '/settings', label: 'تنظیمات', icon: Settings, primary: false }],
  routes: [{ path: '/settings', element: <SettingsPage /> }],
};
