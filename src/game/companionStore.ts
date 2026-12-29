/**
 * Begleiter im Browser: Stand vom Server, welcher Begleiter bei welcher Unternehmung mitzieht, und die Zeile mit der
 * Auswahl, die in allen Trupp-Fenstern gleich aussieht. Verbindlich prüft und rechnet immer der Server.
 */
import { tm } from '../shared/mailI18n';
import {
  COMPANION_IDS,
  COMPANION_ITEM_NAMES,
  COMPANION_STATS,
  COMPANIONS,
  companionBonus,
  isCompanionId,
  sanitizeCompanions,
  suggestCompanion,
  type CompanionBonus,
  type CompanionId,
  type CompanionItem,
  type CompanionsDTO,
  type CompanionStat,
  type CompanionUse,
  type Supply
} from '../shared/companionRules';
import type { EconomyCommandRequest, EconomyCommandResponse } from '../shared/apiTypes';
import { gameNow } from './gameClock';
import { lootList } from './lootList';

export const COMPANIONS_EVENT = 'ashvale:companions';
export const OPEN_STABLE_EVENT = 'ashvale:stable';

/** Deutsche Namen; übersetzt wird beim Anzeigen (uiTextStable.ts). */
export const COMPANION_NAMES: Readonly<Record<CompanionId, string>> = {
  boar: 'Wildschwein', wolf: 'Wolf', raptor: 'Raptor', bear: 'Bär', mammoth: 'Mammut', sabertooth: 'Säbelzahntiger'
};
export const SKILL_NAMES: Readonly<Record<CompanionId, string>> = {
  boar: 'Spürnase', wolf: 'Rudelführer', raptor: 'Schneller Jäger', bear: 'Unerschütterlicher Wächter', mammoth: 'Koloss', sabertooth: 'Tödlicher Jäger'
};
export const STAT_NAMES: Readonly<Record<CompanionStat, string>> = {
  attack: 'Angriff', lethality: 'Letalität', defense: 'Verteidigung', health: 'Gesundheit', capacity: 'Marschgröße', march: 'Marschtempo', gather: 'Sammelertrag', loot: 'Jagdbeute'
};
/** Kurzname auf der kleinen Kachel im Rucksack. */
export const COMPANION_ITEM_SHORT: Readonly<Record<CompanionItem, string>> = {
  companionTicket: 'Schein', companionFood: 'Futter', companionKit: 'Training', companionFragment: 'Fragment', companionLeather: 'Leder', companionStone: 'Schliffstein', companionEssence: 'Essenz'
};
/** Wofür die Gegenstände da sind und woher sie kommen. */
export const COMPANION_ITEM_DESC: Readonly<Record<CompanionItem, string>> = {
  companionTicket: 'Damit rekrutierst du im Stall einen zufälligen Begleiter. Fundort: Tagesration, Wochenziele, Dodo-Jagd und Weltboss.',
  companionFood: 'Bringt Begleiter auf höhere Stufen. Fundort: Tagesration, Wochenziele und gewonnene Jagden.',
  companionKit: 'Ab Begleiter-Stufe 5 fürs Training nötig. Fundort: Tagesration und Wochenziele.',
  companionFragment: 'Zählt für jeden Begleiter: zum Freischalten oder für den nächsten Stern. Fundort: Wochenziele, Dodo-Jagd und Weltboss.',
  companionLeather: 'Material für Begleiter-Ausrüstung. Fundort: gewonnene Jagden, Boss-Rallyes und Tagesration.',
  companionStone: 'Material für Begleiter-Ausrüstung. Fundort: Sammelstellen, Boss-Rallyes und Tagesration.',
  companionEssence: 'Seltenes Material für violette, orange und rote Ausrüstung. Fundort: Glutregen, Weltboss, Boss-Rallyes und Wochenziele.'
};
export const RARITY_COLORS: readonly string[] = ['', '#4ade80', '#60a5fa', '#c084fc', '#fb923c', '#f87171'];

interface Source {
  companions?: unknown;
  away?: unknown;
  stableLevel: number;
  inventory: Record<string, number>;
}
type StableResult = Partial<EconomyCommandResponse> & { ok: boolean; error?: string };
let source: () => Source | null = () => null;
let runner: (command: Partial<EconomyCommandRequest>) => Promise<StableResult> = async () => ({ ok: false });
export function connectCompanions(read: typeof source, run: typeof runner): void {
  source = read;
  runner = run;
}
export const stableCommand = (command: Partial<EconomyCommandRequest>): Promise<StableResult> => runner(command);
export const companionsChanged = (): void => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(COMPANIONS_EVENT));
};

