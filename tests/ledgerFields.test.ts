/**
 * Beim Abgleich mit dem Browser baut der Server sein Buch neu auf. Dabei darf kein Feld verschwinden:
 * So ging der Tageszähler der Vulkanasche verloren, und das Tageslimit griff nie.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';
import { sanitizeCompanions } from '../src/shared/companionRules.ts';
import { createInitialHeroState } from '../src/shared/heroRules.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_fields';

/**
 * Jedes Feld des Buchs, dazu, was beim Abgleich damit passiert. Ein neues Feld in EconomyLedgerDTO ohne
 * Eintrag hier lässt die Typprüfung scheitern: dann auch in reconcileEconomy und sanitizeLedger nachtragen.
 */
const FIELDS: Record<keyof EconomyLedgerDTO, 'bleibt' | 'wird verbucht' | 'setzt der Server beim Zugriff'> = {
  atMs: 'bleibt', resources: 'bleibt', ember: 'bleibt', morale: 'bleibt', pop: 'bleibt', buildings: 'bleibt', inputs: 'bleibt',
  usage: 'bleibt', seenClaimIds: 'bleibt', build: 'bleibt', sapphires: 'bleibt', inventory: 'bleibt', shieldUntil: 'bleibt', shieldLockUntil: 'bleibt', page: 'bleibt',
  vip: 'bleibt', daily: 'bleibt', research: 'bleibt', troops: 'bleibt', giftCodes: 'bleibt', shopPurchases: 'bleibt', expeditions: 'bleibt',
  exploration: 'bleibt', ashDaily: 'bleibt', playDrops: 'bleibt', weekly: 'bleibt', heroCave: 'bleibt', world: 'bleibt', heroes: 'bleibt', gear: 'bleibt', companions: 'bleibt', profileHero: 'bleibt', trader: 'bleibt', vipShop: 'bleibt', roulette: 'bleibt',rallyAuto: 'bleibt',
  pendingGifts: 'wird verbucht', pendingCredits: 'wird verbucht', pendingDebits: 'wird verbucht',
  fireLordSkin: 'setzt der Server beim Zugriff',
};

const blob = () => ({
  resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
  pop: { total: 20, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: { bonfire: { level: 4, workers: 0 } },
  economyInputs: structuredClone(NEUTRAL_INPUTS), sapphires: 10, inventory: { bones: 1 }, vipPoints: 0,
  troopTiers: { slinger: { 1: 10 }, clubman: {}, dinorider: {} }, research: { completed: [], active: null }, completedTechs: [],
  heroes: { zara: { ...createInitialHeroState(), unlocked: true } }, equipmentBag: [], activeExpeditions: [],
  exploration: { season: 2, highestCleared: 1, idleSince: T0, battles: 1, wins: 1 }, heroCave: { freeAt: T0 }, stamina: 50,
});

function fullLedger(): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return {
    ...r.ledger,
    world: r.ledger.world ?? { stamina: 50, staminaAt: T0, staminaRegenAt: T0, marketClaimAt: 0, hunts: [], gathers: [] },
    vip: r.ledger.vip ?? { points: 0 },
    daily: r.ledger.daily ?? { lastClaimDay: '2027-01-09', streak: 1, total: 1 },
    heroCave: r.ledger.heroCave ?? { freeAt: T0 },
    shieldUntil: T0 + 5_000_000, shieldLockUntil: T0 + 4_000_000, page: 'seite-im-test',
    giftCodes: ['ALT1'], shopPurchases: { starter: 1 }, ashDaily: { day: Math.floor(T0 / 86_400_000), count: 15 }, playDrops: { day: Math.floor(T0 / 86_400_000), speedups: 3, teleports: 1 },
    companions: sanitizeCompanions({ pity: 7, pets: { wolf: { unlocked: true, level: 4 } } }),
    trader: { roll: 3, until: T0 + 1000, day: Math.floor(T0 / 86_400_000), refreshes: 2, offers: [{ item: 'bones', n: 1, pay: 'sapphires', price: 60, sold: true }] },
    vipShop: { week: 2900, bought: { bones: 3 } },
    roulette: { day: 5, spins: 7, points: 120, fragments: 3, week: 2900, bought: { gearChest: 2 }, ownsMarch: true, wearsMarch: true },
    weekly: { week: 1, counts: { hunt: 3 }, claimed: [0] }, profileHero: 'zara',
    rallyAuto: { until: T0 + 1000, boss: true, dodo: false, maxSquads: 2, heroes: false, keepPct: 50 },
  };
}
const kept = (Object.keys(FIELDS) as (keyof EconomyLedgerDTO)[]).filter((k) => FIELDS[k] === 'bleibt');

test('Kein Feld geht beim Abgleich verloren', () => {
  const before = fullLedger();
  for (const key of kept) assert.notEqual(before[key], undefined, `Vorlage ohne ${key}`);
  for (const authoritative of [true, false]) {
    const r: any = reconcileEconomy(structuredClone(before), blob(), [], UID, T0 + 5000, { authoritative, claimsClosed: true });
    assert.ok(r.ok);
    for (const key of kept) assert.notEqual(r.ledger[key], undefined, `${key} ist nach dem Abgleich weg (authoritative: ${authoritative})`);
    for (const key of ['ashDaily', 'playDrops', 'giftCodes', 'shopPurchases', 'trader', 'vipShop', 'roulette', 'weekly', 'shieldUntil', 'shieldLockUntil'] as const) assert.deepEqual(r.ledger[key], before[key], key);
  }
});

test('Kein Feld geht beim Speichern und Laden verloren', () => {
  const before = fullLedger();
  const loaded = sanitizeLedger(JSON.parse(JSON.stringify(before)))!;
  for (const key of kept) assert.notEqual(loaded[key], undefined, `${key} ist nach dem Laden weg`);
});
