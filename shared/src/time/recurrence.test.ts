import { describe, expect, it } from 'vitest';
import { addJalaliMonthsToInstant, nextOccurrenceMs, addCivilDays, describeRecurrence, isRecurring, normalizeRecurrence } from './recurrence.js';
import { jalaliDateOfInstant, jalaliToInstant } from '../jalali/convert.js';
import { wallClockOf } from '../jalali/timezone.js';

const MONDAY = { jy: 1405, jm: 9, jd: 9 };
const base = jalaliToInstant(MONDAY, { hour: 10, minute: 0 });

function jalaliOf(instant: number | null) {
  if (instant === null) throw new Error('no occurrence computed');
  return { ...jalaliDateOfInstant(instant), hour: wallClockOf(instant).hour };
}

describe('recurrence', () => {
  it('returns null when a task does not repeat', () => {
    expect(nextOccurrenceMs(base, null)).toBeNull();
    expect(nextOccurrenceMs(base, { rule: 'none' })).toBeNull();
    expect(isRecurring({ rule: 'none' })).toBe(false);
    expect(isRecurring({ rule: 'daily' })).toBe(true);
  });

  it('advances daily and keeps the wall-clock time', () => {
    const next = nextOccurrenceMs(base, { rule: 'daily' })!;
    expect(jalaliOf(next)).toEqual({ jy: 1405, jm: 9, jd: 10, hour: 10 });

    const everyTwo = nextOccurrenceMs(base, { rule: 'daily', interval: 2 })!;
    expect(jalaliOf(everyTwo)).toEqual({ jy: 1405, jm: 9, jd: 11, hour: 10 });
  });

  it('handles month rollover', () => {
    const lastDayOfMonth = jalaliToInstant({ jy: 1405, jm: 6, jd: 31 }, { hour: 8 });
    expect(jalaliDateOfInstant(nextOccurrenceMs(lastDayOfMonth, { rule: 'daily' })!)).toEqual({
      jy: 1405,
      jm: 7,
      jd: 1,
    });
  });

  it('advances weekly, honouring chosen weekdays (0 = Saturday)', () => {
    expect(jalaliOf(nextOccurrenceMs(base, { rule: 'weekly' })!)).toEqual({ jy: 1405, jm: 9, jd: 16, hour: 10 });
    expect(jalaliOf(nextOccurrenceMs(base, { rule: 'weekly', weekdays: [0] })!)).toEqual({
      jy: 1405,
      jm: 9,
      jd: 14,
      hour: 10,
    });
    // A weekly rule must never return the same day the task was completed on.
    expect(jalaliOf(nextOccurrenceMs(base, { rule: 'weekly', weekdays: [2] })!)).toEqual({
      jy: 1405,
      jm: 9,
      jd: 16,
      hour: 10,
    });
    const multi = nextOccurrenceMs(base, { rule: 'weekly', weekdays: [5, 0] })!;
    expect(jalaliOf(multi)).toEqual({ jy: 1405, jm: 9, jd: 12, hour: 10 });
  });

  it('advances monthly with clamping and year rollover', () => {

    expect(jalaliOf(nextOccurrenceMs(base, { rule: 'monthly' })!)).toEqual({ jy: 1405, jm: 10, jd: 9, hour: 10 });

    const endOfSummer = jalaliToInstant({ jy: 1405, jm: 6, jd: 31 }, { hour: 10 });
    expect(jalaliDateOfInstant(nextOccurrenceMs(endOfSummer, { rule: 'monthly' })!)).toEqual({
      jy: 1405,
      jm: 7,
      jd: 30,
    });

    const lastDayOfYear = jalaliToInstant({ jy: 1405, jm: 12, jd: 29 }, { hour: 10 });
    expect(jalaliDateOfInstant(nextOccurrenceMs(lastDayOfYear, { rule: 'monthly' })!)).toEqual({
      jy: 1406,
      jm: 1,
      jd: 29,
    });
  });

  it('supports custom intervals in days, weeks or months', () => {
    expect(jalaliOf(nextOccurrenceMs(base, { rule: 'custom', interval: 3, unit: 'day' })!)).toEqual({
      jy: 1405,
      jm: 9,
      jd: 12,
      hour: 10,
    });
    expect(jalaliOf(nextOccurrenceMs(base, { rule: 'custom', interval: 2, unit: 'week' })!)).toEqual({
      jy: 1405,
      jm: 9,
      jd: 23,
      hour: 10,
    });
    expect(jalaliOf(nextOccurrenceMs(base, { rule: 'custom', interval: 3, unit: 'month' })!)).toEqual({
      jy: 1405,
      jm: 12,
      jd: 9,
      hour: 10,
    });
  });

  it('falls back to now when there is no due date', () => {
    const next = nextOccurrenceMs(null, { rule: 'daily' })!;
    expect(next).toBeGreaterThan(Date.now() - 60_000);
  });

  it('describes rules in Persian', () => {
    expect(describeRecurrence({ rule: 'daily' })).toBe('هر روز');
    expect(describeRecurrence({ rule: 'daily', interval: 2 })).toBe('هر ۲ روز');
    expect(describeRecurrence({ rule: 'weekly' })).toBe('هر هفته');
    expect(describeRecurrence({ rule: 'weekly', weekdays: [0, 3] })).toBe('هر هفته (شنبه، سه‌شنبه)');
    expect(describeRecurrence({ rule: 'monthly' })).toBe('هر ماه');
    expect(describeRecurrence({ rule: 'custom', interval: 3, unit: 'week' })).toBe('هر ۳ هفته');
    expect(describeRecurrence({ rule: 'none' })).toBeNull();
    expect(describeRecurrence({ rule: 'daily' }, 'en')).toBe('هر روز');
  });

  it('normalises stored configuration', () => {
    expect(normalizeRecurrence(null)).toBeNull();
    expect(normalizeRecurrence({ rule: 'weekly', weekdays: [9, 1] })).toEqual({
      rule: 'weekly',
      interval: 1,
      unit: 'week',
      weekdays: [9, 1],
    });
    expect(normalizeRecurrence({ rule: 'custom' })).toEqual({ rule: 'custom', interval: 1, unit: 'day', weekdays: null });
  });
});

describe('civil day arithmetic', () => {
  it('adds days without drifting the clock', () => {
    const later = addCivilDays(base, 45);
    expect(wallClockOf(later)).toMatchObject({ hour: 10, minute: 0 });
    expect(later - base).toBe(45 * 86_400_000);
  });

  it('adds jalali months to an instant', () => {
    expect(jalaliDateOfInstant(addJalaliMonthsToInstant(base, 1))).toEqual({ jy: 1405, jm: 10, jd: 9 });
    expect(jalaliDateOfInstant(addJalaliMonthsToInstant(base, -9))).toEqual({ jy: 1404, jm: 12, jd: 9 });
    expect(jalaliDateOfInstant(addJalaliMonthsToInstant(jalaliToInstant({ jy: 1405, jm: 1, jd: 31 }, { hour: 0 }), 2))).toEqual(
      { jy: 1405, jm: 3, jd: 31 },
    );
  });
});
