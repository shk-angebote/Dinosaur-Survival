/**
 * Schattenrechnung im Serverbetrieb (M2a, Teil 2).
 *
 * Merkt sich pro Spieler den zuletzt gemeldeten Wirtschaftsstand und vergleicht ihn bei jedem Speichern mit der
 * Vorausrechnung (src/server/economyShadow.ts). Auffälligkeiten (Gutschriften unbekannter Herkunft, Abweichungen bei
 * Glut und Bevölkerung, Offline-Zeiträume) werden in data/economy-shadow.log protokolliert.
 *
 * Wichtig: Dieser Teil VERÄNDERT NICHTS am Spielstand und lehnt nichts ab. Er darf das Speichern nie stören:
 * Fehler werden abgefangen. Alle Eingaben stammen vom Browser und werden deshalb streng geprüft und begrenzt.
 */

import fs from 'fs';
import path from 'path';
import { BUILDING_RULES, maxLevelOf } from '../shared/buildingRules.ts';
import { sanitizeAllianceBonus } from '../shared/allianceEconomy.ts';
import {
  NEUTRAL_INPUTS,
  compareShadow,
  projectEconomy,
  type ShadowInputs,
  type ShadowReport,
  type ShadowState,
} from './economyShadow.ts';

export type ShadowLogSink = (line: string) => void;

const MAX_TRACKED_PLAYERS = 5000;
const MIN_COMPARE_GAP_MS = 500;
const SUMMARY_EVERY = 100;

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Liest die Wirtschaftsdaten aus dem vom Browser gemeldeten Spielstand.
 * Gibt null zurück, wenn die Pflichtfelder fehlen. Alle Zahlen werden auf sinnvolle Bereiche begrenzt.
 */
export function extractShadowSnapshot(stateBlob: unknown): { state: ShadowState; inputs: ShadowInputs } | null {
  if (!isObject(stateBlob)) return null;
  const res = stateBlob.resources;
  const pop = stateBlob.pop;
  const buildings = stateBlob.buildings;
  if (!isObject(res) || !isObject(pop) || !isObject(buildings)) return null;
  for (const k of ['meat', 'wood', 'stone', 'fur']) {
    if (!Number.isFinite(Number(res[k]))) return null;
  }

  const BIG = 1e12;
  const state: ShadowState = {
    resources: {
      meat: num(res.meat, 0, 0, BIG),
      wood: num(res.wood, 0, 0, BIG),
      stone: num(res.stone, 0, 0, BIG),
      fur: num(res.fur, 0, 0, BIG),
    },
    ember: num(stateBlob.ember, 0, 0, 100),
    morale: num(stateBlob.morale, 100, 0, 100),
    pop: {
      total: Math.floor(num(pop.total, 0, 0, 10000)),
      growthProgress: num(pop.growthProgress, 0, 0, 1000),
      injured: Math.floor(num(pop.injured, 0, 0, 10000)),
      injuryHealsAt: num(pop.injuryHealsAt, 0, 0, 1e15),
    },
    buildings: {},
  };
  for (const id of Object.keys(BUILDING_RULES)) {
    const b = buildings[id];
    const level = isObject(b) ? Math.floor(num(b.level, 0, 0, maxLevelOf(id))) : 0;
    const workers = isObject(b) ? Math.floor(num(b.workers, 0, 0, 1000)) : 0;
    state.buildings[id] = { level, workers };
  }

  // Eingaben (Forschung, Helden, VIP, Vulkan): vom Browser mitgeschickter Schnappschuss, sonst neutral.
  const raw = isObject(stateBlob.economyInputs) ? stateBlob.economyInputs : {};
  const techSource = Array.isArray(raw.completedTechs)
    ? raw.completedTechs
    : Array.isArray(stateBlob.completedTechs)
      ? stateBlob.completedTechs
      : [];
  const completedTechs = techSource
    .filter((t): t is string => typeof t === 'string' && t.length > 0 && t.length <= 40)
    .slice(0, 500);
  const hero = isObject(raw.hero) ? raw.hero : {};
  const volcano = isObject(raw.volcano) ? raw.volcano : {};
  const inputs: ShadowInputs = {
    completedTechs,
    fireMode: raw.fireMode === 'overheat' || stateBlob.fireMode === 'overheat' ? 'overheat' : 'normal',
    hero: {
      meat: num(hero.meat, 0, 0, 10),
      fur: num(hero.fur, 0, 0, 10),
      wood: num(hero.wood, 0, 0, 10),
      stone: num(hero.stone, 0, 0, 10),
      fireSave: num(hero.fireSave, 0, 0, 1),
    },
    vipResProdPct: num(raw.vipResProdPct, 0, 0, 200),
    volcano: {
      active: volcano.active === true,
      resourceProdPct: num(volcano.resourceProdPct, 0, 0, 200),
    },
    isVolcanoRuler: raw.isVolcanoRuler === true,
    alliance: sanitizeAllianceBonus(raw.alliance),
  };
  return { state, inputs: { ...NEUTRAL_INPUTS, ...inputs } };
}

