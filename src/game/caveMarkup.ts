/**
 * Dino-Höhlen: Schild auf der Weltkarte und Fenster als HTML. Reine Funktionen, die Texte kommen aus caveView.ts.
 * Übersetzt wird beim Anzeigen (src/shared/domI18n.ts), die Zeilen stehen in src/shared/uiTextCaves.ts.
 */
import type { CaveDTO } from '../shared/apiTypes.ts';
import { CAVE_SPOTS } from '../shared/caveSpots.ts';
import type { PvpMarch } from '../shared/pvpMarches.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';
import type { CaveCard, CaveSide, CaveSign } from './caveView.ts';
import { escapeHtml } from './escapeHtml.ts';

const SHOWN_STANDINGS = 5;

const sideClass = (side: CaveSide): string => (side === 'none' ? '' : ` is-${side}`);
/** Name einer Allianz: nie übersetzen und nie als HTML lesen. */
const player = (tag: string, cls: string, text: string): string => `<${tag} class="${cls}" data-no-i18n>${escapeHtml(text)}</${tag}>`;

export function caveSignHtml(cave: Pick<CaveDTO, 'id' | 'name' | 'x' | 'y'>, sign: CaveSign): string {
  return `
    <button class="wm-node is-dino is-boss is-cave${sideClass(sign.side)}${sign.fight ? ' is-fight' : ''}" data-wm-cave="${cave.id}" data-wx="${cave.x}" data-wy="${cave.y}" data-y-off="14" aria-label="${cave.name}">
      <div class="wm-caption">
        <div class="wm-cap-row"><span aria-hidden="true">🦴</span><span class="wm-cap-name">${cave.name}</span></div>
        ${sign.meta ? player('span', 'wm-cap-meta', sign.meta) : ''}
      </div>
    </button>`;
}

/** Karte eines eigenen Trupps in der Leiste der Weltkarte. `to`: Ziel auf der Karte in Prozent, `extra`: Knöpfe unter der Zeile. */
export function caveMarchCard(caveId: string | undefined, to: { targetX: number; targetY: number }, phase: string, clock: string, extra = ''): string {
  const spot = CAVE_SPOTS.find((s) => s.id === caveId);
  return `
    <div class="wm-march-card is-hunt" data-wm-focus-coords="${to.targetX}|${to.targetY}">
      <div class="wm-march-meta">
        <div class="wm-march-title">
          <span class="cave-march">🦴 <span>${spot?.name}</span> <span>[${spot?.x}, ${spot?.y}]</span></span>
          <span class="mono">${clock}</span>
        </div>
        <div class="wm-march-phase">${phase}</div>
        ${extra}
      </div>
    </div>`;
}

/** Trupp zum Kampf um eine Höhle. `arrived`: angekommen, die Antwort des Servers steht noch aus. */
export function caveMarchHtml(march: Pick<PvpMarch, 'cave' | 'targetX' | 'targetY' | 'troops'>, clock: string, arrived: boolean, extra = ''): string {
  const soldiers = TROOP_TYPES.reduce((sum, t) => sum + march.troops[t], 0);
  const phase = march.cave?.back ? 'Rückmarsch zur Siedlung' : arrived ? 'Trupp ist angekommen' : `Hinmarsch (${soldiers.toLocaleString('de-DE')} Soldaten)`;
  return caveMarchCard(march.cave?.caveId, march, phase, clock, extra);
}

/** Oberer Teil des Fensters. Ändert sich im Kampf jede Sekunde und steht deshalb getrennt von den Knöpfen. */
export function caveLiveHtml(card: CaveCard): string {
  const lines = [card.squad, ...card.lines].filter(Boolean).map((text) => `<p class="cave-line">${escapeHtml(text)}</p>`).join('');
  if (!card.fight) return lines;
  const { who, side, force, standings } = card.fight;
  // Die eigene Allianz steht auch dann da, wenn sie nicht unter den ersten ist
  const rows = standings
    .map((s, i) => ({ ...s, place: i + 1 }))
    .filter((s) => s.place <= SHOWN_STANDINGS || s.side === 'own')
    .map((s) => `
      <li class="cave-time${sideClass(s.side)}">
        <span class="cave-place">${s.place}.</span>${player('span', 'cave-who', s.who)}<span class="mono">${s.time}</span>
      </li>`)
    .join('');
  return `
    <div class="cave-holder${sideClass(side)}">
      <span class="stat-label">${side === 'none' ? 'Bewacht von' : 'Drin sitzt'}</span>
      ${side === 'none' ? `<strong class="cave-who">${who}</strong>` : player('strong', 'cave-who', who)}
      <span class="cave-force">${force}</span>
    </div>
    <div>
      <h3 class="sheet-section-title">Besetzungszeit</h3>
      ${rows ? `<ol class="cave-times">${rows}</ol>` : '<p class="cave-line">Noch hat keine Allianz die Höhle besetzt.</p>'}
    </div>
    ${lines}`;
}

export function caveActionsHtml(card: CaveCard): string {
  if (card.problem) return `<p class="wm-fire-problem">${card.problem}</p>`;
  if (card.action === 'reinforce') return `<button type="button" class="btn-primary" data-cave-attack="${card.id}">🛡 Besatzung verstärken</button>`;
  if (card.action === 'attack') {
    return `
      <button type="button" class="btn-primary" data-cave-attack="${card.id}">⚔ Allein angreifen</button>
      <button type="button" class="btn-primary" data-cave-rally="${card.id}">🚩 Allianz-Rally</button>`;
  }
  return '';
}
