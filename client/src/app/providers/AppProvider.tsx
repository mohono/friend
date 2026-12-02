import { DEFAULT_SETTINGS, type AppSettings, type SpaceFilter } from '@friend/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { useToast } from './ToastProvider';

const SPACE_KEY = 'yar.space';
const THEME_KEY = 'yar.theme';

export interface AppApi {
  settings: AppSettings;
  ready: boolean;
  loadError: string | null;
  save: (patch: Partial<AppSettings>) => Promise<void>;
  /** Global work/personal/all switcher, reachable from every screen. */
  space: SpaceFilter;
  setSpace: (space: SpaceFilter) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}

const AppContext = createContext<AppApi | null>(null);

function storedSpace(): SpaceFilter {
  const value = localStorage.getItem(SPACE_KEY);
  return value === 'work' || value === 'personal' ? value : 'all';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [overrides, setOverrides] = useState<Partial<AppSettings>>({});
  const [space, setSpaceState] = useState<SpaceFilter>(() => {
    try {
      return storedSpace();
    } catch {
      return 'all';
    }
  });

  const query = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<AppSettings>('/api/settings'),
  });

  const settings = useMemo<AppSettings>(
    () => ({ ...(query.data ?? DEFAULT_SETTINGS), ...overrides }),
    [query.data, overrides],
  );

  const [systemDark, setSystemDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const theme: 'light' | 'dark' =
    settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* private mode */
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#14151a' : '#f6f5f2');
  }, [theme]);

  const save = useCallback(
    async (patch: Partial<AppSettings>) => {
      const previous = overrides;
      setOverrides((current) => ({ ...current, ...patch }));
      try {
        await api.put<AppSettings>('/api/settings', patch);
      } catch (error) {
        setOverrides(previous);
        toast.error(errorMessage(error));
      }
    },
    [overrides, toast],
  );

  const setSpace = useCallback((next: SpaceFilter) => {
    setSpaceState(next);
    try {
      localStorage.setItem(SPACE_KEY, next);
    } catch {
      /* private mode */
    }
  }, []);

  const toggleTheme = useCallback(() => {
    void save({ theme: theme === 'dark' ? 'light' : 'dark' });
  }, [save, theme]);

  const value = useMemo<AppApi>(
    () => ({
      settings,
      ready: !query.isLoading,
      loadError: query.isError ? errorMessage(query.error) : null,
      save,
      space,
      setSpace,
      theme,
      toggleTheme,
    }),
    [settings, query.isLoading, query.isError, query.error, save, space, setSpace, theme, toggleTheme],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppApi {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
