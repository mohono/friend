import type { LucideIcon } from 'lucide-react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  hint?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  className = '',
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const pad = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm';
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-0.5 rounded-xl border border-line bg-surface-2 p-0.5 ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            title={option.hint ?? option.label}
            onClick={() => onChange(option.value)}
            className={`flex items-center gap-1.5 rounded-[0.7rem] ${pad} font-semibold transition-all duration-200 ${
              active
                ? 'bg-surface text-ink shadow-[0_1px_3px_rgb(0_0_0/0.08)]'
                : 'text-ink-faint hover:text-ink-soft'
            }`}
          >
            {Icon ? <Icon size={size === 'sm' ? 13 : 15} aria-hidden className={active ? 'text-brand' : ''} /> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
