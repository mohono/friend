import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  JALALI_WEEKDAYS_SHORT,
  jalaliDateOfInstant,
  jalaliMonthGrid,
  todayJalali,
  type Task,
} from '@friend/shared';
import { useFormatter } from '../../../lib/use-formatter';
import { useApp } from '../../../app/providers/AppProvider';

interface DayCell {
  jy: number;
  jm: number;
  jd: number;
  inMonth: boolean;
  key: string;
}

const dayKey = (date: { jy: number; jm: number; jd: number }) => `${date.jy}-${date.jm}-${date.jd}`;

/** Jalali month view: due dates land on the Shamsi day they belong to, never a Gregorian grid. */
export function TaskCalendar({ tasks, onOpen }: { tasks: Task[]; onOpen: (task: Task) => void }) {
  const format = useFormatter();
  const { settings } = useApp();
  const today = todayJalali();
  const [month, setMonth] = useState({ jy: today.jy, jm: today.jm });
  const [selected, setSelected] = useState<string>(dayKey(today));

  const rows = useMemo(() => jalaliMonthGrid(month.jy, month.jm), [month.jy, month.jm]);

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      if (task.dueAt === null) continue;
      const key = dayKey(jalaliDateOfInstant(task.dueAt));
      const list = map.get(key) ?? [];
      list.push(task);
      map.set(key, list);
    }
    return map;
  }, [tasks]);

  const shift = (delta: number) =>
    setMonth((current) => {
      const total = current.jm - 1 + delta;
      return { jy: current.jy + Math.floor(total / 12), jm: ((total % 12) + 12) % 12 + 1 };
    });

  const selectedTasks = byDay.get(selected) ?? [];

  return (
    <div className="flex flex-col gap-3">
      <div className="card p-3">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => shift(1)}
            aria-label="ماه بعد"
            className="grid size-8 place-items-center rounded-lg text-ink-soft transition hover:bg-surface-2 active:scale-95"
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <div className="text-center">
            <p className="text-sm font-bold">{format.monthTitle(month.jy, month.jm)}</p>
            <button
              type="button"
              onClick={() => {
                setMonth({ jy: today.jy, jm: today.jm });
                setSelected(dayKey(today));
              }}
              className="text-[11px] font-semibold text-brand"
            >
              برگشت به امروز
            </button>
          </div>
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label="ماه قبل"
            className="grid size-8 place-items-center rounded-lg text-ink-soft transition hover:bg-surface-2 active:scale-95"
          >
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {JALALI_WEEKDAYS_SHORT.map((name) => (
            <span key={name} className="pb-1 text-[11px] font-semibold text-ink-faint">
              {name}
            </span>
          ))}

          {rows.flat().map((cell) => {
            const key = dayKey(cell);
            const dayTasks = byDay.get(key) ?? [];
            const isSelected = key === selected;
            const isToday = key === dayKey(today);
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                aria-label={format.day(cell)}
                aria-pressed={isSelected}
                className={`flex min-h-14 flex-col items-center gap-1 rounded-xl border p-1 text-[12px] transition-all duration-200 ${
                  isSelected
                    ? 'border-brand bg-brand-soft'
                    : cell.inMonth
                      ? 'border-transparent hover:border-line hover:bg-surface-2'
                      : 'border-transparent opacity-45 hover:border-line'
                }`}
              >
                <span
                  className={`num grid size-6 place-items-center rounded-lg font-bold ${
                    isToday ? 'bg-brand text-white' : 'text-ink'
                  }`}
                >
                  {settings.digits === 'fa' ? format.number(cell.jd) : cell.jd}
                </span>
                <span className="flex flex-wrap justify-center gap-0.5">
                  {dayTasks.slice(0, 3).map((task) => (
                    <span
                      key={task.id}
                      className={`size-1.5 rounded-full ${
                        task.status === 'done' ? 'bg-good' : task.space === 'work' ? 'bg-work' : 'bg-personal'
                      }`}
                      title={task.title}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="px-1 text-xs font-bold text-ink-faint">
          {format.day(fromKey(selected))} · {format.number(selectedTasks.length)} تسک
        </h3>
        {selectedTasks.length === 0 ? (
          <p className="card px-4 py-6 text-center text-sm text-ink-faint">این روز خالی است.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {selectedTasks.map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => onOpen(task)}
                  className="card flex w-full items-center gap-3 px-3 py-2.5 text-start transition hover:shadow-[var(--shadow-lift)]"
                >
                  <span className={`size-2 shrink-0 rounded-full ${task.space === 'work' ? 'bg-work' : 'bg-personal'}`} aria-hidden />
                  <span className={`flex-1 text-sm font-semibold ${task.status === 'done' ? 'line-through opacity-70' : ''}`}>
                    {task.title}
                  </span>
                  {task.hasDueTime && task.dueAt ? <span className="num text-xs text-ink-faint">{format.time(task.dueAt)}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function fromKey(key: string) {
  const [jy, jm, jd] = key.split('-').map(Number);
  return { jy: jy ?? 1400, jm: jm ?? 1, jd: jd ?? 1 };
}
