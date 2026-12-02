import { JALALI_WEEKDAYS_SHORT, jalaliDateOfInstant, jalaliWeekday } from '@friend/shared';
import { useFormatter } from '../lib/use-formatter';

export interface ChartBar {
  from: number;
  label: string;
  workMs: number;
  personalMs: number;
  tasksCompleted: number;
}

/**
 * A stacked day chart in plain SVG. Nothing is drawn outside the day it belongs to, and the scale
 * is the busiest day, so a week of small numbers still reads as small.
 */
export function TimeBarChart({ bars, height = 150 }: { bars: ChartBar[]; height?: number }) {
  const format = useFormatter();
  const max = Math.max(60 * 60_000, ...bars.map((bar) => bar.workMs + bar.personalMs));
  const columnWidth = 100 / Math.max(1, bars.length);

  return (
    <div>
      <div className="flex items-end gap-1" style={{ height }} role="img" aria-label="نمودار زمان هر روز">
        {bars.map((bar) => {
          const total = bar.workMs + bar.personalMs;
          const share = (value: number) => (total === 0 ? 0 : (value / Math.max(1, max)) * 100);
          return (
            <div
              key={bar.from}
              className="flex h-full flex-1 flex-col justify-end gap-0.5"
              title={`${format.date(bar.from, { withYear: false })} · ${format.duration(total)}`}
            >
              <span className="w-full rounded-t-md bg-personal transition-all duration-500" style={{ height: `${share(bar.personalMs)}%` }} />
              <span className="w-full rounded-t-md bg-work transition-all duration-500" style={{ height: `${share(bar.workMs)}%` }} />
              {total === 0 ? <span className="h-0.5 w-full rounded bg-line" /> : null}
              <span className={`num mt-1 text-center text-[10px] ${bar.tasksCompleted ? 'font-bold text-good' : 'text-transparent'}`}>
                {format.number(bar.tasksCompleted)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-1 flex gap-1">
        {bars.map((bar) => {
          const day = jalaliDateOfInstant(bar.from);
          return (
            <span
              key={bar.from}
              className={`flex-1 text-center text-[10px] ${
                jalaliWeekday(day) === 6 ? 'text-ink-faint/70' : 'text-ink-faint'
              }`}
            >
              {JALALI_WEEKDAYS_SHORT[jalaliWeekday(day)]}
            </span>
          );
        })}
      </div>
    </div>
  );
}
