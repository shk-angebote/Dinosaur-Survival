import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import {
  TILE_FREE, getAllBaseDinos, getAllBaseNodePoints, generateDenseSpawns, getStaticWorldTileState, createInitialDinoWorld,
  WORLD_GRID_COLS, WORLD_GRID_ROWS, type DinoEngagementDTO,
} from '../src/shared/worldDinos.ts';
import { engageDino, releaseDino, sanitizeDinoWorld, settleDinos } from '../src/server/dinoWorld.ts';

const Browser = BrowserModule as any;
const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const claim = (over: Partial<DinoEngagementDTO> = {}): DinoEngagementDTO => ({ uid: 'a', marchId: 'm1', arriveAt: T0 + 60_000, victory: true, ...over });
function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const dist = (a: { xPct: number; yPct: number }, b: { xPct: number; yPct: number }) =>
  Math.hypot(((a.xPct - b.xPct) / 100) * WORLD_GRID_COLS, ((a.yPct - b.yPct) / 100) * WORLD_GRID_ROWS);

test('Startdinos: identisch mit dem bisherigen Browser-Code (alle 40, Sammelstellen auch)', () => {
  Browser.populateDenseWorldSpawns();
  const mine = getAllBaseDinos();
  assert.equal(mine.length, 40);
  assert.deepEqual(mine, Browser.WORLD_DINOS.map((d: any) => ({ id: d.id, speciesId: d.speciesId, defaultLevel: d.defaultLevel, xPct: d.xPct, yPct: d.yPct, respawnSec: d.respawnSec })));
  const nodes = getAllBaseNodePoints();
  assert.equal(nodes.length, 48);
  assert.deepEqual(nodes, Browser.WORLD_NODES.map((n: any) => ({ id: n.id, xPct: n.xPct, yPct: n.yPct })));
  assert.deepEqual(generateDenseSpawns().nodes.map((n) => n.level), Browser.WORLD_NODES.slice(10).map((n: any) => n.level));
});

test('Startdinos: gültige Art und Stufe, die erzeugten stehen auf freiem Gelände', () => {
  for (const d of Object.values(createInitialDinoWorld(T0))) {
    const sp = DINO_SPECIES.find((s) => s.id === d.speciesId)!;
    assert.ok(sp, d.id);
    assert.ok(d.level >= sp.levelRange[0] && d.level <= sp.levelRange[1], d.id);
    const gx = Math.floor((d.xPct / 100) * WORLD_GRID_COLS);
    const gy = Math.floor((d.yPct / 100) * WORLD_GRID_ROWS);
    if (Number(d.id.slice(5)) > 10) assert.equal(getStaticWorldTileState(gx, gy), TILE_FREE, d.id); // die 10 handgesetzten dürfen am Rand stehen
  }
});

test('Reservieren: ein Spieler pro Dino, Freigabe nur für den eigenen Trupp', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  assert.equal(engageDino(w, 'dino_3', claim()).ok, true);
  const second: any = engageDino(w, 'dino_3', claim({ uid: 'b', marchId: 'm2' }));
  assert.equal(second.ok, false);
  assert.equal(second.code, 'dino_busy');
  assert.equal((engageDino(w, 'dino_99', claim()) as any).code, 'no_dino');
  releaseDino(w, 'dino_3', 'm2');
  assert.ok(w.dino_3.engagedBy, 'fremde Freigabe wirkt nicht');
  releaseDino(w, 'dino_3', 'm1');
  assert.equal(w.dino_3.engagedBy, undefined);
});

