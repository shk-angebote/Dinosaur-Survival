/* eslint-disable */
import {
  t,
  getBuildingDisplayMeta,
  getBuildingEpicTierDisplayMeta,
  getSpeedupQueueDisplayMeta,
} from '../shared/i18n';

/**
 * Ausgelagertes Modul für Siedlungs- und Gebäudelogik:
 * Gebäudedefinitionen, Stufen- und Rotationsregeln, BuildingRegistry, Baukosten,
 * Bauzeiten, Ausbau-Voraussetzungen, Arbeiter-Zuweisung, Bauabschluss und Evolutionsstufen.
 * Alle Spielregeln, Formeln und Zahlenwerte entsprechen 1:1 der bestehenden Logik.
 */

export const MAX_LEVEL = 25;
export const FREE_FINISH_SEC = 30;

// Klassisches 4X-Tempo: erst Sekunden -> Minuten -> Stunden -> Tage (Stufe 1..25)
export const BASE_BUILD_SECONDS = [
  0,
  14,       // St. 1
  32,       // St. 2
  120,      // St. 3 (2m)
  360,      // St. 4 (6m)
  900,      // St. 5 (15m)
  1800,     // St. 6 (30m)
  3600,     // St. 7 (1 Std.)
  6300,     // St. 8 (1 Std. 45m)
  10800,    // St. 9 (3 Std.)
  16200,    // St. 10 (4 Std. 30m)
  23400,    // St. 11 (6 Std. 30m)
  32400,    // St. 12 (9 Std.)
  43200,    // St. 13 (12 Std.)
  57600,    // St. 14 (16 Std.)
  72000,    // St. 15 (20 Std.)
  86400,    // St. 16 (1 Tag)
  108000,   // St. 17 (1 T. 6 Std.)
  129600,   // St. 18 (1 T. 12 Std.)
  158400,   // St. 19 (1 T. 20 Std.)
  194400,   // St. 20 (2 T. 6 Std.)
  237600,   // St. 21 (2 T. 18 Std.)
  288000,   // St. 22 (3 T. 8 Std.)
  345600,   // St. 23 (4 Tage)
  432000,   // St. 24 (5 Tage)
  518400,   // St. 25 (6 Tage)
];

// Lineare Freischalt-Stufen anhand des Großen Signalfeuers (SF):
// SF 1 (nach Bau): Ressourcen- & Wohngebäude (Holzfäller, Steinbruch, Jagdhütte, Wohnhütte, Lagerhaus)
// SF 2: Krankenzelt, Friedhof (sowie Werkstatt/Forschungszelt & Marktplatz)
// SF 3: Heldenhöhle & Barrikade (Barrikade exklusiv erst ab SF 3)
// SF 4: Dinoreiter-Gehege & Späher-Posten (+ Weltkarte & Wildnis)
// SF 5: Steinschleuderer-Lager & Keulenschwinger-Arena
// SF 6: Allianz-Fenster
export const BUILDING_UNLOCK_BONFIRE_LEVEL = Object.freeze({
  bonfire: 0,
  lumber: 1,
  quarry: 1,
  hunter: 1,
  hut: 1,
  warehouse: 1,
  infirmary: 2,
  graveyard: 2,
  workshop: 2,
  marketplace: 2,
  hero_cave: 3,
  barricade: 3,
  dinorider: 4,
  scout: 4,
  slinger: 5,
  clubman: 5,
});

export const FEATURE_UNLOCK_BONFIRE_LEVEL = Object.freeze({
  worldmap: 4,
  wilderness: 4,
  alliance: 6,
  gearChest: 10,
});

export function getRequiredBonfireLevelForBuilding(buildingId) {
  return BUILDING_UNLOCK_BONFIRE_LEVEL[buildingId] || 0;
}

export function getFeatureUnlockBonfireLevel(featureKey) {
  return FEATURE_UNLOCK_BONFIRE_LEVEL[featureKey] || 0;
}

// Strikte 2-Gebäude-Regel für das Große Signalfeuer (X -> X+1):
// 1) Pflichtgebäude: Wohnhütte >= X
// 2) Rotierendes Gebäude: X=1 Jagdhütte, X=2 Holzfäller-Camp, X=3 Steinbruch, X=4 Werkstatt, zyklisch weiter
export const BONFIRE_ROTATION = ['hunter', 'lumber', 'quarry', 'workshop'];

export function getBonfireSecondReq(currentBonfireLevel) {
  const safeLvl = Math.max(1, Math.floor(Number(currentBonfireLevel) || 1));
  const idx = (safeLvl - 1) % BONFIRE_ROTATION.length;
  return {
    buildingId: BONFIRE_ROTATION[idx],
    minLevel: safeLvl,
  };
}

