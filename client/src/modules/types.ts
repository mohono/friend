import type { LucideIcon } from 'lucide-react';
import type { RouteObject } from 'react-router-dom';

export interface NavItem {
  to: string;
  /** Persian label shown in the sidebar and the mobile tab bar. */
  label: string;
  icon: LucideIcon;
  /** Ends the active-route match, so /tasks/12 still highlights /tasks. */
  match?: 'start' | 'exact';
  /** False keeps an item out of the mobile tab bar (it stays in the sidebar). */
  primary?: boolean;
}

export interface ClientModule {
  id: string;
  /** Nav entries are ordered as listed here across all modules. */
  nav: NavItem[];
  routes: RouteObject[];
}
