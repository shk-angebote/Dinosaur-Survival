import test from 'node:test';
import assert from 'node:assert/strict';
import { auraPctOf, packLeaderPct, rallyAuraBonus, rallyAuraPct } from '../src/shared/heroAura.ts';
import { heroPower, volcanoSquadParts, volcanoSquadPower, huntSquadPower } from '../src/shared/combatPower.ts';
import { rallyHeroInfo } from '../src/shared/rallyHeroes.ts';
import { evaluateRallyCombat, type RallyDTO, type RallyParticipantDTO } from '../src/shared/rallyEngine.ts';

const h = (pvp1 = 1, extra: Record<string, unknown> = {}) =>
  ({ unlocked: true, level: 1, stars: 1, starTier: 0, shards: 0, skills: { pvp: [pvp1, 1, 1], pve: [1, 1, 1] }, ...extra }) as never;
const heroes = (kayaLv = 1) => ({ kaya: h(kayaLv), rexar: h(), zara: h() }) as never;
const part = (id: string, over: Partial<RallyParticipantDTO> = {}): RallyParticipantDTO => ({
  playerId: id, name: id, troops: { slinger: 0, rider: 0, clubber: 100 }, totalTroops: 100, power: 1000, joinedAt: 0, claimed: false, ...over,
});

test('Rudelführerin: 5 % bei Stufe 1, +3 % je Stufe, höchstens 20 %', () => {
  assert.equal(packLeaderPct(1), 5);
  assert.equal(packLeaderPct(2), 8);
  assert.equal(packLeaderPct(6), 20);
  assert.equal(packLeaderPct(99), 20);
  assert.equal(packLeaderPct(0), 5);
});

test('Aura gilt nur mit freigeschalteter Kaya im Trupp, mehrere Kayas stapeln nicht', () => {
  assert.equal(auraPctOf(['rexar', 'zara'], heroes(6)), 0);
  assert.equal(auraPctOf(['rexar', 'kaya'], heroes(6)), 20);
  assert.equal(auraPctOf(['kaya'], { kaya: { ...(h(6) as object), unlocked: false } } as never), 0);
  assert.equal(auraPctOf([], heroes(6)), 0);
});

test('Marsch/Vulkan: Heldenkraft aller Helden im Trupp wächst um die Aura', () => {
  const hs = heroes(2);
  const without = volcanoSquadParts(['rexar', 'zara'], {}, hs, undefined);
  const withK = volcanoSquadParts(['rexar', 'zara', 'kaya'], {}, hs, undefined);
  const kayaPlain = heroPower('kaya', (hs as any).kaya, undefined);
  assert.equal(withK.heroBase, Math.round((without.heroBase + kayaPlain * 1.8) * 1.08), 'Kayas eigene Kraft zählt mit „Reißzahn-Sprung“ zu 180 %');
  // Die Aura steckt auch in der Gesamtkraft
  const total = volcanoSquadPower(['rexar', 'zara', 'kaya'], {}, hs, undefined, 0, false);
  assert.equal(total, Math.round(withK.heroBase * (1 + withK.pvpPct / 100)));
});

test('Jagd gegen Dinos (PvE): keine Aura', () => {
  const hs = heroes(6);
  const a = huntSquadPower(['rexar', 'kaya'], { slinger: 0 } as never, null, hs, undefined, 0);
  assert.equal(a.heroBase, heroPower('rexar', (hs as any).rexar, undefined) + heroPower('kaya', (hs as any).kaya, undefined));
});

test('Rallye-Angaben: Starter mit Kaya irgendwo, Mitstreiter nur mit Kaya als Starthelden', () => {
  const hs = heroes(6);
  const pvp = rallyHeroInfo(['rexar', 'kaya'], hs, undefined, [], 'pvp');
  assert.equal(pvp.auraPct, 20);
  assert.equal(pvp.leadAuraPct, 0);
  assert.equal(rallyHeroInfo(['kaya', 'rexar'], hs, undefined, [], 'pvp').leadAuraPct, 20);
  const pve = rallyHeroInfo(['kaya', 'rexar'], hs, undefined, [], 'pve');
  assert.equal(pve.auraPct, 0);
  assert.equal(pve.leadAuraPct, 0);
});

test('Rallye: Aura des Starters und bester Mitstreiter-Kaya wirkt auf alle Helden, höchste zählt', () => {
  const list = [
    part('lead', { heroBase: 1000, auraPct: 8 }),
    part('j1', { heroBase: 500, leadAuraPct: 20, leadHeroPower: 460 }),
    part('j2', { heroBase: 500 }),
  ];
  assert.equal(rallyAuraPct(list, 'lead'), 20);
  assert.equal(rallyAuraBonus(list, 'lead'), 400);
  assert.equal(rallyAuraPct([part('lead', { heroBase: 100 }), part('j', { heroBase: 100, auraPct: 20 })], 'lead'), 0);
  assert.equal(rallyAuraPct([part('lead', { heroBase: 100, auraPct: 5 })], 'lead'), 5);
});

test('Im Rallye-Kampf zählt die Aura zur Gesamtstärke, die Beute bleibt nach Marschstärke', () => {
  const mk = (aura: number) =>
    ({
      leaderId: 'lead', returnDurationMs: 60_000,
      target: { power: 2000, hpMax: 1000, rewardResources: { meat: 100, wood: 0, stone: 0, fur: 0 } },
      participants: [part('lead', { heroBase: 1000, auraPct: aura }), part('j', { heroBase: 0 })],
    }) as unknown as RallyDTO;
  assert.equal(evaluateRallyCombat(mk(0), 0).battleResult.totalRallyPower, 2000);
  assert.equal(evaluateRallyCombat(mk(10), 0).battleResult.totalRallyPower, 2100);
  assert.equal(evaluateRallyCombat(mk(10), 0).battleResult.participantOutcomes.lead.loot.meat, 50);
});