export const BUILDINGS = {
  bonfire: {
    id: 'bonfire',
    name: 'Großes Signalfeuer',
    shortName: 'Signalfeuer',
    role: 'Hauptgebäude & Wärmezentrum',
    desc: 'Legt automatisch Holz nach, solange Vorrat besteht. Bestimmt das maximale Stufen-Limit aller Gebäude und lässt sich dauerhaft zwischen Normal- und Überheizmodus umschalten.',
    pos: { x: 50.0, y: 57.3 },
    isMain: true,
    hasWorkers: true,
    workerLabel: 'Feuerhüter',
    workerDesc: 'Jeder Feuerhüter spart 10 % Holzverbrauch und stabilisiert die Glut im Sturm.',
    timeMult: 1.35,
    baseCost: { wood: 50, stone: 24, fur: 14 },
    maxWorkers: (lvl) => (lvl <= 0 ? 0 : Math.min(6, Math.ceil(lvl * 0.6) + 1)),
  },
  lumber: {
    id: 'lumber',
    name: 'Holzfäller-Camp',
    shortName: 'Holzfäller',
    role: 'Holz-Gewinnung',
    desc: 'Liefert Bauholz und laufenden Brennstoff, den das Große Signalfeuer automatisch verfeuert.',
    pos: { x: 20.0, y: 37.2 },
    hasWorkers: true,
    workerLabel: 'Holzfäller',
    workerDesc: 'Produziert stetig Holz für Ausbau und Signalfeuer.',
    timeMult: 1.0,
    baseCost: { wood: 32, stone: 14 },
    maxWorkers: (lvl) => (lvl <= 0 ? 0 : lvl + 1),
    prodPerWorkerPerMin: (lvl) => 9 + (lvl - 1) * 4.5,
  },
  quarry: {
    id: 'quarry',
    name: 'Steinbruch',
    shortName: 'Steinbruch',
    role: 'Stein-Gewinnung',
    desc: 'Bricht Basalt und Feuerstein für massive Bauten, Werkzeuge und Forschungen.',
    pos: { x: 35.8, y: 24.3 },
    hasWorkers: true,
    workerLabel: 'Steinmetze',
    workerDesc: 'Bricht Basaltstein für höhere Ausbaustufen und Werkzeuge.',
    timeMult: 1.05,
    baseCost: { wood: 34, stone: 12 },
    maxWorkers: (lvl) => (lvl <= 0 ? 0 : lvl + 1),
    prodPerWorkerPerMin: (lvl) => 6.5 + (lvl - 1) * 3.4,
  },
  hunter: {
    id: 'hunter',
    name: 'Jagdhütte',
    shortName: 'Jagdhütte',
    role: 'Fleisch & Fell',
    desc: 'Versorgt den Stamm mit Fleisch und liefert warmes Fell für Hütten und Kälteschutz.',
    pos: { x: 56.0, y: 31.7 },
    hasWorkers: true,
    workerLabel: 'Jäger',
    workerDesc: 'Jagt Urzeit-Wild für Fleisch (Nahrung) und Fell (Isolierung).',
    timeMult: 1.0,
    baseCost: { wood: 35, stone: 15, fur: 10 },
    maxWorkers: (lvl) => (lvl <= 0 ? 0 : lvl + 1),
    meatPerWorkerPerMin: (lvl) => 8.5 + (lvl - 1) * 4.2,
    furPerWorkerPerMin: (lvl) => 3.2 + (lvl - 1) * 1.7,
  },
  hut: {
    id: 'hut',
    name: 'Wohnhütte',
    shortName: 'Wohnhütte',
    role: 'Unterkunft & Stamm',
    desc: 'Erhöht das maximale Bewohner-Limit. Solange Nahrung und Glut stabil sind, schließen sich neue Stammesmitglieder an. Pflichtgebäude für jeden Ausbau des Signalfeuers.',
    pos: { x: 79.0, y: 22.9 },
    hasWorkers: false,
    timeMult: 0.95,
    baseCost: { wood: 38, fur: 20 },
    popCap: (lvl) => 5 + lvl * 3,
  },
  slinger: {
    id: 'slinger',
    name: 'Steinschleuderer-Lager',
    shortName: 'Steinschleuderer',
    role: 'Fernkampf',
    troopType: 'slinger',
    desc: 'Bildet Fernkampf-Steinschleuderer aus, die deine Stammes-Kampfkraft stärken und Expeditionen sichern.',
    pos: { x: 19.0, y: 60.2 },
    hasWorkers: false,
    timeMult: 1.0,
    baseCost: { wood: 36, stone: 22, fur: 10 },
  },
  clubman: {
    id: 'clubman',
    name: 'Keulenschwinger-Arena',
    shortName: 'Keulenschwinger',
    role: 'Nahkampf',
    troopType: 'clubman',
    desc: 'Trainiert zähe Nahkampf-Keulenschwinger für die Verteidigung des Lagers und Raubzüge.',
    pos: { x: 81.2, y: 67.3 },
    hasWorkers: false,
    timeMult: 1.0,
    baseCost: { wood: 38, stone: 18, fur: 12 },
  },
  dinorider: {
    id: 'dinorider',
    name: 'Dinoreiter-Gehege',
    shortName: 'Dinoreiter',
    role: 'Tank',
    troopType: 'dinorider',
    desc: 'Zähmt gepanzerte Urzeit-Reittiere als schwere Tank-Einheiten mit gewaltiger Kampfkraft.',
    pos: { x: 27.5, y: 85.1 },
    hasWorkers: false,
    timeMult: 1.2,
    baseCost: { meat: 40, wood: 46, stone: 30, fur: 22 },
  },
  hero_cave: {
    id: 'hero_cave',
    name: 'Heldenhöhle',
    shortName: 'Heldenhöhle',
    role: 'Knochen-Beschwörung',
    isHeroCave: true,
    desc: 'Uralte Opferhöhle im Basaltfelsen: Ziehe hier mit Knochen oder Goldenen Knochen mächtige Stammes-Helden — oder birg wertvolle Rohstoff-Funde.',
    pos: { x: 14.8, y: 17.6 },
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { wood: 42, stone: 32, fur: 16 },
  },
  workshop: {
    id: 'workshop',
    name: 'Werkstatt / Schamanen-Zelt',
    shortName: 'Forschungszelt',
    role: 'Forschungsgebäude',
    desc: 'Eigenständiges Forschungsgebäude der Siedlung: Öffne dieses Gebäude, um den Urzeit-Forschungsbaum zu verwalten, neue Technologien zu starten und Schamanen einzuteilen.',
    pos: { x: 49.5, y: 95.2 },
    hasWorkers: true,
    workerLabel: 'Schamanen',
    workerDesc: 'Jeder Schamane beschleunigt laufende Forschungen um +8 %.',
    timeMult: 1.15,
    baseCost: { wood: 48, stone: 28, fur: 22 },
    maxWorkers: (lvl) => (lvl <= 0 ? 0 : Math.min(5, Math.ceil(lvl * 0.5) + 1)),
    unlockReq: [{ buildingId: 'bonfire', minLevel: 2 }],
  },
  scout: {
    id: 'scout',
    name: 'Späher-Posten',
    shortName: 'Späher-Posten',
    role: 'Wildnis & Expeditionen',
    desc: 'Rüstet Jäger für freiwillige Expeditionen in die Dino-Wildnis aus und schaltet gefährlichere Beuteziele frei.',
    pos: { x: 73.2, y: 86.0 },
    hasWorkers: true,
    workerLabel: 'Fährtenleser',
    workerDesc: 'Jeder Fährtenleser verkürzt Expeditionszeiten um +6 %.',
    timeMult: 1.1,
    baseCost: { wood: 44, stone: 24, fur: 20 },
    maxWorkers: (lvl) => (lvl <= 0 ? 0 : Math.min(4, Math.ceil(lvl * 0.5) + 1)),
  },
  infirmary: {
    id: 'infirmary',
    name: 'Krankenzelt',
    shortName: 'Krankenzelt',
    role: 'Heilung & Lazarett',
    desc: 'Versorgt im Kampf verletzte Einheiten, damit sie nicht verloren gehen. Höhere Stufen erhöhen die Betten-Kapazität und Heiler beschleunigen die Genesung.',
    pos: { x: 14.0, y: 84.0 },
    hasWorkers: true,
    workerLabel: 'Heiler',
    workerDesc: 'Jeder Heiler beschleunigt die Heilung verletzter Einheiten um +15 %.',
    timeMult: 1.0,
    baseCost: { meat: 20, wood: 36, stone: 18, fur: 24 },
    maxWorkers: (lvl) => (lvl <= 0 ? 0 : Math.min(5, Math.ceil(lvl * 0.5) + 1)),
  },
  graveyard: {
    id: 'graveyard',
    name: 'Friedhof',
    shortName: 'Friedhof',
    role: 'Ruhestätte & Wiedererweckung',
    desc: 'Bewahrt gefallene Einheiten aus schweren Gefechten auf. Mit einem Schamanen-Totem kannst du gefallene Krieger wieder ins Leben zurückrufen.',
    pos: { x: 86.0, y: 84.0 },
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { meat: 15, wood: 30, stone: 38, fur: 14 },
  },
  marketplace: {
    id: 'marketplace',
    name: 'Marktplatz',
    shortName: 'Marktplatz',
    role: 'Handel & Jagd-Ausdauer',
    desc: 'Treffpunkt für Urzeit-Händler: Hole hier täglich um 00:00 Uhr und 12:00 Uhr kostenlos 300 Ausdauer für die Dinojagd auf der Weltkarte ab.',
    pos: { x: 86.0, y: 28.0 },
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { meat: 24, wood: 42, stone: 24, fur: 18 },
  },
  warehouse: {
    id: 'warehouse',
    name: 'Lagerhaus',
    shortName: 'Lagerhaus',
    role: 'Ressourcenschutz & Tresor',
    desc: 'Sichert deine wichtigsten Vorräte (Fleisch, Holz, Stein & Fell) mit einer geschützten Safe-Kapazität vor künftigen Multiplayer-Plünderungen.',
    pos: { x: 14.0, y: 26.0 },
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { meat: 18, wood: 45, stone: 34, fur: 12 },
  },
  barricade: {
    id: 'barricade',
    name: 'Barrikade',
    shortName: 'Barrikade',
    role: 'Siedlungsverteidigung & Schutzwall',
    desc: 'Befestigter Schutzwall aus Basaltblöcken, Hartholz-Palisaden und angespitzten Knochenpfählen am südlichen Dorfrand. Erhöht die Verteidigungskraft deiner Siedlung, schützt die Garnison und reduziert feindliche Plünderungen.',
    pos: { x: 50.0, y: 97.5 },
    hasWorkers: false,
    timeMult: 1.05,
    baseCost: { meat: 16, wood: 40, stone: 36, fur: 14 },
    unlockReq: [{ buildingId: 'bonfire', minLevel: 3 }],
  },
};

