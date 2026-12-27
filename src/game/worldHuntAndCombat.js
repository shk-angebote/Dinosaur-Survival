/* eslint-disable */
import { averageTierMult } from '../shared/combatPower';
import { combatFactors } from '../shared/researchTree';
import {
  t,
  getDinoSpeciesDisplayMeta,
  getWorldNodeDisplayMeta,
} from '../shared/i18n';
import { calcMarchSec } from '../shared/marchRules';
import { BASE_DINOS, generateDenseSpawns, getStaticWorldTileState as sharedGetStaticWorldTileState } from '../shared/worldDinos';

/* =====================================================================
   WELTKARTEN-NAVIGATION, JAGD- & KAMPF-AKTIONEN & ZUGEHÖRIGE HELFER
   (Ausgelagert aus gameRuntime.js — 1:1 identische Regeln, Formeln & Werte)
   ===================================================================== */

export const WORLD_TILE_SIZE = 30;
export const WORLD_GRID_COLS = 1200;
export const WORLD_GRID_ROWS = 1200;
export const WORLD_MAP_WIDTH = WORLD_GRID_COLS * WORLD_TILE_SIZE;   // 36000
export const WORLD_MAP_HEIGHT = WORLD_GRID_ROWS * WORLD_TILE_SIZE;  // 36000
export const TILE_FREE = 0;
export const TILE_BLOCKED = 1;  // Vulkan, Lava, Klippen, Dino-Höhlen (NPC-Festungen)
export const TILE_OCCUPIED = 2; // Sammelstellen & fremde Lager

export const WORLD_CAM_DEFAULT_ZOOM = 2.6; // px pro Kachel (~150×240 sichtbare Kacheln um das Dorf)
export const WORLD_CAM_MAX_ZOOM = 56;      // px pro Kachel (Einzelkachel-Nahansicht & 6×6-Teleport)
export const SETTLEMENT_FOOTPRINT_SIZE = 6;

// Standard-Anker (6x6 Kacheln: x..x+5, y..y+5) im fruchtbaren Südwest-Tal
export const DEFAULT_HOME_TILE = { x: 240, y: 940 };

// Leichtgewichtiges O(1)-Set für Sammelstellen & Dino-Kacheln (statt 1,44 Mio. Byte Array)
export const STATIC_NODE_TILES = new Set();

// 10 anklickbare Sammelstellen exakt auf den Lagern, Steinbrüchen und Bernsteinfeldern der Weltkarte
export const WORLD_NODES = [
  {
    id: 'wood_south',
    name: 'Holzfäller-Lichtung',
    resource: 'wood',
    level: 1,
    xPct: 36.2,
    yPct: 77.6,
    capacity: 75,
    workersNeeded: 1,
    baseGatherSec: 45,
    respawnSec: 120,
    desc: 'Trockene Urzeit-Stämme und angeschwemmtes Brennholz nahe der eigenen Siedlung.'
  },
  {
    id: 'fur_west',
    name: 'Bernstein-Lager',
    resource: 'fur',
    level: 2,
    xPct: 27.6,
    yPct: 66.8,
    capacity: 60,
    workersNeeded: 1,
    baseGatherSec: 55,
    respawnSec: 150,
    desc: 'Glühende Bernsteinfelsen im Raptor-Streifgebiet — reich an dichten Fellen und Häuten.'
  },
  {
    id: 'meat_west',
    name: 'Urzeit-Jagdgrund',
    resource: 'meat',
    level: 2,
    xPct: 9.2,
    yPct: 36.2,
    capacity: 95,
    workersNeeded: 1,
    baseGatherSec: 65,
    respawnSec: 160,
    desc: 'Rauchendes Jägerlager neben weidenden Pflanzenfressern am westlichen Kraterhang.'
  },
  {
    id: 'stone_nw',
    name: 'Basalt-Steinbruch',
    resource: 'stone',
    level: 3,
    xPct: 27.7,
    yPct: 36.7,
    capacity: 110,
    workersNeeded: 2,
    baseGatherSec: 80,
    respawnSec: 210,
    desc: 'Lava-erleuchteter Geröllbruch mit hochwertigen Basaltblöcken.'
  },
  {
    id: 'wood_nw',
    name: 'Vulkan-Holzschlag',
    resource: 'wood',
    level: 4,
    xPct: 36.2,
    yPct: 27.2,
    capacity: 165,
    workersNeeded: 2,
    baseGatherSec: 105,
    respawnSec: 240,
    desc: 'Dichtes Holzdepot oberhalb des Lavarings mit kräftigem Bau- und Brennholz.'
  },
  {
    id: 'fur_se',
    name: 'Süd-Knochenfeld',
    resource: 'fur',
    level: 4,
    xPct: 63.8,
    yPct: 77.5,
    capacity: 130,
    workersNeeded: 2,
    baseGatherSec: 115,
    respawnSec: 260,
    desc: 'Uralte Lagerstätte zwischen Stegosaurier-Pfaden mit robusten Winterfellen.'
  },
  {
    id: 'wood_north',
    name: 'Nord-Kraterlager',
    resource: 'wood',
    level: 5,
    xPct: 34.4,
    yPct: 12.2,
    capacity: 230,
    workersNeeded: 2,
    baseGatherSec: 150,
    respawnSec: 320,
    desc: 'Hochgelegenes Aschewald-Lager im Norden mit großen Holzreserven.'
  },
  {
    id: 'stone_ne',
    name: 'Asche-Steinbruch',
    resource: 'stone',
    level: 5,
    xPct: 72.5,
    yPct: 36.8,
    capacity: 215,
    workersNeeded: 2,
    baseGatherSec: 160,
    respawnSec: 340,
    desc: 'Ergiebige Vulkanstein-Ader an der Ostflanke der Zentralcaldera.'
  },
  {
    id: 'meat_east',
    name: 'Mammut-Jagdlager',
    resource: 'meat',
    level: 6,
    xPct: 90.4,
    yPct: 36.2,
    capacity: 290,
    workersNeeded: 3,
    baseGatherSec: 205,
    respawnSec: 400,
    desc: 'Fernes Hochland-Lager nahe gewaltiger Herden mit riesigen Fleischvorräten.'
  },
  {
    id: 'stone_se',
    name: 'Obsidian-Kristallader',
    resource: 'stone',
    level: 7,
    xPct: 72.8,
    yPct: 66.8,
    capacity: 340,
    workersNeeded: 3,
    baseGatherSec: 240,
    respawnSec: 460,
    desc: 'Seltene Kristall- und Obsidianformation im Südosten für den späten Siedlungsausbau.'
  }
];

// Dino-Arten und Dino-Stärke liegen jetzt in src/shared/dinoRules.ts (Browser und Server benutzen dieselben Werte).
import { DINO_SPECIES, getDinoCombatPower } from '../shared/dinoRules';
export { DINO_SPECIES, getDinoCombatPower };


