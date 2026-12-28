import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { sanitizeDinoWorld, settleDinos } from '../src/server/dinoWorld.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);

function blob() {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 }, marketplace: { level: 2, workers: 0 } },
    // 400 Soldaten ohne Helden brauchen die Marschforschung (Grenze 300 → 450)
    economyInputs: { ...structuredClone(NEUTRAL_INPUTS), completedTechs: ['set_march_1', 'set_march_2', 'set_march_3', 'set_march_4', 'set_march_5', 'set_host'] },
    sapphires: 10, inventory: { bones: 1 }, vipPoints: 0,
    troopTiers: { slinger: { 1: 400 }, clubman: {}, dinorider: { 1: 450 } },
    heroes: { zara: { unlocked: true, level: 1, stars: 1 } },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
  };
}
const player = (uid: string): EconomyLedgerDTO => {
  const r: any = reconcileEconomy(undefined, blob(), [], uid, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
};
const hunt = (o: any = {}) => ({ type: 'hunt_start', expeditionId: 'h1', targetId: 'dino_3', huntTroops: { dinorider: 450 }, itemIds: [], travelSec: 60, ...o });
const hunterOf = (w: ReturnType<typeof sanitizeDinoWorld>, dinoId: string) => w[dinoId].engagedBy?.uid;
const run = (l: EconomyLedgerDTO, uid: string, c: any, w: any, now = T0 + 1000) => executeEconomyCommand(l, uid, c, {}, now, w) as any;

test('Art und Stufe kommen aus der Server-Welt, nicht aus der Anfrage', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  const forged = run(player('a'), 'a', hunt({ speciesId: 'compsognathus', dinoLevel: 1 }), w);
  assert.equal(forged.response.code, 'dino_gone', 'schwächer gemeldet als er ist');
  const r = run(player('a'), 'a', hunt(), w);
  assert.equal(r.response.ok, true, JSON.stringify(r.response));
  const job = r.ledger.world.hunts[0];
  assert.equal(job.speciesId, 'velociraptor', 'dino_3 ist ein Raptor');
  assert.equal(job.dinoLevel, 4);
});

test('Ein Dino, ein Trupp: zweiter Spieler wird abgelehnt, andere Dinos gehen', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  const a = run(player('a'), 'a', hunt(), w);
  assert.equal(a.response.ok, true);
  assert.deepEqual(w.dino_3.engagedBy, { uid: 'a', marchId: 'h1', arriveAt: T0 + 1000 + 60_000, victory: a.ledger.world.hunts[0].victory });
  const b = run(player('b'), 'b', hunt({ expeditionId: 'h2' }), w);
  assert.equal(b.response.code, 'dino_busy');
  assert.equal(b.ledger.world.stamina, 100, 'abgelehnt: keine Ausdauer abgezogen');
  assert.equal(run(player('b'), 'b', hunt({ expeditionId: 'h2', targetId: 'dino_4' }), w).response.ok, true);
});

test('Unbekannter Dino und gescheiterter Start reservieren nichts', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  assert.equal(run(player('a'), 'a', hunt({ targetId: 'dino_99' }), w).response.code, 'no_dino');
  const noTroops = run(player('a'), 'a', hunt({ huntTroops: { slinger: 999 } }), w);
  assert.equal(noTroops.response.code, 'invalid_troops');
  assert.equal(w.dino_3.engagedBy, undefined);
});

test('Nach der Ankunft: Sieg setzt den Dino für alle neu, danach wieder jagbar', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  // dino_1 (Compsognathus, Stufe 1) gegen 100 Schleuderer: sicherer Sieg
  const a = run(player('a'), 'a', hunt({ targetId: 'dino_1' }), w);
  assert.equal(a.ledger.world.hunts[0].victory, true);
  const before = { x: w.dino_1.xPct, y: w.dino_1.yPct, v: w.dino_1.spawnVersion };
  assert.equal(run(player('b'), 'b', hunt({ expeditionId: 'h2', targetId: 'dino_1' }), w).response.code, 'dino_busy');
  const changed = settleDinos(w, T0 + 1000 + 60_000, [], Math.random);
  assert.ok(changed.some((d) => d.id === 'dino_1'));
  assert.equal(w.dino_1.spawnVersion, before.v + 1);
  assert.ok(w.dino_1.xPct !== before.x || w.dino_1.yPct !== before.y);
  assert.equal(run(player('b'), 'b', hunt({ expeditionId: 'h2', targetId: 'dino_1' }), w, T0 + 70_000).response.ok, true);
});

