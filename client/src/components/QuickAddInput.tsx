import { CornerDownLeft } from 'lucide-react';
import { useId, useState } from 'react';
import { jalaliDayDiff, parseQuickAdd, todayJalali, type Project, type Space } from '@friend/shared';
import { SegmentedControl, type SegmentOption } from './ui/SegmentedControl';
import { useApp } from '../app/providers/AppProvider';
import { resolveQuickAdd, useQuickAdd, type QuickTaskDate } from '../lib/use-quick-add';
import { useFormatter } from '../lib/use-formatter';
import { useNow } from '../lib/use-now';

const KINDS: SegmentOption<'auto' | 'task' | 'log' | 'note'>[] = [
  { value: 'auto', label: 'خودکار' },
  { value: 'task', label: 'تسک' },
  { value: 'log', label: 'گزارش' },
  { value: 'note', label: 'یادداشت' },
];

const TASK_DATES: SegmentOption<QuickTaskDate>[] = [
  { value: 'today', label: 'امروز' },
  { value: 'tomorrow', label: 'فردا' },
  { value: 'none', label: 'بدون تاریخ' },
];

const SPACES: SegmentOption<Space>[] = [
  { value: 'work', label: 'کاری' },
  { value: 'personal', label: 'غیرکاری' },
];

/** The one input that reaches every module. Enter writes, Esc closes (handled by the caller). */
export function QuickAddInput({
  onDone,
  autoFocus = true,
  taskOnly = false,
  defaultTaskDate = 'today',
  project,
}: {
  onDone?: () => void;
  autoFocus?: boolean;
  taskOnly?: boolean;
  defaultTaskDate?: QuickTaskDate;
  project?: Project;
}) {
  const { settings, space } = useApp();
  const now = useNow(30_000);
  const format = useFormatter();
  const hintId = useId();
  const quickAdd = useQuickAdd();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<'auto' | 'task' | 'log' | 'note'>('auto');
  const [selectedSpace, setSelectedSpace] = useState<Space>();
  const [selectedDate, setSelectedDate] = useState<QuickTaskDate>();

  const selectedKind = taskOnly ? 'task' : kind;
  const parsed = parseQuickAdd(text, now, selectedKind === 'auto' ? undefined : selectedKind);
  const taskDate = selectedDate ?? defaultTaskDate;
  const draft = resolveQuickAdd(parsed, {
    space: project?.space ?? selectedSpace ?? parsed.space ?? (space === 'all' ? settings.lastUsedSpace ?? settings.defaultSpace : space),
    taskDate,
  }, now);

  const dayOffset = draft.dueDate ? jalaliDayDiff(draft.dueDate, todayJalali(now)) : null;
  const dateLabel = !draft.dueDate ? 'بدون تاریخ'
    : dayOffset === 0 ? 'امروز'
    : dayOffset === 1 ? 'فردا'
    : format.day(draft.dueDate, { withYear: true });
  const typeLabel = draft.kind === 'log' && draft.durationMinutes
    ? `گزارش ${format.number(draft.durationMinutes)} دقیقه‌ای`
    : KINDS.find((option) => option.value === draft.kind)?.label;
  const hint = [
    typeLabel,
    draft.kind === 'task' ? dateLabel : draft.kind === 'log' ? 'امروز' : null,
    SPACES.find((option) => option.value === draft.space)?.label,
    project?.name,
    draft.tagNames.map((tag) => `#${tag}`).join(' '),
  ].filter(Boolean).join(' · ');

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft.text || quickAdd.isPending) return;
        quickAdd.mutate({ draft, projectId: project?.id }, {
          onSuccess: () => {
            setText('');
            setSelectedDate(undefined);
            onDone?.();
          },
        });
      }}
      className={`flex min-w-0 flex-col gap-2.5 ${taskOnly ? 'card p-3' : ''}`}
      aria-busy={quickAdd.isPending}
    >
      <input
        autoFocus={autoFocus}
        value={text}
        readOnly={quickAdd.isPending}
        onChange={(event) => setText(event.target.value)}
        placeholder={taskOnly ? 'یک تسک جدید… مثلاً «مرور ایمیل فردا»' : 'یک خط بنویسید… مثلاً «مرور ایمیل فردا #کاری»'}
        aria-label={taskOnly ? 'تسک جدید' : 'ثبت سریع'}
        aria-describedby={draft.text ? hintId : undefined}
        className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] outline-none transition focus:border-brand placeholder:text-ink-faint"
      />

      {draft.text ? (
        <p id={hintId} className="num flex items-center gap-1.5 px-1 text-[11px] font-semibold text-ink-soft">
          <CornerDownLeft size={12} aria-hidden />
          {hint}
        </p>
      ) : null}

      <fieldset disabled={quickAdd.isPending} className="flex min-w-0 flex-wrap items-center gap-2">
        {!taskOnly && <SegmentedControl options={KINDS} value={kind} onChange={setKind} ariaLabel="نوع ثبت" size="sm" />}
        {draft.kind === 'task' && (parsed.dueDate ? (
          <span className="rounded-xl bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">
            سررسید: {dateLabel}
          </span>
        ) : (
          <SegmentedControl options={TASK_DATES} value={taskDate} onChange={setSelectedDate} ariaLabel="سررسید تسک" size="sm" />
        ))}
        {!project && <SegmentedControl options={SPACES} value={draft.space} onChange={setSelectedSpace} ariaLabel="فضا" size="sm" />}
        <button
          type="submit"
          disabled={!draft.text || quickAdd.isPending}
          className="ms-auto rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white transition enabled:hover:opacity-90 enabled:active:scale-95 disabled:opacity-40"
        >
          {quickAdd.isPending ? 'در حال ثبت…' : taskOnly ? 'افزودن' : 'ثبت'}
        </button>
      </fieldset>
    </form>
  );
}
