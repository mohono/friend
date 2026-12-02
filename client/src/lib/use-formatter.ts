import {
  applyDigitStyle,
  formatClock,
  formatDateRangeLabel,
  formatDuration,
  formatDurationShort,
  formatJalaliDate,
  formatJalaliDateTime,
  formatJalaliDay,
  formatJalaliNumeric,
  formatMinutes,
  formatMonthTitle,
  formatTime,
  formatTimeRange,
  jalaliDateOfInstant,
  relativeDayLabel,
  type DayFormatOptions,
  type InstantRange,
  type JalaliDate,
} from '@friend/shared';
import { useMemo } from 'react';
import { useApp } from '../app/providers/AppProvider';

export interface Formatter {
  digits: 'fa' | 'en';
  number: (value: number | string) => string;
  time: (ms: number) => string;
  clock: (hour: number, minute: number) => string;
  timeRange: (start: number, end: number) => string;
  date: (ms: number, options?: DayFormatOptions) => string;
  day: (date: JalaliDate, options?: DayFormatOptions) => string;
  numericDay: (date: JalaliDate) => string;
  dateTime: (ms: number) => string;
  instantOf: (ms: number) => JalaliDate;
  relative: (date: JalaliDate) => string;
  duration: (ms: number) => string;
  durationShort: (ms: number) => string;
  minutes: (minutes: number) => string;
  monthTitle: (jy: number, jm: number) => string;
  range: (range: InstantRange) => string;
}

/**
 * Every date, time and number the UI shows goes through this hook, so the digit-style setting is
 * applied in exactly one place and a component cannot accidentally render a Gregorian date.
 */
export function useFormatter(): Formatter {
  const { settings } = useApp();
  const digits = settings.digits;

  return useMemo<Formatter>(
    () => ({
      digits,
      number: (value) => applyDigitStyle(value, digits),
      time: (ms) => formatTime(ms, { digits }),
      clock: (hour, minute) => formatClock(hour, minute, { digits }),
      timeRange: (start, end) => formatTimeRange(start, end, { digits }),
      date: (ms, options) => formatJalaliDate(ms, { digits, ...options }),
      day: (date, options) => formatJalaliDay(date, { digits, ...options }),
      numericDay: (date) => formatJalaliNumeric(date, { digits }),
      dateTime: (ms) => formatJalaliDateTime(ms, { digits }),
      instantOf: (ms) => jalaliDateOfInstant(ms),
      relative: (date) => relativeDayLabel(date, { digits }),
      duration: (ms) => formatDuration(ms, { digits }),
      durationShort: (ms) => formatDurationShort(ms, { digits }),
      minutes: (minutes) => formatMinutes(minutes, { digits }),
      monthTitle: (jy, jm) => formatMonthTitle(jy, jm, { digits }),
      range: (range) => formatDateRangeLabel(range, { digits }),
    }),
    [digits],
  );
}
