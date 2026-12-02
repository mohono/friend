import { RotateCcw, ServerCrash } from 'lucide-react';

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-10 text-center" role="alert">
      <span className="grid size-12 place-items-center rounded-2xl bg-urgent/10 text-urgent" aria-hidden>
        <ServerCrash size={20} />
      </span>
      <p className="font-semibold">چیزی درست نشد</p>
      <p className="max-w-xs text-sm text-ink-soft">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold transition hover:bg-surface-2 active:scale-[0.98]"
        >
          <RotateCcw size={15} aria-hidden />
          تلاش دوباره
        </button>
      ) : null}
    </div>
  );
}
