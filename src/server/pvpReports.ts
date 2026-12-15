/** Berichte zu Angriffen auf Siedlungen. Übersetzt werden sie beim Anzeigen (src/shared/mailI18n.ts). */
import type { PvpAttackDTO } from '../shared/apiTypes.ts';
import type { MailEntry } from '../shared/mailboxStore.ts';
import type { PvpResult } from './pvpCombat.ts';

const num = (n: number) => Math.round(n).toLocaleString('de-DE');
const sum = (t: { slinger: number; clubman: number; dinorider: number }) => t.slinger + t.clubman + t.dinorider;

const base = (a: PvpAttackDTO, role: 'attacker' | 'defender') => ({
  id: `srv_${a.attackId}_${role}`,
  category: 'combat' as const,
  sender: 'Stammeswache',
  createdAt: a.arrivesAt,
  read: false,
  starred: false,
  combatRole: role,
});

const lootLine = (r: PvpResult) =>
  `Beute: ${num(r.loot.meat)} Nahrung, ${num(r.loot.wood)} Holz, ${num(r.loot.stone)} Basalt, ${num(r.loot.fur)} Felle.`;

export function pvpAttackerMail(a: PvpAttackDTO, r: PvpResult): MailEntry {
  const parts = [
    `Du hast die Siedlung von ${a.defenderName} angegriffen (Kampfkraft ${num(r.attackerPower)} gegen ${num(r.defenderPower)}).`,
    `${num(sum(r.attackerFallen))} Soldaten sind gefallen, ${num(sum(r.attackerLost) - sum(r.attackerFallen))} verletzt (Krankenzelt, bei voller Belegung Friedhof).`,
  ];
  if (r.won) parts.push(lootLine(r));
  return {
    ...base(a, 'attacker'),
    title: r.won ? 'Angriff auf eine Siedlung gewonnen' : 'Angriff auf eine Siedlung verloren',
    summary: `Gegner: ${a.defenderName}`,
    body: parts.join('\n\n'),
    outcome: r.won ? 'victory' : 'defeat',
  };
}

export function pvpDefenderMail(a: PvpAttackDTO, r: PvpResult): MailEntry {
  const parts = [
    `${a.attackerName} hat deine Siedlung angegriffen (Kampfkraft ${num(r.attackerPower)} gegen ${num(r.defenderPower)}).`,
    `${num(sum(r.defenderLost))} deiner Soldaten wurden verletzt und liegen im Krankenzelt.`,
  ];
  if (r.won) parts.push(lootLine(r), 'Ein Feuerring schützt deine Siedlung für 10 Minuten.');
  return {
    ...base(a, 'defender'),
    title: r.won ? 'Deine Siedlung wurde geplündert' : 'Angriff auf deine Siedlung abgewehrt',
    summary: `Angreifer: ${a.attackerName}`,
    body: parts.join('\n\n'),
    outcome: r.won ? 'defeat' : 'victory',
  };
}

export function pvpAbortMail(a: PvpAttackDTO): MailEntry {
  return {
    ...base(a, 'attacker'),
    title: 'Angriff abgebrochen',
    summary: `Gegner: ${a.defenderName}`,
    body: `Die Siedlung von ${a.defenderName} war nicht mehr angreifbar. Deine Truppen kehren ohne Kampf zurück.`,
    outcome: 'info',
  };
}
