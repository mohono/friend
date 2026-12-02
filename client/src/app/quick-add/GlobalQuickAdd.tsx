import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { QuickAddInput } from '../../components/QuickAddInput';
import { Sheet } from '../../components/ui/Sheet';

/**
 * The habit-building affordance: a floating button on a phone and Ctrl/Cmd+K on a keyboard, so
 * logging something is never more than one keystroke away from any screen.
 */
export function GlobalQuickAdd() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  return (
    <>
      {/* Desktop trigger, so the shortcut is discoverable. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink-soft transition hover:border-brand hover:text-brand md:inline-flex"
      >
        <Zap size={14} aria-hidden />
        ثبت سریع
        <kbd className="num rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-bold text-ink-faint">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>

      {/* Mobile floating action button, clear of the tab bar. */}
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="ثبت سریع"
        whileTap={{ scale: 0.92 }}
        className="fixed bottom-24 end-4 z-30 grid size-14 place-items-center rounded-2xl bg-brand text-white shadow-[var(--shadow-lift)] transition md:hidden"
      >
        <Plus size={24} aria-hidden />
      </motion.button>

      <AnimatePresence>
        {open ? (
          <Sheet open onClose={() => setOpen(false)} title="ثبت سریع">
            <QuickAddInput onDone={() => setOpen(false)} />
            <p className="mt-4 text-[11px] leading-relaxed text-ink-faint">
              تسک‌ها پیش‌فرض برای امروز ثبت می‌شوند. برای تغییر سررسید، «فردا»، نام روز یا تاریخ شمسی
              بنویسید. در حالت خودکار، «۳۰ دقیقه» گزارش می‌سازد و «یادداشت:» یک یادداشت.
            </p>
          </Sheet>
        ) : null}
      </AnimatePresence>
    </>
  );
}
