import { describe, expect, it } from 'vitest';
import {
  JALALI_MONTHS,
  addJalaliDays,
  addJalaliMonths,
  isJalaliLeapYear,
  gregorianToJalali,
  jalaliDayDiff,
  jalaliDaysInMonth,
  jalaliToEpochDay,
  jalaliToGregorian,
  jalaliToInstant,
  jalaliWeekday,
} from './convert.js';
import { jalaliMonthGrid, weekOf, dayRange, relativeDayLabel, jalaliDaysBetween } from './day.js';

describe('jalali conversion', () => {
  const anchors: { gregorian: [number, number, number]; jalali: { jy: number; jm: number; jd: number } }[] = [
    { gregorian: [2026, 11, 30], jalali: { jy: 1405, jm: 9, jd: 9 } },
    { gregorian: [2026, 3, 21], jalali: { jy: 1405, jm: 1, jd: 1 } },
    { gregorian: [2025, 3, 21], jalali: { jy: 1404, jm: 1, jd: 1 } },
    { gregorian: [2024, 3, 20], jalali: { jy: 1403, jm: 1, jd: 1 } },
    { gregorian: [2023, 3, 21], jalali: { jy: 1402, jm: 1, jd: 1 } },
    { gregorian: [2000, 1, 1], jalali: { jy: 1378, jm: 10, jd: 11 } },
    { gregorian: [1979, 2, 11], jalali: { jy: 1357, jm: 11, jd: 22 } },
  ];

  it.each(anchors)('converts $gregorian to $jalali', ({ gregorian, jalali }) => {
    expect(gregorianToJalali(...gregorian)).toEqual(jalali);
  });

  it('round-trips both directions', () => {
    for (let day = 0; day < 4000; day += 7) {
      const utc = Date.UTC(2015, 0, 1) + day * 86_400_000;
      const date = new Date(utc);
      const jalali = gregorianToJalali(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
      const back = jalaliToGregorian(jalali.jy, jalali.jm, jalali.jd);
      expect([back.gy, back.gm, back.gd]).toEqual([
        date.getUTCFullYear(),
        date.getUTCMonth() + 1,
        date.getUTCDate(),
      ]);
    }
  });

  it('knows leap years and month lengths', () => {
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(isJalaliLeapYear(1404)).toBe(false);
    expect(jalaliDaysInMonth(1403, 12)).toBe(30);
    expect(jalaliDaysInMonth(1405, 12)).toBe(29);
    expect(jalaliDaysInMonth(1405, 1)).toBe(31);
    expect(jalaliDaysInMonth(1405, 7)).toBe(30);
    expect(JALALI_MONTHS).toHaveLength(12);
  });

  it('names the twelve months in Persian', () => {
    expect(JALALI_MONTHS.slice(0, 4)).toEqual(['فروردین', 'اردیبهشت', 'خرداد', 'تیر']);
    expect(JALALI_MONTHS[8]).toBe('آذر');
  });

  it('adds days across month and year boundaries', () => {
    expect(addJalaliDays({ jy: 1405, jm: 9, jd: 9 }, 1)).toEqual({ jy: 1405, jm: 9, jd: 10 });
    expect(addJalaliDays({ jy: 1405, jm: 9, jd: 30 }, 1)).toEqual({ jy: 1405, jm: 10, jd: 1 });
    expect(addJalaliDays({ jy: 1405, jm: 12, jd: 29 }, 1)).toEqual({ jy: 1406, jm: 1, jd: 1 });
    expect(addJalaliDays({ jy: 1405, jm: 1, jd: 1 }, -1)).toEqual({ jy: 1404, jm: 12, jd: 29 });
    expect(jalaliDayDiff({ jy: 1405, jm: 9, jd: 10 }, { jy: 1405, jm: 9, jd: 9 })).toBe(1);
    expect(jalaliDaysBetween({ jy: 1405, jm: 10, jd: 1 }, { jy: 1405, jm: 9, jd: 1 })).toBe(30);
  });

  it('adds months while clamping to shorter months', () => {
    expect(addJalaliMonths({ jy: 1405, jm: 1, jd: 31 }, 1)).toEqual({ jy: 1405, jm: 2, jd: 31 });
    expect(addJalaliMonths({ jy: 1405, jm: 6, jd: 31 }, 1)).toEqual({ jy: 1405, jm: 7, jd: 30 });
    expect(addJalaliMonths({ jy: 1405, jm: 12, jd: 15 }, 1)).toEqual({ jy: 1406, jm: 1, jd: 15 });
    expect(addJalaliMonths({ jy: 1405, jm: 9, jd: 9 }, -11)).toEqual({ jy: 1404, jm: 10, jd: 9 });
    // 1403 is a leap year, so Esfand really has 30 days to clamp into.
    expect(addJalaliMonths({ jy: 1403, jm: 1, jd: 31 }, 11)).toEqual({ jy: 1403, jm: 12, jd: 30 });
  });

  it('orders weekdays with Saturday first', () => {
    // 1405-09-09 is Monday 30 November 2026.
    expect(jalaliWeekday({ jy: 1405, jm: 9, jd: 9 })).toBe(2);
    expect(jalaliWeekday({ jy: 1405, jm: 9, jd: 7 })).toBe(0);
    expect(jalaliWeekday({ jy: 1405, jm: 9, jd: 13 })).toBe(6);
  });

  it('maps a jalali date and time back to an exact instant', () => {
    const instant = jalaliToInstant({ jy: 1405, jm: 9, jd: 9 }, { hour: 14, minute: 30 });
    expect(new Date(instant).toISOString()).toBe('2026-11-30T11:00:00.000Z');
  });

  it('exposes a monotonic epoch day number', () => {
    const today = jalaliToEpochDay(1405, 9, 9);
    expect(jalaliToEpochDay(1405, 9, 10)).toBe(today + 1);
    expect(jalaliToEpochDay(1405, 10, 1)).toBe(today + 22);
  });
});

describe('jalali week and month grids', () => {
  it('starts the week on Saturday', () => {
    const week = weekOf({ jy: 1405, jm: 9, jd: 9 });
    expect(week.weekday).toBe(2);
    expect(week.start).toEqual({ jy: 1405, jm: 9, jd: 7 });
    expect(week.end).toEqual({ jy: 1405, jm: 9, jd: 13 });
    expect(jalaliWeekday(week.start)).toBe(0);
    expect(jalaliWeekday(week.end)).toBe(6);
  });

  it('builds a Saturday-first month grid padded on both ends', () => {
    const rows = jalaliMonthGrid(1405, 9);
    expect(rows.length).toBeGreaterThanOrEqual(5);
    expect(rows.every((row) => row.length === 7)).toBe(true);
    expect(rows[0]![0]).toMatchObject({ jy: 1405, jm: 8, jd: 30, inMonth: false, weekday: 0 });
    expect(rows[0]![1]).toMatchObject({ jy: 1405, jm: 9, jd: 1, inMonth: true });
    const last = rows.at(-1)!.at(-1)!;
    expect(last.weekday).toBe(6);
    expect(last.inMonth).toBe(false);
    const inMonth = rows.flat().filter((day) => day.inMonth);
    expect(inMonth).toHaveLength(jalaliDaysInMonth(1405, 9));
    expect(inMonth.map((day) => day.jd)).toEqual(Array.from({ length: 30 }, (_, index) => index + 1));
  });

  it('labels days relative to today', () => {
    const now = Date.UTC(2026, 10, 30, 6, 0); // 1405-09-09 09:30 Tehran
    expect(relativeDayLabel({ jy: 1405, jm: 9, jd: 9 }, { nowMs: now })).toBe('امروز');
    expect(relativeDayLabel({ jy: 1405, jm: 9, jd: 10 }, { nowMs: now })).toBe('فردا');
    expect(relativeDayLabel({ jy: 1405, jm: 9, jd: 8 }, { nowMs: now })).toBe('دیروز');
    expect(relativeDayLabel({ jy: 1405, jm: 9, jd: 11 }, { nowMs: now })).toBe('پس‌فردا');
    expect(relativeDayLabel({ jy: 1405, jm: 9, jd: 7 }, { nowMs: now })).toBe('پریروز');
    expect(relativeDayLabel({ jy: 1405, jm: 9, jd: 12 }, { nowMs: now })).toBe('۳ روز دیگر');
    expect(relativeDayLabel({ jy: 1405, jm: 9, jd: 5 }, { nowMs: now })).toBe('۴ روز پیش');
    expect(relativeDayLabel({ jy: 1405, jm: 9, jd: 12 }, { nowMs: now, digits: 'en' })).toBe('3 روز دیگر');
  });

  it('produces day ranges that are exactly one Tehran day long', () => {
    const range = dayRange({ jy: 1405, jm: 9, jd: 9 });
    expect(new Date(range.start).toISOString()).toBe('2026-11-29T20:30:00.000Z');
    expect(new Date(range.end).toISOString()).toBe('2026-11-30T20:30:00.000Z');
    expect(range.end - range.start).toBe(86_400_000);
  });
});