export const BUILDING_ORDER = [
  'bonfire',
  'lumber',
  'quarry',
  'hunter',
  'hut',
  'slinger',
  'clubman',
  'dinorider',
  'hero_cave',
  'workshop',
  'scout',
  'infirmary',
  'graveyard',
  'marketplace',
  'warehouse',
  'barricade',
];

/**
 * Berechnet alle Verteidigungs- und Siedlungsschutz-Werte der Barrikade für die gegebene Stufe.
 */
export function calcBarricadeStats(level) {
  const lvl = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(level) || 0)));
  if (lvl <= 0) {
    return {
      level: 0,
      defensePowerBonus: 0,
      defenseBonusPct: 0,
      durabilityMax: 0,
      lootProtectionPct: 0,
      defenderInjuryShieldPct: 0,
    };
  }
  return {
    level: lvl,
    defensePowerBonus: 120 + (lvl - 1) * 95,
    defenseBonusPct: 4 + (lvl - 1) * 2,
    durabilityMax: 1000 + (lvl - 1) * 650,
    lootProtectionPct: Math.min(45, 5 + Math.floor((lvl - 1) * 1.5)),
    defenderInjuryShieldPct: Math.min(30, 4 + lvl),
  };
}

/**
 * Stark skalierte Betten-Kapazität des Krankenzeltes (4×–5×+ gegenüber Basiswerten),
 * damit auch große Truppenkontingente vor permanentem Verlust geschützt bleiben.
 */
