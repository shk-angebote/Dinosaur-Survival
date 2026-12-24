import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { sanitizeNodeWorld } from '../src/server/nodeWorld.ts';
import { ALLIANCE_SKILL_MAP } from '../src/shared/allianceConfig.ts';
import { validateBuildingUpgrade } from '../src/shared/gameEngine.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12);
const UID = 'guest_kennung1';
/** Namen wie "constructor" oder "__proto__" kennt jedes Objekt: Damit "findet" eine Abfrage in jeder Tabelle etwas. */
const BUILTIN = Object.getOwnPropertyNames(Object.prototype);

const dinos = sanitizeDinoWorld(undefined, T0);
const nodes = sanitizeNodeWorld(undefined);
const run = (ledger: EconomyLedgerDTO, command: any, nowMs = T0) => executeEconomyCommand(ledger, UID, command, {}, nowMs, dinos, nodes);

/** Spieler mit einem Jagdtrupp, der noch 10 Minuten unterwegs ist. */
function hunting(): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 5000, wood: 5000, stone: 5000, fur: 5000 }, ember: 80, morale: 100,
    pop: { total: 20, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 100, inventory: { march_boost_50: 1, crateStone: 1 }, vipPoints: 100,
    troopTiers: { slinger: { 1: 100 }, clubman: {}, dinorider: {} }, heroes: { zara: { unlocked: true, level: 1, stars: 1 } },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
  }, [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  const dino = Object.values(dinos).find((d) => !d.engagedBy)!;
  const sent = run(r.ledger, { type: 'hunt_start', expeditionId: 'jagd', targetId: dino.id, huntTroops: { slinger: 20 }, itemIds: [], travelSec: 600 });
  assert.equal(sent.response.ok, true, sent.response.error);
  return sent.ledger;
}

test('Befehle: eingebaute Namen sind keine gültige Kennung, nichts ändert sich', () => {
  const ledger = hunting();
  const before = structuredClone(ledger);
  for (const id of BUILTIN) {
    const commands = [
      { type: 'gather_start', expeditionId: 'm1', targetId: id, huntTroops: { slinger: 5 }, itemIds: [], travelSec: 60 },
      { type: 'march_boost', expeditionId: 'jagd', itemId: id },
      { type: 'open_crate', itemId: id, count: 1 },
      { type: 'vip_use_token', itemId: id, count: 1 },
      { type: 'gear_dismantle', itemIds: ['axt', id] },
      { type: 'troop_heal', injured: JSON.parse(`{"${id}":1}`) },
    ];
    for (const command of commands) {
      const { response, ledger: after } = run(ledger, command, T0 + 2000);
      // Der Server lief danach mit einem veränderten Grundobjekt weiter, bis zum nächsten Neustart
      const leaked = Object.keys(Object.prototype);
      for (const k of leaked) delete (Object.prototype as any)[k];
      const what = `${command.type} mit ${id}`;
      assert.deepEqual(leaked, [], what);
      assert.equal(response.code, 'invalid_id', what);
      assert.deepEqual(after, before, what);
    }
  }
  assert.equal(run(ledger, { type: 'march_boost', expeditionId: 'jagd', itemId: 'march_boost_50' }, T0 + 2000).response.ok, true, 'echte Kennungen gehen weiter');
});

test('Allianz-Forschung, Bauprüfung und Rallye-Ziel: eingebaute Namen finden nichts', () => {
  for (const id of BUILTIN) {
    assert.equal(ALLIANCE_SKILL_MAP[id], undefined, id);
    const check = validateBuildingUpgrade({ buildingId: id, currentLevel: 1, bonfireLevel: 5, resources: { meat: 1e6, wood: 1e6, stone: 1e6, fur: 1e6 } }, T0);
    assert.deepEqual([check.allowed, check.reason], [false, 'Unbekanntes Gebäude.'], id);
  }
  assert.ok(ALLIANCE_SKILL_MAP.territory_infirmary);
  const src = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  assert.match(src, /body\.target\.targetId === 'volcano' \|\| Object\.hasOwn\(worldStore\.nests, body\.target\.targetId\)/);
});