// 10 wilde Saurier-Standorte verschiedener Level (St. 1 bis 25) auf der Weltkarte
export const WORLD_DINOS = BASE_DINOS.map((d) => ({ ...d }));

export const WORLD_NODE_TEMPLATES = {
  wood: [
    { name: 'Holzfäller-Lichtung', desc: 'Trockene Urzeit-Stämme und angeschwemmtes Brennholz.' },
    { name: 'Vulkan-Holzschlag', desc: 'Dichtes Holzdepot mit kräftigem Bau- und Brennholz.' },
    { name: 'Aschewald-Forst', desc: 'Hohe Urzeit-Kiefern mit reichem Harz und Bauholz.' },
    { name: 'Nord-Kraterlager', desc: 'Hochgelegenes Aschewald-Lager mit großen Holzreserven.' }
  ],
  stone: [
    { name: 'Basalt-Steinbruch', desc: 'Lava-erleuchteter Geröllbruch mit hochwertigen Basaltblöcken.' },
    { name: 'Asche-Steinbruch', desc: 'Ergiebige Vulkanstein-Ader an den Hängen der Caldera.' },
    { name: 'Granit-Geröllfeld', desc: 'Massives Felsfeld für starke Siedlungsmauern.' },
    { name: 'Obsidian-Kristallader', desc: 'Seltene Kristall- und Obsidianformation für den späten Ausbau.' }
  ],
  meat: [
    { name: 'Urzeit-Jagdgrund', desc: 'Rauchendes Jägerlager neben weidenden Pflanzenfressern.' },
    { name: 'Mammut-Jagdlager', desc: 'Hochland-Lager nahe gewaltiger Herden mit reichen Fleischvorräten.' },
    { name: 'Weide-Senke', desc: 'Fruchtbare Ebene mit zahlreichen Urzeit-Herden.' },
    { name: 'Saurier-Tränke', desc: 'Lebendige Wasserstelle mit reichlich frischer Jagdbeute.' }
  ],
  fur: [
    { name: 'Bernstein-Lager', desc: 'Glühende Bernsteinfelsen — reich an dichten Fellen und Häuten.' },
    { name: 'Süd-Knochenfeld', desc: 'Uralte Lagerstätte mit robusten Winterfellen.' },
    { name: 'Pelzjäger-Versteck', desc: 'Geschütztes Tal mit warmen Fellen gegen die Eiszeit.' },
    { name: 'Frostgrat-Lager', desc: 'Windumtoste Felsen voller dichter Mammut- und Bärenfelle.' }
  ]
};

export function getDinoIconSVG(speciesId, size = 20, color = '#fca5a5') {
  switch (speciesId) {
    case 'compsognathus':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16c3-1 5-4 8-4 2 0 3-3 5-5l3 1-2 3 1 3-4 1-2 4"/><path d="M9 15v4M13 15l1 4"/></svg>`;
    case 'velociraptor':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 15c4-1 7-4 10-4l4-5 5 1-2 3-3 1 1 4-4 1-2 4"/><path d="M10 14l-1 5M14 14l2 5"/><path d="M17 8l2 1"/></svg>`;
    case 'dilophosaurus':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c3-1 6-4 9-4l3-6c2-1 4 0 5 2l-3 2-1 4-4 1"/><path d="M12 5l2 2M14 4l1 3"/><path d="M9 16v4M13 16l1 4"/></svg>`;
    case 'stegosaurus':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16c2-4 5-6 9-6s7 2 9 6H3Z"/><path d="M6 12 7 8l2 3 2-4 2 3 2-3 2 4"/><path d="M6 16v4M11 16v4M16 16v4"/></svg>`;
    case 'triceratops':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15c2-4 5-5 9-5h3l2-3 2 3 2 2-2 4H3Z"/><path d="M17 9l4-2M18 11l4 0"/><path d="M6 16v4M11 16v4M16 16v4"/></svg>`;
    case 'ankylosaurus':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15c1-4 4-6 8-6s6 2 7 6H6Z"/><circle cx="3.5" cy="14.5" r="2"/><path d="M5.5 14.5H7"/><path d="M8 15v4M13 15v4M18 15v4"/></svg>`;
    case 'spinosaurus':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 16c3-1 5-3 7-3 1-5 5-7 7-3l4-1 2 2-3 3-4 1-2 4"/><path d="M9 13V8M12 12V6M15 11V8"/><path d="M9 15v4M14 15l1 4"/></svg>`;
    default: // tyrannosaurus
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 17c4-1 6-5 9-5l3-6h6l1 3-3 1 2 2-4 1-1 4-3 1"/><path d="M10 15v5M14 15l2 5"/><path d="M16 8h1"/></svg>`;
  }
}

export function buildNodeMetadataForSpot(resource, level) {
  const pool = WORLD_NODE_TEMPLATES[resource] || WORLD_NODE_TEMPLATES.wood;
  const tpl = pool[Math.min(pool.length - 1, Math.floor(((level - 1) / 8) * pool.length))] || pool[0];
  const baseCap = resource === 'fur' ? 55 : resource === 'stone' ? 75 : 80;
  const capacity = Math.round(baseCap + level * 36 + Math.pow(level, 1.35) * 14);
  const workersNeeded = level >= 6 ? 3 : level >= 3 ? 2 : 1;
  const baseGatherSec = Math.round(40 + level * 22);
  return {
    name: tpl.name,
    desc: tpl.desc,
    resource,
    level,
    capacity,
    workersNeeded,
    baseGatherSec,
    respawnSec: 120 + level * 35
  };
}

export function createInitialWorldNodes() {
  const map = {};
  for (const node of WORLD_NODES) {
    map[node.id] = {
      xPct: node.xPct,
      yPct: node.yPct,
      resource: node.resource,
      name: node.name,
      level: node.level,
      capacity: node.capacity,
      remaining: node.capacity,
      respawnAt: 0,
      spawnVersion: 0,
      updatedAt: 0
    };
  }
  return map;
}

export function createInitialWorldDinos() {
  const map = {};
  for (const d of WORLD_DINOS) {
    map[d.id] = {
      xPct: d.xPct,
      yPct: d.yPct,
      speciesId: d.speciesId,
      level: d.defaultLevel,
      respawnAt: 0,
      spawnVersion: 0,
      updatedAt: 0
    };
  }
  return map;
}

export function createInitialBestiary() {
  const map = {};
  for (const sp of DINO_SPECIES) {
    map[sp.id] = { discovered: false, huntedCount: 0, highestLevel: 0, firstSeenAt: 0 };
  }
  return map;
}

// O(1)-Terrain-Prüfung für das statische 1200×1200-Hindernisraster (identisch zum Server)
export const getStaticWorldTileState = sharedGetStaticWorldTileState;

