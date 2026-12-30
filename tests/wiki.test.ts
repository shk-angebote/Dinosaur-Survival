/** Spieler-Wiki: Seiten kommen aus den Spielregeln, jeder Link führt irgendwohin, Eingaben werden entschärft. */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { createWiki, mountWiki } from '../wiki/wiki.ts';
import { itemSources } from '../wiki/sources.ts';
import { buildingFacts, fmtTime } from '../wiki/buildings.ts';
import { GIFT_ITEMS } from '../src/shared/giftItems.ts';
import { BUILDING_RULES, calcBuildingCost } from '../src/shared/buildingRules.ts';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { getLanguage, setLanguage } from '../src/shared/i18n.ts';

const wiki = createWiki('/w/2');
const num = (n: number) => n.toLocaleString('de-DE');

test('Für jedes Gebäude, jeden Gegenstand und jeden Dino gibt es genau eine Seite', () => {
  const count = (p: string) => [...wiki.pages.keys()].filter((k) => k.startsWith(p)).length;
  assert.deepEqual([count('/gebaeude/'), count('/items/'), count('/dinos/')], [Object.keys(BUILDING_RULES).length, GIFT_ITEMS.length, DINO_SPECIES.length]);
  assert.deepEqual(Object.keys(buildingFacts()).sort(), Object.keys(BUILDING_RULES).sort());
});

test('Alle Links und Sprungziele stimmen, auch unter dem Pfad der zweiten Welt', () => {
  for (const [path, html] of wiki.pages) {
    for (const [, href] of html.matchAll(/(?:href|src|action)="([^"]+)"/g)) {
      assert.ok(href.startsWith('/w/2/') || href.startsWith('#'), `${path}: ${href}`);
      const target = href.split('#')[0].replace(/^\/w\/2\/wiki(\/(en|tr|fr|pl|nl|ko|zh)(?=\/|$))?/, '') || '/';
      if (href.startsWith('/w/2/wiki') && !/\.(css|js|json|webp)$|^\/suche/.test(target)) assert.ok(wiki.pages.has(target), `${path} -> ${href}`);
      const [, anchor] = href.split('#');
      if (anchor && !href.startsWith('#')) assert.ok(wiki.pages.get(target)?.includes(`id="${anchor}"`), `${path} -> ${href}`);
      if (href.startsWith('#')) assert.ok(html.includes(`id="${href.slice(1)}"`), `${path} -> ${href}`);
    }
    assert.doesNotMatch(html, /undefined|NaN|\[object|null</, path);
    assert.doesNotMatch(html, /\son\w+="|<script>/, `${path}: die Schutzregel sperrt eingebettete Skripte`);
    assert.equal(html.match(/<h1/g)?.length, 1, path);
  }
});

test('Die Zahlen sind die des Spiels', () => {
  const lumber = wiki.pages.get('/gebaeude/holzfaeller')!;
  const c = calcBuildingCost('lumber', 25);
  for (const v of Object.values(c)) assert.ok(lumber.includes(`>${num(v)}<`), String(v));
  const raptor = wiki.pages.get('/dinos/velociraptor-rudel')!;
  assert.ok(raptor.includes(`>${num(getDinoCombatPower(DINO_SPECIES[1], 6))}<`));
  assert.match(raptor, /Ist er 35 % stärker/);
  assert.equal(fmtTime(518400 * 1.35), '8 T 2 Std. 24 Min.');
  assert.equal(fmtTime(14), '14 Sek.');
});

test('Jeder Gegenstand nennt mindestens eine Quelle im Spiel, der Shop zählt nicht', () => {
  const sources = itemSources();
  assert.deepEqual(GIFT_ITEMS.map((i) => i.id).filter((id) => !(sources.get(id) ?? []).some((s) => s.area !== 'Shop')), []);
  assert.ok(sources.get('teleportItem')!.some((s) => s.area === 'Jagd'));
});

test('Suche: findet ohne Umlaute und Großschreibung, entschärft Eingaben, sagt bei nichts Bescheid', () => {
  assert.match(wiki.search('HOLZFALLER'), /holzfaeller/);
  assert.match(wiki.search('holzfaeller'), /gebaeude\/holzfaeller/);
  assert.match(wiki.search('t-rex'), /tyrannosaurus/i);
  const bad = wiki.search('"><script>alert(1)</script>');
  assert.doesNotMatch(bad, /<script>alert/);
  assert.match(bad, /Nichts gefunden/);
  assert.match(wiki.search(''), /<form/);
});

test('Das Wiki ändert die Sprache des Servers nicht', () => {
  const before = getLanguage();
  setLanguage('en');
  try {
    const w = createWiki('');
    assert.ok(w.pages.get('/gebaeude/holzfaeller'));
    assert.equal(getLanguage(), 'en');
  } finally {
    setLanguage(before);
  }
});

test('Server: Seiten, Suche, Dateien, fehlende Seiten; das Spiel bleibt unberührt', async () => {
  const app = express();
  mountWiki(app, '');
  app.get('*', (_req, res) => { res.send('SPIEL'); });
  const server = http.createServer(app).listen(0);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const get = async (p: string) => { const r = await fetch(base + p); return { status: r.status, type: r.headers.get('content-type') ?? '', text: await r.text() }; };
  try {
    for (const p of ['/wiki', '/wiki/', '/wiki/gebaeude', '/wiki/gebaeude/', '/wiki/suche?q=raptor']) assert.equal((await get(p)).status, 200, p);
    assert.match((await get('/wiki/wiki.css')).type, /css/);
    assert.match((await get('/wiki/wiki.js')).type, /javascript/);
    assert.ok(JSON.parse((await get('/wiki/index.json')).text).length > 70);
    const missing = await get('/wiki/gibt-es-nicht');
    assert.deepEqual([missing.status, /Startseite/.test(missing.text)], [404, true]);
    assert.equal((await get('/wiki/suche?q=a&q=b')).status, 200);
    assert.equal((await get('/wiki/..%2f..%2fpackage.json')).status, 404);
    assert.equal((await get('/')).text, 'SPIEL');
    assert.equal((await get('/wikinger')).text, 'SPIEL');
  } finally {
    server.close();
  }
});
