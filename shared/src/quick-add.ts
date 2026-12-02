import { applyDigitStyle, toEnDigits } from './digits/index.js';
import type { DigitStyle } from './types/settings.js';
import type { Space } from './types/space.js';
import { addJalaliDays, jalaliDaysInMonth, jalaliWeekday, todayJalali } from './jalali/convert.js';
import type { JalaliDate } from './jalali/convert.js';

export type QuickAddKind = 'task' | 'log' | 'note';
export type DueHint = 'today' | 'tomorrow' | 'weekend' | null;

export interface QuickAddDraft {
  kind: QuickAddKind;
  /** The remaining text, ready to use as a title or note body. */
  text: string;
  tagNames: string[];
  /** Set when the line mentioned a duration, which is what makes it a log entry. */
  durationMinutes: number | null;
  due: DueHint;
  /** Jalali day the hint resolved to, when a date word was used. */
  dueDate: JalaliDate | null;
  priority: 0 | 1 | 2 | 3;
  space: Space | null;
}

const WEEKDAY_WORDS: { name: string; index: number }[] = [
  { name: 'شنبه', index: 0 },
  { name: 'یکشنبه', index: 1 },
  { name: 'دوشنبه', index: 2 },
  { name: 'سه‌شنبه', index: 3 },
  { name: 'سه شنبه', index: 3 },
  { name: 'چهارشنبه', index: 4 },
  { name: 'پنجشنبه', index: 5 },
  { name: 'پنج‌شنبه', index: 5 },
  { name: 'جمعه', index: 6 },
];

function toMinutes(hours: number, minutes: number): number {
  return Math.max(1, hours * 60 + minutes);
}

/**
 * Turns one line of text into something createable. The rule of thumb: a duration makes it a log
 * entry, `یادداشت:`/`note:` makes it a note, and everything else is a task.
 */