// Prozedural dichtere Verteilung auf der 1200×1200-Weltkarte (insgesamt 48 Sammelstellen & 40 wilde Dinos)
export function populateDenseWorldSpawns() {
  if (WORLD_NODES.length > 10 || WORLD_DINOS.length > 10) return;
  // Die feste Verteilung kommt aus dem gemeinsamen Code (src/shared/worldDinos.ts), damit Browser und Server dieselbe Welt haben.
  const dense = generateDenseSpawns();
  for (const n of dense.nodes) {
    const meta = buildNodeMetadataForSpot(n.resource, n.level);
    const newNode = {
      id: n.id,
      ...meta,
      xPct: n.xPct,
      yPct: n.yPct
    };
    const fb = { id: newNode.id, resource: newNode.resource, level: newNode.level, name: newNode.name, desc: newNode.desc };
    Object.defineProperties(newNode, {
      name: { get: () => getWorldNodeDisplayMeta(fb).name, enumerable: true, configurable: true },
      desc: { get: () => getWorldNodeDisplayMeta(fb).desc, enumerable: true, configurable: true },
    });
    WORLD_NODES.push(newNode);
  }
  for (const d of dense.dinos) WORLD_DINOS.push({ ...d });
}

// Zusätzliche Dinos und Sammelstellen, die der Server wegen vieler Spieler angelegt hat (dino_41, node_49 …, siehe
// src/shared/worldDensity.ts). Der Browser kennt sie nicht vom Start und meldet sie hier an. Nur der Server legt sie fest.
const SERVER_EXTRA_MAX = 1000;
const NODE_RESOURCE_IDS = ['wood', 'meat', 'stone', 'fur'];
const inMap = (v) => Number.isFinite(v) && v >= 0 && v <= 100;

export function registerServerNode(sp) {
  if (!sp || typeof sp.id !== 'string' || !/^node_\d{1,5}$/.test(sp.id)) return null;
  if (WORLD_NODES.some((n) => n.id === sp.id) || WORLD_NODES.length >= SERVER_EXTRA_MAX) return null;
  const xPct = Number(sp.xPct);
  const yPct = Number(sp.yPct);
  if (!inMap(xPct) || !inMap(yPct) || !NODE_RESOURCE_IDS.includes(sp.resource)) return null;
  const level = Math.max(1, Math.min(8, Math.floor(Number(sp.level) || 1)));
  const meta = buildNodeMetadataForSpot(sp.resource, level);
  const newNode = { id: sp.id, ...meta, xPct, yPct };
  const fb = { id: newNode.id, resource: newNode.resource, level: newNode.level, name: newNode.name, desc: newNode.desc };
  Object.defineProperties(newNode, {
    name: { get: () => getWorldNodeDisplayMeta(fb).name, enumerable: true, configurable: true },
    desc: { get: () => getWorldNodeDisplayMeta(fb).desc, enumerable: true, configurable: true },
  });
  WORLD_NODES.push(newNode);
  return newNode;
}

export function registerServerDino(sp) {
  if (!sp || typeof sp.id !== 'string' || !/^dino_\d{1,5}$/.test(sp.id)) return null;
  if (WORLD_DINOS.some((d) => d.id === sp.id) || WORLD_DINOS.length >= SERVER_EXTRA_MAX) return null;
  const xPct = Number(sp.xPct);
  const yPct = Number(sp.yPct);
  const species = DINO_SPECIES.find((s) => s.id === sp.speciesId);
  if (!inMap(xPct) || !inMap(yPct) || !species) return null;
  const defaultLevel = Math.max(species.levelRange[0], Math.min(species.levelRange[1], Math.floor(Number(sp.level) || species.levelRange[0])));
  const def = { id: sp.id, speciesId: species.id, defaultLevel, xPct, yPct, respawnSec: 60 + defaultLevel * 6 };
  WORLD_DINOS.push(def);
  return def;
}

// Markiert die 2x2-Standorte der Sammelstellen & Dinos im kompakten O(1)-Set
export function initWorldStaticGrid(currentState = null) {
  STATIC_NODE_TILES.clear();
  const markOccupied2x2 = (cx, cy) => {
    for (let dy = -1; dy <= 0; dy++) {
      for (let dx = -1; dx <= 0; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx >= 0 && ty >= 0 && tx < WORLD_GRID_COLS && ty < WORLD_GRID_ROWS) {
          STATIC_NODE_TILES.add(`${tx},${ty}`);
        }
      }
    }
  };
  for (const node of WORLD_NODES) {
    const nSt = currentState && currentState.worldNodes ? currentState.worldNodes[node.id] : null;
    const xPct = nSt && typeof nSt.xPct === 'number' ? nSt.xPct : node.xPct;
    const yPct = nSt && typeof nSt.yPct === 'number' ? nSt.yPct : node.yPct;
    const cx = Math.floor((xPct / 100) * WORLD_GRID_COLS);
    const cy = Math.floor((yPct / 100) * WORLD_GRID_ROWS);
    markOccupied2x2(cx, cy);
  }
  for (const d of WORLD_DINOS) {
    const dSt = currentState && currentState.worldDinos ? currentState.worldDinos[d.id] : null;
    const xPct = dSt && typeof dSt.xPct === 'number' ? dSt.xPct : d.xPct;
    const yPct = dSt && typeof dSt.yPct === 'number' ? dSt.yPct : d.yPct;
    const cx = Math.floor((xPct / 100) * WORLD_GRID_COLS);
    const cy = Math.floor((yPct / 100) * WORLD_GRID_ROWS);
    markOccupied2x2(cx, cy);
  }
}

export function calcHomePos(state) {
  const ht = (state && state.homeTile) || DEFAULT_HOME_TILE;
  const size = SETTLEMENT_FOOTPRINT_SIZE;
  const half = size / 2;
  const tileX = Math.max(0, Math.min(WORLD_GRID_COLS - size, Math.floor(ht.x)));
  const tileY = Math.max(0, Math.min(WORLD_GRID_ROWS - size, Math.floor(ht.y)));
  const wx = tileX + half;
  const wy = tileY + half;
  const centerPxX = wx * WORLD_TILE_SIZE;
  const centerPxY = wy * WORLD_TILE_SIZE;
  const xPct = (wx / WORLD_GRID_COLS) * 100;
  const yPct = (wy / WORLD_GRID_ROWS) * 100;
  return {
    tileX,
    tileY,
    wx,
    wy,
    pxX: centerPxX,
    pxY: centerPxY,
    xPct,
    yPct,
    coordX: tileX,
    coordY: tileY
  };
}

export function getWorldTileState(gx, gy) {
  const base = getStaticWorldTileState(gx, gy);
  if (base !== TILE_FREE) return base;
  return STATIC_NODE_TILES.has(`${gx},${gy}`) ? TILE_OCCUPIED : TILE_FREE;
}

