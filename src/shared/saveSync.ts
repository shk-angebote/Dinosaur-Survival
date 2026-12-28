/**
 * Welcher Spielstand gilt beim Start: der im Browser oder der auf dem Server?
 *
 * Wichtig: Bevor das entschieden ist, darf der Browser nichts speichern und nichts abgleichen. Sonst überschreibt ein neues
 * Gerät mit seinem leeren Stand das Konto (der Abgleich wertet "weniger als erwartet" als Ausgabe).
 */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Wurde mit diesem Stand noch nichts gemacht (keine Gebäude, Truppen, Helden, Saphire, VIP-Punkte)? */
export function isUntouchedState(state: unknown): boolean {
  if (!isObj(state)) return true;
  if (num(state.sapphires) > 0 || num(state.vipPoints) > 0) return false;
  if (isObj(state.buildings) && Object.values(state.buildings).some((b) => isObj(b) && num(b.level) > 0)) return false;
  if (isObj(state.troops) && Object.values(state.troops).some((n) => num(n) > 0)) return false;
  if (isObj(state.heroes) && Object.values(state.heroes).some((h) => isObj(h) && h.unlocked === true)) return false;
  return true;
}

export interface SaveSyncInput {
  /** Gültiger Server-Spielstand dieses Kontos, falls vorhanden. */
  server: { state: unknown; updatedAt: number } | null;
  local: unknown;
  /** Konto, zu dem der Stand im Browser gehört; null = unbekannt (alter Stand oder neuer Browser). */
  localOwner: string | null;
  uid: string;
  /**
   * Zeitstempel des Server-Stands, den dieser Browser zuletzt selbst gespeichert oder geholt hat; null = unbekannt.
   * Die Uhrzeit im Spielstand taugt nicht zum Vergleich: Schon das Öffnen setzt sie auf „jetzt“.
   */
  knownServerAt: number | null;
}

/**
 * 'foreign' = im Browser liegt das Dorf eines anderen Kontos, und dieses Konto hat selbst noch keins (z. B. nach dem Abmelden).
 * Dann entscheidet der Spieler: wieder anmelden oder neu anfangen. Bis dahin wird nichts gespeichert und nichts gemeldet.
 */
export function decideSaveSync({ server, local, localOwner, uid, knownServerAt }: SaveSyncInput): 'take-server' | 'push-local' | 'foreign' {
  const otherAccount = localOwner !== null && localOwner !== uid;
  if (!server) return otherAccount && !isUntouchedState(local) ? 'foreign' : 'push-local';
  if (otherAccount) return 'take-server';
  if (isUntouchedState(server.state)) return 'push-local';
  if (isUntouchedState(local)) return 'take-server';
  // Hat seitdem ein anderes Gerät gespeichert, ist der Stand hier alt
  return server.updatedAt === knownServerAt ? 'push-local' : 'take-server';
}