export function calcInfirmaryCapacity(level) {
  const lvl = Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(level) || 0)));
  if (lvl <= 0) return 0;
  return Math.round(300 + (lvl - 1) * 220 + Math.pow(lvl, 1.75) * 55);
}

// Epische 5-Stufen-Evolutionsdaten für Dorfgebäude & das Signalfeuer auf der Weltkarte
export const BUILDING_EPIC_TIERS = [
  {
    tier: 0,
    roman: '',
    minLevel: 1,
    title: 'Urzeit-Stammesbau',
    shortBadge: 'Stammesbau',
    color: '#d6d3d1',
    desc: 'Grundlegende Holz-, Flechtwerk- und Basaltbauweise des Stammes.',
  },
  {
    tier: 1,
    roman: 'I',
    minLevel: 5,
    title: 'Bronze-Ausbau',
    shortBadge: '★I Bronze',
    color: '#d97706',
    desc: 'Geschmiedete Bronzeringe, verstärkte Basaltpfeiler und Kriegsbanner.',
  },
  {
    tier: 2,
    roman: 'II',
    minLevel: 10,
    title: 'Obsidian-Bastion',
    shortBadge: '★II Obsidian',
    color: '#f97316',
    desc: 'Schwarze Obsidian-Strebepfeiler, glühender Runenring und Feuerschalen.',
  },
  {
    tier: 3,
    roman: 'III',
    minLevel: 15,
    title: 'Glutrunen-Heiligtum',
    shortBadge: '★III Glutrunen',
    color: '#fbbf24',
    desc: '4 Eck-Obsidianpylone mit schwebenden Kristallen und Prunk-Torbogen.',
  },
  {
    tier: 4,
    roman: 'IV',
    minLevel: 20,
    title: 'Erhabenes Ahnen-Monument',
    shortBadge: '★IV Monument',
    color: '#38bdf8',
    desc: 'Schwebender Ahnen-Runenkranz mit kreisenden Kristallen und Herrscherbannern.',
  },
  {
    tier: 5,
    roman: 'V',
    minLevel: 25,
    title: 'Mythische Titanen-Zitadelle',
    shortBadge: '★V Titan',
    color: '#f43f5e',
    desc: 'Pulsierender Magmagraben, schwebender Titanen-Kristallobelisk und Zitadellenkrone.',
  },
];