export function findNearestFree2x2Client(prefX, prefY) {
  const size = SETTLEMENT_FOOTPRINT_SIZE;
  const bx = Math.max(0, Math.min(WORLD_GRID_COLS - size, Math.floor(prefX)));
  const by = Math.max(0, Math.min(WORLD_GRID_ROWS - size, Math.floor(prefY)));
  const isFootprintFree = (ax, ay) => {
    if (ax < 0 || ay < 0 || ax > WORLD_GRID_COLS - size || ay > WORLD_GRID_ROWS - size) return false;
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        if (getWorldTileState(ax + dx, ay + dy) !== TILE_FREE) return false;
      }
    }
    return true;
  };
  if (isFootprintFree(bx, by)) return { x: bx, y: by };
  for (let r = 1; r <= 120; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        if (isFootprintFree(bx + dx, by + dy)) return { x: bx + dx, y: by + dy };
      }
    }
  }
  return { ...DEFAULT_HOME_TILE };
}

export function getWorldNodeDef(nodeId) {
  return WORLD_NODES.find((n) => n.id === nodeId) || null;
}

export function getDinoSpecies(speciesId) {
  return DINO_SPECIES.find((s) => s.id === speciesId) || null;
}

export function getWorldDinoDef(dinoId) {
  return WORLD_DINOS.find((d) => d.id === dinoId) || null;
}

export function calcWorldMarchTravelSec({
  targetPos,
  homePos,
  heroMarchBonus = 0,
  volcSpeedBonus = 0,
  vipMarchBonus = 0,
  hasNetsTech = false,
  researchSpeedBonus = 0
}) {
  const tx = typeof targetPos?.xPct === 'number' ? targetPos.xPct : homePos.xPct;
  const ty = typeof targetPos?.yPct === 'number' ? targetPos.yPct : homePos.yPct;
  // Gemeinsame Rechnung mit dem Server, der die verbindliche Zeit bestimmt
  return calcMarchSec(homePos, { xPct: tx, yPct: ty }, { hero: heroMarchBonus, volcano: volcSpeedBonus, vip: vipMarchBonus, nets: hasNetsTech, research: researchSpeedBonus });
}

export function calcWorldGatherSpeedMult({ resource, vipResProdPct = 0, hasTech }) {
  let mult = 1 + (vipResProdPct || 0) / 100;
  if (resource === 'wood' && hasTech('axes')) mult += 0.25;
  if (resource === 'stone' && hasTech('wedges')) mult += 0.25;
  if ((resource === 'meat' || resource === 'fur') && hasTech('flint')) mult += 0.3;
  return mult;
}

export function calcGatherSquadSpeedMult({ resource, heroIds = [], troops = null, vipResProdPct = 0, hasTech }) {
  let mult = calcWorldGatherSpeedMult({ resource, vipResProdPct, hasTech });
  const hCnt = Array.isArray(heroIds) ? heroIds.length : 0;
  const soldCnt = troops ? (troops.slinger || 0) + (troops.clubman || 0) + (troops.dinorider || 0) : 0;
  mult += hCnt * 0.1;
  mult += Math.min(0.65, soldCnt * 0.015);
  return mult;
}

export function calcWorldGatherDurationSec({ nodeInfo, amount, heroIds = [], troops = null, vipResProdPct = 0, hasTech }) {
  const cap = Math.max(1, nodeInfo.capacity || 60);
  const ratio = Math.max(0.15, amount / cap);
  const speed = calcGatherSquadSpeedMult({ resource: nodeInfo.resource, heroIds, troops, vipResProdPct, hasTech });
  return Math.max(10, Math.round((nodeInfo.baseGatherSec * ratio) / speed));
}


/** Eigene Besatzungen in Dinonestern und Dino-Höhlen. */
const garrisonsOf = (state) => [...Object.values(state.nestGarrisons || {}), ...Object.values(state.caveGarrisons || {})];

/** Märsche, deren Helden und Soldaten unterwegs sind. Ohne Art ist es ein alter Sammel-Marsch. */
const SQUAD_MARCHES = new Set(['hunt', 'volcano', 'nest', 'pvp', 'settlement', 'gather', 'delve']);
const marchesWithSquad = (state) => (state.worldMarches || []).filter((m) => SQUAD_MARCHES.has(m.kind || 'gather'));

export function calcDeployedHeroIds(state) {
  const set = new Set();
  for (const g of garrisonsOf(state)) {
    for (const hId of g.heroIds || []) set.add(hId);
  }
  for (const e of Object.values(state.inRallyTroops || {})) {
    for (const hId of e?.heroes || []) set.add(hId);
  }
  for (const m of marchesWithSquad(state)) {
    for (const hId of Array.isArray(m.heroes) ? m.heroes : []) set.add(hId);
  }
  if (state.volcanoGarrison && state.volcanoGarrison.active && Array.isArray(state.volcanoGarrison.heroIds)) {
    for (const hId of state.volcanoGarrison.heroIds) set.add(hId);
  }
  return set;
}

export function calcDeployedTroops(state) {
  const out = { slinger: 0, clubman: 0, dinorider: 0 };
  for (const g of garrisonsOf(state)) {
    out.slinger += g.troops?.slinger || 0;
    out.clubman += g.troops?.clubman || 0;
    out.dinorider += g.troops?.dinorider || 0;
  }
  // Rallye-Truppen, die im Bestand bleiben (kept), sind gebunden. Ältere Einträge wurden schon abgezogen.
  for (const e of Object.values(state.inRallyTroops || {})) {
    if (!e?.kept) continue;
    out.slinger += e.slinger || 0;
    out.clubman += e.clubman || 0;
    out.dinorider += e.dinorider || 0;
  }
  for (const m of marchesWithSquad(state)) {
    out.slinger += m.troops?.slinger || 0;
    out.clubman += m.troops?.clubman || 0;
    out.dinorider += m.troops?.dinorider || 0;
  }
  if (state.volcanoGarrison && state.volcanoGarrison.active && state.volcanoGarrison.troops) {
    out.slinger += Math.max(0, Math.floor(Number(state.volcanoGarrison.troops.slinger || 0)));
    out.clubman += Math.max(0, Math.floor(Number(state.volcanoGarrison.troops.clubman || 0)));
    out.dinorider += Math.max(0, Math.floor(Number(state.volcanoGarrison.troops.dinorider || 0)));
  }
  return out;
}

export function calcAvailableTroopCount(state, troopType) {
  const total = (state.troops && state.troops[troopType]) || 0;
  const busy = calcDeployedTroops(state)[troopType] || 0;
  return Math.max(0, total - busy);
}

