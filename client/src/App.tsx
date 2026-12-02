import { RouterProvider } from 'react-router-dom';
import { AppProvider } from './app/providers/AppProvider';
import { QueryProvider } from './app/providers/QueryProvider';
import { ToastProvider } from './app/providers/ToastProvider';
import { router } from './app/router';

export function App() {
  return (
    <QueryProvider>
      <ToastProvider>
        <AppProvider>
          <RouterProvider router={router} />
        </AppProvider>
      </ToastProvider>
    </QueryProvider>
  );
}
