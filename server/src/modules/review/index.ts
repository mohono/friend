import type { ServerModule } from '../types.js';
import { registerReviewRoutes } from './routes.js';

/**
 * Review and stats. It reads across the other modules' tables but writes to none of them, so it
 * can be dropped or replaced without touching tasks, log or notes.
 */
export const reviewModule: ServerModule = {
  id: 'review',
  routes: registerReviewRoutes,
};
