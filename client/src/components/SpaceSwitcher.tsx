import { SPACE_FILTER_LABELS, type SpaceFilter } from '@friend/shared';
import { Briefcase, Home, Layers } from 'lucide-react';
import { SegmentedControl, type SegmentOption } from './ui/SegmentedControl';
import { useApp } from '../app/providers/AppProvider';

const OPTIONS: SegmentOption<SpaceFilter>[] = [
  { value: 'all', label: SPACE_FILTER_LABELS.all, icon: Layers, hint: 'نمایش همه‌ی آیتم‌ها' },
  { value: 'work', label: SPACE_FILTER_LABELS.work, icon: Briefcase, hint: 'فقط آیتم‌های کاری' },
  { value: 'personal', label: SPACE_FILTER_LABELS.personal, icon: Home, hint: 'فقط آیتم‌های غیرکاری' },
];

/** Global switcher: choosing a space re-filters every module at once. */
export function SpaceSwitcher({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const { space, setSpace } = useApp();
  return <SegmentedControl options={OPTIONS} value={space} onChange={setSpace} ariaLabel="انتخاب فضا" size={size} />;
}
