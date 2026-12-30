/**
 * Übersetzung des Wikis. Der deutsche Satz steht im Code und ist zugleich der Schlüssel: T`Ab Stufe ${n}` sucht „Ab Stufe {0}“ in
 * wiki/texts/<Sprache>.json. Namen aus dem Spiel, die das Spiel selbst schon übersetzt, holt tr() dort. tests/wikiLanguages.test.ts
 * schlägt an, wenn ein Satz in einer Sprache fehlt.
 */
import fs from 'node:fs';
import { getLanguage, setLanguage } from '../src/shared/i18n.ts';
import { tm } from '../src/shared/mailI18n.ts';

export const WIKI_LANGUAGES = { de: 'Deutsch', en: 'English', tr: 'Türkçe', fr: 'Français', pl: 'Polski', nl: 'Nederlands', ko: '한국어', zh: '中文' } as const;
export type WikiLanguage = keyof typeof WIKI_LANGUAGES;
export const isWikiLanguage = (s: string): s is WikiLanguage => Object.hasOwn(WIKI_LANGUAGES, s);
const LOCALES: Record<WikiLanguage, string> = { de: 'de-DE', en: 'en-US', tr: 'tr-TR', fr: 'fr-FR', pl: 'pl-PL', nl: 'nl-NL', ko: 'ko-KR', zh: 'zh-CN' };

const tables = new Map<string, Record<string, string>>();
const table = (lang: string): Record<string, string> => {
  let found = tables.get(lang);
  if (!found) tables.set(lang, found = JSON.parse(fs.readFileSync(new URL(`./texts/${lang}.json`, import.meta.url), 'utf8')) as Record<string, string>);
  return found;
};

/** Benutzte Schlüssel und die Sprachen, in denen sie fehlen. Nur für den Test. */
export const usedTexts = new Map<string, Set<string>>();

export const lang = (): WikiLanguage => { const l = getLanguage(); return isWikiLanguage(l) ? l : 'de'; };

/** Übersetzt einen Namen aus den Spielregeln. Was in den Tabellen des Wikis fehlt, kennt das Spiel selbst. */
export const tr = (text: string): string => (text ? look(text, true) : '');

function look(text: string, fromGame: boolean): string {
  const l = lang();
  const own = l === 'de' ? undefined : table(l)[text];
  const out = own ?? (fromGame ? tm(text, l) : text);
  // Kommt der Text unverändert zurück, kennt ihn auch das Spiel nicht
  const missing = usedTexts.get(text) ?? usedTexts.set(text, new Set()).get(text)!;
  if (l !== 'de' && own === undefined && out === text) missing.add(l);
  return out;
}

/** Deutscher Satz mit Werten darin. Die Übersetzung darf die Werte umstellen. */
export function T(parts: TemplateStringsArray, ...values: (string | number)[]): string {
  const key = parts.reduce((s, p, i) => `${s}{${i - 1}}${p}`);
  // Ganze Sätze würde das Spiel nur halb übersetzen, einzelne Wörter kennt es richtig
  const text = look(key, /^[\p{L}-]+$/u.test(key));
  return values.length ? text.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)])) : text;
}

/** Führt `run` in einer anderen Sprache aus. Das Wiki wird in einem Zug gebaut, dazwischen kommt keine Anfrage. */
export function inLanguage<R>(l: string, run: () => R): R {
  const before = getLanguage();
  setLanguage(l);
  try {
    return run();
  } finally {
    setLanguage(before);
  }
}

export const num = (n: number): string => (Math.round(n * 10) / 10).toLocaleString(LOCALES[lang()]);

/** „1 bis 6“ */
export const span = (from: string | number, to: string | number): string => T`${from} bis ${to}`;

/** „12 Uhr und 19 Uhr“ */
export const both = (list: string[]): string => list.reduce((a, b) => T`${a} und ${b}`);

/** Prozentzeichen und Zeiteinheiten so setzen, wie es in der Sprache üblich ist: „5 %“, „5%“ oder „%5“, „3 h“ oder „3小时“. */
export const unitStyle = (html: string): string => {
  const l = lang();
  if (l === 'de' || l === 'fr') return html;
  if (l === 'tr') return html.replace(/(\d[\d.,]*) %/g, '%$1');
  const out = html.replace(/(\d) %/g, '$1%');
  return l === 'ko' || l === 'zh' ? out.replace(/(\d) (?=일|시간|분|초|天|小时|分|秒)/g, '$1') : out;
};