/** Nachschub für den Stall als Text. Ohne Stall gibt es keinen, dann bleibt die Liste leer. */
export const stableSupplyList = (supply: Supply): string[] =>
  (source()?.stableLevel ?? 0) >= 1 ? lootList(supply as Record<string, number>, (id) => tm(COMPANION_ITEM_NAMES[id as CompanionItem])) : [];

export interface CompanionView {
  companions: CompanionsDTO;
  away: Set<CompanionId>;
  stableLevel: number;
  inventory: Record<string, number>;
}
export function companionView(): CompanionView {
  const s = source();
  return {
    companions: sanitizeCompanions(s?.companions),
    away: new Set((Array.isArray(s?.away) ? s.away : []).filter(isCompanionId)),
    stableLevel: s?.stableLevel ?? 0,
    inventory: s?.inventory ?? {}
  };
}

// ---------------------------------------------------------------- Auswahl je Unternehmung

/** 'auto' = der Stallmeister schlägt vor. */
type Choice = { pick: 'auto' | 'none' | CompanionId; skill: boolean };
const KEY = 'ashvale_companion_choice_v1';
let choices: Partial<Record<CompanionUse, Choice>> | null = null;
function loadChoices(): Partial<Record<CompanionUse, Choice>> {
  if (!choices) {
    try {
      choices = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch {
      choices = {};
    }
  }
  return choices!;
}
function choiceFor(use: CompanionUse): Choice {
  const c = loadChoices()[use];
  return { pick: c && (c.pick === 'none' || isCompanionId(c.pick)) ? c.pick : 'auto', skill: c?.skill === true };
}
function setChoice(use: CompanionUse, next: Choice): void {
  loadChoices()[use] = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(choices));
  } catch {
    /* gilt dann nur bis zum Neuladen */
  }
  companionsChanged();
}

export interface CompanionPick {
  id: CompanionId;
  skill: boolean;
  bonus: CompanionBonus;
}
/** Wer mitziehen kann: freigeschaltet, zu Hause und nicht Dorfwache. */
export const freeCompanions = (v: CompanionView): CompanionId[] =>
  COMPANION_IDS.filter((id) => v.companions.pets[id].unlocked && !v.away.has(id) && v.companions.guard !== id);

/** Begleiter, der bei dieser Unternehmung mitzieht. */
export function currentCompanion(use: CompanionUse, v = companionView()): CompanionPick | null {
  if (v.stableLevel < 1) return null;
  const { pick, skill } = choiceFor(use);
  if (pick === 'none') return null;
  const free = freeCompanions(v);
  const id = pick !== 'auto' && free.includes(pick) ? pick : suggestCompanion(use, v.companions, free);
  if (!id) return null;
  const pet = v.companions.pets[id];
  const ready = skill && pet.skillReadyAt <= gameNow();
  return { id, skill: ready, bonus: companionBonus(id, pet, ready) };
}
/** Felder für die Anfrage an den Server. */
export function companionFields(use: CompanionUse): { companionId?: CompanionId; companionSkill?: boolean } {
  const c = currentCompanion(use);
  return c ? { companionId: c.id, companionSkill: c.skill } : {};
}
export const currentBonus = (use: CompanionUse | null | undefined): CompanionBonus | undefined => (use ? currentCompanion(use)?.bonus : undefined);

/** Der Trupp ist los. Die Spezialfähigkeit gilt nur für diesen einen Zug und muss neu gewählt werden. */
export function companionSent(use: CompanionUse): void {
  const c = choiceFor(use);
  if (c.skill) setChoice(use, { ...c, skill: false });
  // Gleich nachfragen, wer jetzt unterwegs ist. Sonst steht der Begleiter bis zum nächsten Abgleich noch als frei da.
  if (typeof window !== 'undefined') void window.DinoMultiplayer?.requestEconomySync?.();
}

// ---------------------------------------------------------------- Anzeige

export const pct = (n: number): string => `+${String(Math.round(n * 10) / 10).replace('.', ',')} %`;
export const bonusParts = (b: CompanionBonus): string[] => COMPANION_STATS.filter((s) => b[s]).map((s) => `${tm(STAT_NAMES[s])} ${pct(b[s]!)}`);
/** Ohne Werte, die bei dieser Unternehmung nichts bringen. Rallye und Weltboss haben feste Marschzeiten. */
const usefulParts = (use: CompanionUse, b: CompanionBonus): string[] =>
  bonusParts({ ...b, loot: use === 'hunt' ? b.loot : 0, gather: use === 'gather' ? b.gather : 0, march: use === 'rally' || use === 'boss' ? 0 : b.march });
export const companionImage = (id: CompanionId, skin = 'natural'): string => `/assets/companions/${id}_${skin}.webp`;

