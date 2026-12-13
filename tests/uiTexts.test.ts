import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setLanguage, t } from '../src/shared/i18n.ts';

const LANGS = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];

/** Alle fest im Code stehenden Textschlüssel samt den Namen der übergebenen Platzhalter. */
function collectCalls(): Map<string, Set<string>> {
  const calls = new Map<string, Set<string>>();
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = `${dir}/${name}`;
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.[tj]sx?$/.test(name) && !name.startsWith('i18n')) scan(readFileSync(path, 'utf8'));
    }
  };
  const scan = (source: string) => {
    for (const match of source.matchAll(/(?<![\w.])(?:t|translate)\(\s*'([A-Za-z0-9_.]+\.[A-Za-z0-9_]+)'/g)) {
      const params = calls.get(match[1]) ?? new Set<string>();
      calls.set(match[1], params);
      for (const name of paramNames(source.slice(match.index + match[0].length))) params.add(name);
    }
  };
  walk(fileURLToPath(new URL('../src', import.meta.url)));
  return calls;
}

/** Liest aus `, { a, b: x.y(1, 2) })` die Namen `a` und `b`. */
function paramNames(rest: string): string[] {
  const open = /^\s*,\s*\{/.exec(rest);
  if (!open) return [];
  const parts: string[] = [''];
  let depth = 0;
  for (const ch of rest.slice(open[0].length)) {
    if (ch === '{' || ch === '(' || ch === '[') depth++;
    if (ch === '}' || ch === ')' || ch === ']') {
      if (depth === 0) break;
      depth--;
    }
    if (ch === ',' && depth === 0) parts.push('');
    else parts[parts.length - 1] += ch;
  }
  return parts.map((p) => p.split(':')[0].trim()).filter((p) => /^\w+$/.test(p));
}

const calls = collectCalls();

test('Jeder Textschlüssel im Code ist in allen 8 Sprachen übersetzt', () => {
  assert.ok(calls.size > 500);
  const missing: string[] = [];
  for (const lang of LANGS) {
    setLanguage(lang);
    for (const key of calls.keys()) if (t(key) === key) missing.push(`${lang}:${key}`);
  }
  assert.deepEqual(missing, []);
});

test('Jeder Platzhalter in den Texten wird vom Aufruf gefüllt', () => {
  const open: string[] = [];
  for (const lang of LANGS) {
    setLanguage(lang);
    for (const [key, names] of calls) {
      const text = t(key, Object.fromEntries([...names].map((n) => [n, 'X'])));
      if (/\{[a-zA-Z]+\}/.test(text)) open.push(`${lang}:${key} -> ${text}`);
    }
  }
  assert.deepEqual(open, []);
});
