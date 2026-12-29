/** Warum die Google-Anmeldung nicht geklappt hat, und was der Spieler tun kann. Übersetzt wird beim Anzeigen (uiTextAccount.ts). */
export type SignInProblem = 'homeScreen' | 'app' | 'blocked' | 'closed' | 'failed';

export const SIGN_IN_PROBLEM_TEXT: Record<SignInProblem, string> = {
  homeScreen:
    'Auf iPhone und iPad klappt die Google-Anmeldung nur in Safari, nicht vom Home-Bildschirm aus. Hier spielst du als Gast normal weiter. Wenn du das Spiel in Safari öffnest und dich dort anmeldest, kommt das Gast-Dorf von hier nicht mit.',
  app: 'In der App klappt die Google-Anmeldung noch nicht. Hier spielst du als Gast. Dein Dorf aus dem Browser findest du weiterhin im Browser.',
  blocked: 'Dein Browser hat das Anmeldefenster blockiert. Erlaube Pop-ups für diese Seite und versuche es noch einmal.',
  closed: 'Das Anmeldefenster wurde geschlossen, bevor die Anmeldung fertig war.',
  failed: 'Die Google-Anmeldung hat nicht geklappt. Bitte versuche es noch einmal.',
};

export function signInProblem(err: unknown): SignInProblem {
  const code = String((err as { code?: unknown } | null)?.code ?? '');
  if (code === 'auth/popup-blocked') return 'blocked';
  if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(code)) return 'closed';
  return 'failed';
}

/** Läuft das Spiel als Symbol vom iPhone-Startbildschirm? Dort öffnet Google die Anmeldung nicht (docs/hosting.md). */
export function isHomeScreenApp(nav: unknown): boolean {
  return (nav as { standalone?: unknown } | null | undefined)?.standalone === true;
}

/** Läuft das Spiel in der Android-App (Capacitor)? Google sperrt die Anmeldung in eingebauten Browsern. */
export function isNativeApp(win: unknown): boolean {
  return (win as { Capacitor?: { isNativePlatform?: () => boolean } } | null | undefined)?.Capacitor?.isNativePlatform?.() === true;
}