export function parseQuickAdd(input: string, now: number = Date.now(), selectedKind?: QuickAddKind): QuickAddDraft {
  const digits = toEnDigits(input).replace(/\s+/g, ' ').trim();
  let rest = digits;
  let kind: QuickAddKind = selectedKind ?? 'task';
  let durationMinutes: number | null = null;
  let priority: QuickAddDraft['priority'] = 0;
  let space: Space | null = null;
  const tagNames: string[] = [];

  // Ignore a note marker when the user explicitly chose a task or log.
  const noteMarker = /(^|\s)(یادداشت|note)(?:[:：]|(?=\s|$))/i;
  if ((!selectedKind || selectedKind === 'note') && noteMarker.test(rest)) {
    kind = 'note';
    rest = rest.replace(noteMarker, ' ').trim();
  }

  // #tags. The reserved ones set the space instead of becoming labels.
  rest = rest.replace(/#([\p{L}\p{N}_-]{1,30})/gu, (_match: string, tag: string) => {
    if (/^work$/i.test(tag)) space = 'work';
    else if (/^personal$/i.test(tag)) space = 'personal';
    else if (tag === 'کاری') space = 'work';
    else if (tag === 'غیرکاری' || tag === 'شخصی') space = 'personal';
    else tagNames.push(tag);
    return ' ';
  });

  // ! for urgent, and a leading !! for high.
  if (/(!{1,2})(?=\s|$)/.test(rest)) {
    priority = rest.includes('!!') ? 3 : 2;
    rest = rest.replace(/!{1,2}(?=\s|$)/g, ' ');
  }

  // @work / @personal, then Persian words as a fallback.
  if (/@(work|personal)\b/i.test(rest)) {
    space = /@work/i.test(rest) ? 'work' : 'personal';
    rest = rest.replace(/@(work|personal)\b/gi, ' ');
  } else if (/(^|\s)(کاری|work)(\s|$)/i.test(rest)) {
    space = 'work';
    rest = rest.replace(/(^|\s)(کاری|work)(\s|$)/gi, ' ');
  } else if (/(^|\s)(غیرکاری|شخصی|personal)(\s|$)/i.test(rest)) {
    space = 'personal';
    rest = rest.replace(/(^|\s)(غیرکاری|شخصی|personal)(\s|$)/gi, ' ');
  }

  if (!selectedKind || selectedKind === 'log') {
    // A clock reading («ساعت ۱۴:۳۰») must not become a duration.
    const clock = /(?<!ساعت\s)(?<![\d:])(\d{1,2})\s*[:：]\s*(\d{2})(?![\d:])/.exec(rest);
    if (clock && Number(clock[1]) <= 12) {
      durationMinutes = toMinutes(Number(clock[1]), Number(clock[2]));
      rest = rest.replace(clock[0], ' ');
    }
    const persianSpan = new RegExp(
      String.raw`(\d{1,2})\s*(ساعت|hour|hr|h)(\s*و\s*)?(\d{1,2})?\s*(دقیقه|minute|min|m)?`,
      'i',
    ).exec(rest);
    if (!durationMinutes && persianSpan) {
      durationMinutes = toMinutes(Number(persianSpan[1]), Number(persianSpan[4] ?? 0));
      rest = rest.replace(persianSpan[0], ' ');
    }
    if (!durationMinutes) {
      const minutesOnly = /(?<![\d:])(\d{1,4})\s*(دقیقه‌ای|دقیقه|minutes|minute|mins|min|m)(?![A-Za-z\u0600-\u06FF])/i.exec(rest);
      if (minutesOnly) {
        durationMinutes = Math.max(1, Number(minutesOnly[1]));
        rest = rest.replace(minutesOnly[0], ' ');
      }
    }
    if (durationMinutes && kind === 'task') kind = 'log';
  }

  // Date words.
  let due: DueHint = null;
  let dueDate: JalaliDate | null = null;
  const today = todayJalali(now);
  const numericDate = /(^|\s)(1\d{3})\/(\d{1,2})\/(\d{1,2})(?=\s|$)/.exec(rest);
  const jy = Number(numericDate?.[2]);
  const jm = Number(numericDate?.[3]);
  const jd = Number(numericDate?.[4]);
  const hasNumericDate = numericDate !== null && jd >= 1 && jd <= jalaliDaysInMonth(jy, jm);
  if (hasNumericDate) {
    dueDate = { jy, jm, jd };
    rest = rest.replace(numericDate[0], ' ');
  } else if (/(^|\s)(امروز|today)(\s|$)/i.test(rest)) {
    due = 'today';
    dueDate = today;
    rest = rest.replace(/(^|\s)(امروز|today)(\s|$)/gi, ' ');
  } else if (/(^|\s)(فردا|tomorrow)(\s|$)/i.test(rest)) {
    due = 'tomorrow';
    dueDate = addJalaliDays(today, 1);
    rest = rest.replace(/(^|\s)(فردا|tomorrow)(\s|$)/gi, ' ');
  } else if (/(^|\s)(پریروز|دیروز|قبلاً)/.test(rest)) {
    // Past words stay in the text: logging something that already happened is a normal case.
    due = null;
  } else {
    for (const weekday of WEEKDAY_WORDS) {
      if (!new RegExp(`(^|\\s)${weekday.name}(\\s|$)`, 'u').test(rest)) continue;
      const offset = (weekday.index - jalaliWeekday(today) + 7) % 7 || 7;
      due = offset === 1 ? 'tomorrow' : null;
      dueDate = addJalaliDays(today, offset);
      rest = rest.replace(new RegExp(`(^|\\s)${weekday.name}(\\s|$)`, 'gu'), ' ');
      break;
    }
  }
  if (!hasNumericDate && /(^|\s)(آخر هفته|weekend)(\s|$)/i.test(rest)) {
    due = 'weekend';
    dueDate = addJalaliDays(today, (6 - jalaliWeekday(today) + 7) % 7 || 7);
    rest = rest.replace(/(^|\s)(آخر هفته|weekend)(\s|$)/gi, ' ');
  }

  return {
    kind,
    text: rest.replace(/\s+/g, ' ').trim(),
    tagNames: [...new Set(tagNames)],
    durationMinutes,
    due,
    dueDate,
    priority,
    space,
  };
}

/** One-line Persian summary of what the parsed draft will do, shown under the quick-add input. */
export function describeQuickAdd(draft: QuickAddDraft, digits: DigitStyle = 'fa'): string {
  const parts: string[] = [];
  if (draft.kind === 'task') parts.push('تسک');
  if (draft.kind === 'log') {
    parts.push(draft.durationMinutes ? `گزارش ${applyDigitStyle(draft.durationMinutes, digits)} دقیقه‌ای` : 'گزارش');
  }
  if (draft.kind === 'note') parts.push('یادداشت');
  if (draft.space) parts.push(draft.space === 'work' ? 'کاری' : 'غیرکاری');
  if (draft.due === 'today') parts.push('امروز');
  else if (draft.due === 'tomorrow') parts.push('فردا');
  else if (draft.dueDate) parts.push('آن روز');
  if (draft.tagNames.length) parts.push(draft.tagNames.map((tag) => `#${tag}`).join(' '));
  return parts.join(' · ');
}
