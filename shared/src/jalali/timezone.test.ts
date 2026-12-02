import { describe, expect, it } from 'vitest';
import { APP_TIME_ZONE, utcOffsetMs, wallClockOf, wallToUtc } from './timezone.js';
import { jalaliDateOfInstant } from './convert.js';
import { formatClock, formatDateRangeLabel, formatDuration, formatDurationShort, formatJalaliDate, formatJalaliDateTime, formatJalaliNumeric, formatMinutes, formatMonthTitle, formatTime, formatTimeRange, weekdayName } from './format.js';
import { dayRange } from './day.js';

/** 1405-09-09 (Monday) in Tehran; Tehran has been a fixed UTC+3:30 since 2022. */
const DAY = { jy: 1405, jm: 9, jd: 9 };
const at = (hour: number, minute: number) => wallToUtc({ year: 2026, month: 11, day: 30, hour, minute, second: 0 });

describe('tehran timezone', () => {
  it('uses Asia/Tehran as the app timezone', () => {
    expect(APP_TIME_ZONE).toBe('Asia/Tehran');
  });

  it('reports a +3:30 offset', () => {
    expect(utcOffsetMs(Date.UTC(2026, 10, 30, 12, 0))).toBe(12_600_000);
  });

  it('reads the civil clock of an instant', () => {
    const wall = wallClockOf(Date.UTC(2026, 10, 29, 20, 30));
    expect(wall).toMatchObject({ year: 2026, month: 11, day: 30, hour: 0, minute: 0 });
    expect(jalaliDateOfInstant(Date.UTC(2026, 10, 29, 20, 30))).toEqual(DAY);
  });

  it('is independent of the host timezone', () => {
    const instant = at(14, 30);
    expect(new Date(instant).toISOString()).toBe('2026-11-30T11:00:00.000Z');
  });

  it('round-trips a wall clock time', () => {
    for (const [hour, minute] of [[0, 0], [9, 5], [14, 30], [23, 59]] as const) {
      const instant = at(hour, minute);
      expect(wallClockOf(instant)).toMatchObject({ year: 2026, month: 11, day: 30, hour, minute });
      expect(wallToUtc({ year: 2026, month: 11, day: 30, hour, minute, second: 0 })).toBe(instant);
    }
  });
});

describe('persian formatting', () => {
  it('always prints 24-hour time with Persian digits', () => {
    expect(formatTime(at(0, 0))).toBe('۰۰:۰۰');
    expect(formatTime(at(14, 30))).toBe('۱۴:۳۰');
    expect(formatTime(at(23, 5))).toBe('۲۳:۰۵');
    expect(formatClock(14, 30)).toBe('۱۴:۳۰');
    expect(formatClock(14, 30, { digits: 'en' })).toBe('14:30');
    expect(formatTimeRange(at(10, 0), at(11, 30))).toBe('۱۰:۰۰ تا ۱۱:۳۰');
  });

  it('never leaks AM/PM or gregorian text', () => {
    const text = formatJalaliDateTime(at(14, 30));
    expect(text).toBe('۹ آذر ۱۴۰۵ · ۱۴:۳۰');
    expect(/[APap][Mm]/.test(text)).toBe(false);
    expect(text).not.toMatch(/Nov|November|2026/);
  });

  it('formats dates with Persian month names and digits', () => {
    expect(formatJalaliDate(at(9, 0))).toBe('۹ آذر ۱۴۰۵');
    expect(formatJalaliDate(at(9, 0), { withWeekday: true })).toBe('دوشنبه ۹ آذر ۱۴۰۵');
    expect(formatJalaliDate(at(9, 0), { withYear: false })).toBe('۹ آذر');
    expect(formatJalaliDate(at(9, 0), { digits: 'en' })).toBe('9 آذر 1405');
    expect(formatJalaliNumeric(DAY)).toBe('۱۴۰۵/۰۹/۰۹');
    expect(formatMonthTitle(1405, 9)).toBe('آذر ۱۴۰۵');
    expect(weekdayName(0)).toBe('شنبه');
    expect(weekdayName(6)).toBe('جمعه');
    expect(weekdayName(3, true)).toBe('س');
  });

  it('formats durations in words', () => {
    expect(formatMinutes(0)).toBe('۰ دقیقه');
    expect(formatMinutes(45)).toBe('۴۵ دقیقه');
    expect(formatMinutes(60)).toBe('۱ ساعت');
    expect(formatMinutes(150)).toBe('۲ ساعت و ۳۰ دقیقه');
    expect(formatMinutes(1505)).toBe('۱ روز و ۱ ساعت');
    expect(formatDuration(90 * 60_000)).toBe('۱ ساعت و ۳۰ دقیقه');
    expect(formatDuration(90 * 60_000, { digits: 'en' })).toBe('1 ساعت و 30 دقیقه');
    expect(formatDurationShort(90 * 60_000)).toBe('۱:۳۰');
  });

  it('labels day ranges, collapsing single days', () => {
    const single = dayRange(DAY);
    expect(formatDateRangeLabel(single)).toBe('۹ آذر ۱۴۰۵');
    const week = { start: single.start, end: dayRange({ jy: 1405, jm: 9, jd: 13 }).end };
    expect(formatDateRangeLabel(week)).toBe('۹ آذر تا ۱۳ آذر ۱۴۰۵');
    const acrossYear = { start: single.start, end: dayRange({ jy: 1406, jm: 1, jd: 5 }).end };
    expect(formatDateRangeLabel(acrossYear)).toBe('۹ آذر ۱۴۰۵ تا ۵ فروردین ۱۴۰۶');
  });
});
