/**
 * Spähbericht über eine Spieler-Siedlung. Alle Werte kommen aus dem Buch des Ziels; nichts wird geschätzt
 * oder erfunden. Reine Funktionen (docs/pvp.md, Etappe 4).
 */
import type { EconomyLedgerDTO, PvpAttackDTO } from '../shared/apiTypes.ts';
import { heroRoleLabel } from '../shared/combatPower.ts';
import { HERO_NAMES, HERO_ROSTER } from '../shared/heroRules.ts';
import type { MailEntry, ScoutReportDetail } from '../shared/mailboxStore.ts';
import { pvpLoot, type PvpResources } from '../shared/pvpRules.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import type { Reservation } from './economyGather.ts';
import { pvpDefencePower, pvpDefender } from './pvpCombat.ts';

export function pvpScoutDetail(
  target: EconomyLedgerDTO,
  o: { reserved: Reservation; resources: PvpResources; name: string; allianceTag?: string; tile: { tileX: number; tileY: number } }
): ScoutReportDetail {
  const defender = pvpDefender(target, o.reserved);
  const barricadeLevel = target.buildings.barricade?.level ?? 0;
  let tier = 1;
  for (const t of TROOP_TYPES) for (let i = 2; i <= 8; i++) if (defender.troops[t] > 0 && (target.troops?.tiers[t]?.[i] || 0) > 0) tier = Math.max(tier, i);
  return {
    targetName: o.name,
    allianceTag: o.allianceTag ?? null,
    serverTag: '#1',
    coordinates: { x: o.tile.tileX, y: o.tile.tileY, label: o.allianceTag ? `[${o.allianceTag}] ${o.name}` : o.name },
    power: pvpDefencePower(defender, barricadeLevel),
    bonfireLevel: target.buildings.bonfire?.level ?? 0,
    barricadeLevel,
    // Barrikaden haben keine Haltbarkeit; die Anzeige blendet den Wert bei 0 aus
    barricadeDurability: { current: 0, max: 0 },
    // Was bei einem Sieg höchstens zu holen ist (ohne Grenze durch die Tragkraft)
    plunderable: pvpLoot(o.resources, target.buildings.warehouse?.level ?? 0, Number.MAX_SAFE_INTEGER),
    totalTroops: defender.troops.slinger + defender.troops.clubman + defender.troops.dinorider,
    troops: { ...defender.troops, tier },
    heroes: defender.heroIds.map((id) => ({
      id,
      name: HERO_NAMES[id] ?? id,
      role: heroRoleLabel(id) ?? '',
      level: target.heroes?.[id]?.level ?? 1,
      rarity: HERO_ROSTER[id],
    })),
    statBonuses: [],
  };
}

const base = (a: PvpAttackDTO) => ({
  id: `srv_${a.attackId}_scout`,
  category: 'scout' as const,
  sender: 'Späher-Posten',
  createdAt: a.arrivesAt,
  read: false,
  starred: false,
});

export function pvpScoutMail(a: PvpAttackDTO, d: ScoutReportDetail): MailEntry {
  const name = d.coordinates.label ?? d.targetName;
  return {
    ...base(a),
    title: 'Spähen erfolgreich',
    summary: `Du hast die Siedlung von ${name} gespäht`,
    body: `Aufklärung von ${name} bei [X:${d.coordinates.x} Y:${d.coordinates.y}] abgeschlossen. Signalfeuer St. ${d.bonfireLevel}, Barrikade St. ${d.barricadeLevel}, ${d.totalTroops.toLocaleString('de-DE')} Soldaten zu Hause (Verteidigungskraft ${d.power.toLocaleString('de-DE')}).`,
    outcome: 'info',
    coordinates: d.coordinates,
    scoutDetail: d,
  };
}

export function pvpScoutAbortMail(a: PvpAttackDTO): MailEntry {
  return {
    ...base(a),
    title: 'Spähen abgebrochen',
    summary: `Gegner: ${a.defenderName}`,
    body: `Die Siedlung von ${a.defenderName} war nicht mehr zu erreichen. Dein Spähtrupp kehrt ohne Bericht zurück.`,
    outcome: 'info',
  };
}
