import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { sanitizeLedger } from '../src/server/economyAuthority.ts';
import { FileWorldPersistence } from '../src/server/worldPersistence.ts';
import { PersistentWorldStore } from '../src/server/worldStore.ts';
import { SHIELD_ITEMS, shieldRemainingMs, dropShieldForAttack, effectiveShieldUntil } from '../src/shared/shieldRules.ts';

const T0 = 1_800_000_000_000;
const ledger = (over: Record<string, unknown> = {}) =>
  ({
    atMs: T0,
    resources: { meat: 0, wood: 0, stone: 0, fur: 0 },
    ember: 50,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: {},
    inputs: { completedTechs: [], fireMode: 'normal', hero: { meat: 0, fur: 0, wood: 0, stone: 0, fireSave: 0 }, vipResProdPct: 0, volcano: { active: false, resourceProdPct: 0 }, isVolcanoRuler: false },
    usage: {},
    seenClaimIds: [],
    sapphires: 1000,
    inventory: {},
    ...over,
  }) as any;
const run = (l: any, command: any, ctx: any = {}, at = T0) => executeEconomyCommand(l, 'u1', command, ctx, at);

test('Sieben Feuerringe mit Dauer und Preis', () => {
  assert.deepEqual(
    Object.entries(SHIELD_ITEMS).map(([id, s]) => [id, s.seconds, s.sapphires]),
    [
      ['shield_30m', 1800, 50],
      ['shield_1h', 3600, 80],
      ['shield_2h', 7200, 130],
      ['shield_8h', 28800, 300],
      ['shield_12h', 43200, 400],
      ['shield_24h', 86400, 600],
      ['shield_72h', 259200, 1500],
    ]
  );
});

test('Kaufen: Saphire weg, Schild im Rucksack; ohne genug Saphire nicht', () => {
  const r = run(ledger(), { type: 'shield_buy', itemId: 'shield_8h' });
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.sapphires, 700);
  assert.equal(r.ledger.inventory!.shield_8h, 1);
  assert.equal(r.response.sapphiresSpent, 300);
  const poor = run(ledger({ sapphires: 49 }), { type: 'shield_buy', itemId: 'shield_30m' });
  assert.equal(poor.response.code, 'sapphires');
  assert.equal(poor.ledger.sapphires, 49);
  assert.equal(run(ledger(), { type: 'shield_buy', itemId: 'bones' }).response.code, 'invalid_item');
});

test('Aktivieren: Item weg, Restzeit läuft; ein zweites Schild verlängert', () => {
  const r = run(ledger({ inventory: { shield_1h: 2 } }), { type: 'shield_use', itemId: 'shield_1h' });
  assert.equal(r.response.shieldUntil, T0 + 3_600_000);
  assert.equal(r.ledger.inventory!.shield_1h, 1);
  const again = run({ ...r.ledger, atMs: T0 + 600_000 }, { type: 'shield_use', itemId: 'shield_1h' }, {}, T0 + 600_000);
  assert.equal(again.ledger.shieldUntil, T0 + 600_000 + 3_600_000, 'der neue Ring ersetzt den alten');
  assert.equal(run({ ...again.ledger, atMs: T0 }, { type: 'shield_use', itemId: 'shield_1h' }).response.code, 'no_item');
  assert.equal(shieldRemainingMs(T0 + 5000, T0), 5000);
  assert.equal(shieldRemainingMs(T0 - 1, T0), 0);
  assert.equal(shieldRemainingMs(undefined, T0), 0);
});

test('Spähen: geschütztes Ziel abgelehnt, sonst erlischt der eigene Schild', () => {
  const own = ledger({ shieldUntil: T0 + 3_600_000 });
  const blocked = run(own, { type: 'shield_spy' }, { targetShieldUntil: T0 + 1000 });
  assert.equal(blocked.response.code, 'target_shielded');
  assert.equal(blocked.ledger.shieldUntil, T0 + 3_600_000);
  const warned = run(own, { type: 'shield_spy' }, { targetShieldUntil: T0 - 1 });
  assert.equal(warned.response.code, 'shield_warning');
  assert.equal(warned.ledger.shieldUntil, T0 + 3_600_000, 'ohne Bestätigung bleibt der Ring');
  const ok = run(own, { type: 'shield_spy', acceptShieldLoss: true }, { targetShieldUntil: T0 - 1 });
  assert.equal(ok.response.ok, true);
  assert.equal(ok.response.shieldUntil, 0);
  assert.ok(!ok.ledger.shieldUntil);
});

