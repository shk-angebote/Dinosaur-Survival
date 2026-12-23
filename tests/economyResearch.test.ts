import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand, sanitizeResearchState } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { RESEARCH_RULES, calcResearchDuration, checkResearchRequirements } from '../src/shared/researchRules.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';
import { heroResearchBonus } from '../src/shared/heroRules.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_forschung1';

function blob(over: Record<string, unknown> = {}, workshop = { level: 3, workers: 0 }) {
  return {
    resources: { meat: 5000, wood: 5000, stone: 5000, fur: 5000 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: {
      bonfire: { level: 5, workers: 0 },
      hut: { level: 2, workers: 0 },
      hunter: { level: 2, workers: 0 },
      lumber: { level: 2, workers: 0 },
      workshop,
    },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 100,
    inventory: { speedup5m: 3 },
    vipPoints: 0,
    completedTechs: [],
    activeResearch: null,
    ...over,
  };
}
function first(over: Record<string, unknown> = {}, workshop?: { level: number; workers: number }): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over, workshop), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000, ctx = {}) => executeEconomyCommand(l, UID, c, ctx, now) as any;
const sync = (l: EconomyLedgerDTO, over: Record<string, unknown>, now: number) => {
  const r: any = reconcileEconomy(l, blob(over), [], UID, now, { authoritative: true });
  assert.ok(r.ok);
  return r;
};

test('Regeln: Dauer wie im Spiel (Schamanen, Helden, VIP), Mindestdauer 10 s', () => {
  assert.equal(calcResearchDuration('smoking', 0, 0, 0), 40);
  assert.equal(calcResearchDuration('flint', 2, 0.1, 3), Math.round(210 / (1 + 2 * 0.08 + 0.1 + 0.03)));
  assert.equal(calcResearchDuration('smoking', 100, 0.5, 100), 10);
  assert.equal(calcResearchDuration('nope', 0, 0, 0), 0);
});

test('Regeln: Voraussetzungen', () => {
  assert.equal(checkResearchRequirements('smoking', 1, []), null);
  assert.ok(checkResearchRequirements('smoking', 0, []));
  assert.ok(checkResearchRequirements('flint', 2, []), 'Vorgänger fehlt');
  assert.equal(checkResearchRequirements('flint', 2, ['smoking']), null);
  assert.ok(checkResearchRequirements('smoking', 3, ['smoking']), 'schon erforscht');
  assert.ok(checkResearchRequirements('nets', 4, ['traps']), 'zweiter Vorgänger fehlt');
});

test('Abgleich: erster Bericht wird übernommen, danach kann der Browser Forschungen nicht mehr setzen', () => {
  const l = first({ completedTechs: ['smoking'] });
  assert.deepEqual(l.research, { active: null, completed: ['smoking'] });
  assert.deepEqual(l.inputs.completedTechs, ['smoking']);
  const r = sync(l, { completedTechs: ['smoking', 'nets', 'wedges'] }, T0 + 10_000);
  assert.deepEqual(r.ledger.research.completed, ['smoking']);
  assert.deepEqual(r.ledger.inputs.completedTechs, ['smoking'], 'Produktions-Eingabe kommt vom Server');
  assert.deepEqual(r.response.research.completed, ['smoking']);
});

test('research_start: Kosten, Dauer nach Serverregeln, nur eine Forschung gleichzeitig', () => {
  const l = first({}, { level: 3, workers: 2 });
  const r = cmd(l, { type: 'research_start', techId: 'smoking' });
  assert.equal(r.response.ok, true);
  const dur = calcResearchDuration('smoking', 2, 0, 0);
  assert.equal(r.ledger.research.active.endsAt, T0 + 1000 + dur * 1000);
  assert.ok(l.resources.wood - r.ledger.resources.wood >= 40, 'Holzkosten abgezogen');
  assert.ok(l.resources.meat - r.ledger.resources.meat >= 15, 'Fleischkosten abgezogen');
  assert.equal(cmd(r.ledger, { type: 'research_start', techId: 'axes' }).response.code, 'busy');
});

