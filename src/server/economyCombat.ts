/**
 * Kampfkraft aus dem Server-Buch (Aufgabe 10, Etappe A). Reine Funktionen.
 * Der Server rechnet Helden- und Truppenstärke selbst und übernimmt keine Kampfkraft aus Anfragen.
 */
import type { EconomyLedgerDTO } from '../shared/apiTypes.ts';
import { troopBonusPct, volcanoBonusPct } from '../shared/powerRules.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import { MAX_SQUAD_HEROES, bestSquadHeroIds, heroRoleLabel, huntSquadPower, volcanoSquadParts, type SquadPower, type TroopCounts } from '../shared/combatPower.ts';
import type { VolcanoContribution } from '../shared/volcanoGarrison.ts';
import { skillLossFactor, type SkillBranch } from '../shared/heroSkills.ts';
import { lossFactor } from '../shared/researchTree.ts';
import { activeCompanion, companionAttackPct, companionLossFactor } from '../shared/companionRules.ts';

/** Truppen im Dorf je Typ (Summe aller Stufen). */
export function homeTroops(ledger: EconomyLedgerDTO): TroopCounts {
  const out: TroopCounts = { slinger: 0, clubman: 0, dinorider: 0 };
  const tiers = ledger.troops?.tiers;
  if (!tiers) return out;
  for (const t of TROOP_TYPES) out[t] = Object.values(tiers[t] || {}).reduce((a, n) => a + Math.max(0, Math.floor(Number(n) || 0)), 0);
  return out;
}

export { troopBonusPct, volcanoBonusPct };

/** Anteil der Verluste, der nach Forschung und Helden im Trupp übrig bleibt (0.7 = 30 % weniger). */
/** Wie `squadLossFactor`, dazu der gewählte Begleiter des Spielers: für Vulkan, Dinonest und Dino-Höhle, auch für die Besatzung. */
export const fortressLossFactor = (ledger: EconomyLedgerDTO | undefined, heroIds: readonly string[], nowMs = Date.now()): number =>
  squadLossFactor(ledger, heroIds, 'pvp') * companionLossFactor(activeCompanion(ledger?.companions, nowMs)?.bonus);

export const squadLossFactor = (ledger: EconomyLedgerDTO | undefined, heroIds: readonly string[], branch: SkillBranch): number =>
  lossFactor(ledger?.inputs?.completedTechs) * skillLossFactor(heroIds, ledger?.heroes, branch);

/**
 * Beitrag eines Spielers zu einer Besatzung (Vulkan, Nest, Höhle); Kraft und Fähigkeiten kommen aus seinem Buch.
 * `atVolcano`: an Zitadelle und Dinonestern zählt der Kriegsrat seiner Allianz mit.
 */
export function garrisonContribution(
  ledger: EconomyLedgerDTO | undefined,
  squad: Pick<VolcanoContribution, 'uid' | 'name' | 'heroIds' | 'heroNames' | 'troops'>,
  fallbackPower: number,
  atVolcano = false,
  nowMs = Date.now()
): VolcanoContribution {
  const companion = ledger?.heroes ? activeCompanion(ledger.companions, nowMs) : undefined;
  return {
    ...squad,
    ...(companion ? { companion } : {}),
    ...(ledger?.heroes
      ? { ...volcanoSquadParts(squad.heroIds, squad.troops, ledger.heroes, ledger.gear, ledger.inputs?.completedTechs, ledger.troops?.tiers), vipPct: (atVolcano ? volcanoBonusPct(ledger) : troopBonusPct(ledger)) + companionAttackPct(companion?.bonus, 'fortress') }
      : { heroBase: fallbackPower, troopBase: 0, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 0, vipPct: 0 }),
  };
}

export type SquadCheck =
  | { ok: true; heroIds: string[]; troops: TroopCounts; power: SquadPower }
  | { ok: false; code: string; error: string };

/**
 * Prüft einen Jagdtrupp gegen das Buch und rechnet die Kampfkraft.
 * Helden: freigeschaltet, höchstens 3, jede Rolle einmal. Truppen: nicht mehr als im Dorf.
 */
export function evaluateHuntSquad(
  ledger: EconomyLedgerDTO,
  heroIdsRaw: unknown,
  troopsRaw: unknown,
  species: { id: string; counterRole: string } | null,
  /** Zuschlag des Begleiters in Prozent. */
  companionPct = 0
): SquadCheck {
  if (!ledger.heroes || !ledger.troops) return { ok: false, code: 'no_ledger_data', error: 'Helden/Truppen sind noch nicht abgeglichen.' };
  const ids = Array.isArray(heroIdsRaw) ? heroIdsRaw.filter((x): x is string => typeof x === 'string') : [];
  if (ids.length > MAX_SQUAD_HEROES || new Set(ids).size !== ids.length) return { ok: false, code: 'invalid_heroes', error: 'Ungültige Heldenauswahl.' };
  const roles = new Set<string>();
  for (const id of ids) {
    const h = ledger.heroes[id];
    const role = heroRoleLabel(id);
    if (!h || !h.unlocked || !role || roles.has(role)) return { ok: false, code: 'invalid_heroes', error: 'Ungültige Heldenauswahl.' };
    roles.add(role);
  }
  const home = homeTroops(ledger);
  const src = troopsRaw && typeof troopsRaw === 'object' ? (troopsRaw as Record<string, unknown>) : {};
  const troops: TroopCounts = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const t of TROOP_TYPES) {
    const n = Math.floor(Number(src[t]) || 0);
    if (n < 0 || n > home[t]) return { ok: false, code: 'invalid_troops', error: 'Mehr Soldaten als im Dorf.' };
    troops[t] = n;
  }
  const power = huntSquadPower(ids, troops, species, ledger.heroes, ledger.gear, troopBonusPct(ledger) + companionPct, ledger.inputs?.completedTechs, ledger.troops.tiers);
  return { ok: true, heroIds: ids, troops, power };
}

/** Erkundungs-Trupp wie im Browser: die besten Helden und alle Soldaten, die im Dorf sind (`troops`, ohne `awayHeroIds`). */
export function buildExplorationSquad(
  ledger: EconomyLedgerDTO,
  species: { id: string; counterRole: string } | null,
  troops: TroopCounts = homeTroops(ledger),
  awayHeroIds?: Set<string>,
  /** Zuschlag des Begleiters in Prozent. */
  companionPct = 0
) {
  if (!ledger.heroes || !ledger.troops) return null;
  const heroIds = bestSquadHeroIds(ledger.heroes, ledger.gear, awayHeroIds);
  const power = huntSquadPower(heroIds, troops, species, ledger.heroes, ledger.gear, troopBonusPct(ledger) + companionPct, ledger.inputs?.completedTechs, ledger.troops.tiers);
  return { heroIds, troops, power };
}
