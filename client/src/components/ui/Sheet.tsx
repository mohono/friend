import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

/** Bottom sheet on phones, centered dialog on larger screens. Escape and backdrop close it. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/35 p-0 backdrop-blur-[2px] md:items-center md:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(event) => event.stopPropagation()}
            initial={{ y: 40, opacity: 0, scale: 0.99 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 340, damping: 32 }}
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-line bg-bg shadow-[var(--shadow-lift)] md:max-w-xl md:rounded-3xl"
          >
            <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <h2 className="truncate text-[15px] font-bold">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن"
                className="grid size-8 place-items-center rounded-lg text-ink-faint transition hover:bg-surface-2 hover:text-ink"
              >
                <X size={16} aria-hidden />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>

            {footer ? <footer className="border-t border-line px-4 py-3 safe-bottom">{footer}</footer> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