test('research_start: Ablehnungsgründe', () => {
  const l = first();
  assert.equal(cmd(l, { type: 'research_start', techId: 'quatsch' }).response.code, 'invalid_tech');
  assert.equal(cmd(l, { type: 'research_start', techId: 'flint' }).response.code, 'requirements');
  const poor = first({ resources: { meat: 0, wood: 0, stone: 0, fur: 0 } });
  assert.equal(cmd(poor, { type: 'research_start', techId: 'smoking' }).response.code, 'cost');
  const lowWs = first({}, { level: 0, workers: 0 });
  assert.equal(cmd(lowWs, { type: 'research_start', techId: 'smoking' }).response.code, 'requirements');
});

test('research_start: Helden-Bonus aus der Anfrage zählt nicht, nur der Held im Buch (Fund M1)', () => {
  const l = first();
  const plain = cmd(l, { type: 'research_start', techId: 'axes' }, T0 + 1000, {});
  const cheat = cmd(l, { type: 'research_start', techId: 'axes' }, T0 + 1000, { heroResearchPct: 99 });
  assert.equal(cheat.ledger.research.active.endsAt, plain.ledger.research.active.endsAt);
  const withHero: EconomyLedgerDTO = structuredClone(l);
  withHero.heroes = { ...(withHero.heroes ?? {}), aurelia: { unlocked: true, level: 1, stars: 1, starTier: 0, shards: 0, skills: { pvp: [1, 1, 1], pve: [1, 1, 1] } } } as any;
  const hero = cmd(withHero, { type: 'research_start', techId: 'axes' }, T0 + 1000, {});
  assert.ok(hero.ledger.research.active.endsAt < plain.ledger.research.active.endsAt, 'Aurelia im Buch beschleunigt die Forschung');
});

test('heroResearchBonus: gleiche Rechnung wie der Browser (Aurelia 14 %, +25 % je Stern, +3 % je Stufe)', () => {
  const h = (level: number, stars: number, starTier = 0) => ({ aurelia: { unlocked: true, level, stars, starTier, shards: 0, skills: { pvp: [1, 1, 1], pve: [1, 1, 1] } } }) as any;
  assert.equal(heroResearchBonus(undefined), 0);
  assert.equal(heroResearchBonus({ aurelia: { ...h(1, 1).aurelia, unlocked: false } } as any), 0);
  assert.equal(heroResearchBonus(h(1, 1)), 0.14);
  assert.equal(heroResearchBonus(h(10, 3)), Math.round(14 * (1 + 2 * 0.25 + 9 * 0.03)) / 100);
  assert.equal(heroResearchBonus(h(1, 2, 1)), Math.round(14 * (1 + (1 + 1 / 5) * 0.25)) / 100);
  assert.equal(heroResearchBonus(h(50, 5)), Math.round(14 * (1 + 4 * 0.25 + 49 * 0.03)) / 100);
});

test('Fertigstellung nach Serverzeit: Forschung zählt, Belohnung im Server-Konto, Produktion ändert sich', () => {
  const l = first({}, { level: 3, workers: 0 });
  const s = cmd(l, { type: 'research_start', techId: 'smoking' });
  const endsAt = s.ledger.research.active.endsAt;
  const before = sync(s.ledger, {}, endsAt - 1000);
  assert.equal(before.ledger.research.completed.length, 0);
  const r = sync(s.ledger, { completedTechs: [] }, endsAt + 1000);
  assert.deepEqual(r.ledger.research.completed, ['smoking']);
  assert.equal(r.ledger.research.active, null);
  assert.equal(r.response.completedResearch.length, 1);
  assert.equal(r.response.completedResearch[0].techId, 'smoking');
  assert.equal(r.ledger.sapphires, 105);
  assert.equal(r.ledger.inventory.bones, 1);
  assert.equal(r.ledger.inventory.heroXp, 120);
  assert.deepEqual(r.ledger.inputs.completedTechs, ['smoking']);
  assert.equal(r.response.sapphireCorrection, 0);
  const again = sync(r.ledger, { completedTechs: ['smoking'], sapphires: 105, inventory: { speedup5m: 3, bones: 1, heroXp: 120 } }, endsAt + 11_000);
  assert.equal(again.response.completedResearch, undefined, 'keine zweite Belohnung');
  assert.equal(again.ledger.sapphires, 105);
});

