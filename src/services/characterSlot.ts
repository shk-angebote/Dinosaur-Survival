/**
 * Gewählter Charakter (Platz 1 oder 2) im Browser.
 *
 * - Der Platz steht in localStorage (`ashvale.characterSlot`). Wechseln = Platz setzen und Seite neu laden.
 * - Bei Platz 2 bekommt jede Server-Anfrage den Kopf `X-Character-Slot: 2`.
 * - Bei Platz 2 werden die Browser-Speicherstellen, die zu EINEM Charakter gehören (Spielstand, Profilbild, Postfach ...),
 *   mit dem Zusatz `@c2` getrennt abgelegt. So bleiben beide Charaktere unabhängig und der eine überschreibt nie den anderen.
 *   Geräteweite Einstellungen (Sprache, Gast-Kennung ...) bleiben gemeinsam.
 */
import { parseCharacterSlot, type CharacterSlot } from '../shared/characterRules';

const SLOT_KEY = 'ashvale.characterSlot';

/** Speicherstellen, die zu genau einem Charakter gehören. */
export const PER_CHARACTER_KEYS: ReadonlySet<string> = new Set([
  'glut_und_basalt_save_v1',
  'glut_und_basalt_save_owner_uid',
  'glut_und_basalt_immutable_player_id_v1',
  'glut_basalt_profile_avatar_v1',
  'glut_basalt_tribe_name_v1',
  'glut_basalt_settled_trades_v1',
  'glut_basalt_local_alliances_v1',
  'glut_basalt_local_alliance_chat_v1',
  'glut_basalt_local_rallies_v1',
  'glut_basalt_rallies_local_v1',
  'glut_mailbox_sync_v1',
  'glut_basalt_mailbox_v2',
  'glut_basalt_shared_reports_v1',
  'glut_basalt_offer_purchases_v1',
  'glut_basalt_redeemed_gift_codes_v1',
  'glut_basalt_world_bookmarks_v1',
]);

export function slotStorageKey(key: string, slot: CharacterSlot): string {
  return slot === 2 && PER_CHARACTER_KEYS.has(key) ? `${key}@c2` : key;
}

let activeSlot: CharacterSlot = 1;
let installed = false;

export function getActiveSlot(): CharacterSlot {
  return activeSlot;
}

/** Platz merken und Seite neu laden (alles im Spiel startet dann mit dem anderen Charakter). */
export function switchToSlot(slot: CharacterSlot): void {
  try {
    window.localStorage.setItem(SLOT_KEY, String(slot));
  } catch {
    return;
  }
  window.location.reload();
}

/** Muss als Allererstes laufen, bevor andere Teile den Speicher lesen. */
export function installCharacterSlot(): void {
  if (installed || typeof window === 'undefined' || typeof Storage === 'undefined' || !window.localStorage) return;
  installed = true;
  const proto = Storage.prototype;
  const rawGet = proto.getItem;
  const rawSet = proto.setItem;
  const rawRemove = proto.removeItem;
  let stored: string | null = null;
  try {
    stored = rawGet.call(window.localStorage, SLOT_KEY);
  } catch {
    stored = null;
  }
  activeSlot = parseCharacterSlot(stored ?? undefined) ?? 1;

  if (activeSlot === 2) {
    proto.getItem = function (this: Storage, key: string) {
      return rawGet.call(this, this === window.localStorage ? slotStorageKey(key, 2) : key);
    };
    proto.setItem = function (this: Storage, key: string, value: string) {
      return rawSet.call(this, this === window.localStorage ? slotStorageKey(key, 2) : key, value);
    };
    proto.removeItem = function (this: Storage, key: string) {
      return rawRemove.call(this, this === window.localStorage ? slotStorageKey(key, 2) : key);
    };

    const rawFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!url.includes('/api/v1/')) return rawFetch(input, init);
      const headers = new Headers(init?.headers ?? (typeof input === 'object' && 'headers' in input ? (input as Request).headers : undefined));
      headers.set('X-Character-Slot', '2');
      return rawFetch(input, { ...init, headers });
    };
  }
}

// Beim ersten Import sofort einrichten (ES-Importe laufen vor dem restlichen Code, deshalb nicht erst in main.tsx).
installCharacterSlot();
