/**
 * Begleiter im Browser: Stand vom Server und die Zeile mit dem gewählten Begleiter, die in allen Trupp-Fenstern gleich
 * aussieht. Gewählt wird im Stall. Verbindlich prüft und rechnet immer der Server.
 */
import { tm } from '../shared/mailI18n';
import {
  activeCompanion,
  COMPANION_IDS,
  COMPANION_ITEM_NAMES,
  COMPANION_STATS,
  COMPANIONS,
  sanitizeCompanions,
  skillActiveUntil,
  type CompanionBonus,
  type CompanionId,
  type CompanionItem,
  type CompanionMarchDTO,
  type CompanionsDTO,
  type CompanionStat,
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
  stableLevel: number;
  inventory: Record<string, number>;
}
export function companionView(): CompanionView {
  const s = source();
  return {
    companions: sanitizeCompanions(s?.companions),
    stableLevel: s?.stableLevel ?? 0,
    inventory: s?.inventory ?? {}
  };
}

/** Der im Stall gewählte Begleiter mit seiner Wirkung in diesem Augenblick. Er gilt für alle Märsche und die Verteidigung. */
export const currentCompanion = (v = companionView()): CompanionMarchDTO | undefined => (v.stableLevel < 1 ? undefined : activeCompanion(v.companions, gameNow()));
export const currentBonus = (): CompanionBonus | undefined => currentCompanion()?.bonus;

// ---------------------------------------------------------------- Anzeige

export const pct = (n: number): string => `+${String(Math.round(n * 10) / 10).replace('.', ',')} %`;
export const bonusParts = (b: CompanionBonus): string[] => COMPANION_STATS.filter((s) => b[s]).map((s) => `${tm(STAT_NAMES[s])} ${pct(b[s]!)}`);
/** Wofür der Trupp losgeht. Davon hängt ab, welche Werte in der Zeile stehen; wirken tut der Begleiter überall. */
export type CompanionUse = 'hunt' | 'delve' | 'gather' | 'squad' | 'boss';
/** Ohne Werte, die hier nichts bringen: In den Höhlenkammern ist die Beute fest, der Weg zum Weltboss auch. */
const usefulParts = (use: CompanionUse, b: CompanionBonus): string[] =>
  bonusParts({ ...b, loot: use === 'hunt' ? b.loot : 0, gather: use === 'gather' ? b.gather : 0, march: use === 'boss' ? 0 : b.march });
export const companionImage = (id: CompanionId, skin = 'natural'): string => `/assets/companions/${id}_${skin}.webp`;

const clock = (ms: number): string => {
  const min = Math.ceil(ms / 60_000);
  return min >= 60 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} h` : `${min} min`;
};
export const skillRest = (readyAt: number): string => clock(readyAt - gameNow());
export const skillLeft = (readyAt: number): string => clock(skillActiveUntil({ skillReadyAt: readyAt }) - gameNow());

const face = (id: CompanionId, v: CompanionView) =>
  `<img class="companion-face" style="border-color:${RARITY_COLORS[COMPANIONS[id].rarity]}" src="${companionImage(id, v.companions.pets[id].skin)}" alt="" width="44" height="44">`;

/** Zeile für die Trupp-Fenster; ein Tipp öffnet den Stall. Leer, solange es keinen Stall oder keinen Begleiter gibt. */
export function companionRowHtml(use: CompanionUse): string {
  const v = companionView();
  if (v.stableLevel < 1 || !COMPANION_IDS.some((id) => v.companions.pets[id].unlocked)) return '';
  const c = currentCompanion(v);
  const skill = c?.skill ? `<small class="companion-live">${tm(SKILL_NAMES[c.id])}: ${tm('wirkt noch')} ${skillLeft(v.companions.pets[c.id].skillReadyAt)}</small>` : '';
  return `
    <button type="button" class="companion-row" data-companion-stable>
      ${c ? face(c.id, v) : '<span class="companion-face is-empty">–</span>'}
      <span class="companion-text">
        <b>${tm(c ? COMPANION_NAMES[c.id] : 'Kein Begleiter gewählt')}</b>
        <small>${c ? usefulParts(use, c.bonus).join(', ') : tm('Wähle im Stall einen aus.')}</small>
        ${skill}
      </span>
      <span class="companion-change">${tm('Zum Stall')}</span>
    </button>`;
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement | null)?.closest?.('[data-companion-stable]')) window.dispatchEvent(new Event(OPEN_STABLE_EVENT));
  });
}
