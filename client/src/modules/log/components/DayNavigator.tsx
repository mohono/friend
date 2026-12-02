import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { addJalaliDays, jalaliDateOfInstant, jalaliStartOfDay, todayJalali, type JalaliDate } from '@friend/shared';
import { JalaliDatePicker } from '../../../components/jalali/JalaliDatePicker';
import { Sheet } from '../../../components/ui/Sheet';
import { useFormatter } from '../../../lib/use-formatter';

/** Previous / next day plus a jump-to-date picker. All ranges stay Tehran-anchored epoch values. */
export function DayNavigator({
  day,
  onChange,
}: {
  day: JalaliDate;
  onChange: (day: JalaliDate) => void;
}) {
  const format = useFormatter();
  const [picking, setPicking] = useState(false);
  const today = todayJalali();
  const isToday = day.jy === today.jy && day.jm === today.jm && day.jd === today.jd;

  return (
    <>
      <div className="card flex items-center gap-1 px-2 py-1.5">
        <button
          type="button"
          onClick={() => onChange(addJalaliDays(day, -1))}
          aria-label="روز قبل"
          className="grid size-9 place-items-center rounded-xl text-ink-soft transition hover:bg-surface-2 active:scale-95"
        >
          <ChevronRight size={17} aria-hidden />
        </button>

        <button
          type="button"
          onClick={() => setPicking(true)}
          className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-2 py-1.5 text-sm font-bold transition hover:bg-surface-2"
        >
          <CalendarDays size={15} className="text-brand" aria-hidden />
          <span className="truncate">{format.day(day, { withWeekday: true })}</span>
        </button>

        <button
          type="button"
          onClick={() => onChange(addJalaliDays(day, 1))}
          aria-label="روز بعد"
          className="grid size-9 place-items-center rounded-xl text-ink-soft transition hover:bg-surface-2 active:scale-95"
        >
          <ChevronLeft size={17} aria-hidden />
        </button>

        {!isToday ? (
          <button
            type="button"
            onClick={() => onChange(today)}
            className="rounded-xl bg-brand-soft px-2.5 py-1.5 text-xs font-bold text-brand transition hover:opacity-90"
          >
            امروز
          </button>
        ) : null}
      </div>

      <Sheet open={picking} onClose={() => setPicking(false)} title="انتخاب روز">
        <JalaliDatePicker
          value={jalaliStartOfDay(day)}
          onChange={(instant) => {
            if (instant === null) return;
            onChange(jalaliDateOfInstant(instant));
            setPicking(false);
          }}
        />
        <p className="mt-3 text-center text-[11px] text-ink-faint">هفته از شنبه شروع می‌شود.</p>
      </Sheet>
    </>
  );
}
