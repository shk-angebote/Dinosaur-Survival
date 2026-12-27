import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { isSpeciesAllowedAt, pickDinoRelocation, createInitialDinoWorld } from '../src/shared/worldDinos.ts';
import { zoneAt, isPointOpen, type WorldPhase } from '../src/shared/worldZones.ts';
import { settleDinos } from '../src/server/dinoWorld.ts';

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
/** Setzt nacheinander `count` Dinos; jeder sieht die vorigen auf der Karte. */
function placeMany(count: number, rand: () => number, allowed?: (gx: number, gy: number) => boolean) {
  const placed: ReturnType<typeof pickDinoRelocation>[] = [];
  for (let i = 0; i < count; i++) placed.push(pickDinoRelocation([], placed, rand, allowed));
  return placed;
}
const inFour = (id: string) => DINO_SPECIES.findIndex((s) => s.id === id) < 4;

test('Startgebiet: nur die ersten 4 Arten, innere Gebiete: alle 8', () => {
  const rand = seededRand(5);
  const seen = { start: new Set<string>(), inner: new Set<string>() };
  for (const r of placeMany(400, rand)) {
    const gx = r.xPct * 12;
    const gy = r.yPct * 12;
    assert.equal(isSpeciesAllowedAt(r.speciesId, gx, gy), true);
    if (zoneAt(gx, gy) === 'start') { assert.ok(inFour(r.speciesId), r.speciesId); seen.start.add(r.speciesId); } else seen.inner.add(r.speciesId);
  }
  assert.equal(seen.start.size, 4);
  assert.equal(seen.inner.size, 8);
});

test('Phase 1: neue Dinos stehen nur im offenen Startgebiet, mit den ersten 4 Arten', () => {
  const phase1: WorldPhase = 1;
  const rand = seededRand(11);
  for (const r of placeMany(400, rand, (gx, gy) => isPointOpen(gx, gy, phase1))) {
    assert.equal(zoneAt(r.xPct * 12, r.yPct * 12), 'start');
    assert.ok(inFour(r.speciesId));
  }
});

test('Phase 2: im zweiten Gebiet erscheinen auch starke Arten', () => {
  const phase2: WorldPhase = 2;
  const rand = seededRand(3);
  let strong = 0;
  for (const r of placeMany(400, rand, (gx, gy) => isPointOpen(gx, gy, phase2))) {
    if (zoneAt(r.xPct * 12, r.yPct * 12) === 'second' && !inFour(r.speciesId)) strong++;
  }
  assert.ok(strong > 100, String(strong));
});

test('Beim Aufräumen werden Dinos im Nebel und falsche Arten im Startgebiet umgesetzt', () => {
  const world = createInitialDinoWorld(0);
  const phase1: WorldPhase = 1;
  const allowed = (gx: number, gy: number) => isPointOpen(gx, gy, phase1);
  settleDinos(world, 1000, [], seededRand(9), undefined, allowed);
  for (const d of Object.values(world)) {
    const gx = d.xPct * 12;
    const gy = d.yPct * 12;
    if (!allowed(gx, gy)) continue; // nur offene Dinos sind jagbar; Nebel-Dinos wurden umgesetzt, siehe unten
    assert.ok(isSpeciesAllowedAt(d.speciesId, gx, gy), d.id);
  }
  assert.equal(Object.values(world).filter((d) => !allowed(d.xPct * 12, d.yPct * 12)).length, 0, 'kein Dino liegt im Nebel');
});
