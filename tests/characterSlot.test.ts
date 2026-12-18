import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PER_CHARACTER_KEYS, slotStorageKey } from '../src/services/characterSlot.ts';
import { readFileSync } from 'node:fs';

test('Charakter 2 legt Spielstand und Postfach getrennt ab, Charakter 1 bleibt unverändert', () => {
  assert.equal(slotStorageKey('glut_und_basalt_save_v1', 1), 'glut_und_basalt_save_v1');
  assert.equal(slotStorageKey('glut_und_basalt_save_v1', 2), 'glut_und_basalt_save_v1@c2');
  assert.equal(slotStorageKey('glut_basalt_mailbox_v2', 2), 'glut_basalt_mailbox_v2@c2');
});

test('Geräteweite Einstellungen bleiben gemeinsam (Sprache, Gast-Kennung, Platzwahl)', () => {
  for (const k of ['glut_basalt_lang_v1', 'glut_basalt_guest_uid_v1', 'glut_basalt_guest_recovery_v1', 'ashvale.characterSlot']) {
    assert.equal(slotStorageKey(k, 2), k, k);
  }
});

test('Jede Speicherstelle der Liste kommt im Code wirklich vor (kein Tippfehler)', () => {
  const files = ['src/game/gameRuntime.js', 'src/multiplayerBridge.ts', 'src/shared/mailboxStore.ts', 'src/services/mailboxSync.ts',
    'src/shared/offersCatalog.ts', 'src/shared/giftCodeStore.ts', 'src/services/localAllianceStore.ts', 'src/services/rallyService.ts',
    'src/components/WorldPlayerTargetModal.tsx'];
  const all = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const k of PER_CHARACTER_KEYS) assert.ok(all.includes(`'${k}'`), `Speicherstelle nicht gefunden: ${k}`);
});
