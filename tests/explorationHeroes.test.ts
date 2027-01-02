/** Erkundung nur mit Helden (0.33.0): Neustart bei Stufe 1, Brief mit der offenen Beute, und wie weit die heutigen Helden kommen. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExplorationSquad as browserSquad, buildExplorationTabHTML, normalizeExplorationState } from '../src/game/exploration.js';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { buildExplorationSquad } from '../src/server/economyCombat.ts';
import { EXPLORATION_RESTART_CODE, sanitizeExplorationState } from '../src/server/economyExploration.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { calcExplorationIdle, EXPLORATION_MAX_STAGE, EXPLORATION_SEASON, explorationWinChance, getExplorationEnemyPower, getExplorationStage } from '../src/shared/explorationConfig.ts';
import { GEAR_MAX_MASTERY, GEAR_MAX_PLUS, GEAR_SLOT_KEYS } from '../src/shared/gearRules.ts';
import { heroPower, heroRoleLabel, huntSquadPower } from '../src/shared/combatPower.ts';
import { HERO_ROSTER, MAX_HERO_LEVEL, MAX_HERO_STARS, MAX_SKILL_LEVEL } from '../src/shared/heroRules.ts';
import { RESEARCH_GREAT, RESEARCH_LEVELS, RESEARCH_LINES } from '../src/shared/researchTree.ts';

const HOUR = 3_600_000;
const blob = (over: Record<string, unknown> = {}): any => ({
  resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
  pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: { bonfire: { level: 4, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 10, inventory: { bones: 1 }, vipPoints: 0, heroes: { zara: { unlocked: true, level: 20 } }, ...over,
});
const sync = (ledger: any, body: any, now: number): any => { const r: any = reconcileEconomy(ledger, body, [], 'x', now, { authoritative: true }); assert.ok(r.ok); return r; };
/** Buch eines Spielers aus der Zeit vor dem Umbau: Stufe 40, Beute seit fünf Stunden nicht abgeholt. */
const oldBook = (now: number, exploration: unknown): any => {
  const l = JSON.parse(JSON.stringify(sync(undefined, blob(), now).ledger));
  l.exploration = exploration;
  return l;
};

test('Neustart: alte Stände fangen bei Stufe 1 an, die offene Beute kommt einmal per Brief', () => {
  const now = Date.now();
  const old = { highestCleared: 40, idleSince: now - 5 * HOUR, battles: 50, wins: 40 };
  const loaded = sanitizeLedger(oldBook(now, old))!;
  assert.equal(loaded.exploration!.highestCleared, 0);
  assert.equal(loaded.exploration!.season, EXPLORATION_SEASON);
  const gift = loaded.pendingGifts![0];
  const idle = calcExplorationIdle(40, old.idleSince, now);
  assert.equal(gift.code, EXPLORATION_RESTART_CODE);
  assert.ok(Math.abs(gift.rewards.resources.meat! - idle.resources.meat) <= 1);
  assert.equal(gift.rewards.items.find((i) => i.id === 'heroXp')!.quantity, idle.items.heroXp);
  assert.ok(gift.rewards.items.every((i) => i.quantity > 0 && i.label !== i.id));
  // Nochmal laden (der Server startet neu, bevor der Spieler kommt): kein zweiter Brief
  const again = sanitizeLedger(JSON.parse(JSON.stringify(loaded)))!;
  assert.deepEqual(again.pendingGifts!.map((g) => g.code), [EXPLORATION_RESTART_CODE]);
  // Beim ersten Abgleich wird die Beute gebucht, auch wenn der Browser noch die alte Stufe meldet
  const r = sync(again, blob({ exploration: old }), now + 1000);
  assert.deepEqual(r.response.giftsDelivered.map((g: any) => g.code), [EXPLORATION_RESTART_CODE]);
  assert.ok(r.ledger.resources.meat >= 1000 + idle.resources.meat - 5);
  assert.equal(r.ledger.inventory.heroXp, idle.items.heroXp);
  assert.equal(r.ledger.exploration.highestCleared, 0);
  assert.equal(r.response.exploration.season, EXPLORATION_SEASON);
  // Danach bleibt der neue Fortschritt erhalten
  r.ledger.exploration.highestCleared = 3;
  const later = sanitizeLedger(JSON.parse(JSON.stringify(r.ledger)))!;
  assert.equal(later.exploration!.highestCleared, 3);
  assert.equal(later.pendingGifts, undefined);
});

test('Neustart: wer noch nie gekämpft hat, bekommt keinen Brief; auch der Browser verwirft alte Stände', () => {
  const now = Date.now();
  assert.equal(sanitizeLedger(oldBook(now, { highestCleared: 0, idleSince: now - HOUR, battles: 0, wins: 0 }))!.pendingGifts, undefined);
  assert.equal(sanitizeExplorationState({ highestCleared: 12, idleSince: 5, battles: 20, wins: 12 }, now).wins, 0);
  assert.equal(normalizeExplorationState({ highestCleared: 12, idleSince: 5 }, now).highestCleared, 0);
  assert.equal(normalizeExplorationState({ season: EXPLORATION_SEASON, highestCleared: 12, idleSince: 5 }, now).highestCleared, 12);
});

