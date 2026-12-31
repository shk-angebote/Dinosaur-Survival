/** Spieler-Wiki, Etappe 3: Einstieg, Events, Allianz und Angriffe. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWiki } from '../wiki/wiki.ts';
import { itemSources } from '../wiki/sources.ts';
import { ALLIANCE_SKILLS, getSkillXpRequiredForNextLevel } from '../src/shared/allianceConfig.ts';
import { ALLIANCE_LEVEL_EP } from '../src/shared/allianceLevel.ts';
import { BOSS_SCHEDULE } from '../src/shared/bossRules.ts';
import { CAVE_BATTLE, caveGuardianPower } from '../src/shared/caveBattle.ts';
import { CAVE_SPOTS } from '../src/shared/caveSpots.ts';
import { chamberPower, CHAMBER_COUNT } from '../src/shared/dinoCaves.ts';
import { dodoPersonalReward } from '../src/shared/dodoEvent.ts';
import { FIRE_RAIN } from '../src/shared/fireRain.ts';
import { MISSIONS } from '../src/shared/missionRules.ts';
import { pvpBarricade } from '../src/shared/pvpRules.ts';
import { evaluateRallyCombat, WORLD_RALLY_TARGETS, type RallyDTO } from '../src/shared/rallyEngine.ts';
import { SHIELD_ITEMS } from '../src/shared/shieldRules.ts';
import { volcanoGuardianPower } from '../src/shared/volcanoGuardians.ts';
import { WEEKLY_GOALS, WEEKLY_TIERS } from '../src/shared/weeklyRules.ts';
import { WORLD_BOSS } from '../src/shared/worldBossRules.ts';
import { BUILDING_UNLOCK_BONFIRE_LEVEL, FEATURE_UNLOCK_BONFIRE_LEVEL } from '../src/game/villageBuildings.js';
import { BOSS_GUIDE } from '../wiki/events.ts';
import { ALLIANCE_FROM_BONFIRE, TAVERN_FROM_BONFIRE } from '../wiki/start.ts';

const wiki = createWiki('/w/2');
const num = (n: number) => n.toLocaleString('de-DE');
const page = (p: string) => { const h = wiki.pages.get(p); assert.ok(h, `Seite ${p} fehlt`); return h; };
const has = (p: string, ...texts: string[]) => { const h = page(p); for (const t of texts) assert.ok(h.includes(t), `${p}: „${t}“ fehlt`); };

test('Einstieg: alle Schritte der Leiste „Nächstes Ziel“, in ihrer Reihenfolge', () => {
  const html = page('/start');
  const at = MISSIONS.map((m) => html.indexOf(m.text));
  assert.ok(at.every((i) => i > 0));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.equal(ALLIANCE_FROM_BONFIRE, FEATURE_UNLOCK_BONFIRE_LEVEL.alliance);
  assert.equal(TAVERN_FROM_BONFIRE, BUILDING_UNLOCK_BONFIRE_LEVEL.tavern);
});

test('Jedes Event steht in der Übersicht und hat eine eigene Seite', () => {
  const all = ['glutregen', 'dino-hoehlen', 'weltboss', 'vulkan', 'boss-dinos', 'dodo-jagd', 'wochenziele'];
  assert.deepEqual([...wiki.pages.keys()].filter((k) => k.startsWith('/events/')).sort(), all.map((s) => `/events/${s}`).sort());
  for (const s of all) has('/events', `/events/${s}"`);
});

test('Uhrzeiten sind deutsche Winterzeit und kommen aus dem Zeitplan', () => {
  has('/events/glutregen', ...FIRE_RAIN.startHoursUtc.map((h) => `${h + 1} Uhr`));
  has('/events/dino-hoehlen', `${CAVE_BATTLE.startHourUtc + 1} Uhr`, 'Freitag');
  has('/events/weltboss', `Samstag, ${WORLD_BOSS.startHour + 1} Uhr`, 'Sonntag, 21 Uhr');
  has('/events/vulkan', '13 Uhr', '19 Uhr');
  has('/events/wochenziele', 'Montag um 1 Uhr');
});

test('Events: Stärken, Belohnungen und Ziele sind die des Spiels', () => {
  has('/events/dino-hoehlen', num(caveGuardianPower(false)), ...CAVE_SPOTS.map((c) => c.name), ...Array.from({ length: CHAMBER_COUNT }, (_, i) => `>${num(chamberPower(i + 1))}<`));
  has('/events/vulkan', num(volcanoGuardianPower('nest')), num(volcanoGuardianPower('volcano')));
  has('/events/weltboss', `>${num(WORLD_BOSS.personal.base * 2 ** (WORLD_BOSS.personal.maxTier - 1))}<`, ...WORLD_BOSS.places.map((p) => `>${p.sapphires}<`));
  has('/events/wochenziele', ...WEEKLY_GOALS.map((g) => `>${num(g.target)}<`), ...WEEKLY_TIERS.map((t) => num(t.minEach)));
  for (const b of BOSS_SCHEDULE) {
    const t = WORLD_RALLY_TARGETS.find((x) => x.targetId === b.typeId)!;
    has('/events/boss-dinos', t.targetName, `>${num(t.power)}<`, `>${num(t.rewardResources.meat)}<`);
  }
  const r = dodoPersonalReward(50_000, 1);
  has('/events/dodo-jagd', `>${num(r.resources.meat!)}<`, `>${num(r.items.heroXp)}<`);
});

test('Boss-Rallye: die genannten Verluste stimmen mit dem Kampf überein', () => {
  const lossRate = (power: number) => evaluateRallyCombat({
    target: { ...WORLD_RALLY_TARGETS[0], power: 1000 }, leaderId: 'a', participants: [{ playerId: 'a', power, troops: { slinger: 100, rider: 0, clubber: 0 } }],
  } as unknown as RallyDTO).battleResult;
  assert.deepEqual([1000, 2000, 999, 250].map((p) => Math.round(lossRate(p).lossRate * 100)), [15, 5, 35, 60]);
  assert.deepEqual([lossRate(1).participantOutcomes.a.wounded.slinger, lossRate(1).participantOutcomes.a.dead.slinger], [42, 18]);
  has('/events/boss-dinos', '5 bis 15 %', '35 bis 60 %', '30 %');
});

test('Allianz: jede Forschung mit den Punkten jeder Stufe, alle Allianz-Level', () => {
  for (const s of ALLIANCE_SKILLS) {
    has('/allianz/forschung', `id="${s.id.replace(/_/g, '-')}"`);
    for (let l = 0; l < s.maxLevel; l++) has('/allianz/forschung', `>${num(getSkillXpRequiredForNextLevel(s.id, l))}<`);
  }
  has('/allianz', ...ALLIANCE_LEVEL_EP.map((ep) => `>${num(ep)}<`), 'Rekrut', 'Anführer');
  has('/allianz/bauwerke', 'Totempfahl', 'Dodonest', `>${num(36_000)}<`);
});

test('Angriffe: Barrikade und Feuerring', () => {
  const b = pvpBarricade(25);
  has('/angriffe', `>${b.lootCutPct} %<`, `>${b.lossCutPct} %<`, ...Object.values(SHIELD_ITEMS).map((s) => `>${num(s.sapphires)}<`));
});

test('Suche findet die neuen Seiten', () => {
  for (const [q, url] of [['glutregen', 'events/glutregen'], ['weltboss', 'events/weltboss'], ['totem', 'allianz/bauwerke'], ['spähen', 'angriffe'], ['feuerfürst', 'events/vulkan'], ['anfänger', 'start']]) {
    assert.ok(wiki.search(q).includes(`/w/2/wiki/${url}`), q);
  }
});

test('Item-Quellen aus Events führen zur Event-Seite', () => {
  const missing = [...itemSources().values()].flat().filter((s) => s.area === 'Events' && !s.link);
  assert.deepEqual(missing, []);
  has('/items/vulkanasche', '/events/glutregen"');
});

test('Marsch und Rallye: Höchstwerte mit Taverne, Richtwert für jeden Boss, Autobeitritt', () => {
  has('/truppen', '/gebaeude/taverne', '1.800.000');
  has('/events/boss-dinos', '1.800.000', 'Autobeitritt', 'R4 und R5');
  for (const t of WORLD_RALLY_TARGETS) assert.ok(BOSS_GUIDE[t.targetId], t.targetId);
  has('/gebaeude/krankenzelt', 'nur mit Beschleunigern oder Saphiren');
});
