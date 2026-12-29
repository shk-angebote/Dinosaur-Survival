/**
 * Begleiter im Browser: Stand vom Server und die Zeile mit dem gewählten Begleiter, die in allen Trupp-Fenstern gleich
 * aussieht. Gewählt wird im Stall. Verbindlich prüft und rechnet immer der Server.
 */
import { tm } from '../shared/mailI18n';
import {
  activeCompanion,
  COMPANION_IDS,
  COMPANION_ITEM_NAMES,
  COMPANION_MAX_STARS,
  COMPANION_SLOTS,
  COMPANION_STATS,
  COMPANIONS,
  sanitizeCompanions,
  skillActiveUntil,
  type CompanionBonus,
  type CompanionId,
  type CompanionItem,
  type CompanionMarchDTO,
  type CompanionsDTO,
  type CompanionSlot,
  type CompanionStat,
  type Supply
} from '../shared/companionRules';
import type { EconomyCommandRequest, EconomyCommandResponse } from '../shared/apiTypes';
import { cleanCompanionReport } from '../shared/companionReport';
import { gameNow } from './gameClock';
import { lootList } from './lootList';

export const COMPANIONS_EVENT = 'ashvale:companions';
export const OPEN_STABLE_EVENT = 'ashvale:stable';

/** Deutsche Namen; übersetzt wird beim Anzeigen (uiTextStable.ts). */
export const COMPANION_NAMES: Readonly<Record<CompanionId, string>> = {
  boar: 'Wildschwein', wolf: 'Wolf', raptor: 'Raptor', bear: 'Bär', mammoth: 'Mammut', sabertooth: 'Säbelzahntiger'
};
/** Besondere Stärke, wirkt dauerhaft. */
export const TRAIT_NAMES: Readonly<Record<CompanionId, string>> = {
  boar: 'Spürnase', wolf: 'Rudelführer', raptor: 'Schneller Jäger', bear: 'Unerschütterlicher Wächter', mammoth: 'Koloss', sabertooth: 'Tödlicher Jäger'
};
/** Spezialfähigkeit, wirkt nach dem Einsetzen eine Stunde. */
export const SKILL_NAMES: Readonly<Record<CompanionId, string>> = {
  boar: 'Wühlrausch', wolf: 'Heulen des Rudels', raptor: 'Blitzsprint', bear: 'Dickes Fell', mammoth: 'Ruf der Herde', sabertooth: 'Todesbiss'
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
export const TIER_NAMES: readonly string[] = ['', 'Grün', 'Blau', 'Violett', 'Orange', 'Rot'];
export const SLOT_NAMES: Readonly<Record<CompanionSlot, string>> = { collar: 'Halsband', chest: 'Brustschutz', legs: 'Beinschutz', head: 'Kopfpanzer', arms: 'Armschutz', relic: 'Relikt' };
/** Einfache Strichzeichnungen je Ausrüstungsplatz. */
export const SLOT_ICONS: Readonly<Record<CompanionSlot, string>> = {
  collar: 'M5 8c0 7 14 7 14 0M12 13v3M10 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  chest: 'M7 4l5 2 5-2 2 5-2 9-5 3-5-3-2-9 2-5ZM12 6v15',
  legs: 'M8 3v8l-2 9h4l2-8 2 8h4l-2-9V3',
  head: 'M4 14a8 8 0 0 1 16 0v3h-5l-3-3-3 3H4v-3ZM6 8 3 4M18 8l3-4',
  arms: 'M7 3h6l1 9 4 3-3 6-7-4-1-14ZM8 8h5',
  relic: 'M12 3l6 7-6 11-6-11 6-7ZM6 10h12'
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

const face = (id: CompanionId, skin: string) =>
  `<img class="companion-face" style="border-color:${RARITY_COLORS[COMPANIONS[id].rarity]}" src="${companionImage(id, skin)}" alt="" width="44" height="44">`;

/**
 * Begleiter im Kampfbericht: Bild, Stufe, Sterne und die sechs Ausrüstungsplätze. Prüft die Daten selbst, weil geteilte
 * Berichte von anderen Spielern kommen; im Text steht deshalb nichts, was nicht aus unseren eigenen Listen stammt.
 */
export function companionReportHtml(raw: unknown): string {
  const c = cleanCompanionReport(raw);
  if (!c) return '';
  const slots = COMPANION_SLOTS.map((s) => {
    const g = c.gear[s];
    const label = `${tm(SLOT_NAMES[s])}: ${g ? `${tm(TIER_NAMES[g.tier])} +${g.level}` : tm('leer')}`;
    return `<span class="companion-gear${g ? '' : ' is-empty'}"${g ? ` style="border-color:${RARITY_COLORS[g.tier]}"` : ''} role="img" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SLOT_ICONS[s]}"/></svg>${g ? `<i>+${g.level}</i>` : ''}</span>`;
  }).join('');
  return `
    <div class="companion-report">
      ${face(c.id, c.skin)}
      <span class="companion-text">
        <b>${tm(COMPANION_NAMES[c.id])}</b>
        <small>${tm('St.')} ${c.level} <span class="companion-stars" role="img" aria-label="${c.stars}/${COMPANION_MAX_STARS}">${'★'.repeat(c.stars)}<i>${'★'.repeat(COMPANION_MAX_STARS - c.stars)}</i></span></small>
        ${c.skill ? `<small class="companion-live">${tm(SKILL_NAMES[c.id])}</small>` : ''}
      </span>
      <span class="companion-gears">${slots}</span>
    </div>`;
}

/** Zeile für die Trupp-Fenster; ein Tipp öffnet den Stall. Leer, solange es keinen Stall oder keinen Begleiter gibt. */
export function companionRowHtml(use: CompanionUse): string {
  const v = companionView();
  if (v.stableLevel < 1 || !COMPANION_IDS.some((id) => v.companions.pets[id].unlocked)) return '';
  const c = currentCompanion(v);
  const skill = c?.skill ? `<small class="companion-live">${tm(SKILL_NAMES[c.id])}: ${tm('wirkt noch')} ${skillLeft(v.companions.pets[c.id].skillReadyAt)}</small>` : '';
  return `
    <button type="button" class="companion-row" data-companion-stable>
      ${c ? face(c.id, v.companions.pets[c.id].skin) : '<span class="companion-face is-empty">–</span>'}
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