export function calcHuntSquadPower({
  heroIds,
  troops,
  species,
  state,
  heroesList,
  troopDefs,
  getHeroPower,
  vipPowerPct = 0
}) {
  let heroBase = 0;
  let pveBonusPct = 0;
  let counterBonusPct = 0;
  const roles = new Set();

  for (const hId of heroIds || []) {
    const def = heroesList.find((h) => h.id === hId);
    const hState = state.heroes && state.heroes[hId];
    if (!def || !hState || !hState.unlocked) continue;
    heroBase += getHeroPower(def, hState);
    roles.add(def.role);
    const pveSkills = (hState.skills && hState.skills.pve) || [1, 1, 1];
    for (const lv of pveSkills) {
      pveBonusPct += Math.max(0, lv - 1) * 2;
    }
    if (species && def.role === species.counterRole) {
      counterBonusPct = 4;
    }
  }
  if (species && species.id === 'tyrannosaurus' && roles.size === 3) {
    counterBonusPct = 6;
  }

  const factors = combatFactors(state.completedTechs);
  heroBase = Math.round(heroBase * factors.hero);
  let troopBase = 0;
  for (const key of Object.keys(troopDefs)) {
    troopBase += ((troops && troops[key]) || 0) * troopDefs[key].powerPerUnit * averageTierMult(state.troopTiers, key) * (factors[key] || 1);
  }
  troopBase = Math.round(troopBase);

  const mult = 1 + (pveBonusPct + counterBonusPct + vipPowerPct) / 100;
  const total = Math.round((heroBase + troopBase) * mult);
  return { total, heroBase, troopBase, pveBonusPct, counterBonusPct, vipPowerPct };
}

export function calcGatherSquadPower({
  heroIds,
  troops,
  fallbackWorkers = 0,
  state,
  heroesList,
  troopDefs,
  getHeroPower,
  isVolcanoRuler = false,
  vipPowerPct = 0
}) {
  let heroBase = 0;
  let pvpBonusPct = 0;
  for (const hId of heroIds || []) {
    const def = heroesList.find((h) => h.id === hId);
    const hState = state.heroes && state.heroes[hId];
    if (!def || !hState || !hState.unlocked) continue;
    heroBase += getHeroPower(def, hState);
    const pvpSkills = (hState.skills && hState.skills.pvp) || [1, 1, 1];
    for (const lv of pvpSkills) {
      pvpBonusPct += Math.max(0, lv - 1) * 2.5;
    }
  }
  const factors = combatFactors(state.completedTechs);
  heroBase = Math.round(heroBase * factors.hero);
  let troopBase = 0;
  for (const [key, tDef] of Object.entries(troopDefs)) {
    const count = (troops && troops[key]) || 0;
    troopBase += count * tDef.powerPerUnit * averageTierMult(state.troopTiers, key) * (factors[key] || 1);
  }
  troopBase = Math.round(troopBase);
  const militiaBase = heroBase === 0 && troopBase === 0 ? Math.max(1, fallbackWorkers) * 18 : 0;
  const sovereignCombatMult = isVolcanoRuler ? 1.15 : 1.0;
  const mult = (1 + (pvpBonusPct + vipPowerPct) / 100) * sovereignCombatMult;
  const total = Math.round((heroBase + troopBase + militiaBase) * mult);
  return { total, heroBase, troopBase, pvpBonusPct, vipPowerPct };
}

export function computeGatherCarryCapacity(nodeInfo, heroIds, troops) {
  const hCnt = Array.isArray(heroIds) ? heroIds.length : 0;
  const s = (troops && troops.slinger) || 0;
  const c = (troops && troops.clubman) || 0;
  const d = (troops && troops.dinorider) || 0;
  const squadCarry = hCnt * 55 + s * 8 + c * 11 + d * 18;
  if (hCnt === 0 && s + c + d === 0) {
    return nodeInfo ? nodeInfo.capacity : 80;
  }
  return Math.max(nodeInfo ? Math.min(nodeInfo.capacity, 60) : 60, squadCarry);
}

