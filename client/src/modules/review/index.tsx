import { Home, LineChart } from 'lucide-react';
import type { ClientModule } from '../types';
import { ReviewPage } from './pages/ReviewPage';
import { TodayPage } from './pages/TodayPage';

/** Owns the home screen and the weekly review; reads other modules through their APIs. */
export const reviewModule: ClientModule = {
  id: 'review',
  nav: [
    { to: '/', label: 'امروز', icon: Home, match: 'exact' },
    { to: '/review', label: 'مرور', icon: LineChart },
  ],
  routes: [
    { path: '/', element: <TodayPage /> },
    { path: '/review', element: <ReviewPage /> },
  ],
};
