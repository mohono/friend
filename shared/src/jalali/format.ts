import type { JalaliDate } from './convert.js';
import { JALALI_MONTHS, JALALI_MONTHS_SHORT, JALALI_WEEKDAYS, jalaliDateOfInstant, jalaliWeekday } from './convert.js';
import { wallClockOf } from './timezone.js';
import { applyDigitStyle } from '../digits/index.js';
import type { DigitStyle } from '../types/settings.js';
import type { InstantRange } from '../types/common.js';

export interface FormatOptions {
  digits?: DigitStyle;
  timeZone?: string;
}

export interface DayFormatOptions extends FormatOptions {
  withYear?: boolean;
  withWeekday?: boolean;
  monthShort?: boolean;
}

/** 24-hour clock, e.g. ۱۴:۳۰. There is no AM/PM anywhere in this app. */
export function formatClock(hour: number, minute: number, options: FormatOptions = {}): string {
  const hh = String(((hour % 24) + 24) % 24).padStart(2, '0');
  const mm = String(Math.min(59, Math.max(0, Math.floor(minute)))).padStart(2, '0');
  return applyDigitStyle(`${hh}:${mm}`, options.digits ?? 'fa');
}

export function formatTime(instantMs: number, options: FormatOptions = {}): string {
  const wall = wallClockOf(instantMs, options.timeZone);
  return formatClock(wall.hour, wall.minute, options);
}

export function formatTimeRange(startMs: number, endMs: number, options: FormatOptions = {}): string {
  return `${formatTime(startMs, options)} تا ${formatTime(endMs, options)}`;
}

export function formatJalaliDay(date: JalaliDate, options: DayFormatOptions = {}): string {
  const digits = options.digits ?? 'fa';
  const month = options.monthShort
    ? (JALALI_MONTHS_SHORT[date.jm - 1] ?? '')
    : (JALALI_MONTHS[date.jm - 1] ?? '');
  const parts: string[] = [];
  if (options.withWeekday) parts.push(JALALI_WEEKDAYS[jalaliWeekday(date)] ?? '');
  parts.push(applyDigitStyle(date.jd, digits), month);
  if (options.withYear !== false) parts.push(applyDigitStyle(date.jy, digits));
  return parts.filter(Boolean).join(' ');
}

export function formatJalaliDate(instantMs: number, options: DayFormatOptions = {}): string {
  return formatJalaliDay(jalaliDateOfInstant(instantMs, options.timeZone), options);
}

export function formatJalaliDateTime(instantMs: number, options: DayFormatOptions = {}): string {
  return `${formatJalaliDate(instantMs, { ...options, withWeekday: false })} · ${formatTime(instantMs, options)}`;
}

/** Numeric form for dense cells, e.g. ۱۴۰۵/۰۹/۰۹ */
export function formatJalaliNumeric(date: JalaliDate, options: FormatOptions = {}): string {
  const raw = `${date.jy}/${String(date.jm).padStart(2, '0')}/${String(date.jd).padStart(2, '0')}`;
  return applyDigitStyle(raw, options.digits ?? 'fa');
}

export function formatMonthTitle(jy: number, jm: number, options: FormatOptions = {}): string {
  const month = JALALI_MONTHS[jm - 1] ?? '';
  return `${month} ${applyDigitStyle(jy, options.digits ?? 'fa')}`;
}

export function weekdayName(index: number, short = false): string {
  const names = short ? ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] : [...JALALI_WEEKDAYS];
  return names[((index % 7) + 7) % 7] ?? '';
}

export function formatDuration(ms: number, options: FormatOptions = {}): string {
  return formatMinutes(Math.round(ms / 60_000), options);
}

/** Human duration in Persian: ۴۵ دقیقه، ۲ ساعت و ۳۰ دقیقه، ۱ روز و ۲ ساعت. */
export function formatMinutes(totalMinutes: number, options: FormatOptions = {}): string {
  const digits = options.digits ?? 'fa';
  const minutes = Math.max(0, Math.round(totalMinutes));
  if (minutes === 0) return `${applyDigitStyle(0, digits)} دقیقه`;

  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;

  const chunks: string[] = [];
  if (days > 0) chunks.push(`${applyDigitStyle(days, digits)} روز`);
  if (hours > 0) chunks.push(`${applyDigitStyle(hours, digits)} ساعت`);
  if (rest > 0 && days === 0) chunks.push(`${applyDigitStyle(rest, digits)} دقیقه`);
  return chunks.join(' و ');
}

/** Compact clock-style duration for dense rows: ۲:۳۰ */
export function formatDurationShort(ms: number, options: FormatOptions = {}): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return applyDigitStyle(`${hours}:${String(minutes).padStart(2, '0')}`, options.digits ?? 'fa');
}

/** Label for a day-based range, collapsing to a single date when the range is one day. */
export function formatDateRangeLabel(range: InstantRange, options: FormatOptions = {}): string {
  const start = jalaliDateOfInstant(range.start, options.timeZone);
  const end = jalaliDateOfInstant(range.end - 1, options.timeZone);
  const sameDay = start.jy === end.jy && start.jm === end.jm && start.jd === end.jd;
  if (sameDay) return formatJalaliDay(start, { ...options, withWeekday: false });
  return `${formatJalaliDay(start, { ...options, withYear: start.jy !== end.jy })} تا ${formatJalaliDay(end, options)}`;
}
