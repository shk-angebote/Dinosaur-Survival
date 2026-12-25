/**
 * Kammern der Dino-Höhlen: Fenster der Besitzer, Blatt „Trupp wählen“ und Marschkarte als HTML. Reine Funktionen, die Texte kommen aus chamberView.ts.
 * Übersetzt wird beim Anzeigen (src/shared/domI18n.ts). Beute und Dauer kommen schon in der Sprache des Spielers herein (data-no-i18n).
 */
import { CHAMBER_COUNT } from '../shared/dinoCaves.ts';
import { DINO_HUNT_STAMINA_COST } from '../shared/huntRules.ts';
import { caveMarchCard } from './caveMarkup.ts';
import { delvePhaseText, type ChamberBoard, type DelvePreview } from './chamberView.ts';
import type { DelveMarch } from './delveMarches.ts';

/** Leiste der Kammern und was als Nächstes dran ist. `clock`: Restzeit des eigenen Trupps, der unterwegs ist. */
export function chamberBoardHtml({ cells, progress, note, squad, next }: ChamberBoard, clock: string): string {
  return `
    <div class="cave-chambers">
      <span class="cave-bar" aria-hidden="true">${cells.map((c) => `<span class="cave-cell is-${c.state}${c.treasure ? ' is-treasure' : ''}"></span>`).join('')}</span>
      <span class="cave-force">${progress}</span>
    </div>
    ${note && `<p class="cave-line">${note}</p>`}
    ${squad ? `
    <div class="cave-holder is-own">
      <strong class="cave-who">${squad.phase}</strong>
      <span class="mono">${clock}</span>
    </div>` : ''}
    ${next ? `
    <div class="cave-holder">
      <strong class="cave-who">${next.title}</strong>
      <span class="cave-force">${next.who}</span>
      <div class="cave-loot">
        <span class="stat-label">Beute</span>
        ${next.loot.map((text) => `<span class="wm-fire-chip" data-no-i18n>${text}</span>`).join('')}
      </div>
    </div>` : ''}`;
}

export const chamberActionsHtml = (board: ChamberBoard): string =>
  board.next ? `<button type="button" class="btn-primary" data-delve-open="${board.caveId}">Trupp wählen</button>` : '';

/** Tiefe wählen. Steht für sich, damit beim Neuzeichnen der Vorschau kein Antippen verloren geht. */
export function delveDepthHtml({ from, depth }: DelvePreview): string {
  const step = (to: number, sign: string, label: string) =>
    `<button type="button" class="delve-step" data-delve-depth="${to}" aria-label="${label}"${to < from || to > CHAMBER_COUNT ? ' disabled' : ''}>${sign}</button>`;
  return `
    <p class="sheet-section-title">Wie tief soll dein Trupp gehen?</p>
    <div class="delve-depth">
      ${step(depth - 1, '−', 'Eine Kammer weniger')}
      <strong>bis Kammer ${depth}</strong>
      ${step(depth + 1, '+', 'Eine Kammer mehr')}
    </div>`;
}

/** Vorschau des Zugs. `beds`: freie Betten im Krankenzelt, `duration`: Hinweg, Kammern und Rückweg in Worten. */
export function delvePlanHtml({ rows, loot, wounded, risk }: DelvePreview, beds: number, duration: string): string {
  const chambers = rows.map((r) => `
      <tr><th scope="row">${r.chamber}</th><td>${r.who}</td><td>${r.power}</td><td class="delve-odds is-${r.tone}">${r.chance}</td></tr>`);
  return `
    <table class="delve-chambers">${chambers.join('')}
    </table>
    <dl class="delve-facts">
      <dt>Beute</dt><dd data-no-i18n>${loot.join(', ')}</dd>
      <dt>Verwundete</dt><dd>${wounded.toLocaleString('de-DE')} (freie Betten: ${beds.toLocaleString('de-DE')})</dd>
      <dt>Dauer</dt><dd data-no-i18n>${duration}</dd>
    </dl>
    ${risk && `<p class="cave-line">${risk}</p>`}`;
}

/** Kampfkraft und Aussicht noch einmal direkt über dem Knopf: Beim Wählen der Soldaten ist die Vorschau aus dem Bild gerutscht. Der Knopf trägt die Tiefe, die da steht. */
export function delveSendHtml({ caveId, depth, squadPower, outlook }: DelvePreview, problem: string): string {
  return `
    <div class="hunt-power-bar">
      <div><div class="stat-label">Trupp-Kampfkraft</div><strong class="mono">${squadPower}</strong></div>
      <div class="delve-outlook"><div class="stat-label">Aussicht bis Kammer ${depth}</div><strong class="delve-odds is-${outlook.tone}">${outlook.chance}</strong></div>
    </div>
    ${problem
      ? `<p class="wm-fire-problem">${problem}</p>`
      : `<button type="button" class="btn-primary" data-delve-send="${caveId}|${depth}">Losschicken (${DINO_HUNT_STAMINA_COST} Ausdauer)</button>`}`;
}

/** Karte des Trupps in der Leiste der Weltkarte. `boosts`: Knöpfe der Tempo-Items, in der Höhle wirken sie nicht. */
export const delveMarchHtml = (march: DelveMarch, nowMs: number, clock: string, boosts: string): string =>
  caveMarchCard(march.job.caveId, march, delvePhaseText(march, nowMs), clock, march.phase === 'exploring' ? '' : boosts);
