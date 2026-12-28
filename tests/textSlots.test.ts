/** Ein Textaufruf muss jeden Platzhalter seines Textes füllen, sonst steht „{cur}/3 Helden“ wörtlich im Fenster. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { SUPPORTED_LANGUAGES, getLanguage, setLanguage, t, type LanguageCode } from '../src/shared/i18n.ts';

const SRC = new URL('../src/', import.meta.url);
const slots = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

/** Zerlegt `a, b(c, d), 'e,f'` an den äußeren Kommas. Endet an der ersten Klammer, die nicht hier aufging. */
function topLevelParts(code: string, from: number): string[] {
  const parts = [''];
  let depth = 0;
  let quote = '';
  for (let i = from; i < code.length; i++) {
    const c = code[i];
    if (quote) {
      if (c === '\\') { parts[parts.length - 1] += c + code[++i]; continue; }
      if (c === quote) quote = '';
    } else if (c === "'" || c === '"' || c === '`') quote = c;
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (depth-- === 0) return parts; }
    else if (c === ',' && depth === 0) { parts.push(''); continue; }
    parts[parts.length - 1] += c;
  }
  return parts;
}

/** Namen, die der Aufruf mitgibt; `null`, wenn sich das am Quelltext nicht ablesen lässt. */
function givenNames(params: string | undefined): string[] | null {
  const p = (params ?? '').trim();
  if (p === '' || p === 'undefined' || /^['"`]/.test(p)) return [];
  if (!p.startsWith('{')) return null;
  const props = topLevelParts(p, 1).map((x) => x.trim()).filter(Boolean);
  if (props.some((x) => x.startsWith('...'))) return null;
  return props.map((x) => x.match(/^['"]?([\w-]+)['"]?\s*(:|$)/)?.[1] ?? assert.fail(`nicht lesbar: ${x}`));
}

test('jeder Textaufruf füllt alle Platzhalter, in 8 Sprachen', () => {
  const calls: { file: string; key: string; params: Record<string, string> }[] = [];
  for (const name of readdirSync(SRC, { recursive: true, encoding: 'utf8' })) {
    if (!/\.(js|ts|tsx)$/.test(name)) continue;
    const code = readFileSync(new URL(name.replaceAll('\\', '/'), SRC), 'utf8').replace(/\/\*[^]*?\*\//g, '');
    for (const m of code.matchAll(/[\w$]\(\s*(['"])([\w.-]+)\1\s*(?=[,)])/g)) {
      if (t(m[2]) === m[2]) continue; // kein Schlüssel eines Textes
      const given = givenNames(topLevelParts(code, m.index + m[0].indexOf('(') + 1)[1]);
      if (given) calls.push({ file: name, key: m[2], params: Object.fromEntries(given.map((n) => [n, '1'])) });
    }
  }
  assert.ok(calls.length > 1000, `nur ${calls.length} Aufrufe gefunden`);
  const missing: string[] = [];
  for (const { code: lang } of SUPPORTED_LANGUAGES) {
    setLanguage(lang);
    for (const c of calls) {
      const gaps = slots(t(c.key, c.params));
      if (gaps.length) missing.push(`${c.file}: ${c.key} (${lang}) ohne ${gaps.join(', ')}`);
    }
  }
  setLanguage('de');
  assert.deepEqual(missing, []);
});

test('zu jedem Textschlüssel im Spiel gibt es einen Text, in jeder Sprache einen eigenen', () => {
  const missing = new Set<string>();
  const keys = new Set<string>();
  let found = 0;
  for (const name of readdirSync(SRC, { recursive: true, encoding: 'utf8' })) {
    if (!/\.(js|ts|tsx)$/.test(name)) continue;
    const code = readFileSync(new URL(name.replaceAll('\\', '/'), SRC), 'utf8').replace(/\/\*[^]*?\*\//g, '');
    for (const [, , key] of code.matchAll(/(?<![\w$.])t\(\s*(['"])([\w.-]+)\1/g)) {
      found++;
      keys.add(key);
      if (t(key) === key) missing.add(`${name}: ${key}`);
    }
  }
  assert.ok(found > 1000, `nur ${found} Aufrufe gefunden`);
  assert.deepEqual([...missing], []);

  // Fehlt ein Text in einer Sprache, erscheint der englische. Einzelne Wörter können wirklich gleich sein, ganze Wendungen nicht.
  const same = new Set(['app.title', 'hd.maxLevel', 'gm.mastery.maxBtn']);
  const before = getLanguage();
  const inLang = (code: LanguageCode) => { setLanguage(code); return new Map([...keys].map((k) => [k, t(k)])); };
  const [en, de] = [inLang('en'), inLang('de')];
  const untranslated: string[] = [];
  for (const { code } of SUPPORTED_LANGUAGES) {
    if (code === 'de') continue;
    for (const [key, text] of inLang(code)) {
      const words = text.replace(/\{\w+\}/g, '').split(/\s+/).filter((w) => /\p{L}{3}/u.test(w)).length;
      if (words >= 2 && !same.has(key) && (text === de.get(key) || (code !== 'en' && text === en.get(key)))) untranslated.push(`${code}: ${key}`);
    }
  }
  setLanguage(before);
  assert.deepEqual(untranslated, []);
});