export function getBuildingEpicTierInfo(level) {
  const lvl = Math.max(0, Math.floor(Number(level) || 0));
  const tier = lvl > 0 ? Math.min(5, Math.floor(lvl / 5)) : 0;
  const current = BUILDING_EPIC_TIERS[tier] || BUILDING_EPIC_TIERS[0];
  const next = tier < 5 ? BUILDING_EPIC_TIERS[tier + 1] : null;
  return { tier, current, next };
}

// Zentrales BuildingRegistry-System: verwaltet Errichtungs-Voraussetzungen und UI-Sichtbarkeit aller Gebäude
export function createBuildingRegistry(getDefaultState) {
  const entries = new Map();

  function resolveState(st) {
    if (st !== undefined) return st;
    return typeof getDefaultState === 'function' ? getDefaultState() : null;
  }

  function normalizeReqs(reqs) {
    if (!Array.isArray(reqs)) return [];
    return reqs
      .filter((r) => r && typeof r.buildingId === 'string' && Number(r.minLevel) > 0)
      .map((r) => ({ buildingId: r.buildingId, minLevel: Math.floor(Number(r.minLevel)) }));
  }

  function register(id, config = {}) {
    if (!id) return;
    entries.set(id, {
      id,
      hideUntilUnlocked: Boolean(config.hideUntilUnlocked),
      requirements: normalizeReqs(config.requirements),
    });
  }

  function get(id) {
    return entries.get(id) || null;
  }

  function getAll() {
    return Array.from(entries.values());
  }

  function getRequirements(id) {
    const entry = entries.get(id);
    if (entry) return entry.requirements;
    const def = BUILDINGS[id];
    return def && Array.isArray(def.unlockReq) ? def.unlockReq : [];
  }

  function areRequirementsMet(id, st) {
    const curState = resolveState(st);
    const reqs = getRequirements(id);
    if (!reqs.length) return true;
    const bMap = curState && curState.buildings ? curState.buildings : {};
    return reqs.every(
      (req) => ((bMap[req.buildingId] && bMap[req.buildingId].level) || 0) >= req.minLevel
    );
  }

  function isVisibleInUI(id, st) {
    const curState = resolveState(st);
    const bMap = curState && curState.buildings ? curState.buildings : {};
    if (id === 'bonfire') return true;
    // Abwärtskompatibilität: bereits gebaute oder im Bau befindliche Gebäude bleiben stets sichtbar
    if (((bMap[id] && bMap[id].level) || 0) > 0) return true;
    if (curState && curState.activeBuild && curState.activeBuild.buildingId === id) return true;
    if (curState && curState.activeBuild2 && curState.activeBuild2.buildingId === id) return true;

    const bonfireLvl = (bMap.bonfire && bMap.bonfire.level) || 0;
    // Vor Fertigstellung von SF Stufe 1 bleiben alle übrigen Bauplätze ausgeblendet
    if (bonfireLvl < 1) return false;

    const entry = entries.get(id);
    if (!entry || !entry.hideUntilUnlocked) return true;
    return areRequirementsMet(id, curState);
  }

  function getRequiredBonfireLevel(id) {
    const reqs = getRequirements(id);
    let maxLvl = 0;
    for (const r of reqs) {
      if (r && r.buildingId === 'bonfire' && Number(r.minLevel) > maxLvl) {
        maxLvl = Math.floor(Number(r.minLevel));
      }
    }
    return maxLvl;
  }

  function getVisibleBuildingIds(st) {
    const curState = resolveState(st);
    return BUILDING_ORDER.filter((id) => isVisibleInUI(id, curState));
  }

  function getMissingRequirements(id, st) {
    const curState = resolveState(st);
    const reqs = getRequirements(id);
    const bMap = curState && curState.buildings ? curState.buildings : {};
    return reqs
      .map((req) => {
        const cur = (bMap[req.buildingId] && bMap[req.buildingId].level) || 0;
        const rDef = BUILDINGS[req.buildingId];
        return {
          buildingId: req.buildingId,
          name: rDef ? rDef.name : req.buildingId,
          shortName: rDef ? rDef.shortName : req.buildingId,
          currentLevel: cur,
          minLevel: req.minLevel,
          met: cur >= req.minLevel,
        };
      })
      .filter((item) => !item.met);
  }

  function getMissingRequirementsText(id, st) {
    const missing = getMissingRequirements(id, st);
    if (!missing.length) return '';
    return missing.map((m) => `${m.name} St. ${m.minLevel}`).join(' & ');
  }

  const registry = {
    register,
    get,
    getAll,
    getRequirements,
    getRequiredBonfireLevel,
    areRequirementsMet,
    isVisibleInUI,
    getVisibleBuildingIds,
    getMissingRequirements,
    getMissingRequirementsText,
  };

  for (const id of BUILDING_ORDER) {
    const reqBonfire = getRequiredBonfireLevelForBuilding(id);
    registry.register(id, {
      hideUntilUnlocked: reqBonfire > 0,
      requirements: reqBonfire > 0 ? [{ buildingId: 'bonfire', minLevel: reqBonfire }] : [],
    });
  }

  return registry;
}

