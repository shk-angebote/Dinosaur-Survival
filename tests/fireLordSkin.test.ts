import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRE_LORD_SKIN_LETHALITY_PCT, crownWinner, fireLordMarchSkin, fireLordSettlementSkin, setLordSkin, type VolcanoLordState } from '../src/shared/volcanoLord';
import { troopBonusPct } from '../src/server/economyCombat';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PersistentWorldStore } from '../src/server/worldStore';
import { FileWorldPersistence } from '../src/server/worldPersistence';
import { MARCH_SKINS, normalizeMarchSkinId } from '../src/shared/settlementSkins';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes';

const volcano = (): VolcanoLordState => ({
  phase: 'peace', garrisonPower: 0, garrisonTroops: { slinger: 0, clubman: 0, dinorider: 0 }, lordUid: 'anna'
});

test('Nur der Feuerfürst kann seinen Marschskin auswählen und abwählen', () => {
  const v = volcano();
  assert.equal(setLordSkin(v, 'ben', true).ok, false);
  assert.equal(fireLordMarchSkin(v, 'anna'), undefined);
  assert.equal(setLordSkin(v, 'anna', true).ok, true);
  assert.equal(fireLordMarchSkin(v, 'anna'), 'fire_lord');
  assert.equal(fireLordMarchSkin(v, 'ben'), undefined);
  assert.equal(setLordSkin(v, 'anna', false).ok, true);
  assert.equal(fireLordMarchSkin(v, 'anna'), undefined);
});

test('Mit der neuen Krönung endet die Auswahl', () => {
  const v = volcano();
  setLordSkin(v, 'anna', true);
  crownWinner(v, { key: 'u:anna', name: 'Anna' }, null);
  assert.equal(fireLordMarchSkin(v, 'anna'), undefined);
});

test('Der ausgewählte Skin steht in der Skin-Liste und gibt 1,5 % auf den Trupp', () => {
  assert.equal(normalizeMarchSkinId('fire_lord'), 'fire_lord');
  assert.ok(MARCH_SKINS.some((s) => s.id === 'fire_lord'));
  const store = new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'skin-'))));
  store.setEconomyLedger('anna', { vip: { points: 0 } } as unknown as EconomyLedgerDTO);
  const base = troopBonusPct(store.getEconomyLedger('anna')!);
  store.volcanoState.lordUid = 'anna';
  setLordSkin(store.volcanoState, 'anna', true);
  assert.equal(troopBonusPct(store.getEconomyLedger('anna')!), base + FIRE_LORD_SKIN_LETHALITY_PCT);
  setLordSkin(store.volcanoState, 'anna', false);
  assert.equal(troopBonusPct(store.getEconomyLedger('anna')!), base);
});

test('Die Lava-Zitadelle gehört wie der Marschskin nur dem Feuerfürsten und endet mit der Krönung', () => {
  const v = volcano();
  assert.equal(setLordSkin(v, 'ben', true, 'settlement').ok, false);
  assert.equal(setLordSkin(v, 'anna', true, 'settlement').ok, true);
  assert.equal(fireLordSettlementSkin(v, 'anna'), 'lava_citadel');
  assert.equal(fireLordSettlementSkin(v, 'ben'), undefined);
  assert.equal(fireLordMarchSkin(v, 'anna'), undefined); // getrennt wählbar
  crownWinner(v, { key: 'u:anna', name: 'Anna' }, null);
  assert.equal(fireLordSettlementSkin(v, 'anna'), undefined);
});
