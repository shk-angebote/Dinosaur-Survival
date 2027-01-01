/**
 * Gespeicherter Spielstand und Server-Buch (Aufgabe M6a).
 *
 * `player/save` speichert weiterhin den Browser-Spielstand (Profil, Anzeige-Daten, Berichte ...), aber die Wirtschaftswerte darin
 * gehören dem Server-Buch. Beim Speichern und Laden werden sie aus dem Buch überschrieben, sobald es eines gibt.
 * Ein gefälschter Spielstand ändert so nichts mehr, und ein zweites Gerät bekommt immer die echten Werte.
 */
import { CLEAN_START_RESET_VERSION, type EconomyLedgerDTO, type PlayerSaveDTO, type WorldSettlementDTO } from '../shared/apiTypes.ts';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Spielstand, den ein Gerät vom Server bekommt. Fehlt er, obwohl es ein Buch gibt, entsteht er aus dem Buch:
 * Sonst hielte das Gerät das Konto für leer und finge von vorn an.
 */
export function saveForClient(
  uid: string,
  save: PlayerSaveDTO | null,
  ledger: EconomyLedgerDTO | undefined,
  settlement: Pick<WorldSettlementDTO, 'tribeName' | 'tileX' | 'tileY'> | undefined
): PlayerSaveDTO | null {
  if (save) return { ...save, tribeName: settlement?.tribeName || save.tribeName, state: overlayLedgerOnState(save.state, ledger) };
  if (!ledger) return null;
  const state = {
    resetVersion: CLEAN_START_RESET_VERSION,
    started: true,
    ...(settlement ? { homeTile: { x: settlement.tileX, y: settlement.tileY } } : {}),
  };
  return { uid, schemaVersion: 1, tribeName: settlement?.tribeName ?? '', state: overlayLedgerOnState(state, ledger), updatedAt: ledger.atMs };
}

/** Gibt eine Kopie des Spielstands zurück, bei der die Wirtschaftswerte aus dem Buch stammen. Ohne Buch bleibt alles wie es ist. */
export function overlayLedgerOnState(state: Record<string, unknown>, ledger: EconomyLedgerDTO | undefined): Record<string, unknown> {
  if (!ledger) return state;
  const out: Record<string, unknown> = { ...state };
  out.resources = { ...(isObj(state.resources) ? state.resources : {}), ...ledger.resources };
  out.ember = ledger.ember;
  out.morale = ledger.morale;
  out.pop = { ...(isObj(state.pop) ? state.pop : {}), ...ledger.pop };
  if (ledger.sapphires !== undefined) out.sapphires = ledger.sapphires;
  if (ledger.inventory) out.inventory = { ...ledger.inventory };
  if (ledger.vip) out.vipPoints = ledger.vip.points;
  if (ledger.world) {
    out.stamina = ledger.world.stamina;
    out.staminaRegenAt = ledger.world.staminaRegenAt;
    out.marketClaimAt = ledger.world.marketClaimAt;
  }
  const oldB = isObj(state.buildings) ? state.buildings : {};
  const b: Record<string, unknown> = { ...oldB };
  for (const [id, lv] of Object.entries(ledger.buildings)) {
    b[id] = { ...(isObj(oldB[id]) ? (oldB[id] as Record<string, unknown>) : {}), level: lv.level, workers: lv.workers };
  }
  out.buildings = b;
  return out;
}