export function generateDinoBattleLog({
  march,
  arriveTs,
  species,
  dinoPower,
  ratio,
  victory,
  troopsSent,
  troopsLost,
  lostTotal,
  resources,
  items,
  xp,
  newlyDiscovered,
  state,
  heroesList,
  rarityMeta,
  heroSkillsMap,
  fmtNum
}) {
  const heroEntries = (march.heroes || [])
    .map((hId) => {
      const def = heroesList.find((h) => h.id === hId);
      const hs = state.heroes && state.heroes[hId];
      if (!def || !hs) return null;
      const rMeta = rarityMeta[def.rarity] || rarityMeta.rare;
      const pveDefs = (heroSkillsMap[def.id] && heroSkillsMap[def.id].pve) || [];
      const skillName = (pveDefs[0] && pveDefs[0].name) || 'Urzeit-Angriff';
      return {
        id: def.id,
        name: def.name,
        shortName: def.name.split(' ')[0],
        role: def.role,
        rarity: def.rarity,
        color: rMeta.color,
        level: hs.level || 1,
        skillName
      };
    })
    .filter(Boolean);

  const counterMatched = heroEntries.some((h) => h.role === species.counterRole);
  const totalSent = (troopsSent.slinger || 0) + (troopsSent.clubman || 0) + (troopsSent.dinorider || 0);
  const squadHpMax = Math.max(400, Math.round(march.squadPower * 1.15));
  const dinoHpMax = Math.max(360, Math.round(dinoPower * 1.2));

  // End-HP realistisch anhand Ausgang und Verhältnis berechnen
  const targetSquadEndPct = victory
    ? Math.max(24, Math.min(96, Math.round(92 - Math.min(0.68, Math.max(0, 1.45 - ratio) * 0.72) * 100 - lostTotal * 2)))
    : Math.max(8, Math.min(20, 16 - Math.min(8, lostTotal)));
  const targetDinoEndPct = victory ? 0 : Math.max(18, Math.min(62, Math.round((1 - Math.min(0.82, ratio * 0.85)) * 100)));

  const totalRounds = victory ? (ratio >= 1.45 ? 4 : 5) : 5;
  const squadAttackCount = Math.ceil(totalRounds / 2);
  const dinoAttackCount = Math.floor(totalRounds / 2);

  const totalDinoDmg = Math.round(((100 - targetDinoEndPct) / 100) * dinoHpMax);
  const totalSquadDmg = Math.round(((100 - targetSquadEndPct) / 100) * squadHpMax);

  const rounds = [];
  let curSquadHp = squadHpMax;
  let curDinoHp = dinoHpMax;
  let squadHitsDone = 0;
  let dinoHitsDone = 0;
  const dinoStrengths = Array.isArray(species.strengths) && species.strengths.length ? species.strengths : ['Prankenhieb', 'Urzeit-Brüllen'];
  const tankHero = heroEntries.find((h) => h.role === 'Tank');

  for (let r = 1; r <= totalRounds; r++) {
    const isSquadTurn = r % 2 === 1 || (victory && r === totalRounds);
    if (isSquadTurn) {
      squadHitsDone++;
      const isLastSquadHit = squadHitsDone >= squadAttackCount || (victory && r === totalRounds);
      const hero = heroEntries.length ? heroEntries[(squadHitsDone - 1) % heroEntries.length] : null;
      const share = isLastSquadHit
        ? Math.max(40, curDinoHp - Math.round((targetDinoEndPct / 100) * dinoHpMax))
        : Math.max(45, Math.round((totalDinoDmg / Math.max(1, squadAttackCount)) * (0.85 + Math.random() * 0.35)));
      const dmg = Math.min(curDinoHp, share);
      curDinoHp = Math.max(0, curDinoHp - dmg);
      if (victory && r === totalRounds) curDinoHp = 0;

      const isCrit = Boolean(
        (hero && hero.role === species.counterRole) ||
          (isLastSquadHit && victory) ||
          Math.random() < 0.34
      );
      const actorName = hero ? hero.name : 'Jagdtrupp';
      const actorRole = hero ? hero.role : 'Truppe';
      const actionName = hero
        ? squadHitsDone === 1 || isCrit
          ? hero.skillName
          : `${hero.role}-Vorstoß`
        : 'Soldaten-Salve';
      const counterNote = hero && hero.role === species.counterRole ? ' (Konter-Bonus!)' : '';
      const logText =
        victory && r === totalRounds
          ? `${actorName} setzt „${actionName}“ ein und bezwingt ${species.name} mit ${fmtNum(dmg)} Schaden!${counterNote}`
          : `${actorName} trifft mit „${actionName}“ für ${fmtNum(dmg)} Schaden${isCrit ? ' — Kritischer Treffer!' : '.'}${counterNote}`;

      rounds.push({
        round: r,
        actorSide: 'squad',
        heroId: hero ? hero.id : null,
        actorName,
        actorRole,
        actionName,
        damage: dmg,
        isCrit,
        isShield: false,
        squadHp: curSquadHp,
        dinoHp: curDinoHp,
        squadHpPct: Math.max(0, Math.round((curSquadHp / squadHpMax) * 100)),
        dinoHpPct: Math.max(0, Math.round((curDinoHp / dinoHpMax) * 100)),
        logText
      });
    } else {
      dinoHitsDone++;
      const isLastDinoHit = dinoHitsDone >= dinoAttackCount;
      const targetFloorHp = Math.round((targetSquadEndPct / 100) * squadHpMax);
      const rawShare = isLastDinoHit
        ? Math.max(25, curSquadHp - targetFloorHp)
        : Math.max(30, Math.round((totalSquadDmg / Math.max(1, dinoAttackCount)) * (0.82 + Math.random() * 0.34)));
      const isShield = Boolean(tankHero && (dinoHitsDone === 1 || Math.random() < 0.55));
      const dmg = Math.min(Math.max(15, curSquadHp - targetFloorHp), isShield ? Math.round(rawShare * 0.82) : rawShare);
      curSquadHp = Math.max(targetFloorHp, curSquadHp - Math.max(0, dmg));

      const dinoMove = dinoStrengths[(dinoHitsDone - 1) % dinoStrengths.length];
      const shieldText = isShield && tankHero ? ` ${tankHero.shortName} fängt den Stoß ab!` : '';
      const logText = `${species.name} greift mit „${dinoMove}“ an (${fmtNum(Math.max(0, dmg))} Schaden).${shieldText}`;

      rounds.push({
        round: r,
        actorSide: 'dino',
        heroId: isShield && tankHero ? tankHero.id : null,
        actorName: species.name,
        actorRole: 'Dino',
        actionName: dinoMove,
        damage: Math.max(0, dmg),
        isCrit: !isShield && !victory,
        isShield,
        squadHp: curSquadHp,
        dinoHp: curDinoHp,
        squadHpPct: Math.max(0, Math.round((curSquadHp / squadHpMax) * 100)),
        dinoHpPct: Math.max(0, Math.round((curDinoHp / dinoHpMax) * 100)),
        logText
      });
    }
  }

  return {
    id: `battle_${arriveTs}_${Math.floor(Math.random() * 9999)}`,
    timestamp: arriveTs,
    dinoId: march.dinoId,
    speciesId: species.id,
    speciesName: species.name,
    speciesAccent: species.accent,
    weaknessTip: species.weaknessTip || '',
    dinoLevel: march.dinoLevel,
    dinoPower,
    squadPower: march.squadPower,
    counterMatched,
    victory,
    heroes: heroEntries,
    troopsSent,
    troopsLost,
    totalSent,
    lostTotal,
    squadHpMax,
    dinoHpMax,
    rounds,
    resources,
    items,
    xp,
    newlyDiscovered,
    read: false
  };
}

export function executePvpCasualtiesToMarch({
  march,
  lossRate,
  fromVolcano = false,
  combatMode = 'default',
  state,
  troopDefs,
  getInfirmaryFreeBeds
}) {
  const result = { lostTotal: 0, injuredTotal: 0, fallenTotal: 0 };
  if (!march || !march.troops || !lossRate || lossRate <= 0) return result;
  if (!state.injuredTroops) state.injuredTroops = { slinger: 0, clubman: 0, dinorider: 0 };
  if (!state.volcanoInjuredTroops) state.volcanoInjuredTroops = { slinger: 0, clubman: 0, dinorider: 0 };
  if (!state.fallenTroops) state.fallenTroops = { slinger: 0, clubman: 0, dinorider: 0 };

  const totalSent = Object.keys(troopDefs).reduce((sum, k) => sum + (march.troops[k] || 0), 0);
  if (totalSent <= 0) return result;

  for (const key of Object.keys(troopDefs)) {
    const sent = march.troops[key] || 0;
    if (sent <= 0) continue;
    let lost = Math.min(sent, Math.round(sent * lossRate));
    if (lost === 0 && lossRate >= 0.08 && sent >= 2) lost = 1;
    if (lost <= 0) continue;

    march.troops[key] = Math.max(0, sent - lost);
    state.troops[key] = Math.max(0, (state.troops[key] || 0) - lost);
    result.lostTotal += lost;

    let toInfirmary = 0;
    let toGraveyard = 0;

    if (combatMode === 'resource_node') {
      toInfirmary = lost;
      toGraveyard = 0;
    } else {
      toGraveyard = Math.round(lost * 0.05);
      toInfirmary = Math.max(0, lost - toGraveyard);
    }

    if (toInfirmary > 0) {
      state.injuredTroops[key] = (state.injuredTroops[key] || 0) + toInfirmary;
      if (fromVolcano) {
        state.volcanoInjuredTroops[key] = (state.volcanoInjuredTroops[key] || 0) + toInfirmary;
      }
      result.injuredTotal += toInfirmary;
    }
    if (toGraveyard > 0) {
      state.fallenTroops[key] = (state.fallenTroops[key] || 0) + toGraveyard;
      result.fallenTotal += toGraveyard;
    }
  }

  return result;
}

/**
 * Wendet die Siedlungs-Verteidiger-Regel auf die Heimattruppen eines Verteidigers an:
 * Zuerst Verletzte bis zur freien Kapazität des Krankenzelts, nur der Überhang wird zu Verlusten.
 */
