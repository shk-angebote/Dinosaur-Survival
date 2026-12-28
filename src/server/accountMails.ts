/** Briefe rund ums Konto. Übersetzt werden sie beim Anzeigen (src/shared/mailI18n.ts). */
import type { MailEntry } from '../shared/mailboxStore.ts';

/** Ans Google-Konto: Auf dem Gerät gibt es noch ein Gast-Dorf, das nicht umgezogen ist. */
export function guestKeptMail(guestUid: string, tribeName: string, bonfireLevel: number, atMs: number): MailEntry {
  return {
    id: `srv_gastdorf_${guestUid}`,
    category: 'system',
    title: 'Dein Gast-Dorf bleibt erhalten',
    sender: 'Spielserver',
    summary: 'Dein Google-Konto hat schon ein eigenes Dorf.',
    body: [
      `Auf diesem Gerät hast du als Gast das Dorf „${tribeName}“ (Signalfeuer St. ${bonfireLevel}).`,
      'Dein Google-Konto hat schon ein eigenes Dorf. Deshalb bleiben beide getrennt, nichts geht verloren.',
      'Zum Gast-Dorf kommst du zurück, wenn du dich auf diesem Gerät in den Einstellungen abmeldest.',
    ].join('\n\n'),
    createdAt: atMs,
    read: false,
    starred: false,
    outcome: 'info',
  };
}
