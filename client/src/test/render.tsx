import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider } from '../app/providers/AppProvider';
import { ToastProvider } from '../app/providers/ToastProvider';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Shell tests need the same provider stack the app uses, with the settings call stubbed out. */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/', settingsFails = false, apiResponse }: {
    route?: string;
    settingsFails?: boolean;
    apiResponse?: (url: string, init?: RequestInit) => Response | undefined;
  } = {},
) {
  const settings = {
    theme: 'system',
    digits: 'fa',
    defaultSpace: 'personal',
    autoLogOnTaskDone: true,
    lastUsedSpace: 'personal',
    defaultTaskPriority: 0,
    gapHighlightMinutes: 15,
    taskDoneLogMinutes: 15,
  };

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (input.toString().endsWith('/api/settings')) {
        return settingsFails
          ? Response.json({ error: { message: 'سرور در دسترس نیست.' } }, { status: 500 })
          : Response.json(settings);
      }
      return apiResponse?.(input.toString(), init) ?? Response.json({ ok: true });
    }),
  );

  const client = new QueryClient({ defaultOptions: { queries: { retry: 0 }, mutations: { retry: 0 } } });

  return {
    ...render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <AppProvider>
            <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
          </AppProvider>
        </ToastProvider>
      </QueryClientProvider>,
    ),
    client,
  };
}
