import { NavLink, useLocation } from 'react-router-dom';
import { navItems } from '../../modules/registry';

const MAX_TABS = 5;

/** Mobile navigation. `primary: false` items (like settings) stay reachable from the top bar. */
export function BottomTabs() {
  const { pathname } = useLocation();
  const items = navItems.filter((item) => item.primary !== false).slice(0, MAX_TABS);

  return (
    <nav
      aria-label="بخش‌های اصلی"
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/92 px-2 pt-1.5 backdrop-blur-md lg:hidden"
    >
      <ul className="flex items-stretch justify-between">
        {items.map((item) => {
          const active = item.match === 'exact' ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);
          const Icon = item.icon;
          return (
            <li key={item.to} className="flex-1">
              <NavLink
                to={item.to}
                end={item.match === 'exact'}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition-colors duration-200 ${
                  active ? 'text-brand' : 'text-ink-faint'
                }`}
              >
                <span
                  className={`grid size-8 place-items-center rounded-xl transition-all duration-200 ${
                    active ? 'bg-brand-soft' : ''
                  }`}
                >
                  <Icon size={18} aria-hidden />
                </span>
                {item.label}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
