import { addJalaliMonths, gregorianToJalali, jalaliToGregorian, jalaliWeekday, addJalaliDays } from '../jalali/convert.js';
import type { JalaliDate } from '../jalali/convert.js';
import { APP_TIME_ZONE, wallClockOf, wallToUtc } from '../jalali/timezone.js';
import type { EpochMs } from '../types/common.js';
import { applyDigitStyle } from '../digits/index.js';
import type { DigitStyle } from '../types/settings.js';

export const RECURRENCE_RULES = ['none', 'daily', 'weekly', 'monthly', 'custom'] as const;
export type RecurrenceRule = (typeof RECURRENCE_RULES)[number];

export const RECURRENCE_UNITS = ['day', 'week', 'month'] as const;
export type RecurrenceUnit = (typeof RECURRENCE_UNITS)[number];

export const RECURRENCE_UNIT_LABELS: Record<RecurrenceUnit, string> = {
  day: 'روز',
  week: 'هفته',
  month: 'ماه',
};

export interface RecurrenceConfig {
  rule: RecurrenceRule;
  /** Multiplier for `custom` (and honoured by `daily`/`weekly`/`monthly` too). Defaults to 1. */
  interval?: number | null;
  unit?: RecurrenceUnit | null;
  /** Weekday indexes, 0 = Saturday. Only used by `weekly`. */
  weekdays?: number[] | null;
}

export interface RecurrenceOptions {
  timeZone?: string;
  /** Occurrences are computed on civil days so a time-of-day stays stable across the jump. */
  keepTime?: boolean;
}

interface CivilInstant {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function civilOf(instantMs: EpochMs, timeZone: string): CivilInstant {
  const wall = wallClockOf(instantMs, timeZone);
  return { year: wall.year, month: wall.month, day: wall.day, hour: wall.hour, minute: wall.minute };
}

/** Adds whole calendar days in the target timezone, preserving the wall-clock time. */
export function addCivilDays(instantMs: EpochMs, days: number, timeZone: string = APP_TIME_ZONE): EpochMs {
  const civil = civilOf(instantMs, timeZone);
  return wallToUtc({ ...civil, day: civil.day + days }, timeZone);
}

/** Adds Jalali months, clamping to the last day of shorter months. */
export function addJalaliMonthsToInstant(
  instantMs: EpochMs,
  months: number,
  timeZone: string = APP_TIME_ZONE,
): EpochMs {
  const civil = civilOf(instantMs, timeZone);
  const jalali = gregorianToJalali(civil.year, civil.month, civil.day);
  const shifted = addJalaliMonths(jalali, months);
  const g = jalaliToGregorian(shifted.jy, shifted.jm, shifted.jd);
  return wallToUtc({ ...civil, year: g.gy, month: g.gm, day: g.gd }, timeZone);
}

export function isRecurring(config: RecurrenceConfig | null | undefined): boolean {
  return !!config && config.rule !== 'none';
}

/**
 * The instant a recurring task should be rescheduled to after being completed.
 * Returns null for non-recurring configs, and always returns a strictly later day than `fromMs`.
 */
export function nextOccurrenceMs(
  fromMs: EpochMs | null,
  config: RecurrenceConfig | null | undefined,
  options: RecurrenceOptions = {},
): EpochMs | null {
  if (!config || config.rule === 'none') return null;
  const timeZone = options.timeZone ?? APP_TIME_ZONE;
  const base = fromMs ?? Date.now();
  const interval = Math.max(1, Math.floor(config.interval ?? 1));

  switch (config.rule) {
    case 'daily':
      return addCivilDays(base, interval, timeZone);
    case 'weekly':
      return nextWeeklyOccurrence(base, config.weekdays ?? [], interval, timeZone);
    case 'monthly':
      return addJalaliMonthsToInstant(base, interval, timeZone);
    case 'custom':
      return nextCustomOccurrence(base, interval, config.unit ?? 'day', timeZone);
    default:
      return null;
  }
}

function nextCustomOccurrence(base: EpochMs, interval: number, unit: RecurrenceUnit, timeZone: string): EpochMs {
  if (unit === 'month') return addJalaliMonthsToInstant(base, interval, timeZone);
  if (unit === 'week') return addCivilDays(base, interval * 7, timeZone);
  return addCivilDays(base, interval, timeZone);
}

function nextWeeklyOccurrence(base: EpochMs, weekdays: number[], interval: number, timeZone: string): EpochMs {
  const clean = [...new Set(weekdays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort();
  if (clean.length === 0) return addCivilDays(base, 7 * interval, timeZone);

  const jalali = toJalaliOfInstant(base, timeZone);
  for (let offset = 1; offset <= 14; offset += 1) {
    const candidate = addJalaliDays(jalali, offset);
    if (!clean.includes(jalaliWeekday(candidate))) continue;
    const civil = civilOf(base, timeZone);
    const g = jalaliToGregorian(candidate.jy, candidate.jm, candidate.jd);
    return wallToUtc({ ...civil, year: g.gy, month: g.gm, day: g.gd }, timeZone);
  }
  return addCivilDays(base, 7, timeZone);
}

function toJalaliOfInstant(instantMs: EpochMs, timeZone: string): JalaliDate {
  const civil = civilOf(instantMs, timeZone);
  return gregorianToJalali(civil.year, civil.month, civil.day);
}

/** Persian description shown on task cards, e.g. «هر ۲ هفته». */
export function describeRecurrence(
  config: RecurrenceConfig | null | undefined,
  digits: DigitStyle = 'fa',
): string | null {
  if (!config || config.rule === 'none') return null;
  const interval = Math.max(1, Math.floor(config.interval ?? 1));
  const step = interval === 1 ? 'هر' : `هر ${applyDigitStyle(interval, digits)}`;

  const dayNames = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];
  switch (config.rule) {
    case 'daily':
      return `${step} روز`;
    case 'weekly': {
      const days = (config.weekdays ?? []).slice(0, 3).map((day) => dayNames[day]).filter(Boolean);
      const suffix = days.length > 0 ? ` (${days.join('، ')})` : '';
      return `${step} هفته${suffix}`;
    }
    case 'monthly':
      return `${step} ماه`;
    case 'custom': {
      const unit = RECURRENCE_UNIT_LABELS[config.unit ?? 'day'];
      return `${step} ${unit}`;
    }
    default:
      return null;
  }
}

export function normalizeRecurrence(config: RecurrenceConfig | null | undefined): RecurrenceConfig | null {
  if (!config || config.rule === 'none') return null;
  const interval = Math.max(1, Math.floor(config.interval ?? 1));
  if (config.rule === 'custom') {
    return { rule: 'custom', interval, unit: config.unit ?? 'day', weekdays: null };
  }
  if (config.rule === 'weekly') {
    return { rule: 'weekly', interval: 1, unit: 'week', weekdays: config.weekdays ?? null };
  }
  return { rule: config.rule, interval: 1, unit: config.rule === 'daily' ? 'day' : 'month', weekdays: null };
}
