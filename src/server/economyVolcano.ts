/**
 * Vulkan-Angriff: Der Server prüft den Trupp gegen sein Buch und rechnet die Kampfkraft selbst. Reine Funktionen.
 */
import { activeCompanion, companionAttackPct, withCompanionCapacity } from '../shared/companionRules.ts';
import { ledgerMarchCapacity, marchSizeError } from '../shared/marchSize.ts';
import { garrisonContributions } from '../shared/volcanoGarrison.ts';
import type { EconomyLedgerDTO } from '../shared/apiTypes.ts';
import { MAX_SQUAD_HEROES, volcanoSquadPower, type TroopCounts } from '../shared/combatPower.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { trimPendingGifts } from './giftCodeRegistry.ts';
import { homeTroops, volcanoBonusPct } from './economyCombat.ts';
import { awayHeroes, awayTroops, type Reservation } from './economyGather.ts';

/** Was von diesem Spieler im Vulkan steht (als Eroberer oder Mitstreiter). */
export function volcanoReservation(volcano: Parameters<typeof garrisonContributions>[0], uid: string): Reservation {
  const own = garrisonContributions(volcano).find((c) => c.uid === uid);
  const troops: TroopCounts = { slinger: 0, clubman: 0, dinorider: 0 };
  if (own) for (const t of TROOP_TYPES) troops[t] = Math.max(0, Math.floor(Number(own.troops[t]) || 0));
  return { heroIds: own ? [...own.heroIds] : [], troops };
}

export type VolcanoSquadCheck =
  | { ok: true; heroIds: string[]; troops: TroopCounts; power: number }
  | { ok: false; code: string; error: string };

export function evaluateVolcanoSquad(
  ledger: EconomyLedgerDTO,
  heroIdsRaw: unknown,
  troopsRaw: unknown,
  reserved: Reservation,
  isRuler: boolean,
  nowMs = Date.now()
): VolcanoSquadCheck {
  if (!ledger.heroes || !ledger.troops) return { ok: false, code: 'no_ledger_data', error: 'Helden/Truppen sind noch nicht abgeglichen.' };
  const ids = Array.isArray(heroIdsRaw) ? heroIdsRaw.filter((x): x is string => typeof x === 'string') : [];
  const away = awayHeroes(ledger, reserved);
  if (ids.length > MAX_SQUAD_HEROES || new Set(ids).size !== ids.length || ids.some((id) => !ledger.heroes![id]?.unlocked || away.has(id))) {
    return { ok: false, code: 'invalid_heroes', error: 'Ein Held ist nicht verfügbar.' };
  }
  const home = homeTroops(ledger);
  const gone = awayTroops(ledger, reserved);
  const src = troopsRaw && typeof troopsRaw === 'object' ? (troopsRaw as Record<string, unknown>) : {};
  const troops: TroopCounts = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const t of TROOP_TYPES) {
    const n = Math.floor(Number(src[t]) || 0);
    if (n < 0 || n > Math.max(0, home[t] - gone[t])) return { ok: false, code: 'invalid_troops', error: 'Mehr Soldaten als verfügbar.' };
    troops[t] = n;
  }
  if (ids.length === 0 && TROOP_TYPES.every((t) => troops[t] === 0)) {
    return { ok: false, code: 'no_squad', error: 'Wähle mindestens einen Helden oder Soldaten.' };
  }
  const companion = activeCompanion(ledger.companions, nowMs)?.bonus;
  const limit = withCompanionCapacity(ledgerMarchCapacity(ledger, ids), companion);
  if (TROOP_TYPES.reduce((a, t) => a + troops[t], 0) > limit) return { ok: false, code: 'march_size', error: marchSizeError(limit) };
  return { ok: true, heroIds: ids, troops, power: volcanoSquadPower(ids, troops, ledger.heroes, ledger.gear, volcanoBonusPct(ledger) + companionAttackPct(companion, 'fortress'), isRuler, ledger.inputs?.completedTechs, ledger.troops.tiers) };
}

/** Beute für einen Sieg an der Zitadelle. */
export const VOLCANO_LOOT = {
  resources: { meat: 350, wood: 350, stone: 350 },
  items: { goldenBones: 3, heroXp: 450 },
} as const;

/**
 * Legt die Beute als wartende Gutschrift ins Buch und gibt sie für die Anzeige zurück. Direkt auf den Bestand gebucht
 * ginge sie verloren: Meldet der Browser beim nächsten Abgleich weniger, gilt die Lücke als Ausgabe.
 * `quiet`: ohne eigene Nachricht, weil schon der Rallye-Bericht die Beute nennt.
 */
export function bookVolcanoLoot(ledger: EconomyLedgerDTO, battleId: string, nowMs: number, quiet = false): { resources: Record<'meat' | 'wood' | 'stone', number>; items: Record<string, number> } {
  const resources = { ...VOLCANO_LOOT.resources };
  const items: Record<string, number> = { ...VOLCANO_LOOT.items };
  ledger.pendingGifts = trimPendingGifts([...(ledger.pendingGifts ?? []), {
    code: `VULKAN-${battleId}`.toUpperCase().slice(0, 60),
    title: 'Beute vom Vulkan',
    summary: 'Du hast die Vulkan-Zitadelle erobert',
    body: 'Dein Trupp hat die Vulkan-Zitadelle erobert. Die Beute liegt schon in deinem Lager und im Rucksack.',
    sender: 'Vulkan-Wache',
    rewards: { resources, sapphires: 0, items: [{ id: 'goldenBones', label: 'Goldene Knochen', quantity: items.goldenBones }, { id: 'heroXp', label: 'Helden-XP', quantity: items.heroXp }] },
    grantedAt: nowMs,
    ...(quiet ? { quiet: true } : {}),
  }], nowMs);
  return { resources: { ...resources }, items };
}
