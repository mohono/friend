import { SPACE_LABELS, type Space } from '@friend/shared';

export function SpaceBadge({ space, size = 'md' }: { space: Space; size?: 'sm' | 'md' }) {
  const isWork = space === 'work';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${
        isWork ? 'bg-work-soft text-work' : 'bg-personal-soft text-personal'
      } ${size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}`}
    >
      <span className={`size-1.5 rounded-full ${isWork ? 'bg-work' : 'bg-personal'}`} aria-hidden />
      {SPACE_LABELS[space]}
    </span>
  );
}