test('Der Schild übersteht Speichern und Laden', () => {
  assert.equal(sanitizeLedger(ledger({ shieldUntil: T0 + 99 }))!.shieldUntil, T0 + 99);
});

test('Angriff nimmt den aktiven Ring und sperrt 30 Minuten; ohne Ring keine Sperre', () => {
  const l = { shieldUntil: T0 + 1000 } as { shieldUntil?: number; shieldLockUntil?: number };
  assert.equal(dropShieldForAttack(l, T0), true);
  assert.equal(l.shieldUntil, 0);
  assert.equal(l.shieldLockUntil, T0 + 30 * 60_000);
  const none = {} as { shieldLockUntil?: number };
  assert.equal(dropShieldForAttack(none, T0), false);
  assert.equal(none.shieldLockUntil, undefined);
});

test('Während der Sperre lässt sich kein Ring aktivieren, danach wieder; die Sperre wird gespeichert', () => {
  const locked = ledger({ inventory: { shield_1h: 1 }, shieldLockUntil: T0 + 30 * 60_000 });
  const r = run(locked, { type: 'shield_use', itemId: 'shield_1h' });
  assert.equal(r.response.code, 'shield_locked');
  assert.equal(r.ledger.inventory!.shield_1h, 1);
  const later = run({ ...locked, atMs: T0 + 31 * 60_000 }, { type: 'shield_use', itemId: 'shield_1h' }, {}, T0 + 31 * 60_000);
  assert.equal(later.response.ok, true);
  assert.equal(sanitizeLedger(JSON.parse(JSON.stringify(locked)))?.shieldLockUntil, T0 + 30 * 60_000);
});

test('Ein erloschener Ring steht als 0 am Dorf, nicht als „keine Angabe“', () => {
  const store = new PersistentWorldStore(new FileWorldPersistence(mkdtempSync(join(tmpdir(), 'ring-'))));
  const village = { uid: 'u1', tribeName: 'A', bonfireLevel: 6, power: 10, tileX: 100, tileY: 100, chunkKey: '2_2', updatedAt: T0 };
  store.setEconomyLedger('u1', ledger({ shieldUntil: T0 }));
  assert.equal(store.upsertSettlement(village).shieldUntil, T0);
  store.setEconomyLedger('u1', ledger({ shieldUntil: 0 }));
  assert.equal(store.upsertSettlement(village).shieldUntil, 0);
  assert.equal(store.upsertSettlement({ ...village, shieldUntil: T0 }).shieldUntil, 0, 'was am alten Dorf stand, zählt nicht');
  assert.deepEqual(store.upsertSettlement(village), store.settlements.get('u1'));
});

test('server.ts: Der eigene Browser bekommt dieselbe Siedlung wie alle anderen, sonst zeigt er einen erloschenen Ring weiter an', () => {
  const src = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
  const uses = (what: string, code: RegExp) => assert.ok(code.test(src), what);
  uses('Abgleich: Meldung', /const settlement = worldStore\.upsertSettlement\(dto\);\s+broadcast\(\{ type: 'world:settlement', payload: settlement \}\);/);
  uses('Abgleich: Antwort', /res\.json\(\{ ok: true, settlement, serverTimeMs: settlement\.updatedAt \}\);/);
  uses('Teleport', /const settlement = worldStore\.upsertSettlement\(\{ \.\.\.worldStore\.settlements\.get\(identity\.uid\)!, \.\.\.target,[^\n]+\s+broadcast\(\{ type: 'world:settlement', payload: settlement \}\);\s+res\.json\(\{ \.\.\.result\.response, settlement \}\);/);
});

test('Im Vulkan-Bereich wirkt der Ring nicht', () => {
  assert.equal(effectiveShieldUntil(T0, { tileX: 597, tileY: 597 }), 0);
  assert.equal(effectiveShieldUntil(T0, { tileX: 100, tileY: 100 }), T0);
  assert.equal(effectiveShieldUntil(undefined, { tileX: 100, tileY: 100 }), 0);
});
