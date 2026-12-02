import type { InstantRange } from '../types/common.js';
import type { DigitStyle } from '../types/settings.js';
import { applyDigitStyle } from '../digits/index.js';
import type { JalaliDate, JalaliWeekday } from './convert.js';
import {
  addJalaliDays,
  jalaliDaysInMonth,
  jalaliStartOfDay,
  jalaliToEpochDay,
  jalaliWeekday,
  todayJalali,
} from './convert.js';

export interface JalaliWeekBounds {
  /** Saturday of that week. */
  start: JalaliDate;
  /** Friday of that week. */
  end: JalaliDate;
  weekday: JalaliWeekday;
}

/** Half-open UTC instant range covering one Jalali day as observed in Asia/Tehran. */
export function dayRange(date: JalaliDate, timeZone?: string): InstantRange {
  return {
    start: jalaliStartOfDay(date, timeZone),
    end: jalaliStartOfDay(addJalaliDays(date, 1), timeZone),
  };
}

export function weekOf(date: JalaliDate): JalaliWeekBounds {
  const weekday = jalaliWeekday(date);
  return {
    start: addJalaliDays(date, -weekday),
    end: addJalaliDays(date, 6 - weekday),
    weekday,
  };
}

/** Saturday 00:00 through the following Saturday 00:00, Tehran-anchored. */
export function weekRange(date: JalaliDate, timeZone?: string): InstantRange {
  const { start } = weekOf(date);
  return {
    start: jalaliStartOfDay(start, timeZone),
    end: jalaliStartOfDay(addJalaliDays(start, 7), timeZone),
  };
}

export function currentWeekRange(nowMs: number = Date.now(), timeZone?: string): InstantRange {
  return weekRange(todayJalali(nowMs, timeZone), timeZone);
}

export interface GridDay extends JalaliDate {
  inMonth: boolean;
  weekday: JalaliWeekday;
}

/**
 * Month matrix for the calendar view. Rows are Saturday-first weeks, so the grid pads into the
 * neighbouring months instead of cutting a week in half.
 */
export function jalaliMonthGrid(jy: number, jm: number): GridDay[][] {
  const first: JalaliDate = { jy, jm, jd: 1 };
  const monthLength = jalaliDaysInMonth(jy, jm);
  const lead = jalaliWeekday(first);
  const cellCount = Math.ceil((lead + monthLength) / 7) * 7;

  const cells: GridDay[] = [];
  for (let index = 0; index < cellCount; index += 1) {
    const day = addJalaliDays(first, index - lead);
    cells.push({ ...day, inMonth: day.jy === jy && day.jm === jm, weekday: jalaliWeekday(day) });
  }

  const rows: GridDay[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    rows.push(cells.slice(index, index + 7));
  }
  return rows;
}

export function isTodayJalali(date: JalaliDate, nowMs: number = Date.now(), timeZone?: string): boolean {
  const today = todayJalali(nowMs, timeZone);
  return today.jy === date.jy && today.jm === date.jm && today.jd === date.jd;
}

/** Signed day distance, positive when `date` is after `reference`. */
export function jalaliDaysBetween(date: JalaliDate, reference: JalaliDate): number {
  return jalaliToEpochDay(date.jy, date.jm, date.jd) - jalaliToEpochDay(reference.jy, reference.jm, reference.jd);
}

/** Friendly relative label for a day, used by task due dates and log headers. */
export function relativeDayLabel(
  date: JalaliDate,
  options: { nowMs?: number; timeZone?: string; digits?: DigitStyle } = {},
): string {
  const digits = options.digits ?? 'fa';
  const diff = jalaliDaysBetween(date, todayJalali(options.nowMs ?? Date.now(), options.timeZone));
  if (diff === 0) return 'امروز';
  if (diff === 1) return 'فردا';
  if (diff === -1) return 'دیروز';
  if (diff === 2) return 'پس‌فردا';
  if (diff === -2) return 'پریروز';
  if (diff > 1) return `${applyDigitStyle(diff, digits)} روز دیگر`;
  return `${applyDigitStyle(Math.abs(diff), digits)} روز پیش`;
}
