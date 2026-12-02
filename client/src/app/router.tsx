import { createBrowserRouter } from 'react-router-dom';
import { moduleRoutes } from '../modules/registry';
import { AppShell } from './layout/AppShell';
import { NotFound } from './layout/NotFound';

/** Every module route mounts inside the shell, so navigation and theme stay consistent. */
export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [...moduleRoutes, { path: '*', element: <NotFound /> }],
  },
]);
