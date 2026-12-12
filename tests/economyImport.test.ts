import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFreshImport, importMode } from '../src/server/economyImport.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
function freshBlob(): any {
  const buildings: any = {};
  for (const id of ['bonfire', 'lumber', 'quarry', 'hunter', 'hut', 'slinger', 'clubman', 'dinorider', 'hero_cave', 'workshop', 'scout', 'infirmary', 'graveyard', 'marketplace', 'warehouse', 'barricade']) buildings[id] = { level: 0, workers: 0 };
  return {
    resources: { meat: 100, wood: 160, stone: 50, fur: 35 }, ember: 92, morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings,
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 0, vipPoints: 0, stamina: 120,
    troopTiers: { slinger: { 1: 0 }, clubman: { 1: 0 }, dinorider: { 1: 0 } },
    heroes: { zara: { unlocked: false, level: 1, stars: 1 } }, inventory: { bones: 0, gearChest: 0 }, equipmentBag: [],
  };
}
const bad = (mut: (b: any) => void) => { const b = freshBlob(); mut(b); return checkFreshImport(b).ok; };

test('Frischer Startstand wird akzeptiert', () => {
  assert.equal(checkFreshImport(freshBlob()).ok, true);
});

test('Gefälschte Erstübernahme wird abgelehnt', () => {
  assert.equal(bad((b) => { b.resources.meat = 1e9; }), false, 'Rohstoffe');
  assert.equal(bad((b) => { b.sapphires = 5000; }), false, 'Saphire');
  assert.equal(bad((b) => { b.vipPoints = 5000; }), false, 'VIP');
  assert.equal(bad((b) => { b.pop.total = 500; }), false, 'Bewohner');
  assert.equal(bad((b) => { b.stamina = 5000; }), false, 'Ausdauer');
  assert.equal(bad((b) => { b.troopTiers.slinger[1] = 10000; }), false, 'Truppen');
  assert.equal(bad((b) => { b.troopTiers.slinger[8] = 50; }), false, 'Truppen hoher Rang');
  assert.equal(bad((b) => { b.heroes.zara = { unlocked: true, level: 50 }; }), false, 'Heldenstufe');
  assert.equal(bad((b) => { b.heroes.a = { unlocked: true, level: 1 }; b.heroes.b = { unlocked: true, level: 1 }; }), false, 'zwei Helden');
  assert.equal(bad((b) => { b.buildings.bonfire.level = 30; }), false, 'Gebäudestufe');
  assert.equal(bad((b) => { for (const k of Object.keys(b.buildings)) b.buildings[k].level = 2; }), false, 'Stufen-Summe');
  assert.equal(bad((b) => { b.inventory.gearChest = 999; }), false, 'Gegenstand');
  assert.equal(bad((b) => { b.equipmentBag = new Array(500).fill({}); }), false, 'Ausrüstung');
});

test('Kleine Anfangsfortschritte bleiben erlaubt', () => {
  assert.equal(bad((b) => { b.resources.wood = 900; b.buildings.bonfire.level = 1; b.troopTiers.slinger[1] = 5; b.heroes.zara = { unlocked: true, level: 1 }; b.inventory.bones = 3; }), true);
});

test('Modus: Live-Betrieb = fresh, sonst open, Schalter schlägt Voreinstellung', () => {
  assert.equal(importMode({}), 'open');
  assert.equal(importMode({ NODE_ENV: 'production' }), 'fresh');
  assert.equal(importMode({ NODE_ENV: 'production', ECONOMY_IMPORT: 'open' }), 'open');
  assert.equal(importMode({ ECONOMY_IMPORT: 'fresh' }), 'fresh');
});

test('Erster Abgleich: fresh lehnt gefälschten Stand ab, open und Folgeabgleich nicht', () => {
  const forged = freshBlob(); forged.resources.meat = 1e9; forged.sapphires = 99999;
  const r = reconcileEconomy(undefined, forged, [], 'u', T0, { authoritative: true, importMode: 'fresh' });
  assert.equal(r.ok, false);
  assert.equal((r as any).code, 'import_rejected');
  assert.equal(reconcileEconomy(undefined, forged, [], 'u', T0, { authoritative: true, importMode: 'open' }).ok, true);
  assert.equal(reconcileEconomy(undefined, freshBlob(), [], 'u', T0, { authoritative: true, importMode: 'fresh' }).ok, true, 'frischer Stand geht durch');
  const first: any = reconcileEconomy(undefined, freshBlob(), [], 'u', T0, { authoritative: true, importMode: 'fresh' });
  const next = reconcileEconomy(first.ledger, forged, [], 'u', T0 + 10_000, { authoritative: true, importMode: 'fresh' });
  assert.equal(next.ok, true, 'Folgeabgleich prüft nicht neu (dort gilt die Obergrenze für Gutschriften)');
  assert.equal(reconcileEconomy(undefined, forged, [], 'u', T0, { authoritative: false, importMode: 'fresh' }).ok, true, 'Feuerschalter aus: keine Prüfung');
});

test('Einzelgrenzen greifen jeweils für sich', () => {
  assert.equal(bad((b) => { b.buildings.bonfire.level = 3; }), false, 'eine Stufe 3 (Summe noch klein)');
  assert.equal(bad((b) => { b.inventory.bones = 21; }), false, 'ein Gegenstand 21 (Summe klein)');
  assert.equal(bad((b) => { for (let i = 0; i < 11; i++) b.inventory['item' + i] = 19; }), false, 'viele kleine Mengen, Summe über 200');
});