export function applySettlementDefenderCasualties({
  state,
  lossRate,
  troopDefs,
  getInfirmaryFreeBeds
}) {
  const result = { lostTotal: 0, injuredTotal: 0, fallenTotal: 0 };
  if (!state || !state.troops || !lossRate || lossRate <= 0) return result;
  if (!state.injuredTroops) state.injuredTroops = { slinger: 0, clubman: 0, dinorider: 0 };
  if (!state.fallenTroops) state.fallenTroops = { slinger: 0, clubman: 0, dinorider: 0 };

  for (const key of Object.keys(troopDefs)) {
    const avail = Math.max(0, Math.floor(Number(state.troops[key] || 0)));
    if (avail <= 0) continue;
    let lost = Math.min(avail, Math.round(avail * lossRate));
    if (lost === 0 && lossRate >= 0.1 && avail >= 3) lost = 1;
    if (lost <= 0) continue;

    state.troops[key] = Math.max(0, avail - lost);
    result.lostTotal += lost;

    const toGraveyard = Math.round(lost * 0.05);
    const toInfirmary = Math.max(0, lost - toGraveyard);

    if (toInfirmary > 0) {
      state.injuredTroops[key] = (state.injuredTroops[key] || 0) + toInfirmary;
      result.injuredTotal += toInfirmary;
    }
    if (toGraveyard > 0) {
      state.fallenTroops[key] = (state.fallenTroops[key] || 0) + toGraveyard;
      result.fallenTotal += toGraveyard;
    }
  }
  return result;
}

export function formatCasualtyNote(cas) {
  if (!cas || cas.lostTotal <= 0) return '';
  const parts = [];
  if (cas.injuredTotal > 0) parts.push(`${t('battle.infirmaryCount', { count: cas.injuredTotal }, `${cas.injuredTotal} injured`)}`);
  if (cas.fallenTotal > 0) parts.push(`${t('battle.graveyardCount', { count: cas.fallenTotal }, `${cas.fallenTotal} fallen`)}`);
  return parts.length ? ` (${parts.join(', ')})` : ` (-${cas.lostTotal})`;
}

/**
 * Löst Allianz-Zugehörigkeit und Beziehung (Verbündeter vs. Fremder) für eine
 * angeklickte Spieler-Siedlung auf der Weltkarte auf.
 */
export function resolvePlayerSettlementTarget(settlement, { alliances = [], myAlliance = null, ownUid = null } = {}) {
  if (!settlement) return null;
  const uid = String(settlement.uid || '');
  const tileX = Math.max(0, Math.min(WORLD_GRID_COLS - 1, Math.round(Number(settlement.tileX ?? 0))));
  const tileY = Math.max(0, Math.min(WORLD_GRID_ROWS - 1, Math.round(Number(settlement.tileY ?? 0))));
  const playerName = String(settlement.tribeName || 'Fremdstamm').trim() || 'Fremdstamm';
  const bonfireLevel = Math.max(1, Math.round(Number(settlement.bonfireLevel || 1)));
  const power = Math.max(0, Math.round(Number(settlement.power || 0)));

  let allianceId = settlement.allianceId || null;
  let allianceTag = settlement.allianceTag || null;
  let allianceName = settlement.allianceName || null;
  let allianceColor = settlement.allianceColor || null;
  let isAlly = false;

  // 1. Prüfe zunächst die eigene Allianz (enthält vollständige Mitgliederliste)
  if (myAlliance && Array.isArray(myAlliance.members)) {
    const member = myAlliance.members.find((m) => String(m.uid) === uid);
    if (member) {
      allianceId = myAlliance.allianceId;
      allianceTag = myAlliance.tag || null;
      allianceName = myAlliance.name || null;
      allianceColor = myAlliance.emblemColor || null;
      isAlly = true;
    }
  }

  // 2. Falls nicht in eigener Allianz: Suche nach Anführer oder Allianz-Tag in bekannten Allianzen
  if (!allianceId && Array.isArray(alliances) && alliances.length > 0) {
    const byLeader = alliances.find((a) => String(a.leaderUid || '') === uid);
    if (byLeader) {
      allianceId = byLeader.allianceId;
      allianceTag = byLeader.tag || null;
      allianceName = byLeader.name || null;
      allianceColor = byLeader.emblemColor || null;
    } else if (settlement.allianceId) {
      const byId = alliances.find((a) => a.allianceId === settlement.allianceId);
      if (byId) {
        allianceId = byId.allianceId;
        allianceTag = byId.tag || null;
        allianceName = byId.name || null;
        allianceColor = byId.emblemColor || null;
      }
    }
  }

  if (myAlliance && allianceId && allianceId === myAlliance.allianceId) {
    isAlly = true;
  }

  return {
    uid,
    playerName,
    bonfireLevel,
    power,
    tileX,
    tileY,
    allianceId,
    allianceTag,
    allianceName,
    allianceColor,
    isAlly,
    isSelf: Boolean(ownUid && String(ownUid) === uid),
  };
}

/**
 * Erstellt ein regelkonformes RallyTargetDTO für eine feindliche Spieler-Siedlung
 * (kompatibel mit bestehenden Firestore-Regeln und RallyTroopModal / rallyService).
 */
export function buildSettlementRallyTarget(target) {
  if (!target) return null;
  const safeUid = String(target.uid || 'tribe').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'tribe';
  const lvl = Math.max(1, Math.min(100, Math.round(Number(target.bonfireLevel || 1))));
  const basePower = Math.max(150, Math.min(100000000, Math.round(Number(target.power || 250))));
  const coordX = Math.max(0, Math.min(WORLD_GRID_COLS, Math.round(Number(target.tileX || 0))));
  const coordY = Math.max(0, Math.min(WORLD_GRID_ROWS, Math.round(Number(target.tileY || 0))));
  const tagPrefix = target.allianceTag ? `[${target.allianceTag}] ` : '';
  const targetName = `${tagPrefix}${target.playerName || 'Siedlung'}`.slice(0, 64);

  return {
    targetId: `settlement_${safeUid}`,
    targetName,
    type: 'nest',
    icon: 'settlement',
    x: coordX,
    y: coordY,
    level: lvl,
    power: basePower,
    hpMax: Math.min(1000000000, basePower * 5),
    hpCurrent: Math.min(1000000000, basePower * 5),
    rewardResources: {
      meat: Math.round(400 + lvl * 180),
      wood: Math.round(350 + lvl * 160),
      stone: Math.round(300 + lvl * 150),
      fur: Math.round(220 + lvl * 110),
    },
  };
}

/**
 * Formatiert die Koordinaten-Sharing-Nachricht für Allianz- und Welt-Chat.
 */
export function formatSettlementShareMessage(target) {
  if (!target) return '';
  const x = Math.max(0, Math.min(WORLD_GRID_COLS, Math.round(Number(target.tileX ?? 0))));
  const y = Math.max(0, Math.min(WORLD_GRID_ROWS, Math.round(Number(target.tileY ?? 0))));
  const name = String(target.playerName || 'Stamm').trim() || 'Stamm';
  const tag = target.allianceTag ? String(target.allianceTag).trim() : '-';
  return `📍 [X:${x} Y:${y}] ${name} [${tag}]`;
}

