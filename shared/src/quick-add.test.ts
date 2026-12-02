import { describe, expect, it } from 'vitest';
import { describeQuickAdd, parseQuickAdd } from './quick-add.js';

/** Fixed "now": Monday 9 Azar 1405 (jalaliWeekday 2), so weekday offsets are deterministic. */
const MONDAY = Date.UTC(2026, 10, 30, 6, 30);

describe('quick add defaults', () => {
  it('treats a bare line as a task', () => {
    const draft = parseQuickAdd('فرستادن گزارش', MONDAY);
    expect(draft).toMatchObject({ kind: 'task', text: 'فرستادن گزارش', tagNames: [], durationMinutes: null, due: null, space: null, priority: 0 });
  });

  it('keeps the text readable after stripping markers', () => {
    expect(parseQuickAdd('  خرید   نان  ', MONDAY).text).toBe('خرید نان');
  });

  it('does not invent a duration from an ordinary number', () => {
    expect(parseQuickAdd('خواندن فصل ۴', MONDAY).durationMinutes).toBeNull();
  });
});

describe('duration turns a line into a log entry', () => {
  it('parses persian-digit minutes', () => {
    const draft = parseQuickAdd('مرور ایمیل ۴۵ دقیقه', MONDAY);
    expect(draft).toMatchObject({ kind: 'log', durationMinutes: 45, text: 'مرور ایمیل' });
  });

  it('parses hours and combined spans', () => {
    expect(parseQuickAdd('کدنویسی ۲ ساعت و ۳۰ دقیقه', MONDAY).durationMinutes).toBe(150);
    expect(parseQuickAdd('training 2h', MONDAY)).toMatchObject({ kind: 'log', durationMinutes: 120 });
    expect(parseQuickAdd('جلسه 1:30', MONDAY).durationMinutes).toBe(90);
    expect(parseQuickAdd('تمرین 45m', MONDAY).durationMinutes).toBe(45);
  });

  it('leaves a clock time alone', () => {
    const draft = parseQuickAdd('ساعت ۱۴:۳۰ جلسه با تیم', MONDAY);
    expect(draft.kind).toBe('task');
    expect(draft.durationMinutes).toBeNull();
  });
});

describe('notes and tags', () => {
  it('creates a note when marked', () => {
    expect(parseQuickAdd('یادداشت: ایده‌ی کتابخانه', MONDAY)).toMatchObject({ kind: 'note', text: 'ایده‌ی کتابخانه' });
    expect(parseQuickAdd('note: shopping list', MONDAY).kind).toBe('note');
  });

  it('collects hashtags and keeps them out of the text', () => {
    const draft = parseQuickAdd('بازدید پزشک #سلامت #فوری', MONDAY);
    expect(draft.tagNames).toEqual(['سلامت', 'فوری']);
    expect(draft.text).toBe('بازدید پزشک');
  });

  it('ignores a reserved hashtag used for the space', () => {
    expect(parseQuickAdd('جلسه #کاری', MONDAY).tagNames).toEqual([]);
  });
});

describe('space and priority', () => {
  it('reads persian and latin space markers', () => {
    expect(parseQuickAdd('گزارش ماهانه کاری', MONDAY).space).toBe('work');
    expect(parseQuickAdd('خرید غیرکاری', MONDAY).space).toBe('personal');
    expect(parseQuickAdd('deploy @work', MONDAY).space).toBe('work');
  });

  it('maps exclamation marks to priorities', () => {
    expect(parseQuickAdd('تماس با بانک !', MONDAY).priority).toBe(2);
    expect(parseQuickAdd('ارسال فاکتور !!', MONDAY).priority).toBe(3);
    expect(parseQuickAdd('کار معمولی', MONDAY).priority).toBe(0);
  });
});

describe('dates', () => {
  it('understands today and tomorrow', () => {
    expect(parseQuickAdd('خرید نان امروز', MONDAY)).toMatchObject({ due: 'today', dueDate: { jy: 1405, jm: 9, jd: 9 } });
    expect(parseQuickAdd('ارسال بسته فردا', MONDAY)).toMatchObject({ due: 'tomorrow', dueDate: { jy: 1405, jm: 9, jd: 10 } });
  });

  it('resolves a weekday to the next one', () => {
    // 1405-09-09 is Monday, so جمعه lands four days later and شنب️ه seven.
    expect(parseQuickAdd('تمرین جمعه', MONDAY).dueDate).toEqual({ jy: 1405, jm: 9, jd: 13 });
    expect(parseQuickAdd('جلسه شنبه', MONDAY).dueDate).toEqual({ jy: 1405, jm: 9, jd: 14 });
    expect(parseQuickAdd('مرور آخر هفته', MONDAY)).toMatchObject({ due: 'weekend', dueDate: { jy: 1405, jm: 9, jd: 13 } });
  });

  it('keeps past-tense words in the text', () => {
    const draft = parseQuickAdd('دیروز نامه را فرستادم', MONDAY);
    expect(draft.due).toBeNull();
    expect(draft.text).toContain('دیروز');
  });

  it('combines markers in one line', () => {
    const draft = parseQuickAdd('بازبینی طرح کاری ۱:۳۰ فردا #طراحی !', MONDAY);
    expect(draft).toMatchObject({ kind: 'log', space: 'work', durationMinutes: 90, due: 'tomorrow', priority: 2 });
    expect(draft.tagNames).toEqual(['طراحی']);
    expect(draft.text).toBe('بازبینی طرح');
  });
});

describe('describeQuickAdd', () => {
  it('summarises in persian with the chosen digits', () => {
    expect(describeQuickAdd(parseQuickAdd('کدنویسی ۲ ساعت', MONDAY))).toBe('گزارش ۱۲۰ دقیقه‌ای');
    expect(describeQuickAdd(parseQuickAdd('خرید نان امروز', MONDAY))).toBe('تسک · امروز');
    expect(describeQuickAdd(parseQuickAdd('ایده #کاری', MONDAY), 'en')).toBe('تسک · کاری');
  });
});
