import { Moon, Sun } from 'lucide-react';
import { useApp } from '../app/providers/AppProvider';

export function ThemeToggle() {
  const { theme, toggleTheme } = useApp();
  const toDark = theme === 'light';
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={toDark ? 'تغییر به حالت تاریک' : 'تغییر به حالت روشن'}
      title={toDark ? 'حالت تاریک' : 'حالت روشن'}
      className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-ink-soft transition hover:bg-surface-2 hover:text-ink active:scale-95"
    >
      {toDark ? <Moon size={16} aria-hidden /> : <Sun size={16} aria-hidden />}
    </button>
  );
}
