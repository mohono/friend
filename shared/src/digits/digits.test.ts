import { describe, expect, it } from 'vitest';
import {
  FSI,
  PDI,
  ZWNJ,
  applyDigitStyle,
  isolate,
  normalizeForSearch,
  normalizeTypedDigits,
  stripHtml,
  toEnDigits,
  toFaDigits,
} from './index.js';

describe('digit rendering', () => {
  it('converts latin digits to persian', () => {
    expect(toFaDigits(2026)).toBe('۲۰۲۶');
    expect(toFaDigits('14:30')).toBe('۱۴:۳۰');
    expect(toFaDigits('۹ آذر 1405')).toBe('۹ آذر ۱۴۰۵');
  });

  it('converts persian and arabic-indic digits back to latin', () => {
    expect(toEnDigits('۱۴:۳۰')).toBe('14:30');
    expect(toEnDigits('٤٥')).toBe('45');
    expect(toEnDigits('۱۲۳٧٨٩')).toBe('123789');
    expect(toEnDigits(toFaDigits('9'))).toBe('9');
  });

  it('leaves other characters untouched', () => {
    expect(toFaDigits('گزارش روزانه v2')).toBe('گزارش روزانه v۲');
    expect(toEnDigits('۳ cars, ۴ bikes')).toBe('3 cars, 4 bikes');
  });

  it('honours the digit style setting', () => {
    expect(applyDigitStyle('۱۲', 'fa')).toBe('۱۲');
    expect(applyDigitStyle('۱۲', 'en')).toBe('12');
    expect(normalizeTypedDigits('۱۲')).toBe('12');
    expect(normalizeTypedDigits('١٢')).toBe('12');
  });
});

describe('bidi safety', () => {
  it('wraps a fragment in a first-strong isolate', () => {
    expect(isolate('۱۴:۳۰')).toBe(`${FSI}۱۴:۳۰${PDI}`);
  });

  it('joins with ZWNJ, which is how Persian prefixes are written', () => {
    expect(`بی${ZWNJ}خط`).toBe('بی‌خط');
  });
});

describe('search normalisation', () => {
  it('folds arabic letter variants onto their persian forms', () => {
    expect(normalizeForSearch('كلید')).toBe('کلید');
    expect(normalizeForSearch('كلیـد')).toBe('کلید');
    expect(normalizeForSearch('مهدى')).toBe('مهدی');
    expect(normalizeForSearch('مدرسه')).toBe('مدرسه');
  });

  it('folds alef variants and removes harakat', () => {
    expect(normalizeForSearch('آزمون')).toBe('ازمون');
    expect(normalizeForSearch('سؤال')).toBe('سوال');
    expect(normalizeForSearch('مُحَمَّد')).toBe('محمد');
  });

  it('treats ZWNJ and directional marks as separators and collapses spaces', () => {
    expect(normalizeForSearch(`نمی‌شود`)).toBe('نمی شود');
    expect(normalizeForSearch('  چند   کار  ')).toBe('چند کار');
    expect(normalizeForSearch('TASK‌ 1')).toBe('task 1');
  });

  it('strips html before indexing note bodies', () => {
    expect(stripHtml('<p>سلام <b>دنیا</b></p><ul><li>یک</li></ul>')).toBe('سلام دنیا یک');
    expect(stripHtml('a &amp; b &lt;c&gt;')).toBe('a & b <c>');
    expect(stripHtml('<style>.x{color:red}</style>text')).toBe('text');
  });
});
