import {
  d2j,
  isLeapJalaaliYear,
  j2d,
  jalaaliMonthLength,
  toGregorian,
  toJalaali,
} from 'jalaali-js';
import { wallClockOf, wallToUtc } from './timezone.js';
import type { EpochMs } from '../types/common.js';

export interface JalaliDate {
  /** Jalali (Shamsi) year, e.g. 1405 */
  jy: number;
  /** 1-12, 1 = Farvardin */
  jm: number;
  /** 1-31 */
  jd: number;
}

export interface JalaliDateTime extends JalaliDate {
  hour: number;
  minute: number;
}

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

/** Two-letter forms for month cells and dense charts. */
export const JALALI_MONTHS_SHORT = ['فرو', 'ارد', 'خرد', 'تیر', 'مرد', 'شهر', 'مهر', 'آبا', 'آذر', 'دی', 'بهم', 'اسف'] as const;

/** Index 0 is Saturday, matching the Iranian week. */
export const JALALI_WEEKDAYS = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
] as const;

export const JALALI_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

export type JalaliWeekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export function gregorianToJalali(gy: number, gm: number, gd: number): JalaliDate {
  return toJalaali(gy, gm, gd);
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  return toGregorian(jy, jm, jd);
}

export function jalaliDaysInMonth(jy: number, jm: number): number {
  if (jm < 1 || jm > 12) return 0;
  return jalaaliMonthLength(jy, jm);
}

export function isJalaliLeapYear(jy: number): boolean {
  return isLeapJalaaliYear(jy);
}

/** Ordinal day number, used for day arithmetic and diffs. Two dates are comparable by it. */
export function jalaliToEpochDay(jy: number, jm: number, jd: number): number {
  return j2d(jy, jm, jd);
}

export function jalaliDayDiff(a: JalaliDate, b: JalaliDate): number {
  return jalaliToEpochDay(a.jy, a.jm, a.jd) - jalaliToEpochDay(b.jy, b.jm, b.jd);
}

export function addJalaliDays(date: JalaliDate, days: number): JalaliDate {
  return d2j(jalaliToEpochDay(date.jy, date.jm, date.jd) + days);
}

/** Adding months clamps to the last day of the target month (31 تیر + ۱ ماه = ۳۰ مرداد). */
export function addJalaliMonths(date: JalaliDate, months: number): JalaliDate {
  const total = (date.jm - 1) + months;
  const jy = date.jy + Math.floor(total / 12);
  const jm = mod(total, 12) + 1;
  const jd = Math.min(date.jd, jalaliDaysInMonth(jy, jm));
  return { jy, jm, jd };
}

function mod(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}

/** 0 = Saturday … 6 = Friday, the Iranian week order. */
export function jalaliWeekday(date: JalaliDate): JalaliWeekday {
  const g = jalaliToGregorian(date.jy, date.jm, date.jd);
  const daysSinceEpoch = Math.floor(Date.UTC(g.gy, g.gm - 1, g.gd) / 86_400_000);
  // 1970-01-01 was a Thursday, i.e. index 5 of a Saturday-first week.
  return mod(daysSinceEpoch + 5, 7) as JalaliWeekday;
}

export function jalaliDateOfInstant(instantMs: EpochMs, timeZone?: string): JalaliDate {
  const wall = wallClockOf(instantMs, timeZone);
  return gregorianToJalali(wall.year, wall.month, wall.day);
}

/** UTC instant of midnight starting the given Jalali day. */
export function jalaliStartOfDay(date: JalaliDate, timeZone?: string): EpochMs {
  return jalaliToInstant(date, { hour: 0, minute: 0 }, timeZone);
}


/** UTC instant of the given civil time on a Jalali date. Missing time parts mean midnight. */
export function jalaliToInstant(
  date: JalaliDate,
  time: { hour?: number; minute?: number; second?: number } = {},
  timeZone?: string,
): EpochMs {
  const g = jalaliToGregorian(date.jy, date.jm, date.jd);
  return wallToUtc({
    year: g.gy,
    month: g.gm,
    day: g.gd,
    hour: time.hour ?? 0,
    minute: time.minute ?? 0,
    second: time.second ?? 0,
  });
}

export function todayJalali(nowMs: EpochMs = Date.now(), timeZone?: string): JalaliDate {
  return jalaliDateOfInstant(nowMs, timeZone);
}
