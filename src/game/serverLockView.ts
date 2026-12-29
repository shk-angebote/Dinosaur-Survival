/** Was der Sperrbildschirm zeigt. Übersetzt wird beim Anzeigen (uiTextServer.ts, uiTextAccount.ts). */
import type { ServerLink } from '../shared/serverLink.ts';

export type LockAction = 'retry' | 'signIn' | 'newVillage' | 'playHere' | 'startOver';
export interface LockView {
  title: string;
  text: string;
  buttons: { action: LockAction; label: string }[];
  /** Von allein weiter anklopfen? Nur, wenn es an der Verbindung liegt und nicht am Spieler. */
  poll: boolean;
}

const RETRY = [{ action: 'retry' as const, label: 'Erneut versuchen' }];

/** null = das Spiel ist frei. */
export function serverLockView(link: ServerLink, offlineAllowed = false): LockView | null {
  if (link === 'foreign') {
    return {
      title: 'Welches Dorf möchtest du spielen?',
      text: 'Das Dorf auf diesem Gerät gehört zu einer anderen Anmeldung. Melde dich mit Google an, um dort weiterzuspielen, oder beginne ein neues Dorf. Ein mit Google verknüpftes Dorf bleibt dabei erhalten.',
      buttons: [{ action: 'signIn', label: 'Mit Google anmelden' }, { action: 'newVillage', label: 'Neues Dorf beginnen' }],
      poll: false,
    };
  }
  if (link === 'elsewhere') {
    return {
      title: 'Dein Dorf ist gerade woanders offen',
      text: 'Du spielst es in einem anderen Tab oder auf einem anderen Gerät. Damit nichts verloren geht, läuft es immer nur an einer Stelle.',
      buttons: [{ action: 'playHere', label: 'Hier weiterspielen' }],
      poll: false,
    };
  }
  if (link === 'banned') {
    return {
      title: 'Du kannst gerade nicht spielen',
      text: 'Die Spielleitung hat dein Konto gesperrt. Dein Dorf bleibt erhalten.',
      buttons: [{ action: 'playHere', label: 'Erneut versuchen' }],
      poll: false,
    };
  }
  if (link === 'reset') {
    return {
      title: 'Dein Dorf wurde zurückgesetzt',
      text: 'Die Spielleitung hat dein Dorf zurückgesetzt. Du behältst dein Konto und beginnst mit einem neuen Dorf.',
      buttons: [{ action: 'startOver', label: 'Neues Dorf beginnen' }],
      poll: false,
    };
  }
  if (link === 'ok' || offlineAllowed) return null;
  if (link === 'lost') {
    return {
      title: 'Spielserver nicht erreichbar',
      text: 'Das Spiel ist pausiert, bis die Verbindung wieder steht. Dein Fortschritt läuft auf dem Server weiter und geht nicht verloren.',
      buttons: RETRY,
      poll: true,
    };
  }
  return { title: 'Verbindung wird hergestellt …', text: 'Einen Moment bitte, das Spiel verbindet sich mit dem Spielserver.', buttons: RETRY, poll: true };
}