export function calcPopMax(state) {
  return BUILDINGS.hut.popCap(state.buildings.hut.level);
}

export function calcAssignedWorkersTotal(state) {
  let sum = 0;
  for (const id of BUILDING_ORDER) {
    sum += state.buildings[id].workers || 0;
  }
  return sum;
}

export function calcBuildingCost(buildingId, targetLevel) {
  if (buildingId === 'bonfire' && targetLevel === 1) {
    return {};
  }
  const def = BUILDINGS[buildingId];
  const cost = {};
  const scale =
    targetLevel <= 10
      ? Math.pow(1.62, targetLevel - 1)
      : Math.pow(1.62, 9) * Math.pow(1.26, targetLevel - 10);
  for (const [res, base] of Object.entries(def.baseCost)) {
    cost[res] = Math.round(base * scale);
  }
  // Höhere Stufen ab Stufe 3 benötigen bei vielen Gebäuden zusätzlich Stein/Fell
  if (targetLevel >= 3 && buildingId === 'hut') {
    const s =
      targetLevel <= 10
        ? Math.pow(1.56, targetLevel - 2)
        : Math.pow(1.56, 8) * Math.pow(1.24, targetLevel - 10);
    cost.stone = Math.round(18 * s);
  }
  if (targetLevel >= 4 && buildingId === 'lumber') {
    const s =
      targetLevel <= 10
        ? Math.pow(1.5, targetLevel - 3)
        : Math.pow(1.5, 7) * Math.pow(1.22, targetLevel - 10);
    cost.fur = Math.round(16 * s);
  }
  if (targetLevel >= 4 && buildingId === 'quarry') {
    const s =
      targetLevel <= 10
        ? Math.pow(1.5, targetLevel - 3)
        : Math.pow(1.5, 7) * Math.pow(1.22, targetLevel - 10);
    cost.fur = Math.round(18 * s);
  }
  return cost;
}

export function calcBuildingDuration(buildingId, targetLevel, vipBuildSpeedPct = 0) {
  const def = BUILDINGS[buildingId];
  const base = BASE_BUILD_SECONDS[Math.min(MAX_LEVEL, Math.max(1, targetLevel))] || 60;
  const vipBuildMult = 1 + (Number(vipBuildSpeedPct) || 0) / 100;
  return Math.max(5, Math.round((base * (def.timeMult || 1)) / vipBuildMult));
}

// Strikte Abhängigkeits-Prüfung für Gebäude-Ausbau (liefert strukturierte Checkliste!)
export function evaluateVillageBuildingRequirements(state, buildingId, buildingRegistry) {
  const curLevel = state.buildings[buildingId].level;
  const targetLevel = curLevel + 1;
  const bonfireLvl = state.buildings.bonfire.level;

  if (curLevel >= MAX_LEVEL) {
    return {
      isMax: true,
      targetLevel: MAX_LEVEL,
      checks: [],
      allMet: false,
      nextHint: null,
    };
  }

  const checks = [];

  if (buildingId === 'bonfire') {
    if (curLevel > 0) {
      // STRIKTE 2-GEBÄUDE-REGEL für Signalfeuer X -> X+1 (ab Stufe 1):
      // 1) Pflichtgebäude: Wohnhütte >= X
      const hutLvl = state.buildings.hut.level;
      const hutDef = BUILDINGS.hut;
      checks.push({
        label: `${hutDef.name} Lv. ${curLevel}`,
        currentText: `Lv. ${hutLvl}/${curLevel}`,
        met: hutLvl >= curLevel,
        targetBuildingId: 'hut',
        neededLevel: curLevel,
      });

      // 2) Rotierendes zweites Gebäude >= X
      const rot = getBonfireSecondReq(curLevel);
      const rotDef = BUILDINGS[rot.buildingId];
      const rotLvl = state.buildings[rot.buildingId].level;
      checks.push({
        label: `${rotDef.name} Lv. ${rot.minLevel}`,
        currentText: `Lv. ${rotLvl}/${rot.minLevel}`,
        met: rotLvl >= rot.minLevel,
        targetBuildingId: rot.buildingId,
        neededLevel: rot.minLevel,
      });
    }
  } else {
    // Alle normalen Gebäude sind voneinander entkoppelt:
    // Sie hängen für ihr Upgrade ausschließlich von der Signalfeuer-Stufe und den Ressourcen ab.
    const registryReqs = buildingRegistry.getRequirements(buildingId) || [];
    let neededBonfireLvl = targetLevel;
    for (const req of registryReqs) {
      if (req && req.buildingId === 'bonfire' && Number(req.minLevel) > neededBonfireLvl) {
        neededBonfireLvl = Math.floor(Number(req.minLevel));
      }
    }

    checks.push({
      label: t('bldg.reqBonfire', { lv: neededBonfireLvl, cur: bonfireLvl }, `${BUILDINGS.bonfire.name} Lv. ${neededBonfireLvl}`),
      currentText: `Lv. ${bonfireLvl}/${neededBonfireLvl}`,
      met: bonfireLvl >= neededBonfireLvl,
      targetBuildingId: 'bonfire',
      neededLevel: neededBonfireLvl,
    });
  }

  const firstMissing = checks.find((c) => !c.met) || null;
  let nextHint = null;
  if (firstMissing) {
    const targetDef = BUILDINGS[firstMissing.targetBuildingId];
    nextHint = {
      text: `${targetDef.name} → Lv. ${firstMissing.neededLevel}`,
      buildingId: firstMissing.targetBuildingId,
      buttonLabel: `${targetDef.shortName}`,
    };
  }

  return {
    isMax: false,
    targetLevel,
    checks,
    allMet: checks.every((c) => c.met),
    nextHint,
  };
}

