/**
 * Zugriffsregeln für Allianz-Rallyes (Sicherheitsfund M4).
 * Die Allianz eines Spielers bestimmt immer der Server aus seinem Konto, nie eine Angabe aus der Anfrage.
 * Reine Funktionen ohne Netzwerk, damit sie einfach testbar sind.
 */
import type { RallyDTO } from '../shared/apiTypes.ts';

/** Rallyes der eigenen Allianz (neueste zuerst, höchstens 30). Ohne Allianz: leer. */
export function ralliesForAlliance(rallies: Iterable<RallyDTO>, myAllianceId: string | undefined, serverId: string): RallyDTO[] {
  if (!myAllianceId) return [];
  return Array.from(rallies)
    .filter((r) => r.serverId === serverId && r.allianceId === myAllianceId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 30);
}

/** Eine Rally darf nur starten, wer laut Server Mitglied einer Allianz ist. Gibt deren Kennung zurück. */
export function rallyStartAllianceId(myAllianceId: string | undefined): string | null {
  return myAllianceId ? myAllianceId : null;
}

/** Einer Rally darf nur beitreten, wer Mitglied der Allianz ist, zu der die Rally gehört. */
export function canJoinRally(rally: Pick<RallyDTO, 'allianceId'>, myAllianceId: string | undefined): boolean {
  return Boolean(myAllianceId) && rally.allianceId === myAllianceId;
}

/** Auswerten und Abholen: Mitglieder der Allianz, dazu jeder Teilnehmer, auch wenn er sie inzwischen verlassen hat. */
export function canSeeRally(rally: Pick<RallyDTO, 'allianceId' | 'participants'>, uid: string, myAllianceId: string | undefined): boolean {
  return canJoinRally(rally, myAllianceId) || rally.participants.some((p) => p.playerId === uid);
}
