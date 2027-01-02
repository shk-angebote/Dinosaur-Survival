/**
 * Alles, was die Verwaltungs-Webseite verschenken kann. Muss zu INVENTORY_ITEMS in gameRuntime.js passen
 * (tests/panelPlayers.test.ts vergleicht beide Listen).
 */
import { COMPANION_ITEM_NAMES } from './companionRules.ts';
import { NEW_INVENTORY_ITEM_DEFS } from './giftCodeStore.ts';
import { ROULETTE_GIFTS } from './rouletteRules.ts';
import { SHIELD_ITEMS } from './shieldRules.ts';

export const GIFT_LIMITS = { resource: 1_000_000, sapphires: 100_000, item: 100_000, kinds: 20, message: 500, announcement: 240 } as const;
/** Kennung im Buch des Spielers, daran erkennt auch der Browser ein Geschenk der Spielleitung. */
export const ADMIN_GIFT_PREFIX = 'SPIELLEITUNG-';

export type GiftGroup = 'heroes' | 'boosts' | 'travel' | 'crates' | 'stable' | 'other';
export interface GiftItem { id: string; name: string; group: GiftGroup }

const list = (group: GiftGroup, items: Record<string, string>): GiftItem[] => Object.entries(items).map(([id, name]) => ({ id, name, group }));

export const GIFT_ITEMS: readonly GiftItem[] = [
  ...list('heroes', {
    heroXp: 'Helden-XP', bones: 'Urzeit-Knochen', goldenBones: 'Goldene Knochen', gearChest: 'Ausrüstungskiste',
    pvpPaint: 'PvP-Malerei', pvePaint: 'PvE-Malerei', shamanTotem: 'Schamanen-Totem',
  }),
  ...NEW_INVENTORY_ITEM_DEFS.map((d): GiftItem => ({ id: d.id, name: d.name, group: d.actionType === 'speedup' ? 'boosts' : 'heroes' })),
  ...list('boosts', { speedup5m: '5-Min.-Beschleuniger', speedup15m: '15-Min.-Beschleuniger' }),
  ...list('travel', { march_boost_25: 'Marsch-Tempo 25 %', march_boost_50: 'Marsch-Tempo 50 %', rally_boost_25: 'Rallye-Tempo 25 %', rally_boost_50: 'Rallye-Tempo 50 %', recallHorn: 'Rückruf-Horn', teleportItem: 'Siedlungs-Teleport' }),
  ...Object.entries(SHIELD_ITEMS).map(([id, s]): GiftItem => ({ id, name: `Feuerring (${s.label})`, group: 'travel' })),
  ...list('crates', { crateMeat: 'Fleisch-Vorratspaket', crateWood: 'Holz-Bündel', crateStone: 'Basalt-Kiste', crateFur: 'Fell-Ballen' }),
  ...list('stable', COMPANION_ITEM_NAMES),
  ...list('other', {
    amethystSmall: 'Splitter-Amethyst', amethystLarge: 'Urzeit-Amethyst', volcanicAsh: 'Vulkanasche', dodoEssence: 'Riesen-Dodo-Runenstein',
    vipToken100: 'VIP-Punkte-Token (100)', vipToken500: 'Großes VIP-Token (500)', nameToken: 'Namens-Token',
  }),
];

/** Auswahl der Verwaltungs-Webseite: der ganze Rucksack und dazu, was im Roulette-Stand liegt. `max` ersetzt die übliche Höchstmenge. */
export const PANEL_GIFTS: readonly (Omit<GiftItem, 'group'> & { group: GiftGroup | 'roulette'; max?: number })[] = [
  ...GIFT_ITEMS,
  ...ROULETTE_GIFTS.map((g) => ({ ...g, group: 'roulette' as const })),
];