const clock = (ms: number): string => {
  const min = Math.ceil(ms / 60_000);
  return min >= 60 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} h` : `${min} min`;
};
export const skillRest = (readyAt: number): string => clock(readyAt - gameNow());

const face = (id: CompanionId, v: CompanionView) =>
  `<img class="companion-face" style="border-color:${RARITY_COLORS[COMPANIONS[id].rarity]}" src="${companionImage(id, v.companions.pets[id].skin)}" alt="" width="44" height="44">`;

/** Zeile für die Trupp-Fenster; leer, solange es keinen Stall oder keinen Begleiter gibt. Ohne `loot` in den Höhlenkammern: Dort ist die Beute fest. */
export function companionRowHtml(use: CompanionUse, loot = true): string {
  const v = companionView();
  if (v.stableLevel < 1 || !COMPANION_IDS.some((id) => v.companions.pets[id].unlocked)) return '';
  const c = currentCompanion(use, v);
  const pet = c && v.companions.pets[c.id];
  const resting = pet && pet.skillReadyAt > gameNow();
  const none = freeCompanions(v).length ? 'Ohne Begleiter' : 'Gerade ist kein Begleiter frei.';
  return `
    <div class="companion-row">
      <button type="button" class="companion-pick" data-companion-open="${use}">
        ${c ? face(c.id, v) : '<span class="companion-face is-empty">–</span>'}
        <span class="companion-text">
          <b>${tm(c ? COMPANION_NAMES[c.id] : none)}</b>
          <small>${c ? usefulParts(use, loot ? c.bonus : { ...c.bonus, loot: 0 }).join(', ') : tm('Begleiter wählen')}</small>
        </span>
        <span class="companion-change">${tm('Ändern')}</span>
      </button>
      ${c && pet ? `<button type="button" class="companion-skill${c.skill ? ' is-on' : ''}" data-companion-skill="${use}" aria-pressed="${c.skill}" ${resting ? 'disabled' : ''}>
        <b>${tm(SKILL_NAMES[c.id])}</b>
        <small>${resting ? `${tm('ruht noch')} ${skillRest(pet.skillReadyAt)}` : tm(c.skill ? 'wird eingesetzt' : 'antippen zum Einsetzen')}</small>
      </button>` : ''}
    </div>`;
}

function openList(use: CompanionUse): void {
  document.getElementById('companionList')?.remove();
  const v = companionView();
  const now = currentCompanion(use, v);
  const { pick } = choiceFor(use);
  const free = freeCompanions(v);
  const wrap = document.createElement('div');
  wrap.id = 'companionList';
  wrap.className = 'companion-list-backdrop';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-label', tm('Begleiter wählen'));
  const row = (value: string, inner: string, on: boolean, off = false) =>
    `<button type="button" class="companion-option${on ? ' is-on' : ''}" data-companion-choose="${value}" ${off ? 'disabled' : ''}>${inner}</button>`;
  const text = (title: string, sub: string) => `<span class="companion-text"><b>${title}</b><small>${sub}</small></span>`;
  wrap.innerHTML = `<div class="companion-list">
    <h3>${tm('Begleiter wählen')}</h3>
    ${row('auto', text(tm('Vorschlag des Stallmeisters'), tm('Nimmt immer den passendsten freien Begleiter.')), pick === 'auto')}
    ${COMPANION_IDS.filter((id) => v.companions.pets[id].unlocked)
      .map((id) => {
        const off = !free.includes(id);
        const why = v.companions.guard === id ? 'Bewacht das Dorf' : 'Ist unterwegs';
        return row(id, face(id, v) + text(`${tm(COMPANION_NAMES[id])} <i>${tm('St.')} ${v.companions.pets[id].level}</i>`, off ? tm(why) : usefulParts(use, companionBonus(id, v.companions.pets[id])).join(', ')), pick === id || (pick === 'auto' && now?.id === id), off);
      })
      .join('')}
    ${row('none', text(tm('Ohne Begleiter'), ''), pick === 'none')}
  </div>`;
  wrap.addEventListener('click', (e) => {
    const option = (e.target as HTMLElement).closest<HTMLElement>('[data-companion-choose]');
    // Die Fähigkeit galt dem bisherigen Begleiter; der neue setzt seine nur ein, wenn man sie antippt
    if (option) setChoice(use, { pick: option.dataset.companionChoose as Choice['pick'], skill: false });
    if (option || e.target === wrap) wrap.remove();
  });
  document.body.appendChild(wrap);
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    const open = target?.closest?.<HTMLElement>('[data-companion-open]');
    if (open) return openList(open.dataset.companionOpen as CompanionUse);
    const skill = target?.closest?.<HTMLElement>('[data-companion-skill]');
    if (skill) {
      const use = skill.dataset.companionSkill as CompanionUse;
      setChoice(use, { ...choiceFor(use), skill: !choiceFor(use).skill });
    }
  });
}
