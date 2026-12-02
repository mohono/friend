import { CalendarRange } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { navItems } from '../../modules/registry';
import type { NavItem } from '../../modules/types';
import { useFormatter } from '../../lib/use-formatter';
import { useNow } from '../../lib/use-now';

export function useActiveNav(): string {
  const { pathname } = useLocation();
  const match = navItems.find((item) =>
    item.match === 'exact' ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
  return match?.to ?? '/';
}

export function navLabel(path: string): string {
  return navItems.find((item) => item.to === path)?.label ?? 'یار';
}

export function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.match === 'exact'}
      aria-current={active ? 'page' : undefined}
      className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200 ${
        active ? 'bg-brand-soft text-brand' : 'text-ink-soft hover:bg-surface-2 hover:text-ink'
      }`}
    >
      <Icon size={17} aria-hidden className={active ? '' : 'text-ink-faint group-hover:text-ink-soft'} />
      {item.label}
    </NavLink>
  );
}

/** Desktop navigation column: brand, module links from the registry, and today's Jalali date. */
export function Sidebar() {
  const active = useActiveNav();
  const format = useFormatter();
  const now = useNow(30_000);

  return (
    <aside className="sticky top-0 hidden h-dvh w-[17rem] shrink-0 flex-col border-l border-line bg-surface/60 px-3 py-5 backdrop-blur lg:flex xl:w-[19rem]">
      <div className="flex items-center gap-3 px-2">
        <span className="grid size-10 place-items-center rounded-2xl bg-brand text-white shadow-[var(--shadow-soft)]">
          <CalendarRange size={19} aria-hidden />
        </span>
        <div>
          <p className="text-base font-extrabold leading-tight">یار</p>
          <p className="text-xs text-ink-faint">برنامه‌ریزی شخصی</p>
        </div>
      </div>

      <nav className="mt-7 flex flex-1 flex-col gap-1" aria-label="بخش‌ها">
        {navItems.map((item) => (
          <SidebarLink key={item.to} item={item} active={item.to === active} />
        ))}
      </nav>

      <div className="mt-4 rounded-2xl border border-line bg-surface px-3 py-3">
        <p className="text-xs text-ink-faint">امروز</p>
        <p className="mt-0.5 text-sm font-bold">{format.date(now, { withWeekday: true })}</p>
        <p className="num mt-1 text-xs text-ink-soft">{format.time(now)}</p>
      </div>
    </aside>
  );
}
