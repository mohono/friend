import {
  JALALI_WEEKDAYS_SHORT,
  addJalaliDays,
  jalaliDateOfInstant,
  jalaliMonthGrid,
  jalaliStartOfDay,
  jalaliToInstant,
  todayJalali,
  type JalaliDate,
} from '@friend/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../app/providers/AppProvider';
import { useFormatter } from '../../lib/use-formatter';

export interface JalaliDatePickerProps {
  /** Selected instant, or null for "no date". Day-only picks land on the Tehran midnight. */
  value: number | null;
  hasTime?: boolean;
  /** Minutes past midnight, used when `hasTime` is on. */
  timeMinutes?: number;
  onChange: (instant: number | null, timeMinutes: number) => void;
  onTimeChange?: (minutes: number) => void;
  label?: string;
}

function sameDay(a: JalaliDate, b: JalaliDate): boolean {
  return a.jy === b.jy && a.jm === b.jm && a.jd === b.jd;
}

/**
 * A Jalali (Shamsi) picker: Saturday-first grid, Persian month names and digits. The app never
 * shows the native date input, because that would force a Gregorian calendar on the user.
 */
export function JalaliDatePicker({
  value,
  hasTime = false,
  timeMinutes = 0,
  onChange,
  onTimeChange,
  label = 'انتخاب تاریخ',
}: JalaliDatePickerProps) {
  const { settings } = useApp();
  const format = useFormatter();
  const today = todayJalali();
  const selected = value === null ? null : jalaliDateOfInstant(value);
  const [month, setMonth] = useState<{ jy: number; jm: number }>(() =>
    selected ? { jy: selected.jy, jm: selected.jm } : { jy: today.jy, jm: today.jm },
  );
  const rows = useMemo(() => jalaliMonthGrid(month.jy, month.jm), [month.jy, month.jm]);

  const pick = (day: JalaliDate) => {
    const instant = hasTime ? jalaliToInstant(day, { hour: Math.floor(timeMinutes / 60), minute: timeMinutes % 60 }) : jalaliStartOfDay(day);
    onChange(instant, timeMinutes);
  };

  const shift = (delta: number) => {
    setMonth((current) => {
      const total = current.jm - 1 + delta;
      return { jy: current.jy + Math.floor(total / 12), jm: ((total % 12) + 12) % 12 + 1 };
    });
  };

  return (
    <div className="rounded-2xl border border-line bg-surface p-3" role="group" aria-label={label}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shift(-1)}
          aria-label="ماه قبل"
          className="grid size-8 place-items-center rounded-lg text-ink-soft transition hover:bg-surface-2 active:scale-95"
        >
          <ChevronRight size={16} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => shift(1)}
          aria-label="ماه بعد"
          className="grid size-8 place-items-center rounded-lg text-ink-soft transition hover:bg-surface-2 active:scale-95"
        >
          <ChevronLeft size={16} aria-hidden />
        </button>
      </div>

      <p className="mb-2 text-center text-sm font-bold">{format.monthTitle(month.jy, month.jm)}</p>

      <div className="grid grid-cols-7 gap-1 text-center">
        {JALALI_WEEKDAYS_SHORT.map((name) => (
          <span key={name} className="pb-1 text-[11px] font-semibold text-ink-faint">
            {name}
          </span>
        ))}
        {rows.flat().map((day) => {
          const isSelected = selected ? sameDay(selected, day) : false;
          const isToday = sameDay(today, day);
          return (
            <button
              key={`${day.jy}-${day.jm}-${day.jd}`}
              type="button"
              onClick={() => pick(day)}
              aria-pressed={isSelected}
              aria-label={format.day(day)}
              className={`num grid aspect-square place-items-center rounded-xl text-[13px] font-semibold transition-all duration-150 ${
                isSelected
                  ? 'bg-brand text-white shadow-[var(--shadow-soft)]'
                  : day.inMonth
                    ? 'text-ink hover:bg-brand-soft active:scale-95'
                    : 'text-ink-faint/60 hover:bg-surface-2'
              } ${isToday && !isSelected ? 'ring-1 ring-brand/50' : ''}`}
            >
              {settings.digits === 'fa' ? format.number(day.jd) : day.jd}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={() => pick(today)}
          className="rounded-lg bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-soft transition hover:text-ink"
        >
          امروز
        </button>
        <button
          type="button"
          onClick={() => pick(addJalaliDays(today, 1))}
          className="rounded-lg bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-soft transition hover:text-ink"
        >
          فردا
        </button>
        {value !== null ? (
          <button
            type="button"
            onClick={() => onChange(null, timeMinutes)}
            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-ink-faint transition hover:text-urgent"
          >
            حذف تاریخ
          </button>
        ) : null}

        {onTimeChange ? (
          <label className="ms-auto flex items-center gap-2 text-xs text-ink-soft">
            <span className="whitespace-nowrap">ساعت</span>
            <input
              type="time"
              value={`${String(Math.floor(timeMinutes / 60)).padStart(2, '0')}:${String(timeMinutes % 60).padStart(2, '0')}`}
              onChange={(event) => {
                const [hour, minute] = event.target.value.split(':').map(Number);
                if (Number.isFinite(hour)) onTimeChange((hour || 0) * 60 + (minute || 0));
              }}
              className="num rounded-lg border border-line bg-surface px-2 py-1 text-xs font-semibold text-ink"
            />
          </label>
        ) : null}
      </div>
    </div>
  );
}
