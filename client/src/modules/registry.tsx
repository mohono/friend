import type { RouteObject } from 'react-router-dom';
import { logModule } from './log/index';
import { notesModule } from './notes/index';
import { reviewModule } from './review/index';
import { settingsModule } from './settings/index';
import { tasksModule } from './tasks/index';
import type { ClientModule, NavItem } from './types';

/**
 * The client-side module registry. A new section is a folder under `modules/` exporting a
 * `ClientModule`, appended here: its nav item and routes appear without touching the shell.
 * `reviewModule` owns both the home screen (/) and the weekly review (/review).
 */
export const clientModules: ClientModule[] = [
  reviewModule,
  tasksModule,
  logModule,
  notesModule,
  settingsModule,
];

export const navItems: NavItem[] = clientModules.flatMap((module) => module.nav);
export const moduleRoutes: RouteObject[] = clientModules.flatMap((module) => module.routes);
