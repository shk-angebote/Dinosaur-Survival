import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

// Sicherheitsprüfung (Fund H1): Die Erstübernahme im Modus "fresh" darf keine Fortschritte aus dem Browser
// übernehmen, die ein frischer Spieler nicht haben kann (Forschung, Ausbau, Erkundung, Tagesserie, Helden-Sterne).

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);

function freshBlob(): any {
  const buildings: any = {};
  for (const id of ['bonfire', 'lumber', 'quarry', 'hunter', 'hut', 'slinger', 'clubman', 'dinorider', 'hero_cave', 'workshop', 'scout', 'infirmary', 'graveyard', 'marketplace', 'warehouse', 'barricade']) buildings[id] = { level: 0, workers: 0 };
  return {
    resources: { meat: 100, wood: 160, stone: 50, fur: 35 }, ember: 92, morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings,
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, vipPoints: 0, stamina: 120,
    troopTiers: { slinger: { 1: 0 }, clubman: { 1: 0 }, dinorider: { 1: 0 } },
    heroes: {}, inventory: { bones: 0, gearChest: 0 }, equipmentBag: [],
  };
}

function importFresh(mut: (b: any) => void): any {
  const b = freshBlob();
  mut(b);
  return reconcileEconomy(undefined, b, [], 'u', T0, { authoritative: true, importMode: 'fresh' });
}

test('Fresh-Import: gefälschte Forschung wird nicht ins Buch übernommen', () => {
  const r = importFresh((b) => { b.completedTechs = ['nets', 'fire_mastery', 'stone_tools']; });
  if (!r.ok) return; // abgelehnt ist ebenfalls in Ordnung
  assert.deepEqual(r.ledger.research?.completed ?? [], [], 'Forschung darf nicht übernommen werden');
  assert.deepEqual(r.ledger.inputs.completedTechs, []);
});

test('Fresh-Import: gefälschter Ausbau auf Stufe 100 wird nicht übernommen', () => {
  const r = importFresh((b) => { b.activeBuild = { buildingId: 'bonfire', targetLevel: 100, startedAt: T0 - 1e9, endsAt: T0 - 1000 }; });
  if (!r.ok) return;
  assert.equal(r.ledger.build?.slot1 ?? null, null, 'Bauauftrag darf nicht übernommen werden');
});

test('Fresh-Import: gefälschte Erkundungsstufe wird nicht übernommen', () => {
  const r = importFresh((b) => { b.exploration = { season: 2, highestCleared: 50, idleSince: T0 }; });
  if (!r.ok) return;
  assert.equal(r.ledger.exploration?.highestCleared ?? 0, 0, 'Erkundungsstufe darf nicht übernommen werden');
});

test('Fresh-Import: gefälschte Tagesserie wird nicht übernommen', () => {
  const r = importFresh((b) => { b.dailyLogin = { lastClaimDate: '2027-01-09', streak: 90000, totalClaimedDays: 90000 }; });
  if (!r.ok) return;
  assert.ok((r.ledger.daily?.streak ?? 0) <= 1, 'Tagesserie darf nicht übernommen werden');
});

test('Fresh-Import: gefälschte Helden-Sterne und Fähigkeiten werden nicht übernommen', () => {
  const r = importFresh((b) => {
    b.heroes = { zara: { unlocked: true, level: 1, stars: 5, skills: { pvp: [9, 9, 9], pve: [9, 9, 9] } } };
  });
  if (!r.ok) return;
  for (const h of Object.values<any>(r.ledger.heroes ?? {})) {
    assert.ok(h.stars <= 1, 'Sterne dürfen nicht übernommen werden');
    assert.ok([...h.skills.pvp, ...h.skills.pve].every((l: number) => l <= 1), 'Fähigkeiten dürfen nicht übernommen werden');
  }
});