test('Auch nach langer Offline-Zeit wird die Forschung zum richtigen Zeitpunkt fertig', () => {
  const l = first();
  const s = cmd(l, { type: 'research_start', techId: 'axes' });
  const r = sync(s.ledger, {}, T0 + 7 * 86_400_000);
  assert.deepEqual(r.ledger.research.completed, ['axes']);
});

test('research_finish_free: nur bei kleinem Rest', () => {
  const l = first();
  const s = cmd(l, { type: 'research_start', techId: 'axes' }); // 240 s
  assert.equal(cmd(s.ledger, { type: 'research_finish_free' }, T0 + 2000).response.code, 'too_long');
  const done = cmd(s.ledger, { type: 'research_finish_free' }, T0 + 1000 + 240_000 - 20_000);
  assert.equal(done.response.ok, true);
  assert.deepEqual(done.ledger.research.completed, ['axes']);
  assert.equal(done.response.completedResearch.length, 1);
});

test('research_speedup_item: Gegenstand wird verbraucht, Überschuss gemeldet, fehlender Gegenstand abgelehnt', () => {
  const l = first();
  const s = cmd(l, { type: 'research_start', techId: 'smoking' });
  const a = cmd(s.ledger, { type: 'research_speedup_item', itemId: 'speedup5m' }, T0 + 2000);
  assert.equal(a.response.ok, true);
  assert.equal(a.ledger.inventory.speedup5m, 2);
  assert.deepEqual(a.ledger.research.completed, ['smoking']);
  assert.ok(a.response.excessSec > 200);
  assert.equal(a.response.completedResearch.length, 1);
  const none = first({ inventory: {} });
  const s2 = cmd(none, { type: 'research_start', techId: 'smoking' });
  assert.equal(cmd(s2.ledger, { type: 'research_speedup_item', itemId: 'speedup5m' }, T0 + 2000).response.code, 'no_item');
  assert.equal(cmd(s.ledger, { type: 'research_speedup_item', itemId: 'crateMeat' }, T0 + 2000).response.code, 'invalid_item');
});

test('research_speedup_sapphires: Preis nach Restzeit, reicht oder nicht', () => {
  const l = first({ sapphires: 1 });
  const s = cmd(l, { type: 'research_start', techId: 'axes' }); // 240 s
  assert.equal(cmd(s.ledger, { type: 'research_speedup_sapphires' }, T0 + 2000).response.code, 'sapphires');
  const rich = first({ sapphires: 50 });
  const s2 = cmd(rich, { type: 'research_start', techId: 'axes' });
  const r = cmd(s2.ledger, { type: 'research_speedup_sapphires' }, T0 + 1000 + 60_000);
  assert.equal(r.response.ok, true);
  assert.equal(r.response.sapphiresSpent, 6); // 180 s Rest = 6 Saphire
  assert.deepEqual(r.ledger.research.completed, ['axes']);
});

test('Befehle ohne Forschungs-Konto werden abgelehnt; Speichern/Laden', () => {
  const l = first();
  const noRes = { ...l };
  delete (noRes as any).research;
  assert.equal(cmd(noRes, { type: 'research_start', techId: 'smoking' }).response.code, 'no_research');
  const s = cmd(l, { type: 'research_start', techId: 'smoking' });
  const back = sanitizeLedger(JSON.parse(JSON.stringify(s.ledger)));
  assert.deepEqual(back!.research!.active, s.ledger.research!.active);
  assert.deepEqual(sanitizeResearchState({ active: { techId: 'x', startedAt: 1, endsAt: 2 }, completed: ['smoking', 'smoking', 'zz', 5] }), { active: null, completed: ['smoking'] });
});

test('Tabelle: alle Forschungen haben Kosten, Dauer und gültige Vorgänger', () => {
  for (const [id, r] of Object.entries(RESEARCH_RULES)) {
    assert.ok(r.duration > 0 && Object.keys(r.cost).length > 0, id);
    for (const req of r.reqTechs) assert.ok(req in RESEARCH_RULES, `${id} braucht ${req}`);
  }
});
