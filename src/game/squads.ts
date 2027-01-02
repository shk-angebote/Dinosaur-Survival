/**
 * Trupps auf der Weltkarte: wo sie gerade sind, ihre Pfeillinie, ihr Schild und das Fenster beim Antippen.
 * gameRuntime.js sammelt eigene, fremde und Bautrupps in einer Liste; hier wird nur gerechnet und gezeichnet.
 */
import { RECALL_SAPPHIRES } from '../shared/marchRecall.ts';
import { MARCH_EMOTES, marchEmote } from '../shared/marchEmotes.ts';
import { TROOP_TYPES } from '../shared/troopRules.ts';

export interface WorldPoint { wx: number; wy: number }
export interface Squad {
  id: string;
  own: boolean;
  /** Auftrag, deutsch (wird beim Anzeigen übersetzt). */
  title: string;
  /** Spieler, dem der Trupp gehört; leer bei Dinoschwärmen. */
  name: string;
  tag: string;
  fromName: string;
  toName: string;
  from: WorldPoint;
  to: WorldPoint;
  startedAt: number;
  endsAt: number;
  back: boolean;
  color: string;
  troops?: Record<(typeof TROOP_TYPES)[number], number>;
  heroes?: { name: string; img?: string }[];
  /** Umdrehen: umsonst, mit Horn oder Saphiren, oder als Bautrupp. Fehlt, wenn es nicht geht. */
  recall?: 'free' | 'paid' | 'build';
  buildTarget?: string;
  /** Kennung, unter der ihn alle sehen. Fehlt, wenn nur der Besitzer ihn sieht (Spähtrupp, Heimweg der Jagd). */
  publicId?: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/&#60;/g, '&lt;').replace(/&#62;/g, '&gt;');
const clock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  const min = String(mm).padStart(2, '0');
  return h ? `${h}:${min}:${ss}` : `${min}:${ss}`;
};

export const squadProgress = (s: Pick<Squad, 'startedAt' | 'endsAt'>, now: number) =>
  Math.min(1, Math.max(0, (now - s.startedAt) / Math.max(1000, s.endsAt - s.startedAt)));

export function squadPos(s: Pick<Squad, 'from' | 'to' | 'startedAt' | 'endsAt'>, now: number): WorldPoint {
  const p = squadProgress(s, now);
  return { wx: s.from.wx + (s.to.wx - s.from.wx) * p, wy: s.from.wy + (s.to.wy - s.from.wy) * p };
}

const MAX_ARROWS = 200;
/** Kleine Pfeilspitzen entlang einer Linie in Laufrichtung, als ein einziger SVG-Pfad. */
export function arrowPath(x1: number, y1: number, x2: number, y2: number, gap: number, size: number): string {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < size * 2) return '';
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const step = Math.max(gap, len / MAX_ARROWS);
  let d = '';
  for (let at = size * 2; at <= len; at += step) {
    const tx = x1 + ux * at;
    const ty = y1 + uy * at;
    const bx = tx - ux * size;
    const by = ty - uy * size;
    const px = uy * size;
    const py = -ux * size;
    d += `M${(bx + px).toFixed(1)} ${(by + py).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${(bx - px).toFixed(1)} ${(by - py).toFixed(1)}`;
  }
  return d;
}

/** Pfeillinie; die Pfeile wandern in Laufrichtung (CSS schiebt sie um genau einen Abstand weiter). */
export function arrowLineSvg(seg: { x1: number; y1: number; x2: number; y2: number }, color: string, own: boolean): string {
  const gap = own ? 16 : 20;
  const d = arrowPath(seg.x1, seg.y1, seg.x2, seg.y2, gap, own ? 5 : 4);
  if (!d) return '';
  const len = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
  const dx = (((seg.x2 - seg.x1) / len) * gap).toFixed(1);
  const dy = (((seg.y2 - seg.y1) / len) * gap).toFixed(1);
  return `<g class="wm-march-arrows${own ? ' is-own' : ''}" style="stroke:${color};--dx:${dx}px;--dy:${dy}px"><path d="${d}"/></g>`;
}

/** Trupp unter dem Finger: der nächste im Umkreis, sonst einer, dessen Uhr getroffen ist. */
export function pickSquad(points: readonly { id: string; sx: number; sy: number }[], x: number, y: number): string | null {
  let best: string | null = null;
  let bestAt = 26;
  for (const p of points) {
    const onBadge = Math.abs(x - p.sx) <= 26 && y > p.sy && y - p.sy <= 40;
    const at = Math.hypot(x - p.sx, y - p.sy);
    const dist = onBadge ? Math.min(at, 20 + Math.abs(x - p.sx) / 10) : at;
    if (dist < bestAt) {
      best = p.id;
      bestAt = dist;
    }
  }
  return best;
}

const playerLabel = (s: Pick<Squad, 'name' | 'tag'>) => esc(s.tag ? `[${s.tag}] ${s.name}` : s.name);

