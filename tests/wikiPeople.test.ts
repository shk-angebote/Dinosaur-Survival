/** Spieler-Wiki, Etappe 2: Helden, Ausrüstung, Forschung, Truppen, Begleiter, VIP und Kampfkraft. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import express from 'express';
import { createWiki, mountWiki } from '../wiki/wiki.ts';
import { HERO_BONUS } from '../wiki/heroes.ts';
import { HERO_NAMES, HERO_ROSTER, heroResearchBonus, createInitialHeroState } from '../src/shared/heroRules.ts';
import { heroPower } from '../src/shared/combatPower.ts';
import { HERO_SKILLS } from '../src/shared/heroSkills.ts';
import { RESEARCH_RULES } from '../src/shared/researchRules.ts';
import { BASE_RESEARCH_IDS, RESEARCH_GREAT, RESEARCH_LINES } from '../src/shared/researchTree.ts';
import { getTroopTrainingCost, TROOP_TIER_LEVELS, TROOP_TYPES } from '../src/shared/troopRules.ts';
import { COMPANION_IDS, companionBonus, PLACEHOLDER_COMPANIONS, sanitizeCompanions } from '../src/shared/companionRules.ts';
import { COMPANION_NAMES } from '../src/game/companionStore.ts';
import { VIP_LEVEL_RULES } from '../src/shared/vipRules.ts';
import { buildingPower } from '../src/shared/powerRules.ts';

const wiki = createWiki('/w/2');
const num = (n: number) => n.toLocaleString('de-DE');
const pageOf = (title: string) => [...wiki.pages.values()].find((h) => h.includes(`<h1>${title}</h1>`))!;

test('Jeder Held, jede Forschung, jede Truppenart und jeder Begleiter hat genau eine Seite', () => {
  const count = (p: string) => [...wiki.pages.keys()].filter((k) => k.startsWith(p)).length;
  assert.deepEqual(
    [count('/helden/'), count('/forschung/'), count('/truppen/'), count('/begleiter/')],
    [Object.keys(HERO_ROSTER).length, BASE_RESEARCH_IDS.length + RESEARCH_LINES.length + RESEARCH_GREAT.length, TROOP_TYPES.length, COMPANION_IDS.length]
  );
  for (const p of ['/ausruestung', '/vip', '/kampfkraft']) assert.ok(wiki.pages.has(p), p);
});

test('Helden-Boni stimmen mit der Helden-Liste des Spiels überein', () => {
  const src = fs.readFileSync(new URL('../src/game/gameRuntime.js', import.meta.url), 'utf8');
  const listText = src.slice(src.indexOf('const HEROES_LIST = ['), src.indexOf('const GEAR_ROLE_INFO'));
  const found = Object.fromEntries([...listText.matchAll(/id: '(\w+)',[\s\S]*?bonusType: '(\w+)',\s*baseBonusPct: (\d+)/g)].map(([, id, type, pct]) => [id, { type, pct: Number(pct) }]));
  assert.deepEqual(HERO_BONUS, found);
  const h = { ...createInitialHeroState(), unlocked: true, level: 50, stars: 5 };
  assert.ok(pageOf(HERO_NAMES.aurelia).includes(`+${Math.round(heroResearchBonus({ aurelia: h }) * 100)} % Forschungstempo`));
});

test('Heldenseiten: Kampfkraft aus den Regeln, alle sechs Fähigkeiten, Kaya nur im Shop', () => {
  for (const id of Object.keys(HERO_ROSTER)) {
    const html = pageOf(HERO_NAMES[id]);
    for (const [level, stars] of [[1, 1], [50, 5]]) assert.ok(html.includes(`>${num(heroPower(id, { ...createInitialHeroState(), unlocked: true, level, stars }, undefined))}<`), `${id} ${level}`);
    assert.equal(html.match(/class="skill"/g)?.length, HERO_SKILLS[id].pvp.length + HERO_SKILLS[id].pve.length, id);
    assert.equal(/nur im Shop/i.test(html), id === 'kaya', id);
  }
});

test('Forschung: Kosten und Vorgänger jeder Stufe stehen auf ihrer Seite', () => {
  const html = pageOf('Fleischwirtschaft');
  for (const v of Object.values(RESEARCH_RULES.eco_meat_5.cost)) assert.ok(html.includes(`>${num(v)}<`), String(v));
  assert.match(html, /\+20 % Fleisch aus der Jagdhütte/);
  assert.match(html, /forschung\/feuerstein-schlag/);
  assert.match(pageOf('Stammesruf'), /\+130\.000 Plätze/);
  assert.match(pageOf('Reiche Ernte'), /Fleischwirtschaft 5/);
});

test('Truppen, VIP und Kampfkraft zeigen die Werte der Regeln', () => {
  const cost = getTroopTrainingCost('dinorider', 100, TROOP_TIER_LEVELS[7]);
  for (const v of Object.values(cost)) assert.ok(pageOf('Dinoreiter').includes(`>${num(v)}<`), String(v));
  const vip = wiki.pages.get('/vip')!;
  for (const r of VIP_LEVEL_RULES) assert.ok(vip.includes(`>${num(r.reqPoints)}<`), String(r.reqPoints));
  assert.ok(wiki.pages.get('/kampfkraft')!.includes(`>${num(buildingPower('bonfire', 25))}<`));
});

test('Begleiter: volle Werte stimmen, vorläufiges Aussehen steht offen dabei', () => {
  for (const id of COMPANION_IDS) {
    const html = pageOf(COMPANION_NAMES[id]);
    const pet = sanitizeCompanions({ pets: { [id]: { unlocked: true, level: 30, stars: 5 } } }).pets[id];
    for (const v of Object.values(companionBonus(id, pet))) assert.ok(html.includes(`${num(v)} %`), `${id} ${v}`);
    assert.equal(/vorläufig/i.test(html), PLACEHOLDER_COMPANIONS.includes(id), id);
  }
});

test('Suche findet Fähigkeiten und Forschungen, Heldenbilder werden ausgeliefert', async () => {
  assert.match(wiki.search('Rudelführerin'), /helden\/kaya/);
  assert.match(wiki.search('schildwall'), /forschung\/schildwall/);
  assert.match(wiki.search('kampfkraft'), /\/kampfkraft"/);
  const app = express();
  mountWiki(app, '');
  const server = http.createServer(app).listen(0);
  try {
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/wiki/helden`;
    for (const id of Object.keys(HERO_ROSTER)) {
      const r = await fetch(`${base}/${id}.webp`);
      assert.deepEqual([r.status, r.headers.get('content-type')], [200, 'image/webp'], id);
      assert.equal(Buffer.from(await r.arrayBuffer()).subarray(8, 12).toString(), 'WEBP');
    }
    assert.equal((await fetch(`${base}/niemand.webp`)).status, 404);
  } finally {
    server.close();
  }
});
