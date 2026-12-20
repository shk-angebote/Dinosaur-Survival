/** Berichte zu Angriffen auf Allianz-Bauwerke. Übersetzt werden sie beim Anzeigen (src/shared/mailI18n.ts, Zeilen in uiTextServerAlliance.ts). */
import type { PvpAttackDTO } from '../shared/apiTypes.ts';
import type { MailEntry } from '../shared/mailboxStore.ts';
import type { StructureKind } from '../shared/structureSiege.ts';
import { structureHpMax } from '../shared/structureSiege.ts';
import type { SiegeResult } from './structureSiege.ts';

const num = (n: number) => Math.round(n).toLocaleString('de-DE');
const sum = (t: { slinger: number; clubman: number; dinorider: number }) => t.slinger + t.clubman + t.dinorider;

export const structureLabel = (kind: StructureKind) => (kind === 'totem' ? 'Totempfahl' : kind === 'nest' ? 'Dodonest' : kind === 'hq' ? 'Hauptstützpunkt' : 'Zweites Hauptquartier');

const base = (a: PvpAttackDTO, role: 'attacker' | 'defender', owner: string) => ({
  id: `srv_${a.attackId}_${role}${role === 'defender' ? `_${owner}` : ''}`.slice(0, 120),
  category: 'combat' as const,
  sender: 'Stammeswache',
  createdAt: a.arrivesAt,
  read: false,
  starred: false,
  combatRole: role,
});

function damageLines(a: PvpAttackDTO, r: SiegeResult): string[] {
  const max = structureHpMax(a.structure!.kind);
  if (r.destroyed) return ['Das Bauwerk wurde zerstört!'];
  if (r.won) return [`Schaden am Bauwerk: ${num(r.hpDamage)}. Haltbarkeit noch ${num(r.hpAfter)} von ${num(max)}.`];
  return ['Die Besatzung hat den Angriff abgewehrt. Das Bauwerk blieb unbeschädigt.'];
}

export function siegeAttackerMail(a: PvpAttackDTO, r: SiegeResult): MailEntry {
  const s = a.structure!;
  const parts = [
    `Du hast ${structureLabel(s.kind)} der Allianz ${s.allianceName} angegriffen (Kampfkraft ${num(r.attackerPower)} gegen ${num(r.defenderPower)}).`,
    `${num(sum(r.attackerFallen))} Soldaten sind gefallen, ${num(sum(r.attackerLost) - sum(r.attackerFallen))} verletzt (Krankenzelt, bei voller Belegung Friedhof).`,
    ...damageLines(a, r),
  ];
  return {
    ...base(a, 'attacker', ''),
    title: r.destroyed ? 'Bauwerk zerstört' : r.won ? 'Angriff auf ein Bauwerk gewonnen' : 'Angriff auf ein Bauwerk verloren',
    summary: `Gegner: ${s.allianceName}`,
    body: parts.join('\n\n'),
    outcome: r.won ? 'victory' : 'defeat',
  };
}

export function siegeDefenderMail(
  a: PvpAttackDTO,
  r: SiegeResult,
  owner: string,
  wounded?: { slinger: number; clubman: number; dinorider: number }
): MailEntry {
  const s = a.structure!;
  const parts = [`${a.attackerName} hat ${structureLabel(s.kind)} deiner Allianz angegriffen (Kampfkraft ${num(r.attackerPower)} gegen ${num(r.defenderPower)}).`];
  if (wounded && sum(wounded) > 0) parts.push(`${num(sum(wounded))} deiner Soldaten wurden verletzt und liegen im Krankenzelt.`);
  parts.push(...damageLines(a, r));
  return {
    ...base(a, 'defender', owner),
    title: r.destroyed ? 'Dein Bauwerk wurde zerstört' : r.won ? 'Dein Bauwerk wurde beschädigt' : 'Angriff auf dein Bauwerk abgewehrt',
    summary: `Angreifer: ${a.attackerName}`,
    body: parts.join('\n\n'),
    outcome: r.won ? 'defeat' : 'victory',
  };
}

export function siegeAbortMail(a: PvpAttackDTO): MailEntry {
  const s = a.structure!;
  return {
    ...base(a, 'attacker', ''),
    title: 'Angriff abgebrochen',
    summary: `Gegner: ${s.allianceName}`,
    body: `Das Bauwerk ${structureLabel(s.kind)} der Allianz ${s.allianceName} war nicht mehr angreifbar. Deine Truppen kehren ohne Kampf zurück.`,
    outcome: 'info',
  };
}
