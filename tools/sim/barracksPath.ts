/**
 * Simulation: Wie lange dauert der Weg zur Schleuderer-Kaserne (Stufe 25) für drei Spielertypen?
 *
 * NUR LESEN UND RECHNEN. Verändert keine Spieldaten, keinen Server, keine Regeln.
 * Benutzt die echten Regeln aus src/shared/buildingRules.ts (Kosten, Bauzeit, Produktion, Hütten-Grenze).
 *
 * Start:   npx tsx tools/sim/barracksPath.ts
 *
 * WICHTIG: Das ist ein Modell mit Annahmen (siehe ASSUMPTIONS unten). Die Spielertypen
 * (Beschleuniger-Anteil, Besuchszeiten) sind Schätzungen und müssen vom Auftraggeber gesetzt werden.
 */

import { BUILDING_RULES, calcBuildingCost, calcBuildingDuration, MAX_LEVEL } from '../../src/shared/buildingRules.ts';

type Res = { meat: number; wood: number; stone: number; fur: number };

interface PlayerType {
  name: string;
  /** Stunden des Tages (0-23), zu denen der Spieler ins Spiel schaut und den nächsten Bau startet. */
  checkInHours: number[];
  /** Anteil der Bauzeit, der durch Beschleuniger übersprungen wird (0 = nie, 0.5 = die Hälfte). */
  speedupShare: number;
  /** Zusätzliche Bau-Beschleunigung in Prozent (VIP), siehe calcBuildingDuration. */
  vipBuildSpeedPct: number;
}

const PLAYER_TYPES: PlayerType[] = [
  { name: 'Ohne Geld (2x am Tag)', checkInHours: [8, 20], speedupShare: 0, vipBuildSpeedPct: 0 },
  { name: 'Gelegenheitsspieler (4x am Tag, wenig Beschleuniger)', checkInHours: [7, 12, 18, 22], speedupShare: 0.25, vipBuildSpeedPct: 10 },
  { name: 'Vielspieler / zahlend (stündlich, viele Beschleuniger)', checkInHours: [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22], speedupShare: 0.7, vipBuildSpeedPct: 20 },
];

const ASSUMPTIONS = [
  'Die ersten zwei Stunden spielt jeder Spieler am Stück (erste Sitzung). Danach gelten die Besuchszeiten.',
  'Ein Bauplatz: es wird immer nur ein Gebäude gleichzeitig gebaut (nicht aus dem Code geprüft).',
  'Gebaut werden nur Hütte, Holzfäller, Steinbruch, Jagdhütte und die Schleuderer-Kaserne. Alles andere (Signalfeuer-Ausbau, Forschung, Helden, Allianz, Vulkan) fehlt, also ist die echte Produktion eher höher.',
  'Moral 100 %, Glut in Ordnung, Wetter und Sturm ohne Wirkung, Signalfeuer Stufe 1 (Holzverbrauch 3,4 pro Minute).',
  'Lager-Obergrenzen werden nicht berücksichtigt (im gemeinsamen Code keine gefunden).',
  'Arbeiter: zuerst genug Jäger für das Fleisch, der Rest je zur Hälfte Holz und Stein. Bewohner kommen alle 55 s nach, solange die Hütten Platz haben und Fleisch da ist.',
  'Bauplan: Wirtschaftsgebäude (Hütte, Jagd, Holz, Stein) bleiben immer mindestens eine Stufe über der Kaserne, dann wird die Kaserne ausgebaut. Das ist eine Spielweise von mehreren möglichen.',
  'Beschleuniger kürzen jede Bauzeit um den eingestellten Anteil. Wie viele Beschleuniger es im Spiel wirklich gibt, ist hier nicht modelliert.',
];

const ECON = ['hunter', 'lumber', 'quarry', 'hut'] as const;
/** Die ersten Minuten spielt jeder Spieler am Stück (erste Sitzung), danach gelten die Besuchszeiten. */
const FIRST_SESSION_MIN = 120;
const GOAL = 'slinger';
const LEAD = 1;
const MAX_DAYS = 600;
const BONFIRE_BURN_PER_MIN = 3.4;
const MEAT_PER_POP_PER_MIN = 1.6;

interface Result {
  player: string;
  milestones: Record<number, number | null>;
  totalDays: number | null;
  waitResourcesPct: number;
  waitCheckInPct: number;
  buildPct: number;
}