test('Ein neuer Held schafft die ersten Stufen, voll ausgebaute Helden von heute kommen nicht bis Stufe 200', () => {
  const reach = (ledger: any, pct: number): number => {
    let s = 0;
    while (s < EXPLORATION_MAX_STAGE) {
      const info = getExplorationStage(s + 1);
      if (explorationWinChance(buildExplorationSquad(ledger, { id: info.speciesId, counterRole: info.counterRole }, undefined, pct)!.power.total / info.enemyPower) <= 0) break;
      s++;
    }
    return s;
  };
  const skills = (n: number) => ({ pvp: [n, n, n], pve: [n, n, n] });
  const fresh = reach({ heroes: { krag: { unlocked: true, level: 1, stars: 1, starTier: 0, shards: 0, skills: skills(1) } }, gear: {}, inputs: {} }, 0);
  assert.ok(fresh >= 3 && fresh <= 12, `neuer Held: Stufe ${fresh}`);
  const gear: any = {};
  const heroes = Object.fromEntries(Object.keys(HERO_ROSTER).map((id) => {
    const equipped = Object.fromEntries(GEAR_SLOT_KEYS.map((slot) => { gear[id + slot] = { id: id + slot, slot, rarity: 'gold', plus: GEAR_MAX_PLUS, mastery: GEAR_MAX_MASTERY }; return [slot, id + slot]; }));
    return [id, { unlocked: true, level: MAX_HERO_LEVEL, stars: MAX_HERO_STARS, starTier: 0, shards: 0, skills: skills(MAX_SKILL_LEVEL), equipped }];
  }));
  const completedTechs = [...RESEARCH_LINES.flatMap((l) => Array.from({ length: RESEARCH_LEVELS }, (_, i) => `${l.key}_${i + 1}`)), ...RESEARCH_GREAT.map((g) => g.key)];
  const best = 30; // mehr bringt kein Begleiter gegen Dinos (companionRules.test.ts)
  const top = reach({ heroes, gear, inputs: { completedTechs }, vip: { points: 1e9 } }, best);
  assert.ok(top >= 150 && top < EXPLORATION_MAX_STAGE, `alles auf Maximum, Begleiter +${best} %: Stufe ${top}`);
});

test('Zu schwache Trupps gewinnen nie, auch nicht durch Wiederholen', () => {
  assert.equal(explorationWinChance(0.71), 0);
  assert.ok(explorationWinChance(0.8) > 0.3);
  assert.equal(explorationWinChance(1), 1);
  assert.ok(getExplorationEnemyPower(2) > getExplorationEnemyPower(1));
});

test('Fenster: Die Aufstellung ergibt genau die angezeigte Gesamtkraft', () => {
  const h = (level: number, n: number) => ({ unlocked: true, level, stars: 2, starTier: 0, shards: 0, skills: { pvp: [1, 1, 1], pve: [n, n, n] } });
  const heroes: any = { kaya: h(39, 6), rexar: h(1, 2), aurelia: h(1, 1) };
  const list = Object.keys(heroes).map((id) => ({ id, name: id, role: heroRoleLabel(id) }));
  const parts = { vip: 15, lord: 0, alliance: 20, companion: 30.6 };
  const techs = RESEARCH_LINES.flatMap((l) => Array.from({ length: RESEARCH_LEVELS }, (_, i) => `${l.key}_${i + 1}`));
  const stage = getExplorationStage(81);
  const squad: any = browserSquad({
    state: { heroes }, heroesList: list, getHeroPower: (x: any, s: any) => heroPower(x.id, s, {}), deployedHeroIds: new Set(), bonusParts: parts, stageInfo: stage,
    computeSquadPower: (ids: string[], t: any, sp: any) => huntSquadPower(ids, t, sp, heroes, {}, 65.6, techs),
  } as any);
  const sum = (key: string) => squad.rows.reduce((a: number, r: any) => a + (r[key] ?? 0), 0);
  const base = squad.heroPowers.reduce((a: number, p: number) => a + p, 0) + sum('add');
  assert.equal(Math.round(base * (1 + sum('pct') / 100)), squad.power);
  assert.deepEqual(squad.rows.map((r: any) => r.label), ['Fähigkeit gegen diesen Gegner', 'Heldenforschung', 'Wildnis-Fähigkeiten', 'Begleiter', 'Allianz', 'VIP', 'Konter-Bonus']);
  const html = (s: any) => (buildExplorationTabHTML as any)({ state: { exploration: { season: 2, highestCleared: 80, idleSince: 0 } }, now: 0, squad: s, busy: false, lastResult: null, resourceLabels: {}, itemName: String, fmtNum: String, fmtInt: String });
  assert.match(html(squad), /Begleiter<\/span><span[^>]*>\+30,6%/);
  assert.match(html(squad), new RegExp(`Gesamtkraft</strong><strong class="mono">${squad.power}<`));
  assert.doesNotMatch(html({ ...squad, heroIds: [], heroes: [], heroPowers: [], rows: [], power: 0 }), /Gesamtkraft/, 'ohne Helden keine Aufstellung');
});
