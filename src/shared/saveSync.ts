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
}

/** So viel neuer muss der Server-Stand sein, damit er beim selben Konto gewinnt. */
export const SERVER_NEWER_MARGIN_MS = 5000;

export function decideSaveSync({ server, local, localOwner, uid }: SaveSyncInput): 'take-server' | 'push-local' {
  if (!server) return 'push-local';
  if (localOwner !== null && localOwner !== uid) return 'take-server';
  if (isUntouchedState(local) && !isUntouchedState(server.state)) return 'take-server';
  const localTs = num(isObj(local) ? local.lastTick : 0);
  return server.updatedAt > localTs + SERVER_NEWER_MARGIN_MS ? 'take-server' : 'push-local';
}
