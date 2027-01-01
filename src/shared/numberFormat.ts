/**
 * Zahlen in der Schreibweise der gewählten Sprache. Das Spiel schreibt sie überall deutsch („5.056“, „1,5“, „2T 03:04:05“),
 * umgeschrieben wird erst beim Anzeigen (domI18n.ts). So stimmen auch gespeicherte Berichte nach einem Sprachwechsel.
 */
import { getLanguage, type LanguageCode } from './i18n.ts';

/** Tausendertrenner, Dezimalzeichen und Buchstabe für Tage. Was fehlt, schreibt Zahlen wie im Deutschen. */
const STYLE: Partial<Record<LanguageCode, { group?: string; decimal?: string; day: string }>> = {
  en: { group: ',', decimal: '.', day: 'd' },
  tr: { day: 'g' },
  fr: { group: '\u202f', day: 'j' },
  pl: { group: '\u00a0', day: 'd' },
  nl: { day: 'd' },
  ko: { group: ',', decimal: '.', day: '일' },
  zh: { group: ',', decimal: '.', day: '天' },
};
// Volle Dreiergruppen und höchstens zwei Nachkommastellen: Daten (31.12.2026), Versionen und Uhrzeiten passen nicht darauf
const NUMBER = /(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?![\d]|[.,]\d)/g;
const DAYS = /(?<!\d)(\d+)T (?=\d\d:\d\d)/g;

export function localizeNumbers(text: string, lang: LanguageCode = getLanguage()): string {
  const style = STYLE[lang];
  if (!style || !/\d[.,T]/.test(text)) return text;
  const out = text.replace(DAYS, `$1${style.day} `);
  if (!style.group) return out;
  return out.replace(NUMBER, (_, whole: string, part?: string) => whole.replaceAll('.', style.group!) + (part ? (style.decimal ?? ',') + part : ''));
}