export function completeActiveBuild({
  state,
  slot = 1,
  buildingRegistry,
  addInventoryItem,
  addSapphires,
}) {
  const isSlot2 = slot === 2;
  const activeJob = isSlot2 ? state.activeBuild2 : state.activeBuild;
  if (!activeJob) return null;
  const unlockedBefore = new Set(
    BUILDING_ORDER.filter(
      (id) => buildingRegistry.isVisibleInUI(id, state) && buildingRegistry.areRequirementsMet(id, state)
    )
  );
  const prevBonfireLvl = (state.buildings.bonfire && state.buildings.bonfire.level) || 0;
  const bId = activeJob.buildingId;
  const target = activeJob.targetLevel;
  state.buildings[bId].level = target;
  if (isSlot2) {
    state.activeBuild2 = null;
  } else {
    state.activeBuild = null;
  }
  // Belohnung für Ausbau: Knochen, Saphire & bei Signalfeuer Goldener Knochen + Beschleuniger
  addInventoryItem('bones', 1);
  addSapphires(bId === 'bonfire' ? 10 : 5);
  if (bId === 'bonfire') {
    addInventoryItem('goldenBones', 1);
    addInventoryItem('speedup5m', 1);
  }
  const newlyUnlocked = BUILDING_ORDER.filter(
    (id) =>
      !unlockedBefore.has(id) &&
      buildingRegistry.isVisibleInUI(id, state) &&
      buildingRegistry.areRequirementsMet(id, state)
  ).map((id) => BUILDINGS[id].name);
  if (bId === 'bonfire') {
    if (prevBonfireLvl < FEATURE_UNLOCK_BONFIRE_LEVEL.worldmap && target >= FEATURE_UNLOCK_BONFIRE_LEVEL.worldmap) {
      newlyUnlocked.push(t('nav.worldmap', undefined, 'Weltkarte'));
      newlyUnlocked.push(t('nav.wilderness', undefined, 'Wildnis'));
    }
    if (prevBonfireLvl < FEATURE_UNLOCK_BONFIRE_LEVEL.alliance && target >= FEATURE_UNLOCK_BONFIRE_LEVEL.alliance) {
      newlyUnlocked.push(t('nav.alliance', undefined, 'Allianz'));
    }
    if (prevBonfireLvl < FEATURE_UNLOCK_BONFIRE_LEVEL.gearChest && target >= FEATURE_UNLOCK_BONFIRE_LEVEL.gearChest) {
      newlyUnlocked.push(t('inv.gearChestTitle', undefined, 'Ausrüstungskisten'));
    }
  }
  return { name: BUILDINGS[bId].name, level: target, slot: isSlot2 ? 2 : 1, newlyUnlocked };
}

export const SPEEDUP_QUEUE_META = {
  build: {
    kind: 'build',
    title: 'Bau beschleunigen',
    categoryLabel: 'Bau-Beschleuniger',
    accent: '#f59e0b',
  },
  train: {
    kind: 'train',
    title: 'Ausbildung beschleunigen',
    categoryLabel: 'Ausbildungs-Beschleuniger',
    accent: '#fb7185',
  },
  research: {
    kind: 'research',
    title: 'Forschung beschleunigen',
    categoryLabel: 'Forschungs-Beschleuniger',
    accent: '#60a5fa',
  },
  heal: {
    kind: 'heal',
    title: 'Heilung beschleunigen',
    categoryLabel: 'Heilungs-Beschleuniger',
    accent: '#4ade80',
  },
  general: {
    kind: 'general',
    title: 'Beschleunigen',
    categoryLabel: 'Allgemeine Beschleuniger',
    accent: '#2dd4bf',
  },
};

export function getMatchingSpeedupDefinitions(inventoryItems, queueKind) {
  const list = Array.isArray(inventoryItems) ? inventoryItems : [];
  const sortByDuration = (a, b) => (Number(a.seconds) || 0) - (Number(b.seconds) || 0);
  const categoryItems = list
    .filter(
      (it) =>
        it &&
        it.actionType === 'speedup' &&
        (it.speedupTarget || 'general') === queueKind &&
        queueKind !== 'general'
    )
    .sort(sortByDuration);
  const generalItems = list
    .filter(
      (it) =>
        it &&
        it.actionType === 'speedup' &&
        (it.speedupTarget || 'general') === 'general'
    )
    .sort(sortByDuration);
  return {
    categoryItems,
    generalItems,
    allItems: [...categoryItems, ...generalItems],
  };
}

