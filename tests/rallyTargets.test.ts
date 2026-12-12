import test from 'node:test';
import assert from 'node:assert/strict';
import { serverRallyTarget } from '../src/server/rallyTargets.ts';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import { DINO_SPECIES, getDinoCombatPower } from '../src/shared/dinoRules.ts';
import { WORLD_RALLY_TARGETS } from '../src/shared/rallyEngine.ts';

const dinos = () => sanitizeDinoWorld(undefined, Date.UTC(2027, 0, 10));
const forged = (targetId: string) => ({ targetId, targetName: 'Gefälscht', power: 1, hpMax: 1, rewardResources: { meat: 1e9, wood: 1e9, stone: 1e9, fur: 1e9 } });

test('Boss: Werte aus der Server-Liste, Angaben des Browsers zählen nicht', () => {
  for (const boss of WORLD_RALLY_TARGETS) {
    const t = serverRallyTarget(forged(boss.targetId), dinos())!;
    assert.deepEqual(t, { ...boss, hpCurrent: boss.hpMax });
  }
});

test('Boss: die Server-Liste wird nicht mitverändert', () => {
  const id = WORLD_RALLY_TARGETS[0].targetId;
  const meat = WORLD_RALLY_TARGETS[0].rewardResources.meat;
  serverRallyTarget(forged(id), dinos())!.rewardResources.meat = 0;
  assert.equal(WORLD_RALLY_TARGETS[0].rewardResources.meat, meat);
});

test('Karten-Dino: Art und Stufe aus der gemeinsamen Welt, Formeln wie im Browser', () => {
  const world = dinos();
  world.dino_3.level = 20;
  const species = DINO_SPECIES.find((s) => s.id === world.dino_3.speciesId)!;
  const t = serverRallyTarget(forged('map_dino_3_lv1'), world)!;
  const power = Math.max(250, Math.round(getDinoCombatPower(species, 20) * 2.4));
  assert.equal(t.targetId, 'map_dino_3_lv20');
  assert.equal(t.level, 20);
  assert.equal(t.type, 'titan');
  assert.equal(t.icon, species.id);
  assert.equal(t.power, power);
  assert.equal(t.hpMax, power * 5);
  assert.deepEqual(t.rewardResources, { meat: 6250, wood: 4650, stone: 4400, fur: 2880 });
});

test('Unbekannte Ziele werden abgelehnt', () => {
  for (const id of ['boss_erfunden', 'map_dino_999_lv5', 'map___proto___lv5', 'map_constructor_lv1', 'settlement_abc', '']) {
    assert.equal(serverRallyTarget(forged(id), dinos()), null, id);
  }
  assert.equal(serverRallyTarget(undefined, dinos()), null);
  assert.equal(serverRallyTarget({ targetId: 5 }, dinos()), null);
});
