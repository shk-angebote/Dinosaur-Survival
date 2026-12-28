/** Antwort auf eine Beitrittsanfrage. Übersetzt wird beim Anzeigen (src/shared/mailI18n.ts). */
import type { MailEntry } from '../shared/mailboxStore.ts';

interface AllianceName { allianceId: string; tag: string; name: string }

const letter = (id: string, title: string, summary: string, more: string, atMs: number): MailEntry => ({
  id, category: 'alliance', title, sender: 'Spielserver', summary, body: [summary, more].join('\n\n'), createdAt: atMs, read: false, starred: false, outcome: 'info',
});

export const joinAcceptedMail = (a: AllianceName, atMs: number): MailEntry => letter(
  `srv_aufnahme_${a.allianceId}_${atMs}`,
  'Willkommen in der Allianz',
  `[${a.tag}] ${a.name} hat deine Beitrittsanfrage angenommen.`,
  'Du bist jetzt als Rekrut (R1) dabei. Mitglieder, Chat und Lager findest du im Allianz-Fenster.',
  atMs
);

/** Wer abgelehnt hat, steht absichtlich nicht im Brief. */
export const joinRejectedMail = (a: AllianceName, atMs: number): MailEntry => letter(
  `srv_absage_${a.allianceId}_${atMs}`,
  'Beitrittsanfrage abgelehnt',
  `[${a.tag}] ${a.name} hat deine Beitrittsanfrage abgelehnt.`,
  'Bei dieser Allianz kannst du nach 24 Stunden wieder anfragen, bei anderen sofort.',
  atMs
);
