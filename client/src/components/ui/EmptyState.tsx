import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center animate-[var(--animate-fade)]">
      <span className="grid size-12 place-items-center rounded-2xl bg-surface-2 text-ink-faint" aria-hidden>
        <Icon size={20} />
      </span>
      <p className="font-semibold">{title}</p>
      {description ? <p className="max-w-xs text-sm text-ink-soft">{description}</p> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
