import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setLanguage, t } from '../src/shared/i18n.ts';

const LANGS = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];
const sources = ['src/components/OffersShopWidget.tsx', 'src/shared/offersCatalog.ts']
  .map((f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'))
  .join('\n');
const keys = [...new Set([...sources.matchAll(/'(offers\.[A-Za-z0-9_.]*[A-Za-z0-9])'/g)].map((m) => m[1]))];

test('Shop: jeder Textschlüssel ist in allen 8 Sprachen übersetzt', () => {
  const missing: string[] = [];
  for (const lang of LANGS) {
    setLanguage(lang as never);
    for (const key of keys) if (t(key) === key) missing.push(`${lang}:${key}`);
  }
  assert.deepEqual(missing, []);
});

test('Shop: alle Platzhalter werden gefüllt', () => {
  const calls = [...sources.matchAll(/t\(\s*'(offers\.[A-Za-z0-9_.]+)'(?:,\s*\{([^}]*)\})?\s*\)/g)];
  assert.ok(calls.length > 10);
  const open: string[] = [];
  for (const lang of LANGS) {
    setLanguage(lang as never);
    for (const [, key, args] of calls) {
      const params = Object.fromEntries((args ?? '').split(',').map((a) => a.split(':')[0].trim()).filter(Boolean).map((n) => [n, 'X']));
      const text = t(key, params);
      if (/\{[a-zA-Z]+\}/.test(text)) open.push(`${lang}:${key} -> ${text}`);
    }
  }
  assert.deepEqual(open, []);
});