/** Schild unter dem Trupp: Uhr und, aus der Nähe, der Name des Spielers. */
export function squadBadge(s: Squad, sx: number, sy: number, remSec: number, showName: boolean): string {
  if (!(remSec > 0)) return '';
  const name = showName && s.name
    ? `<text class="wm-march-name" data-no-i18n x="0" y="19" text-anchor="middle">${playerLabel(s)}</text>`
    : '';
  return `<g class="wm-march-timer" transform="translate(${sx.toFixed(1)}, ${(sy + 26).toFixed(1)})"><rect x="-22" y="-7" width="44" height="14" rx="7" fill="rgba(12, 10, 9, 0.86)" stroke="${s.color}" stroke-width="1.15"/><text x="0" y="3" text-anchor="middle" fill="#fef3c7" font-size="8.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${clock(remSec)}</text>${name}</g>`;
}

/** Sprechblase mit einem Emote über dem Trupp. */
export function emoteBubble(emote: string, sx: number, sy: number): string {
  const e = marchEmote(emote);
  return e ? `<g class="wm-march-emote" transform="translate(${sx.toFixed(1)}, ${(sy - 34).toFixed(1)})"><path d="M-5 13 0 21 5 13Z"/><circle r="16"/><text y="7" text-anchor="middle" font-size="19">${e.icon}</text></g>` : '';
}

const TROOP_NAMES = { slinger: 'Steinschleuderer', clubman: 'Keulenschwinger', dinorider: 'Dinoreiter' } as const;

/** Uhr und Balken, ändern sich laufend und stehen deshalb getrennt von den Knöpfen. */
export function squadClockHtml(s: Squad, now: number): string {
  const pct = Math.round(squadProgress(s, now) * 100);
  return `<div class="squad-clock"><span>Ankunft in</span><span class="mono">${clock((s.endsAt - now) / 1000)}</span></div>
    <div class="squad-bar"><i style="width:${pct}%; background:${s.color}"></i></div>`;
}

function wayButton(which: 'from' | 'to', label: string, name: string, p: WorldPoint): string {
  return `<button type="button" class="squad-way" data-squad-go="${which}"><small>${label}</small><b>${esc(name)}</b><span class="mono">[${Math.floor(p.wx)}, ${Math.floor(p.wy)}]</span></button>`;
}

function recallButton(s: Squad, horns: number, sapphires: number): string {
  if (!s.own || !s.recall) return '';
  if (s.recall === 'free') return `<button type="button" class="btn-primary" data-wm-recall="${esc(s.id)}">Zurückrufen</button>`;
  if (s.recall === 'build') return `<button type="button" class="btn-primary" data-con-recall="${esc(s.buildTarget ?? '')}">Zurückrufen</button>`;
  return horns > 0
    ? `<button type="button" class="btn-primary" data-squad-recall="item"><span>Zurückrufen</span></button><p class="squad-note"><span>Verbraucht ein Rückruf-Horn.</span> <span>Im Rucksack:</span> <span class="mono">${horns}</span></p>`
    : `<button type="button" class="btn-primary" data-squad-recall="sapphires"${sapphires < RECALL_SAPPHIRES ? ' disabled' : ''}><span>Zurückrufen</span> <span class="mono">💎 ${RECALL_SAPPHIRES}</span></button><p class="squad-note">Du hast kein Rückruf-Horn, deshalb kostet es Saphire.</p>`;
}

/** Fenster eines angetippten Trupps, ohne Uhr. `boosts`: fertige Tempo-Knöpfe, `tileOf`: Feld, das bei diesem Punkt angezeigt wird. */
export function squadSheetHtml(s: Squad, purse: { horns: number; sapphires: number; boosts: string; tileOf?: (p: WorldPoint) => WorldPoint }): string {
  const tile = purse.tileOf ?? ((p: WorldPoint) => p);
  const troops = s.own && s.troops ? TROOP_TYPES.filter((t) => s.troops![t] > 0) : [];
  const heroes = (s.own && s.heroes) || [];
  return `
    ${s.name ? `<p class="squad-owner" data-no-i18n>${playerLabel(s)}</p>` : ''}
    <div class="squad-ways">${wayButton('from', 'Ursprung', s.fromName, tile(s.from))}${wayButton('to', 'Ziel', s.toName, tile(s.to))}</div>
    ${heroes.length ? `<div class="squad-heroes">${heroes.map((h) => `<span class="squad-hero">${h.img ? `<img src="${esc(h.img)}" alt="" />` : ''}<span>${esc(h.name)}</span></span>`).join('')}</div>` : ''}
    ${troops.length ? `<div class="squad-troops">${troops.map((t) => `<span><span>${TROOP_NAMES[t]}</span> <b class="mono">${s.troops![t].toLocaleString('de-DE')}</b></span>`).join('')}</div>` : ''}
    ${s.own && purse.boosts ? `<div><p class="sheet-section-title">Beschleunigen</p>${purse.boosts}</div>` : ''}
    ${s.own && s.publicId ? `<div><p class="sheet-section-title">Emote für alle zeigen</p><div class="squad-emotes">${MARCH_EMOTES.map((e) => `<button type="button" data-squad-emote="${e.id}" aria-label="${e.label}" title="${e.label}">${e.icon}</button>`).join('')}</div></div>` : ''}
    <button type="button" class="btn-secondary" data-squad-follow="1">Trupp verfolgen</button>
    ${recallButton(s, purse.horns, purse.sapphires)}`;
}
