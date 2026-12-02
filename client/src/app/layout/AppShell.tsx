import { WifiOff } from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { BottomTabs } from './BottomTabs';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { GlobalQuickAdd } from '../quick-add/GlobalQuickAdd';
import { useApp } from '../providers/AppProvider';

/** Responsive frame: sidebar on desktop, top bar plus bottom tabs on phones and tablets. */
export function AppShell() {
  const { loadError } = useApp();

  return (
    <div className="flex min-h-dvh bg-bg text-ink">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        {loadError ? (
          <p
            className="mx-auto mt-3 flex w-full max-w-5xl items-center gap-2 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-xs font-semibold text-warn md:px-6"
            role="alert"
          >
            <WifiOff size={14} aria-hidden />
            {loadError}
          </p>
        ) : null}
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-4 md:px-6 lg:pb-10">
          <Outlet />
        </main>
        <BottomTabs />
      </div>
      <GlobalQuickAdd />
    </div>
  );
}
