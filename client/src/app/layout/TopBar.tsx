import { Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '../../components/ThemeToggle';
import { useApp } from '../providers/AppProvider';
import { navLabel, useActiveNav } from './Sidebar';
import { SpaceSwitcher } from '../../components/SpaceSwitcher';
import { useFormatter } from '../../lib/use-formatter';
import { useNow } from '../../lib/use-now';

export function TopBar() {
  const active = useActiveNav();
  const format = useFormatter();
  const now = useNow(60_000);
  const { space } = useApp();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3 md:px-6">
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate text-[15px] font-extrabold lg:text-lg">{navLabel(active)}</h1>
          <p className="num truncate text-[11px] text-ink-faint">
            {format.date(now, { withWeekday: true, withYear: false })} · {format.time(now)}
          </p>
        </div>

        <SpaceSwitcher size="sm" />

        <Link
          to="/settings"
          aria-label="تنظیمات"
          title="تنظیمات"
          className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-ink-soft transition hover:bg-surface-2 hover:text-ink active:scale-95 lg:hidden"
        >
          <Settings size={16} aria-hidden />
        </Link>
        <ThemeToggle />
      </div>

      <span className="sr-only" aria-live="polite">
        فضا: {space === 'all' ? 'همه' : space === 'work' ? 'کاری' : 'غیرکاری'}
      </span>
    </header>
  );
}
