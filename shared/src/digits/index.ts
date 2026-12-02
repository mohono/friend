import type { DigitStyle } from '../types/settings.js';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const LATIN_DIGITS = '0123456789';

const LATIN_ZERO = 48;
const ARABIC_INDIC_ZERO = 0x0660;
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0;

/** Directional isolates: keep times and Latin fragments from jumping around in RTL text. */
export const FSI = '\u2068';
export const PDI = '\u2069';
export const LRM = '\u200e';
export const RLM = '\u200f';
export const ZWNJ = '\u200c';

function digitValue(code: number): number {
  if (code >= LATIN_ZERO && code < LATIN_ZERO + 10) return code - LATIN_ZERO;
  if (code >= ARABIC_INDIC_ZERO && code < ARABIC_INDIC_ZERO + 10) return code - ARABIC_INDIC_ZERO;
  if (code >= EXTENDED_ARABIC_INDIC_ZERO && code < EXTENDED_ARABIC_INDIC_ZERO + 10) {
    return code - EXTENDED_ARABIC_INDIC_ZERO;
  }
  return -1;
}

function mapDigits(value: string | number, target: string): string {
  return Array.from(String(value))
    .map((ch) => {
      const digit = digitValue(ch.charCodeAt(0));
      return digit >= 0 ? target.charAt(digit) : ch;
    })
    .join('');
}

export function toFaDigits(value: string | number): string {
  return mapDigits(value, PERSIAN_DIGITS);
}

export function toEnDigits(value: string | number): string {
  return mapDigits(value, LATIN_DIGITS);
}

export function applyDigitStyle(value: string | number, style: DigitStyle): string {
  return style === 'fa' ? toFaDigits(value) : toEnDigits(value);
}

/**
 * `<input type="number">` cannot render Persian glyphs, so forms always keep Latin digits and
 * the display layer converts them. This handles the reverse direction for user input.
 */
export function normalizeTypedDigits(value: string): string {
  return mapDigits(value, LATIN_DIGITS);
}

export function isolate(text: string): string {
  return `${FSI}${text}${PDI}`;
}

/**
 * Search normalisation, applied identically to the indexed text and to the query so that
 * letter variants (ي/ی, ك/ک, ة/ه) and typed diacritics do not hide matches.
 */
export function normalizeForSearch(input: string): string {
  return Array.from(input)
    .map((ch) => SEARCH_FOLD.get(ch) ?? ch)
    .join('')
    .replace(/[\u200c-\u200f\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const SEARCH_FOLD = new Map<string, string>(
  Object.entries({
    '\u064a': '\u06cc', // ي → ی
    '\u0643': '\u06a9', // ك → ک
    '\u0629': '\u0647', // ة → ه
    '\u0649': '\u06cc', // ى → ی
    '\u0624': '\u0648', // ؤ → و
    '\u0626': '\u06cc', // ئ → ی
    '\u0621': '', // ء
    '\u0671': '\u0627', // ٱ → ا
    '\u0623': '\u0627', // أ → ا
    '\u0625': '\u0627', // إ → ا
    '\u0622': '\u0627', // آ → ا
    '\u0640': '', // tatweel
    '\u064b': '',
    '\u064c': '',
    '\u064d': '',
    '\u064e': '',
    '\u064f': '',
    '\u0650': '',
    '\u0651': '',
    '\u0652': '',
    '\u0670': '',
  }),
);

export function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}
