/** Kennung eines von der Spielleitung zurückgesetzten Dorfs (Server: src/server/villageReset.ts). */
export const RESET_CODE = 'village_reset';
export const RESET_HEADER = 'X-Village-Reset';
/** Speicherstelle im Browser, je Welt und Charakter. */
export const KNOWN_RESETS_KEY = 'glut_basalt_known_resets_v1';
export const RESET_MARK = /^[a-f0-9]{24}$/;
const MAX_KNOWN = 10;

/** Kennungen, die dieses Gerät schon kennt (gespeichert und im Kopf der Anfrage durch Komma getrennt), neueste zuletzt. */
export function addKnownReset(known: string | null, mark: string): string {
  const list = (known ?? '').split(',').filter((m) => RESET_MARK.test(m) && m !== mark);
  return [...list, mark].slice(-MAX_KNOWN).join(',');
}