function simulate(p: PlayerType): Result {
  const level: Record<string, number> = { hut: 0, hunter: 0, lumber: 0, quarry: 0, [GOAL]: 0 };
  const res: Res = { meat: 100, wood: 160, stone: 50, fur: 35 };
  let pop = 5;
  let growth = 0;
  let building: { id: string; endMin: number } | null = null;

  let waitRes = 0;
  let waitCheck = 0;
  let buildMin = 0;
  const milestones: Record<number, number | null> = { 5: null, 10: null, 15: null, 20: null, 25: null };

  const maxWorkers = (id: string) => BUILDING_RULES[id].maxWorkers!(level[id]);

  function allocateWorkers(): { hunter: number; lumber: number; quarry: number } {
    let free = pop;
    const w = { hunter: 0, lumber: 0, quarry: 0 };
    if (level.hunter > 0) {
      const meatPer = BUILDING_RULES.hunter.meatPerWorkerPerMin!(level.hunter);
      const need = Math.ceil((pop * MEAT_PER_POP_PER_MIN) / meatPer);
      w.hunter = Math.min(free, maxWorkers('hunter'), Math.max(1, need));
      free -= w.hunter;
    }
    for (const id of ['lumber', 'quarry'] as const) {
      if (level[id] > 0 && free > 0) {
        const share = Math.ceil(free / (id === 'lumber' && level.quarry > 0 ? 2 : 1));
        w[id] = Math.min(free, maxWorkers(id), share);
        free -= w[id];
      }
    }
    // Rest auf noch freie Plätze verteilen
    for (const id of ['lumber', 'quarry', 'hunter'] as const) {
      if (level[id] > 0 && free > 0) {
        const add = Math.min(free, maxWorkers(id) - w[id]);
        w[id] += add;
        free -= add;
      }
    }
    return w;
  }

  function nextTarget(): string | null {
    // Wirtschaft bleibt LEAD Stufen über der Kaserne
    const goalLvl = level[GOAL];
    if (goalLvl >= MAX_LEVEL) {
      // Wirtschaftsgebäude sind dann nicht mehr nötig
      return null;
    }
    const needEcon = Math.min(MAX_LEVEL, goalLvl + 1 + LEAD);
    let best: string | null = null;
    for (const id of ECON) {
      if (level[id] < needEcon && (best === null || level[id] < level[best])) best = id;
    }
    return best ?? GOAL;
  }

  const canPay = (c: Record<string, number>) => Object.entries(c).every(([k, v]) => (res as any)[k] >= v);
  const pay = (c: Record<string, number>) => {
    for (const [k, v] of Object.entries(c)) (res as any)[k] -= v;
  };

  const maxMin = MAX_DAYS * 24 * 60;
  for (let t = 0; t < maxMin; t++) {
    // Produktion für diese Minute
    const w = allocateWorkers();
    const meatProd = level.hunter > 0 ? w.hunter * BUILDING_RULES.hunter.meatPerWorkerPerMin!(level.hunter) : 0;
    const furProd = level.hunter > 0 ? w.hunter * BUILDING_RULES.hunter.furPerWorkerPerMin!(level.hunter) : 0;
    const woodProd = level.lumber > 0 ? w.lumber * BUILDING_RULES.lumber.prodPerWorkerPerMin!(level.lumber) : 0;
    const stoneProd = level.quarry > 0 ? w.quarry * BUILDING_RULES.quarry.prodPerWorkerPerMin!(level.quarry) : 0;
    res.meat = Math.max(0, res.meat + meatProd - pop * MEAT_PER_POP_PER_MIN);
    res.wood = Math.max(0, res.wood + woodProd - BONFIRE_BURN_PER_MIN);
    res.stone += stoneProd;
    res.fur += furProd;

    // Bewohner-Wachstum (55 s je Bewohner)
    const popMax = BUILDING_RULES.hut.popCap!(level.hut);
    if (pop < popMax && res.meat >= 12) {
      growth += 60;
      while (growth >= 55 && pop < popMax) {
        growth -= 55;
        pop += 1;
      }
    }

    // Bau fertig?
    if (building && t >= building.endMin) {
      level[building.id] += 1;
      if (building.id === GOAL && milestones[level[GOAL]] === null) milestones[level[GOAL]] = t / 1440;
      building = null;
    }

    if (building) {
      buildMin++;
    } else {
      // Besuch?
      const clock = (t + p.checkInHours[0] * 60) % 1440;
      const hour = Math.floor(clock / 60);
      const minute = clock % 60;
      const visit = t < FIRST_SESSION_MIN || (p.checkInHours.includes(hour) && minute === 0);
      const target = nextTarget();
      if (target === null) {
        return finish(t);
      }
      const cost = calcBuildingCost(target, level[target] + 1);
      const affordable = canPay(cost);
      if (!affordable) {
        waitRes++;
      } else if (visit) {
        pay(cost);
        const sec = calcBuildingDuration(target, level[target] + 1, p.vipBuildSpeedPct) * (1 - p.speedupShare);
        building = { id: target, endMin: t + Math.max(1, Math.ceil(sec / 60)) };
      } else {
        waitCheck++;
      }
    }
  }
  return finish(null);

  function finish(t: number | null): Result {
    const total = Math.max(1, waitRes + waitCheck + buildMin);
    return {
      player: p.name,
      milestones,
      totalDays: t === null ? null : t / 1440,
      waitResourcesPct: (100 * waitRes) / total,
      waitCheckInPct: (100 * waitCheck) / total,
      buildPct: (100 * buildMin) / total,
    };
  }
}

console.log('Simulation: Weg zur Schleuderer-Kaserne (Stufe 25) – Modell mit Annahmen\n');
console.log('Annahmen:');
for (const a of ASSUMPTIONS) console.log(' - ' + a);
console.log('');
const f = (d: number | null) => (d === null ? `nicht in ${MAX_DAYS} Tagen` : d < 1 ? `${(d * 24).toFixed(1)} h` : `${d.toFixed(1)} Tage`);
for (const p of PLAYER_TYPES) {
  const r = simulate(p);
  console.log(`== ${r.player}`);
  console.log(`   Kaserne Stufe 5: ${f(r.milestones[5])} | 10: ${f(r.milestones[10])} | 15: ${f(r.milestones[15])} | 20: ${f(r.milestones[20])} | 25: ${f(r.milestones[25])}`);
  console.log(`   Ende (alle fünf Gebäude fertig bis Kaserne 25): ${f(r.totalDays)}`);
  console.log(
    `   Zeit-Anteile: Bauen ${r.buildPct.toFixed(0)} % | Warten auf Rohstoffe ${r.waitResourcesPct.toFixed(0)} % | Warten auf nächsten Besuch ${r.waitCheckInPct.toFixed(0)} %`
  );
}