/** Schreibt Protokollzeilen in eine Datei (höchstens ca. 1 MB, danach wird die alte Datei ersetzt). */
export function createFileLogSink(dir: string, fileName = 'economy-shadow.log'): ShadowLogSink {
  const file = path.join(dir, fileName);
  return (line: string) => {
    try {
      fs.mkdirSync(dir, { recursive: true });
      try {
        if (fs.statSync(file).size > 1_000_000) fs.renameSync(file, `${file}.old`);
      } catch {
        // Datei existiert noch nicht
      }
      fs.appendFileSync(file, `${line}\n`, 'utf8');
    } catch {
      // Protokoll darf nie etwas stören
    }
  };
}

interface Baseline {
  atMs: number;
  state: ShadowState;
  inputs: ShadowInputs;
}

export class EconomyShadowTracker {
  private readonly baselines = new Map<string, Baseline>();
  private readonly log: ShadowLogSink;
  readonly stats = { observed: 0, compared: 0, online: 0, offline: 0, flagged: 0, errors: 0 };

  constructor(options?: { log?: ShadowLogSink }) {
    this.log = options?.log || (() => {});
  }

  get trackedPlayers(): number {
    return this.baselines.size;
  }

  /** Wird bei jedem akzeptierten Spielstand aufgerufen. Wirft nie einen Fehler. */
  observe(uid: string, stateBlob: unknown, nowMs: number, opts?: { reset?: boolean }): ShadowReport | null {
    try {
      if (opts?.reset) this.baselines.delete(uid);
      const snap = extractShadowSnapshot(stateBlob);
      if (!snap) {
        this.baselines.delete(uid);
        return null;
      }
      const prev = this.baselines.get(uid);
      this.baselines.delete(uid); // neu einsortieren, damit die Zeitreihenfolge stimmt
      this.baselines.set(uid, { atMs: nowMs, state: snap.state, inputs: snap.inputs });
      if (this.baselines.size > MAX_TRACKED_PLAYERS) {
        const oldest = this.baselines.keys().next().value;
        if (oldest !== undefined) this.baselines.delete(oldest);
      }
      this.stats.observed++;

      let report: ShadowReport | null = null;
      if (prev && nowMs - prev.atMs >= MIN_COMPARE_GAP_MS) {
        const projection = projectEconomy(prev.state, prev.inputs, uid, prev.atMs, nowMs);
        report = compareShadow(projection, snap.state);
        this.stats.compared++;
        if (report.mode === 'online') this.stats.online++;
        else this.stats.offline++;
        if (report.flags.length > 0) this.stats.flagged++;
        if (report.flags.length > 0 || report.mode === 'offline') {
          this.log(
            JSON.stringify({
              t: new Date(nowMs).toISOString(),
              uid,
              mode: report.mode,
              intervalSec: Math.round(report.intervalMs / 1000),
              flags: report.flags,
              gains: roundAll(report.gains),
              spends: roundAll(report.spends),
              emberDelta: Math.round(report.emberDelta),
              popDelta: report.popDelta,
            })
          );
        }
      }
      if (this.stats.observed % SUMMARY_EVERY === 0) {
        this.log(
          `Zusammenfassung: ${this.stats.observed} Spielstände, ${this.stats.compared} verglichen ` +
            `(${this.stats.online} online, ${this.stats.offline} offline), ${this.stats.flagged} auffällig, ` +
            `${this.stats.errors} Fehler`
        );
      }
      return report;
    } catch (err) {
      this.stats.errors++;
      try {
        this.log(`Fehler in der Schattenrechnung: ${String(err)}`);
      } catch {
        // ignorieren
      }
      return null;
    }
  }
}

function roundAll(values: Partial<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(values)) out[k] = Math.round(v as number);
  return out;
}
