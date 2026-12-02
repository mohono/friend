import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <section className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-surface-2 text-ink-faint" aria-hidden>
        <Compass size={24} />
      </span>
      <h2 className="text-lg font-bold">صفحه‌ای که دنبال آن بودید پیدا نشد</h2>
      <Link to="/" className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90">
        برگشت به امروز
      </Link>
    </section>
  );
}
