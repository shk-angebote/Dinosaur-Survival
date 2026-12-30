/** Wiki in acht Sprachen: Kein Satz fehlt, kein Wert geht verloren, und alle Sprachen haben dieselben Seiten und Links. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import express from 'express';
import { createWiki, mountWiki, type Wiki } from '../wiki/wiki.ts';
import { WIKI_LANGUAGES, usedTexts, type WikiLanguage } from '../wiki/i18n.ts';
import { setLanguage } from '../src/shared/i18n.ts';
import { CAVE_BATTLE } from '../src/shared/caveBattle.ts';

const LANGS = Object.keys(WIKI_LANGUAGES) as WikiLanguage[];
const FOREIGN = LANGS.filter((l) => l !== 'de');
setLanguage('de');
const wikis = Object.fromEntries(LANGS.map((l) => [l, createWiki('/w/2', l)])) as Record<WikiLanguage, Wiki>;
for (const l of LANGS) { wikis[l].notFound(); wikis[l].search(''); wikis[l].search('zzzzqq'); wikis[l].search('vip'); }
const tables = Object.fromEntries(FOREIGN.map((l) => [l, JSON.parse(fs.readFileSync(new URL(`../wiki/texts/${l}.json`, import.meta.url), 'utf8')) as Record<string, string>]));
const slots = (s: string): string => [...new Set(s.match(/\{\d+\}/g))].sort().join();
/** Adressen einer Seite ohne den Sprachteil */
const links = (html: string): string[] => [...html.matchAll(/(?:href|src|action)="([^"]+)"/g)].map(([, h]) => h.replace(/\/wiki\/(?:en|tr|fr|pl|nl|ko|zh)(?=[/#?]|$)/, '/wiki')).sort();

test('Jeder Satz des Wikis ist in jeder Sprache da', () => {
  for (const l of FOREIGN) assert.deepEqual([...usedTexts].filter(([, missing]) => missing.has(l)).map(([key]) => key), [], l);
});

test('Die Tabellen enthalten nur benutzte Sätze und jeden Wert genau wie im Deutschen', () => {
  for (const l of FOREIGN) {
    assert.deepEqual(Object.keys(tables[l]).filter((k) => !usedTexts.has(k)), [], `${l}: nicht mehr benutzt`);
    for (const [key, text] of Object.entries(tables[l])) {
      assert.ok(text.trim(), `${l}: ${key}`);
      assert.equal(slots(text), slots(key), `${l}: ${key}`);
    }
  }
});

test('Alle Sprachen haben dieselben Seiten mit denselben Links', () => {
  for (const l of FOREIGN) {
    assert.deepEqual([...wikis[l].pages.keys()].sort(), [...wikis.de.pages.keys()].sort(), l);
    for (const [path, html] of wikis[l].pages) {
      assert.deepEqual(links(html), links(wikis.de.pages.get(path)!), `${l} ${path}`);
      assert.match(html, new RegExp(`<html lang="${l}">`));
      assert.doesNotMatch(html, /undefined|NaN|\[object|\{\d\}/, `${l} ${path}`);
    }
  }
});

test('Die Sprachauswahl führt auf dieselbe Seite', () => {
  const html = wikis.ko.pages.get('/helden')!;
  for (const l of LANGS) assert.ok(html.includes(`href="/w/2/wiki${l === 'de' ? '' : `/${l}`}/helden" lang="${l}"`), l);
});

test('Suche findet auch in fremder Schrift und ohne Akzente', () => {
  assert.match(wikis.ko.search('벌목장'), /gebaeude\/holzfaeller/);
  assert.match(wikis.zh.search('伐木'), /gebaeude\/holzfaeller/);
  assert.match(wikis.fr.search('evenements'), /\/events/);
  assert.match(wikis.tr.search('İŞARET ATEŞİ'), /gebaeude\/signalfeuer/);
});

test('Sätze mit fester Einzahl passen noch zu den Regeln', () => {
  assert.deepEqual([CAVE_BATTLE.maxCaves, CAVE_BATTLE.maxCavesReigning], [1, 2]);
});

test('Server: Sprachen unter eigener Adresse, Deutsch bleibt unter /wiki', async () => {
  const app = express();
  mountWiki(app, '');
  const server = http.createServer(app).listen(0);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    for (const [path, l] of [['/wiki', 'de'], ['/wiki/en', 'en'], ['/wiki/zh/', 'zh'], ['/wiki/tr/gebaeude', 'tr'], ['/wiki/pl/suche?q=vip', 'pl']]) {
      const res = await fetch(base + path);
      assert.equal(res.status, 200, path);
      assert.match(await res.text(), new RegExp(`<html lang="${l}">`), path);
    }
    assert.equal((await fetch(`${base}/wiki/xx`)).status, 404);
    const missing = await fetch(`${base}/wiki/en/nope`);
    assert.deepEqual([missing.status, /<html lang="en">/.test(await missing.text())], [404, true]);
  } finally {
    server.close();
  }
});