/**
 * Berechnet die Reisezeit für Siedlungs-Aktionen (Spähen, Verstärken, Angreifen)
 * anhand der bestehenden Weltkarten-Marschformel.
 */
export function calcSettlementActionTravelSec({ target, homePos, action = 'attack' }) {
  const targetPos = {
    xPct: ((Number(target?.tileX ?? 0) + 1) / WORLD_GRID_COLS) * 100,
    yPct: ((Number(target?.tileY ?? 0) + 1) / WORLD_GRID_ROWS) * 100,
  };
  const baseSec = calcWorldMarchTravelSec({ targetPos, homePos });
  if (action === 'scout') {
    return Math.max(5, Math.round(baseSec * 0.55));
  }
  if (action === 'reinforce') {
    return Math.max(7, Math.round(baseSec * 0.85));
  }
  return baseSec;
}

/**
 * Wertet den Kampf eines Siedlungs-Angriffsmarsches gegen eine fremde Siedlung aus
 * (inkl. Barrikaden-Verteidigungsbonus, Angreifer- und Verteidiger-Ausfallregeln sowie Beute).
 */
export function resolveSettlementAttackOutcome({
  squadPower,
  targetPower,
  targetLevel = 1,
  targetBarricadeLevel,
  troops = null
}) {
  const lvl = Math.max(1, Math.min(25, Math.round(Number(targetLevel || 1))));
  const barricadeLevel = Math.max(
    0,
    Math.min(25, Math.round(Number(targetBarricadeLevel ?? lvl)))
  );
  const barricadeDefenseBonusPct = barricadeLevel > 0 ? 4 + (barricadeLevel - 1) * 2 : 0;
  const barricadePowerFlat = barricadeLevel > 0 ? 120 + (barricadeLevel - 1) * 95 : 0;
  const barricadeLootProtectionPct =
    barricadeLevel > 0 ? Math.min(45, 5 + Math.floor((barricadeLevel - 1) * 1.5)) : 0;
  const defenderInjuryShieldPct = barricadeLevel > 0 ? Math.min(30, 4 + barricadeLevel) : 0;

  const atkPower = Math.max(10, Math.round(Number(squadPower || 10)));
  const rawDefPower = Math.max(80, Math.round(Number(targetPower || 150)));
  const defPower = Math.round(
    (rawDefPower + barricadePowerFlat * 0.35) * (1 + barricadeDefenseBonusPct / 100)
  );

  const attackerRoll = 0.88 + Math.random() * 0.24;
  const defenderRoll = 0.88 + Math.random() * 0.24;
  const effAtk = atkPower * attackerRoll;
  const effDef = defPower * defenderRoll;
  const victory = effAtk >= effDef;

  const powerRatio = victory
    ? atkPower / Math.max(1, defPower)
    : defPower / Math.max(1, atkPower);
  const winnerLossRate = Math.max(0.06, Math.min(0.18, 0.17 - (powerRatio - 1) * 0.08));
  const loserLossRate = Math.max(0.16, Math.min(0.36, 0.22 + (powerRatio - 1) * 0.1));
  const lossRate = Number((victory ? winnerLossRate : loserLossRate).toFixed(3));

  const rawDefenderLossRate = victory ? loserLossRate : winnerLossRate;
  const defenderLossRate = Number(
    (rawDefenderLossRate * (1 - defenderInjuryShieldPct / 100)).toFixed(3)
  );

  // Verteidiger-Krankenzelt-Regel: Verteidiger erhält zuerst Verletzte bis zur Krankenzelt-Kapazität;
  // nur wenn das Krankenzelt voll ist, werden weitere Ausfälle beim Verteidiger zu Verlusten.
  const defenderTroopEstimate = Math.max(12, Math.round(rawDefPower / 22));
  const defenderLostTotal = Math.max(1, Math.round(defenderTroopEstimate * defenderLossRate));
  const defenderInfirmaryCap = 12 + (lvl - 1) * 8;
  const defenderInjuredTotal = Math.min(defenderLostTotal, defenderInfirmaryCap);
  const defenderFallenTotal = Math.max(0, defenderLostTotal - defenderInjuredTotal);

  const carryCap = computeGatherCarryCapacity(null, [], troops);
  const unprotectedMult = Math.max(0.45, 1 - barricadeLootProtectionPct / 100);
  const baseLoot = Math.min(carryCap, Math.round((120 + lvl * 45) * unprotectedMult));
  const resources = victory
    ? {
        meat: Math.max(20, Math.round(baseLoot * 0.34)),
        wood: Math.max(20, Math.round(baseLoot * 0.28)),
        stone: Math.max(15, Math.round(baseLoot * 0.22)),
        fur: Math.max(10, Math.round(baseLoot * 0.16)),
      }
    : {};

  return {
    victory,
    attackerPower: atkPower,
    defenderPower: defPower,
    barricadeLevel,
    barricadeDefenseBonusPct,
    barricadeLootProtectionPct,
    lossRate,
    defenderLossRate,
    defenderLostTotal,
    defenderInjuredTotal,
    defenderFallenTotal,
    defenderInfirmaryCap,
    resources,
  };
}

// Bind reactive i18n getters to DINO_SPECIES and WORLD_NODES
for (const sp of DINO_SPECIES) {
  const spId = sp.id;
  const fb = {
    name: sp.name,
    tier: sp.tier,
    habitat: sp.habitat,
    desc: sp.desc,
    strengths: sp.strengths,
    weaknessTip: sp.weaknessTip,
  };
  Object.defineProperties(sp, {
    name: { get: () => getDinoSpeciesDisplayMeta(spId, fb).name, enumerable: true, configurable: true },
    tier: { get: () => getDinoSpeciesDisplayMeta(spId, fb).tier, enumerable: true, configurable: true },
    habitat: { get: () => getDinoSpeciesDisplayMeta(spId, fb).habitat, enumerable: true, configurable: true },
    desc: { get: () => getDinoSpeciesDisplayMeta(spId, fb).desc, enumerable: true, configurable: true },
    strengths: { get: () => getDinoSpeciesDisplayMeta(spId, fb).strengths, enumerable: true, configurable: true },
    weaknessTip: { get: () => getDinoSpeciesDisplayMeta(spId, fb).weaknessTip, enumerable: true, configurable: true },
  });
}

for (const node of WORLD_NODES) {
  const fb = { id: node.id, resource: node.resource, level: node.level, name: node.name, desc: node.desc };
  Object.defineProperties(node, {
    name: { get: () => getWorldNodeDisplayMeta(fb).name, enumerable: true, configurable: true },
    desc: { get: () => getWorldNodeDisplayMeta(fb).desc, enumerable: true, configurable: true },
  });
}