test('Ankunft: Sieg setzt den Dino neu (für alle sichtbar), Niederlage gibt nur frei', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  const before = structuredClone(w.dino_3);
  engageDino(w, 'dino_3', claim());
  engageDino(w, 'dino_4', claim({ marchId: 'm2', victory: false }));
  assert.deepEqual(settleDinos(w, T0 + 59_999, [], seededRand(1)).filter((d) => d.engagedBy), [], 'vor der Ankunft passiert bei den Jagden nichts');
  assert.ok(w.dino_3.engagedBy && w.dino_4.engagedBy);
  const changed = settleDinos(w, T0 + 60_000, [], seededRand(1));
  assert.deepEqual(changed.map((d) => d.id).filter((id) => id === 'dino_3' || id === 'dino_4').sort(), ['dino_3', 'dino_4']);
  assert.equal(w.dino_3.engagedBy, undefined);
  assert.equal(w.dino_3.spawnVersion, 1);
  assert.equal(w.dino_3.updatedAt, T0 + 60_000);
  assert.ok(w.dino_3.xPct !== before.xPct || w.dino_3.yPct !== before.yPct);
  assert.equal(w.dino_4.engagedBy, undefined);
  assert.equal(w.dino_4.spawnVersion, 0, 'Niederlage: Dino bleibt, wo er ist');
  assert.equal(w.dino_4.level, 6);
  assert.equal(engageDino(w, 'dino_4', claim({ marchId: 'm3' })).ok, true, 'danach wieder jagdbar');
});

test('Neusetzen: immer freies Gelände, gültige Stufe, Abstand zu anderen Dinos und Dörfern', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  const settlements = [{ tileX: 300, tileY: 700 }, { tileX: 800, tileY: 400 }];
  const rand = seededRand(7);
  for (let i = 0; i < 300; i++) {
    const id = `dino_${1 + (i % 40)}`;
    engageDino(w, id, claim({ marchId: `m${i}`, arriveAt: T0 + i }));
    settleDinos(w, T0 + i, settlements, rand);
    const d = w[id];
    const sp = DINO_SPECIES.find((s) => s.id === d.speciesId)!;
    assert.ok(d.level >= sp.levelRange[0] && d.level <= sp.levelRange[1]);
    assert.equal(getStaticWorldTileState(Math.floor((d.xPct / 100) * WORLD_GRID_COLS), Math.floor((d.yPct / 100) * WORLD_GRID_ROWS)), TILE_FREE);
    for (const o of Object.values(w)) if (o.id !== id) assert.ok(dist(d, o) >= 20, `${id} zu nah an ${o.id}`);
    for (const s of settlements) assert.ok(Math.hypot((d.xPct / 100) * WORLD_GRID_COLS - (s.tileX + 1), (d.yPct / 100) * WORLD_GRID_ROWS - (s.tileY + 1)) >= 23);
  }
});

test('Speichern/Laden: übersteht, kaputte Einträge fallen auf den Startstand zurück', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  engageDino(w, 'dino_5', claim());
  settleDinos(w, T0 + 60_000, [], seededRand(3));
  engageDino(w, 'dino_6', claim({ marchId: 'm9' }));
  const back = sanitizeDinoWorld(JSON.parse(JSON.stringify(w)), T0);
  assert.deepEqual(back, w);
  const bad = JSON.parse(JSON.stringify(w));
  bad.dino_7 = { ...bad.dino_7, level: 99 };
  bad.dino_8 = { ...bad.dino_8, speciesId: 'nix' };
  bad.dino_9 = { ...bad.dino_9, xPct: 500 };
  const fixed = sanitizeDinoWorld(bad, T0);
  const start = createInitialDinoWorld(T0);
  assert.deepEqual(fixed.dino_7, start.dino_7);
  assert.deepEqual(fixed.dino_8, start.dino_8);
  assert.deepEqual(fixed.dino_9, start.dino_9);
  assert.equal(Object.keys(sanitizeDinoWorld({}, T0)).length, 40);
  assert.equal(WORLD_GRID_ROWS, 1200);
});

test('Festpunkt: Prüfsumme der Startwelt (Stand 28.12.2026: dino_11 und node_15 stehen am Ufer statt im Bach, sonst unverändert)', () => {
  const h = (o: unknown) => createHash('sha1').update(JSON.stringify(o)).digest('hex');
  assert.equal(h(getAllBaseDinos()), '3638e0b5eff65d73dbf46c215d52867451618b6f');
  assert.equal(h(getAllBaseNodePoints()), '9799667a0c0ca83e5beed055155e75f035911a20');
});
