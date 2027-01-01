/** Fenster „Ausrüstungskisten öffnen“: Anzahl mit Schieberegler wählen, danach die Ausbeute. Den Inhalt würfelt der Server. */
import { MAX_CHESTS_PER_OPEN, MAX_GEAR_ITEMS } from '../shared/gearRules.ts';

const fmtInt = (n: number): string => n.toLocaleString('de-DE');

/** So viele Kisten gehen auf einmal: Vorrat, Obergrenze und freier Platz in der Ausrüstungstasche. */
export function chestsOpenable(have: number, gearOwned: number): number {
  return Math.max(0, Math.min(have, MAX_CHESTS_PER_OPEN, MAX_GEAR_ITEMS - gearOwned));
}

export const clampChests = (value: unknown, max: number): number => Math.min(max, Math.max(1, Math.round(Number(value)) || 1));

const head = (title: string) => `
  <div class="speedup-modal-head">
    <h3 class="speedup-modal-title">${title}</h3>
    <button type="button" class="close-btn" id="btnCloseCenterModal" aria-label="Schließen">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
    </button>
  </div>`;

export interface ChestPick {
  have: number;
  max: number;
  chosen: number;
  icon: string;
}

export function chestPickMarkup({ have, max, chosen, icon }: ChestPick): string {
  const title = head('Ausrüstungskisten öffnen');
  if (max < 1) return `<div class="chest-pick">${title}<p class="chest-note">Deine Ausrüstungstasche ist voll. Zerlege zuerst Ausrüstung, die du nicht brauchst.</p></div>`;
  const presets = [...new Set([1, 10, 50].filter((n) => n < max))];
  return `
    <div class="chest-pick">
      ${title}
      <div class="chest-amount">
        <span class="chest-icon" aria-hidden="true">${icon}</span>
        <strong class="mono" id="chestCount">${fmtInt(chosen)}</strong>
        <span>von ${fmtInt(have)} Kisten</span>
      </div>
      <input type="range" class="barracks-qty-slider chest-slider" id="chestRange" min="1" max="${max}" step="1" value="${chosen}" aria-label="Anzahl der Kisten" ${max > 1 ? '' : 'disabled'} />
      <div class="chest-presets">
        ${presets.map((n) => `<button type="button" class="barracks-preset-btn" data-chest-set="${n}">${n}</button>`).join('')}
        <button type="button" class="barracks-preset-btn" data-chest-set="${max}">Max (${fmtInt(max)})</button>
      </div>
      ${max < have ? `<p class="chest-note">Du kannst höchstens ${fmtInt(max)} auf einmal öffnen.</p>` : ''}
      <button type="button" class="btn-primary" id="btnOpenChests">Öffnen</button>
    </div>`;
}

export interface ChestResult {
  /** Anzahl je Seltenheit, seltenste zuerst */
  found: { key: string; label: string; count: number }[];
  left: number;
}

export function chestResultMarkup({ found, left }: ChestResult): string {
  return `
    <div class="chest-pick">
      ${head('Neue Ausrüstung')}
      <ul class="chest-found">
        ${found.map((f) => `<li class="hd-drop-chip gear-rarity-${f.key}"><span>${f.label}</span><strong class="mono">${fmtInt(f.count)}×</strong></li>`).join('')}
      </ul>
      ${left > 0 ? `<button type="button" class="btn-primary" id="btnChestsAgain">Weitere öffnen</button>` : ''}
    </div>`;
}

export const chestErrorMarkup = (text: string): string => `<div class="chest-pick">${head('Ausrüstungskisten öffnen')}<p class="chest-note" role="alert">${text}</p></div>`;
