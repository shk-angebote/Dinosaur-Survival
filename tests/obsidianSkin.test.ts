/** Verdiente Skins und der Vorteil im Umkreis des Obsidianvulkans. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { runRouletteCommand } from '../src/server/economyRoulette.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { ROULETTE, emptyRoulette, type RouletteState } from '../src/shared/rouletteRules.ts';
import { obsidianAuraPct, wornSkins } from '../src/shared/skinRules.ts';
import { getTroopTrainingDurationSec } from '../src/shared/troopRules.ts';
import { calcHealing } from '../src/shared/healRules.ts';
import { auraWave, recolorObsidian } from '../src/obsidianAura.ts';
import { PAINTED_GROUND, paintedGroundShift } from '../src/paintedEffects.ts';
import { buildPreviewPayload } from '../src/shared/worldPreview.ts';
import { MARCH_SKINS, SETTLEMENT_SKINS, normalizeMarchSkinId, normalizeSettlementSkinId } from '../src/shared/settlementSkins.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12);
const ledger = (roulette: Partial<RouletteState> = {}): EconomyLedgerDTO => {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1e6, wood: 1e6, stone: 1e6, fur: 1e6 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 20, workers: 0 }, slinger: { level: 10, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 10, inventory: {}, vipPoints: 0, troopTiers: { slinger: {}, clubman: {}, dinorider: {} },
  }, [], 'u', T0, { authoritative: true });
  assert.ok(r.ok);
  return { ...r.ledger, roulette: { ...emptyRoulette(), ...roulette } };
};
const run = (l: EconomyLedgerDTO, type: string, targetId?: string) => runRouletteCommand(l, { type, targetId } as any, T0) as any;

test('Obsidianvulkan erst mit 200 Fragmenten, dann an- und ablegen', () => {
  const l = ledger({ fragments: 199, wearsVolcano: true });
  assert.deepEqual(wornSkins(l.roulette), {});
  assert.equal(run(l, 'skin_select', 'obsidian_volcano').code, 'skin_locked');
  const full = ledger({ fragments: 200 });
  assert.deepEqual(wornSkins(full.roulette), {});
  assert.equal(run(full, 'skin_select', 'obsidian_volcano').ok, true);
  assert.deepEqual(wornSkins(full.roulette), { skin: 'obsidian_volcano' });
  assert.deepEqual(wornSkins(sanitizeLedger(JSON.parse(JSON.stringify(full)))!.roulette), { skin: 'obsidian_volcano' });
  assert.equal(run(full, 'skin_select', 'settlement_off').ok, true);
  assert.deepEqual(wornSkins(full.roulette), {});
  assert.equal(full.roulette!.fragments, 200);
});

test('Marschskin: einmal kaufen, dann frei wechseln', () => {
  const poor = ledger({ points: ROULETTE.marchSkin - 1 });
  assert.equal(run(poor, 'ruler_skin_buy').code, 'ruler_points');
  assert.equal(run(poor, 'skin_select', 'ruler_march').code, 'skin_locked');
  const l = ledger({ points: ROULETTE.marchSkin + 5, fragments: 200, wearsVolcano: true });
  assert.equal(run(l, 'ruler_skin_buy').ok, true);
  assert.equal(l.roulette!.points, 5);
  assert.deepEqual(wornSkins(l.roulette), { skin: 'obsidian_volcano', marchSkin: 'ruler_march' });
  assert.equal(run(l, 'ruler_skin_buy').code, 'owned');
  assert.equal(run(l, 'skin_select', 'march_off').ok, true);
  assert.deepEqual(wornSkins(l.roulette), { skin: 'obsidian_volcano' });
  assert.equal(run(l, 'skin_select', 'ruler_march').ok, true);
  assert.equal(run(l, 'skin_select', 'lava_citadel').code, 'invalid_offer');
});

test('Umkreis: Viereck mit 10 Feldern nach jeder Seite, auch das eigene Dorf, mehrere zählen nicht mehrfach', () => {
  const v = (tileX: number, tileY: number, skin?: 'obsidian_volcano') => ({ tileX, tileY, skin });
  const ring = v(100, 100, 'obsidian_volcano');
  assert.equal(obsidianAuraPct(ring, [ring]), 5);
  assert.equal(obsidianAuraPct(v(110, 100), [ring]), 5);
  assert.equal(obsidianAuraPct(v(106, 108), [ring]), 5);
  assert.equal(obsidianAuraPct(v(111, 100), [ring]), 0);
  assert.equal(obsidianAuraPct(v(110, 90), [ring]), 5); // Ecke
  assert.equal(obsidianAuraPct(v(110, 111), [ring]), 0);
  assert.equal(obsidianAuraPct(v(89, 100), [ring]), 0);
  assert.equal(obsidianAuraPct(v(101, 100), [ring, v(102, 100, 'obsidian_volcano')]), 5);
  assert.equal(obsidianAuraPct(v(101, 100), [v(100, 100)]), 0);
});

test('Der Server bildet im Umkreis schneller aus und heilt schneller, auch bei vollem Allianz-Bonus', () => {
  const train = (auraPct: number) => {
    const r = executeEconomyCommand(ledger(), 'u', { type: 'troop_train', troopType: 'slinger', count: 60 } as any, { auraPct } as any, T0) as any;
    assert.equal(r.response.ok, true, r.response.error);
    const job = Object.values(r.ledger.troops.jobs).flat().find(Boolean) as any;
    return job.endsAt - job.startedAt;
  };
  assert.ok(Math.abs(train(0) / train(5) - 1.05) < 0.01);
  assert.ok(getTroopTrainingDurationSec('slinger', 200, 10, [], 30) < getTroopTrainingDurationSec('slinger', 200, 10, [], 25));
  assert.ok(calcHealing(500, 5, 0, [], 30).durationSec < calcHealing(500, 5, 0, [], 25).durationSec);
  assert.equal(calcHealing(500, 5, 0, [], 99).durationSec, calcHealing(500, 5, 0, [], 30).durationSec);
});

test('Beide Skins sind wählbar und in der Kartenvorschau zu sehen', () => {
  assert.equal(normalizeSettlementSkinId('obsidian_volcano'), 'obsidian_volcano');
  assert.equal(normalizeMarchSkinId('ruler_march'), 'ruler_march');
  assert.ok(SETTLEMENT_SKINS.some((s) => s.id === 'obsidian_volcano') && MARCH_SKINS.some((s) => s.id === 'ruler_march'));
  const p = buildPreviewPayload({
    settlements: [{ uid: 'a', tribeName: 'A', tileX: 5, tileY: 5, skin: 'obsidian_volcano', marchSkin: 'ruler_march' }, { uid: 'b', tribeName: 'B', tileX: 50, tileY: 5 }],
    marches: [{ marchId: 'm', uid: 'a', kind: 'hunt', status: 'active', fromX: 1, fromY: 1, toX: 2, toY: 2, startedAt: 0, endsAt: 1000 }],
  } as any, null, 500);
  assert.deepEqual(p.settlements.map((s) => [s.skinId, s.aura]), [['obsidian_volcano', true], [undefined, false]]);
  assert.equal(p.marches![0].marchSkinId, 'ruler_march');
});

test('Lavawelle: startet am Dorf, erreicht den Rand, das Viereck bleibt, dann kommt die nächste', () => {
  assert.deepEqual(auraWave(0), { front: 0, area: 0 });
  assert.deepEqual(auraWave(1.5), { front: 1, area: 1 });
  const next = auraWave(4.6);
  assert.ok(next.front < 0.1 && next.area === 1);
});

test('Gemalte Festung steht mit der Mitte ihrer Grundfläche auf dem Feld', () => {
  const pitch = Math.atan2(1.08, 0.94);
  // Von der Kamera aus liegt die Mitte der Grundfläche so weit über dem Drehpunkt, wie dieser nach vorn geschoben ist
  assert.ok(Math.abs(paintedGroundShift(6.8, pitch) * Math.sin(pitch) - (PAINTED_GROUND.pivot - PAINTED_GROUND.center) * 6.8) < 1e-9);
  assert.ok(paintedGroundShift(6.8, pitch) > 2);
});

test('Umfärben: Stein wird violett, Lava bleibt glühend, Durchsichtiges bleibt', () => {
  const px = new Uint8ClampedArray([120, 120, 120, 255, 255, 140, 30, 255, 9, 9, 9, 0]);
  recolorObsidian(px);
  assert.ok(px[2] > px[0] && px[0] > px[1]);
  assert.ok(px[4] > 240 && px[4] > px[5]);
  assert.deepEqual([...px.slice(8)], [9, 9, 9, 0]);
});