/**
 * Zerlegt überschüssige Beschleunigerzeit (wenn Laufzeit > Restzeit) in kleinere
 * vorhandene Beschleuniger (streng kleiner als das genutzte Item).
 * Bevorzugt zunächst kleinere Stufen derselben Kategorie (z. B. 8h / 1h bei 24h/8h),
 * danach vorhandene 15m- und 5m-Varianten (Allgemein).
 */
export function computeSpeedupExcessRefund({
  excessSeconds,
  usedItemSeconds,
  usedCategory = 'general',
  inventoryItems = [],
}) {
  let rem = Math.max(0, Math.floor(Number(excessSeconds) || 0));
  const usedSec = Math.max(0, Math.floor(Number(usedItemSeconds) || 0));
  if (rem < 300 || usedSec <= 300) {
    return { refunds: [], refundedSeconds: 0, unrefundedSeconds: rem };
  }

  const speedups = (Array.isArray(inventoryItems) ? inventoryItems : []).filter(
    (it) => it && it.actionType === 'speedup' && Number(it.seconds) > 0 && Number(it.seconds) < usedSec
  );

  // Pro Dauer bevorzugen wir zuerst die gleiche Kategorie, sonst Allgemein
  const byDuration = new Map();
  for (const it of speedups) {
    const sec = Number(it.seconds);
    const target = it.speedupTarget || 'general';
    if (target !== usedCategory && target !== 'general') continue;
    const existing = byDuration.get(sec);
    if (!existing || (target === usedCategory && (existing.speedupTarget || 'general') !== usedCategory)) {
      byDuration.set(sec, it);
    }
  }

  const denominations = Array.from(byDuration.values()).sort(
    (a, b) => Number(b.seconds) - Number(a.seconds)
  );

  const refunds = [];
  let refundedSeconds = 0;

  for (const denom of denominations) {
    const sec = Number(denom.seconds);
    if (sec <= 0 || rem < sec) continue;
    const count = Math.floor(rem / sec);
    if (count > 0) {
      refunds.push({
        itemId: denom.id,
        name: denom.name,
        shortLabel: denom.shortLabel || denom.name,
        seconds: sec,
        count,
      });
      rem -= count * sec;
      refundedSeconds += count * sec;
    }
  }

  return {
    refunds,
    refundedSeconds,
    unrefundedSeconds: rem,
  };
}

// Bind reactive i18n getters to BUILDINGS, BUILDING_EPIC_TIERS, and SPEEDUP_QUEUE_META
for (const [bId, bDef] of Object.entries(BUILDINGS)) {
  const fb = {
    name: bDef.name,
    shortName: bDef.shortName,
    role: bDef.role,
    desc: bDef.desc,
    workerLabel: bDef.workerLabel,
    workerDesc: bDef.workerDesc,
  };
  Object.defineProperties(bDef, {
    name: { get: () => getBuildingDisplayMeta(bId, fb).name, enumerable: true, configurable: true },
    shortName: { get: () => getBuildingDisplayMeta(bId, fb).shortName, enumerable: true, configurable: true },
    role: { get: () => getBuildingDisplayMeta(bId, fb).role, enumerable: true, configurable: true },
    desc: { get: () => getBuildingDisplayMeta(bId, fb).desc, enumerable: true, configurable: true },
    workerLabel: { get: () => getBuildingDisplayMeta(bId, fb).workerLabel, enumerable: true, configurable: true },
    workerDesc: { get: () => getBuildingDisplayMeta(bId, fb).workerDesc, enumerable: true, configurable: true },
  });
}

for (const tierEntry of BUILDING_EPIC_TIERS) {
  const tNum = tierEntry.tier;
  const fb = { title: tierEntry.title, shortBadge: tierEntry.shortBadge, desc: tierEntry.desc };
  Object.defineProperties(tierEntry, {
    title: { get: () => getBuildingEpicTierDisplayMeta(tNum, fb).title, enumerable: true, configurable: true },
    shortBadge: { get: () => getBuildingEpicTierDisplayMeta(tNum, fb).shortBadge, enumerable: true, configurable: true },
    desc: { get: () => getBuildingEpicTierDisplayMeta(tNum, fb).desc, enumerable: true, configurable: true },
  });
}

for (const [qKind, qMeta] of Object.entries(SPEEDUP_QUEUE_META)) {
  Object.defineProperties(qMeta, {
    title: { get: () => getSpeedupQueueDisplayMeta(qKind).title, enumerable: true, configurable: true },
    categoryLabel: { get: () => getSpeedupQueueDisplayMeta(qKind).categoryLabel, enumerable: true, configurable: true },
  });
}