test('Zurückgerufen: Der Dino bleibt, wo er ist, und ist sofort wieder für alle frei', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  const a = run(player('a'), 'a', hunt({ targetId: 'dino_1' }), w);
  assert.equal(a.ledger.world.hunts[0].victory, true);
  const before = structuredClone({ ...w.dino_1, engagedBy: undefined });
  const home = run(a.ledger, 'a', { type: 'hunt_recall', expeditionId: 'h1' }, w, T0 + 11_000);
  assert.equal(home.response.ok, true, JSON.stringify(home.response));
  assert.equal(hunterOf(w, 'dino_1'), undefined);
  // Auch zur geplanten Ankunftszeit gilt er nicht als besiegt
  assert.deepEqual(settleDinos(w, T0 + 1000 + 60_000, [], Math.random).filter((d) => d.id === 'dino_1'), []);
  assert.deepEqual({ ...w.dino_1, engagedBy: undefined }, before);

  // Der Nächste jagt ihn; ein zweiter Rückruf des Ersten nimmt ihm den Dino nicht weg, auch nicht mit gleicher Marsch-Kennung
  const b = run(player('b'), 'b', hunt({ targetId: 'dino_1' }), w, T0 + 12_000);
  assert.equal(b.response.ok, true);
  assert.equal(run(home.ledger, 'a', { type: 'hunt_recall', expeditionId: 'h1' }, w, T0 + 13_000).response.code, 'too_late');
  assert.equal(hunterOf(w, 'dino_1'), 'b');
});

test('Zu spät zurückgerufen: Der Dino bleibt im Visier', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  const a = run(player('a'), 'a', hunt({ targetId: 'dino_1' }), w);
  assert.equal(run(a.ledger, 'a', { type: 'hunt_recall', expeditionId: 'h1' }, w, T0 + 1000 + 60_000).response.code, 'too_late');
  assert.equal(hunterOf(w, 'dino_1'), 'a');
});

test('Ohne Dino-Welt (Altverhalten) bleibt der Befehl benutzbar', () => {
  const r = run(player('a'), 'a', hunt({ speciesId: 'compsognathus', dinoLevel: 1 }), undefined);
  assert.equal(r.response.ok, true);
});

test('Nach dem Sieg ist der nächste Dino derselben Kennung auch für den Sieger gleich jagbar', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  const a = run(player('a'), 'a', hunt({ targetId: 'dino_1', huntTroops: { dinorider: 100 } }), w);
  assert.equal(a.ledger.world.hunts[0].victory, true);
  const arrive = T0 + 1000 + 60_000;
  assert.equal(run(a.ledger, 'a', hunt({ expeditionId: 'h2', targetId: 'dino_1', huntTroops: { dinorider: 100 } }), w, arrive - 1).response.code, 'dino_busy', 'der eigene Trupp ist noch auf dem Hinweg');
  settleDinos(w, arrive, [], Math.random);
  const next = run(a.ledger, 'a', hunt({ expeditionId: 'h2', targetId: 'dino_1', speciesId: w.dino_1.speciesId, dinoLevel: w.dino_1.level, huntTroops: { dinorider: 100 } }), w, arrive);
  assert.equal(next.response.ok, true, JSON.stringify(next.response));
  assert.deepEqual(next.ledger.world.hunts.map((h: any) => h.id), ['h1', 'h2'], 'der erste Trupp läuft noch heim');
});

test('Steht dort inzwischen ein anderer Dino, zieht der Trupp nicht los', () => {
  const w = sanitizeDinoWorld(undefined, T0);
  for (const seen of [{ speciesId: 'compsognathus', dinoLevel: 4 }, { speciesId: 'velociraptor', dinoLevel: 3 }]) {
    const r = run(player('a'), 'a', hunt(seen), w);
    assert.equal(r.response.code, 'dino_gone', 'dino_3 ist ein Raptor Stufe 4');
    assert.equal(r.ledger.world.stamina, 100, 'keine Ausdauer abgezogen');
    assert.equal(w.dino_3.engagedBy, undefined);
  }
  assert.equal(run(player('a'), 'a', hunt({ speciesId: 'velociraptor', dinoLevel: 4 }), w).response.ok, true);
});
