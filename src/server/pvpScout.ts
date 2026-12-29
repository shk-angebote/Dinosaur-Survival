/**
 * Spähbericht über eine Spieler-Siedlung. Alle Werte kommen aus dem Buch des Ziels; nichts wird geschätzt
 * oder erfunden. Reine Funktionen (docs/pvp.md, Etappe 4).
 */
import type { EconomyLedgerDTO, PvpAttackDTO } from '../shared/apiTypes.ts';
import type { MailEntry, ScoutReportDetail } from '../shared/mailboxStore.ts';
import { pvpLoot, type PvpResources } from '../shared/pvpRules.ts';
import type { Reservation } from './economyGather.ts';
import { pvpDefencePower, pvpDefender } from './pvpCombat.ts';
import { mailHeroes, mailTroops } from './reportParts.ts';

export function pvpScoutDetail(
  target: EconomyLedgerDTO,
  o: { reserved: Reservation; nowMs?: number; resources: PvpResources; name: string; allianceTag?: string; tile: { tileX: number; tileY: number } }
): ScoutReportDetail {
  const defender = pvpDefender(target, o.reserved, o.nowMs);
  const barricadeLevel = target.buildings.barricade?.level ?? 0;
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
    plunderable: pvpLoot(o.resources, target.buildings.warehouse?.level ?? 0, Number.MAX_SAFE_INTEGER, barricadeLevel),
    totalTroops: defender.troops.slinger + defender.troops.clubman + defender.troops.dinorider,
    troops: mailTroops(target, defender.troops),
    heroes: mailHeroes(target, defender.heroIds),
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
