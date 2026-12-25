/**
 * Glutregen: Fenster eines Brockens und Blatt „Trupp wählen“ als HTML. Reine Funktionen.
 * Übersetzt wird beim Anzeigen (src/shared/domI18n.ts), die Zeilen stehen in src/shared/uiTextWorld.ts.
 */
import type { FireLoot } from './fireRainView.ts';

export interface FireChunkCard {
  id: string;
  /** Ort auf der Karte, z. B. „[X: 312, Y: 908]“. */
  coords: string;
  loot: FireLoot;
  /** Fertige Dauern, z. B. „1 Min. 8 Sek.“. */
  march: string;
  salvage: string;
  /** So viele Brocken darf der Spieler in diesem Regen noch holen. */
  left: number;
  /** Der eigene Trupp ist dorthin unterwegs oder birgt gerade. */
  own: boolean;
  /** Warum gerade kein Trupp losziehen kann, '' = es geht. */
  problem: string;
}

const chips = (label: string, list: string[], kind: string): string => `
  <div class="wm-fire-loot is-${kind}">
    <span class="wm-nip-sec-label">${label}</span>
    ${list.map((text) => `<span class="wm-fire-chip">${text}</span>`).join('')}
  </div>`;

const lootHtml = (loot: FireLoot): string => chips('Sicher', loot.sure, 'sure') + chips('Mit Glück', loot.luck, 'luck');

const problemHtml = (problem: string): string => `<p class="wm-fire-problem">${problem}</p>`;

export function fireChunkWindowHtml(c: FireChunkCard): string {
  const actions = `
    <div class="wm-nip-actions">
      <button type="button" class="wm-nip-btn-primary" data-wm-fire-squad="${c.id}">Trupp wählen</button>
      <button type="button" class="wm-nip-btn-quick" data-wm-fire-quick="${c.id}">⚡ Direkt starten</button>
    </div>`;
  return `
    <div class="wm-nip-card is-fire">
      <div class="wm-nip-header">
        <div class="wm-nip-title-group">
          <div class="wm-nip-title-row">
            <h3 class="wm-nip-title">Glutbrocken</h3>
            <span class="mono wm-nip-coord">${c.coords}</span>
          </div>
          ${c.own ? '<span class="wm-nip-status is-own">⏳ Eigener Trupp im Einsatz</span>' : ''}
        </div>
        <button type="button" class="wm-nip-close" data-wm-preview-close="1" aria-label="Infofenster schließen">×</button>
      </div>
      ${lootHtml(c.loot)}
      <div class="wm-nip-meta-line">
        <span>Marsch: ${c.march}</span>
        <span>Bergung: ${c.salvage}</span>
        ${c.left > 0 ? `<span>Du darfst noch ${c.left} holen</span>` : ''}
      </div>
      ${c.own ? '' : c.problem ? problemHtml(c.problem) : actions}
    </div>`;
}

/** `picker`: vorhandene Auswahl der Helden und Soldaten. `squadSize`: wie viele gerade gewählt sind. */
export function fireChunkSheetHtml(c: FireChunkCard, picker: string, squadSize: number): string {
  return `
    <p class="sheet-desc">Die Beute ist für jeden Trupp gleich, ein Soldat genügt. Um Glutbrocken wird nicht gekämpft.</p>
    ${lootHtml(c.loot)}
    <div class="stat-grid">
      <div class="stat-box"><div class="stat-label">Marschzeit (einfach)</div><div class="stat-value mono">${c.march}</div></div>
      <div class="stat-box"><div class="stat-label">Bergung</div><div class="stat-value mono">${c.salvage}</div></div>
    </div>
    ${
      c.problem
        ? problemHtml(c.problem)
        : `${picker}
    <button class="btn-primary" data-wm-fire-send="${c.id}"${squadSize > 0 ? '' : ' disabled'}>${squadSize > 0 ? 'Trupp losschicken' : 'Helden oder Soldaten wählen'}</button>`
    }`;
}
