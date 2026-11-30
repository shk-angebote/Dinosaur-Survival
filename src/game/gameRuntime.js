/* eslint-disable */
import {
  computeVolcanoAllianceBuffs,
  getVolcanoHeroBuffProfile,
  previewVolcanoSquadBuffs,
} from '../shared/volcanoBuffs';
import {
  MARKET_STAMINA_COOLDOWN_MS,
  MARKET_STAMINA_REWARD,
  DINO_HUNT_STAMINA_COST,
  STAMINA_REGEN_CAP,
  STAMINA_HARD_CAP,
  STAMINA_REGEN_BASE_MS,
  RESOURCE_LABELS,
  RESOURCE_COLORS,
  getResourceIconSVG,
  canAffordResources,
  payResourceCost,
  spendResourceStock,
  refundResourceStock,
  calcStaminaRegenIntervalMs,
  applyStaminaRegenTick,
  executeMarketStaminaClaim,
  calcWarehouseSafeCaps,
  calculateEconomyRates,
  getEmberStatus,
} from './staminaAndResources';
import {
  MAX_LEVEL,
  FREE_FINISH_SEC,
  BASE_BUILD_SECONDS,
  BONFIRE_ROTATION,
  getBonfireSecondReq,
  BUILDINGS,
  BUILDING_ORDER,
  BUILDING_EPIC_TIERS,
  getBuildingEpicTierInfo,
  createBuildingRegistry,
  calcPopMax,
  calcAssignedWorkersTotal,
  calcBuildingCost,
  calcBuildingDuration,
  evaluateVillageBuildingRequirements,
  completeActiveBuild,
} from './villageBuildings';
import {
  WORLD_TILE_SIZE,
  WORLD_GRID_COLS,
  WORLD_GRID_ROWS,
  WORLD_MAP_WIDTH,
  WORLD_MAP_HEIGHT,
  TILE_FREE,
  TILE_BLOCKED,
  TILE_OCCUPIED,
  WORLD_CAM_DEFAULT_ZOOM,
  WORLD_CAM_MAX_ZOOM,
  DEFAULT_HOME_TILE,
  STATIC_NODE_TILES,
  WORLD_NODES,
  DINO_SPECIES,
  WORLD_DINOS,
  WORLD_NODE_TEMPLATES,
  getDinoIconSVG,
  buildNodeMetadataForSpot,
  createInitialWorldNodes,
  createInitialWorldDinos,
  createInitialBestiary,
  getStaticWorldTileState,
  populateDenseWorldSpawns,
  initWorldStaticGrid,
  calcHomePos,
  getWorldTileState,
  findNearestFree2x2Client,
  getWorldNodeDef,
  getDinoSpecies,
  getWorldDinoDef,
  calcWorldMarchTravelSec,
  calcWorldGatherSpeedMult,
  calcGatherSquadSpeedMult,
  calcWorldGatherDurationSec,
  getDinoCombatPower,
  calcDeployedHeroIds,
  calcDeployedTroops,
  calcAvailableTroopCount,
  calcHuntSquadPower,
  calcGatherSquadPower,
  computeGatherCarryCapacity,
  generateDinoBattleLog,
  executePvpCasualtiesToMarch,
  formatCasualtyNote,
  resolvePlayerSettlementTarget,
  calcSettlementActionTravelSec,
} from './worldHuntAndCombat';
import heroRexarImg from '../assets/images/hero_rexar_portrait_1795947594048.jpg';
import heroAureliaImg from '../assets/images/hero_aurelia_portrait_1795947593952.jpg';
import heroTorvImg from '../assets/images/hero_torv_portrait_1795947595739.jpg';
import heroSeraImg from '../assets/images/hero_sera_portrait_1795947596183.jpg';
import heroMiraImg from '../assets/images/hero_mira_portrait_1795947597992.jpg';
import heroValkorImg from '../assets/images/hero_valkor_portrait_1795947597791.jpg';
import heroZaraImg from '../assets/images/hero_zara_portrait_1795960813354.jpg';
import heroBrakImg from '../assets/images/hero_brak_portrait_1795960813978.jpg';
import heroKragImg from '../assets/images/hero_krag_portrait_1795960814573.jpg';

// Extrahierte Spiel-Engine aus dem ursprünglichen Monolithen — sauber eingebunden in die React/TypeScript-Struktur.
let runtimeInitialized = false;
let runtimeHandle = {
  jumpToWorldTile() {},
  startAlliancePlacement() {},
  forceSave() {},
};

export function initGameRuntime(hooks = {}) {
  if (runtimeInitialized) return runtimeHandle;
  runtimeInitialized = true;

  const notifyReact = (snapshot) => {
    if (typeof hooks.onSnapshot === "function") {
      try {
        hooks.onSnapshot(snapshot);
      } catch {
        // ignore callback errors
      }
    }
  };


        /* =====================================================================
           1. KONFIGURATION, REGELN, GEBÄUDE, FORSCHUNG & EXPEDITIONEN
           ===================================================================== */
        const STORAGE_KEY = 'glut_und_basalt_save_v1';
        // Marschwarteschlangen nach Signalfeuer-Stufe (max. 5 Warteschlangen bei St. 21..25)
        const MARCH_QUEUE_UNLOCK_LEVELS = [1, 4, 9, 15, 21];

        // Zentrales BuildingRegistry-System: verwaltet Errichtungs-Voraussetzungen und UI-Sichtbarkeit aller Gebäude
        const BuildingRegistry = createBuildingRegistry(() => state);
        window.BuildingRegistry = BuildingRegistry;

        const TROOP_DEFS = {
          slinger: {
            id: 'slinger',
            name: 'Steinschleuderer',
            role: 'Fernkampf',
            batchSize: 15,
            batchPerLevel: 5,
            powerPerUnit: 14,
            durationSec: 28,
            cost: { meat: 18, wood: 14, stone: 12 }
          },
          clubman: {
            id: 'clubman',
            name: 'Keulenschwinger',
            role: 'Nahkampf',
            batchSize: 15,
            batchPerLevel: 5,
            powerPerUnit: 16,
            durationSec: 32,
            cost: { meat: 20, wood: 18, fur: 6 }
          },
          dinorider: {
            id: 'dinorider',
            name: 'Dinoreiter',
            role: 'Tank',
            batchSize: 10,
            batchPerLevel: 3,
            powerPerUnit: 42,
            durationSec: 50,
            cost: { meat: 34, wood: 22, stone: 16, fur: 14 }
          }
        };

        // 8 Soldaten-Stärke-Kategorien (Stufe 1 bis Stufe 8 je nach Lager-Stufe)
        const TROOP_TIER_DEFS = [
          {
            tier: 1,
            roman: 'I',
            title: 'Frischling',
            name: 'Stufe 1 · Kat. I (Frischling)',
            shortName: 'St. 1 (Kat. I)',
            reqBuildingLevel: 1,
            powerMult: 1.0,
            costMult: 1.0,
            color: '#a8a29e'
          },
          {
            tier: 2,
            roman: 'II',
            title: 'Stammeskrieger',
            name: 'Stufe 2 · Kat. II (Stammeskrieger)',
            shortName: 'St. 2 (Kat. II)',
            reqBuildingLevel: 2,
            powerMult: 1.35,
            costMult: 1.18,
            color: '#86efac'
          },
          {
            tier: 3,
            roman: 'III',
            title: 'Knochenbrecher',
            name: 'Stufe 3 · Kat. III (Knochenbrecher)',
            shortName: 'St. 3 (Kat. III)',
            reqBuildingLevel: 3,
            powerMult: 1.75,
            costMult: 1.38,
            color: '#4ade80'
          },
          {
            tier: 4,
            roman: 'IV',
            title: 'Basalt-Wächter',
            name: 'Stufe 4 · Kat. IV (Basalt-Wächter)',
            shortName: 'St. 4 (Kat. IV)',
            reqBuildingLevel: 4,
            powerMult: 2.25,
            costMult: 1.62,
            color: '#38bdf8'
          },
          {
            tier: 5,
            roman: 'V',
            title: 'Obsidian-Garde',
            name: 'Stufe 5 · Kat. V (Obsidian-Garde)',
            shortName: 'St. 5 (Kat. V)',
            reqBuildingLevel: 5,
            powerMult: 2.85,
            costMult: 1.9,
            color: '#818cf8'
          },
          {
            tier: 6,
            roman: 'VI',
            title: 'Glut-Veteran',
            name: 'Stufe 6 · Kat. VI (Glut-Veteran)',
            shortName: 'St. 6 (Kat. VI)',
            reqBuildingLevel: 6,
            powerMult: 3.6,
            costMult: 2.22,
            color: '#c084fc'
          },
          {
            tier: 7,
            roman: 'VII',
            title: 'Kaldera-Champion',
            name: 'Stufe 7 · Kat. VII (Kaldera-Champion)',
            shortName: 'St. 7 (Kat. VII)',
            reqBuildingLevel: 7,
            powerMult: 4.5,
            costMult: 2.6,
            color: '#fb923c'
          },
          {
            tier: 8,
            roman: 'VIII',
            title: 'Urzeit-Elite',
            name: 'Stufe 8 · Kat. VIII (Urzeit-Elite)',
            shortName: 'St. 8 (Kat. VIII)',
            reqBuildingLevel: 8,
            powerMult: 5.6,
            costMult: 3.05,
            color: '#fbbf24'
          }
        ];

        const TROOP_TIER_MAP = Object.fromEntries(TROOP_TIER_DEFS.map((t) => [t.tier, t]));

        function getMaxUnlockedTroopTier(bLvl) {
          const lvl = Math.max(0, Math.floor(Number(bLvl || 0)));
          if (lvl <= 1) return 1;
          return Math.max(1, Math.min(8, lvl));
        }

        function getTroopTierUnitPower(troopType, tier) {
          const def = TROOP_DEFS[troopType];
          const tDef = TROOP_TIER_MAP[Math.max(1, Math.min(8, Math.floor(Number(tier || 1))))];
          if (!def) return 10;
          return Math.max(1, Math.round(def.powerPerUnit * (tDef ? tDef.powerMult : 1)));
        }

        function createInitialTroopTiers(initialTroops) {
          const base = initialTroops || { slinger: 5, clubman: 5, dinorider: 2 };
          const out = {};
          for (const tk of ['slinger', 'clubman', 'dinorider']) {
            out[tk] = {
              1: Math.max(0, Math.floor(Number(base[tk] || 0))),
              2: 0,
              3: 0,
              4: 0,
              5: 0,
              6: 0,
              7: 0,
              8: 0
            };
          }
          return out;
        }

        const RARITY_META = {
          rare: { label: 'Selten', color: '#60a5fa', basePower: 140 },
          epic: { label: 'Episch', color: '#c084fc', basePower: 260 },
          legendary: { label: 'Legendär', color: '#facc15', basePower: 460 }
        };

        const HEROES_LIST = [
          {
            id: 'rexar',
            name: 'Rexar der Glutreiter',
            rarity: 'legendary',
            role: 'Tank',
            bonusType: 'wood_stone',
            baseBonusPct: 12,
            bonusLabel: (pct) => `+${pct} % Holz- & Stein-Ausbeute in der Siedlung`,
            lore: 'Bändigte einen gepanzerten Triceratops direkt am Rand der Zentralcaldera.'
          },
          {
            id: 'aurelia',
            name: 'Aurelia die Glutschamanin',
            rarity: 'legendary',
            role: 'Fernkampf',
            bonusType: 'fire_research',
            baseBonusPct: 14,
            bonusLabel: (pct) => `-${Math.round(pct * 0.7)} % Signalfeuer-Holz & +${pct} % Forschungstempo`,
            lore: 'Bewahrt die ältesten Obsidian-Runen und zähmt die Flammen im Sturm.'
          },
          {
            id: 'valkor',
            name: 'Valkor Mammutbrecher',
            rarity: 'epic',
            role: 'Tank',
            bonusType: 'stone',
            baseBonusPct: 14,
            bonusLabel: (pct) => `+${pct} % Steinbruch-Ertrag`,
            lore: 'Seine Basaltkeule spaltet Felsen so mühelos wie Knochen.'
          },
          {
            id: 'zara',
            name: 'Zara Raptorjägerin',
            rarity: 'epic',
            role: 'Fernkampf',
            bonusType: 'meat_fur',
            baseBonusPct: 14,
            bonusLabel: (pct) => `+${pct} % Fleisch- & Fell-Ausbeute`,
            lore: 'Kein Raubsaurier entgeht ihren Obsidian-Schleudergeschossen.'
          },
          {
            id: 'brak',
            name: 'Brak Holzspalter',
            rarity: 'epic',
            role: 'Nahkampf',
            bonusType: 'wood',
            baseBonusPct: 14,
            bonusLabel: (pct) => `+${pct} % Holzfäller-Ertrag`,
            lore: 'Führt die schwersten Axt-Trupps durch die verkohlten Aschewälder.'
          },
          {
            id: 'krag',
            name: 'Krag Felsenhauer',
            rarity: 'rare',
            role: 'Nahkampf',
            bonusType: 'stone',
            baseBonusPct: 9,
            bonusLabel: (pct) => `+${pct} % Steinbruch-Ertrag`,
            lore: 'Unermüdlicher Vorarbeiter der tiefen Basaltgruben.'
          },
          {
            id: 'mira',
            name: 'Mira Fährtenleserin',
            rarity: 'rare',
            role: 'Fernkampf',
            bonusType: 'march',
            baseBonusPct: 10,
            bonusLabel: (pct) => `+${pct} % schneller auf Weltkarte & Expeditionen`,
            lore: 'Kennt jeden Schleichweg zwischen den heißen Lavaschluchten.'
          },
          {
            id: 'torv',
            name: 'Torv Stammhüter',
            rarity: 'rare',
            role: 'Nahkampf',
            bonusType: 'wood',
            baseBonusPct: 9,
            bonusLabel: (pct) => `+${pct} % Holzfäller-Ertrag`,
            lore: 'Sorgt dafür, dass der Brennholz-Vorrat niemals abreißt.'
          },
          {
            id: 'sera',
            name: 'Sera Fellgerberin',
            rarity: 'rare',
            role: 'Tank',
            bonusType: 'fur',
            baseBonusPct: 12,
            bonusLabel: (pct) => `+${pct} % Fell-Ertrag der Jagdhütte`,
            lore: 'Verarbeitet dicke Urzeitfelle zu sturmfester Winterkleidung.'
          }
        ];

        const GEAR_ROLE_INFO = {
          melee: { key: 'melee', label: 'Nahkampf', cssClass: 'gear-role-melee' },
          tank: { key: 'tank', label: 'Tank', cssClass: 'gear-role-tank' },
          ranged: { key: 'ranged', label: 'Fernkampf', cssClass: 'gear-role-ranged' }
        };

        const GEAR_ROLE_FROM_LABEL = {
          Nahkampf: 'melee',
          Tank: 'tank',
          Fernkampf: 'ranged'
        };

        const GEAR_SLOTS = [
          { key: 'waffe', title: 'Waffe', short: 'W' },
          { key: 'ruestung', title: 'Rüstung', short: 'R' },
          { key: 'helm', title: 'Helm', short: 'H' },
          { key: 'amulett', title: 'Amulett', short: 'A' }
        ];

        const GEAR_NAMES = {
          melee: {
            waffe: 'Obsidian-Keule',
            ruestung: 'Knochenwams',
            helm: 'Schädelhaube',
            amulett: 'Reißzahn-Kette'
          },
          tank: {
            waffe: 'Hornstoß-Lanze',
            ruestung: 'Schildkrötenpanzer',
            helm: 'Triceratops-Krone',
            amulett: 'Felsbrocken-Totem'
          },
          ranged: {
            waffe: 'Binden-Schleuder',
            ruestung: 'Flugsaurier-Haut',
            helm: 'Späher-Kapuze',
            amulett: 'Bernstein-Linse'
          }
        };

        const GEAR_RARITIES = [
          { key: 'grey', label: 'Gewöhnlich', weight: 45, bonus: 100, xpValue: 15, color: '#a8a29e' },
          { key: 'green', label: 'Ungewöhnlich', weight: 30, bonus: 220, xpValue: 35, color: '#4ade80' },
          { key: 'blue', label: 'Selten', weight: 15, bonus: 420, xpValue: 70, color: '#60a5fa' },
          { key: 'purple', label: 'Episch', weight: 8, bonus: 750, xpValue: 140, color: '#c084fc' },
          { key: 'gold', label: 'Mythisch', weight: 2, bonus: 1300, xpValue: 280, color: '#facc15' }
        ];

        const GEAR_RARITY_MAP = Object.fromEntries(GEAR_RARITIES.map((r) => [r.key, r]));

        const MAX_SKILL_LEVEL = 6;

        // 6 Fähigkeiten pro Held (3x PvP mit PvP-Malerei + 3x Dinojagd & Wildnis mit PvE-Malerei)
        const HERO_SKILLS_MAP = {
          rexar: {
            pvp: [
              { id: 'rx_pvp1', name: 'Horn-Ansturm', desc: (lv) => `Zieht feindliche Angriffe auf sich und blockt ${20 + lv * 5}% Schaden.` },
              { id: 'rx_pvp2', name: 'Glutreiter-Panzer', desc: (lv) => `Erhöht Lebenspunkte aller verbündeten Dinoreiter um +${10 + lv * 4}%.` },
              { id: 'rx_pvp3', name: 'Konterklaue', desc: (lv) => `Reflektiert ${8 + lv * 3}% Nahkampfschaden zurück auf Angreifer.` }
            ],
            pve: [
              { id: 'rx_pve1', name: 'Rudel-Hohn', desc: (lv) => `Zwingt wilde Raubsaurier auf Rexar und senkt ihren Schaden um ${10 + lv * 4}%.` },
              { id: 'rx_pve2', name: 'Caldera-Bollwerk', desc: (lv) => `Erhöht Holz- & Stein-Ausbeute bei Wildnis-Funden um +${8 + lv * 4}%.` },
              { id: 'rx_pve3', name: 'Last-Packtier', desc: (lv) => `Erhöht die Truppen-Traglast auf Weltkarten-Märschen um +${10 + lv * 5}%.` }
            ]
          },
          aurelia: {
            pvp: [
              { id: 'au_pvp1', name: 'Vulkan-Salve', desc: (lv) => `Glühende Asche-Steine bombardieren hintere Reihen für ${180 + lv * 35}% Brandschaden.` },
              { id: 'au_pvp2', name: 'Präzisionsgesang', desc: (lv) => `Erhöht die Krit-Rate aller Steinschleuderer im Kampf um +${8 + lv * 3}%.` },
              { id: 'au_pvp3', name: 'Rauchvorhang', desc: (lv) => `Senkt die Treffsicherheit gegnerischer Fernkämpfer um ${7 + lv * 3}%.` }
            ],
            pve: [
              { id: 'au_pve1', name: 'Schwachstellen-Rune', desc: (lv) => `Fügt gepanzerten Boss-Dinos ${170 + lv * 35}% Extraschaden zu.` },
              { id: 'au_pve2', name: 'Flammen-Weisheit', desc: (lv) => `Verkürzt Expeditionen & Dinojagd-Vorbereitung um ${5 + lv * 2}%.` },
              { id: 'au_pve3', name: 'Rohstoff-Gabe', desc: (lv) => `Erhöht Ressourcenfunde beim Plündern in der Wildnis um +${8 + lv * 4}%.` }
            ]
          },
          valkor: {
            pvp: [
              { id: 'vk_pvp1', name: 'Hornwall', desc: (lv) => `Erzeugt einen Schild über ${15 + lv * 4}% Max-LP für verbündete Nahkämpfer.` },
              { id: 'vk_pvp2', name: 'Bollwerk-Front', desc: (lv) => `Verteidigung der gesamten Frontlinie steigt im PvP um +${8 + lv * 3}%.` },
              { id: 'vk_pvp3', name: 'Basalt-Erschütterung', desc: (lv) => `Senkt den gegnerischen Angriffswert für 3s um ${6 + lv * 3}%.` }
            ],
            pve: [
              { id: 'vk_pve1', name: 'Stampfer-Schutz', desc: (lv) => `Reduziert den Flächenschaden großer Raubsaurier um ${12 + lv * 4}%.` },
              { id: 'vk_pve2', name: 'Großwild-Spur', desc: (lv) => `Verursacht +${10 + lv * 4}% Schaden gegen gepanzerte Urzeit-Saurier.` },
              { id: 'vk_pve3', name: 'Schwere Fracht', desc: (lv) => `Erhöht die Steinbruch-Traglast auf Sammelzügen um +${10 + lv * 4}%.` }
            ]
          },
          zara: {
            pvp: [
              { id: 'zr_pvp1', name: 'Fokus-Schuss', desc: (lv) => `Fügt gegnerischen Kommandanten ${160 + lv * 30}% Schaden zu.` },
              { id: 'zr_pvp2', name: 'Schnellschuss', desc: (lv) => `Erhöht Fernkampf-Angriffstempo der Steinschleuderer um +${6 + lv * 3}%.` },
              { id: 'zr_pvp3', name: 'Ausweichrolle', desc: (lv) => `Chance von ${6 + lv * 2}%, feindlichen Treffern im PvP zu entgehen.` }
            ],
            pve: [
              { id: 'zr_pve1', name: 'Sturzflug-Kiesel', desc: (lv) => `Verursacht ${150 + lv * 28}% Schaden an flinken Raubsauriern.` },
              { id: 'zr_pve2', name: 'Nest-Plünderung', desc: (lv) => `Erhöht Fleisch- & Knochenbeute aus Dino-Nestern um +${10 + lv * 4}%.` },
              { id: 'zr_pve3', name: 'Rückzugs-Eile', desc: (lv) => `Sammel- und Jagdtrupps kehren ${6 + lv * 3}% schneller ins Lager zurück.` }
            ]
          },
          brak: {
            pvp: [
              { id: 'bk_pvp1', name: 'Erdbeben-Schwung', desc: (lv) => `Fügt feindlicher Infanterie ${190 + lv * 32}% Schaden zu und betäubt kurz.` },
              { id: 'bk_pvp2', name: 'Arena-Zorn', desc: (lv) => `Erhöht den Schaden beim Angriff auf fremde Lager um +${8 + lv * 4}%.` },
              { id: 'bk_pvp3', name: 'Stammes-Bollwerk', desc: (lv) => `Reduziert erlittenen Schaden bei eigener Dorf-Verteidigung um ${8 + lv * 3}%.` }
            ],
            pve: [
              { id: 'bk_pve1', name: 'Alpha-Brecher', desc: (lv) => `Unterbricht Sturmangriffe gigantischer Raubsaurier (+${12 + lv * 5}% DMG).` },
              { id: 'bk_pve2', name: 'Beute-Schlächter', desc: (lv) => `Erhöht Fleisch- & Holzbeute bei Wildnis-Expeditionen um +${10 + lv * 4}%.` },
              { id: 'bk_pve3', name: 'Aschepfad-Marsch', desc: (lv) => `Erhöht Marschtempo in der Aschewüste um +${6 + lv * 3}%.` }
            ]
          },
          krag: {
            pvp: [
              { id: 'kg_pvp1', name: 'Felsbrecher-Hieb', desc: (lv) => `Schmettert gegnerische Schilde für ${155 + lv * 26}% Schaden.` },
              { id: 'kg_pvp2', name: 'Eisenfaust', desc: (lv) => `Erhöht den Nahkampf-Angriff aller Keulenschwinger um +${5 + lv * 2}%.` },
              { id: 'kg_pvp3', name: 'Basalthaut', desc: (lv) => `Reduziert erlittenen Nahkampfschaden im PvP um ${5 + lv * 2}%.` }
            ],
            pve: [
              { id: 'kg_pve1', name: 'Knochen-Spalter', desc: (lv) => `Durchdringt harte Saurierpanzer für ${145 + lv * 24}% Schaden.` },
              { id: 'kg_pve2', name: 'Steinbruch-Ernte', desc: (lv) => `Erhöht das Sammeltempo an Basalt-Sammelstellen um +${8 + lv * 4}%.` },
              { id: 'kg_pve3', name: 'Geröll-Träger', desc: (lv) => `Erhöht die Stein-Transportkapazität auf Märschen um +${8 + lv * 4}%.` }
            ]
          },
          mira: {
            pvp: [
              { id: 'mr_pvp1', name: 'Ablenkungsstein', desc: (lv) => `Verlangsamt gegnerische Einheiten für 3s und verursacht ${135 + lv * 22}% Schaden.` },
              { id: 'mr_pvp2', name: 'Flinke Finger', desc: (lv) => `Erhöht die eigene Fernkampf-Schussrate um +${5 + lv * 2}%.` },
              { id: 'mr_pvp3', name: 'Schluchten-Deckung', desc: (lv) => `Reduziert erlittenen Fernkampfschaden um ${5 + lv * 2}%.` }
            ],
            pve: [
              { id: 'mr_pve1', name: 'Kiesel-Hagel', desc: (lv) => `Schwächt Asche-Wölfe und Raptorlinge für ${140 + lv * 24}% Schaden.` },
              { id: 'mr_pve2', name: 'Kundschafter-Spur', desc: (lv) => `Verkürzt Reisezeiten zu Dino-Höhlen und Sammelstellen um ${6 + lv * 3}%.` },
              { id: 'mr_pve3', name: 'Asche-Spurt', desc: (lv) => `Erhöht das allgemeine Sammeltempo auf der Weltkarte um +${8 + lv * 4}%.` }
            ]
          },
          torv: {
            pvp: [
              { id: 'tv_pvp1', name: 'Stumpfer Hieb', desc: (lv) => `Fügt einem Einzelfeind ${145 + lv * 24}% Nahkampfschaden zu.` },
              { id: 'tv_pvp2', name: 'Wächter-Mut', desc: (lv) => `Erhöht den Angriff verbündeter Nahkämpfer um +${5 + lv * 2}%.` },
              { id: 'tv_pvp3', name: 'Dickes Fell', desc: (lv) => `Erlittener Gesamtschaden sinkt im Kampf um ${4 + lv * 2}%.` }
            ],
            pve: [
              { id: 'tv_pve1', name: 'Stamm-Spalter', desc: (lv) => `Durchdringt dicke Baumriesen und Saurierknochen (+${10 + lv * 4}% DMG).` },
              { id: 'tv_pve2', name: 'Rodungs-Eifer', desc: (lv) => `Erhöht das Holz-Sammeltempo in der Wildnis um +${10 + lv * 4}%.` },
              { id: 'tv_pve3', name: 'Lastenbündel', desc: (lv) => `Erhöht die Holz-Transportkapazität aller Trupps um +${8 + lv * 4}%.` }
            ]
          },
          sera: {
            pvp: [
              { id: 'sr_pvp1', name: 'Kollision', desc: (lv) => `Stößt feindliche Nahkämpfer zurück und verursacht ${135 + lv * 22}% Schaden.` },
              { id: 'sr_pvp2', name: 'Zähigkeit', desc: (lv) => `Verteidigung steigt bei niedrigen LP um +${6 + lv * 3}%.` },
              { id: 'sr_pvp3', name: 'Rudel-Geist', desc: (lv) => `Erhöht Moral und Widerstand verbündeter Einheiten um +${5 + lv * 2}%.` }
            ],
            pve: [
              { id: 'sr_pve1', name: 'Echsen-Zähmung', desc: (lv) => `Besänftigt wilde Dinos und senkt erlittenen Wildnis-Schaden um ${8 + lv * 3}%.` },
              { id: 'sr_pve2', name: 'Packtier-Gespann', desc: (lv) => `Erhöht die Truppen-Traglast auf Sammelzügen um +${10 + lv * 4}%.` },
              { id: 'sr_pve3', name: 'Fell-Meisterin', desc: (lv) => `Erhöht Fleisch- & Fell-Ausbeute bei Jagdzügen um +${8 + lv * 4}%.` }
            ]
          }
        };

        const INVENTORY_ITEMS = [
          {
            id: 'gearChest',
            name: 'Ausrüstungskiste',
            category: 'gear',
            accent: '#f59e0b',
            desc: 'Enthält zufällige Klassen-Ausrüstung (Nahkampf, Tank oder Fernkampf) von Gewöhnlich bis Mythisch. Fundort: Wildnis & Heldenhöhle.',
            actionType: 'open_gear_chest'
          },
          {
            id: 'pvpPaint',
            name: 'PvP-Malerei',
            category: 'bones',
            accent: '#f87171',
            desc: 'Kriegsbemalung zum Aufwerten der 3 PvP-Fähigkeiten deiner Helden (bis Lv. 6). Fundort: Heldenhöhle & Wildnis.',
            actionType: 'goto_skills'
          },
          {
            id: 'pvePaint',
            name: 'PvE-Malerei',
            category: 'bones',
            accent: '#34d399',
            desc: 'Jagd- & Naturbemalung zum Aufwerten der 3 Dinojagd- & Wildnis-Fähigkeiten (bis Lv. 6). Fundort: Wildnis & Heldenhöhle.',
            actionType: 'goto_skills'
          },
          {
            id: 'bones',
            name: 'Urzeit-Knochen',
            category: 'bones',
            accent: '#e7e5e4',
            desc: 'Für Standard-Beschwörungen in der Heldenhöhle (Helden oder Ressourcen-Funde).',
            actionType: 'goto_cave'
          },
          {
            id: 'goldenBones',
            name: 'Goldene Knochen',
            category: 'bones',
            accent: '#facc15',
            desc: 'Für Goldene Beschwörungen in der Heldenhöhle mit Chance auf Legendäre Helden.',
            actionType: 'goto_cave'
          },
          {
            id: 'heroXp',
            name: 'Helden-XP',
            category: 'bones',
            accent: '#60a5fa',
            desc: 'Wird im Helden-Reiter eingesetzt, um deine Stammes-Helden im Level aufzuwerten.',
            actionType: 'goto_heroes'
          },
          {
            id: 'crateMeat',
            name: 'Fleisch-Vorratspaket',
            category: 'resources',
            accent: '#fb7185',
            resource: 'meat',
            amount: 120,
            desc: 'Gewährt beim Öffnen sofort +120 Fleisch für dein Lager.',
            actionType: 'open_crate'
          },
          {
            id: 'crateWood',
            name: 'Holz-Bündel',
            category: 'resources',
            accent: '#f59e0b',
            resource: 'wood',
            amount: 120,
            desc: 'Gewährt beim Öffnen sofort +120 Holz für Ausbau & Signalfeuer.',
            actionType: 'open_crate'
          },
          {
            id: 'crateStone',
            name: 'Basalt-Kiste',
            category: 'resources',
            accent: '#cbd5e1',
            resource: 'stone',
            amount: 100,
            desc: 'Gewährt beim Öffnen sofort +100 Stein für massive Bauten.',
            actionType: 'open_crate'
          },
          {
            id: 'crateFur',
            name: 'Fell-Ballen',
            category: 'resources',
            accent: '#d8b4fe',
            resource: 'fur',
            amount: 90,
            desc: 'Gewährt beim Öffnen sofort +90 Fell für Hütten & Ausrüstung.',
            actionType: 'open_crate'
          },
          {
            id: 'speedup5m',
            name: '5-Min.-Beschleuniger',
            category: 'boosts',
            accent: '#34d399',
            seconds: 300,
            desc: 'Verkürzt laufenden Bau, Forschung oder Truppen-Ausbildung um 5 Minuten.',
            actionType: 'speedup'
          },
          {
            id: 'speedup15m',
            name: '15-Min.-Beschleuniger',
            category: 'boosts',
            accent: '#2dd4bf',
            seconds: 900,
            desc: 'Verkürzt laufenden Bau, Forschung oder Truppen-Ausbildung um 15 Minuten.',
            actionType: 'speedup'
          },
          {
            id: 'teleportItem',
            name: 'Siedlungs-Teleport',
            category: 'boosts',
            accent: '#38bdf8',
            desc: 'Versetzt deine 2×2-Siedlung per Ghost-Vorschau auf ein freies Quadrat-Rasterfeld der Weltkarte.',
            actionType: 'teleport'
          },
          {
            id: 'shamanTotem',
            name: 'Schamanen-Totem',
            category: 'bones',
            accent: '#2dd4bf',
            desc: 'Aktives Ritual-Item: Direkt im Inventar oder am Friedhof einsetzbar, um gefallene Einheiten wiederzubeleben.',
            actionType: 'use_shaman_totem'
          },
          {
            id: 'amethystSmall',
            name: 'Splitter-Amethyst',
            category: 'other',
            accent: '#4ade80',
            xpValue: 10,
            desc: 'Gewährt +10 Ausrüstungs-XP beim Aufwerten der Ausrüstungs-Stufe (+XX). Fundort: Dinojagd & Wildnis.',
            actionType: 'goto_gear_enhance'
          },
          {
            id: 'amethystLarge',
            name: 'Urzeit-Amethyst',
            category: 'other',
            accent: '#c084fc',
            xpValue: 100,
            desc: 'Gewährt +100 Ausrüstungs-XP beim Aufwerten der Ausrüstungs-Stufe (+XX). Fundort: Dinojagd-Bosse & Event-Belohnungen.',
            actionType: 'goto_gear_enhance'
          },
          {
            id: 'dodoEssence',
            name: 'Riesen-Dodo-Runenstein',
            category: 'other',
            accent: '#a855f7',
            desc: 'Seltener Runenkristall für das Meister-Schmieden (Erhöht das Meisterschafts-Level Lv. deiner Ausrüstung). Quelle: Event „Riesen-Dodo-Jagd“.',
            actionType: 'goto_gear_mastery'
          },
          {
            id: 'vipToken100',
            name: 'VIP-Punkte-Token (100)',
            category: 'bonus',
            accent: '#facc15',
            vipPoints: 100,
            desc: 'Gewährt sofort +100 VIP-Punkte zur Erhöhung deiner Stammes-VIP-Stufe und dauerhaften Boni.',
            actionType: 'use_vip_token'
          },
          {
            id: 'vipToken500',
            name: 'Großes VIP-Token (500)',
            category: 'bonus',
            accent: '#f59e0b',
            vipPoints: 500,
            desc: 'Gewährt sofort +500 VIP-Punkte zur Erhöhung deiner Stammes-VIP-Stufe und dauerhaften Boni.',
            actionType: 'use_vip_token'
          }
        ];

        const VIP_LEVELS = [
          {
            level: 1,
            reqPoints: 0,
            title: 'Glut-Anwärter',
            resProdPct: 5,
            buildSpeedPct: 5,
            researchSpeedPct: 0,
            marchSpeedPct: 0,
            troopPowerPct: 0,
            freeFinishSec: 45,
            extraMarchSlot: 0
          },
          {
            level: 2,
            reqPoints: 1000,
            title: 'Basalt-Wächter',
            resProdPct: 10,
            buildSpeedPct: 10,
            researchSpeedPct: 5,
            marchSpeedPct: 5,
            troopPowerPct: 3,
            freeFinishSec: 60,
            extraMarchSlot: 0
          },
          {
            level: 3,
            reqPoints: 3500,
            title: 'Flammen-Hüter',
            resProdPct: 15,
            buildSpeedPct: 15,
            researchSpeedPct: 10,
            marchSpeedPct: 8,
            troopPowerPct: 6,
            freeFinishSec: 90,
            extraMarchSlot: 0
          },
          {
            level: 4,
            reqPoints: 8000,
            title: 'Obsidian-Kriegsherr',
            resProdPct: 20,
            buildSpeedPct: 20,
            researchSpeedPct: 15,
            marchSpeedPct: 12,
            troopPowerPct: 10,
            freeFinishSec: 120,
            extraMarchSlot: 0
          },
          {
            level: 5,
            reqPoints: 18000,
            title: 'Raptor-Gebieter',
            resProdPct: 26,
            buildSpeedPct: 25,
            researchSpeedPct: 20,
            marchSpeedPct: 16,
            troopPowerPct: 14,
            freeFinishSec: 180,
            extraMarchSlot: 0
          },
          {
            level: 6,
            reqPoints: 35000,
            title: 'Caldera-Fürst',
            resProdPct: 34,
            buildSpeedPct: 32,
            researchSpeedPct: 26,
            marchSpeedPct: 20,
            troopPowerPct: 19,
            freeFinishSec: 240,
            extraMarchSlot: 0
          },
          {
            level: 7,
            reqPoints: 65000,
            title: 'Ahnen-Champion',
            resProdPct: 42,
            buildSpeedPct: 40,
            researchSpeedPct: 34,
            marchSpeedPct: 25,
            troopPowerPct: 25,
            freeFinishSec: 300,
            extraMarchSlot: 0
          },
          {
            level: 8,
            reqPoints: 110000,
            title: 'Vulkan-Souverän',
            resProdPct: 52,
            buildSpeedPct: 48,
            researchSpeedPct: 42,
            marchSpeedPct: 32,
            troopPowerPct: 32,
            freeFinishSec: 420,
            extraMarchSlot: 1
          },
          {
            level: 9,
            reqPoints: 180000,
            title: 'Urzeit-Erzmonarch',
            resProdPct: 65,
            buildSpeedPct: 58,
            researchSpeedPct: 52,
            marchSpeedPct: 40,
            troopPowerPct: 40,
            freeFinishSec: 600,
            extraMarchSlot: 1
          },
          {
            level: 10,
            reqPoints: 300000,
            title: 'Mythischer Titanenkönig',
            resProdPct: 80,
            buildSpeedPct: 70,
            researchSpeedPct: 65,
            marchSpeedPct: 50,
            troopPowerPct: 50,
            freeFinishSec: 900,
            extraMarchSlot: 1
          }
        ];

        const FREE_BONE_COOLDOWN_MS = 600000; // Alle 10 Min. 1 Gratis-Knochen in der Heldenhöhle

        const RESEARCH_LIST = [
          {
            id: 'smoking',
            name: 'Räuchern',
            tier: 1,
            reqWorkshop: 1,
            reqTechs: [],
            effect: '-25 % Fleischverbrauch aller Dorfbewohner.',
            detail: 'Über glimmender Vulkan-Asche haltbar gemachtes Fleisch streckt die Vorräte dauerhaft um ein Viertel.',
            cost: { meat: 20, wood: 45, stone: 20 },
            duration: 40
          },
          {
            id: 'tanning',
            name: 'Fell-Gerben',
            tier: 1,
            reqWorkshop: 1,
            reqTechs: [],
            effect: 'Höhere Kälteresistenz: -50 % Moral- & Kältemalus bei sinkender Feuer-Glut.',
            detail: 'Dicht gegerbte Felle isolieren Hütten und Kleidung, sodass Kälteeinbrüche und schwache Glut den Stamm kaum noch schwächen.',
            cost: { wood: 40, fur: 35 },
            duration: 55
          },
          {
            id: 'flint',
            name: 'Feuerstein-Spitzen',
            tier: 2,
            reqWorkshop: 2,
            reqTechs: ['smoking'],
            effect: '+30 % Fleisch- und Fell-Ausbeute der Jäger.',
            detail: 'Scharf geschlagene Obsidian- und Feuersteinspitzen machen jede Jagd deutlich ergiebiger.',
            cost: { wood: 80, stone: 65, fur: 30 },
            duration: 210
          },
          {
            id: 'axes',
            name: 'Steinbeile',
            tier: 2,
            reqWorkshop: 2,
            reqTechs: [],
            effect: '+25 % Holzfäller-Effizienz.',
            detail: 'Schwere gebundene Basaltbeile beschleunigen das Fällen und Spalten von Brennholz.',
            cost: { wood: 90, stone: 70 },
            duration: 240
          },
          {
            id: 'wedges',
            name: 'Schlägel & Keile',
            tier: 3,
            reqWorkshop: 3,
            reqTechs: ['axes'],
            effect: '+25 % Steinbruch-Ertrag.',
            detail: 'Gezielte Keiltechnik sprengt große Basaltblöcke mit geringerem Kraftaufwand.',
            cost: { wood: 160, stone: 145, fur: 45 },
            duration: 960
          },
          {
            id: 'traps',
            name: 'Fallenbau',
            tier: 3,
            reqWorkshop: 3,
            reqTechs: ['flint'],
            effect: 'Passive Fleischproduktion auch mit 1 Arbeiter weniger im Slot (+1 passiver Jagd-Slot).',
            detail: 'Entlang der Wildwechsel gespannte Schlingen sichern stetigen Fleischertrag — selbst wenn Jäger abgezogen werden.',
            cost: { wood: 155, stone: 95, fur: 85 },
            duration: 1320
          },
          {
            id: 'nets',
            name: 'Schlingen & Netze',
            tier: 4,
            reqWorkshop: 4,
            reqTechs: ['traps', 'tanning'],
            effect: '-20 % Expeditionsdauer und halbiertes Verletzungsrisiko.',
            detail: 'Robuste Fangnetze schützen Späher vor schnellen Raubsauriern und beschleunigen das Bergen der Beute.',
            cost: { wood: 260, stone: 180, fur: 170 },
            duration: 4500
          }
        ];

        const EXPEDITIONS = [
          {
            id: 'amber_river',
            name: 'Bernstein-Flussbett',
            desc: 'Treibholz, glatte Flusssteine und verstreute Beute am Rand des Vulkantals.',
            reqScoutLevel: 1,
            scoutsNeeded: 1,
            duration: 90, // 1m 30s
            baseRisk: 0.12,
            riskLabel: 'Gering',
            speciesIds: ['compsognathus', 'velociraptor'],
            loot: { meat: [18, 30], wood: [45, 75], stone: [25, 45], fur: [8, 16] }
          },
          {
            id: 'raptor_nest',
            name: 'Raptor-Gelege',
            desc: 'Gefährliches Brutgebiet kleiner Raubsaurier mit reichen Fleisch- und Fellfunden.',
            reqScoutLevel: 2,
            scoutsNeeded: 2,
            duration: 360, // 6 Min.
            baseRisk: 0.26,
            riskLabel: 'Mittel',
            speciesIds: ['velociraptor', 'dilophosaurus'],
            loot: { meat: [75, 115], wood: [30, 55], stone: [25, 45], fur: [45, 72] }
          },
          {
            id: 'mammoth_grave',
            name: 'Mammut-Friedhof',
            desc: 'Aschebedecktes Knochenfeld voller dichter Felle, Stoßzähne und gewaltiger Vorräte.',
            reqScoutLevel: 3,
            scoutsNeeded: 3,
            duration: 1500, // 25 Min.
            baseRisk: 0.4,
            riskLabel: 'Hoch',
            speciesIds: ['stegosaurus', 'triceratops'],
            loot: { meat: [140, 210], wood: [80, 130], stone: [110, 175], fur: [120, 185] }
          },
          {
            id: 'obsidian_crater',
            name: 'Obsidian-Krater',
            desc: 'Glühende Basaltschlucht am Fuß des Vulkans mit massiven Stein- und Rohstoffvorkommen.',
            reqScoutLevel: 4,
            scoutsNeeded: 4,
            duration: 5400, // 1 Std. 30 Min.
            baseRisk: 0.52,
            riskLabel: 'Sehr hoch',
            speciesIds: ['ankylosaurus', 'spinosaurus', 'tyrannosaurus'],
            loot: { meat: [210, 310], wood: [240, 360], stone: [290, 440], fur: [180, 270] }
          }
        ];

        // RESOURCE_LABELS & RESOURCE_COLORS imported from ./staminaAndResources

        // WORLD_TILE_SIZE, WORLD_NODES, DINO_SPECIES, WORLD_DINOS & getDinoIconSVG imported from ./worldHuntAndCombat

        // getResourceIconSVG imported from ./staminaAndResources

        /* =====================================================================
           2. PROZEDURALER WEB-AUDIO-SYNTHESIZER (KEINE EXTERNEN DATEIEN)
           ===================================================================== */
        const SoundFX = {
          ctx: null,
          enabled: true,
          ensure() {
            if (!this.enabled) return null;
            if (!this.ctx) {
              const AC = window.AudioContext || window.webkitAudioContext;
              if (!AC) return null;
              this.ctx = new AC();
            }
            if (this.ctx.state === 'suspended') {
              this.ctx.resume().catch(() => {});
            }
            return this.ctx;
          },
          play(type) {
            const ctx = this.ensure();
            if (!ctx) return;
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);

            if (type === 'tap') {
              osc.type = 'triangle';
              osc.frequency.setValueAtTime(240, now);
              osc.frequency.exponentialRampToValueAtTime(160, now + 0.055);
              gain.gain.setValueAtTime(0.06, now);
              gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
              osc.start(now);
              osc.stop(now + 0.065);
            } else if (type === 'build') {
              osc.type = 'sine';
              osc.frequency.setValueAtTime(190, now);
              osc.frequency.exponentialRampToValueAtTime(340, now + 0.14);
              gain.gain.setValueAtTime(0.09, now);
              gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
              osc.start(now);
              osc.stop(now + 0.17);
            } else if (type === 'complete') {
              [330, 440, 554].forEach((freq, i) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'triangle';
                o.connect(g);
                g.connect(ctx.destination);
                o.frequency.setValueAtTime(freq, now + i * 0.075);
                g.gain.setValueAtTime(0.07, now + i * 0.075);
                g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.22);
                o.start(now + i * 0.075);
                o.stop(now + i * 0.075 + 0.24);
              });
            } else if (type === 'horn') {
              osc.type = 'sawtooth';
              osc.frequency.setValueAtTime(146, now);
              osc.frequency.linearRampToValueAtTime(196, now + 0.28);
              gain.gain.setValueAtTime(0.045, now);
              gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
              osc.start(now);
              osc.stop(now + 0.44);
            } else if (type === 'stoke') {
              osc.type = 'sine';
              osc.frequency.setValueAtTime(130, now);
              osc.frequency.exponentialRampToValueAtTime(260, now + 0.12);
              gain.gain.setValueAtTime(0.08, now);
              gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
              osc.start(now);
              osc.stop(now + 0.2);
            } else if (type === 'error') {
              osc.type = 'square';
              osc.frequency.setValueAtTime(150, now);
              osc.frequency.setValueAtTime(115, now + 0.07);
              gain.gain.setValueAtTime(0.04, now);
              gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
              osc.start(now);
              osc.stop(now + 0.15);
            } else if (type === 'hit') {
              osc.type = 'triangle';
              osc.frequency.setValueAtTime(210, now);
              osc.frequency.exponentialRampToValueAtTime(72, now + 0.09);
              gain.gain.setValueAtTime(0.09, now);
              gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
              osc.start(now);
              osc.stop(now + 0.11);
            } else if (type === 'crit') {
              osc.type = 'sawtooth';
              osc.frequency.setValueAtTime(340, now);
              osc.frequency.exponentialRampToValueAtTime(590, now + 0.08);
              osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
              gain.gain.setValueAtTime(0.075, now);
              gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
              osc.start(now);
              osc.stop(now + 0.19);
            } else if (type === 'roar') {
              osc.type = 'sawtooth';
              osc.frequency.setValueAtTime(128, now);
              osc.frequency.exponentialRampToValueAtTime(64, now + 0.24);
              gain.gain.setValueAtTime(0.065, now);
              gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
              osc.start(now);
              osc.stop(now + 0.28);
            } else if (type === 'victory') {
              [293, 370, 440, 587].forEach((freq, i) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'triangle';
                o.connect(g);
                g.connect(ctx.destination);
                o.frequency.setValueAtTime(freq, now + i * 0.085);
                g.gain.setValueAtTime(0.075, now + i * 0.085);
                g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.28);
                o.start(now + i * 0.085);
                o.stop(now + i * 0.085 + 0.3);
              });
            } else if (type === 'defeat') {
              [220, 185, 146].forEach((freq, i) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'sawtooth';
                o.connect(g);
                g.connect(ctx.destination);
                o.frequency.setValueAtTime(freq, now + i * 0.12);
                g.gain.setValueAtTime(0.045, now + i * 0.12);
                g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.25);
                o.start(now + i * 0.12);
                o.stop(now + i * 0.12 + 0.27);
              });
            }
          }
        };

        /* =====================================================================
           3. SPIELZUSTAND & LOCALSTORAGE PERSISTENZ
           ===================================================================== */
        function createEmptyEquipped() {
          return { waffe: null, ruestung: null, helm: null, amulett: null };
        }

        function createInitialHeroSkills() {
          return { pvp: [1, 1, 1], pve: [1, 1, 1] };
        }

        function createInitialHeroes() {
          const map = {};
          for (const h of HEROES_LIST) {
            map[h.id] = {
              unlocked: false,
              level: 1,
              stars: 1,
              starTier: 0,
              shards: 0,
              equipped: createEmptyEquipped(),
              skills: createInitialHeroSkills()
            };
          }
          // Starter-Helden (1 pro Klasse: Nahkampf, Tank, Fernkampf) damit Klassen-Ausrüstung & Fähigkeiten direkt erlebbar sind
          map.torv.unlocked = true;
          map.sera.unlocked = true;
          map.mira.unlocked = true;
          return map;
        }

        function createInitialEquipmentBag() {
          return [
            {
              id: 'gear_init_1',
              slot: 'waffe',
              role: 'melee',
              name: 'Obsidian-Keule (Ungewöhnlich)',
              rarity: 'green',
              enhanceLevel: 0,
              enhanceXp: 0,
              masteryLevel: 0,
              bonus: 220,
              stat: '+220 ATK'
            },
            {
              id: 'gear_init_2',
              slot: 'ruestung',
              role: 'melee',
              name: 'Knochenwams (Selten)',
              rarity: 'blue',
              enhanceLevel: 0,
              enhanceXp: 0,
              masteryLevel: 0,
              bonus: 420,
              stat: '+420 DEF/LP'
            },
            {
              id: 'gear_init_3',
              slot: 'waffe',
              role: 'tank',
              name: 'Hornstoß-Lanze (Episch)',
              rarity: 'purple',
              enhanceLevel: 0,
              enhanceXp: 0,
              masteryLevel: 0,
              bonus: 750,
              stat: '+750 DEF/LP'
            },
            {
              id: 'gear_init_4',
              slot: 'waffe',
              role: 'ranged',
              name: 'Flugsehnen-Schleuder (Mythisch)',
              rarity: 'gold',
              enhanceLevel: 0,
              enhanceXp: 0,
              masteryLevel: 0,
              bonus: 1300,
              stat: '+1300 ATK'
            },
            {
              id: 'gear_init_5',
              slot: 'amulett',
              role: 'ranged',
              name: 'Bernstein-Linse (Mythisch)',
              rarity: 'gold',
              enhanceLevel: 0,
              enhanceXp: 0,
              masteryLevel: 0,
              bonus: 1300,
              stat: '+1300 ATK'
            },
            {
              id: 'gear_init_6',
              slot: 'helm',
              role: 'tank',
              name: 'Triceratops-Krone (Mythisch)',
              rarity: 'gold',
              enhanceLevel: 0,
              enhanceXp: 0,
              masteryLevel: 0,
              bonus: 1300,
              stat: '+1300 DEF/LP'
            }
          ];
        }

        function createInitialInventory() {
          return {
            gearChest: 3,
            pvpPaint: 18,
            pvePaint: 22,
            bones: 5,
            goldenBones: 2,
            heroXp: 300,
            crateMeat: 1,
            crateWood: 1,
            crateStone: 1,
            crateFur: 0,
            speedup5m: 2,
            speedup15m: 0,
            teleportItem: 3,
            shamanTotem: 2,
            amethystSmall: 35,
            amethystLarge: 12,
            dodoEssence: 40,
            vipToken100: 3,
            vipToken500: 1
          };
        }

        function createInitialState() {
          const now = Date.now();
          return {
            version: 2,
            started: false,
            soundEnabled: true,
            lastTick: now,
            resources: {
              meat: 140,
              wood: 200,
              stone: 110,
              fur: 70
            },
            sapphires: 120,
            vipPoints: 0,
            vipDailyClaimDate: null,
            ember: 92,
            fireMode: 'normal',      // 'normal' | 'overheat' (dauerhaft gespeichert)
            morale: 100,
            pop: {
              total: 5,
              growthProgress: 0,
              injured: 0,
              injuryHealsAt: 0
            },
            buildings: {
              bonfire: { level: 1, workers: 1 },
              lumber: { level: 0, workers: 0 },
              quarry: { level: 0, workers: 0 },
              hunter: { level: 0, workers: 0 },
              hut: { level: 0, workers: 0 },
              slinger: { level: 0, workers: 0 },
              clubman: { level: 0, workers: 0 },
              dinorider: { level: 0, workers: 0 },
              hero_cave: { level: 0, workers: 0 },
              workshop: { level: 0, workers: 0 },
              scout: { level: 0, workers: 0 },
              infirmary: { level: 0, workers: 0 },
              graveyard: { level: 0, workers: 0 },
              marketplace: { level: 0, workers: 0 },
              warehouse: { level: 0, workers: 0 }
            },
            troops: {
              slinger: 5,
              clubman: 5,
              dinorider: 2
            },
            troopTiers: createInitialTroopTiers({ slinger: 5, clubman: 5, dinorider: 2 }),
            injuredTroops: {
              slinger: 0,
              clubman: 0,
              dinorider: 0
            },
            volcanoInjuredTroops: {
              slinger: 0,
              clubman: 0,
              dinorider: 0
            },
            fallenTroops: {
              slinger: 0,
              clubman: 0,
              dinorider: 0
            },
            inRallyTroops: {},       // { [rallyId]: { slinger, clubman, dinorider } }
            activeBuild: null,       // { buildingId, targetLevel, startedAt, endsAt }
            activeResearch: null,    // { techId, startedAt, endsAt }
            activeTrainings: {       // Parallel-Ausbildung für alle 3 Truppentypen gleichzeitig
              slinger: null,
              clubman: null,
              dinorider: null
            },
            activeHealing: null,     // { troops, totalCount, startedAt, endsAt }
            completedTechs: [],
            activeExpeditions: [],   // [{ id, targetId, scouts, startedAt, endsAt, completed, loot, injured }]
            worldNodes: createInitialWorldNodes(),
            worldDinos: createInitialWorldDinos(),
            bestiary: createInitialBestiary(),
            huntLogs: [],            // [{ id, timestamp, speciesId, dinoLevel, victory, rounds, ... }]
            worldMarches: [],        // [{ id, kind: 'gather'|'hunt'|'volcano', ... }]
            volcanoGarrison: {
              active: false,
              cycleNumber: 1,
              since: null,
              heroIds: [],
              heroNames: [],
              troops: { slinger: 0, clubman: 0, dinorider: 0 },
              squadPower: 0
            },
            processedVolcanoBattleIds: [],
            worldGrid1200: true,
            homeTile: { ...DEFAULT_HOME_TILE },
            heroes: createInitialHeroes(),
            equipmentBag: createInitialEquipmentBag(),
            inventory: createInitialInventory(),
            heroCaveFreeAt: 0,
            stamina: 120,
            staminaRegenAt: now,
            marketClaimAt: 0,
            dailyLogin: {
              lastClaimDate: null,
              streak: 0,
              totalClaimedDays: 0
            },
            weather: {
              phase: 'calm',         // 'calm' | 'warning' | 'storm'
              type: 'cold',          // 'cold' | 'ash'
              phaseEndsAt: now + 150000
            }
          };
        }

        populateDenseWorldSpawns();
        initWorldStaticGrid();

        function getHomePos() {
          return calcHomePos(state);
        }

        // Gemeinsamer Multiplayer-Weltzustand (aus Node.js WebSocket-Server + Cloud Firestore)
        const mpWorld = {
          session: null,
          settlements: [],
          marches: [],
          nodeOccupants: [],
          dynamicSpawns: [],
          volcano: null,
          alliances: [],
          allianceNodes: [],
          chat: [],
          onlinePlayers: 1,
          chatOpen: false,
          unreadChat: 0,
          lastSeenChatId: null
        };

        // Client-seitige Validierung für alle 4 Kacheln des 2x2-Siedlungs-Blocks (inkl. fremder Spielerdörfer)
        function validateGhost2x2(anchorX, anchorY) {
          const cells = [];
          let valid = true;
          let blockedReason = '';
          const ownUid = mpWorld.session ? mpWorld.session.uid : null;

          for (let dy = 0; dy < 2; dy++) {
            for (let dx = 0; dx < 2; dx++) {
              const tx = anchorX + dx;
              const ty = anchorY + dy;
              let st = getWorldTileState(tx, ty);
              let otherOwner = null;
              if (st === TILE_FREE && Array.isArray(mpWorld.settlements)) {
                for (const s of mpWorld.settlements) {
                  if (ownUid && s.uid === ownUid) continue;
                  if (tx >= s.tileX && tx <= s.tileX + 1 && ty >= s.tileY && ty <= s.tileY + 1) {
                    st = TILE_OCCUPIED;
                    otherOwner = s.tribeName || 'Fremdstamm';
                    break;
                  }
                }
              }
              const isFree = st === TILE_FREE;
              if (!isFree) {
                valid = false;
                if (!blockedReason) {
                  blockedReason = otherOwner
                    ? `Belegt durch ${otherOwner}`
                    : st === TILE_BLOCKED
                    ? 'Hindernis (Vulkan / Höhle / Klippe)'
                    : 'Belegt (Sammelstelle / Fremdlager)';
                }
              }
              cells.push({ x: tx, y: ty, state: st, free: isFree });
            }
          }

          return { valid, cells, reason: blockedReason };
        }

        let state = createInitialState();
        let activeTab = 'village';
        let openSheet = null; // { type: 'building' | 'research' | 'worldNode' | 'ownSettlement', id: string, subTab?: string }
        let lastWoodEmptyWarned = false;
        let heroFilter = 'all';
        let heroSubTab = 'heroes'; // 'heroes' | 'stats' | 'skills' | 'gear' | 'battles'
        let battleLogFilter = 'all'; // 'all' | 'victory' | 'defeat'
        let selectedGearHeroId = 'torv';
        let heroDetailLoreOpen = false;
        let selectedGearSlotFilter = null; // null | 'helm' | 'ruestung' | 'waffe' | 'amulett'
        let gearBagShowAll = false;
        let lastGearDrops = [];
        let invFilter = 'gear'; // 'resources' | 'boosts' | 'bonus' | 'gear' | 'other'
        let selectedRucksackKey = null;
        let rucksackSummaryOpen = false;
        // Modal-Status für das 3-teilige Ausrüstungs-System (Bild 1: Details, Bild 2: Meister-Schmieden/Level, Bild 3: Aufwertungs-Stufe mit Amethysten)
        let gearModalState = {
          open: false,
          mode: 'details', // 'details' | 'mastery' | 'enhance'
          entryKey: null,  // 'eq:heroId:slotKey' | 'bag:itemId'
          swapDrawerOpen: false,
          goldPickerOpen: false,
          selectedGoldIds: [],
          queuedSmallAmethyst: 0,
          queuedLargeAmethyst: 0,
          queuedFodderIds: []
        };
        let lastSummonResults = [];
        let wildernessSubTab = 'expeditions'; // 'expeditions' | 'bestiary'
        let bestiaryFilter = 'all'; // 'all' | 'discovered' | 'hunted'
        let huntDraft = {
          dinoId: null,
          heroIds: [],
          troops: { slinger: 0, clubman: 0, dinorider: 0 }
        };
        let gatherDraft = {
          nodeId: null,
          heroIds: [],
          troops: { slinger: 0, clubman: 0, dinorider: 0 }
        };
        let volcanoDraft = {
          heroIds: [],
          troops: { slinger: 0, clubman: 0, dinorider: 0 }
        };
        const battleAnimState = {
          active: false,
          battleId: null,
          speed: 1,
          timers: [],
          finished: false
        };
        let battleBannerTimer = null;

        // Kamera-Zustand für die zoom- und verschiebbare 1200×1200-Weltkarte
        const worldCam = {
          cx: DEFAULT_HOME_TILE.x + 1,
          cy: DEFAULT_HOME_TILE.y + 1,
          zoom: WORLD_CAM_DEFAULT_ZOOM,
          targetCx: DEFAULT_HOME_TILE.x + 1,
          targetCy: DEFAULT_HOME_TILE.y + 1,
          targetZoom: WORLD_CAM_DEFAULT_ZOOM,
          initialized: false,
          dragging: false,
          moved: false,
          pointerId: null,
          startX: 0,
          startY: 0,
          originCx: DEFAULT_HOME_TILE.x + 1,
          originCy: DEFAULT_HOME_TILE.y + 1,
          activePointers: new Map(),
          pinchActive: false,
          pinchStartDist: 0,
          pinchStartZoom: WORLD_CAM_DEFAULT_ZOOM,
          pinchWorldX: DEFAULT_HOME_TILE.x + 1,
          pinchWorldY: DEFAULT_HOME_TILE.y + 1,
          rafId: 0,
          lastFrameTs: 0
        };

        // Zustand der 2x2 Ghost-Teleport-Vorschau
        const teleportGhost = {
          active: false,
          anchorX: DEFAULT_HOME_TILE.x + 2,
          anchorY: DEFAULT_HOME_TILE.y,
          valid: true,
          validation: null,
          dragging: false,
          pointerId: null,
          offsetTileX: 0,
          offsetTileY: 0
        };

        // Zustand der 15x15 Allianz-Bauvorschau (Allianz-Hauptstützpunkt & Allianz-Totempfahl)
        const ALLIANCE_FIELD_SIZE = 15;
        const ALLIANCE_FIELD_HALF = 7;
        const ALLIANCE_STRUCT_MIN_SPACING = 3;
        const allianceBuildGhost = {
          active: false,
          kind: 'hq', // 'hq' | 'totem'
          cx: DEFAULT_HOME_TILE.x + 10,
          cy: DEFAULT_HOME_TILE.y,
          valid: false,
          validation: null,
          dragging: false,
          pointerId: null,
          offsetTileX: 0,
          offsetTileY: 0,
          submitting: false
        };

        function getMyAllianceLive() {
          if (window.DinoMultiplayer && typeof window.DinoMultiplayer.getWorldData === 'function') {
            const wd = window.DinoMultiplayer.getWorldData();
            if (wd && wd.myAlliance) return wd.myAlliance;
          }
          return null;
        }

        function validateAlliancePlacement(kind, cx, cy) {
          const tx = Math.round(Number(cx) || 0);
          const ty = Math.round(Number(cy) || 0);
          const myAli = getMyAllianceLive();
          if (!myAli) {
            return { valid: false, reason: 'Du bist in keiner Allianz.', capturedNodes: [], newlyCaptured: 0 };
          }
          const inBounds =
            tx >= ALLIANCE_FIELD_HALF + 1 &&
            tx <= WORLD_GRID_COLS - ALLIANCE_FIELD_HALF - 2 &&
            ty >= ALLIANCE_FIELD_HALF + 1 &&
            ty <= WORLD_GRID_ROWS - ALLIANCE_FIELD_HALF - 2;
          let valid = true;
          let reason = '';

          if (!inBounds) {
            valid = false;
            reason = 'Zu nah am Kartenrand (15×15 Feld)';
          } else {
            const tileSt = getWorldTileState(tx, ty);
            if (tileSt !== TILE_FREE) {
              valid = false;
              reason =
                tileSt === TILE_BLOCKED
                  ? 'Hindernis (Vulkan / Höhle / Klippe)'
                  : 'Kachel durch Sammelstelle oder Lager belegt';
            }
          }

          // Prüfe 2×2-Fußabdruck aller Siedlungen
          if (valid) {
            const home = getHomePos();
            if (tx >= home.tileX && tx <= home.tileX + 1 && ty >= home.tileY && ty <= home.tileY + 1) {
              valid = false;
              reason = 'Auf eigener Siedlung nicht baubar';
            }
          }
          if (valid && Array.isArray(mpWorld.settlements)) {
            for (const s of mpWorld.settlements) {
              if (tx >= s.tileX && tx <= s.tileX + 1 && ty >= s.tileY && ty <= s.tileY + 1) {
                valid = false;
                reason = `Belegt durch ${s.tribeName || 'Spielerstamm'}`;
                break;
              }
            }
          }

          // Prüfe Mindestabstand (3 Kacheln) zu bestehenden HQs und Totempfählen aller Allianzen
          if (valid) {
            for (const ali of mpWorld.alliances || []) {
              if (ali.hq) {
                if (Math.max(Math.abs(tx - ali.hq.tileX), Math.abs(ty - ali.hq.tileY)) < ALLIANCE_STRUCT_MIN_SPACING) {
                  valid = false;
                  reason = `Zu nah an [${ali.tag}] HQ (min. ${ALLIANCE_STRUCT_MIN_SPACING} Kacheln)`;
                  break;
                }
              }
              for (const t of ali.totems || []) {
                if (Math.max(Math.abs(tx - t.tileX), Math.abs(ty - t.tileY)) < ALLIANCE_STRUCT_MIN_SPACING) {
                  valid = false;
                  reason = `Zu nah an [${ali.tag}] Totempfahl (min. ${ALLIANCE_STRUCT_MIN_SPACING} Kacheln)`;
                  break;
                }
              }
              if (!valid) break;
            }
          }

          // Für Totempfähle: muss nahtlos an HQ oder bestehenden eigenen Totempfahl anschließen (Chebyshev <= 15)
          if (valid && kind === 'totem') {
            if (!myAli.hq) {
              valid = false;
              reason = 'Zuerst Allianz-Hauptstützpunkt errichten';
            } else {
              const anchors = [myAli.hq, ...(myAli.totems || [])];
              const connected = anchors.some(
                (a) => Math.max(Math.abs(tx - a.tileX), Math.abs(ty - a.tileY)) <= ALLIANCE_FIELD_SIZE
              );
              if (!connected) {
                valid = false;
                reason = 'Muss an HQ oder bestehenden Totempfahl (max. 15 Kacheln) anschließen';
              }
            }
          }

          // Ermittle alle Allianz-Sammelstellen innerhalb des 15×15-Gebietsfelds [tx-7..tx+7] × [ty-7..ty+7]
          const capturedNodes = [];
          let newlyCaptured = 0;
          for (const an of mpWorld.allianceNodes || []) {
            if (Math.abs(an.tileX - tx) <= ALLIANCE_FIELD_HALF && Math.abs(an.tileY - ty) <= ALLIANCE_FIELD_HALF) {
              capturedNodes.push(an);
              if (an.ownerAllianceId !== myAli.allianceId) {
                newlyCaptured += 1;
              }
            }
          }

          return { valid, reason, capturedNodes, newlyCaptured };
        }

        function isOverheatMode() {
          return state.fireMode === 'overheat';
        }

        function isShellMounted() {
          return Boolean(document.getElementById('appShell') && document.getElementById('hud-meat'));
        }

        function saveState(options = null) {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
          } catch (e) {
            // Ignoriere Quota-Fehler still
          }
          const localOnly = Boolean(options && options.localOnly);
          if (!localOnly && window.DinoMultiplayer) {
            window.DinoMultiplayer.saveToCloud(state, false);
          }
        }

        function loadState() {
          try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object' || !parsed.buildings) return null;
            const fresh = createInitialState();
            const merged = {
              ...fresh,
              ...parsed,
              resources: { ...fresh.resources, ...(parsed.resources || {}) },
              sapphires: Number.isFinite(Number(parsed.sapphires))
                ? Math.max(0, Math.floor(Number(parsed.sapphires)))
                : fresh.sapphires,
              pop: { ...fresh.pop, ...(parsed.pop || {}) },
              weather: { ...fresh.weather, ...(parsed.weather || {}) },
              troops: { ...fresh.troops, ...(parsed.troops || {}) },
              troopTiers:
                parsed.troopTiers && typeof parsed.troopTiers === 'object'
                  ? parsed.troopTiers
                  : createInitialTroopTiers({ ...fresh.troops, ...(parsed.troops || {}) }),
              injuredTroops: { ...fresh.injuredTroops, ...(parsed.injuredTroops || {}) },
              volcanoInjuredTroops: { ...fresh.volcanoInjuredTroops, ...(parsed.volcanoInjuredTroops || {}) },
              fallenTroops: { ...fresh.fallenTroops, ...(parsed.fallenTroops || {}) },
              inRallyTroops:
                parsed.inRallyTroops && typeof parsed.inRallyTroops === 'object'
                  ? { ...parsed.inRallyTroops }
                  : {},
              activeTrainings: (() => {
                const slots = { slinger: null, clubman: null, dinorider: null };
                if (parsed.activeTrainings && typeof parsed.activeTrainings === 'object') {
                  for (const tk of ['slinger', 'clubman', 'dinorider']) {
                    const job = parsed.activeTrainings[tk];
                    if (job && typeof job === 'object' && job.troopType === tk && Number(job.count) > 0) {
                      slots[tk] = job;
                    }
                  }
                }
                if (parsed.activeTraining && typeof parsed.activeTraining === 'object') {
                  const legacyTk = parsed.activeTraining.troopType;
                  if (legacyTk && legacyTk in slots && !slots[legacyTk] && Number(parsed.activeTraining.count) > 0) {
                    slots[legacyTk] = parsed.activeTraining;
                  }
                }
                return slots;
              })(),
              activeTraining: null,
              activeHealing: parsed.activeHealing && typeof parsed.activeHealing === 'object' ? parsed.activeHealing : null,
              volcanoGarrison:
                parsed.volcanoGarrison && typeof parsed.volcanoGarrison === 'object'
                  ? {
                      active: Boolean(parsed.volcanoGarrison.active),
                      cycleNumber: Math.max(1, Math.floor(Number(parsed.volcanoGarrison.cycleNumber || 1))),
                      since: parsed.volcanoGarrison.since ? Number(parsed.volcanoGarrison.since) : null,
                      heroIds: Array.isArray(parsed.volcanoGarrison.heroIds) ? parsed.volcanoGarrison.heroIds.slice(0, 3) : [],
                      heroNames: Array.isArray(parsed.volcanoGarrison.heroNames) ? parsed.volcanoGarrison.heroNames.slice(0, 3) : [],
                      troops: {
                        slinger: Math.max(0, Math.floor(Number(parsed.volcanoGarrison.troops?.slinger || 0))),
                        clubman: Math.max(0, Math.floor(Number(parsed.volcanoGarrison.troops?.clubman || 0))),
                        dinorider: Math.max(0, Math.floor(Number(parsed.volcanoGarrison.troops?.dinorider || 0)))
                      },
                      squadPower: Math.max(0, Math.round(Number(parsed.volcanoGarrison.squadPower || 0)))
                    }
                  : { ...fresh.volcanoGarrison },
              processedVolcanoBattleIds: Array.isArray(parsed.processedVolcanoBattleIds)
                ? parsed.processedVolcanoBattleIds.slice(-40)
                : [],
              stamina: Number.isFinite(Number(parsed.stamina)) ? Math.max(0, Math.min(STAMINA_HARD_CAP, Math.floor(Number(parsed.stamina)))) : fresh.stamina,
              staminaRegenAt: Number(parsed.staminaRegenAt || Date.now()),
              marketClaimAt: Number(parsed.marketClaimAt || 0),
              dailyLogin:
                parsed.dailyLogin && typeof parsed.dailyLogin === 'object'
                  ? {
                      lastClaimDate:
                        typeof parsed.dailyLogin.lastClaimDate === 'string'
                          ? parsed.dailyLogin.lastClaimDate
                          : null,
                      streak: Math.max(0, Math.floor(Number(parsed.dailyLogin.streak || 0))),
                      totalClaimedDays: Math.max(0, Math.floor(Number(parsed.dailyLogin.totalClaimedDays || 0)))
                    }
                  : { ...fresh.dailyLogin },
              vipPoints: Math.max(0, Math.floor(Number(parsed.vipPoints || 0))),
              vipDailyClaimDate: typeof parsed.vipDailyClaimDate === 'string' ? parsed.vipDailyClaimDate : null,
              inventory: { ...fresh.inventory, ...(parsed.inventory || {}) },
              homeTile: (() => {
                if (parsed.homeTile && typeof parsed.homeTile.x === 'number' && typeof parsed.homeTile.y === 'number') {
                  const rx = Math.floor(parsed.homeTile.x);
                  const ry = Math.floor(parsed.homeTile.y);
                  // Einmalige Migration alter 48×27-Spielstände proportional auf das neue 1200×1200-Raster
                  if (!parsed.worldGrid1200 && rx >= 0 && rx <= 47 && ry >= 0 && ry <= 26) {
                    const mappedX = Math.round(((rx + 1) / 48) * WORLD_GRID_COLS) - 1;
                    const mappedY = Math.round(((ry + 1) / 27) * WORLD_GRID_ROWS) - 1;
                    return findNearestFree2x2Client(mappedX, mappedY);
                  }
                  return {
                    x: Math.max(0, Math.min(WORLD_GRID_COLS - 2, rx)),
                    y: Math.max(0, Math.min(WORLD_GRID_ROWS - 2, ry))
                  };
                }
                return { ...DEFAULT_HOME_TILE };
              })(),
              worldGrid1200: true,
              buildings: { ...fresh.buildings },
              heroes: createInitialHeroes(),
              equipmentBag: Array.isArray(parsed.equipmentBag) ? parsed.equipmentBag : createInitialEquipmentBag(),
              worldNodes: createInitialWorldNodes()
            };
            // Migriere älteres overheat-Boolean auf dauerhaften fireMode
            if (parsed.fireMode === 'normal' || parsed.fireMode === 'overheat') {
              merged.fireMode = parsed.fireMode;
            } else {
              merged.fireMode = parsed.overheat ? 'overheat' : 'normal';
            }
            for (const id of BUILDING_ORDER) {
              merged.buildings[id] = {
                ...fresh.buildings[id],
                ...((parsed.buildings && parsed.buildings[id]) || {})
              };
            }
            if (parsed.heroes && typeof parsed.heroes === 'object') {
              for (const h of HEROES_LIST) {
                if (parsed.heroes[h.id]) {
                  const pSkills = parsed.heroes[h.id].skills || {};
                  const normArr = (arr) =>
                    Array.isArray(arr) && arr.length === 3
                      ? arr.map((v) => Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(Number(v) || 1))))
                      : [1, 1, 1];
                  merged.heroes[h.id] = {
                    ...fresh.heroes[h.id],
                    ...parsed.heroes[h.id],
                    equipped: {
                      ...createEmptyEquipped(),
                      ...((parsed.heroes[h.id] && parsed.heroes[h.id].equipped) || {})
                    },
                    skills: {
                      pvp: normArr(pSkills.pvp),
                      pve: normArr(pSkills.pve)
                    }
                  };
                }
              }
            }
            if (parsed.worldNodes && typeof parsed.worldNodes === 'object') {
              for (const node of WORLD_NODES) {
                const saved = parsed.worldNodes[node.id];
                if (saved) {
                  const cap = Math.max(10, Number(saved.capacity || node.capacity));
                  merged.worldNodes[node.id] = {
                    xPct: typeof saved.xPct === 'number' ? saved.xPct : node.xPct,
                    yPct: typeof saved.yPct === 'number' ? saved.yPct : node.yPct,
                    resource: saved.resource && RESOURCE_LABELS[saved.resource] ? saved.resource : node.resource,
                    name: typeof saved.name === 'string' && saved.name ? saved.name : node.name,
                    level: Math.max(1, Math.min(10, Number(saved.level || node.level))),
                    capacity: cap,
                    remaining: Math.max(0, Math.min(cap, Number(saved.remaining ?? cap))),
                    respawnAt: Number(saved.respawnAt || 0),
                    spawnVersion: Number(saved.spawnVersion || 0),
                    updatedAt: Number(saved.updatedAt || 0)
                  };
                }
              }
            }
            if (parsed.worldDinos && typeof parsed.worldDinos === 'object') {
              for (const d of WORLD_DINOS) {
                const saved = parsed.worldDinos[d.id];
                if (saved) {
                  merged.worldDinos[d.id] = {
                    xPct: typeof saved.xPct === 'number' ? saved.xPct : d.xPct,
                    yPct: typeof saved.yPct === 'number' ? saved.yPct : d.yPct,
                    speciesId: saved.speciesId && getDinoSpecies(saved.speciesId) ? saved.speciesId : d.speciesId,
                    level: Math.max(1, Math.min(MAX_LEVEL, Number(saved.level || d.defaultLevel))),
                    respawnAt: Number(saved.respawnAt || 0),
                    spawnVersion: Number(saved.spawnVersion || 0),
                    updatedAt: Number(saved.updatedAt || 0)
                  };
                }
              }
            }
            if (parsed.bestiary && typeof parsed.bestiary === 'object') {
              for (const sp of DINO_SPECIES) {
                if (parsed.bestiary[sp.id]) {
                  merged.bestiary[sp.id] = {
                    discovered: Boolean(parsed.bestiary[sp.id].discovered),
                    huntedCount: Math.max(0, Number(parsed.bestiary[sp.id].huntedCount || 0)),
                    highestLevel: Math.max(0, Number(parsed.bestiary[sp.id].highestLevel || 0)),
                    firstSeenAt: Number(parsed.bestiary[sp.id].firstSeenAt || 0)
                  };
                }
              }
            }
            if (!Array.isArray(merged.completedTechs)) merged.completedTechs = [];
            if (!Array.isArray(merged.activeExpeditions)) merged.activeExpeditions = [];
            if (!Array.isArray(merged.worldMarches)) merged.worldMarches = [];
            if (!Array.isArray(merged.huntLogs)) merged.huntLogs = [];
            merged.huntLogs = merged.huntLogs.slice(0, 20);
            return merged;
          } catch (e) {
            return null;
          }
        }

        /* =====================================================================
           4. SPIELLOGIK: ABHÄNGIGKEITEN, KOSTEN, RATEN & ZEITFORMATE
           ===================================================================== */
        function hasTech(techId) {
          return state.completedTechs.includes(techId);
        }

        function getPopMax() {
          return calcPopMax(state);
        }

        function getAssignedWorkersTotal() {
          return calcAssignedWorkersTotal(state);
        }

        function getScoutsOutCount() {
          return state.activeExpeditions.reduce((acc, exp) => acc + (exp.scouts || 0), 0);
        }

        function getWorldGatherersOutCount() {
          return (state.worldMarches || []).reduce((acc, m) => acc + ((m.kind || 'gather') === 'gather' ? m.workers || 0 : 0), 0);
        }

        function getVipPoints() {
          return Math.max(0, Math.floor(Number((state && state.vipPoints) || 0)));
        }

        function getVipInfo(pointsOverride) {
          const pts = typeof pointsOverride === 'number' ? Math.max(0, Math.floor(pointsOverride)) : getVipPoints();
          let current = VIP_LEVELS[0];
          let next = null;
          for (let i = 0; i < VIP_LEVELS.length; i++) {
            if (pts >= VIP_LEVELS[i].reqPoints) {
              current = VIP_LEVELS[i];
              next = VIP_LEVELS[i + 1] || null;
            } else {
              break;
            }
          }
          const prevReq = current.reqPoints;
          const nextReq = next ? next.reqPoints : current.reqPoints;
          const span = Math.max(1, nextReq - prevReq);
          const progressInLevel = next ? Math.min(span, Math.max(0, pts - prevReq)) : span;
          const pct = next ? Math.min(100, Math.max(0, (progressInLevel / span) * 100)) : 100;
          const pointsNeededForNext = next ? Math.max(0, next.reqPoints - pts) : 0;
          return {
            points: pts,
            level: current.level,
            current,
            next,
            isMax: !next,
            pct,
            pointsNeededForNext
          };
        }

        function getVipBonuses() {
          return getVipInfo().current;
        }

        function getFreeFinishSec() {
          const vip = getVipBonuses();
          return Math.max(FREE_FINISH_SEC, (vip && vip.freeFinishSec) || FREE_FINISH_SEC);
        }

        function canClaimDailyVipPoints() {
          const today = new Date().toISOString().slice(0, 10);
          return (!state || state.vipDailyClaimDate !== today);
        }

        function hasVipNotification() {
          const inv = (state && state.inventory) || {};
          return canClaimDailyVipPoints() || (inv.vipToken100 || 0) > 0 || (inv.vipToken500 || 0) > 0;
        }

        function getMaxWorldMarches() {
          const bf = state.buildings.bonfire.level;
          let queues = 1;
          for (let i = 1; i < MARCH_QUEUE_UNLOCK_LEVELS.length; i++) {
            if (bf >= MARCH_QUEUE_UNLOCK_LEVELS[i]) queues = i + 1;
          }
          const vipExtra = (getVipBonuses().extraMarchSlot || 0);
          return Math.min(6, Math.min(5, queues) + vipExtra);
        }

        function getNextMarchQueueUnlockLevel() {
          const bf = state.buildings.bonfire.level;
          for (const lvl of MARCH_QUEUE_UNLOCK_LEVELS) {
            if (bf < lvl) return lvl;
          }
          return null;
        }

        function getFreePop() {
          const busy = getAssignedWorkersTotal() + getScoutsOutCount() + getWorldGatherersOutCount() + (state.pop.injured || 0);
          return Math.max(0, state.pop.total - busy);
        }

        function getBuildingCost(buildingId, targetLevel) {
          return calcBuildingCost(buildingId, targetLevel);
        }

        function getBuildingDuration(buildingId, targetLevel) {
          return calcBuildingDuration(buildingId, targetLevel, getVipBonuses().buildSpeedPct || 0);
        }

        function getResearchDuration(tech) {
          const shamans = state.buildings.workshop.workers || 0;
          const heroBonus = getHeroBonuses();
          const vipResBonus = (getVipBonuses().researchSpeedPct || 0) / 100;
          const speedMult = 1 + shamans * 0.08 + heroBonus.research + vipResBonus;
          return Math.max(10, Math.round(tech.duration / speedMult));
        }

        function getExpeditionDuration(expDef) {
          const trackers = state.buildings.scout.workers || 0;
          const heroBonus = getHeroBonuses();
          const volcBuffs = getActiveVolcanoAllianceBuffs();
          const volcSpeedBonus = volcBuffs.active ? volcBuffs.troopSpeedPct / 100 : 0;
          const vipMarchBonus = (getVipBonuses().marchSpeedPct || 0) / 100;
          let dur = expDef.duration / (1 + trackers * 0.06 + heroBonus.march + volcSpeedBonus + vipMarchBonus);
          if (hasTech('nets')) dur *= 0.8; // -20% Expeditionsdauer
          return Math.max(15, Math.round(dur));
        }

        function getExpeditionRisk(expDef) {
          let risk = expDef.baseRisk;
          if (hasTech('nets')) risk *= 0.5;
          return Math.max(0.03, risk);
        }

        function getMaxExpeditions() {
          const lvl = state.buildings.scout.level;
          if (lvl <= 0) return 0;
          if (lvl <= 2) return 1;
          if (lvl <= 5) return 2;
          return 3;
        }

        // Strikte Abhängigkeits-Prüfung für Gebäude-Ausbau (liefert strukturierte Checkliste!)
        function evaluateBuildingRequirements(buildingId) {
          return evaluateVillageBuildingRequirements(state, buildingId, BuildingRegistry);
        }

        function canAfford(cost) {
          return canAffordResources(state.resources, cost);
        }

        function payCost(cost) {
          payResourceCost(state.resources, cost);
        }

        function evaluateResearchStatus(tech) {
          if (hasTech(tech.id)) return { status: 'done', label: 'Abgeschlossen', checks: [], canStart: false };
          if (state.activeResearch && state.activeResearch.techId === tech.id) {
            return { status: 'running', label: 'Läuft...', checks: [], canStart: false };
          }
          const checks = [];
          const wsLvl = state.buildings.workshop.level;
          checks.push({
            label: `Werkstatt / Schamanen-Zelt mind. Stufe ${tech.reqWorkshop}`,
            currentText: `St. ${wsLvl}/${tech.reqWorkshop}`,
            met: wsLvl >= tech.reqWorkshop,
            targetBuildingId: 'workshop',
            neededLevel: tech.reqWorkshop
          });
          for (const reqId of tech.reqTechs) {
            const reqTech = RESEARCH_LIST.find((t) => t.id === reqId);
            const done = hasTech(reqId);
            checks.push({
              label: `Forschung „${reqTech.name}“ abgeschlossen`,
              currentText: done ? 'Fertig' : 'Offen',
              met: done,
              targetTechId: reqId
            });
          }
          const allMet = checks.every((c) => c.met);
          return {
            status: allMet ? 'ready' : 'locked',
            label: allMet ? 'Erforschbar' : 'Gesperrt',
            checks,
            canStart: allMet && !state.activeResearch && canAfford(tech.cost)
          };
        }

        /* =====================================================================
           4B. HELDEN-BONI, KAMPFKRAFT, HELDENHÖHLE & INVENTAR-LOGIK
           ===================================================================== */
        const HERO_STAR_PARTS = 5;
        // 5 Teile pro Stern: Teile 1–4 kosten gleich viele Splitter, Teil 5 (Stern-Abschluss) kostet immer deutlich mehr.
        // Beim letzten Stern (4★ → 5★) kosten die ersten 4 Teile bereits je 100 Splitter, der Abschluss-Teil 200 Splitter.
        const HERO_STAR_PART_COSTS = {
          0: [5, 5, 5, 5, 10],
          1: [10, 10, 10, 10, 20],
          2: [25, 25, 25, 25, 50],
          3: [50, 50, 50, 50, 100],
          4: [100, 100, 100, 100, 200]
        };

        function getHeroStarTier(hState) {
          if (!hState || (hState.stars || 1) >= 5) return 0;
          return Math.max(0, Math.min(HERO_STAR_PARTS - 1, Math.floor(Number(hState.starTier || 0))));
        }

        function getHeroEffectiveStars(hState) {
          if (!hState || !hState.unlocked) return 0;
          const full = Math.max(1, Math.min(5, Math.floor(Number(hState.stars || 1))));
          if (full >= 5) return 5;
          return full + getHeroStarTier(hState) / HERO_STAR_PARTS;
        }

        function getHeroStarPartCost(stars, starTier = 0) {
          const table = HERO_STAR_PART_COSTS[stars];
          if (!table) return 999;
          const idx = Math.max(0, Math.min(HERO_STAR_PARTS - 1, Math.floor(Number(starTier || 0))));
          return table[idx] || 999;
        }

        function getHeroStarPartsForIndex(hState, starIdx) {
          if (!hState || !hState.unlocked) return 0;
          const full = Math.max(1, Math.min(5, Math.floor(Number(hState.stars || 1))));
          if (starIdx < full) return HERO_STAR_PARTS;
          if (starIdx === full && full < 5) return getHeroStarTier(hState);
          return 0;
        }

        function getHeroEffectiveBonusPct(heroDef, hState) {
          if (!hState || !hState.unlocked) return heroDef.baseBonusPct;
          const effStars = Math.max(1, getHeroEffectiveStars(hState));
          return Math.round(heroDef.baseBonusPct * (1 + (effStars - 1) * 0.25 + (hState.level - 1) * 0.03));
        }

        function getHeroRoleKey(roleLabel) {
          return GEAR_ROLE_FROM_LABEL[roleLabel] || 'melee';
        }

        // ==================== AUSRÜSTUNGS-BERECHNUNG (STUFEN +XX & MEISTERSCHAFTS-LEVEL Lv.X) ====================
        function getGearEnhanceXpRequired(enhanceLevel = 0) {
          const st = Math.max(0, Math.floor(Number(enhanceLevel) || 0));
          return 10 + st * 15;
        }

        function getRequiredGoldenGearForMastery(masteryLevel = 0) {
          const lv = Math.max(0, Math.floor(Number(masteryLevel) || 0));
          if (lv < 2) return 1;
          if (lv < 5) return 2;
          if (lv < 9) return 3;
          if (lv < 14) return 4;
          return 5;
        }

        function getRequiredDodoEssenceForMastery(masteryLevel = 0) {
          const lv = Math.max(0, Math.floor(Number(masteryLevel) || 0));
          return (lv + 1) * 10;
        }

        function computeGearDetailedStats(item, overrideMasteryLv = null, overrideEnhanceLv = null) {
          if (!item) {
            return {
              enhanceLevel: 0,
              masteryLevel: 0,
              masteryPct: 0,
              totalBonus: 0,
              heroAtk: 0,
              heroHp: 0,
              escortAtk: 0,
              escortHp: 0,
              lethalityPct: '0.00',
              lethalityLabel: 'Nahkampf-Durchschlag'
            };
          }
          const rDef = GEAR_RARITY_MAP[item.rarity] || GEAR_RARITIES[0];
          const baseBonus = Number(rDef.bonus || 100);
          const enhanceLevel =
            overrideEnhanceLv !== null
              ? Math.max(0, Math.min(100, Math.floor(Number(overrideEnhanceLv) || 0)))
              : Math.max(0, Math.min(100, Math.floor(Number(item.enhanceLevel ?? 0))));
          const masteryLevel =
            overrideMasteryLv !== null
              ? Math.max(0, Math.min(20, Math.floor(Number(overrideMasteryLv) || 0)))
              : Math.max(0, Math.min(20, Math.floor(Number(item.masteryLevel ?? 0))));

          // Jede +1 Aufwertungsstufe erhöht die Basiswerte, jedes Meisterschafts-Level (Lv. X) gewährt +10% auf alle Ausrüstungs-Werte
          const stageGain = enhanceLevel * Math.max(12, Math.round(baseBonus * 0.085));
          const masteryMultiplier = 1 + masteryLevel * 0.1;
          const totalBonus = Math.round((baseBonus + stageGain) * masteryMultiplier);

          const slotWeights =
            item.slot === 'waffe'
              ? { atk: 0.92, hp: 1.85, escAtk: 0.32, escHp: 0.72, leth: 1.22 }
              : item.slot === 'helm'
                ? { atk: 0.68, hp: 2.35, escAtk: 0.24, escHp: 0.88, leth: 1.05 }
                : item.slot === 'ruestung'
                  ? { atk: 0.56, hp: 2.85, escAtk: 0.21, escHp: 1.04, leth: 0.96 }
                  : { atk: 0.82, hp: 2.15, escAtk: 0.28, escHp: 0.82, leth: 1.15 };

          const heroAtk = Math.max(8, Math.round(totalBonus * slotWeights.atk));
          const heroHp = Math.max(24, Math.round(totalBonus * slotWeights.hp));
          const escortAtk = Math.max(4, Math.round(totalBonus * slotWeights.escAtk));
          const escortHp = Math.max(12, Math.round(totalBonus * slotWeights.escHp));
          const lethalityNum = Math.max(1.2, (totalBonus / 24) * slotWeights.leth);

          const lethalityLabel =
            item.role === 'ranged'
              ? 'Fernkampf-Tödlichkeit'
              : item.role === 'tank'
                ? 'Tank-Widerstand'
                : 'Nahkampf-Durchschlag';

          return {
            enhanceLevel,
            masteryLevel,
            masteryPct: masteryLevel * 10,
            totalBonus,
            heroAtk,
            heroHp,
            escortAtk,
            escortHp,
            lethalityPct: lethalityNum.toFixed(2),
            lethalityLabel
          };
        }

        function syncGearItemComputedStats(item) {
          if (!item) return item;
          if (typeof item.enhanceLevel !== 'number') item.enhanceLevel = 0;
          if (typeof item.enhanceXp !== 'number') item.enhanceXp = 0;
          if (typeof item.masteryLevel !== 'number') item.masteryLevel = 0;
          const st = computeGearDetailedStats(item);
          item.bonus = st.totalBonus;
          const statKind = item.slot === 'ruestung' || item.slot === 'helm' ? 'DEF/LP' : 'ATK';
          item.stat = `+${st.totalBonus} ${statKind}`;
          return item;
        }

        function getHeroGearPower(hState) {
          if (!hState || !hState.equipped) return 0;
          let bonus = 0;
          for (const slot of GEAR_SLOTS) {
            const item = hState.equipped[slot.key];
            if (item) {
              syncGearItemComputedStats(item);
              bonus += Number(item.bonus || 100);
            }
          }
          return bonus;
        }

        function getHeroEquippedCount(hState) {
          if (!hState || !hState.equipped) return 0;
          let count = 0;
          for (const slot of GEAR_SLOTS) {
            if (hState.equipped[slot.key]) count++;
          }
          return count;
        }

        function ensureHeroSkills(hState) {
          if (!hState.skills || !Array.isArray(hState.skills.pvp) || !Array.isArray(hState.skills.pve)) {
            hState.skills = createInitialHeroSkills();
          }
          return hState.skills;
        }

        function getSkillUpgradeCost(currentLevel) {
          return currentLevel * 2;
        }

        // Fähigkeits-Limit nach vollständigen Sternen:
        // Kein Stern (0★) -> max. Lv. 1 | 1★ -> max. Lv. 2 | 2★ -> max. Lv. 3 | 3★ -> max. Lv. 4 | 4★ -> max. Lv. 5 | 5★ -> max. Lv. 6
        function getHeroMaxSkillLevel(hState) {
          if (!hState || !hState.unlocked) return 1;
          const fullStars = Math.max(0, Math.min(5, Math.floor(Number(hState.stars ?? 0))));
          return Math.min(MAX_SKILL_LEVEL, fullStars + 1);
        }

        function getHeroSkillTotalLevels(hState) {
          if (!hState || !hState.skills) return 6;
          const pvp = Array.isArray(hState.skills.pvp) ? hState.skills.pvp : [1, 1, 1];
          const pve = Array.isArray(hState.skills.pve) ? hState.skills.pve : [1, 1, 1];
          return [...pvp, ...pve].reduce((acc, lv) => acc + (Number(lv) || 1), 0);
        }

        function getHeroSkillPower(hState) {
          if (!hState || !hState.unlocked) return 0;
          const extraLevels = Math.max(0, getHeroSkillTotalLevels(hState) - 6);
          return extraLevels * 120;
        }

        function getHeroPower(heroDef, hState) {
          if (!hState || !hState.unlocked) return 0;
          const base = RARITY_META[heroDef.rarity].basePower;
          const effStars = Math.max(1, getHeroEffectiveStars(hState));
          const baseHeroPower = Math.round(base * (1 + (hState.level - 1) * 0.14) * (1 + (effStars - 1) * 0.35));
          return baseHeroPower + getHeroGearPower(hState) + getHeroSkillPower(hState);
        }

        function getHeroLevelCost(level) {
          return Math.round(60 * Math.pow(1.22, level - 1));
        }

        function getHeroStarShardCost(stars, starTier = 0) {
          return getHeroStarPartCost(stars, starTier);
        }

        function getHeroBonuses() {
          const out = { wood: 0, stone: 0, meat: 0, fur: 0, fireSave: 0, research: 0, march: 0 };
          for (const def of HEROES_LIST) {
            const hState = state.heroes && state.heroes[def.id];
            if (!hState || !hState.unlocked) continue;
            const pct = getHeroEffectiveBonusPct(def, hState) / 100;
            if (def.bonusType === 'wood') out.wood += pct;
            else if (def.bonusType === 'stone') out.stone += pct;
            else if (def.bonusType === 'fur') out.fur += pct;
            else if (def.bonusType === 'wood_stone') {
              out.wood += pct;
              out.stone += pct;
            } else if (def.bonusType === 'meat_fur') {
              out.meat += pct;
              out.fur += pct;
            } else if (def.bonusType === 'fire_research') {
              out.fireSave += pct * 0.7;
              out.research += pct;
            } else if (def.bonusType === 'march') {
              out.march += pct;
            }
          }
          return out;
        }

        function ensureTroopTiers() {
          if (!state.troops || typeof state.troops !== 'object') {
            state.troops = { slinger: 0, clubman: 0, dinorider: 0 };
          }
          const hadTroopTiers = Boolean(state.troopTiers && typeof state.troopTiers === 'object');
          if (!hadTroopTiers) {
            state.troopTiers = createInitialTroopTiers(state.troops);
          }
          for (const tk of ['slinger', 'clubman', 'dinorider']) {
            const totalOwned = Math.max(0, Math.floor(Number(state.troops[tk] || 0)));
            const hadTkEntry = Boolean(
              hadTroopTiers && state.troopTiers[tk] && typeof state.troopTiers[tk] === 'object'
            );
            if (!state.troopTiers[tk] || typeof state.troopTiers[tk] !== 'object') {
              state.troopTiers[tk] = { 1: totalOwned, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 };
              continue;
            }
            let sum = 0;
            for (let t = 1; t <= 8; t++) {
              const c = Math.max(0, Math.floor(Number(state.troopTiers[tk][t] || 0)));
              state.troopTiers[tk][t] = c;
              sum += c;
            }
            if (sum < totalOwned) {
              const diff = totalOwned - sum;
              // Wenn gar keine Stufen-Soldaten hinterlegt waren, als Stufe 1 einordnen, sonst auf die aktuelle Max.-Stufe
              const targetTier =
                !hadTkEntry || sum === 0
                  ? 1
                  : getMaxUnlockedTroopTier(state.buildings?.[tk]?.level || 1);
              state.troopTiers[tk][targetTier] = (state.troopTiers[tk][targetTier] || 0) + diff;
            } else if (sum > totalOwned) {
              let excess = sum - totalOwned;
              for (let t = 1; t <= 8 && excess > 0; t++) {
                const cur = state.troopTiers[tk][t] || 0;
                if (cur <= 0) continue;
                const take = Math.min(cur, excess);
                state.troopTiers[tk][t] = cur - take;
                excess -= take;
              }
            }
          }
          return state.troopTiers;
        }

        function getTroopTotalPowerForType(troopType) {
          const tiers = ensureTroopTiers()[troopType] || {};
          let sum = 0;
          for (let t = 1; t <= 8; t++) {
            const cnt = Math.max(0, Math.floor(Number(tiers[t] || 0)));
            if (cnt > 0) {
              sum += cnt * getTroopTierUnitPower(troopType, t);
            }
          }
          const vipMult = 1 + (getVipBonuses().troopPowerPct || 0) / 100;
          return Math.round(sum * vipMult);
        }

        function getTroopTotalPower() {
          let sum = 0;
          for (const key of Object.keys(TROOP_DEFS)) {
            sum += getTroopTotalPowerForType(key);
          }
          return sum;
        }

        function getTotalTribePower() {
          let heroSum = 0;
          for (const def of HEROES_LIST) {
            heroSum += getHeroPower(def, state.heroes && state.heroes[def.id]);
          }
          return heroSum + getTroopTotalPower();
        }

        function addInventoryItem(itemId, qty) {
          if (!state.inventory) state.inventory = createInitialInventory();
          state.inventory[itemId] = Math.max(0, (state.inventory[itemId] || 0) + qty);
        }

        function levelUpHero(heroId) {
          const def = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          if (!def || !hState || !hState.unlocked) return;
          if (hState.level >= 50) return;
          const cost = getHeroLevelCost(hState.level);
          if ((state.inventory.heroXp || 0) < cost) {
            SoundFX.play('error');
            showToast(`Benötigt ${cost} Helden-XP.`, 'err');
            return;
          }
          state.inventory.heroXp -= cost;
          hState.level += 1;
          SoundFX.play('complete');
          showToast(`${def.name} erreicht Level ${hState.level}!`, 'ok');
          saveState();
          renderAll();
        }

        function ascendHero(heroId) {
          const def = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          if (!def || !hState) return;
          if (!hState.unlocked) {
            if (hState.shards >= 10) {
              hState.shards -= 10;
              hState.unlocked = true;
              hState.stars = 1;
              hState.starTier = 0;
              SoundFX.play('horn');
              showToast(`${def.name} wurde über Splitter freigeschaltet!`, 'ok');
              saveState();
              renderAll();
            } else {
              SoundFX.play('error');
              showToast(`Benötigt 10 Splitter zum Freischalten (${hState.shards || 0}/10).`, 'err');
            }
            return;
          }
          if ((hState.stars || 1) >= 5) return;
          const curTier = getHeroStarTier(hState);
          const req = getHeroStarPartCost(hState.stars, curTier);
          if ((hState.shards || 0) < req) {
            SoundFX.play('error');
            const stepLabel = curTier === HERO_STAR_PARTS - 1
              ? `Abschluss-Teil 5/5 von Stern ${hState.stars + 1}`
              : `Stern-Teil ${curTier + 1}/5 (Stern ${hState.stars + 1})`;
            showToast(`Benötigt ${req} Splitter für ${stepLabel}.`, 'err');
            return;
          }
          hState.shards -= req;
          if (curTier < HERO_STAR_PARTS - 1) {
            hState.starTier = curTier + 1;
            SoundFX.play('complete');
            showToast(
              `${def.name}: Stern-Teil ${hState.starTier}/5 aufgewertet (★${getHeroEffectiveStars(hState).toFixed(1)})!`,
              'ok'
            );
          } else {
            hState.starTier = 0;
            hState.stars += 1;
            SoundFX.play('horn');
            showToast(
              `${def.name} vollendet Stern ${hState.stars}★! Fähigkeiten jetzt bis Lv. ${getHeroMaxSkillLevel(hState)}/${MAX_SKILL_LEVEL} freigeschaltet.`,
              'ok'
            );
          }
          saveState();
          renderAll();
        }

        function claimFreeCaveBone() {
          const now = Date.now();
          if (now < (state.heroCaveFreeAt || 0)) return;
          const caveLvl = Math.max(1, state.buildings.hero_cave.level);
          const cooldown = Math.max(240000, FREE_BONE_COOLDOWN_MS - (caveLvl - 1) * 35000);
          state.heroCaveFreeAt = now + cooldown;
          addInventoryItem('bones', 1);
          SoundFX.play('complete');
          showToast('+1 Urzeit-Knochen in der Heldenhöhle geborgen!', 'ok');
          saveState();
          renderAll();
        }

        function summonFromHeroCave(bannerType, count) {
          const itemKey = bannerType === 'golden' ? 'goldenBones' : 'bones';
          const have = (state.inventory && state.inventory[itemKey]) || 0;
          if (have < count) {
            SoundFX.play('error');
            showToast(
              bannerType === 'golden'
                ? `Benötigt ${count} Goldene Knochen.`
                : `Benötigt ${count} Urzeit-Knochen.`,
              'err'
            );
            return;
          }

          state.inventory[itemKey] -= count;
          const caveLvl = Math.max(1, state.buildings.hero_cave.level);
          const resScale = 1 + (caveLvl - 1) * 0.15;
          const results = [];

          const rarePool = HEROES_LIST.filter((h) => h.rarity === 'rare');
          const epicPool = HEROES_LIST.filter((h) => h.rarity === 'epic');
          const legPool = HEROES_LIST.filter((h) => h.rarity === 'legendary');

          for (let i = 0; i < count; i++) {
            const roll = Math.random();
            let chosenHero = null;

            if (bannerType === 'golden') {
              // Goldene Knochen: 25% Legendär, 40% Episch, 35% Nur Ressourcen (Großer Fund)
              if (roll < 0.25) {
                chosenHero = legPool[Math.floor(Math.random() * legPool.length)];
              } else if (roll < 0.65) {
                chosenHero = epicPool[Math.floor(Math.random() * epicPool.length)];
              }
            } else {
              // Standard Knochen: 12% Episch, 33% Selten, 55% Nur Ressourcen
              if (roll < 0.12) {
                chosenHero = epicPool[Math.floor(Math.random() * epicPool.length)];
              } else if (roll < 0.45) {
                chosenHero = rarePool[Math.floor(Math.random() * rarePool.length)];
              }
            }

            if (chosenHero) {
              const hState = state.heroes[chosenHero.id];
              const meta = RARITY_META[chosenHero.rarity];
              if (!hState.unlocked) {
                hState.unlocked = true;
                results.push({
                  kind: 'hero_new',
                  rarity: chosenHero.rarity,
                  color: meta.color,
                  typeLabel: `${meta.label} · NEU`,
                  title: chosenHero.name,
                  sub: `${chosenHero.role} freigeschaltet!`
                });
              } else {
                hState.shards += 10;
                results.push({
                  kind: 'hero_shard',
                  rarity: chosenHero.rarity,
                  color: meta.color,
                  typeLabel: `${meta.label} · Splitter`,
                  title: chosenHero.name,
                  sub: '+10 Helden-Splitter (Stern-Aufstieg)'
                });
              }
            } else {
              // NUR RESSOURCEN / INVENTAR-FUNDE, MALEREI & AUSRÜSTUNGSKISTEN
              const resRoll = Math.random();
              if (resRoll < 0.2) {
                const chestQty = bannerType === 'golden' ? 2 : 1;
                addInventoryItem('gearChest', chestQty);
                results.push({
                  kind: 'resource',
                  color: '#f59e0b',
                  typeLabel: 'Ausrüstungs-Fund',
                  title: `${chestQty}× Ausrüstungskiste`,
                  sub: 'Im Helden-Reiter & Inventar öffnen'
                });
              } else if (resRoll < 0.4) {
                const isPvp = Math.random() < 0.55;
                const paintKey = isPvp ? 'pvpPaint' : 'pvePaint';
                const paintQty = bannerType === 'golden' ? 6 : 3;
                addInventoryItem(paintKey, paintQty);
                results.push({
                  kind: 'resource',
                  color: isPvp ? '#f87171' : '#34d399',
                  typeLabel: 'Fähigkeiten-Malerei',
                  title: `+${paintQty} ${isPvp ? 'PvP-Malerei' : 'PvE-Malerei'}`,
                  sub: 'Für Helden-Fähigkeiten (bis Lv. 6)'
                });
              } else if (bannerType === 'golden' && resRoll < 0.55) {
                addInventoryItem('speedup15m', 1);
                results.push({
                  kind: 'resource',
                  color: '#2dd4bf',
                  typeLabel: 'Ressourcen-Fund',
                  title: '1× 15-Min.-Beschleuniger',
                  sub: 'Im Inventar abgelegt'
                });
              } else if (resRoll < 0.62) {
                const xpGain = Math.round((bannerType === 'golden' ? 220 : 100) * resScale);
                addInventoryItem('heroXp', xpGain);
                results.push({
                  kind: 'resource',
                  color: '#60a5fa',
                  typeLabel: 'Nur Ressourcen',
                  title: `+${xpGain} Helden-XP`,
                  sub: 'Für Helden-Aufwertung'
                });
              } else if (resRoll < 0.8) {
                const crates = ['crateMeat', 'crateWood', 'crateStone', 'crateFur'];
                const picked = crates[Math.floor(Math.random() * crates.length)];
                const itemDef = INVENTORY_ITEMS.find((it) => it.id === picked);
                const qty = bannerType === 'golden' ? 2 : 1;
                addInventoryItem(picked, qty);
                results.push({
                  kind: 'resource',
                  color: itemDef.accent,
                  typeLabel: 'Ressourcen-Kiste',
                  title: `${qty}× ${itemDef.name}`,
                  sub: 'Im Inventar zum Öffnen'
                });
              } else {
                const resKeys = ['meat', 'wood', 'stone', 'fur'];
                const rk = resKeys[Math.floor(Math.random() * resKeys.length)];
                const baseAmt = bannerType === 'golden' ? 145 : 65;
                const amt = Math.round((baseAmt + Math.random() * (bannerType === 'golden' ? 80 : 40)) * resScale);
                state.resources[rk] += amt;
                results.push({
                  kind: 'resource',
                  color: RESOURCE_COLORS[rk],
                  typeLabel: 'Nur Ressourcen',
                  title: `+${amt} ${RESOURCE_LABELS[rk]}`,
                  sub: 'Direkt ins Lager geliefert'
                });
              }
            }
          }

          lastSummonResults = results;
          const gotGreat = results.some((r) => r.rarity === 'legendary' || r.rarity === 'epic');
          SoundFX.play(gotGreat ? 'horn' : 'complete');
          saveState();
          renderAll();
        }

        // =====================================================================
        // AUSRÜSTUNGSKISTEN & KLASSEN-GEAR LOGIK
        // =====================================================================
        function rollRandomGearItem() {
          const roles = ['melee', 'tank', 'ranged'];
          const slots = ['waffe', 'ruestung', 'helm', 'amulett'];
          const pickedRole = roles[Math.floor(Math.random() * roles.length)];
          const pickedSlot = slots[Math.floor(Math.random() * slots.length)];

          const roll = Math.random() * 100;
          let acc = 0;
          let pickedRarity = GEAR_RARITIES[0];
          for (const r of GEAR_RARITIES) {
            acc += r.weight;
            if (roll <= acc) {
              pickedRarity = r;
              break;
            }
          }

          const statType = pickedSlot === 'ruestung' || pickedSlot === 'helm' ? 'DEF/LP' : 'ATK';
          return syncGearItemComputedStats({
            id: `gear_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
            slot: pickedSlot,
            role: pickedRole,
            name: `${GEAR_NAMES[pickedRole][pickedSlot]} (${pickedRarity.label})`,
            rarity: pickedRarity.key,
            enhanceLevel: 0,
            enhanceXp: 0,
            masteryLevel: 0,
            bonus: pickedRarity.bonus,
            stat: `+${pickedRarity.bonus} ${statType}`
          });
        }

        function openGearChest(openAll = false) {
          const have = (state.inventory && state.inventory.gearChest) || 0;
          if (have <= 0) {
            SoundFX.play('error');
            showToast('Keine Ausrüstungskisten vorhanden! Finde welche in der Wildnis oder Heldenhöhle.', 'warn');
            return;
          }
          if (!Array.isArray(state.equipmentBag)) state.equipmentBag = [];

          const count = openAll ? Math.min(have, 10) : 1;
          state.inventory.gearChest -= count;
          const dropped = [];
          for (let i = 0; i < count; i++) {
            const item = rollRandomGearItem();
            state.equipmentBag.unshift(item);
            dropped.push(item);
          }

          lastGearDrops = dropped;
          const gotEpicOrBetter = dropped.some((it) => it.rarity === 'purple' || it.rarity === 'gold');
          SoundFX.play(gotEpicOrBetter ? 'horn' : 'complete');

          if (dropped.length === 1) {
            const d = dropped[0];
            const roleLabel = GEAR_ROLE_INFO[d.role].label;
            showToast(`Kiste geöffnet: [${roleLabel}] ${d.name} (${d.stat})`, 'ok');
          } else {
            showToast(`${dropped.length}× Ausrüstungskiste geöffnet! Neue Klassen-Ausrüstung im Rucksack.`, 'ok');
          }

          saveState();
          renderAll();
        }

        function equipGearItem(heroId, itemId) {
          const heroDef = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          if (!heroDef || !hState) return;
          if (!hState.unlocked) {
            SoundFX.play('error');
            showToast(`Schalte ${heroDef.name} zuerst in der Heldenhöhle frei.`, 'warn');
            return;
          }
          if (!Array.isArray(state.equipmentBag)) state.equipmentBag = [];
          const idx = state.equipmentBag.findIndex((it) => String(it.id) === String(itemId));
          if (idx === -1) return;

          const item = state.equipmentBag[idx];
          const heroRoleKey = getHeroRoleKey(heroDef.role);
          if (item.role !== heroRoleKey) {
            SoundFX.play('error');
            showToast(`Nur für ${GEAR_ROLE_INFO[item.role].label}-Helden geeignet!`, 'err');
            return;
          }

          if (!hState.equipped) hState.equipped = createEmptyEquipped();
          if (hState.equipped[item.slot]) {
            state.equipmentBag.push(hState.equipped[item.slot]);
          }
          hState.equipped[item.slot] = item;
          state.equipmentBag.splice(idx, 1);

          SoundFX.play('build');
          showToast(`${item.name} an ${heroDef.name} angelegt (${item.stat}).`, 'ok');
          saveState();
          renderAll();
        }

        function unequipGearItem(heroId, slotKey) {
          const heroDef = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          if (!heroDef || !hState || !hState.equipped || !hState.equipped[slotKey]) return;
          if (!Array.isArray(state.equipmentBag)) state.equipmentBag = [];

          const removed = hState.equipped[slotKey];
          state.equipmentBag.unshift(removed);
          hState.equipped[slotKey] = null;

          SoundFX.play('tap');
          showToast(`${removed.name} abgelegt.`, 'info');
          saveState();
          renderAll();
        }

        function unequipAllHeroGear(heroId) {
          const heroDef = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          if (!heroDef || !hState || !hState.equipped) return;
          if (!Array.isArray(state.equipmentBag)) state.equipmentBag = [];

          let removedCount = 0;
          for (const slot of GEAR_SLOTS) {
            if (hState.equipped[slot.key]) {
              state.equipmentBag.unshift(hState.equipped[slot.key]);
              hState.equipped[slot.key] = null;
              removedCount++;
            }
          }
          if (removedCount === 0) {
            SoundFX.play('tap');
            showToast(`${heroDef.name.split(' ')[0]} trägt keine Ausrüstung.`, 'info');
            return;
          }
          SoundFX.play('tap');
          showToast(`${removedCount} Ausrüstungsteile von ${heroDef.name.split(' ')[0]} abgelegt.`, 'info');
          saveState();
          renderAll();
        }

        function quickEquipHeroGear(heroId) {
          const heroDef = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          if (!heroDef || !hState) return;
          if (!hState.unlocked) {
            SoundFX.play('error');
            showToast(`Schalte ${heroDef.name} zuerst frei.`, 'warn');
            return;
          }
          if (!Array.isArray(state.equipmentBag)) state.equipmentBag = [];
          if (!hState.equipped) hState.equipped = createEmptyEquipped();

          const roleKey = getHeroRoleKey(heroDef.role);
          let changedCount = 0;

          for (const slot of GEAR_SLOTS) {
            const currentEq = hState.equipped[slot.key];
            const currentBonus = currentEq ? Number(currentEq.bonus || (GEAR_RARITY_MAP[currentEq.rarity]?.bonus || 0)) : -1;
            let bestIdx = -1;
            let bestBonus = currentBonus;

            for (let i = 0; i < state.equipmentBag.length; i++) {
              const cand = state.equipmentBag[i];
              if (!cand || cand.role !== roleKey || cand.slot !== slot.key) continue;
              const candBonus = Number(cand.bonus || (GEAR_RARITY_MAP[cand.rarity]?.bonus || 0));
              if (candBonus > bestBonus) {
                bestBonus = candBonus;
                bestIdx = i;
              }
            }

            if (bestIdx !== -1) {
              const chosen = state.equipmentBag.splice(bestIdx, 1)[0];
              if (currentEq) {
                state.equipmentBag.push(currentEq);
              }
              hState.equipped[slot.key] = chosen;
              changedCount++;
            }
          }

          if (changedCount === 0) {
            SoundFX.play('tap');
            showToast(`Bereits optimal ausgerüstet für ${GEAR_ROLE_INFO[roleKey].label}.`, 'info');
            return;
          }

          SoundFX.play('complete');
          showToast(`${changedCount}× stärkere Ausrüstung an ${heroDef.name.split(' ')[0]} angelegt!`, 'ok');
          saveState();
          renderAll();
        }

        function dismantleGearItem(itemId) {
          if (!Array.isArray(state.equipmentBag)) return;
          const idx = state.equipmentBag.findIndex((it) => String(it.id) === String(itemId));
          if (idx === -1) return;

          const item = state.equipmentBag[idx];
          const rMeta = GEAR_RARITY_MAP[item.rarity] || GEAR_RARITIES[0];
          state.equipmentBag.splice(idx, 1);
          addInventoryItem('heroXp', rMeta.xpValue);

          SoundFX.play('stoke');
          showToast(`${item.name} zerlegt: +${rMeta.xpValue} Helden-XP.`, 'ok');
          saveState();
          renderAll();
        }

        function upgradeHeroSkill(heroId, branch, idx) {
          if (branch !== 'pvp' && branch !== 'pve') return;
          const heroDef = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          const skillDefs = HERO_SKILLS_MAP[heroId] && HERO_SKILLS_MAP[heroId][branch];
          if (!heroDef || !hState || !skillDefs || !skillDefs[idx]) return;

          if (!hState.unlocked) {
            SoundFX.play('error');
            showToast(`Schalte ${heroDef.name} zuerst in der Heldenhöhle frei.`, 'warn');
            return;
          }

          const skills = ensureHeroSkills(hState);
          const curLv = skills[branch][idx] || 1;
          if (curLv >= MAX_SKILL_LEVEL) {
            SoundFX.play('tap');
            showToast('Fähigkeit bereits auf Max. Lv. 6!', 'info');
            return;
          }

          const maxAllowedLv = getHeroMaxSkillLevel(hState);
          if (curLv >= maxAllowedLv) {
            SoundFX.play('error');
            const reqStars = curLv;
            showToast(
              `Stern-Limit erreicht! Benötigt ${reqStars}★ (vollständige Sterne) für Fähigkeits-Stufe ${curLv + 1}.`,
              'warn'
            );
            return;
          }

          const cost = getSkillUpgradeCost(curLv);
          const paintKey = branch === 'pvp' ? 'pvpPaint' : 'pvePaint';
          const paintLabel = branch === 'pvp' ? 'PvP-Malerei' : 'PvE-Malerei';
          const have = (state.inventory && state.inventory[paintKey]) || 0;
          if (have < cost) {
            SoundFX.play('error');
            showToast(`Benötigt ${cost} ${paintLabel} (Quelle: Heldenhöhle & Wildnis).`, 'err');
            return;
          }

          state.inventory[paintKey] -= cost;
          skills[branch][idx] = curLv + 1;
          const skDef = skillDefs[idx];
          SoundFX.play(curLv + 1 >= MAX_SKILL_LEVEL ? 'horn' : 'complete');
          showToast(
            `${branch === 'pvp' ? 'PvP-Fähigkeit' : 'Dino-Fähigkeit'} „${skDef.name}“ auf Lv. ${curLv + 1}/6 erhöht (+120 Macht)!`,
            'ok'
          );
          saveState();
          renderAll();
        }

        function useInventoryItem(itemId, useAll = false) {
          const itemDef = INVENTORY_ITEMS.find((i) => i.id === itemId);
          if (!itemDef) return;
          const have = (state.inventory && state.inventory[itemId]) || 0;
          if (itemDef.actionType === 'open_gear_chest') {
            openGearChest(useAll);
            return;
          }
          if (itemDef.actionType === 'goto_skills') {
            heroSubTab = 'skills';
            switchTab('heroes');
            return;
          }
          if (itemDef.actionType === 'goto_gear_enhance' || itemDef.actionType === 'goto_gear_mastery') {
            invFilter = 'gear';
            const entries = getRucksackGearEntries();
            if (entries.length > 0) {
              openGearSystemModal(entries[0].key, itemDef.actionType === 'goto_gear_mastery' ? 'mastery' : 'enhance');
            } else {
              renderInventoryTab();
              showToast('Öffne zuerst eine Ausrüstungskiste, um Ausrüstung aufzuwerten.', 'info');
            }
            return;
          }
          if (itemDef.actionType === 'goto_cave') {
            switchTab('village');
            if (window.Village3D) window.Village3D.centerOn('hero_cave');
            openBuildingSheet('hero_cave', state.buildings.hero_cave.level > 0 ? 'summon' : 'building');
            return;
          }
          if (itemDef.actionType === 'use_shaman_totem') {
            const status = ShamanTotemSystem.getStatus(state);
            if (!status.graveyardVisible) {
              const missingText = BuildingRegistry.getMissingRequirementsText('graveyard', state);
              SoundFX.play('error');
              showToast(`Friedhof noch nicht freigeschaltet${missingText ? ` (Benötigt: ${missingText})` : ''}.`, 'warn');
              return;
            }
            if (useAll) {
              ShamanTotemSystem.executeRevival({ mode: status.usableTotemsForAll > 1 ? 'all' : 'auto' });
              return;
            }
            SoundFX.play('tap');
            openShamanTotemSheet();
            return;
          }
          if (itemDef.actionType === 'goto_heroes') {
            heroSubTab = 'heroes';
            switchTab('heroes');
            return;
          }
          if (itemDef.actionType === 'teleport') {
            if (have <= 0) {
              SoundFX.play('error');
              showToast('Kein Siedlungs-Teleport im Inventar.', 'err');
              return;
            }
            switchTab('worldmap');
            enterTeleportGhostMode();
            return;
          }
          if (have <= 0) return;

          if (itemDef.actionType === 'use_vip_token') {
            if (have <= 0) {
              openVipModal();
              return;
            }
            const count = useAll ? have : 1;
            const gained = count * (itemDef.vipPoints || 100);
            const oldLvl = getVipInfo().level;
            state.inventory[itemId] -= count;
            state.vipPoints = getVipPoints() + gained;
            const newInfo = getVipInfo();
            SoundFX.play('complete');
            if (newInfo.level > oldLvl) {
              showToast(`👑 VIP-Aufstieg auf VIP ${newInfo.level} (${newInfo.current.title})! (+${gained} VIP-Punkte)`, 'ok');
            } else {
              showToast(`+${gained} VIP-Punkte erhalten (${fmtNum(newInfo.points)} Pkt.)!`, 'ok');
            }
            saveState();
            renderAll();
            return;
          }

          if (itemDef.actionType === 'open_crate') {
            const count = useAll ? have : 1;
            state.inventory[itemId] -= count;
            const totalGain = count * itemDef.amount;
            state.resources[itemDef.resource] += totalGain;
            SoundFX.play('complete');
            showToast(`+${totalGain} ${RESOURCE_LABELS[itemDef.resource]} aus ${count}× ${itemDef.name}!`, 'ok');
            saveState();
            renderAll();
          } else if (itemDef.actionType === 'speedup') {
            const ms = itemDef.seconds * 1000;
            let targetLabel = '';
            if (state.activeBuild) {
              state.activeBuild.endsAt -= ms;
              targetLabel = BUILDINGS[state.activeBuild.buildingId].shortName;
            } else if (state.activeResearch) {
              state.activeResearch.endsAt -= ms;
              targetLabel = 'Forschung';
            } else if (hasAnyActiveTraining()) {
              const soonest = getAllActiveTrainings().sort((a, b) => a.endsAt - b.endsAt)[0];
              soonest.endsAt -= ms;
              targetLabel = TROOP_DEFS[soonest.troopType].name;
            } else if (state.activeHealing) {
              state.activeHealing.endsAt -= ms;
              targetLabel = 'Krankenzelt-Heilung';
            } else {
              SoundFX.play('error');
              showToast('Kein aktiver Bau, Forschung, Training oder Heilung zum Beschleunigen.', 'warn');
              return;
            }
            state.inventory[itemId] -= 1;
            SoundFX.play('stoke');
            showToast(`${targetLabel} um ${fmtDuration(itemDef.seconds)} beschleunigt!`, 'ok');
            pushVillageNotice({
              key: `speedup-${targetLabel}`,
              kind: 'sapphire',
              title: 'Beschleuniger eingesetzt',
              detail: `${targetLabel} um ${fmtDuration(itemDef.seconds)} verkürzt`
            });
            saveState();
            renderAll();
          }
        }

        function ensureActiveTrainings() {
          if (!state.activeTrainings || typeof state.activeTrainings !== 'object') {
            state.activeTrainings = { slinger: null, clubman: null, dinorider: null };
          }
          if (state.activeTraining && typeof state.activeTraining === 'object') {
            const legacyTk = state.activeTraining.troopType;
            if (legacyTk && !state.activeTrainings[legacyTk]) {
              state.activeTrainings[legacyTk] = state.activeTraining;
            }
            state.activeTraining = null;
          }
          return state.activeTrainings;
        }

        function getActiveTraining(troopType) {
          const slots = ensureActiveTrainings();
          return slots[troopType] || null;
        }

        function getAllActiveTrainings() {
          const slots = ensureActiveTrainings();
          return ['slinger', 'clubman', 'dinorider'].map((tk) => slots[tk]).filter(Boolean);
        }

        function hasAnyActiveTraining() {
          return getAllActiveTrainings().length > 0;
        }

        const trainingAmountDraft = { slinger: null, clubman: null, dinorider: null };
        const upgradeFromTierDraft = { slinger: null, clubman: null, dinorider: null };
        const upgradeAmountDraft = { slinger: null, clubman: null, dinorider: null };

        function getTroopBatchSize(troopType, bLvl) {
          const def = TROOP_DEFS[troopType];
          if (!def) return 0;
          const level = Math.max(1, Math.floor(Number(bLvl || 1)));
          const perLvl = typeof def.batchPerLevel === 'number' ? def.batchPerLevel : 4;
          return def.batchSize + (level - 1) * perLvl;
        }

        function getTroopMaxBatchSize(troopType, bLvl) {
          const base = getTroopBatchSize(troopType, bLvl);
          if (base <= 0) return 1;
          return Math.max(50, base * 4);
        }

        function getSelectedTrainingCount(troopType, bLvl) {
          const base = Math.max(1, getTroopBatchSize(troopType, bLvl));
          const max = Math.max(base, getTroopMaxBatchSize(troopType, bLvl));
          const draft = trainingAmountDraft[troopType];
          if (typeof draft === 'number' && Number.isFinite(draft) && draft >= 1) {
            return Math.max(1, Math.min(max, Math.floor(draft)));
          }
          return base;
        }

        function getTroopTrainingCost(troopType, count, bLvl) {
          const def = TROOP_DEFS[troopType];
          if (!def) return {};
          const base = Math.max(1, getTroopBatchSize(troopType, bLvl));
          const qty = Math.max(1, Math.floor(Number(count || base)));
          const maxTier = getMaxUnlockedTroopTier(bLvl);
          const tierCostMult = TROOP_TIER_MAP[maxTier]?.costMult || 1;
          const ratio = (qty / base) * tierCostMult;
          const out = {};
          for (const [res, amt] of Object.entries(def.cost)) {
            out[res] = Math.max(1, Math.round(amt * ratio));
          }
          return out;
        }

        function getTroopTrainingDurationSec(troopType, count, bLvl) {
          const def = TROOP_DEFS[troopType];
          if (!def) return 12;
          const level = Math.max(1, Math.floor(Number(bLvl || 1)));
          const base = Math.max(1, getTroopBatchSize(troopType, level));
          const qty = Math.max(1, Math.floor(Number(count || base)));
          const baseDur = Math.max(12, Math.round(def.durationSec / (1 + (level - 1) * 0.08)));
          const ratio = qty / base;
          return Math.max(5, Math.round(baseDur * ratio));
        }

        function getMaxAffordableTroopCount(troopType, bLvl) {
          const max = getTroopMaxBatchSize(troopType, bLvl);
          if (max <= 0) return 0;
          if (!canAfford(getTroopTrainingCost(troopType, 1, bLvl))) return 0;
          let lo = 1;
          let hi = max;
          let best = 1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (canAfford(getTroopTrainingCost(troopType, mid, bLvl))) {
              best = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }
          return best;
        }

        // --- SOLDATEN AUFWERTEN (Stufe X -> aktuelle Maximalstufe, mit Batch-Limit & Regler) ---
        function getTroopUpgradeBatchLimit(troopType, bLvl) {
          // Pro Aufwertungs-Durchgang ist nur ein Teil-Kontingent möglich (nicht alle auf einmal)
          const baseBatch = Math.max(1, getTroopBatchSize(troopType, bLvl));
          return Math.max(3, Math.floor(baseBatch * 0.6));
        }

        function getSelectedUpgradeFromTier(troopType, bLvl) {
          const maxTier = getMaxUnlockedTroopTier(bLvl);
          if (maxTier <= 1) return 1;
          const tiers = ensureTroopTiers()[troopType] || {};
          const draft = upgradeFromTierDraft[troopType];
          if (
            typeof draft === 'number' &&
            draft >= 1 &&
            draft < maxTier &&
            (tiers[draft] || 0) > 0
          ) {
            return draft;
          }
          for (let t = 1; t < maxTier; t++) {
            if ((tiers[t] || 0) > 0) {
              return t;
            }
          }
          if (typeof draft === 'number' && draft >= 1 && draft < maxTier) {
            return draft;
          }
          return 1;
        }

        function getMaxUpgradeSliderCount(troopType, fromTier, bLvl) {
          const maxTier = getMaxUnlockedTroopTier(bLvl);
          if (maxTier <= 1 || fromTier >= maxTier) return 0;
          const tiers = ensureTroopTiers()[troopType] || {};
          const avail = Math.max(0, Math.floor(Number(tiers[fromTier] || 0)));
          if (avail <= 0) return 0;
          const batchLimit = getTroopUpgradeBatchLimit(troopType, bLvl);
          // Wenn mehr als 1 Soldat auf dieser Stufe vorhanden ist, nie alle auf einmal in einem Schub erlauben,
          // sofern avail >= 4 oder avail > batchLimit
          const notAllAtOnceCap =
            avail >= 4 ? Math.min(batchLimit, avail - 1) : Math.min(batchLimit, avail);
          return Math.max(1, notAllAtOnceCap);
        }

        function getSelectedUpgradeCount(troopType, fromTier, bLvl) {
          const maxSlider = getMaxUpgradeSliderCount(troopType, fromTier, bLvl);
          if (maxSlider <= 0) return 1;
          const draft = upgradeAmountDraft[troopType];
          if (typeof draft === 'number' && Number.isFinite(draft) && draft >= 1) {
            return Math.max(1, Math.min(maxSlider, Math.floor(draft)));
          }
          return Math.max(1, Math.min(maxSlider, Math.ceil(maxSlider * 0.5)));
        }

        function getTroopUpgradeCost(troopType, fromTier, toTier, count, bLvl) {
          const def = TROOP_DEFS[troopType];
          if (!def) return {};
          const base = Math.max(1, getTroopBatchSize(troopType, bLvl));
          const qty = Math.max(1, Math.floor(Number(count || 1)));
          const fromMult = TROOP_TIER_MAP[fromTier]?.costMult || 1;
          const toMult = TROOP_TIER_MAP[toTier]?.costMult || 1.18;
          const diffMult = Math.max(0.28, toMult - fromMult * 0.78);
          const ratio = (qty / base) * diffMult;
          const out = {};
          for (const [res, amt] of Object.entries(def.cost)) {
            out[res] = Math.max(1, Math.round(amt * ratio));
          }
          return out;
        }

        function getTroopUpgradeDurationSec(troopType, fromTier, toTier, count, bLvl) {
          const trainDur = getTroopTrainingDurationSec(troopType, count, bLvl);
          const tierJump = Math.max(1, toTier - fromTier);
          const factor = Math.min(0.95, 0.45 + (tierJump - 1) * 0.08);
          return Math.max(4, Math.round(trainDur * factor));
        }

        function getMaxAffordableUpgradeCount(troopType, fromTier, bLvl) {
          const maxTier = getMaxUnlockedTroopTier(bLvl);
          const maxSlider = getMaxUpgradeSliderCount(troopType, fromTier, bLvl);
          if (maxSlider <= 0 || maxTier <= 1 || fromTier >= maxTier) return 0;
          if (!canAfford(getTroopUpgradeCost(troopType, fromTier, maxTier, 1, bLvl))) return 0;
          let lo = 1;
          let hi = maxSlider;
          let best = 1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (canAfford(getTroopUpgradeCost(troopType, fromTier, maxTier, mid, bLvl))) {
              best = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }
          return best;
        }

        function setSelectedUpgradeFromTier(troopType, nextFromTier) {
          const bLvl = state.buildings[troopType] ? state.buildings[troopType].level : 1;
          const maxTier = getMaxUnlockedTroopTier(bLvl);
          const parsed = Math.floor(Number(nextFromTier));
          if (!Number.isFinite(parsed) || parsed < 1 || parsed >= maxTier) return;
          upgradeFromTierDraft[troopType] = parsed;
          const maxSlider = getMaxUpgradeSliderCount(troopType, parsed, bLvl);
          if (maxSlider > 0) {
            upgradeAmountDraft[troopType] = Math.max(
              1,
              Math.min(maxSlider, upgradeAmountDraft[troopType] || Math.ceil(maxSlider * 0.5))
            );
          }
          const bodyEl = document.getElementById('sheetBody');
          if (bodyEl && bodyEl.querySelector(`[data-barracks-train-root="${troopType}"]`)) {
            bodyEl.innerHTML = buildBarracksTrainHTML(troopType);
          }
        }

        function setSelectedUpgradeCount(troopType, rawValue, syncSource) {
          const bLvl = state.buildings[troopType] ? state.buildings[troopType].level : 1;
          const fromTier = getSelectedUpgradeFromTier(troopType, bLvl);
          const maxSlider = Math.max(1, getMaxUpgradeSliderCount(troopType, fromTier, bLvl));
          const parsed = Math.floor(Number(rawValue));
          if (!Number.isFinite(parsed)) return;
          const clamped = Math.max(1, Math.min(maxSlider, parsed));
          upgradeAmountDraft[troopType] = clamped;
          const bodyEl = document.getElementById('sheetBody');
          if (bodyEl && bodyEl.querySelector(`[data-barracks-train-root="${troopType}"]`)) {
            updateBarracksTrainDOM(bodyEl, troopType, syncSource);
          }
        }

        function setSelectedTrainingCount(troopType, rawValue, syncSource) {
          const bLvl = state.buildings[troopType] ? state.buildings[troopType].level : 1;
          const max = getTroopMaxBatchSize(troopType, bLvl);
          const parsed = Math.floor(Number(rawValue));
          if (!Number.isFinite(parsed)) return;
          const clamped = Math.max(1, Math.min(max, parsed));
          trainingAmountDraft[troopType] = clamped;
          const bodyEl = document.getElementById('sheetBody');
          if (bodyEl && bodyEl.querySelector(`[data-barracks-train-root="${troopType}"]`)) {
            updateBarracksTrainDOM(bodyEl, troopType, syncSource);
          }
        }

        function startTroopTraining(troopType, customCount) {
          const def = TROOP_DEFS[troopType];
          const bLvl = state.buildings[troopType] ? state.buildings[troopType].level : 0;
          if (!def || bLvl <= 0) return;
          const slots = ensureActiveTrainings();
          if (slots[troopType]) {
            SoundFX.play('error');
            showToast(`In der ${BUILDINGS[troopType].shortName}-Kaserne läuft bereits ein Auftrag.`, 'warn');
            return;
          }
          const max = getTroopMaxBatchSize(troopType, bLvl);
          const requested =
            typeof customCount === 'number' && Number.isFinite(customCount)
              ? customCount
              : getSelectedTrainingCount(troopType, bLvl);
          const count = Math.max(1, Math.min(max, Math.floor(requested)));
          const cost = getTroopTrainingCost(troopType, count, bLvl);
          if (!canAfford(cost)) {
            SoundFX.play('error');
            showToast('Nicht genügend Ressourcen für diese Ausbildungsmenge.', 'err');
            return;
          }
          payCost(cost);
          const dur = getTroopTrainingDurationSec(troopType, count, bLvl);
          const trainedTier = getMaxUnlockedTroopTier(bLvl);
          const tierMeta = TROOP_TIER_MAP[trainedTier];
          const now = Date.now();
          slots[troopType] = {
            troopType,
            count,
            mode: 'train',
            toTier: trainedTier,
            startedAt: now,
            endsAt: now + dur * 1000
          };
          SoundFX.play('build');
          showToast(`${count}× ${def.name} (${tierMeta.shortName}) werden ausgebildet!`, 'ok');
          pushVillageNotice({
            key: `train-${troopType}`,
            kind: 'train',
            title: `Ausbildung (${tierMeta.shortName})`,
            detail: `${fmtNum(count)}× ${def.name} · Dauer ${fmtDuration(dur)}`,
            pct: 5
          });
          saveState();
          renderAll();
        }

        function startTroopUpgrade(troopType, customFromTier, customCount) {
          const def = TROOP_DEFS[troopType];
          const bLvl = state.buildings[troopType] ? state.buildings[troopType].level : 0;
          if (!def || bLvl <= 0) return { ok: false, message: 'Kaserne noch nicht errichtet.' };
          const maxTier = getMaxUnlockedTroopTier(bLvl);
          if (maxTier <= 1) {
            SoundFX.play('error');
            const msg = `Baue ${BUILDINGS[troopType].name} auf Stufe 2+ aus, um Soldaten aufzuwerten.`;
            showToast(msg, 'warn');
            return { ok: false, message: msg };
          }
          const slots = ensureActiveTrainings();
          if (slots[troopType]) {
            SoundFX.play('error');
            const msg = `In der ${BUILDINGS[troopType].shortName}-Kaserne läuft bereits ein Auftrag.`;
            showToast(msg, 'warn');
            return { ok: false, message: msg };
          }
          const fromTier =
            typeof customFromTier === 'number' && customFromTier >= 1 && customFromTier < maxTier
              ? Math.floor(customFromTier)
              : getSelectedUpgradeFromTier(troopType, bLvl);
          const tiers = ensureTroopTiers()[troopType];
          const avail = Math.max(0, Math.floor(Number(tiers[fromTier] || 0)));
          if (avail <= 0) {
            SoundFX.play('error');
            const msg = `Keine Soldaten auf Stufe ${fromTier} zum Aufwerten vorhanden.`;
            showToast(msg, 'warn');
            return { ok: false, message: msg };
          }
          const maxSlider = getMaxUpgradeSliderCount(troopType, fromTier, bLvl);
          const requested =
            typeof customCount === 'number' && Number.isFinite(customCount)
              ? customCount
              : getSelectedUpgradeCount(troopType, fromTier, bLvl);
          const count = Math.max(1, Math.min(maxSlider, Math.floor(requested)));
          const cost = getTroopUpgradeCost(troopType, fromTier, maxTier, count, bLvl);
          if (!canAfford(cost)) {
            SoundFX.play('error');
            const msg = 'Nicht genügend Ressourcen für diese Soldaten-Aufwertung.';
            showToast(msg, 'err');
            return { ok: false, message: msg };
          }

          payCost(cost);
          // Ziehe die Soldaten für die Dauer der Aufwertung aus der niedrigeren Stufe ab
          tiers[fromTier] = Math.max(0, avail - count);
          state.troops[troopType] = Math.max(0, (state.troops[troopType] || 0) - count);

          const dur = getTroopUpgradeDurationSec(troopType, fromTier, maxTier, count, bLvl);
          const now = Date.now();
          slots[troopType] = {
            troopType,
            count,
            mode: 'upgrade',
            fromTier,
            toTier: maxTier,
            startedAt: now,
            endsAt: now + dur * 1000
          };
          upgradeAmountDraft[troopType] = count;
          SoundFX.play('build');
          const msg = `${count}× ${def.name} werden von St. ${fromTier} auf Max. St. ${maxTier} aufgewertet!`;
          showToast(msg, 'ok');
          pushVillageNotice({
            key: `train-${troopType}`,
            kind: 'train',
            title: `Soldaten-Aufwertung (St. ${fromTier} → St. ${maxTier})`,
            detail: `${fmtNum(count)}× ${def.name} · Dauer ${fmtDuration(dur)}`,
            pct: 5
          });
          saveState();
          renderAll();
          return { ok: true, count, fromTier, toTier: maxTier, message: msg };
        }

        function finishActiveTraining(troopType) {
          const slots = ensureActiveTrainings();
          const job = slots[troopType];
          if (!job) return null;
          const { count } = job;
          const bLvl = state.buildings[troopType] ? state.buildings[troopType].level : 1;
          const targetTier =
            typeof job.toTier === 'number' && job.toTier >= 1 && job.toTier <= 8
              ? job.toTier
              : getMaxUnlockedTroopTier(bLvl);
          ensureTroopTiers();
          state.troops[troopType] = (state.troops[troopType] || 0) + count;
          state.troopTiers[troopType][targetTier] =
            (state.troopTiers[troopType][targetTier] || 0) + count;
          slots[troopType] = null;
          return {
            troopType,
            name: TROOP_DEFS[troopType].name,
            count,
            mode: job.mode || 'train',
            fromTier: job.fromTier || null,
            toTier: targetTier
          };
        }

        function finishReadyTrainings(now) {
          const slots = ensureActiveTrainings();
          const finished = [];
          for (const tk of ['slinger', 'clubman', 'dinorider']) {
            const job = slots[tk];
            if (job && now >= job.endsAt) {
              const res = finishActiveTraining(tk);
              if (res) finished.push(res);
            }
          }
          return finished;
        }

        /* --- KRANKENZELT, FRIEDHOF, MARKTPLATZ & LAGERHAUS LOGIK --- */
        function getInfirmaryCapacity(lvl) {
          const level = typeof lvl === 'number' ? lvl : (state.buildings.infirmary ? state.buildings.infirmary.level : 0);
          if (level <= 0) return 0;
          return 12 + (level - 1) * 8;
        }

        function getTotalInjuredTroops() {
          const inj = state.injuredTroops || {};
          return (inj.slinger || 0) + (inj.clubman || 0) + (inj.dinorider || 0);
        }

        function getTotalVolcanoInjuredTroops() {
          const vinj = state.volcanoInjuredTroops || {};
          const inj = state.injuredTroops || {};
          return (
            Math.min(inj.slinger || 0, vinj.slinger || 0) +
            Math.min(inj.clubman || 0, vinj.clubman || 0) +
            Math.min(inj.dinorider || 0, vinj.dinorider || 0)
          );
        }

        function getTotalFallenTroops() {
          const fal = state.fallenTroops || {};
          return (fal.slinger || 0) + (fal.clubman || 0) + (fal.dinorider || 0);
        }

        function getInfirmaryFreeBeds() {
          const healingCount = state.activeHealing ? state.activeHealing.totalCount || 0 : 0;
          return Math.max(0, getInfirmaryCapacity() - getTotalInjuredTroops() - healingCount);
        }

        function getHealingCostAndDuration() {
          const inj = state.injuredTroops || { slinger: 0, clubman: 0, dinorider: 0 };
          const total = getTotalInjuredTroops();
          const bState = state.buildings.infirmary || { level: 0, workers: 0 };
          const speedMult = 1 + Math.max(0, bState.level - 1) * 0.1 + (bState.workers || 0) * 0.15;
          const cost = {
            meat: Math.max(0, total * 4),
            wood: Math.max(0, total * 2)
          };
          const durationSec = total <= 0 ? 0 : Math.max(8, Math.round((total * 10) / speedMult));
          return { total, troops: { slinger: inj.slinger || 0, clubman: inj.clubman || 0, dinorider: inj.dinorider || 0 }, cost, durationSec };
        }

        function startTroopHealing() {
          const infLvl = state.buildings.infirmary ? state.buildings.infirmary.level : 0;
          if (infLvl <= 0) {
            SoundFX.play('error');
            showToast('Errichte zuerst das Krankenzelt!', 'err');
            return;
          }
          if (state.activeHealing) {
            SoundFX.play('error');
            showToast('Im Krankenzelt läuft bereits eine Heilung.', 'warn');
            return;
          }
          const plan = getHealingCostAndDuration();
          if (plan.total <= 0) {
            SoundFX.play('error');
            showToast('Derzeit gibt es keine verletzten Einheiten.', 'info');
            return;
          }
          if (!canAfford(plan.cost)) {
            SoundFX.play('error');
            showToast('Nicht genügend Ressourcen für die Heilung.', 'err');
            return;
          }
          payCost(plan.cost);
          const vinj = state.volcanoInjuredTroops || { slinger: 0, clubman: 0, dinorider: 0 };
          const volcanoTroops = {
            slinger: Math.min(plan.troops.slinger || 0, Math.max(0, Math.floor(Number(vinj.slinger || 0)))),
            clubman: Math.min(plan.troops.clubman || 0, Math.max(0, Math.floor(Number(vinj.clubman || 0)))),
            dinorider: Math.min(plan.troops.dinorider || 0, Math.max(0, Math.floor(Number(vinj.dinorider || 0))))
          };
          const volcanoCount = volcanoTroops.slinger + volcanoTroops.clubman + volcanoTroops.dinorider;
          state.injuredTroops = { slinger: 0, clubman: 0, dinorider: 0 };
          state.volcanoInjuredTroops = { slinger: 0, clubman: 0, dinorider: 0 };
          const now = Date.now();
          const baseDurationMs = plan.durationSec * 1000;
          state.activeHealing = {
            troops: plan.troops,
            totalCount: plan.total,
            volcanoTroops,
            volcanoCount,
            createdAt: now,
            startedAt: now,
            endsAt: now + baseDurationMs,
            baseDurationMs,
            herbalUsedCount: 0
          };
          SoundFX.play('build');
          showToast(
            volcanoCount > 0
              ? `Heilung für ${plan.total} Einheiten (davon ${volcanoCount} aus dem Vulkan-Kampf) gestartet (${fmtDuration(plan.durationSec)})!`
              : `Heilung für ${plan.total} verletzte Einheiten gestartet (${fmtDuration(plan.durationSec)})!`,
            'ok'
          );
          saveState();
          renderAll();
          if (openSheet) renderSheet();
        }

        function getHerbalMedicineOptions(ah) {
          const healing = ah || state.activeHealing;
          const totalCount = Math.max(1, Number(healing?.totalCount || 1));
          const baseMs = Math.max(
            1000,
            Number(healing?.baseDurationMs || (healing ? healing.endsAt - healing.startedAt : 1000))
          );
          const cutSec = Math.max(1, Math.round((baseMs * 0.25) / 1000));
          const meatCost = Math.max(25, Math.round(totalCount * 6));
          const furCost = Math.max(12, Math.round(totalCount * 3));
          const bonesCost = Math.max(1, Math.ceil(totalCount / 15));

          const meatHave = Math.floor(Number(state?.resources?.meat || 0));
          const furHave = Math.floor(Number(state?.resources?.fur || 0));
          const bonesHave = Math.floor(Number(state?.inventory?.bones || 0));

          return {
            cutMs: Math.max(1000, Math.round(baseMs * 0.25)),
            cutSec,
            options: [
              {
                id: 'meat',
                label: 'Fleisch',
                tier: 'Vorrat',
                cost: meatCost,
                have: meatHave,
                unitLabel: 'Fleisch',
                canAfford: meatHave >= meatCost
              },
              {
                id: 'fur',
                label: 'Fell',
                tier: 'Selten',
                cost: furCost,
                have: furHave,
                unitLabel: 'Fell',
                canAfford: furHave >= furCost
              },
              {
                id: 'bones',
                label: 'Urzeit-Knochen',
                tier: 'Selten',
                cost: bonesCost,
                have: bonesHave,
                unitLabel: bonesCost === 1 ? 'Knochen' : 'Knochen',
                canAfford: bonesHave >= bonesCost
              }
            ]
          };
        }

        function applyHerbalMedicine(paymentId) {
          if (!state.activeHealing) {
            SoundFX.play('error');
            showToast('Derzeit läuft keine Heilung im Krankenzelt.', 'warn');
            return;
          }
          const ah = state.activeHealing;
          const now = Date.now();
          if (now >= ah.endsAt) {
            const doneNow = finishActiveHealing();
            if (doneNow) {
              SoundFX.play('complete');
              showToast(`${doneNow.totalCount} Einheiten sind vollständig genesen!`, 'ok');
              saveState();
              renderAll();
              if (openSheet) renderSheet();
            }
            return;
          }

          const herbal = getHerbalMedicineOptions(ah);
          const opt = herbal.options.find((o) => o.id === paymentId);
          if (!opt) return;

          if (!opt.canAfford) {
            SoundFX.play('error');
            showToast(`Nicht genug ${opt.label} für Kräutermedizin (${fmtNum(opt.have)} / ${fmtNum(opt.cost)}).`, 'err');
            return;
          }

          if (opt.id === 'meat') {
            state.resources.meat = Math.max(0, Number(state.resources.meat || 0) - opt.cost);
          } else if (opt.id === 'fur') {
            state.resources.fur = Math.max(0, Number(state.resources.fur || 0) - opt.cost);
          } else if (opt.id === 'bones') {
            if (!state.inventory) state.inventory = {};
            state.inventory.bones = Math.max(0, Number(state.inventory.bones || 0) - opt.cost);
          }

          if (!ah.baseDurationMs) {
            ah.baseDurationMs = Math.max(1000, ah.endsAt - ah.startedAt);
          }
          if (!ah.createdAt) {
            ah.createdAt = ah.startedAt;
          }

          // Heilungsfortschritt sofort um 25 % der Gesamtdauer vorspulen
          ah.startedAt -= herbal.cutMs;
          ah.endsAt -= herbal.cutMs;
          ah.herbalUsedCount = (ah.herbalUsedCount || 0) + 1;

          if (now >= ah.endsAt) {
            const done = finishActiveHealing();
            SoundFX.play('complete');
            if (done) {
              showToast(
                `Kräutermedizin (${fmtNum(opt.cost)} ${opt.unitLabel}) angewendet: Alle ${done.totalCount} Soldaten sind sofort genesen!`,
                'ok'
              );
            }
            saveState();
            renderAll();
            if (openSheet) renderSheet();
            if (typeof emitSnapshot === 'function') emitSnapshot();
            return;
          }

          SoundFX.play('stoke');
          showToast(
            `Kräutermedizin (${fmtNum(opt.cost)} ${opt.unitLabel}): Heilzeit sofort um 25 % (−${fmtDuration(herbal.cutSec)}) verkürzt!`,
            'ok'
          );
          saveState();
          renderAll();
          if (openSheet) renderSheet();
          if (typeof emitSnapshot === 'function') emitSnapshot();

          // Kurzer visueller Kräuter-Impuls auf der Lazarett-Bühne
          const stageEl = document.querySelector('[data-infirmary-heal-stage="1"]');
          if (stageEl) {
            stageEl.classList.remove('is-herbal-boost');
            void stageEl.offsetWidth;
            stageEl.classList.add('is-herbal-boost');
            setTimeout(() => stageEl.classList.remove('is-herbal-boost'), 950);
          }
        }

        function finishActiveHealing() {
          if (!state.activeHealing) return null;
          const { troops, totalCount } = state.activeHealing;
          if (!state.troops) state.troops = { slinger: 0, clubman: 0, dinorider: 0 };
          for (const key of Object.keys(TROOP_DEFS)) {
            state.troops[key] = (state.troops[key] || 0) + (troops[key] || 0);
          }
          state.activeHealing = null;
          return { totalCount: totalCount || 0 };
        }

        function tryFreeFinishHealing() {
          if (!state.activeHealing) return;
          const rem = Math.ceil((state.activeHealing.endsAt - Date.now()) / 1000);
          if (rem > getFreeFinishSec()) return;
          const done = finishActiveHealing();
          if (done) {
            SoundFX.play('complete');
            showToast(`${done.totalCount} Einheiten wurden sofort geheilt und sind wieder einsatzbereit!`, 'ok');
            saveState();
            renderAll();
            if (openSheet) renderSheet();
          }
        }

        function getGraveyardRevivePerTotem(lvl) {
          const level = typeof lvl === 'number' ? lvl : (state.buildings.graveyard ? state.buildings.graveyard.level : 0);
          if (level <= 0) return 0;
          return 5 + level * 3;
        }

        // Aktives SchamanenTotem-System: Wiederbelebung gefallener Einheiten direkt aus dem Inventar oder am Friedhof
        const ShamanTotemSystem = (() => {
          const PRIORITY_ORDER = ['dinorider', 'clubman', 'slinger'];
          const draft = { slinger: 0, clubman: 0, dinorider: 0 };

          function getFallenSnapshot(st = state) {
            const f = (st && st.fallenTroops) || {};
            return {
              slinger: Math.max(0, Math.floor(f.slinger || 0)),
              clubman: Math.max(0, Math.floor(f.clubman || 0)),
              dinorider: Math.max(0, Math.floor(f.dinorider || 0))
            };
          }

          function getStatus(st = state) {
            const graveyardVisible = BuildingRegistry.isVisibleInUI('graveyard', st);
            const graveyardLevel = (st && st.buildings && st.buildings.graveyard && st.buildings.graveyard.level) || 0;
            const graveyardBuilt = graveyardLevel > 0;
            const totems = Math.max(0, Math.floor((st && st.inventory && st.inventory.shamanTotem) || 0));
            const fallen = getFallenSnapshot(st);
            const totalFallen = fallen.slinger + fallen.clubman + fallen.dinorider;
            const revivePerTotem = getGraveyardRevivePerTotem(graveyardLevel);
            const totemsNeededForAll = revivePerTotem > 0 && totalFallen > 0 ? Math.ceil(totalFallen / revivePerTotem) : 0;
            const usableTotemsForAll = Math.min(totems, totemsNeededForAll);
            const canRevive = graveyardBuilt && totems > 0 && totalFallen > 0;

            return {
              graveyardVisible,
              graveyardLevel,
              graveyardBuilt,
              totems,
              fallen,
              totalFallen,
              revivePerTotem,
              totemsNeededForAll,
              usableTotemsForAll,
              canRevive
            };
          }

          function computeAutoSelection(budget, fallen) {
            let rem = Math.max(0, Math.floor(budget || 0));
            const picked = { slinger: 0, clubman: 0, dinorider: 0 };
            for (const key of PRIORITY_ORDER) {
              if (rem <= 0) break;
              const avail = Math.max(0, Math.floor((fallen && fallen[key]) || 0));
              if (avail <= 0) continue;
              const take = Math.min(avail, rem);
              picked[key] = take;
              rem -= take;
            }
            return picked;
          }

          function getDraftTotal() {
            return (draft.slinger || 0) + (draft.clubman || 0) + (draft.dinorider || 0);
          }

          function sanitizeDraft(st = state) {
            const status = getStatus(st);
            let remaining = status.revivePerTotem;
            for (const key of PRIORITY_ORDER) {
              const avail = status.fallen[key] || 0;
              const clamped = Math.min(avail, remaining, Math.max(0, Math.floor(draft[key] || 0)));
              draft[key] = clamped;
              remaining -= clamped;
            }
            return { ...draft };
          }

          function initDraft(st = state) {
            const status = getStatus(st);
            const auto = computeAutoSelection(status.revivePerTotem, status.fallen);
            draft.slinger = auto.slinger;
            draft.clubman = auto.clubman;
            draft.dinorider = auto.dinorider;
            return { ...draft };
          }

          function clearDraft() {
            draft.slinger = 0;
            draft.clubman = 0;
            draft.dinorider = 0;
          }

          function adjustDraft(troopType, delta) {
            if (!TROOP_DEFS[troopType]) return;
            const status = getStatus(state);
            sanitizeDraft(state);
            const avail = status.fallen[troopType] || 0;
            const cur = draft[troopType] || 0;
            const otherTotal = getDraftTotal() - cur;
            const maxAllowed = Math.min(avail, Math.max(0, status.revivePerTotem - otherTotal));
            draft[troopType] = Math.max(0, Math.min(maxAllowed, cur + delta));
          }

          function setDraftMax(troopType) {
            if (!TROOP_DEFS[troopType]) return;
            const status = getStatus(state);
            sanitizeDraft(state);
            const avail = status.fallen[troopType] || 0;
            const cur = draft[troopType] || 0;
            const otherTotal = getDraftTotal() - cur;
            draft[troopType] = Math.min(avail, Math.max(0, status.revivePerTotem - otherTotal));
          }

          function executeRevival({ mode = 'auto', selection = null } = {}) {
            const status = getStatus(state);
            if (!status.graveyardVisible) {
              const missingText = BuildingRegistry.getMissingRequirementsText('graveyard', state);
              SoundFX.play('error');
              showToast(`Friedhof noch nicht freigeschaltet${missingText ? ` (Benötigt: ${missingText})` : ''}.`, 'warn');
              return { ok: false, reason: 'graveyard_locked' };
            }
            if (!status.graveyardBuilt) {
              SoundFX.play('error');
              showToast('Errichte zuerst den Friedhof im Dorf, um das Schamanen-Totem einzusetzen!', 'err');
              return { ok: false, reason: 'no_graveyard' };
            }
            if (status.totalFallen <= 0) {
              SoundFX.play('error');
              showToast('Derzeit ruhen keine gefallenen Einheiten auf dem Friedhof.', 'info');
              return { ok: false, reason: 'no_fallen' };
            }
            if (status.totems <= 0) {
              SoundFX.play('error');
              showToast('Kein Schamanen-Totem im Inventar. Erbeute Totems bei der Dinojagd!', 'err');
              return { ok: false, reason: 'no_totems' };
            }

            let totemsUsed = 1;
            let plan = null;

            if (mode === 'custom') {
              const source = selection || draft;
              let remaining = status.revivePerTotem;
              plan = { slinger: 0, clubman: 0, dinorider: 0 };
              for (const key of PRIORITY_ORDER) {
                const avail = status.fallen[key] || 0;
                const want = Math.max(0, Math.floor((source && source[key]) || 0));
                const take = Math.min(avail, remaining, want);
                plan[key] = take;
                remaining -= take;
              }
              const chosenSum = plan.slinger + plan.clubman + plan.dinorider;
              if (chosenSum <= 0) {
                SoundFX.play('error');
                showToast('Wähle mindestens 1 gefallene Einheit für das Ritual aus.', 'warn');
                return { ok: false, reason: 'empty_selection' };
              }
            } else if (mode === 'all') {
              totemsUsed = Math.max(1, status.usableTotemsForAll);
              plan = computeAutoSelection(totemsUsed * status.revivePerTotem, status.fallen);
            } else {
              totemsUsed = 1;
              plan = computeAutoSelection(status.revivePerTotem, status.fallen);
            }

            if (!state.troops) state.troops = { slinger: 0, clubman: 0, dinorider: 0 };
            if (!state.fallenTroops) state.fallenTroops = { slinger: 0, clubman: 0, dinorider: 0 };

            let revivedTotal = 0;
            const revivedParts = [];
            for (const key of PRIORITY_ORDER) {
              const take = plan[key] || 0;
              if (take <= 0) continue;
              state.fallenTroops[key] = Math.max(0, (state.fallenTroops[key] || 0) - take);
              state.troops[key] = (state.troops[key] || 0) + take;
              revivedTotal += take;
              revivedParts.push(`${take}× ${TROOP_DEFS[key].name}`);
            }

            if (revivedTotal <= 0) return { ok: false, reason: 'none_revived' };

            state.inventory.shamanTotem = Math.max(0, status.totems - totemsUsed);
            initDraft(state);

            SoundFX.play('complete');
            const totemLabel = totemsUsed > 1 ? `${totemsUsed}× Schamanen-Totem` : 'Schamanen-Totem';
            showToast(`${totemLabel} erweckt ${revivedParts.join(', ')} wieder zum Leben!`, 'ok');
            saveState();
            renderAll();
            if (openSheet) renderSheet();

            return {
              ok: true,
              totemsUsed,
              revivedTotal,
              revivedMap: plan,
              revivedParts
            };
          }

          return {
            PRIORITY_ORDER,
            getStatus,
            computeAutoSelection,
            getDraft: () => sanitizeDraft(state),
            getDraftTotal: () => {
              sanitizeDraft(state);
              return getDraftTotal();
            },
            initDraft,
            clearDraft,
            adjustDraft,
            setDraftMax,
            executeRevival
          };
        })();
        window.ShamanTotemSystem = ShamanTotemSystem;

        function reviveFallenTroops(mode = 'auto') {
          return ShamanTotemSystem.executeRevival({ mode });
        }

        function getStaminaRegenIntervalMs() {
          const mLvl = state.buildings.marketplace ? state.buildings.marketplace.level : 0;
          return calcStaminaRegenIntervalMs(mLvl);
        }

        function tickStaminaRegen(now) {
          applyStaminaRegenTick(state, now);
        }

        function claimMarketStamina() {
          const res = executeMarketStaminaClaim(state, Date.now());
          if (!res.ok) {
            SoundFX.play('error');
            showToast(res.message, res.toastTone);
            return;
          }
          SoundFX.play('complete');
          showToast(res.message, res.toastTone);
          saveState();
          renderAll();
          if (openSheet) renderSheet();
        }

        function getWarehouseSafeCaps(lvl) {
          const level = typeof lvl === 'number' ? lvl : (state.buildings.warehouse ? state.buildings.warehouse.level : 0);
          return calcWarehouseSafeCaps(level);
        }

        // Berechnet aktuelle Produktions- & Verbrauchsraten pro Minute
        function computeEconomyRates() {
          return calculateEconomyRates({
            state,
            buildingsConfig: BUILDINGS,
            hasTech,
            isOverheatMode,
            getHeroBonuses,
            getActiveVolcanoAllianceBuffs,
            getVipBonuses,
            isOwnTribeVolcanoRuler,
          });
        }

        /* =====================================================================
           5. FORMATIERUNG & UI-HILFSFUNKTIONEN
           ===================================================================== */
        function fmtNum(n) {
          const v = Math.floor(n);
          if (v >= 1000000) return (v / 1000000).toFixed(1).replace('.', ',') + 'M';
          if (v >= 10000) return (v / 1000).toFixed(1).replace('.', ',') + 'k';
          return String(v);
        }

        function fmtRate(perMin) {
          const rounded = Math.round(perMin);
          if (rounded === 0) return '0/m';
          return (rounded > 0 ? '+' : '') + rounded + '/m';
        }

        function fmtDuration(totalSec) {
          const s = Math.max(0, Math.ceil(totalSec));
          if (s < 60) return `${s} Sek.`;
          const days = Math.floor(s / 86400);
          const hours = Math.floor((s % 86400) / 3600);
          const mins = Math.floor((s % 3600) / 60);
          const secs = s % 60;
          if (days > 0) return hours > 0 ? `${days} T. ${hours} Std.` : `${days} T.`;
          if (hours > 0) return mins > 0 ? `${hours} Std. ${mins} Min.` : `${hours} Std.`;
          return secs > 0 ? `${mins} Min. ${secs} Sek.` : `${mins} Min.`;
        }

        function fmtClock(totalSec) {
          const s = Math.max(0, Math.ceil(totalSec));
          const d = Math.floor(s / 86400);
          const h = Math.floor((s % 86400) / 3600);
          const m = Math.floor((s % 3600) / 60);
          const sec = s % 60;
          const pad = (x) => String(x).padStart(2, '0');
          if (d > 0) return `${d}T ${pad(h)}:${pad(m)}:${pad(sec)}`;
          if (h > 0) return `${h}:${pad(m)}:${pad(sec)}`;
          return `${pad(m)}:${pad(sec)}`;
        }

        function showToast(message, tone = 'info') {
          const stack = document.getElementById('toastStack');
          if (!stack) return;
          const el = document.createElement('div');
          el.className = `toast-item ${tone}`;
          el.textContent = message;
          stack.appendChild(el);
          setTimeout(() => {
            el.style.opacity = '0';
            el.style.transform = 'translateY(-6px)';
            el.style.transition = 'opacity 180ms ease, transform 180ms ease';
            setTimeout(() => el.remove(), 200);
          }, 3200);
        }

        /* --- SAPHIRE-WÄHRUNG & IN-GAME-BENACHRICHTIGUNGSLEISTE IM DORF --- */
        const SAPPHIRE_ICON_SVG =
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 18 3 22 9 12 22 2 9 6 3"/><path d="M2 9h20M12 22 8.5 9 12 3l3.5 6L12 22Z"/></svg>';

        function getSapphireBalance() {
          return Math.max(0, Math.floor(Number(state && state.sapphires ? state.sapphires : 0)));
        }

        function addSapphires(amount) {
          const n = Math.floor(Number(amount || 0));
          if (!Number.isFinite(n) || n <= 0) return;
          state.sapphires = getSapphireBalance() + n;
        }

        function getSapphireInstantCost(remSec) {
          const sec = Math.max(0, Number(remSec || 0));
          return Math.max(1, Math.ceil(sec / 30));
        }

        function pushVillageNotice({ key, kind = 'build', title, detail, pct = null, done = false }) {
          const bar = document.getElementById('villageNotifyBar');
          if (!bar || !title) return;

          const noticeKey = String(key || `${kind}:${title}`);
          const existing = Array.from(bar.children).find((node) => node.dataset.noticeKey === noticeKey);
          if (existing) {
            if (existing._hideTimer) clearTimeout(existing._hideTimer);
            existing.remove();
          }

          while (bar.children.length >= 2) {
            const oldest = bar.firstElementChild;
            if (oldest && oldest._hideTimer) clearTimeout(oldest._hideTimer);
            if (oldest) oldest.remove();
          }

          let iconSvg =
            '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"/></svg>';
          if (kind === 'train') {
            iconSvg =
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19 19 13"/><path d="M16 16 20 20"/><path d="M19 21 21 19"/></svg>';
          } else if (kind === 'sapphire') {
            iconSvg = SAPPHIRE_ICON_SVG;
          }

          const card = document.createElement('div');
          card.className = `village-notice-card is-${kind}${done ? ' is-done' : ''}`;
          card.dataset.noticeKey = noticeKey;

          const showBar = typeof pct === 'number' && Number.isFinite(pct);
          const clampedPct = showBar ? Math.max(0, Math.min(100, pct)) : 0;

          card.innerHTML = `
            <span class="village-notice-icon">${iconSvg}</span>
            <div class="village-notice-copy">
              <div class="village-notice-title">${escapeHtmlMp(title)}</div>
              ${detail ? `<div class="village-notice-detail">${escapeHtmlMp(detail)}</div>` : ''}
              ${
                showBar
                  ? `<div class="village-notice-track"><div class="village-notice-fill" style="width:${clampedPct.toFixed(0)}%;"></div></div>`
                  : ''
              }
            </div>
          `;
          bar.appendChild(card);

          card._hideTimer = setTimeout(() => {
            card.classList.add('is-leaving');
            setTimeout(() => card.remove(), 240);
          }, 4600);
        }

        function accelerateWithSapphires(kind, targetId) {
          const now = Date.now();
          let remSec = 0;
          if (kind === 'build') {
            if (!state.activeBuild) return false;
            remSec = Math.max(0, (state.activeBuild.endsAt - now) / 1000);
          } else if (kind === 'research') {
            if (!state.activeResearch) return false;
            remSec = Math.max(0, (state.activeResearch.endsAt - now) / 1000);
          } else if (kind === 'train') {
            const tk = targetId || (getAllActiveTrainings().sort((a, b) => a.endsAt - b.endsAt)[0]?.troopType);
            const job = tk ? getActiveTraining(tk) : null;
            if (!job) return false;
            targetId = tk;
            remSec = Math.max(0, (job.endsAt - now) / 1000);
          } else if (kind === 'heal') {
            if (!state.activeHealing) return false;
            remSec = Math.max(0, (state.activeHealing.endsAt - now) / 1000);
          } else {
            return false;
          }

          const cost = getSapphireInstantCost(remSec);
          const have = getSapphireBalance();
          if (have < cost) {
            SoundFX.play('error');
            showToast(`Nicht genügend Saphire (${have} / ${cost}).`, 'err');
            return false;
          }

          state.sapphires = have - cost;

          if (kind === 'build') {
            const done = finishActiveBuild();
            if (done) {
              SoundFX.play('complete');
              showToast(`${done.name} mit ${cost} Saphiren sofort auf Stufe ${done.level} fertiggestellt!`, 'ok');
              pushVillageNotice({
                key: `build-done-${done.name}`,
                kind: 'sapphire',
                title: 'Ausbau abgeschlossen',
                detail: `${done.name} erreicht Stufe ${done.level} (−${cost} Saphire)`,
                pct: 100,
                done: true
              });
              if (done.newlyUnlocked && done.newlyUnlocked.length > 0) {
                showToast(`Neu im Dorf freigeschaltet: ${done.newlyUnlocked.join(', ')}!`, 'ok');
              }
            }
          } else if (kind === 'research') {
            const name = finishActiveResearch();
            if (name) {
              SoundFX.play('complete');
              showToast(`Forschung „${name}“ mit ${cost} Saphiren abgeschlossen!`, 'ok');
              pushVillageNotice({
                key: `research-done-${name}`,
                kind: 'sapphire',
                title: 'Forschung abgeschlossen',
                detail: `${name} sofort beendet (−${cost} Saphire)`,
                pct: 100,
                done: true
              });
            }
          } else if (kind === 'train' && targetId) {
            const tr = finishActiveTraining(targetId);
            if (tr) {
              SoundFX.play('horn');
              showToast(`Ausbildung sofort fertig: +${tr.count} ${tr.name} (−${cost} Saphire)!`, 'ok');
              pushVillageNotice({
                key: `train-${tr.troopType}`,
                kind: 'train',
                title: 'Ausbildung abgeschlossen',
                detail: `+${fmtNum(tr.count)} ${tr.name} einsatzbereit (−${cost} Saphire)`,
                pct: 100,
                done: true
              });
            }
          } else if (kind === 'heal') {
            const hl = finishActiveHealing();
            if (hl) {
              SoundFX.play('complete');
              showToast(`Krankenzelt: ${hl.totalCount} Einheiten mit ${cost} Saphiren sofort geheilt!`, 'ok');
              pushVillageNotice({
                key: 'heal-done',
                kind: 'sapphire',
                title: 'Heilung abgeschlossen',
                detail: `${hl.totalCount} Einheiten genesen (−${cost} Saphire)`,
                pct: 100,
                done: true
              });
            }
          }

          saveState();
          renderAll();
          if (openSheet) renderSheet();
          if (typeof emitSnapshot === 'function') emitSnapshot();
          return true;
        }

        /* =====================================================================
           6. GAME-LOOP (1-SEKUNDEN-TICK) & OFFLINE-SIMULATION
           ===================================================================== */
        function advanceWeather(now) {
          let guard = 0;
          while (now >= state.weather.phaseEndsAt && guard < 12) {
            guard++;
            if (state.weather.phase === 'calm') {
              state.weather.phase = 'warning';
              state.weather.type = Math.random() < 0.5 ? 'cold' : 'ash';
              state.weather.phaseEndsAt += 75000; // 75s Vorwarnung
              if (guard === 1) {
                const label = state.weather.type === 'cold' ? 'Kälteeinbruch' : 'Aschesturm';
                showToast(`Vorwarnung: ${label} zieht auf! Prüfe Holz und Glut.`, 'warn');
              }
            } else if (state.weather.phase === 'warning') {
              state.weather.phase = 'storm';
              state.weather.phaseEndsAt += 105000; // 1m 45s Sturm
              if (guard === 1) {
                const label = state.weather.type === 'cold' ? 'Kälteeinbruch' : 'Aschesturm';
                showToast(`${label} hat die Siedlung erreicht!`, 'warn');
              }
            } else {
              state.weather.phase = 'calm';
              state.weather.phaseEndsAt += 165000 + Math.floor(Math.random() * 45000);
              if (guard === 1) {
                showToast('Der Sturm zieht ab — die vulkanische Nacht beruhigt sich.', 'ok');
              }
            }
          }
          if (now >= state.weather.phaseEndsAt) {
            state.weather.phase = 'calm';
            state.weather.phaseEndsAt = now + 180000;
          }
        }

        function finishActiveBuild() {
          return completeActiveBuild({
            state,
            buildingRegistry: BuildingRegistry,
            addInventoryItem,
            addSapphires,
          });
        }

        function finishActiveResearch() {
          if (!state.activeResearch) return null;
          const techId = state.activeResearch.techId;
          if (!state.completedTechs.includes(techId)) {
            state.completedTechs.push(techId);
          }
          state.activeResearch = null;
          addInventoryItem('bones', 1);
          addInventoryItem('heroXp', 120);
          addSapphires(5);
          const tech = RESEARCH_LIST.find((t) => t.id === techId);
          return tech ? tech.name : techId;
        }

        function rollExpeditionOutcome(exp) {
          const def = EXPEDITIONS.find((e) => e.id === exp.targetId);
          if (!def) return;
          const loot = {};
          for (const [res, range] of Object.entries(def.loot)) {
            const [min, max] = range;
            loot[res] = Math.round(min + Math.random() * (max - min));
          }
          const risk = getExpeditionRisk(def);
          const injured = Math.random() < risk ? 1 : 0;
          exp.completed = true;
          exp.loot = loot;
          exp.injured = injured;
        }

        /* =====================================================================
           5B. WELTKARTE: SAMMELTRUPPS, LAUFZEITEN & REGENERATION
           ===================================================================== */
        // getWorldNodeDef imported from ./worldHuntAndCombat

        function getWorldNodeState(nodeId) {
          if (!state.worldNodes) state.worldNodes = createInitialWorldNodes();
          const def = getWorldNodeDef(nodeId);
          if (!state.worldNodes[nodeId] && def) {
            state.worldNodes[nodeId] = {
              xPct: def.xPct,
              yPct: def.yPct,
              resource: def.resource,
              name: def.name,
              level: def.level,
              capacity: def.capacity,
              remaining: def.capacity,
              respawnAt: 0,
              spawnVersion: 0,
              updatedAt: 0
            };
          }
          const st = state.worldNodes[nodeId];
          if (st && def) {
            if (typeof st.xPct !== 'number') st.xPct = def.xPct;
            if (typeof st.yPct !== 'number') st.yPct = def.yPct;
            if (!st.resource) st.resource = def.resource;
            if (!st.name) st.name = def.name;
            if (!st.level) st.level = def.level;
            if (!st.capacity) st.capacity = def.capacity;
          }
          return st;
        }

        function getWorldNodeInfo(nodeId) {
          const def = getWorldNodeDef(nodeId);
          if (!def) return null;
          const nState = getWorldNodeState(nodeId);
          const meta = buildNodeMetadataForSpot(nState.resource || def.resource, nState.level || def.level);
          return {
            ...def,
            ...meta,
            id: def.id,
            name: nState.name || meta.name || def.name,
            resource: nState.resource || def.resource,
            level: nState.level || def.level,
            capacity: nState.capacity || def.capacity,
            xPct: typeof nState.xPct === 'number' ? nState.xPct : def.xPct,
            yPct: typeof nState.yPct === 'number' ? nState.yPct : def.yPct
          };
        }

        function getNodePos(nodeId) {
          const info = getWorldNodeInfo(nodeId);
          if (!info) return null;
          const wx = (info.xPct / 100) * WORLD_GRID_COLS;
          const wy = (info.yPct / 100) * WORLD_GRID_ROWS;
          return {
            xPct: info.xPct,
            yPct: info.yPct,
            wx,
            wy,
            coordX: Math.round(wx),
            coordY: Math.round(wy)
          };
        }

        function getWorldMarchTravelSec(targetPos) {
          const homePos = getHomePos();
          const heroBonus = getHeroBonuses();
          const volcBuffs = getActiveVolcanoAllianceBuffs();
          const volcSpeedBonus = volcBuffs.active ? volcBuffs.troopSpeedPct / 100 : 0;
          const vipMarchBonus = (getVipBonuses().marchSpeedPct || 0) / 100;
          return calcWorldMarchTravelSec({
            targetPos,
            homePos,
            heroMarchBonus: heroBonus.march,
            volcSpeedBonus,
            vipMarchBonus,
            hasNetsTech: hasTech('nets')
          });
        }

        function getWorldGatherSpeedMult(resource) {
          return calcWorldGatherSpeedMult({
            resource,
            vipResProdPct: getVipBonuses().resProdPct || 0,
            hasTech
          });
        }

        function getGatherSquadSpeedMult(resource, heroIds = [], troops = null) {
          return calcGatherSquadSpeedMult({
            resource,
            heroIds,
            troops,
            vipResProdPct: getVipBonuses().resProdPct || 0,
            hasTech
          });
        }

        function getWorldGatherDurationSec(nodeInfo, amount, heroIds = [], troops = null) {
          return calcWorldGatherDurationSec({
            nodeInfo,
            amount,
            heroIds,
            troops,
            vipResProdPct: getVipBonuses().resProdPct || 0,
            hasTech
          });
        }

        function getActiveMarchForNode(nodeId) {
          return (state.worldMarches || []).find((m) => (m.kind || 'gather') === 'gather' && m.nodeId === nodeId) || null;
        }

        function getEnemyNodeOccupant(nodeId) {
          const ownUid = mpWorld.session ? mpWorld.session.uid : null;
          const now = Date.now();
          for (const occ of mpWorld.nodeOccupants || []) {
            if (!occ || occ.nodeId !== nodeId) continue;
            if (ownUid && occ.uid === ownUid) continue;
            if (occ.gatherEndsAt && occ.gatherEndsAt <= now) continue;
            return occ;
          }
          return null;
        }

        // getDinoSpecies & getWorldDinoDef imported from ./worldHuntAndCombat

        function getWorldDinoState(dinoId) {
          if (!state.worldDinos) state.worldDinos = createInitialWorldDinos();
          const def = getWorldDinoDef(dinoId);
          if (!state.worldDinos[dinoId] && def) {
            state.worldDinos[dinoId] = {
              xPct: def.xPct,
              yPct: def.yPct,
              speciesId: def.speciesId,
              level: def.defaultLevel,
              respawnAt: 0,
              spawnVersion: 0,
              updatedAt: 0
            };
          }
          const st = state.worldDinos[dinoId];
          if (st && def) {
            if (typeof st.xPct !== 'number') st.xPct = def.xPct;
            if (typeof st.yPct !== 'number') st.yPct = def.yPct;
            if (!st.speciesId) st.speciesId = def.speciesId;
            if (!st.level) st.level = def.defaultLevel;
          }
          return st;
        }

        function getDinoPos(dinoId) {
          const def = getWorldDinoDef(dinoId);
          if (!def) return null;
          const dState = getWorldDinoState(dinoId);
          const xPct = typeof dState.xPct === 'number' ? dState.xPct : def.xPct;
          const yPct = typeof dState.yPct === 'number' ? dState.yPct : def.yPct;
          const wx = (xPct / 100) * WORLD_GRID_COLS;
          const wy = (yPct / 100) * WORLD_GRID_ROWS;
          return {
            xPct,
            yPct,
            wx,
            wy,
            coordX: Math.round(wx),
            coordY: Math.round(wy)
          };
        }

        function pickFreeWorldSpawnSpot(excludeId = null) {
          const home = getHomePos();
          const occupiedPts = [{ gx: home.wx, gy: home.wy, minDist: 28 }];
          for (const pl of mpWorld.settlements || []) {
            occupiedPts.push({ gx: Number(pl.tileX) + 1, gy: Number(pl.tileY) + 1, minDist: 24 });
          }
          for (const n of WORLD_NODES) {
            if (n.id === excludeId) continue;
            const st = getWorldNodeState(n.id);
            if (!st) continue;
            occupiedPts.push({ gx: (st.xPct / 100) * WORLD_GRID_COLS, gy: (st.yPct / 100) * WORLD_GRID_ROWS, minDist: 22 });
          }
          for (const d of WORLD_DINOS) {
            if (d.id === excludeId) continue;
            const st = getWorldDinoState(d.id);
            if (!st) continue;
            occupiedPts.push({ gx: (st.xPct / 100) * WORLD_GRID_COLS, gy: (st.yPct / 100) * WORLD_GRID_ROWS, minDist: 22 });
          }

          for (let attempt = 0; attempt < 180; attempt++) {
            const gx = 65 + Math.floor(Math.random() * (WORLD_GRID_COLS - 130));
            const gy = 65 + Math.floor(Math.random() * (WORLD_GRID_ROWS - 130));
            if (getStaticWorldTileState(gx, gy) !== TILE_FREE) continue;
            let blocked = false;
            for (const pt of occupiedPts) {
              if (Math.hypot(gx - pt.gx, gy - pt.gy) < pt.minDist) {
                blocked = true;
                break;
              }
            }
            if (blocked) continue;
            return {
              gx,
              gy,
              xPct: Number(((gx / WORLD_GRID_COLS) * 100).toFixed(2)),
              yPct: Number(((gy / WORLD_GRID_ROWS) * 100).toFixed(2))
            };
          }
          // Fallback auf freien Ring
          const angle = Math.random() * Math.PI * 2;
          const r = 240 + Math.random() * 260;
          const gx = Math.max(100, Math.min(WORLD_GRID_COLS - 100, Math.round(600 + Math.cos(angle) * r)));
          const gy = Math.max(100, Math.min(WORLD_GRID_ROWS - 100, Math.round(600 + Math.sin(angle) * r)));
          return {
            gx,
            gy,
            xPct: Number(((gx / WORLD_GRID_COLS) * 100).toFixed(2)),
            yPct: Number(((gy / WORLD_GRID_ROWS) * 100).toFixed(2))
          };
        }

        function relocateWorldNode(nodeId, broadcast = true) {
          const def = getWorldNodeDef(nodeId);
          const nState = getWorldNodeState(nodeId);
          if (!def || !nState) return;
          const spot = pickFreeWorldSpawnSpot(nodeId);
          const distFromCenter = Math.hypot(spot.gx - 600, spot.gy - 600);
          const normCenter = Math.max(0, Math.min(1, 1 - (distFromCenter - 155) / 480));
          const resources = ['wood', 'meat', 'stone', 'fur'];
          const nextRes = resources[Math.floor(Math.random() * resources.length)];
          const nextLevel = Math.max(1, Math.min(8, Math.round(1 + normCenter * 6 + (Math.random() - 0.5) * 2)));
          const meta = buildNodeMetadataForSpot(nextRes, nextLevel);
          const now = Date.now();

          nState.xPct = spot.xPct;
          nState.yPct = spot.yPct;
          nState.resource = meta.resource;
          nState.name = meta.name;
          nState.level = meta.level;
          nState.capacity = meta.capacity;
          nState.remaining = meta.capacity;
          nState.respawnAt = 0;
          nState.spawnVersion = (nState.spawnVersion || 0) + 1;
          nState.updatedAt = now;

          initWorldStaticGrid(state);
          if (openSheet && openSheet.type === 'worldNode' && openSheet.id === nodeId) {
            closeSheet();
          }

          if (broadcast && window.DinoMultiplayer && typeof window.DinoMultiplayer.relocateWorldSpawn === 'function') {
            void window.DinoMultiplayer.relocateWorldSpawn({
              id: nodeId,
              kind: 'node',
              xPct: nState.xPct,
              yPct: nState.yPct,
              resource: nState.resource,
              level: nState.level,
              capacity: nState.capacity,
              remaining: nState.remaining
            });
          }
        }

        function relocateWorldDino(dinoId, broadcast = true) {
          const def = getWorldDinoDef(dinoId);
          const dState = getWorldDinoState(dinoId);
          if (!def || !dState) return;
          const spot = pickFreeWorldSpawnSpot(dinoId);
          const distFromCenter = Math.hypot(spot.gx - 600, spot.gy - 600);
          const normCenter = Math.max(0, Math.min(1, 1 - (distFromCenter - 155) / 480));
          const spIndex = Math.max(
            0,
            Math.min(DINO_SPECIES.length - 1, Math.floor(normCenter * DINO_SPECIES.length * 0.92 + Math.random() * 1.4))
          );
          const sp = DINO_SPECIES[spIndex] || getDinoSpecies(dState.speciesId) || DINO_SPECIES[0];
          const [minL, maxL] = sp.levelRange;
          const nextLevel = minL + Math.floor(Math.random() * (maxL - minL + 1));
          const now = Date.now();

          dState.xPct = spot.xPct;
          dState.yPct = spot.yPct;
          dState.speciesId = sp.id;
          dState.level = nextLevel;
          dState.respawnAt = 0;
          dState.spawnVersion = (dState.spawnVersion || 0) + 1;
          dState.updatedAt = now;

          initWorldStaticGrid(state);
          if (openSheet && openSheet.type === 'worldDino' && openSheet.id === dinoId) {
            closeSheet();
          }

          if (broadcast && window.DinoMultiplayer && typeof window.DinoMultiplayer.relocateWorldSpawn === 'function') {
            void window.DinoMultiplayer.relocateWorldSpawn({
              id: dinoId,
              kind: 'dino',
              xPct: dState.xPct,
              yPct: dState.yPct,
              speciesId: dState.speciesId,
              level: dState.level
            });
          }
        }

        function applyRemoteDynamicSpawns(dynamicSpawns) {
          if (!Array.isArray(dynamicSpawns) || dynamicSpawns.length === 0) return;
          let changed = false;
          for (const sp of dynamicSpawns) {
            if (!sp || !sp.id) continue;
            if (sp.kind === 'node') {
              const nState = getWorldNodeState(sp.id);
              if (!nState) continue;
              if ((sp.updatedAt || 0) <= (nState.updatedAt || 0)) continue;
              const nextRes = sp.resource && RESOURCE_LABELS[sp.resource] ? sp.resource : nState.resource;
              const nextLvl = Math.max(1, Math.min(10, Number(sp.level || nState.level || 1)));
              const meta = buildNodeMetadataForSpot(nextRes, nextLvl);
              nState.xPct = Number(sp.xPct);
              nState.yPct = Number(sp.yPct);
              nState.resource = nextRes;
              nState.name = meta.name;
              nState.level = nextLvl;
              nState.capacity = Number(sp.capacity || meta.capacity);
              nState.remaining = Number(sp.remaining ?? nState.capacity);
              nState.respawnAt = 0;
              nState.updatedAt = Number(sp.updatedAt || Date.now());
              changed = true;
            } else if (sp.kind === 'dino') {
              const dState = getWorldDinoState(sp.id);
              if (!dState) continue;
              if ((sp.updatedAt || 0) <= (dState.updatedAt || 0)) continue;
              dState.xPct = Number(sp.xPct);
              dState.yPct = Number(sp.yPct);
              if (sp.speciesId && getDinoSpecies(sp.speciesId)) {
                dState.speciesId = sp.speciesId;
              }
              if (sp.level) {
                dState.level = Math.max(1, Math.min(MAX_LEVEL, Number(sp.level)));
              }
              dState.respawnAt = 0;
              dState.updatedAt = Number(sp.updatedAt || Date.now());
              changed = true;
            }
          }
          if (changed) {
            initWorldStaticGrid(state);
          }
        }

        function getBestiaryEntry(speciesId) {
          if (!state.bestiary) state.bestiary = createInitialBestiary();
          if (!state.bestiary[speciesId]) {
            state.bestiary[speciesId] = { discovered: false, huntedCount: 0, highestLevel: 0, firstSeenAt: 0 };
          }
          return state.bestiary[speciesId];
        }

        function recordBestiaryDiscovery(speciesId) {
          const entry = getBestiaryEntry(speciesId);
          if (!entry.discovered) {
            entry.discovered = true;
            entry.firstSeenAt = Date.now();
            return true;
          }
          return false;
        }

        function recordBestiaryHunt(speciesId, level) {
          const entry = getBestiaryEntry(speciesId);
          const newlyDiscovered = !entry.discovered;
          entry.discovered = true;
          if (!entry.firstSeenAt) entry.firstSeenAt = Date.now();
          entry.huntedCount = (entry.huntedCount || 0) + 1;
          entry.highestLevel = Math.max(entry.highestLevel || 0, level);
          return newlyDiscovered;
        }

        // getDinoCombatPower imported from ./worldHuntAndCombat

        function getDeployedHeroIds() {
          return calcDeployedHeroIds(state);
        }

        function getDeployedTroops() {
          return calcDeployedTroops(state);
        }

        function getAvailableTroopCount(troopType) {
          return calcAvailableTroopCount(state, troopType);
        }

        function getActiveMarchForDino(dinoId) {
          return (state.worldMarches || []).find((m) => m.kind === 'hunt' && m.dinoId === dinoId) || null;
        }

        function computeHuntSquadPower(heroIds, troops, species) {
          return calcHuntSquadPower({
            heroIds,
            troops,
            species,
            state,
            heroesList: HEROES_LIST,
            troopDefs: TROOP_DEFS,
            getHeroPower,
            vipPowerPct: getVipBonuses().troopPowerPct || 0
          });
        }

        function initHuntDraft(dinoId) {
          const busyHeroes = getDeployedHeroIds();
          const pickedByRole = {};
          const picked = [];
          // Automatisch je 1 stärksten freien Held pro Klasse (Nahkampf, Tank, Fernkampf — max. 3) vorauswählen
          const unlocked = HEROES_LIST.filter((h) => state.heroes && state.heroes[h.id] && state.heroes[h.id].unlocked && !busyHeroes.has(h.id))
            .sort((a, b) => getHeroPower(b, state.heroes[b.id]) - getHeroPower(a, state.heroes[a.id]));
          for (const h of unlocked) {
            if (picked.length >= 3) break;
            if (!pickedByRole[h.role]) {
              pickedByRole[h.role] = h.id;
              picked.push(h.id);
            }
          }
          huntDraft = {
            dinoId,
            heroIds: picked,
            troops: {
              slinger: getAvailableTroopCount('slinger'),
              clubman: getAvailableTroopCount('clubman'),
              dinorider: getAvailableTroopCount('dinorider')
            }
          };
        }

        function toggleHuntDraftHero(heroId) {
          const def = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          if (!def || !hState || !hState.unlocked) return;
          if (getDeployedHeroIds().has(heroId)) {
            SoundFX.play('error');
            showToast(`${def.name} ist bereits auf einem anderen Jagdmarsch.`, 'warn');
            return;
          }
          const idx = huntDraft.heroIds.indexOf(heroId);
          if (idx >= 0) {
            huntDraft.heroIds.splice(idx, 1);
            SoundFX.play('tap');
            renderSheet();
            return;
          }
          // Strikte Regel: Nur 1 Held jeder Art (Nahkampf / Tank / Fernkampf) und maximal 3 Helden
          const sameRoleIdx = huntDraft.heroIds.findIndex((id) => {
            const existing = HEROES_LIST.find((h) => h.id === id);
            return existing && existing.role === def.role;
          });
          if (sameRoleIdx >= 0) {
            huntDraft.heroIds.splice(sameRoleIdx, 1, heroId);
            SoundFX.play('tap');
            showToast(`${def.role}-Platz mit ${def.name} getauscht (max. 1 Held pro Art).`, 'info');
          } else {
            if (huntDraft.heroIds.length >= 3) {
              SoundFX.play('error');
              showToast('Maximal 3 Helden pro Jagdtrupp möglich.', 'warn');
              return;
            }
            huntDraft.heroIds.push(heroId);
            SoundFX.play('tap');
          }
          renderSheet();
        }

        function adjustHuntDraftTroop(troopType, delta) {
          if (!TROOP_DEFS[troopType]) return;
          const avail = getAvailableTroopCount(troopType);
          const cur = huntDraft.troops[troopType] || 0;
          huntDraft.troops[troopType] = Math.max(0, Math.min(avail, cur + delta));
          SoundFX.play('tap');
          renderSheet();
        }

        function setHuntDraftTroopMax(troopType) {
          if (!TROOP_DEFS[troopType]) return;
          huntDraft.troops[troopType] = getAvailableTroopCount(troopType);
          SoundFX.play('tap');
          renderSheet();
        }

        function fillHuntDraftAllTroops() {
          for (const key of Object.keys(TROOP_DEFS)) {
            huntDraft.troops[key] = getAvailableTroopCount(key);
          }
          SoundFX.play('tap');
          renderSheet();
        }

        function clearHuntDraftTroops() {
          for (const key of Object.keys(TROOP_DEFS)) {
            huntDraft.troops[key] = 0;
          }
          SoundFX.play('tap');
          renderSheet();
        }

        function launchDinoHunt(dinoId) {
          const def = getWorldDinoDef(dinoId);
          if (!def) return;
          const dState = getWorldDinoState(dinoId);
          const species = getDinoSpecies(dState.speciesId);
          if (!species) return;
          const now = Date.now();

          if (dState.respawnAt > now) {
            SoundFX.play('error');
            showToast('Dieser Saurier wurde kürzlich erlegt und kehrt bald zurück.', 'warn');
            return;
          }
          if (getActiveMarchForDino(dinoId)) {
            SoundFX.play('error');
            showToast('Auf diesen Saurier marschiert bereits ein Jagdtrupp.', 'warn');
            return;
          }
          if ((state.worldMarches || []).length >= getMaxWorldMarches()) {
            SoundFX.play('error');
            showToast(`Alle ${getMaxWorldMarches()} Marschwarteschlange(n) belegt. Baue das Signalfeuer aus für mehr Plätze!`, 'warn');
            return;
          }

          // Validierung: Max 3 Helden, streng 1 pro Art, keine doppelt entsendeten Helden
          const busyHeroes = getDeployedHeroIds();
          const validHeroes = [];
          const usedRoles = new Set();
          for (const hId of huntDraft.heroIds || []) {
            const hDef = HEROES_LIST.find((h) => h.id === hId);
            const hSt = state.heroes && state.heroes[hId];
            if (!hDef || !hSt || !hSt.unlocked || busyHeroes.has(hId)) continue;
            if (usedRoles.has(hDef.role)) continue;
            if (validHeroes.length >= 3) break;
            usedRoles.add(hDef.role);
            validHeroes.push(hId);
          }

          const sendTroops = {
            slinger: Math.min(getAvailableTroopCount('slinger'), Math.max(0, Math.floor(huntDraft.troops.slinger || 0))),
            clubman: Math.min(getAvailableTroopCount('clubman'), Math.max(0, Math.floor(huntDraft.troops.clubman || 0))),
            dinorider: Math.min(getAvailableTroopCount('dinorider'), Math.max(0, Math.floor(huntDraft.troops.dinorider || 0)))
          };
          const totalSoldiers = sendTroops.slinger + sendTroops.clubman + sendTroops.dinorider;
          if (totalSoldiers <= 0) {
            SoundFX.play('error');
            showToast('Wähle mindestens 1 ausgebildeten Soldaten für die Dinojagd aus.', 'err');
            return;
          }
          tickStaminaRegen(now);
          if ((state.stamina || 0) < DINO_HUNT_STAMINA_COST) {
            SoundFX.play('error');
            showToast(`Zu wenig Ausdauer (${Math.floor(state.stamina || 0)}/${DINO_HUNT_STAMINA_COST}). Hole am Marktplatz alle 12 Std. kostenlos 300 Ausdauer ab!`, 'err');
            return;
          }
          state.stamina = Math.max(0, Math.floor(state.stamina || 0) - DINO_HUNT_STAMINA_COST);

          const dinoPos = getDinoPos(def.id) || def;
          const travelSec = getWorldMarchTravelSec(dinoPos);
          const powerInfo = computeHuntSquadPower(validHeroes, sendTroops, species);

          const huntMarchObj = {
            id: `hunt_${now}_${Math.floor(Math.random() * 999)}`,
            kind: 'hunt',
            dinoId: def.id,
            speciesId: species.id,
            dinoLevel: dState.level,
            targetX: dinoPos.xPct,
            targetY: dinoPos.yPct,
            heroes: validHeroes,
            troops: sendTroops,
            squadPower: powerInfo.total,
            phase: 'marching_out',
            startedAt: now,
            phaseEndsAt: now + travelSec * 1000,
            travelSec,
            outcome: null,
            serverCombat: null
          };
          state.worldMarches.push(huntMarchObj);

          // Multiplayer: Marsch auf gemeinsamer Weltkarte senden + autoritative Server-Kampfberechnung anfordern
          if (window.DinoMultiplayer) {
            const home = getHomePos();
            window.DinoMultiplayer.broadcastMarch({
              marchId: huntMarchObj.id,
              kind: 'hunt',
              fromX: home.xPct,
              fromY: home.yPct,
              toX: dinoPos.xPct,
              toY: dinoPos.yPct,
              targetLabel: `${species.name} St.${dState.level}`,
              durationMs: travelSec * 1000
            });
            const heroPayload = validHeroes
              .map((hId) => {
                const hDef = HEROES_LIST.find((h) => h.id === hId);
                const hSt = state.heroes && state.heroes[hId];
                if (!hDef) return null;
                return {
                  id: hDef.id,
                  name: hDef.name,
                  shortName: hDef.shortName || hDef.name.split(' ')[0],
                  role: hDef.role,
                  rarity: hDef.rarity,
                  color: hDef.color || '#f59e0b',
                  level: (hSt && hSt.level) || 1,
                  skillName: (hDef.skills && hDef.skills[0] && hDef.skills[0].name) || 'Sturmangriff'
                };
              })
              .filter(Boolean);
            window.DinoMultiplayer.resolveDinoHuntServer({
              dinoId: def.id,
              speciesId: species.id,
              dinoLevel: dState.level,
              squadPower: powerInfo.total,
              heroes: heroPayload,
              troops: { ...sendTroops }
            }).then((srvRes) => {
              if (srvRes && typeof srvRes.victory === 'boolean') {
                huntMarchObj.serverCombat = srvRes;
              }
            });
          }

          SoundFX.play('horn');
          showToast(`Jagdtrupp (${validHeroes.length} Helden, ${totalSoldiers} Soldaten) marschiert gegen ${species.name} St. ${dState.level}!`, 'ok');
          saveState();
          closeSheet();
          renderAll();
        }

        function buildDinoBattleLog(params) {
          return generateDinoBattleLog({
            ...params,
            state,
            heroesList: HEROES_LIST,
            rarityMeta: RARITY_META,
            heroSkillsMap: HERO_SKILLS_MAP,
            fmtNum
          });
        }

        function resolveDinoHuntCombat(march, arriveTs) {
          const def = getWorldDinoDef(march.dinoId);
          const dState = getWorldDinoState(march.dinoId);
          const species = getDinoSpecies(march.speciesId);
          if (!def || !dState || !species) {
            return { victory: false, resources: {}, items: {}, xp: 0, lostTotal: 0, newlyDiscovered: false, battleId: null };
          }

          const srv = march.serverCombat;
          const dinoPower = srv ? srv.dinoPower : getDinoCombatPower(species, march.dinoLevel);
          const ratio = march.squadPower / Math.max(1, dinoPower);
          const winChance = ratio >= 1.0 ? 1.0 : ratio >= 0.72 ? (ratio - 0.65) / 0.35 : 0.08;
          const victory = srv ? srv.victory : Math.random() <= winChance;

          const newlyDiscovered = victory
            ? recordBestiaryHunt(species.id, march.dinoLevel)
            : recordBestiaryDiscovery(species.id);

          const resources = {};
          const items = {};
          let xp = 0;
          let lostTotal = 0;
          const troopsSent = {
            slinger: (march.troops && march.troops.slinger) || 0,
            clubman: (march.troops && march.troops.clubman) || 0,
            dinorider: (march.troops && march.troops.dinorider) || 0
          };
          const troopsLost = { slinger: 0, clubman: 0, dinorider: 0 };
          let injuredTotal = 0;
          let fallenTotal = 0;

          if (!state.injuredTroops) state.injuredTroops = { slinger: 0, clubman: 0, dinorider: 0 };
          if (!state.fallenTroops) state.fallenTroops = { slinger: 0, clubman: 0, dinorider: 0 };

          const routeCasualties = (key, lost) => {
            if (lost <= 0) return;
            const freeBeds = getInfirmaryFreeBeds();
            const toInfirmary = Math.min(lost, freeBeds);
            const toGraveyard = lost - toInfirmary;
            if (toInfirmary > 0) {
              state.injuredTroops[key] = (state.injuredTroops[key] || 0) + toInfirmary;
              injuredTotal += toInfirmary;
            }
            if (toGraveyard > 0) {
              state.fallenTroops[key] = (state.fallenTroops[key] || 0) + toGraveyard;
              fallenTotal += toGraveyard;
            }
          };

          if (srv && srv.troopsLost) {
            for (const key of Object.keys(TROOP_DEFS)) {
              const sent = (march.troops && march.troops[key]) || 0;
              const lost = Math.min(sent, Math.max(0, Math.floor(srv.troopsLost[key] || 0)));
              if (lost > 0) {
                march.troops[key] = sent - lost;
                state.troops[key] = Math.max(0, (state.troops[key] || 0) - lost);
                troopsLost[key] = lost;
                lostTotal += lost;
                routeCasualties(key, lost);
              }
            }
          } else {
            // Lokaler Fallback falls Server offline
            const lossRate = victory ? (ratio >= 1.35 ? 0 : Math.min(0.22, (1.35 - ratio) * 0.32)) : 0.25;
            if (lossRate > 0 && march.troops) {
              for (const key of Object.keys(TROOP_DEFS)) {
                const sent = march.troops[key] || 0;
                if (sent <= 0) continue;
                const lost = Math.min(sent, Math.floor(sent * lossRate));
                if (lost > 0) {
                  march.troops[key] = sent - lost;
                  state.troops[key] = Math.max(0, (state.troops[key] || 0) - lost);
                  troopsLost[key] = lost;
                  lostTotal += lost;
                  routeCasualties(key, lost);
                }
              }
            }
          }

          if (victory) {
            if (srv && srv.resources && srv.items) {
              Object.assign(resources, srv.resources);
              Object.assign(items, srv.items);
              xp = srv.xp || march.dinoLevel * 35;
            } else {
              const lvlScale = 1 + (march.dinoLevel - species.levelRange[0]) * 0.14;
              for (const entry of species.lootTable) {
                if (Math.random() * 100 <= entry.chancePct) {
                  const rawQty = entry.min + Math.random() * (entry.max - entry.min);
                  const qty = Math.max(1, Math.round(entry.resKey ? rawQty * lvlScale : rawQty));
                  if (entry.resKey) {
                    resources[entry.resKey] = (resources[entry.resKey] || 0) + qty;
                  } else if (entry.itemKey) {
                    items[entry.itemKey] = (items[entry.itemKey] || 0) + qty;
                  }
                }
              }
              xp = march.dinoLevel * 35;
            }
            // Dinojagd-Belohnung: Amethysten für das Ausrüstungs-Stufensystem
            const smallAmethystDrop = Math.max(1, Math.min(6, Math.round(march.dinoLevel / 3) + 1));
            items.amethystSmall = (items.amethystSmall || 0) + smallAmethystDrop;
            if (march.dinoLevel >= 6 || Math.random() < 0.45) {
              items.amethystLarge = (items.amethystLarge || 0) + 1;
            }
            // Erlegter Dino verschwindet sofort und spawnt an einer neuen freien Position auf der 1200×1200-Karte
            relocateWorldDino(march.dinoId, true);
          }

          const battleLog = buildDinoBattleLog({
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
            newlyDiscovered
          });
          if (srv && Array.isArray(srv.rounds) && srv.rounds.length > 0) {
            battleLog.rounds = srv.rounds;
            battleLog.squadHpMax = srv.squadHpMax || battleLog.squadHpMax;
            battleLog.dinoHpMax = srv.dinoHpMax || battleLog.dinoHpMax;
            battleLog.serverAuthoritative = true;
          }
          if (!Array.isArray(state.huntLogs)) state.huntLogs = [];
          state.huntLogs.unshift(battleLog);
          if (state.huntLogs.length > 20) state.huntLogs.length = 20;

          return { victory, resources, items, xp, lostTotal, injuredTotal, fallenTotal, newlyDiscovered, battleId: battleLog.id };
        }

        function computeGatherSquadPower(heroIds, troops, fallbackWorkers = 0) {
          return calcGatherSquadPower({
            heroIds,
            troops,
            fallbackWorkers,
            state,
            heroesList: HEROES_LIST,
            troopDefs: TROOP_DEFS,
            getHeroPower,
            isVolcanoRuler: isOwnTribeVolcanoRuler(),
            vipPowerPct: getVipBonuses().troopPowerPct || 0
          });
        }

        // computeGatherCarryCapacity imported from ./worldHuntAndCombat

        function initGatherDraft(nodeId) {
          const busyHeroes = getDeployedHeroIds();
          const unlocked = HEROES_LIST.filter(
            (h) => state.heroes && state.heroes[h.id] && state.heroes[h.id].unlocked && !busyHeroes.has(h.id)
          ).sort((a, b) => getHeroPower(b, state.heroes[b.id]) - getHeroPower(a, state.heroes[a.id]));
          const picked = [];
          const usedRoles = new Set();
          for (const h of unlocked) {
            if (picked.length >= 3) break;
            if (!usedRoles.has(h.role)) {
              usedRoles.add(h.role);
              picked.push(h.id);
            }
          }
          for (const h of unlocked) {
            if (picked.length >= 3) break;
            if (!picked.includes(h.id)) picked.push(h.id);
          }
          gatherDraft = {
            nodeId,
            heroIds: picked,
            troops: {
              slinger: getAvailableTroopCount('slinger'),
              clubman: getAvailableTroopCount('clubman'),
              dinorider: getAvailableTroopCount('dinorider')
            }
          };
        }

        function toggleGatherDraftHero(heroId) {
          const def = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          if (!def || !hState || !hState.unlocked) return;
          if (getDeployedHeroIds().has(heroId)) {
            SoundFX.play('error');
            showToast(`${def.name} ist bereits auf einem anderen Marsch im Einsatz.`, 'warn');
            return;
          }
          const idx = gatherDraft.heroIds.indexOf(heroId);
          if (idx >= 0) {
            gatherDraft.heroIds.splice(idx, 1);
            SoundFX.play('tap');
            renderSheet();
            return;
          }
          if (gatherDraft.heroIds.length >= 3) {
            SoundFX.play('error');
            showToast('Maximal 3 Helden pro Sammeltrupp möglich.', 'warn');
            return;
          }
          gatherDraft.heroIds.push(heroId);
          SoundFX.play('tap');
          renderSheet();
        }

        function adjustGatherDraftTroop(troopType, delta) {
          if (!TROOP_DEFS[troopType]) return;
          const avail = getAvailableTroopCount(troopType);
          const cur = gatherDraft.troops[troopType] || 0;
          gatherDraft.troops[troopType] = Math.max(0, Math.min(avail, cur + delta));
          SoundFX.play('tap');
          renderSheet();
        }

        function setGatherDraftTroopMax(troopType) {
          if (!TROOP_DEFS[troopType]) return;
          gatherDraft.troops[troopType] = getAvailableTroopCount(troopType);
          SoundFX.play('tap');
          renderSheet();
        }

        function fillGatherDraftAllTroops() {
          for (const key of Object.keys(TROOP_DEFS)) {
            gatherDraft.troops[key] = getAvailableTroopCount(key);
          }
          SoundFX.play('tap');
          renderSheet();
        }

        function clearGatherDraftTroops() {
          for (const key of Object.keys(TROOP_DEFS)) {
            gatherDraft.troops[key] = 0;
          }
          SoundFX.play('tap');
          renderSheet();
        }

        function applyPvpCasualtiesToMarch(march, lossRate, fromVolcano = false) {
          return executePvpCasualtiesToMarch({
            march,
            lossRate,
            fromVolcano,
            state,
            troopDefs: TROOP_DEFS,
            getInfirmaryFreeBeds
          });
        }

        // formatCasualtyNote imported from ./worldHuntAndCombat

        function launchWorldMarch(nodeId) {
          const info = getWorldNodeInfo(nodeId);
          if (!info) return;
          const nState = getWorldNodeState(nodeId);
          if (nState.remaining <= 0) {
            SoundFX.play('error');
            showToast('Diese Sammelstelle ist bereits erschöpft.', 'warn');
            return;
          }
          if (getActiveMarchForNode(nodeId)) {
            SoundFX.play('error');
            showToast('Hier ist bereits ein eigener Sammeltrupp unterwegs.', 'warn');
            return;
          }
          if (state.worldMarches.length >= getMaxWorldMarches()) {
            SoundFX.play('error');
            showToast(`Alle ${getMaxWorldMarches()} Marschwarteschlange(n) belegt. Baue das Signalfeuer aus für mehr Plätze!`, 'warn');
            return;
          }

          // Validierung: bis zu 3 freie Helden + freie Soldaten (oder Dorfbewohner als Fallback)
          const busyHeroes = getDeployedHeroIds();
          const validHeroes = [];
          for (const hId of gatherDraft.heroIds || []) {
            const hDef = HEROES_LIST.find((h) => h.id === hId);
            const hSt = state.heroes && state.heroes[hId];
            if (!hDef || !hSt || !hSt.unlocked || busyHeroes.has(hId)) continue;
            if (validHeroes.includes(hId)) continue;
            if (validHeroes.length >= 3) break;
            validHeroes.push(hId);
          }

          const sendTroops = {
            slinger: Math.min(getAvailableTroopCount('slinger'), Math.max(0, Math.floor(gatherDraft.troops.slinger || 0))),
            clubman: Math.min(getAvailableTroopCount('clubman'), Math.max(0, Math.floor(gatherDraft.troops.clubman || 0))),
            dinorider: Math.min(getAvailableTroopCount('dinorider'), Math.max(0, Math.floor(gatherDraft.troops.dinorider || 0)))
          };
          const totalSoldiers = sendTroops.slinger + sendTroops.clubman + sendTroops.dinorider;
          const usingCombatSquad = validHeroes.length > 0 || totalSoldiers > 0;
          const workersNeeded = usingCombatSquad ? 0 : info.workersNeeded;

          if (!usingCombatSquad && getFreePop() < workersNeeded) {
            SoundFX.play('error');
            showToast(`Wähle Helden/Soldaten oder stelle ${workersNeeded} freie Dorfbewohner bereit.`, 'err');
            return;
          }

          const enemyOcc = getEnemyNodeOccupant(nodeId);
          if (enemyOcc && !usingCombatSquad) {
            SoundFX.play('error');
            showToast(`„${info.name}“ ist von ${enemyOcc.tribeName} besetzt! Wähle Helden oder Soldaten zum Angreifen.`, 'err');
            return;
          }

          const now = Date.now();
          const nodePos = getNodePos(nodeId) || info;
          const travelSec = getWorldMarchTravelSec(nodePos);
          const carryCap = computeGatherCarryCapacity(info, validHeroes, sendTroops);
          const targetAmount = Math.min(nState.remaining, carryCap);
          const gatherSec = getWorldGatherDurationSec(info, targetAmount, validHeroes, sendTroops);
          const powerInfo = computeGatherSquadPower(validHeroes, sendTroops, workersNeeded);

          const gatherId = `wm_${now}_${Math.floor(Math.random() * 999)}`;
          state.worldMarches.push({
            id: gatherId,
            kind: 'gather',
            nodeId: info.id,
            targetName: info.name,
            targetResource: info.resource,
            targetLevel: info.level,
            targetX: nodePos.xPct,
            targetY: nodePos.yPct,
            workers: workersNeeded,
            heroes: validHeroes,
            troops: sendTroops,
            squadPower: powerInfo.total,
            phase: 'marching_out',
            startedAt: now,
            phaseEndsAt: now + travelSec * 1000,
            travelSec,
            gatherSec,
            targetAmount,
            carriedAmount: 0,
            arrivalPending: false
          });

          if (window.DinoMultiplayer) {
            const home = getHomePos();
            window.DinoMultiplayer.broadcastMarch({
              marchId: gatherId,
              kind: 'gather',
              fromX: home.xPct,
              fromY: home.yPct,
              toX: nodePos.xPct,
              toY: nodePos.yPct,
              targetLabel: enemyOcc ? `⚔ Angriff: ${info.name}` : info.name,
              durationMs: (travelSec * 2 + gatherSec) * 1000
            });
          }

          SoundFX.play('horn');
          if (enemyOcc) {
            showToast(
              `⚔ Kampftrupp (${validHeroes.length} Helden · ${totalSoldiers} Soldaten · ${fmtNum(powerInfo.total)} KK) greift ${enemyOcc.tribeName} bei „${info.name}“ an!`,
              'warn'
            );
          } else if (usingCombatSquad) {
            showToast(
              `Sammeltrupp (${validHeroes.length} Helden · ${totalSoldiers} Soldaten) marschiert zu „${info.name}“!`,
              'ok'
            );
          } else {
            showToast(`${workersNeeded} Sammler marschieren zu „${info.name}“!`, 'ok');
          }
          saveState();
          renderAll();
        }

        async function resolveGatherNodeArrival(march) {
          if (!march || march.arrivalPending) return;
          march.arrivalPending = true;
          march.phase = 'occupying';
          const nodeName = march.targetName || (getWorldNodeInfo(march.nodeId)?.name || 'Sammelstelle');

          try {
            if (window.DinoMultiplayer && typeof window.DinoMultiplayer.occupyResourceNode === 'function') {
              const resp = await window.DinoMultiplayer.occupyResourceNode({
                nodeId: march.nodeId,
                marchId: march.id,
                targetAmount: march.targetAmount,
                gatherSec: march.gatherSec,
                squadPower: march.squadPower || 50,
                heroIds: march.heroes || [],
                troops: march.troops || { slinger: 0, clubman: 0, dinorider: 0 }
              });

              const now = Date.now();
              if (resp && resp.contest) {
                const cas = applyPvpCasualtiesToMarch(march, resp.contest.attackerLossRate || 0);
                const casNote = formatCasualtyNote(cas);
                if (resp.contest.attackerWon) {
                  const nState = getWorldNodeState(march.nodeId);
                  if (nState && resp.contest.defenderCollectedBeforeEviction > 0) {
                    nState.remaining = Math.max(1, nState.remaining - resp.contest.defenderCollectedBeforeEviction);
                    march.targetAmount = Math.min(march.targetAmount, nState.remaining);
                  }
                  march.phase = 'gathering';
                  march.startedAt = now;
                  march.phaseEndsAt = now + march.gatherSec * 1000;
                  SoundFX.play('upgrade');
                  showToast(
                    `⚔ Sieg bei „${nodeName}“! ${resp.contest.defenderTribeName} vertrieben — dein Trupp sammelt jetzt!${casNote}`,
                    'ok'
                  );
                } else {
                  march.carriedAmount = 0;
                  march.phase = 'marching_back';
                  march.startedAt = now;
                  march.phaseEndsAt = now + march.travelSec * 1000;
                  SoundFX.play('error');
                  showToast(
                    `⚔ Angriff auf „${nodeName}“ abgewehrt! ${resp.contest.defenderTribeName} war stärker.${casNote}`,
                    'warn'
                  );
                }
              } else {
                march.phase = 'gathering';
                march.startedAt = now;
                march.phaseEndsAt = now + march.gatherSec * 1000;
              }
            } else {
              const now = Date.now();
              march.phase = 'gathering';
              march.startedAt = now;
              march.phaseEndsAt = now + march.gatherSec * 1000;
            }
          } catch {
            const now = Date.now();
            march.phase = 'gathering';
            march.startedAt = now;
            march.phaseEndsAt = now + march.gatherSec * 1000;
          } finally {
            march.arrivalPending = false;
            saveState();
            renderAll();
          }
        }

        /* =====================================================================
           ZENTRALER VULKAN ("VULKAN-ZITADELLE") — 4-WOCHEN-SERVERKAMPF
           ===================================================================== */
        const VOLCANO_POS = { xPct: 50, yPct: 50, wx: 600, wy: 600, coordX: 600, coordY: 600 };
        const VOLCANO_CYCLE_INTERVAL_MS = 28 * 24 * 60 * 60 * 1000;
        const VOLCANO_BATTLE_DURATION_MS = 6 * 60 * 60 * 1000;

        function getVolcanoState() {
          const now = Date.now();
          const srv = mpWorld.volcano;
          if (srv) {
            let phase = srv.phase;
            let battleEndsAt = Number(srv.battleEndsAt) || now + VOLCANO_BATTLE_DURATION_MS;
            let nextBattleAt = Number(srv.nextBattleStartAt || srv.nextBattleAt) || now + VOLCANO_CYCLE_INTERVAL_MS;
            if (phase === 'battle' && now >= battleEndsAt) {
              phase = 'peace';
            } else if (phase === 'peace' && now >= nextBattleAt) {
              phase = 'battle';
              battleEndsAt = nextBattleAt + VOLCANO_BATTLE_DURATION_MS;
            }
            return { ...srv, phase, battleEndsAt, nextBattleAt, nextBattleStartAt: nextBattleAt };
          }
          return {
            cycleNumber: 1,
            cycleIntervalMs: VOLCANO_CYCLE_INTERVAL_MS,
            battleDurationMs: VOLCANO_BATTLE_DURATION_MS,
            phase: 'battle',
            cycleStartedAt: now,
            battleEndsAt: now + VOLCANO_BATTLE_DURATION_MS,
            nextBattleAt: now + VOLCANO_CYCLE_INTERVAL_MS,
            nextBattleStartAt: now + VOLCANO_CYCLE_INTERVAL_MS,
            holderUid: null,
            holderTribeName: null,
            garrisonPower: 380,
            garrisonHeroNames: ['Vulkan-Wächter'],
            garrisonTroops: { slinger: 0, clubman: 0, dinorider: 0 },
            holderSince: null,
            recentBattles: [],
            updatedAt: now
          };
        }

        function isOwnTribeVolcanoRuler() {
          const v = mpWorld.volcano;
          const ownUid = mpWorld.session ? mpWorld.session.uid : null;
          return Boolean(v && ownUid && v.holderUid && v.holderUid === ownUid);
        }

        function getActiveVolcanoAllianceBuffs() {
          const v = mpWorld.volcano;
          const ownUid = mpWorld.session ? mpWorld.session.uid : null;
          const myAli = getMyAllianceLive();
          const rawBuffs = v ? (v.activeBuffs || computeVolcanoAllianceBuffs(v)) : null;
          if (!v || !v.holderUid || !rawBuffs || !rawBuffs.active) {
            return {
              active: false,
              isOwnBeneficiary: false,
              isAllianceShared: false,
              resourceProdPct: 0,
              troopSpeedPct: 0,
              tier: 0,
              tierLabel: 'Unbesetzt',
              holderAllianceTag: null,
              holderAllianceName: null,
              breakdown: []
            };
          }
          const isOwnRuler = Boolean(ownUid && v.holderUid === ownUid);
          const isAllianceBeneficiary = Boolean(
            myAli &&
              rawBuffs.holderAllianceId &&
              myAli.allianceId === rawBuffs.holderAllianceId
          );
          const isBeneficiary = isOwnRuler || isAllianceBeneficiary;
          return {
            ...rawBuffs,
            active: isBeneficiary && (rawBuffs.resourceProdPct > 0 || rawBuffs.troopSpeedPct > 0),
            isOwnBeneficiary: isBeneficiary,
            isAllianceShared: isAllianceBeneficiary,
            resourceProdPct: isBeneficiary ? rawBuffs.resourceProdPct : 0,
            troopSpeedPct: isBeneficiary ? rawBuffs.troopSpeedPct : 0
          };
        }

        function getVolcanoHolderStatus(v) {
          const ownUid = mpWorld.session ? mpWorld.session.uid : null;
          if (!v || !v.holderUid) return 'neutral';
          if (ownUid && v.holderUid === ownUid) return 'own';
          const myAli = getMyAllianceLive();
          if (myAli && v.holderAllianceId && myAli.allianceId === v.holderAllianceId) return 'alliance';
          return 'enemy';
        }

        function fmtVolcanoCountdown(ms) {
          const totalSec = Math.max(0, Math.floor(ms / 1000));
          const days = Math.floor(totalSec / 86400);
          const hours = Math.floor((totalSec % 86400) / 3600);
          const mins = Math.floor((totalSec % 3600) / 60);
          const secs = totalSec % 60;
          if (days > 0) {
            return `${days}T ${String(hours).padStart(2, '0')}Std ${String(mins).padStart(2, '0')}Min`;
          }
          return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }

        function getActiveMarchForVolcano() {
          return (state.worldMarches || []).find((m) => m.kind === 'volcano') || null;
        }

        function ensureVolcanoMobilizationState() {
          if (!state.volcanoMobilization || typeof state.volcanoMobilization !== 'object') {
            state.volcanoMobilization = {
              configured: false,
              heroIds: [],
              troops: { slinger: 0, clubman: 0, dinorider: 0 }
            };
          }
          if (!Array.isArray(state.volcanoMobilization.heroIds)) {
            state.volcanoMobilization.heroIds = [];
          }
          if (!state.volcanoMobilization.troops || typeof state.volcanoMobilization.troops !== 'object') {
            state.volcanoMobilization.troops = { slinger: 0, clubman: 0, dinorider: 0 };
          }
          for (const key of Object.keys(TROOP_DEFS)) {
            state.volcanoMobilization.troops[key] = Math.max(0, Math.floor(Number(state.volcanoMobilization.troops[key] || 0)));
          }
          return state.volcanoMobilization;
        }

        function syncVolcanoDraftToState() {
          const mob = ensureVolcanoMobilizationState();
          mob.configured = true;
          mob.heroIds = Array.isArray(volcanoDraft.heroIds) ? volcanoDraft.heroIds.slice(0, 3) : [];
          mob.troops = {
            slinger: Math.max(0, Math.floor(Number(volcanoDraft.troops?.slinger || 0))),
            clubman: Math.max(0, Math.floor(Number(volcanoDraft.troops?.clubman || 0))),
            dinorider: Math.max(0, Math.floor(Number(volcanoDraft.troops?.dinorider || 0)))
          };
          saveState();
          if (typeof emitSnapshot === 'function') emitSnapshot();
        }

        function getAutoPickedVolcanoHeroes() {
          const busyHeroes = getDeployedHeroIds();
          const unlocked = HEROES_LIST.filter(
            (h) => state.heroes && state.heroes[h.id] && state.heroes[h.id].unlocked && !busyHeroes.has(h.id)
          ).sort((a, b) => getHeroPower(b, state.heroes[b.id]) - getHeroPower(a, state.heroes[a.id]));
          const picked = [];
          const usedRoles = new Set();
          for (const h of unlocked) {
            if (picked.length >= 3) break;
            if (!usedRoles.has(h.role)) {
              usedRoles.add(h.role);
              picked.push(h.id);
            }
          }
          for (const h of unlocked) {
            if (picked.length >= 3) break;
            if (!picked.includes(h.id)) picked.push(h.id);
          }
          return picked;
        }

        function ensureVolcanoGarrisonState() {
          if (!state.volcanoGarrison || typeof state.volcanoGarrison !== 'object') {
            state.volcanoGarrison = {
              active: false,
              cycleNumber: 1,
              since: null,
              heroIds: [],
              heroNames: [],
              troops: { slinger: 0, clubman: 0, dinorider: 0 },
              squadPower: 0
            };
          }
          if (!Array.isArray(state.volcanoGarrison.heroIds)) state.volcanoGarrison.heroIds = [];
          if (!Array.isArray(state.volcanoGarrison.heroNames)) state.volcanoGarrison.heroNames = [];
          if (!state.volcanoGarrison.troops || typeof state.volcanoGarrison.troops !== 'object') {
            state.volcanoGarrison.troops = { slinger: 0, clubman: 0, dinorider: 0 };
          }
          for (const key of Object.keys(TROOP_DEFS)) {
            state.volcanoGarrison.troops[key] = Math.max(0, Math.floor(Number(state.volcanoGarrison.troops[key] || 0)));
          }
          if (!Array.isArray(state.processedVolcanoBattleIds)) {
            state.processedVolcanoBattleIds = [];
          }
          return state.volcanoGarrison;
        }

        function clearVolcanoGarrisonState() {
          const g = ensureVolcanoGarrisonState();
          g.active = false;
          g.since = null;
          g.heroIds = [];
          g.heroNames = [];
          g.troops = { slinger: 0, clubman: 0, dinorider: 0 };
          g.squadPower = 0;
        }

        function markVolcanoBattleProcessed(battleId) {
          if (!battleId) return;
          ensureVolcanoGarrisonState();
          if (!state.processedVolcanoBattleIds.includes(battleId)) {
            state.processedVolcanoBattleIds.push(battleId);
            if (state.processedVolcanoBattleIds.length > 48) {
              state.processedVolcanoBattleIds = state.processedVolcanoBattleIds.slice(-48);
            }
          }
        }

        function isHeroInVolcanoGarrison(heroId) {
          const g = state.volcanoGarrison;
          return Boolean(g && g.active && Array.isArray(g.heroIds) && g.heroIds.includes(heroId));
        }

        function getVolcanoGarrisonSnapshot() {
          const g = ensureVolcanoGarrisonState();
          const troops = {
            slinger: g.active ? Math.max(0, Math.floor(Number(g.troops.slinger || 0))) : 0,
            clubman: g.active ? Math.max(0, Math.floor(Number(g.troops.clubman || 0))) : 0,
            dinorider: g.active ? Math.max(0, Math.floor(Number(g.troops.dinorider || 0))) : 0
          };
          const totalTroops = troops.slinger + troops.clubman + troops.dinorider;
          const heroIds = g.active ? g.heroIds.slice(0, 3) : [];
          const heroNames = g.active
            ? g.heroNames.length > 0
              ? g.heroNames.slice(0, 3)
              : heroIds.map((id) => HEROES_LIST.find((h) => h.id === id)?.name || id)
            : [];
          return {
            active: Boolean(g.active),
            troops,
            totalTroops,
            heroIds,
            heroNames,
            squadPower: g.active ? Math.max(0, Math.round(Number(g.squadPower || 0))) : 0,
            since: g.active && g.since ? g.since : null
          };
        }

        function applyExactCasualtiesToTroops(losses, routeAllToInfirmary, fromVolcano = false) {
          const result = { lostTotal: 0, injuredTotal: 0, fallenTotal: 0 };
          if (!losses || typeof losses !== 'object') return result;
          if (!state.troops) state.troops = { slinger: 0, clubman: 0, dinorider: 0 };
          if (!state.injuredTroops) state.injuredTroops = { slinger: 0, clubman: 0, dinorider: 0 };
          if (!state.volcanoInjuredTroops) state.volcanoInjuredTroops = { slinger: 0, clubman: 0, dinorider: 0 };
          if (!state.fallenTroops) state.fallenTroops = { slinger: 0, clubman: 0, dinorider: 0 };

          for (const key of Object.keys(TROOP_DEFS)) {
            const rawLost = Math.max(0, Math.floor(Number(losses[key] || 0)));
            const owned = Math.max(0, Math.floor(Number(state.troops[key] || 0)));
            const actualLost = Math.min(owned, rawLost);
            if (actualLost <= 0) continue;

            state.troops[key] = Math.max(0, owned - actualLost);
            result.lostTotal += actualLost;

            if (routeAllToInfirmary) {
              // Bei abgewehrten Angriffen auf den Vulkan landen die verletzten Verteidiger
              // direkt im Krankenhaus (Krankenzelt) des Besetzers.
              state.injuredTroops[key] = (state.injuredTroops[key] || 0) + actualLost;
              if (fromVolcano) {
                state.volcanoInjuredTroops[key] = (state.volcanoInjuredTroops[key] || 0) + actualLost;
              }
              result.injuredTotal += actualLost;
            } else {
              const freeBeds = getInfirmaryFreeBeds();
              const toInfirmary = Math.min(actualLost, freeBeds);
              const toGraveyard = actualLost - toInfirmary;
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
          }
          return result;
        }

        function reconcileVolcanoGarrisonWithServer(volcano) {
          const myUid = mpWorld.session ? mpWorld.session.uid : null;
          if (!volcano || !myUid) return;
          const g = ensureVolcanoGarrisonState();
          let changed = false;

          // 1. Unverarbeitete Kämpfe gegen unsere Vulkan-Garnison in chronologischer Reihenfolge verarbeiten
          const battles = Array.isArray(volcano.recentBattles) ? [...volcano.recentBattles].reverse() : [];
          for (const b of battles) {
            if (!b || !b.battleId) continue;
            if (b.defenderUid !== myUid || b.reinforced) continue;
            if (state.processedVolcanoBattleIds.includes(b.battleId)) continue;
            markVolcanoBattleProcessed(b.battleId);
            changed = true;

            const rawWounded = b.defenderWounded || { slinger: 0, clubman: 0, dinorider: 0 };
            const clampedWounded = {
              slinger: Math.min(g.active ? g.troops.slinger : state.troops.slinger || 0, Math.max(0, Math.floor(Number(rawWounded.slinger || 0)))),
              clubman: Math.min(g.active ? g.troops.clubman : state.troops.clubman || 0, Math.max(0, Math.floor(Number(rawWounded.clubman || 0)))),
              dinorider: Math.min(g.active ? g.troops.dinorider : state.troops.dinorider || 0, Math.max(0, Math.floor(Number(rawWounded.dinorider || 0))))
            };

            if (!b.attackerWon) {
              // Nicht siegreicher Angriff: Ein Teil der stationierten Besetzer-Soldaten wird verletzt
              // und landet direkt im Krankenhaus (Krankenzelt) des Besetzers; Rest bleibt im Vulkan.
              const cas = applyExactCasualtiesToTroops(clampedWounded, true, true);
              if (g.active) {
                g.troops.slinger = Math.max(0, (g.troops.slinger || 0) - clampedWounded.slinger);
                g.troops.clubman = Math.max(0, (g.troops.clubman || 0) - clampedWounded.clubman);
                g.troops.dinorider = Math.max(0, (g.troops.dinorider || 0) - clampedWounded.dinorider);
                g.squadPower = Math.max(0, Math.round(Number(volcano.garrisonPower || g.squadPower || 0)));
              }
              SoundFX.play('complete');
              showToast(
                cas.injuredTotal > 0
                  ? `🛡 Angriff von „${b.attackerTribeName || 'Fremder Stamm'}“ auf deine Vulkan-Zitadelle abgewehrt! ${cas.injuredTotal} Soldaten wurden verletzt und ins Krankenzelt gebracht.`
                  : `🛡 Angriff von „${b.attackerTribeName || 'Fremder Stamm'}“ auf deine Vulkan-Zitadelle erfolgreich abgewehrt!`,
                'ok'
              );
            } else {
              // Besetzer wurde herausgeworfen: Verletzte ins Krankenzelt/Friedhof, Überlebende & Helden kehren heim
              const cas = applyExactCasualtiesToTroops(clampedWounded, false, true);
              const casNote = formatCasualtyNote(cas);
              clearVolcanoGarrisonState();
              SoundFX.play('error');
              showToast(
                `⚔ „${b.attackerTribeName || 'Fremder Stamm'}“ hat deine Garnison aus der Vulkan-Zitadelle vertrieben! Deine überlebenden Helden und Soldaten sind ins Dorf zurückgekehrt${casNote}.`,
                'warn'
              );
            }
          }

          // 2. Autoritativer Abgleich mit aktuellem Server-Herrscher
          if (volcano.holderUid === myUid) {
            const srvTroops = volcano.garrisonTroops || { slinger: 0, clubman: 0, dinorider: 0 };
            const srvHeroIds = Array.isArray(volcano.garrisonHeroIds) ? volcano.garrisonHeroIds.slice(0, 3) : [];
            const srvHeroNames = Array.isArray(volcano.garrisonHeroNames) ? volcano.garrisonHeroNames.slice(0, 3) : [];
            const syncedTroops = {
              slinger: Math.min(state.troops?.slinger || 0, Math.max(0, Math.floor(Number(srvTroops.slinger || 0)))),
              clubman: Math.min(state.troops?.clubman || 0, Math.max(0, Math.floor(Number(srvTroops.clubman || 0)))),
              dinorider: Math.min(state.troops?.dinorider || 0, Math.max(0, Math.floor(Number(srvTroops.dinorider || 0))))
            };
            const validHeroIds = srvHeroIds.filter((id) => state.heroes && state.heroes[id] && state.heroes[id].unlocked);
            const nextHeroIds = validHeroIds.length > 0 ? validHeroIds : g.heroIds;
            const nextHeroNames = srvHeroNames.length > 0 ? srvHeroNames : g.heroNames;
            const nextPower = Math.max(0, Math.round(Number(volcano.garrisonPower || g.squadPower || 0)));

            if (
              !g.active ||
              g.troops.slinger !== syncedTroops.slinger ||
              g.troops.clubman !== syncedTroops.clubman ||
              g.troops.dinorider !== syncedTroops.dinorider ||
              g.squadPower !== nextPower ||
              g.heroIds.length !== nextHeroIds.length
            ) {
              g.active = true;
              g.cycleNumber = volcano.cycleNumber || g.cycleNumber || 1;
              g.since = volcano.holderSince || g.since || Date.now();
              g.heroIds = nextHeroIds;
              g.heroNames = nextHeroNames;
              g.troops = syncedTroops;
              g.squadPower = nextPower;
              changed = true;
            }
          } else if (g.active) {
            // Nicht mehr Herrscher -> stationierte Helden & Soldaten sofort wieder freigeben
            clearVolcanoGarrisonState();
            changed = true;
          }

          if (changed) {
            saveState();
            renderAll();
            if (typeof emitSnapshot === 'function') emitSnapshot();
          }
        }

        function getVolcanoMobilizationSnapshot() {
          const totalTroops = {
            slinger: Math.max(0, Math.floor(Number(state?.troops?.slinger || 0))),
            clubman: Math.max(0, Math.floor(Number(state?.troops?.clubman || 0))),
            dinorider: Math.max(0, Math.floor(Number(state?.troops?.dinorider || 0)))
          };
          const availableTroops = {
            slinger: getAvailableTroopCount('slinger'),
            clubman: getAvailableTroopCount('clubman'),
            dinorider: getAvailableTroopCount('dinorider')
          };
          const availableTotal = availableTroops.slinger + availableTroops.clubman + availableTroops.dinorider;
          const garrison = getVolcanoGarrisonSnapshot();
          const injuredTotal = getTotalInjuredTroops();

          const activeMarch = getActiveMarchForVolcano();
          if (activeMarch) {
            const mTroops = {
              slinger: Math.max(0, Math.floor(Number(activeMarch.troops?.slinger || 0))),
              clubman: Math.max(0, Math.floor(Number(activeMarch.troops?.clubman || 0))),
              dinorider: Math.max(0, Math.floor(Number(activeMarch.troops?.dinorider || 0)))
            };
            const mTotal = mTroops.slinger + mTroops.clubman + mTroops.dinorider;
            const mHeroNames = Array.isArray(activeMarch.heroNames) && activeMarch.heroNames.length
              ? activeMarch.heroNames.slice(0, 3)
              : (activeMarch.heroes || [])
                  .map((hId) => HEROES_LIST.find((h) => h.id === hId)?.name || hId)
                  .slice(0, 3);
            return {
              status: 'marching',
              marchPhase: activeMarch.phase || 'marching_out',
              assignedTroops: mTroops,
              availableTroops,
              totalTroops,
              assignedTotal: mTotal,
              availableTotal: availableTotal + mTotal,
              assignedHeroes: mHeroNames.length,
              assignedHeroNames: mHeroNames,
              maxHeroes: 3,
              squadPower: Math.max(0, Math.round(Number(activeMarch.squadPower || 0))),
              garrison,
              injuredTotal
            };
          }

          const mob = ensureVolcanoMobilizationState();
          const busyHeroes = getDeployedHeroIds();
          const validHeroes = (mob.heroIds || [])
            .filter((hId) => !busyHeroes.has(hId) && state.heroes && state.heroes[hId] && state.heroes[hId].unlocked)
            .slice(0, 3);
          const assignedTroops = {
            slinger: Math.min(availableTroops.slinger, Math.max(0, mob.troops.slinger || 0)),
            clubman: Math.min(availableTroops.clubman, Math.max(0, mob.troops.clubman || 0)),
            dinorider: Math.min(availableTroops.dinorider, Math.max(0, mob.troops.dinorider || 0))
          };
          const assignedTotal = assignedTroops.slinger + assignedTroops.clubman + assignedTroops.dinorider;
          const assignedHeroNames = validHeroes
            .map((hId) => HEROES_LIST.find((h) => h.id === hId)?.name || hId)
            .slice(0, 3);
          const squadPower =
            validHeroes.length > 0 || assignedTotal > 0
              ? computeGatherSquadPower(validHeroes, assignedTroops, 0).total
              : 0;

          return {
            status: assignedTotal > 0 || validHeroes.length > 0 ? 'ready' : 'idle',
            marchPhase: null,
            assignedTroops,
            availableTroops,
            totalTroops,
            assignedTotal,
            availableTotal,
            assignedHeroes: validHeroes.length,
            assignedHeroNames,
            maxHeroes: 3,
            squadPower,
            garrison,
            injuredTotal
          };
        }

        function initVolcanoDraft() {
          const mob = ensureVolcanoMobilizationState();
          const busyHeroes = getDeployedHeroIds();
          if (mob.configured) {
            const validHeroes = (mob.heroIds || [])
              .filter((hId) => !busyHeroes.has(hId) && state.heroes && state.heroes[hId] && state.heroes[hId].unlocked)
              .slice(0, 3);
            volcanoDraft = {
              heroIds: validHeroes,
              troops: {
                slinger: Math.min(getAvailableTroopCount('slinger'), mob.troops.slinger || 0),
                clubman: Math.min(getAvailableTroopCount('clubman'), mob.troops.clubman || 0),
                dinorider: Math.min(getAvailableTroopCount('dinorider'), mob.troops.dinorider || 0)
              }
            };
            return;
          }
          const picked = getAutoPickedVolcanoHeroes();
          volcanoDraft = {
            heroIds: picked,
            troops: {
              slinger: getAvailableTroopCount('slinger'),
              clubman: getAvailableTroopCount('clubman'),
              dinorider: getAvailableTroopCount('dinorider')
            }
          };
          syncVolcanoDraftToState();
        }

        function toggleVolcanoDraftHero(heroId) {
          const def = HEROES_LIST.find((h) => h.id === heroId);
          const hState = state.heroes && state.heroes[heroId];
          if (!def || !hState || !hState.unlocked) return;
          if (getDeployedHeroIds().has(heroId)) {
            SoundFX.play('error');
            showToast(`${def.name} ist bereits auf einem anderen Marsch im Einsatz.`, 'warn');
            return;
          }
          const idx = volcanoDraft.heroIds.indexOf(heroId);
          if (idx >= 0) {
            volcanoDraft.heroIds.splice(idx, 1);
            syncVolcanoDraftToState();
            SoundFX.play('tap');
            renderSheet();
            return;
          }
          if (volcanoDraft.heroIds.length >= 3) {
            SoundFX.play('error');
            showToast('Maximal 3 Helden für den Vulkan-Sturmangriff möglich.', 'warn');
            return;
          }
          volcanoDraft.heroIds.push(heroId);
          syncVolcanoDraftToState();
          SoundFX.play('tap');
          renderSheet();
        }

        function hydrateVolcanoDraftFromState() {
          const mob = ensureVolcanoMobilizationState();
          if (mob.configured) {
            const busyHeroes = getDeployedHeroIds();
            volcanoDraft.heroIds = (mob.heroIds || [])
              .filter((hId) => !busyHeroes.has(hId) && state.heroes && state.heroes[hId] && state.heroes[hId].unlocked)
              .slice(0, 3);
            volcanoDraft.troops = {
              slinger: Math.min(getAvailableTroopCount('slinger'), mob.troops.slinger || 0),
              clubman: Math.min(getAvailableTroopCount('clubman'), mob.troops.clubman || 0),
              dinorider: Math.min(getAvailableTroopCount('dinorider'), mob.troops.dinorider || 0)
            };
          } else if (!volcanoDraft.heroIds || volcanoDraft.heroIds.length === 0) {
            volcanoDraft.heroIds = getAutoPickedVolcanoHeroes();
          }
        }

        function adjustVolcanoDraftTroop(troopType, delta) {
          if (!TROOP_DEFS[troopType]) return;
          hydrateVolcanoDraftFromState();
          const avail = getAvailableTroopCount(troopType);
          const cur = volcanoDraft.troops[troopType] || 0;
          volcanoDraft.troops[troopType] = Math.max(0, Math.min(avail, cur + delta));
          syncVolcanoDraftToState();
          SoundFX.play('tap');
          if (openSheet && openSheet.type === 'volcano') renderSheet();
        }

        function setVolcanoDraftTroopMax(troopType) {
          if (!TROOP_DEFS[troopType]) return;
          hydrateVolcanoDraftFromState();
          volcanoDraft.troops[troopType] = getAvailableTroopCount(troopType);
          syncVolcanoDraftToState();
          SoundFX.play('tap');
          if (openSheet && openSheet.type === 'volcano') renderSheet();
        }

        function fillVolcanoDraftAllTroops() {
          hydrateVolcanoDraftFromState();
          if (!volcanoDraft.heroIds || volcanoDraft.heroIds.length === 0) {
            volcanoDraft.heroIds = getAutoPickedVolcanoHeroes();
          }
          for (const key of Object.keys(TROOP_DEFS)) {
            volcanoDraft.troops[key] = getAvailableTroopCount(key);
          }
          syncVolcanoDraftToState();
          SoundFX.play('tap');
          if (openSheet && openSheet.type === 'volcano') renderSheet();
        }

        function clearVolcanoDraftTroops() {
          hydrateVolcanoDraftFromState();
          for (const key of Object.keys(TROOP_DEFS)) {
            volcanoDraft.troops[key] = 0;
          }
          syncVolcanoDraftToState();
          SoundFX.play('tap');
          if (openSheet && openSheet.type === 'volcano') renderSheet();
        }

        function launchVolcanoMarch() {
          const v = getVolcanoState();
          if (v.phase !== 'battle') {
            SoundFX.play('error');
            showToast(`Der Kaldera-Schild ist aktiv! Nächster Server-Kampf in ${fmtVolcanoCountdown(v.nextBattleAt - Date.now())}.`, 'warn');
            return;
          }
          if (getActiveMarchForVolcano()) {
            SoundFX.play('error');
            showToast('Es ist bereits ein eigener Sturmtrupp auf dem Weg zur Vulkan-Zitadelle.', 'warn');
            return;
          }
          if (state.worldMarches.length >= getMaxWorldMarches()) {
            SoundFX.play('error');
            showToast(`Alle ${getMaxWorldMarches()} Marschwarteschlange(n) belegt.`, 'warn');
            return;
          }

          const busyHeroes = getDeployedHeroIds();
          const validHeroes = [];
          for (const hId of volcanoDraft.heroIds || []) {
            const hDef = HEROES_LIST.find((h) => h.id === hId);
            const hSt = state.heroes && state.heroes[hId];
            if (!hDef || !hSt || !hSt.unlocked || busyHeroes.has(hId)) continue;
            if (validHeroes.includes(hId)) continue;
            if (validHeroes.length >= 3) break;
            validHeroes.push(hId);
          }
          const sendTroops = {
            slinger: Math.min(getAvailableTroopCount('slinger'), Math.max(0, Math.floor(volcanoDraft.troops.slinger || 0))),
            clubman: Math.min(getAvailableTroopCount('clubman'), Math.max(0, Math.floor(volcanoDraft.troops.clubman || 0))),
            dinorider: Math.min(getAvailableTroopCount('dinorider'), Math.max(0, Math.floor(volcanoDraft.troops.dinorider || 0)))
          };
          const totalSoldiers = sendTroops.slinger + sendTroops.clubman + sendTroops.dinorider;
          if (validHeroes.length === 0 && totalSoldiers === 0) {
            SoundFX.play('error');
            showToast('Wähle mindestens einen Helden oder Soldaten für den Marsch zur Vulkan-Zitadelle!', 'err');
            return;
          }

          const now = Date.now();
          const travelSec = Math.max(8, Math.min(28, getWorldMarchTravelSec(VOLCANO_POS)));
          const powerInfo = computeGatherSquadPower(validHeroes, sendTroops, 0);
          const heroNames = validHeroes
            .map((hId) => HEROES_LIST.find((h) => h.id === hId)?.name || hId)
            .slice(0, 3);
          const isReinforce = getVolcanoHolderStatus(v) === 'own';

          const marchId = `vm_${now}_${Math.floor(Math.random() * 999)}`;
          state.worldMarches.push({
            id: marchId,
            kind: 'volcano',
            targetName: 'Vulkan-Zitadelle',
            targetX: VOLCANO_POS.xPct,
            targetY: VOLCANO_POS.yPct,
            heroes: validHeroes,
            heroNames,
            troops: sendTroops,
            squadPower: powerInfo.total,
            isReinforce,
            phase: 'marching_out',
            startedAt: now,
            phaseEndsAt: now + travelSec * 1000,
            travelSec,
            arrivalPending: false
          });

          if (window.DinoMultiplayer) {
            const home = getHomePos();
            window.DinoMultiplayer.broadcastMarch({
              marchId,
              kind: 'volcano',
              fromX: home.xPct,
              fromY: home.yPct,
              toX: VOLCANO_POS.xPct,
              toY: VOLCANO_POS.yPct,
              targetLabel: isReinforce ? '🛡 Vulkan-Garnison verstärken' : '🌋 Sturm auf Vulkan-Zitadelle',
              durationMs: travelSec * 2 * 1000
            });
          }

          SoundFX.play('horn');
          showToast(
            isReinforce
              ? `🛡 Verstärkung (${validHeroes.length} Helden · ${totalSoldiers} Soldaten · ${fmtNum(powerInfo.total)} KK) marschiert zur Vulkan-Zitadelle!`
              : `🌋 Sturmtrupp (${validHeroes.length} Helden · ${totalSoldiers} Soldaten · ${fmtNum(powerInfo.total)} KK) greift die Vulkan-Zitadelle an!`,
            'warn'
          );
          saveState();
          renderAll();
          if (openSheet && openSheet.type === 'volcano') renderVolcanoSheet();
        }

        async function resolveVolcanoArrival(march) {
          if (!march || march.arrivalPending) return;
          march.arrivalPending = true;
          march.phase = 'attacking';
          let stationedInVolcano = false;

          try {
            if (window.DinoMultiplayer && typeof window.DinoMultiplayer.attackVolcano === 'function') {
              const resp = await window.DinoMultiplayer.attackVolcano({
                squadPower: march.squadPower || 50,
                heroIds: march.heroes || [],
                heroNames: march.heroNames || [],
                troops: march.troops || { slinger: 0, clubman: 0, dinorider: 0 }
              });
              const now = Date.now();
              if (resp && resp.volcano) {
                mpWorld.volcano = resp.volcano;
              }
              if (resp && resp.battle && resp.battle.battleId) {
                markVolcanoBattleProcessed(resp.battle.battleId);
              }
              if (resp && resp.ok) {
                if (resp.reinforced) {
                  // Verstärkungstruppen & Helden bleiben direkt im Vulkan stationiert
                  const g = ensureVolcanoGarrisonState();
                  const srv = resp.volcano;
                  const mergedHeroIds = Array.isArray(srv?.garrisonHeroIds) && srv.garrisonHeroIds.length > 0
                    ? srv.garrisonHeroIds.slice(0, 3)
                    : Array.from(new Set([...(g.heroIds || []), ...(march.heroes || [])])).slice(0, 3);
                  const mergedHeroNames = Array.isArray(srv?.garrisonHeroNames) && srv.garrisonHeroNames.length > 0
                    ? srv.garrisonHeroNames.slice(0, 3)
                    : Array.from(new Set([...(g.heroNames || []), ...(march.heroNames || [])])).slice(0, 3);
                  g.active = true;
                  g.cycleNumber = srv?.cycleNumber || g.cycleNumber || 1;
                  g.since = srv?.holderSince || g.since || now;
                  g.heroIds = mergedHeroIds;
                  g.heroNames = mergedHeroNames;
                  g.troops = {
                    slinger: Math.min(state.troops?.slinger || 0, Math.max(0, Math.floor(Number(srv?.garrisonTroops?.slinger ?? ((g.troops.slinger || 0) + (march.troops?.slinger || 0)))))),
                    clubman: Math.min(state.troops?.clubman || 0, Math.max(0, Math.floor(Number(srv?.garrisonTroops?.clubman ?? ((g.troops.clubman || 0) + (march.troops?.clubman || 0)))))),
                    dinorider: Math.min(state.troops?.dinorider || 0, Math.max(0, Math.floor(Number(srv?.garrisonTroops?.dinorider ?? ((g.troops.dinorider || 0) + (march.troops?.dinorider || 0))))))
                  };
                  g.squadPower = Math.max(0, Math.round(Number(srv?.garrisonPower || resp.defenderPower || 0)));
                  stationedInVolcano = true;

                  const mob = ensureVolcanoMobilizationState();
                  mob.troops = { slinger: 0, clubman: 0, dinorider: 0 };
                  mob.heroIds = (mob.heroIds || []).filter((id) => !g.heroIds.includes(id));
                  volcanoDraft = { heroIds: [...mob.heroIds], troops: { slinger: 0, clubman: 0, dinorider: 0 } };

                  SoundFX.play('complete');
                  showToast(
                    `🛡 Vulkan-Garnison verstärkt! Deine Soldaten & Helden bleiben im Vulkan stationiert (KK ${fmtNum(g.squadPower)}).`,
                    'ok'
                  );
                } else if (resp.won) {
                  // Exakte Angreifer-Verluste synchron zum Server verbuchen; Überlebende bleiben im Vulkan stationiert!
                  const sent = {
                    slinger: Math.max(0, Math.floor(Number(march.troops?.slinger || 0))),
                    clubman: Math.max(0, Math.floor(Number(march.troops?.clubman || 0))),
                    dinorider: Math.max(0, Math.floor(Number(march.troops?.dinorider || 0)))
                  };
                  let cas;
                  let surviving;
                  if (resp.attackerSurvivingTroops) {
                    surviving = {
                      slinger: Math.max(0, Math.min(sent.slinger, Math.floor(Number(resp.attackerSurvivingTroops.slinger || 0)))),
                      clubman: Math.max(0, Math.min(sent.clubman, Math.floor(Number(resp.attackerSurvivingTroops.clubman || 0)))),
                      dinorider: Math.max(0, Math.min(sent.dinorider, Math.floor(Number(resp.attackerSurvivingTroops.dinorider || 0))))
                    };
                    const exactLosses = {
                      slinger: Math.max(0, sent.slinger - surviving.slinger),
                      clubman: Math.max(0, sent.clubman - surviving.clubman),
                      dinorider: Math.max(0, sent.dinorider - surviving.dinorider)
                    };
                    cas = applyExactCasualtiesToTroops(exactLosses, false, true);
                  } else {
                    cas = applyPvpCasualtiesToMarch(march, resp.attackerLossRate || 0, true);
                    surviving = {
                      slinger: Math.max(0, Math.floor(Number(march.troops?.slinger || 0))),
                      clubman: Math.max(0, Math.floor(Number(march.troops?.clubman || 0))),
                      dinorider: Math.max(0, Math.floor(Number(march.troops?.dinorider || 0)))
                    };
                  }
                  const casNote = formatCasualtyNote(cas);

                  addInventoryItem('goldenBones', 3);
                  addInventoryItem('heroXp', 450);
                  state.resources.meat += 350;
                  state.resources.wood += 350;
                  state.resources.stone += 350;

                  const g = ensureVolcanoGarrisonState();
                  const srv = resp.volcano;
                  g.active = true;
                  g.cycleNumber = srv?.cycleNumber || 1;
                  g.since = srv?.holderSince || now;
                  g.heroIds = Array.isArray(march.heroes) ? march.heroes.slice(0, 3) : [];
                  g.heroNames = Array.isArray(march.heroNames) ? march.heroNames.slice(0, 3) : [];
                  g.troops = surviving;
                  g.squadPower = Math.max(0, Math.round(Number(srv?.garrisonPower || march.squadPower || 0)));
                  stationedInVolcano = true;

                  const mob = ensureVolcanoMobilizationState();
                  mob.troops = { slinger: 0, clubman: 0, dinorider: 0 };
                  mob.heroIds = (mob.heroIds || []).filter((id) => !g.heroIds.includes(id));
                  volcanoDraft = { heroIds: [...mob.heroIds], troops: { slinger: 0, clubman: 0, dinorider: 0 } };

                  SoundFX.play('horn');
                  showToast(
                    `👑 SIEG! Dein Stamm beherrscht die Vulkan-Zitadelle! Alle überlebenden Soldaten & Helden bleiben im Vulkan stationiert, bis ein anderer Stamm sie vertreibt (+3 Goldene Knochen, +450 XP, +350 Rohstoffe)${casNote}`,
                    'ok'
                  );
                } else {
                  const cas = applyPvpCasualtiesToMarch(march, resp.attackerLossRate || 0, true);
                  const casNote = formatCasualtyNote(cas);
                  SoundFX.play('error');
                  showToast(
                    `⚔ Sturm auf die Vulkan-Zitadelle von ${resp.defenderName || 'den Vulkan-Wächtern'} abgewehrt.${casNote}`,
                    'warn'
                  );
                }
              } else {
                SoundFX.play('error');
                showToast((resp && resp.error) || 'Der Kaldera-Schild blockiert den Angriff.', 'warn');
              }

              if (stationedInVolcano) {
                // Truppen & Helden verbleiben im Vulkan -> Marsch abschließen statt Rückmarsch
                state.worldMarches = (state.worldMarches || []).filter((m) => m.id !== march.id);
                if (window.DinoMultiplayer && march.id) {
                  window.DinoMultiplayer.completeMarch(march.id);
                }
              } else {
                march.phase = 'marching_back';
                march.startedAt = now;
                march.phaseEndsAt = now + march.travelSec * 1000;
              }
            } else {
              const now = Date.now();
              march.phase = 'marching_back';
              march.startedAt = now;
              march.phaseEndsAt = now + march.travelSec * 1000;
              showToast('Keine Serververbindung für den Vulkan-Kampf.', 'warn');
            }
          } catch {
            const now = Date.now();
            march.phase = 'marching_back';
            march.startedAt = now;
            march.phaseEndsAt = now + march.travelSec * 1000;
          } finally {
            march.arrivalPending = false;
            saveState();
            renderAll();
            if (typeof emitSnapshot === 'function') emitSnapshot();
            if (openSheet && openSheet.type === 'volcano') renderVolcanoSheet();
          }
        }

        function recallWorldMarch(marchId) {
          const march = state.worldMarches.find((m) => m.id === marchId);
          if (!march || march.phase === 'marching_back') return;
          const now = Date.now();

          if (march.kind === 'volcano') {
            if (march.phase === 'attacking') return;
            const elapsedMs = Math.max(1500, now - march.startedAt);
            const returnMs = Math.min(march.travelSec * 1000, elapsedMs);
            march.phase = 'marching_back';
            march.startedAt = now;
            march.phaseEndsAt = now + returnMs;
            SoundFX.play('tap');
            showToast('Vulkan-Sturmtrupp kehrt zur Siedlung zurück.', 'info');
            saveState();
            renderAll();
            return;
          }

          if (march.kind === 'hunt') {
            const elapsedMs = Math.max(1500, now - march.startedAt);
            const returnMs = Math.min(march.travelSec * 1000, elapsedMs);
            march.phase = 'marching_back';
            march.startedAt = now;
            march.phaseEndsAt = now + returnMs;
            march.outcome = null;
            SoundFX.play('tap');
            showToast('Jagdtrupp kehrt zur Siedlung zurück.', 'info');
            saveState();
            renderAll();
            return;
          }

          const info = getWorldNodeInfo(march.nodeId);
          const nState = getWorldNodeState(march.nodeId);
          const resKey = march.targetResource || (info ? info.resource : 'wood');

          if (march.phase === 'marching_out' || march.phase === 'occupying') {
            const elapsedMs = Math.max(1500, now - march.startedAt);
            const returnMs = Math.min(march.travelSec * 1000, elapsedMs);
            march.phase = 'marching_back';
            march.startedAt = now;
            march.phaseEndsAt = now + returnMs;
            march.carriedAmount = 0;
          } else if (march.phase === 'gathering') {
            const totalMs = Math.max(1000, march.phaseEndsAt - march.startedAt);
            const ratio = Math.min(1, Math.max(0, (now - march.startedAt) / totalMs));
            const collected = Math.min(nState ? nState.remaining : march.targetAmount, Math.floor(march.targetAmount * ratio));
            if (nState) {
              nState.remaining = Math.max(0, nState.remaining - collected);
              if (nState.remaining <= 0) {
                relocateWorldNode(march.nodeId, true);
              }
            }
            march.carriedAmount = collected;
            march.phase = 'marching_back';
            march.startedAt = now;
            march.phaseEndsAt = now + march.travelSec * 1000;
            if (window.DinoMultiplayer && typeof window.DinoMultiplayer.releaseResourceNode === 'function') {
              void window.DinoMultiplayer.releaseResourceNode(march.nodeId, march.id);
            }
          }

          SoundFX.play('tap');
          showToast(
            march.carriedAmount > 0
              ? `Trupp kehrt mit ${march.carriedAmount} ${RESOURCE_LABELS[resKey]} zurück.`
              : 'Sammeltrupp zurückgerufen.',
            'info'
          );
          saveState();
          renderAll();
        }

        function processWorldMapTick(now, silentReport = null) {
          // 1. Falls alte Saves erschöpfte Sammelstellen oder Respawn-Timer haben, sofort an neuen Ort versetzen
          for (const def of WORLD_NODES) {
            const nState = getWorldNodeState(def.id);
            if (nState.remaining <= 0) {
              relocateWorldNode(def.id, false);
            }
          }
          for (const def of WORLD_DINOS) {
            const dState = getWorldDinoState(def.id);
            if (dState.respawnAt > 0 && now >= dState.respawnAt) {
              dState.respawnAt = 0;
            }
          }

          // 2. Laufende Sammel- & Jagdmärsche fortschreiben
          const remainingMarches = [];
          let deliveredAny = false;
          let freshLiveBattleId = null;

          for (const march of state.worldMarches || []) {
            if (march.kind === 'volcano') {
              if (march.phase === 'attacking') {
                remainingMarches.push(march);
                continue;
              }
              let completed = false;
              if (now >= march.phaseEndsAt) {
                if (march.phase === 'marching_out') {
                  if (!silentReport) {
                    void resolveVolcanoArrival(march);
                  } else {
                    march.phase = 'marching_back';
                    march.startedAt = march.phaseEndsAt;
                    march.phaseEndsAt = march.startedAt + march.travelSec * 1000;
                  }
                } else if (march.phase === 'marching_back') {
                  completed = true;
                  if (window.DinoMultiplayer && march.id) {
                    window.DinoMultiplayer.completeMarch(march.id);
                  }
                }
              }
              if (!completed) remainingMarches.push(march);
              continue;
            }

            if (march.kind === 'hunt') {
              const species = getDinoSpecies(march.speciesId);
              let guard = 0;
              let completed = false;
              while (now >= march.phaseEndsAt && guard < 4) {
                guard++;
                if (march.phase === 'marching_out') {
                  const startT = march.phaseEndsAt;
                  march.outcome = resolveDinoHuntCombat(march, startT);
                  march.battleId = march.outcome && march.outcome.battleId ? march.outcome.battleId : null;
                  if (!silentReport && march.battleId) {
                    freshLiveBattleId = march.battleId;
                  }
                  march.phase = 'marching_back';
                  march.startedAt = startT;
                  march.phaseEndsAt = startT + march.travelSec * 1000;
                } else if (march.phase === 'marching_back') {
                  if (march.outcome) {
                    const out = march.outcome;
                    const parts = [];
                    for (const [rk, rv] of Object.entries(out.resources || {})) {
                      state.resources[rk] = (state.resources[rk] || 0) + rv;
                      parts.push(`+${rv} ${RESOURCE_LABELS[rk]}`);
                      if (silentReport) silentReport.gained[rk] = (silentReport.gained[rk] || 0) + rv;
                    }
                    for (const [ik, iv] of Object.entries(out.items || {})) {
                      addInventoryItem(ik, iv);
                      const itDef = INVENTORY_ITEMS.find((x) => x.id === ik);
                      parts.push(`+${iv} ${itDef ? itDef.name : ik}`);
                    }
                    if (out.xp > 0) {
                      addInventoryItem('heroXp', out.xp);
                    }
                    if (silentReport) {
                      silentReport.worldDeliveries = (silentReport.worldDeliveries || 0) + 1;
                    } else {
                      deliveredAny = true;
                      const spName = species ? species.name : 'Saurier';
                      if (out.victory) {
                        const bestNote = out.newlyDiscovered ? ' · Neu im Bestiarium!' : '';
                        const casParts = [];
                        if (out.injuredTotal > 0) casParts.push(`${out.injuredTotal} verletzt`);
                        if (out.fallenTotal > 0) casParts.push(`${out.fallenTotal} gefallen`);
                        const lossNote = casParts.length ? ` (${casParts.join(', ')})` : out.lostTotal > 0 ? ` (${out.lostTotal} Verluste)` : '';
                        showToast(`Sieg über ${spName} St. ${march.dinoLevel}! Beute: ${parts.join(', ')}${lossNote}${bestNote}`, 'ok');
                      } else {
                        const bestNote = out.newlyDiscovered ? ' · Eintrag im Dino-Bestiarium freigeschaltet!' : '';
                        const casParts = [];
                        if (out.injuredTotal > 0) casParts.push(`${out.injuredTotal} verletzt`);
                        if (out.fallenTotal > 0) casParts.push(`${out.fallenTotal} gefallen`);
                        const lossText = casParts.length ? casParts.join(', ') : `${out.lostTotal} Verluste`;
                        showToast(`Jagd gegen ${spName} St. ${march.dinoLevel} fehlgeschlagen (${lossText}).${bestNote}`, 'warn');
                      }
                    }
                  }
                  completed = true;
                  if (window.DinoMultiplayer && march.id) {
                    window.DinoMultiplayer.completeMarch(march.id);
                  }
                  break;
                }
              }
              if (!completed) remainingMarches.push(march);
              continue;
            }

            // Standard- & Kampf-Sammelmarsch
            const def = getWorldNodeDef(march.nodeId);
            if (!def) continue;
            const nState = getWorldNodeState(def.id);
            const resKey = march.targetResource || nState.resource || def.resource;
            const nodeLabel = march.targetName || nState.name || def.name;
            const nodeLvl = march.targetLevel || nState.level || def.level;

            if (march.phase === 'occupying') {
              remainingMarches.push(march);
              continue;
            }

            let guard = 0;
            let completed = false;
            while (now >= march.phaseEndsAt && guard < 4) {
              guard++;
              if (march.phase === 'marching_out') {
                if (!silentReport && window.DinoMultiplayer && typeof window.DinoMultiplayer.occupyResourceNode === 'function') {
                  void resolveGatherNodeArrival(march);
                  break;
                }
                const startT = march.phaseEndsAt;
                march.phase = 'gathering';
                march.startedAt = startT;
                march.phaseEndsAt = startT + march.gatherSec * 1000;
              } else if (march.phase === 'gathering') {
                const startT = march.phaseEndsAt;
                const collected = Math.min(nState.remaining, march.targetAmount);
                nState.remaining = Math.max(0, nState.remaining - collected);
                if (window.DinoMultiplayer && typeof window.DinoMultiplayer.releaseResourceNode === 'function') {
                  void window.DinoMultiplayer.releaseResourceNode(march.nodeId, march.id);
                }
                if (nState.remaining <= 0) {
                  // Abgebaute Sammelstelle verschwindet sofort und spawnt an neuem zufälligen Ort
                  relocateWorldNode(def.id, !silentReport);
                }
                march.carriedAmount = collected;
                march.phase = 'marching_back';
                march.startedAt = startT;
                march.phaseEndsAt = startT + march.travelSec * 1000;
              } else if (march.phase === 'marching_back') {
                const amt = march.carriedAmount || 0;
                if (amt > 0) {
                  state.resources[resKey] = (state.resources[resKey] || 0) + amt;
                  let bonusBoneText = '';
                  if (Math.random() < 0.45) {
                    addInventoryItem('bones', 1);
                    bonusBoneText = ' (+1 Knochen!)';
                  }
                  if (nodeLvl >= 5 && Math.random() < 0.18) {
                    addInventoryItem('goldenBones', 1);
                    bonusBoneText += ' (+1 Goldener Knochen!)';
                  }
                  addInventoryItem('heroXp', nodeLvl * 15);
                  if (silentReport) {
                    silentReport.gained[resKey] = (silentReport.gained[resKey] || 0) + amt;
                    silentReport.worldDeliveries = (silentReport.worldDeliveries || 0) + 1;
                  } else {
                    deliveredAny = true;
                    showToast(`Weltkarte: +${amt} ${RESOURCE_LABELS[resKey]} aus „${nodeLabel}“ geliefert!${bonusBoneText}`, 'ok');
                  }
                }
                completed = true;
                if (window.DinoMultiplayer && march.id) {
                  window.DinoMultiplayer.completeMarch(march.id);
                }
                break;
              }
            }

            if (!completed) remainingMarches.push(march);
          }

          state.worldMarches = remainingMarches;
          if (deliveredAny) {
            SoundFX.play('complete');
          }
          if (freshLiveBattleId && !silentReport) {
            const bLog = getBattleLogById(freshLiveBattleId);
            if (bLog) handleLiveDinoBattleTriggered(bLog);
          }
        }

        function runOfflineSimulation(savedState) {
          const now = Date.now();
          const elapsedSec = Math.min(604800, Math.max(0, Math.floor((now - savedState.lastTick) / 1000)));
          state = savedState;
          SoundFX.enabled = state.soundEnabled !== false;
          if (elapsedSec < 5) {
            state.lastTick = now;
            return null;
          }

          const report = {
            elapsedSec,
            gained: { meat: 0, wood: 0, stone: 0, fur: 0 },
            completedBuilds: [],
            completedResearch: [],
            finishedExpeditions: 0,
            worldDeliveries: 0,
            newVillagers: 0
          };

          // 1. Bau, Forschung, Training & Expeditionen nach echtem Zeitstempel abschließen
          if (state.activeBuild && now >= state.activeBuild.endsAt) {
            const res = finishActiveBuild();
            if (res) report.completedBuilds.push(`${res.name} (St. ${res.level})`);
          }
          if (state.activeResearch && now >= state.activeResearch.endsAt) {
            const name = finishActiveResearch();
            if (name) report.completedResearch.push(name);
          }
          finishReadyTrainings(now);
          if (state.activeHealing && now >= state.activeHealing.endsAt) {
            finishActiveHealing();
          }
          tickStaminaRegen(now);
          for (const exp of state.activeExpeditions) {
            if (!exp.completed && now >= exp.endsAt) {
              rollExpeditionOutcome(exp);
              report.finishedExpeditions++;
            }
          }
          if (state.pop.injured > 0 && now >= state.pop.injuryHealsAt) {
            state.pop.injured = 0;
            state.pop.injuryHealsAt = 0;
          }

          // 2. Ressourcen-Fortschritt über verstrichene Minuten (mit Offline-Schutz vor Totalverlust)
          const mins = elapsedSec / 60;
          const rates = computeEconomyRates();
          const before = { ...state.resources };

          state.resources.meat = Math.max(0, state.resources.meat + rates.meatNet * mins);
          state.resources.wood = Math.max(0, state.resources.wood + rates.woodNet * mins);
          state.resources.stone = Math.max(0, state.resources.stone + rates.stoneNet * mins);
          state.resources.fur = Math.max(0, state.resources.fur + rates.furNet * mins);

          for (const k of ['meat', 'wood', 'stone', 'fur']) {
            report.gained[k] = Math.round(state.resources[k] - before[k]);
          }

          // 2b. Weltkarten-Sammeltrupps offline abschließen & liefern
          processWorldMapTick(now, report);

          // Nachtwache schützt Offline-Glut bei mindestens 28%; gewählter fireMode bleibt dauerhaft erhalten!
          state.ember = Math.max(28, Math.min(100, state.ember + rates.emberDeltaPerMin * Math.min(mins, 12)));

          // Bevölkerungswachstum offline
          const popMax = getPopMax();
          if (state.pop.total < popMax && state.resources.meat > 10) {
            const possibleNew = Math.floor(elapsedSec / 95);
            const added = Math.min(popMax - state.pop.total, possibleNew);
            if (added > 0) {
              state.pop.total += added;
              report.newVillagers = added;
            }
          }

          advanceWeather(now);
          state.lastTick = now;
          saveState();
          return elapsedSec >= 30 ? report : null;
        }

        let tickCounter = 0;
        function gameTick() {
          if (!isShellMounted()) return;
          const now = Date.now();
          const dtSec = Math.min(5, Math.max(0.5, (now - state.lastTick) / 1000));
          const dtMin = dtSec / 60;
          state.lastTick = now;

          // Wetter weiterführen
          advanceWeather(now);

          // Wirtschaft berechnen & anwenden (Signalfeuer legt automatisch Holz nach, solange Bestand > 0)
          const rates = computeEconomyRates();
          state.morale = rates.targetMorale;

          state.resources.meat = Math.max(0, state.resources.meat + rates.meatNet * dtMin);
          state.resources.wood = Math.max(0, state.resources.wood + rates.woodNet * dtMin);
          state.resources.stone = Math.max(0, state.resources.stone + rates.stoneNet * dtMin);
          state.resources.fur = Math.max(0, state.resources.fur + rates.furNet * dtMin);

          // Hinweis bei leerem Holzbestand (Modus bleibt dauerhaft gespeichert!)
          if (!rates.autoFeedActive && !lastWoodEmptyWarned) {
            lastWoodEmptyWarned = true;
            showToast('Holzbestand leer — Signalfeuer kann nicht automatisch nachlegen!', 'err');
          } else if (rates.autoFeedActive && lastWoodEmptyWarned) {
            lastWoodEmptyWarned = false;
            showToast('Holz verfügbar — Signalfeuer legt wieder automatisch nach.', 'ok');
          }

          state.ember = Math.max(0, Math.min(100, state.ember + rates.emberDeltaPerMin * dtMin));

          // Bewohner-Wachstum bei freiem Hüttenplatz, Nahrung & Glut >= 40%
          const popMax = getPopMax();
          if (state.pop.total < popMax && state.resources.meat >= 12 && state.ember >= 40) {
            state.pop.growthProgress += dtSec;
            if (state.pop.growthProgress >= 55) {
              state.pop.growthProgress = 0;
              state.pop.total += 1;
              SoundFX.play('complete');
              showToast('Ein neuer Stammesbewohner ist am Signalfeuer eingetroffen!', 'ok');
            }
          }

          // Verletzte Späher heilen
          if (state.pop.injured > 0 && now >= state.pop.injuryHealsAt) {
            state.pop.injured = 0;
            state.pop.injuryHealsAt = 0;
            showToast('Verletzte Späher sind wieder einsatzbereit.', 'ok');
          }

          // Baufortschritt-Meilenstein in der Dorf-Benachrichtigungsleiste (50% & 80%)
          if (state.activeBuild && now < state.activeBuild.endsAt) {
            const totalB = Math.max(1, (state.activeBuild.endsAt - state.activeBuild.startedAt) / 1000);
            const remB = Math.max(0, (state.activeBuild.endsAt - now) / 1000);
            const pctB = ((totalB - remB) / totalB) * 100;
            const bDef = BUILDINGS[state.activeBuild.buildingId];
            if (bDef) {
              if (pctB >= 50 && pctB < 80 && !state.activeBuild._notified50) {
                state.activeBuild._notified50 = true;
                pushVillageNotice({
                  key: `build-prog-${state.activeBuild.buildingId}`,
                  kind: 'build',
                  title: `Baufortschritt (${Math.round(pctB)}%)`,
                  detail: `${bDef.shortName} → St. ${state.activeBuild.targetLevel} · noch ${fmtClock(remB)}`,
                  pct: pctB
                });
              } else if (pctB >= 80 && !state.activeBuild._notified80) {
                state.activeBuild._notified80 = true;
                pushVillageNotice({
                  key: `build-prog-${state.activeBuild.buildingId}`,
                  kind: 'build',
                  title: `Fast fertig (${Math.round(pctB)}%)`,
                  detail: `${bDef.shortName} → St. ${state.activeBuild.targetLevel} · noch ${fmtClock(remB)}`,
                  pct: pctB
                });
              }
            }
          }

          // Aktiver Bauauftrag fertig?
          if (state.activeBuild && now >= state.activeBuild.endsAt) {
            const done = finishActiveBuild();
            if (done) {
              SoundFX.play('complete');
              showToast(`${done.name} erreicht Stufe ${done.level}! (+1 Knochen, +Saphire)`, 'ok');
              pushVillageNotice({
                key: `build-done-${done.name}`,
                kind: 'build',
                title: 'Ausbau abgeschlossen',
                detail: `${done.name} erreicht Stufe ${done.level}!`,
                pct: 100,
                done: true
              });
              if (done.newlyUnlocked && done.newlyUnlocked.length > 0) {
                showToast(`Neu im Dorf freigeschaltet: ${done.newlyUnlocked.join(', ')}!`, 'ok');
              }
              if (openSheet && openSheet.type === 'building') renderSheet();
            }
          }

          // Aktive Forschung fertig?
          if (state.activeResearch && now >= state.activeResearch.endsAt) {
            const name = finishActiveResearch();
            if (name) {
              SoundFX.play('complete');
              showToast(`Forschung „${name}“ abgeschlossen! (+1 Knochen, +5 Saphire)`, 'ok');
              if (openSheet && openSheet.type === 'research') renderSheet();
            }
          }

          // Aktive Truppen-Ausbildungen fertig? (alle 3 Kasernen parallel)
          const finishedTrainings = finishReadyTrainings(now);
          if (finishedTrainings.length > 0) {
            SoundFX.play('horn');
            for (const tr of finishedTrainings) {
              showToast(`Ausbildung fertig: +${tr.count} ${tr.name}!`, 'ok');
              pushVillageNotice({
                key: `train-${tr.troopType}`,
                kind: 'train',
                title: 'Ausbildung abgeschlossen',
                detail: `+${fmtNum(tr.count)} ${tr.name} einsatzbereit!`,
                pct: 100,
                done: true
              });
            }
            if (openSheet && openSheet.type === 'building') renderSheet();
          }

          // Aktive Krankenzelt-Heilung fertig?
          if (state.activeHealing && now >= state.activeHealing.endsAt) {
            const hl = finishActiveHealing();
            if (hl) {
              SoundFX.play('complete');
              showToast(`Krankenzelt: ${hl.totalCount} Einheiten vollständig genesen!`, 'ok');
              if (openSheet && openSheet.type === 'building') renderSheet();
            }
          }

          // Passive Jagd-Ausdauer regenerieren
          tickStaminaRegen(now);

          // Expeditionen abgeschlossen?
          let expFinishedNow = false;
          for (const exp of state.activeExpeditions) {
            if (!exp.completed && now >= exp.endsAt) {
              rollExpeditionOutcome(exp);
              expFinishedNow = true;
            }
          }
          if (expFinishedNow) {
            SoundFX.play('horn');
            showToast('Eine Expedition ist zurückgekehrt! Beute wartet in der Wildnis.', 'ok');
          }

          // Weltkarten-Sammeltrupps & Regeneration aktualisieren
          processWorldMapTick(now);

          tickCounter++;
          if (tickCounter % 90 === 0) saveState();
          else if (tickCounter % 5 === 0) saveState({ localOnly: true });

          renderAll();
        }

        /* =====================================================================
           7. SPIELER-AKTIONEN
           ===================================================================== */
        function adjustWorker(buildingId, delta) {
          const def = BUILDINGS[buildingId];
          const bState = state.buildings[buildingId];
          if (!def.hasWorkers || bState.level <= 0) return;

          const maxW = def.maxWorkers(bState.level);
          if (delta > 0) {
            if (bState.workers >= maxW) return;
            if (getFreePop() <= 0) {
              SoundFX.play('error');
              showToast('Keine freien Bewohner verfügbar. Ziehe Arbeiter ab oder baue die Wohnhütte aus.', 'warn');
              return;
            }
            bState.workers += 1;
          } else if (delta < 0) {
            if (bState.workers <= 0) return;
            bState.workers -= 1;
          }
          SoundFX.play('tap');
          saveState();
          renderAll();
          if (openSheet) renderSheet();
        }

        function startUpgrade(buildingId) {
          if (state.activeBuild) {
            SoundFX.play('error');
            showToast('Es läuft bereits ein Bauauftrag. Warte bis zum Abschluss.', 'warn');
            return;
          }
          const evalReq = evaluateBuildingRequirements(buildingId);
          if (evalReq.isMax || !evalReq.allMet) {
            SoundFX.play('error');
            showToast('Noch nicht alle Gebäude-Voraussetzungen erfüllt.', 'err');
            return;
          }
          const cost = getBuildingCost(buildingId, evalReq.targetLevel);
          if (!canAfford(cost)) {
            SoundFX.play('error');
            showToast('Nicht genügend Ressourcen für diesen Ausbau.', 'err');
            return;
          }
          payCost(cost);
          const dur = getBuildingDuration(buildingId, evalReq.targetLevel);
          const now = Date.now();
          state.activeBuild = {
            buildingId,
            targetLevel: evalReq.targetLevel,
            startedAt: now,
            endsAt: now + dur * 1000
          };
          SoundFX.play('build');
          saveState();
          showToast(`${BUILDINGS[buildingId].name} (Stufe ${evalReq.targetLevel}) wird errichtet.`, 'ok');
          pushVillageNotice({
            key: `build-prog-${buildingId}`,
            kind: 'build',
            title: 'Ausbau gestartet',
            detail: `${BUILDINGS[buildingId].shortName} → St. ${evalReq.targetLevel} (${fmtDuration(dur)})`,
            pct: 5
          });
          renderAll();
          if (openSheet) renderSheet();
        }

        function tryFreeFinishBuild() {
          if (!state.activeBuild) return;
          const rem = Math.ceil((state.activeBuild.endsAt - Date.now()) / 1000);
          if (rem > getFreeFinishSec()) return;
          const done = finishActiveBuild();
          if (done) {
            SoundFX.play('complete');
            showToast(`${done.name} sofort auf Stufe ${done.level} fertiggestellt!`, 'ok');
            pushVillageNotice({
              key: `build-done-${done.name}`,
              kind: 'build',
              title: 'Ausbau abgeschlossen',
              detail: `${done.name} erreicht Stufe ${done.level}!`,
              pct: 100,
              done: true
            });
            if (done.newlyUnlocked && done.newlyUnlocked.length > 0) {
              showToast(`Neu im Dorf freigeschaltet: ${done.newlyUnlocked.join(', ')}!`, 'ok');
            }
            saveState();
            renderAll();
            if (openSheet) renderSheet();
          }
        }

        function startResearch(techId) {
          if (state.activeResearch) {
            SoundFX.play('error');
            showToast('Es läuft bereits eine Forschung.', 'warn');
            return;
          }
          const tech = RESEARCH_LIST.find((t) => t.id === techId);
          if (!tech) return;
          const info = evaluateResearchStatus(tech);
          if (info.status !== 'ready' || !canAfford(tech.cost)) {
            SoundFX.play('error');
            showToast('Voraussetzungen oder Ressourcen fehlen.', 'err');
            return;
          }
          payCost(tech.cost);
          const dur = getResearchDuration(tech);
          const now = Date.now();
          state.activeResearch = {
            techId,
            startedAt: now,
            endsAt: now + dur * 1000
          };
          SoundFX.play('build');
          saveState();
          showToast(`Forschung „${tech.name}“ gestartet.`, 'ok');
          renderAll();
          if (openSheet) renderSheet();
        }

        function tryFreeFinishResearch() {
          if (!state.activeResearch) return;
          const rem = Math.ceil((state.activeResearch.endsAt - Date.now()) / 1000);
          if (rem > getFreeFinishSec()) return;
          const name = finishActiveResearch();
          if (name) {
            SoundFX.play('complete');
            showToast(`Forschung „${name}“ abgeschlossen!`, 'ok');
            saveState();
            renderAll();
            if (openSheet) renderSheet();
          }
        }

        function launchExpedition(targetId) {
          const def = EXPEDITIONS.find((e) => e.id === targetId);
          if (!def) return;
          if (state.buildings.scout.level < def.reqScoutLevel) {
            SoundFX.play('error');
            showToast(`Erfordert Späher-Posten Stufe ${def.reqScoutLevel}.`, 'err');
            return;
          }
          if (state.activeExpeditions.length >= getMaxExpeditions()) {
            SoundFX.play('error');
            showToast('Maximale Anzahl gleichzeitiger Expeditionen erreicht.', 'warn');
            return;
          }
          if (getFreePop() < def.scoutsNeeded) {
            SoundFX.play('error');
            showToast(`Benötigt ${def.scoutsNeeded} freie Bewohner als Späher.`, 'warn');
            return;
          }
          const dur = getExpeditionDuration(def);
          const now = Date.now();
          state.activeExpeditions.push({
            id: 'exp_' + now + '_' + Math.floor(Math.random() * 999),
            targetId: def.id,
            scouts: def.scoutsNeeded,
            startedAt: now,
            endsAt: now + dur * 1000,
            completed: false,
            loot: null,
            injured: 0
          });
          SoundFX.play('horn');
          saveState();
          showToast(`Expedition zum Ziel „${def.name}“ aufgebrochen!`, 'ok');
          renderAll();
        }

        function collectExpedition(expId) {
          const idx = state.activeExpeditions.findIndex((e) => e.id === expId);
          if (idx === -1) return;
          const exp = state.activeExpeditions[idx];
          if (!exp.completed) return;

          const parts = [];
          for (const [res, amt] of Object.entries(exp.loot || {})) {
            state.resources[res] += amt;
            parts.push(`+${amt} ${RESOURCE_LABELS[res]}`);
          }
          // Expeditionen liefern zusätzlich Urzeit-Knochen, Ausrüstungskisten, Malerei & Goldene Knochen
          const expDef = EXPEDITIONS.find((e) => e.id === exp.targetId);
          const boneDrop = expDef ? Math.max(1, expDef.reqScoutLevel) : 1;
          addInventoryItem('bones', boneDrop);
          parts.push(`+${boneDrop} Knochen`);
          const chestDrop = expDef && expDef.reqScoutLevel >= 3 ? 2 : 1;
          addInventoryItem('gearChest', chestDrop);
          parts.push(`+${chestDrop} Ausrüstungskiste${chestDrop > 1 ? 'n' : ''}`);
          const pvePaintDrop = 2 + (expDef ? expDef.reqScoutLevel : 1);
          addInventoryItem('pvePaint', pvePaintDrop);
          parts.push(`+${pvePaintDrop} PvE-Malerei`);
          if (expDef && expDef.reqScoutLevel >= 2) {
            const pvpPaintDrop = expDef.reqScoutLevel;
            addInventoryItem('pvpPaint', pvpPaintDrop);
            parts.push(`+${pvpPaintDrop} PvP-Malerei`);
          }
          if (expDef && expDef.reqScoutLevel >= 3) {
            addInventoryItem('goldenBones', 1);
            parts.push('+1 Goldener Knochen');
          }
          addInventoryItem('heroXp', 80 * boneDrop);

          // Wildnis-Expeditionen können regionale Saurierarten für das Dino-Bestiarium entdecken
          let bestiaryMsg = '';
          if (expDef && Array.isArray(expDef.speciesIds) && expDef.speciesIds.length > 0) {
            const pickSpId = expDef.speciesIds[Math.floor(Math.random() * expDef.speciesIds.length)];
            if (recordBestiaryDiscovery(pickSpId)) {
              const sp = getDinoSpecies(pickSpId);
              if (sp) bestiaryMsg = ` · Bestiarium: ${sp.name} entdeckt!`;
            }
          }

          if (exp.injured > 0) {
            state.pop.injured += exp.injured;
            state.pop.injuryHealsAt = Date.now() + 90000; // 90s Erholung
          }
          state.activeExpeditions.splice(idx, 1);
          SoundFX.play('complete');
          saveState();
          const injMsg = exp.injured > 0 ? ' (1 Späher erholt sich 90 Sek.)' : '';
          showToast(`Beute geborgen: ${parts.join(', ')}${injMsg}${bestiaryMsg}`, 'ok');
          renderAll();
        }

        function setFireMode(mode) {
          if (mode !== 'normal' && mode !== 'overheat') return;
          if (state.fireMode === mode) return;
          state.fireMode = mode;
          SoundFX.play('stoke');
          saveState();
          showToast(
            mode === 'overheat'
              ? 'Überheizmodus dauerhaft aktiv (1,8× Holzverbrauch · voller Kälteschutz).'
              : 'Normalmodus dauerhaft aktiv (Standard-Holzverbrauch).',
            mode === 'overheat' ? 'warn' : 'info'
          );
          renderAll();
          if (openSheet && openSheet.id === 'bonfire') renderSheet();
        }

        /* =====================================================================
           8. BESPOKE 2.5D ISOMETRISCHE SVG-GRAFIKEN FÜR ALLE 7 GEBÄUDE
           ===================================================================== */
        function getBuildingSVG(id, level, isLocked) {
          const lit = level > 0;
          const stroke = lit ? '#e9dfd2' : '#78716c';
          const accent = lit ? '#f97316' : '#57534e';
          const warm = lit ? '#fbbf24' : '#6b645c';
          const dash = lit ? '' : 'stroke-dasharray="3 3"';
          const overheat = isOverheatMode() && state.resources.wood > 0.05;

          switch (id) {
            case 'bonfire':
              return `<svg viewBox="0 0 104 86" width="104" height="86">
                <!-- 2.5D Isometric Octagonal Stone Hearth Pedestal -->
                <ellipse cx="52" cy="68" rx="42" ry="15" fill="rgba(5,4,4,0.62)"/>
                <!-- Extruded 3D Stone Wall Sides -->
                <polygon points="16,58 34,69 70,69 88,58 88,66 70,77 34,77 16,66" fill="#2c241e" stroke="#6f6256" stroke-width="1.2"/>
                <polygon points="16,58 34,69 34,77 16,66" fill="#201a16"/>
                <polygon points="70,69 88,58 88,66 70,77" fill="#3b2d22"/>
                <!-- Top Isometric Hearth Deck -->
                <polygon points="16,58 34,47 70,47 88,58 70,69 34,69" fill="#3a3028" stroke="#938475" stroke-width="1.2"/>
                <!-- Glowing Coal Pit -->
                <ellipse cx="52" cy="57" rx="22" ry="9" fill="${state.ember > 5 ? '#9a3412' : '#1c1917'}"/>
                <!-- Crisscrossed 2.5D Charred Logs -->
                <path d="M34,60 L70,53 M35,53 L69,60" stroke="#78350f" stroke-width="4.5" stroke-linecap="round"/>
                <path d="M38,59 L66,54" stroke="#b45309" stroke-width="1.8" stroke-linecap="round"/>
                <!-- 3D Layered Flames (larger & brighter in Überheizen mode) -->
                <g class="${overheat ? 'bonfire-flame-overheat' : 'bonfire-flame-anim'}" opacity="${state.ember > 5 ? 1 : 0.2}">
                  <path d="M52,${overheat ? 4 : 11} C65,24 72,36 68,51 C65,58 58,61 52,61 C46,61 39,58 36,51 C32,36 39,24 52,${overheat ? 4 : 11} Z" fill="${overheat ? '#f97316' : '#ea580c'}"/>
                  <path d="M52,${overheat ? 15 : 22} C60,32 64,40 61,51 C59,56 56,58 52,58 C48,58 45,56 43,51 C40,40 44,32 52,${overheat ? 15 : 22} Z" fill="#fbbf24"/>
                  <ellipse cx="52" cy="51" rx="6.5" ry="7.5" fill="#fef3c7"/>
                </g>
              </svg>`;

            case 'lumber':
              return `<svg viewBox="0 0 84 68" width="84" height="68">
                <ellipse cx="42" cy="56" rx="33" ry="11" fill="rgba(6,5,5,0.58)"/>
                <!-- 2.5D Isometric Timber Cabin: Left Shaded Wall + Right Warm Lit Wall + Pitched Roof -->
                <polygon points="16,44 38,56 38,38 16,28" fill="${lit ? '#2b2017' : 'none'}" stroke="${stroke}" stroke-width="1.4" ${dash}/>
                <polygon points="38,56 60,44 60,28 38,38" fill="${lit ? '#422e1f' : 'none'}" stroke="${stroke}" stroke-width="1.4" ${dash}/>
                <!-- Pitched Isometric Bark Roof -->
                <polygon points="12,30 38,14 64,29 38,40" fill="${lit ? '#573b24' : 'none'}" stroke="${stroke}" stroke-width="1.5" ${dash}/>
                <polygon points="12,30 38,40 38,14" fill="${lit ? '#3e2919' : 'none'}" opacity="0.6"/>
                <!-- Warm Doorway on Right Wall -->
                <polygon points="45,52 53,48 53,38 45,42" fill="${lit ? '#1c120b' : 'none'}" stroke="${warm}" stroke-width="1.1"/>
                <!-- 2.5D Stacked Log Pile beside Cabin -->
                <path d="M58,52 L72,45 M59,48 L73,41 M61,44 L73,38" stroke="${lit ? '#b45309' : '#57534e'}" stroke-width="4" stroke-linecap="round"/>
                <circle cx="58" cy="52" r="2.2" fill="${lit ? '#f59e0b' : '#57534e'}"/>
                <circle cx="59" cy="48" r="2.2" fill="${lit ? '#f59e0b' : '#57534e'}"/>
              </svg>`;

            case 'quarry':
              return `<svg viewBox="0 0 84 68" width="84" height="68">
                <ellipse cx="42" cy="56" rx="34" ry="11" fill="rgba(6,5,5,0.58)"/>
                <!-- 2.5D Stepped Isometric Basalt Cliff Block -->
                <polygon points="14,48 40,60 40,34 14,22" fill="${lit ? '#262321' : 'none'}" stroke="${stroke}" stroke-width="1.4" ${dash}/>
                <polygon points="40,60 68,46 68,24 40,34" fill="${lit ? '#3d3733' : 'none'}" stroke="${stroke}" stroke-width="1.4" ${dash}/>
                <polygon points="14,22 42,12 68,24 40,34" fill="${lit ? '#524b46' : 'none'}" stroke="${stroke}" stroke-width="1.4" ${dash}/>
                <!-- Carved Lower Quarry Step -->
                <polygon points="24,52 40,60 56,52 40,45" fill="${lit ? '#1c1917' : 'none'}" stroke="${lit ? '#a8a29e' : '#57534e'}" stroke-width="1.2"/>
                <!-- Isometric Wooden Pulley Crane -->
                <path d="M46,31 L46,16 L58,21 M56,20 L56,34" stroke="${warm}" stroke-width="1.8" stroke-linecap="round" fill="none"/>
                <polygon points="52,34 60,34 58,40 50,40" fill="${lit ? '#78716c' : 'none'}" stroke="${stroke}" stroke-width="1"/>
              </svg>`;

            case 'hunter':
              return `<svg viewBox="0 0 84 68" width="84" height="68">
                <ellipse cx="42" cy="56" rx="33" ry="11" fill="rgba(6,5,5,0.58)"/>
                <!-- 2.5D Isometric Hide Lodge -->
                <polygon points="16,46 40,58 40,36 22,26" fill="${lit ? '#3b241c' : 'none'}" stroke="${stroke}" stroke-width="1.4" ${dash}/>
                <polygon points="40,58 62,46 56,26 40,36" fill="${lit ? '#593729' : 'none'}" stroke="${stroke}" stroke-width="1.4" ${dash}/>
                <polygon points="22,26 40,14 56,26 40,36" fill="${lit ? '#6e4534' : 'none'}" stroke="${stroke}" stroke-width="1.4" ${dash}/>
                <!-- Curved Dino-Tusk Entrance Arch -->
                <path d="M44,55 Q46,42 52,38 Q56,40 57,49" fill="${lit ? '#1c110d' : 'none'}" stroke="#f5efe6" stroke-width="2" stroke-linecap="round" opacity="${lit ? 0.92 : 0.45}"/>
                <!-- Side Pelt Drying Rack -->
                <path d="M12,48 L12,34 L22,39 L22,52" stroke="${warm}" stroke-width="1.5" fill="none"/>
                <polygon points="14,37 20,40 20,47 14,44" fill="${lit ? '#c27d52' : 'none'}" opacity="0.85"/>
              </svg>`;

            case 'hut':
              return `<svg viewBox="0 0 84 68" width="84" height="68">
                <ellipse cx="42" cy="56" rx="33" ry="11" fill="rgba(6,5,5,0.58)"/>
                <!-- 2.5D Isometric Mammoth-Hide Dome Longhouse -->
                <path d="M14,47 C14,26 27,15 42,15 C57,15 70,26 70,47 L42,60 Z" fill="${lit ? '#3d2c20' : 'none'}" stroke="${stroke}" stroke-width="1.5" ${dash}/>
                <!-- Right Firelit Half Shading -->
                <path d="M42,15 C57,15 70,26 70,47 L42,60 Z" fill="${lit ? '#573f2d' : 'none'}" opacity="0.72"/>
                <!-- Rib Arches wrapping 2.5D Dome -->
                <path d="M23,28 Q42,35 61,28 M18,38 Q42,46 66,38" stroke="#c8b095" stroke-width="1.4" fill="none" opacity="${lit ? 0.65 : 0.3}"/>
                <!-- Warm Glowing Doorway facing Fire (Left-Front) -->
                <path d="M24,51 C24,42 28,39 33,41 C37,43 37,51 37,56 L24,51 Z" fill="${lit ? '#f59e0b' : 'none'}" stroke="${stroke}" stroke-width="1.2" opacity="${lit ? 0.9 : 0.4}"/>
              </svg>`;

            case 'workshop': {
              const researching = Boolean(state.activeResearch);
              return `<svg viewBox="0 0 84 68" width="84" height="68">
                <ellipse cx="42" cy="56" rx="34" ry="11" fill="rgba(6,5,5,0.6)"/>
                <!-- 2.5D Raised Ritual Plinth -->
                <polygon points="14,49 42,62 70,49 42,37" fill="${lit ? '#292228' : 'none'}" stroke="${stroke}" stroke-width="1.3" ${dash}/>
                <!-- 2.5D Tall Shamanic Research Pyramid Pavilion -->
                <polygon points="19,48 42,10 42,58" fill="${lit ? '#2f2230' : 'none'}" stroke="${stroke}" stroke-width="1.5" ${dash}/>
                <polygon points="42,10 65,48 42,58" fill="${lit ? '#4c3448' : 'none'}" stroke="${stroke}" stroke-width="1.5" ${dash}/>
                <!-- Crossed Shaman Totem Poles at Apex -->
                <path d="M35,15 L49,15 M42,6 L42,18" stroke="${warm}" stroke-width="2" stroke-linecap="round" opacity="${isLocked ? 0.35 : 0.95}"/>
                <!-- Glowing Amber Research Brazier / Rune Crystal -->
                <polygon points="49,47 54,39 59,47 54,53" fill="${researching ? '#fbbf24' : lit ? '#ea580c' : 'none'}" stroke="${warm}" stroke-width="1.3" opacity="${lit ? 0.95 : 0.4}"/>
                ${researching ? `<circle cx="54" cy="45" r="10" fill="#fbbf24" opacity="0.22"/>` : ''}
              </svg>`;
            }

            case 'scout':
              return `<svg viewBox="0 0 84 68" width="84" height="68">
                <ellipse cx="42" cy="56" rx="30" ry="10" fill="rgba(6,5,5,0.58)"/>
                <!-- 2.5D Isometric Watchtower 4 Stilts -->
                <path d="M26,51 L31,26 M42,58 L42,32 M58,51 L53,26 M29,39 L42,45 L55,39" stroke="${stroke}" stroke-width="2" fill="none" stroke-linecap="round" ${dash}/>
                <!-- Elevated 2.5D Timber Platform -->
                <polygon points="22,25 42,16 62,25 42,34" fill="${lit ? '#573c28' : 'none'}" stroke="${stroke}" stroke-width="1.5" ${dash}/>
                <polygon points="22,25 42,34 42,39 22,30" fill="${lit ? '#332317' : 'none'}" stroke="${stroke}" stroke-width="1.2" ${dash}/>
                <polygon points="42,34 62,25 62,30 42,39" fill="${lit ? '#473020' : 'none'}" stroke="${stroke}" stroke-width="1.2" ${dash}/>
                <!-- Bone Signal Flag -->
                <path d="M48,22 L48,7 L64,12 L48,17" fill="${lit ? '#ea580c' : 'none'}" stroke="${accent}" stroke-width="1.5"/>
              </svg>`;

            default:
              return '';
          }
        }

        function getTechIconSVG(id) {
          switch (id) {
            case 'smoking':
              return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M8 19c0-2 2-3 2-5s-2-3-2-5"/><path d="M14 19c0-2 2-3 2-5s-2-3-2-5"/><path d="M4 21h16"/></svg>`;
            case 'tanning':
              return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M7 4c2 2 8 2 10 0l2 5-2 3 2 7c-3-1-11-1-14 0l2-7-2-3 2-5Z"/></svg>`;
            case 'flint':
              return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 19 15 12 21 5 15 12 3"/><path d="M12 3v18"/></svg>`;
            case 'axes':
              return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20 18 8"/><path d="M13 5c3 0 6 3 6 6l-5 2-3-3 2-5Z"/></svg>`;
            case 'wedges':
              return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 19 12 4 19 19 5 19"/><path d="M9 14h6"/></svg>`;
            case 'traps':
              return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="13" r="7"/><path d="M8 10l2 3-2 3M16 10l-2 3 2 3"/></svg>`;
            case 'nets':
              return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 10h16M4 15h16M10 4v16M15 4v16"/></svg>`;
            default:
              return '';
          }
        }

        /* =====================================================================
           9. RENDERING: HUD, 2D-LAGERKARTE, FORSCHUNG, WILDNIS & SHEETS
           ===================================================================== */
        function getHeroCaveSVG() {
          return `
            <svg width="74" height="56" viewBox="0 0 88 66" fill="none" aria-hidden="true">
              <defs>
                <radialGradient id="caveGlowGrad" cx="50%" cy="62%" r="52%">
                  <stop offset="0%" stop-color="#fde047" stop-opacity="0.95"/>
                  <stop offset="48%" stop-color="#f97316" stop-opacity="0.72"/>
                  <stop offset="100%" stop-color="#1c1410" stop-opacity="0"/>
                </radialGradient>
                <linearGradient id="caveRockGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stop-color="#5c4b41"/>
                  <stop offset="55%" stop-color="#362b26"/>
                  <stop offset="100%" stop-color="#1e1714"/>
                </linearGradient>
              </defs>
              <ellipse cx="44" cy="57" rx="37" ry="8" fill="#0b0807" opacity="0.65"/>
              <path d="M9 55 L15 28 L29 14 L46 10 L62 15 L74 29 L79 55 Z" fill="url(#caveRockGrad)" stroke="#8c6d56" stroke-width="1.5"/>
              <path d="M23 55 C23 31 32 21 44 21 C56 21 65 31 65 55 Z" fill="#160f0c"/>
              <ellipse cx="44" cy="44" rx="20" ry="15" fill="url(#caveGlowGrad)"/>
              <path d="M20 53 C21 31 30 19 44 19 C58 19 67 31 68 53" stroke="#efe5d5" stroke-width="3.2" stroke-linecap="round"/>
              <path d="M26 30 L19 25 M33 22 L29 15 M55 22 L59 15 M62 30 L69 25" stroke="#e5d5be" stroke-width="2.6" stroke-linecap="round"/>
              <path d="M38 49 L50 49 L47 41 L41 41 Z" fill="#47352b" stroke="#f59e0b" stroke-width="1.1"/>
              <circle cx="44" cy="36" r="4.2" fill="#fde047" opacity="0.95"/>
              <path d="M39 36 L49 36" stroke="#fffbeb" stroke-width="1.8" stroke-linecap="round"/>
              <circle cx="38.5" cy="36" r="1.7" fill="#fef08a"/>
              <circle cx="49.5" cy="36" r="1.7" fill="#fef08a"/>
              <line x1="16" y1="43" x2="16" y2="54" stroke="#785134" stroke-width="2"/>
              <circle cx="16" cy="41" r="3" fill="#fb923c"/>
              <line x1="72" y1="43" x2="72" y2="54" stroke="#785134" stroke-width="2"/>
              <circle cx="72" cy="41" r="3" fill="#fb923c"/>
            </svg>
          `;
        }

        function getHeroRoleIconSVG(role, color) {
          if (role === 'Tank') {
            return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.5 8.5 8 9.5 4.5-1 8-4.5 8-9.5V6l-8-3Z"/><path d="M9 11h6M12 8v7"/></svg>`;
          }
          if (role === 'Fernkampf') {
            return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>`;
          }
          return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4.5 19.5 9.5 10 19l-5.5 1.5L6 15l8.5-10.5Z"/><path d="m12 7 5 5"/></svg>`;
        }

        function getInventoryIconSVG(itemId, color) {
          if (itemId === 'gearChest') {
            return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 12h18"/><path d="M7 7V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2"/><rect x="10" y="10" width="4" height="4" rx="1"/></svg>`;
          }
          if (itemId === 'pvpPaint') {
            return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/><path d="M9.5 14.5 14.5 9.5"/></svg>`;
          }
          if (itemId === 'pvePaint') {
            return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`;
          }
          if (itemId === 'bones' || itemId === 'goldenBones') {
            return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 10c.7-.7 1.7-1 2.5-.5a2.2 2.2 0 0 1 .4 3.5c-.6.6-.6 1.4 0 2a2.2 2.2 0 0 1-3.1 3.1c-.6-.6-1.4-.6-2 0a2.2 2.2 0 0 1-3.5-.4c-.5-.8-.2-1.8.5-2.5L9.8 13.2c-.7.7-1.7 1-2.5.5a2.2 2.2 0 0 1-.4-3.5c.6-.6.6-1.4 0-2A2.2 2.2 0 0 1 10 5.1c.6.6 1.4.6 2 0a2.2 2.2 0 0 1 3.5.4c.5.8.2 1.8-.5 2.5L17 10Z"/></svg>`;
          }
          if (itemId === 'heroXp') {
            return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>`;
          }
          if (itemId === 'teleportItem') {
            return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z"/><circle cx="12" cy="10" r="3"/></svg>`;
          }
          if (itemId === 'shamanTotem') {
            return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20"/><path d="M7 6h10l-1.5 4h-7L7 6Z"/><path d="M6 12h12"/><path d="M8 16h8l-1 4H9l-1-4Z"/><circle cx="10" cy="8" r="0.8" fill="${color}"/><circle cx="14" cy="8" r="0.8" fill="${color}"/></svg>`;
          }
          if (itemId.startsWith('speedup')) {
            return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
          }
          if (itemId === 'amethystSmall') {
            return `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <polygon points="16,3 26,10 23,26 9,26 6,10" fill="#a855f7" stroke="#f3e8ff" stroke-width="1.8" stroke-linejoin="round"/>
              <polygon points="16,3 26,10 16,15 6,10" fill="#d8b4fe" fill-opacity="0.75"/>
              <polygon points="16,15 26,10 23,26 16,28" fill="#7e22ce" fill-opacity="0.75"/>
              <circle cx="13" cy="10" r="1.6" fill="#ffffff"/>
            </svg>`;
          }
          if (itemId === 'amethystLarge') {
            return `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <polygon points="7,12 12,6 16,13 13,26 5,23" fill="#9333ea" stroke="#f3e8ff" stroke-width="1.4" stroke-linejoin="round"/>
              <polygon points="25,11 20,6 16,14 19,26 27,23" fill="#7e22ce" stroke="#f3e8ff" stroke-width="1.4" stroke-linejoin="round"/>
              <polygon points="16,2 23,9 20,28 12,28 9,9" fill="#c084fc" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
              <polygon points="16,2 23,9 16,15 9,9" fill="#f3e8ff" fill-opacity="0.8"/>
              <path d="M16 15v13" stroke="#f3e8ff" stroke-width="1.4"/>
            </svg>`;
          }
          if (itemId === 'dodoEssence') {
            return `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <ellipse cx="16" cy="25.5" rx="12" ry="4" fill="#78350f" stroke="#fbbf24" stroke-width="1.3"/>
              <path d="M5 24.5 C9 27.5 23 27.5 27 24.5" stroke="#d97706" stroke-width="1.8" stroke-linecap="round"/>
              <!-- Linkes Dodo-Ei -->
              <path d="M11.5 8 C7.8 8 5.8 13.5 6.2 18.5 C6.5 22.2 8.8 24.5 12 24.5 C15.2 24.5 17 22 17 18.2 C17 13.2 15.2 8 11.5 8 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.5"/>
              <circle cx="10" cy="14" r="1.5" fill="#d97706"/>
              <circle cx="13.5" cy="18" r="1.8" fill="#c084fc"/>
              <circle cx="9.5" cy="20" r="1.1" fill="#d97706"/>
              <!-- Rechtes größeres Riesen-Dodo-Ei im Vordergrund -->
              <path d="M19.5 5.5 C15.2 5.5 13 12 13.4 17.8 C13.8 22.4 16.4 25 20 25 C23.6 25 26 22.2 26 17.6 C26 11.8 23.8 5.5 19.5 5.5 Z" fill="#fffbeb" stroke="#d97706" stroke-width="1.7"/>
              <circle cx="18" cy="11.5" r="1.7" fill="#f59e0b"/>
              <circle cx="22" cy="15.5" r="2.1" fill="#a855f7"/>
              <circle cx="17.5" cy="19" r="1.6" fill="#d97706"/>
              <circle cx="21.8" cy="21" r="1.2" fill="#f59e0b"/>
              <path d="M17.5 8.2 C18.5 7.4 20 7.4 21 8.2" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>
            </svg>`;
          }
          if (itemId === 'vipToken100' || itemId === 'vipToken500') {
            const isBig = itemId === 'vipToken500';
            return `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="${isBig ? '#b45309' : '#854d0e'}" stroke="#fde047" stroke-width="1.8" stroke-linejoin="round"/>
              <polygon points="16,5 25,10.5 25,21.5 16,27 7,21.5 7,10.5" fill="${isBig ? '#f59e0b' : '#eab308'}" fill-opacity="0.4"/>
              <path d="m8.5 13 2.2 7.5h10.6l2.2-7.5-4.3 4.2-3.2-5.2-3.2 5.2-4.3-4.2Z" fill="#fef08a" stroke="#78350f" stroke-width="1.2" stroke-linejoin="round"/>
              <text x="16" y="25.5" text-anchor="middle" fill="#ffffff" font-size="6.8" font-weight="900" font-family="monospace">${isBig ? '+500' : '+100'}</text>
            </svg>`;
          }
          return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/></svg>`;
        }

        function renderHUD() {
          const meatEl = document.getElementById('hud-meat');
          const woodEl = document.getElementById('hud-wood');
          const stoneEl = document.getElementById('hud-stone');
          const furEl = document.getElementById('hud-fur');
          const sapEl = document.getElementById('hud-sapphires');
          const popEl = document.getElementById('hud-pop');
          if (!meatEl || !woodEl || !stoneEl || !furEl || !popEl) return;

          const rates = computeEconomyRates();

          meatEl.textContent = fmtNum(state.resources.meat);
          woodEl.textContent = fmtNum(state.resources.wood);
          stoneEl.textContent = fmtNum(state.resources.stone);
          furEl.textContent = fmtNum(state.resources.fur);
          if (sapEl) sapEl.textContent = fmtNum(getSapphireBalance());
          popEl.textContent = `${getFreePop()}/${state.pop.total}`;

          const setRate = (id, val) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.textContent = fmtRate(val);
            el.className = 'res-rate ' + (val > 0.4 ? 'pos' : val < -0.4 ? 'neg' : '');
          };
          setRate('rate-meat', rates.meatNet);
          setRate('rate-wood', rates.woodNet);
          setRate('rate-stone', rates.stoneNet);
          setRate('rate-fur', rates.furNet);

          const mEl = document.getElementById('rate-morale');
          if (mEl) {
            mEl.textContent = `Moral ${state.morale}%`;
            mEl.className = 'res-rate ' + (state.morale >= 85 ? 'pos' : state.morale < 65 ? 'neg' : '');
          }

          // VIP-Anzeige oben direkt neben Moral
          const vipInfo = getVipInfo();
          const vipLvlEl = document.getElementById('hud-vip-level');
          const vipPtsEl = document.getElementById('hud-vip-pts');
          const vipDotEl = document.getElementById('hudVipDot');
          const vipBtnEl = document.getElementById('btnHudVip');
          if (vipLvlEl) {
            vipLvlEl.textContent = `VIP ${vipInfo.level}`;
          }
          if (vipPtsEl) {
            vipPtsEl.textContent = vipInfo.next
              ? `+${vipInfo.current.resProdPct}% · ${fmtNum(vipInfo.points)}`
              : `+${vipInfo.current.resProdPct}% MAX`;
          }
          if (vipBtnEl) {
            vipBtnEl.title = `VIP ${vipInfo.level} (${vipInfo.current.title}) — Produktion +${vipInfo.current.resProdPct}%, Bautempo +${vipInfo.current.buildSpeedPct}%, Marschtempo +${vipInfo.current.marchSpeedPct}%, Truppenkraft +${vipInfo.current.troopPowerPct}%`;
          }
          if (vipDotEl) {
            const notify = hasVipNotification();
            vipDotEl.classList.toggle('visible', notify);
            vipDotEl.classList.toggle('hidden', !notify);
          }

          renderProfileHud();

          const setTabDot = (id, count) => {
            const el = document.getElementById(id);
            if (!el) return;
            if (count > 0) {
              el.textContent = count > 99 ? '99+' : String(count);
              el.classList.add('visible');
            } else {
              el.textContent = '';
              el.classList.remove('visible');
            }
          };

          const activeM = (state.worldMarches || []).length;
          setTabDot('navWorldHint', activeM);

          const inv = state.inventory || {};
          let heroActionCount = (inv.gearChest || 0) + getUnreadBattleCount();
          for (const h of HEROES_LIST) {
            const hs = state.heroes && state.heroes[h.id];
            if (!hs) continue;
            if (!hs.unlocked && hs.shards >= 10) heroActionCount++;
            else if (hs.unlocked && hs.stars < 5 && hs.shards >= getHeroStarPartCost(hs.stars, getHeroStarTier(hs))) heroActionCount++;
          }
          setTabDot('navHeroesHint', heroActionCount);

          const usableInvCount =
            (inv.gearChest || 0) +
            (inv.bones || 0) +
            (inv.goldenBones || 0) +
            (inv.crateMeat || 0) +
            (inv.crateWood || 0) +
            (inv.crateStone || 0) +
            (inv.crateFur || 0) +
            (inv.vipToken100 || 0) +
            (inv.vipToken500 || 0);
          setTabDot('navInvHint', usableInvCount);

          const readyExps = state.activeExpeditions.filter((e) => e.completed).length;
          setTabDot('navWildHint', readyExps > 0 ? readyExps : state.activeExpeditions.length);
        }

        function renderVillageMap() {
          if (!isShellMounted()) return;

          const now = Date.now();
          const rates = computeEconomyRates();
          const overheat = isOverheatMode();

          // Wetter-Banner & Vignetten
          const wEl = document.getElementById('weatherBannerText');
          const wRem = Math.max(0, Math.ceil((state.weather.phaseEndsAt - now) / 1000));
          const frostVig = document.getElementById('frostVignette');
          const ashVig = document.getElementById('ashVignette');

          if (wEl && frostVig && ashVig) {
            if (state.weather.phase === 'calm') {
              wEl.textContent = `Ruhige Asche-Nacht · Wechsel in ${fmtClock(wRem)}`;
              wEl.className = 'weather-line';
              frostVig.classList.remove('active');
              ashVig.classList.remove('active');
            } else if (state.weather.phase === 'warning') {
              const name = state.weather.type === 'cold' ? 'Kälteeinbruch' : 'Aschesturm';
              wEl.textContent = `Vorwarnung: ${name} in ${fmtClock(wRem)} · Holz prüfen`;
              wEl.className = 'weather-line warn';
              frostVig.classList.remove('active');
              ashVig.classList.remove('active');
            } else {
              const isCold = state.weather.type === 'cold';
              const name = isCold ? 'Kälteeinbruch aktiv' : 'Aschesturm aktiv';
              const extra = isCold ? 'Holz +45 %' : 'Holz +55 %';
              wEl.textContent = `${name} (${fmtClock(wRem)}) · ${extra}`;
              wEl.className = 'weather-line ' + (isCold ? 'cold' : 'ash');
              frostVig.classList.toggle('active', isCold);
              ashVig.classList.toggle('active', !isCold);
            }
          }

          // Alle 15 Gebäude-Zustände an die animierte 3D-Dorfszene synchronisieren
          const inv = state.inventory || {};
          const freeBoneReady = now >= (state.heroCaveFreeAt || 0);
          const marketClaimReady = now >= (state.marketClaimAt || 0);
          const injuredCountTotal = getTotalInjuredTroops();
          const fallenCountTotal = getTotalFallenTroops();
          const buildingSnapshots = [];

          for (const id of BUILDING_ORDER) {
            const def = BUILDINGS[id];
            const bState = state.buildings[id];
            const isVisibleInUI = BuildingRegistry.isVisibleInUI(id, state);
            const isBuilding = Boolean(state.activeBuild && state.activeBuild.buildingId === id);
            const isResearchingHere = id === 'workshop' && Boolean(state.activeResearch);
            const trainingJobHere = def.troopType ? getActiveTraining(def.troopType) : null;
            const isTrainingHere = Boolean(trainingJobHere);
            const isHealingHere = id === 'infirmary' && Boolean(state.activeHealing);
            const evalReq = evaluateBuildingRequirements(id);
            const nextCost = evalReq.isMax ? null : getBuildingCost(id, evalReq.targetLevel);
            const canUpgradeNow = !state.activeBuild && !evalReq.isMax && evalReq.allMet && canAfford(nextCost);
            const isLockedUnbuilt = bState.level === 0 && !evalReq.allMet;

            let metaText = '';
            let metaClass = '';
            let progressPct = null;

            if (isBuilding) {
              const total = Math.max(1, (state.activeBuild.endsAt - state.activeBuild.startedAt) / 1000);
              const rem = Math.max(0, (state.activeBuild.endsAt - now) / 1000);
              progressPct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
              metaText = `Bau ${fmtClock(rem)}`;
              metaClass = 'is-building';
            } else if (isResearchingHere) {
              const total = Math.max(1, (state.activeResearch.endsAt - state.activeResearch.startedAt) / 1000);
              const rem = Math.max(0, (state.activeResearch.endsAt - now) / 1000);
              progressPct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
              metaText = `Forschen ${fmtClock(rem)}`;
              metaClass = 'is-building';
            } else if (isTrainingHere && trainingJobHere) {
              const total = Math.max(1, (trainingJobHere.endsAt - trainingJobHere.startedAt) / 1000);
              const rem = Math.max(0, (trainingJobHere.endsAt - now) / 1000);
              progressPct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
              metaText = `Ausb. ${fmtClock(rem)}`;
              metaClass = 'is-building';
            } else if (isHealingHere) {
              const total = Math.max(1, (state.activeHealing.endsAt - state.activeHealing.startedAt) / 1000);
              const rem = Math.max(0, (state.activeHealing.endsAt - now) / 1000);
              progressPct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
              metaText = `Heilt ${fmtClock(rem)}`;
              metaClass = 'is-building';
            } else if (bState.level === 0) {
              metaText = isLockedUnbuilt ? 'Gesperrt' : 'Baubar';
              metaClass = isLockedUnbuilt ? 'is-locked' : 'can-up';
            } else if (def.isHeroCave) {
              const bCnt = inv.bones || 0;
              const gCnt = inv.goldenBones || 0;
              if (freeBoneReady) {
                metaText = 'Gratis Knochen!';
                metaClass = 'can-up';
              } else {
                metaText = `${bCnt} Kn · ${gCnt} Gold`;
                metaClass = gCnt > 0 ? 'is-gold' : '';
              }
            } else if (id === 'infirmary') {
              const cap = getInfirmaryCapacity(bState.level);
              metaText = injuredCountTotal > 0 ? `St. ${bState.level} · ${injuredCountTotal}/${cap} verl.` : `St. ${bState.level} · 0/${cap}`;
              metaClass = injuredCountTotal > 0 ? 'is-gold' : canUpgradeNow ? 'can-up' : '';
            } else if (id === 'graveyard') {
              metaText = fallenCountTotal > 0 ? `St. ${bState.level} · ${fallenCountTotal} Gef.` : `St. ${bState.level} · Ruhig`;
              metaClass = fallenCountTotal > 0 ? 'is-gold' : canUpgradeNow ? 'can-up' : '';
            } else if (id === 'marketplace') {
              if (marketClaimReady) {
                metaText = '+300 Ausdauer!';
                metaClass = 'can-up';
              } else {
                const remSec = Math.max(0, Math.ceil((state.marketClaimAt - now) / 1000));
                metaText = `St. ${bState.level} · ${fmtClock(remSec)}`;
                if (canUpgradeNow) metaClass = 'can-up';
              }
            } else if (id === 'warehouse') {
              const caps = getWarehouseSafeCaps(bState.level);
              metaText = `St. ${bState.level} · Safe ${fmtNum(caps.wood)}`;
              if (canUpgradeNow) metaClass = 'can-up';
            } else if (def.troopType) {
              const cnt = (state.troops && state.troops[def.troopType]) || 0;
              metaText = `St. ${bState.level} · ${def.role} (${cnt})`;
              if (canUpgradeNow) metaClass = 'can-up';
            } else if (id === 'hut') {
              metaText = `St. ${bState.level} · ${state.pop.total}/${getPopMax()}`;
              if (canUpgradeNow) metaClass = 'can-up';
            } else {
              const workerStr = def.hasWorkers ? ` · ${bState.workers}/${def.maxWorkers(bState.level)}` : '';
              metaText = `St. ${bState.level}${workerStr}`;
              if (canUpgradeNow) metaClass = 'can-up';
            }

            buildingSnapshots.push({
              id,
              shortName: def.shortName,
              name: def.name,
              level: bState.level,
              isMain: Boolean(def.isMain),
              isHeroCave: Boolean(def.isHeroCave),
              isBuilding,
              isResearching: isResearchingHere,
              isTraining: isTrainingHere,
              isHealing: isHealingHere,
              isVisible: isVisibleInUI,
              isLocked: isLockedUnbuilt,
              canUpgrade: canUpgradeNow,
              metaText,
              metaClass,
              progressPct,
              workers: bState.workers || 0,
              freeBoneReady: def.isHeroCave ? freeBoneReady : false,
              hasMarketClaim: id === 'marketplace' && bState.level > 0 ? marketClaimReady : false,
              fallenCount: id === 'graveyard' ? fallenCountTotal : 0,
              injuredCount: id === 'infirmary' ? injuredCountTotal : 0,
              volcanoInjuredCount:
                id === 'infirmary'
                  ? (state.activeHealing ? state.activeHealing.volcanoCount || 0 : 0) + getTotalVolcanoInjuredTroops()
                  : 0
            });
          }

          if (window.Village3D) {
            window.Village3D.syncState({
              ember: state.ember,
              overheat,
              autoFeedActive: rates.autoFeedActive,
              weatherPhase: state.weather.phase,
              weatherType: state.weather.type,
              popTotal: state.pop.total,
              buildings: buildingSnapshots
            });
          }

          // Bau- oder Ausbildungs-Fortschrittsleiste am unteren Rand der Karte
          const qBar = document.getElementById('villageQueueBar');
          const freeBtn = document.getElementById('btnQueueFreeFinish');
          const sapBtn = document.getElementById('btnQueueSapphireFinish');
          const qNameEl = document.getElementById('queueBuildName');
          const qTimeEl = document.getElementById('queueBuildTime');
          const qFillEl = document.getElementById('queueBuildFill');
          if (qBar && freeBtn && qNameEl && qTimeEl && qFillEl) {
            if (state.activeBuild) {
              const bDef = BUILDINGS[state.activeBuild.buildingId];
              const total = Math.max(1, (state.activeBuild.endsAt - state.activeBuild.startedAt) / 1000);
              const rem = Math.max(0, (state.activeBuild.endsAt - now) / 1000);
              const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
              const isFree = rem <= getFreeFinishSec();
              qBar.classList.add('visible');
              qNameEl.textContent = `${bDef.shortName} → St. ${state.activeBuild.targetLevel}`;
              qTimeEl.textContent = fmtClock(rem);
              qFillEl.style.width = `${pct.toFixed(1)}%`;
              freeBtn.style.display = isFree ? 'inline-flex' : 'none';
              if (sapBtn) {
                if (isFree) {
                  sapBtn.style.display = 'none';
                } else {
                  const cost = getSapphireInstantCost(rem);
                  sapBtn.style.display = 'inline-flex';
                  sapBtn.disabled = getSapphireBalance() < cost;
                  sapBtn.dataset.queueSapTarget = 'build';
                  sapBtn.innerHTML = `${SAPPHIRE_ICON_SVG}<span class="mono">${cost}</span>`;
                }
              }
            } else if (hasAnyActiveTraining()) {
              const allJobs = getAllActiveTrainings().sort((a, b) => a.endsAt - b.endsAt);
              const soonest = allJobs[0];
              const tDef = TROOP_DEFS[soonest.troopType];
              const total = Math.max(1, (soonest.endsAt - soonest.startedAt) / 1000);
              const rem = Math.max(0, (soonest.endsAt - now) / 1000);
              const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
              qBar.classList.add('visible');
              qNameEl.textContent =
                allJobs.length > 1
                  ? `Ausbildung (${allJobs.length}/3): ${soonest.count}× ${tDef.name}`
                  : `Ausbildung: ${soonest.count}× ${tDef.name}`;
              qTimeEl.textContent = fmtClock(rem);
              qFillEl.style.width = `${pct.toFixed(1)}%`;
              freeBtn.style.display = 'none';
              if (sapBtn) {
                const cost = getSapphireInstantCost(rem);
                sapBtn.style.display = 'inline-flex';
                sapBtn.disabled = getSapphireBalance() < cost;
                sapBtn.dataset.queueSapTarget = `train:${soonest.troopType}`;
                sapBtn.innerHTML = `${SAPPHIRE_ICON_SVG}<span class="mono">${cost}</span>`;
              }
            } else {
              qBar.classList.remove('visible');
              if (sapBtn) sapBtn.style.display = 'none';
            }
          }
        }

        const HERO_PORTRAIT_IMAGES = {
          rexar: heroRexarImg,
          aurelia: heroAureliaImg,
          torv: heroTorvImg,
          sera: heroSeraImg,
          mira: heroMiraImg,
          valkor: heroValkorImg,
          zara: heroZaraImg,
          brak: heroBrakImg,
          krag: heroKragImg
        };

        const HERO_RELIC_META = {
          rexar: { name: 'Caldera-Siegel', short: 'Holz & Stein' },
          aurelia: { name: 'Obsidian-Kodex', short: 'Feuer & Wissen' },
          valkor: { name: 'Mammut-Banner', short: 'Steinbruch' },
          zara: { name: 'Raptor-Talisman', short: 'Jagd & Fell' },
          brak: { name: 'Ascheaxt-Totem', short: 'Holzfäller' },
          krag: { name: 'Basalt-Siegel', short: 'Steinbruch' },
          mira: { name: 'Späher-Kompass', short: 'Marschtempo' },
          torv: { name: 'Stammes-Fackel', short: 'Holzvorrat' },
          sera: { name: 'Winterfell-Fibel', short: 'Fell-Ertrag' }
        };

        function getHeroShortName(heroDef) {
          return heroDef && heroDef.name ? heroDef.name.split(' ')[0] : 'Held';
        }

        function getHeroRarityBadgeCode(rarity) {
          if (rarity === 'legendary') return 'SSR';
          if (rarity === 'epic') return 'SR';
          return 'R';
        }

        function computeHeroTroopCap(heroDef, hState) {
          const baseByRarity = heroDef.rarity === 'legendary' ? 1600 : heroDef.rarity === 'epic' ? 1150 : 800;
          const lvl = hState && hState.unlocked ? Math.max(1, hState.level || 1) : 1;
          const effStars = hState && hState.unlocked ? Math.max(1, getHeroEffectiveStars(hState)) : 1;
          const gearBonus = hState && hState.unlocked ? Math.round(getHeroGearPower(hState) * 0.45) : 0;
          return Math.round(baseByRarity + (lvl - 1) * 145 + (effStars - 1) * 620 + gearBonus);
        }

        function getHeroCombatStats(heroDef, hState) {
          const power = Math.max(RARITY_META[heroDef.rarity].basePower, getHeroPower(heroDef, hState));
          const roleWeights =
            heroDef.role === 'Tank'
              ? { atk: 0.72, def: 1.32, hp: 1.45 }
              : heroDef.role === 'Fernkampf'
                ? { atk: 1.38, def: 0.76, hp: 0.92 }
                : { atk: 1.15, def: 1.05, hp: 1.12 };
          return {
            atk: Math.round(power * 0.34 * roleWeights.atk),
            def: Math.round(power * 0.28 * roleWeights.def),
            hp: Math.round(power * 2.15 * roleWeights.hp)
          };
        }

        function getSortedHeroesList() {
          const rarityOrder = { legendary: 0, epic: 1, rare: 2 };
          return [...HEROES_LIST].sort((a, b) => {
            const ha = (state.heroes && state.heroes[a.id]) || { unlocked: false, level: 1, stars: 1, shards: 0 };
            const hb = (state.heroes && state.heroes[b.id]) || { unlocked: false, level: 1, stars: 1, shards: 0 };
            if (ha.unlocked !== hb.unlocked) return ha.unlocked ? -1 : 1;
            const rDiff = (rarityOrder[a.rarity] ?? 3) - (rarityOrder[b.rarity] ?? 3);
            if (rDiff !== 0) return rDiff;
            if (ha.unlocked) return (hb.level || 1) - (ha.level || 1);
            return (hb.shards || 0) - (ha.shards || 0);
          });
        }

        function getBestBagItemForSlot(roleKey, slotKey) {
          const bag = Array.isArray(state.equipmentBag) ? state.equipmentBag : [];
          let best = null;
          let bestBonus = -1;
          for (const it of bag) {
            if (!it || it.role !== roleKey || it.slot !== slotKey) continue;
            const b = Number(it.bonus || (GEAR_RARITY_MAP[it.rarity]?.bonus || 0));
            if (b > bestBonus) {
              bestBonus = b;
              best = it;
            }
          }
          return best;
        }

        function heroSlotHasBetterGear(heroDef, hState, slotKey) {
          if (!hState || !hState.unlocked) return false;
          const roleKey = getHeroRoleKey(heroDef.role);
          const best = getBestBagItemForSlot(roleKey, slotKey);
          if (!best) return false;
          const eq = hState.equipped && hState.equipped[slotKey];
          const eqBonus = eq ? Number(eq.bonus || (GEAR_RARITY_MAP[eq.rarity]?.bonus || 0)) : -1;
          const bestBonus = Number(best.bonus || (GEAR_RARITY_MAP[best.rarity]?.bonus || 0));
          return bestBonus > eqBonus;
        }

        function heroHasBetterGearAvailable(heroDef, hState) {
          if (!hState || !hState.unlocked) return false;
          return GEAR_SLOTS.some((s) => heroSlotHasBetterGear(heroDef, hState, s.key));
        }

        function heroHasUpgradeableSkill(heroDef, hState) {
          if (!hState || !hState.unlocked) return false;
          const skillsState = ensureHeroSkills(hState);
          const maxAllowedLv = getHeroMaxSkillLevel(hState);
          const pvpPaint = (state.inventory && state.inventory.pvpPaint) || 0;
          const pvePaint = (state.inventory && state.inventory.pvePaint) || 0;
          const defs = HERO_SKILLS_MAP[heroDef.id] || { pvp: [], pve: [] };
          for (let i = 0; i < (defs.pvp || []).length; i++) {
            const lv = (skillsState.pvp && skillsState.pvp[i]) || 1;
            if (lv < maxAllowedLv && pvpPaint >= getSkillUpgradeCost(lv)) return true;
          }
          for (let i = 0; i < (defs.pve || []).length; i++) {
            const lv = (skillsState.pve && skillsState.pve[i]) || 1;
            if (lv < maxAllowedLv && pvePaint >= getSkillUpgradeCost(lv)) return true;
          }
          return false;
        }

        function heroHasAnyNotification(heroDef, hState) {
          if (!hState) return false;
          if (!hState.unlocked) return (hState.shards || 0) >= 10;
          const heroXp = (state.inventory && state.inventory.heroXp) || 0;
          const canLvl = (hState.level || 1) < 50 && heroXp >= getHeroLevelCost(hState.level || 1);
          const canAsc = (hState.stars || 1) < 5 && (hState.shards || 0) >= getHeroStarPartCost(hState.stars || 1, getHeroStarTier(hState));
          return canLvl || canAsc || heroHasBetterGearAvailable(heroDef, hState) || heroHasUpgradeableSkill(heroDef, hState);
        }

        function renderHeroClassCrestSVG(role, size = 14) {
          if (role === 'Tank') {
            return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.5 4.5 5.6v6.2c0 4.9 3.1 8.5 7.5 9.8 4.4-1.3 7.5-4.9 7.5-9.8V5.6L12 2.5Z" fill="#2563eb" stroke="#bfdbfe" stroke-width="1.8"/><path d="M12 6.5v10.5M7.5 11.2h9" stroke="#eff6ff" stroke-width="1.8" stroke-linecap="round"/></svg>`;
          }
          if (role === 'Fernkampf') {
            return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.5 4.5 5.6v6.2c0 4.9 3.1 8.5 7.5 9.8 4.4-1.3 7.5-4.9 7.5-9.8V5.6L12 2.5Z" fill="#0d9488" stroke="#99f6e4" stroke-width="1.8"/><path d="M8.5 15.5c1.2-3.5 3.8-6.2 7-7.2M15.5 8.3l-2.8.3m2.8-.3-.3 2.8M8 10.5c2.2.8 4.2 2.8 5 5" stroke="#f0fdfa" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
          }
          return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.5 4.5 5.6v6.2c0 4.9 3.1 8.5 7.5 9.8 4.4-1.3 7.5-4.9 7.5-9.8V5.6L12 2.5Z" fill="#b45309" stroke="#fde68a" stroke-width="1.8"/><path d="m8.2 15.8 7.6-7.6M13.5 7.8l2.7 2.7M8.2 8.2l7.6 7.6" stroke="#fffbeb" stroke-width="1.8" stroke-linecap="round"/></svg>`;
        }

        // 5-teiliger Kristall-Stern (0..5 gefüllte Zacken im Uhrzeigersinn)
        const HERO_STAR_PETAL_PATHS = (() => {
          const cx = 12;
          const cy = 12;
          const R = 9.8;
          const r = 4.45;
          const toRad = (deg) => (deg * Math.PI) / 180;
          const pt = (rad, dist) => `${(cx + Math.cos(rad) * dist).toFixed(2)},${(cy + Math.sin(rad) * dist).toFixed(2)}`;
          const paths = [];
          for (let k = 0; k < 5; k++) {
            const tipDeg = -90 + k * 72;
            const leftDeg = tipDeg - 36;
            const rightDeg = tipDeg + 36;
            paths.push(`M${cx},${cy} L${pt(toRad(leftDeg), r)} L${pt(toRad(tipDeg), R)} L${pt(toRad(rightDeg), r)} Z`);
          }
          return paths;
        })();

        function renderHeroStarSVG(fillPartsOrBool, size = 14) {
          const parts =
            typeof fillPartsOrBool === 'boolean'
              ? fillPartsOrBool
                ? HERO_STAR_PARTS
                : 0
              : Math.max(0, Math.min(HERO_STAR_PARTS, Math.floor(Number(fillPartsOrBool || 0))));
          const isFull = parts >= HERO_STAR_PARTS;
          const isPartial = parts > 0 && parts < HERO_STAR_PARTS;
          const petalsHtml = HERO_STAR_PETAL_PATHS.map((d, idx) => {
            const lit = idx < parts;
            const fill = lit ? (isFull ? '#38f2ff' : '#22d3ee') : 'rgba(148, 184, 218, 0.2)';
            const stroke = lit ? '#e0ffff' : 'rgba(148, 184, 218, 0.34)';
            return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="0.95" stroke-linejoin="round"/>`;
          }).join('');
          return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true" class="hd-star-svg ${isFull ? 'is-filled' : isPartial ? 'is-partial' : ''}">${petalsHtml}</svg>`;
        }

        function renderGearSlotIconSVG(slotKey, color = '#e2e8f0') {
          if (slotKey === 'helm') {
            return `<svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <path d="M8 21c0-6.2 4.3-11 10-11s10 4.8 10 11v4H8v-4Z" fill="${color}" fill-opacity="0.28" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
              <path d="M12 16.5c1.8-1 4-1.4 6-1.4s4.2.4 6 1.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>
              <path d="M11 22h14v4H11z" fill="rgba(15,23,42,0.72)" stroke="${color}" stroke-width="1.6"/>
              <path d="M18 7v5M14 9l1.5 2.5M22 9l-1.5 2.5" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>
            </svg>`;
          }
          if (slotKey === 'ruestung') {
            return `<svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <path d="M11 8 6 12.5 9.5 17l2.5-1.5V28h12V15.5L26.5 17 30 12.5 25 8l-3.5 2.5h-7L11 8Z" fill="${color}" fill-opacity="0.28" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
              <path d="M18 11v16M13 18h10" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>
            </svg>`;
          }
          if (slotKey === 'waffe') {
            return `<svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <!-- Urzeitliche Obsidian-Streitaxt & Klinge -->
              <path d="M9 28 26 11" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>
              <path d="M18 8c4.5-2 9.5-.5 11.5 2.5-3 3.5-7 5-11.5 3.5L18 8Z" fill="${color}" fill-opacity="0.34" stroke="${color}" stroke-width="1.9" stroke-linejoin="round"/>
              <path d="M23 14c2 4.5.5 9.5-2.5 11.5-3.5-3-5-7-3.5-11.5L23 14Z" fill="${color}" fill-opacity="0.28" stroke="${color}" stroke-width="1.9" stroke-linejoin="round"/>
              <circle cx="21.5" cy="14.5" r="2.1" fill="#fde68a"/>
              <circle cx="8.5" cy="28.5" r="2" fill="${color}"/>
            </svg>`;
          }
          // Amulett-Halskette mit Krallenfassung & Edelstein-Anhänger
          return `<svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <path d="M10 7c0 5.5 3.6 9.8 8 10.5 4.4-.7 8-5 8-10.5" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-dasharray="2.5 2.2"/>
            <circle cx="11.2" cy="12" r="1.4" fill="#fde68a"/>
            <circle cx="24.8" cy="12" r="1.4" fill="#fde68a"/>
            <circle cx="18" cy="17.2" r="2" fill="#fde68a" stroke="${color}" stroke-width="1.2"/>
            <polygon points="18,18.5 24.5,24.5 18,32 11.5,24.5" fill="${color}" fill-opacity="0.36" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
            <polygon points="18,21.2 21.5,24.5 18,28.8 14.5,24.5" fill="#fff" fill-opacity="0.78"/>
          </svg>`;
        }

        function renderFallbackHeroSVG(heroDef) {
          const palettes = {
            zara: { bg1: '#581c87', bg2: '#1e1b4b', skin: '#eab896', hair: '#f43f5e', cloak: '#7c2d12', accent: '#f0abfc', trim: '#fbbf24' },
            brak: { bg1: '#7c2d12', bg2: '#292524', skin: '#d89b72', hair: '#451a03', cloak: '#9a3412', accent: '#fb923c', trim: '#fde68a' },
            krag: { bg1: '#1e3a8a', bg2: '#0f172a', skin: '#dca57c', hair: '#334155', cloak: '#475569', accent: '#38bdf8', trim: '#cbd5e1' }
          };
          const p = palettes[heroDef.id] || {
            bg1: '#1d4ed8',
            bg2: '#0f172a',
            skin: '#e5b28c',
            hair: '#3f2a1d',
            cloak: '#334155',
            accent: '#38bdf8',
            trim: '#fde68a'
          };
          const isFemale = heroDef.id === 'zara';
          return `
            <svg class="hl-portrait-svg" viewBox="0 0 180 240" preserveAspectRatio="xMidYMid slice" aria-label="${heroDef.name}">
              <defs>
                <radialGradient id="hbg_${heroDef.id}" cx="50%" cy="34%" r="68%">
                  <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.48"/>
                  <stop offset="55%" stop-color="${p.bg1}"/>
                  <stop offset="100%" stop-color="${p.bg2}"/>
                </radialGradient>
              </defs>
              <rect width="180" height="240" fill="url(#hbg_${heroDef.id})"/>
              <circle cx="90" cy="76" r="56" fill="${p.accent}" opacity="0.16"/>
              <!-- Shoulders & Fur Mantle -->
              <path d="M24 240c6-52 28-88 66-88s60 36 66 88H24Z" fill="${p.cloak}" stroke="${p.trim}" stroke-width="2.5"/>
              <path d="M40 162c14-14 32-18 50-18s36 4 50 18c-8 14-24 22-50 22s-42-8-50-22Z" fill="#e7e5e4" stroke="#94a3b8" stroke-width="2"/>
              <path d="M56 178l34 18 34-18v62H56v-62Z" fill="rgba(15,23,42,0.46)"/>
              <!-- Head & Hair -->
              ${
                isFemale
                  ? `<path d="M48 96c2-36 18-56 42-56s40 20 42 56c2 22-8 44-16 54H64c-8-10-18-32-16-54Z" fill="${p.hair}"/>`
                  : `<path d="M52 88c2-28 16-44 38-44s36 16 38 44H52Z" fill="${p.hair}"/>`
              }
              <rect x="78" y="122" width="24" height="26" rx="10" fill="${p.skin}"/>
              <ellipse cx="90" cy="96" rx="30" ry="34" fill="${p.skin}"/>
              <!-- Eyes & War Paint -->
              <path d="M68 92h14M98 92h14" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round"/>
              <circle cx="75" cy="97" r="3.4" fill="#0f172a"/>
              <circle cx="105" cy="97" r="3.4" fill="#0f172a"/>
              <circle cx="76" cy="96" r="1.1" fill="#fff"/>
              <circle cx="106" cy="96" r="1.1" fill="#fff"/>
              <path d="M65 104l12 3M115 104l-12 3" stroke="${p.accent}" stroke-width="2.4" stroke-linecap="round"/>
              ${
                isFemale
                  ? `<path d="M82 114c4 3 12 3 16 0" stroke="#9f1239" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
                  : `<path d="M64 110c6 20 18 28 26 28s20-8 26-28c-8 6-16 9-26 9s-18-3-26-9Z" fill="${p.hair}"/>`
              }
              <!-- Headband / Crest -->
              <path d="M58 76c18-8 46-8 64 0v9c-18-7-46-7-64 0v-9Z" fill="${p.trim}"/>
              <polygon points="90,62 98,74 90,82 82,74" fill="${p.accent}" stroke="#fff" stroke-width="1.4"/>
              <!-- Weapon Silhouette -->
              <path d="M144 64l10 132" stroke="#d6d3d1" stroke-width="6" stroke-linecap="round"/>
              <path d="M132 76c14-14 26-10 34 6-12 8-22 10-34-6Z" fill="${p.accent}" stroke="#fff" stroke-width="1.6"/>
            </svg>
          `;
        }

        function renderHeroPortraitHTML(heroDef, mode = 'card') {
          const imgSrc = HERO_PORTRAIT_IMAGES[heroDef.id];
          if (imgSrc) {
            return `
              <img
                class="hl-portrait-img is-${mode}"
                src="${imgSrc}"
                alt="${heroDef.name}"
                referrerPolicy="no-referrer"
                loading="lazy"
                onerror="this.style.display='none';if(this.nextElementSibling){this.nextElementSibling.style.display='flex';}"
              />
              <div class="hl-portrait-fallback" style="display:none;">${renderFallbackHeroSVG(heroDef)}</div>
            `;
          }
          return `<div class="hl-portrait-fallback" style="display:flex;">${renderFallbackHeroSVG(heroDef)}</div>`;
        }

        let gearInvRarityFilter = 'all'; // 'all' | 'gold' | 'purple' | 'blue' | 'green' | 'grey'
        let gearInvTypeFilter = 'all'; // 'all' | 'helm' | 'waffe' | 'ruestung' | 'amulett'
        let gearInvSortBy = 'default'; // 'default' | 'rarity_desc' | 'rarity_asc' | 'power_desc' | 'enhance_desc' | 'mastery_desc' | 'type'

        const GEAR_RARITY_FILTER_OPTIONS = [
          { id: 'all', label: 'Alle' },
          { id: 'gold', label: 'Mythisch', short: 'Gold' },
          { id: 'purple', label: 'Episch', short: 'Lila' },
          { id: 'blue', label: 'Selten', short: 'Blau' },
          { id: 'green', label: 'Ungew.', short: 'Grün' },
          { id: 'grey', label: 'Gewöhnl.', short: 'Grau' }
        ];

        const GEAR_TYPE_FILTER_OPTIONS = [
          { id: 'all', label: 'Alle Typen' },
          { id: 'helm', label: 'Helm' },
          { id: 'waffe', label: 'Waffe' },
          { id: 'ruestung', label: 'Panzer' },
          { id: 'amulett', label: 'Amulett' }
        ];

        const GEAR_SORT_OPTIONS = [
          { id: 'default', label: 'Standard' },
          { id: 'rarity_desc', label: 'Seltenheit ↓' },
          { id: 'rarity_asc', label: 'Seltenheit ↑' },
          { id: 'power_desc', label: 'Kampfkraft ↓' },
          { id: 'enhance_desc', label: 'Stufe (+XX) ↓' },
          { id: 'mastery_desc', label: 'Level (Lv.) ↓' },
          { id: 'type', label: 'Gegenstandstyp' }
        ];

        function filterAndSortGearItems(list, getItemFn = (x) => x, opts = {}) {
          const rarityOrder = { gold: 0, purple: 1, blue: 2, green: 3, grey: 4 };
          const slotOrder = { helm: 0, waffe: 1, ruestung: 2, amulett: 3 };
          const rFilter = opts.rarityFilter ?? gearInvRarityFilter;
          const tFilter = opts.typeFilter ?? gearInvTypeFilter;
          const sMode = opts.sortBy ?? gearInvSortBy;

          const filtered = (list || []).filter((entry) => {
            const it = getItemFn(entry);
            if (!it) return false;
            if (rFilter && rFilter !== 'all' && it.rarity !== rFilter) return false;
            if (tFilter && tFilter !== 'all' && it.slot !== tFilter) return false;
            return true;
          });

          filtered.sort((a, b) => {
            const itA = getItemFn(a);
            const itB = getItemFn(b);
            const rA = rarityOrder[itA.rarity] ?? 5;
            const rB = rarityOrder[itB.rarity] ?? 5;
            const pwrA = Number(itA.bonus || 0);
            const pwrB = Number(itB.bonus || 0);
            const enhA = Number(itA.enhanceLevel || 0);
            const enhB = Number(itB.enhanceLevel || 0);
            const mastA = Number(itA.masteryLevel || 0);
            const mastB = Number(itB.masteryLevel || 0);
            const slotA = slotOrder[itA.slot] ?? 9;
            const slotB = slotOrder[itB.slot] ?? 9;

            if (sMode === 'rarity_desc') {
              return rA - rB || pwrB - pwrA || enhB - enhA;
            }
            if (sMode === 'rarity_asc') {
              return rB - rA || pwrA - pwrB || enhA - enhB;
            }
            if (sMode === 'power_desc') {
              return pwrB - pwrA || rA - rB || enhB - enhA;
            }
            if (sMode === 'enhance_desc') {
              return enhB - enhA || mastB - mastA || rA - rB || pwrB - pwrA;
            }
            if (sMode === 'mastery_desc') {
              return mastB - mastA || enhB - enhA || rA - rB || pwrB - pwrA;
            }
            if (sMode === 'type') {
              return slotA - slotB || rA - rB || pwrB - pwrA;
            }
            // Standard: Angelegt zuerst (falls source vorhanden), dann Seltenheit, Level, Stufe, Kampfkraft
            if (a && b && a.source && b.source && a.source !== b.source) {
              return a.source === 'equipped' ? -1 : 1;
            }
            return rA - rB || mastB - mastA || enhB - enhA || pwrB - pwrA;
          });

          return filtered;
        }

        function buildGearFilterSortBarHTML(totalCount, filteredCount, compact = false) {
          const hasActiveFilter = gearInvRarityFilter !== 'all' || gearInvTypeFilter !== 'all' || gearInvSortBy !== 'default';
          return `
            <div class="rk-filter-toolbar ${compact ? 'is-compact' : ''}" role="region" aria-label="Ausrüstungs-Filter und Sortierung">
              <div class="rk-filter-row">
                <span class="rk-filter-label">Seltenheit:</span>
                <div class="rk-filter-pills">
                  ${GEAR_RARITY_FILTER_OPTIONS.map(
                    (opt) => `
                      <button
                        type="button"
                        class="rk-filter-pill is-rarity-${opt.id} ${gearInvRarityFilter === opt.id ? 'active' : ''}"
                        data-gear-rarity-filter="${opt.id}"
                      >
                        ${compact && opt.short ? opt.short : opt.label}
                      </button>
                    `
                  ).join('')}
                </div>
              </div>
              <div class="rk-filter-row">
                <span class="rk-filter-label">Typ:</span>
                <div class="rk-filter-pills">
                  ${GEAR_TYPE_FILTER_OPTIONS.map(
                    (opt) => `
                      <button
                        type="button"
                        class="rk-filter-pill ${gearInvTypeFilter === opt.id ? 'active' : ''}"
                        data-gear-type-filter="${opt.id}"
                      >
                        ${opt.label}
                      </button>
                    `
                  ).join('')}
                </div>
              </div>
              <div class="rk-filter-row is-sort-row">
                <span class="rk-filter-label">Sortieren:</span>
                <div class="rk-filter-pills">
                  ${GEAR_SORT_OPTIONS.map(
                    (opt) => `
                      <button
                        type="button"
                        class="rk-filter-pill is-sort-pill ${gearInvSortBy === opt.id ? 'active' : ''}"
                        data-gear-sort-by="${opt.id}"
                      >
                        ${opt.label}
                      </button>
                    `
                  ).join('')}
                </div>
                <span class="rk-filter-count mono">${filteredCount}/${totalCount}</span>
                ${
                  hasActiveFilter
                    ? `<button type="button" class="rk-filter-reset" data-gear-filter-reset="1" title="Filter & Sortierung zurücksetzen">✕ Reset</button>`
                    : ''
                }
              </div>
            </div>
          `;
        }

        function handleGearFilterSortClick(e) {
          const rBtn = e.target.closest('[data-gear-rarity-filter]');
          if (rBtn) {
            SoundFX.play('tap');
            const val = rBtn.dataset.gearRarityFilter;
            gearInvRarityFilter = gearInvRarityFilter === val && val !== 'all' ? 'all' : val;
            renderAll();
            return true;
          }
          const tBtn = e.target.closest('[data-gear-type-filter]');
          if (tBtn) {
            SoundFX.play('tap');
            const val = tBtn.dataset.gearTypeFilter;
            gearInvTypeFilter = gearInvTypeFilter === val && val !== 'all' ? 'all' : val;
            if (activeTab === 'heroes' && heroSubTab === 'gear') {
              selectedGearSlotFilter = gearInvTypeFilter === 'all' ? null : gearInvTypeFilter;
            }
            renderAll();
            return true;
          }
          const sBtn = e.target.closest('[data-gear-sort-by]');
          if (sBtn) {
            SoundFX.play('tap');
            gearInvSortBy = sBtn.dataset.gearSortBy || 'default';
            renderAll();
            return true;
          }
          const resetBtn = e.target.closest('[data-gear-filter-reset]');
          if (resetBtn) {
            SoundFX.play('tap');
            gearInvRarityFilter = 'all';
            gearInvTypeFilter = 'all';
            gearInvSortBy = 'default';
            if (activeTab === 'heroes' && heroSubTab === 'gear') {
              selectedGearSlotFilter = null;
            }
            renderAll();
            return true;
          }
          return false;
        }

        // Verhindert unnötige DOM-Rebuilds beim 1-Sekunden-Tick und bewahrt alle Scroll-Positionen
        function setHtmlPreservingScroll(container, html) {
          if (!container) return;
          if (container._lastRenderedHtml === html) return;

          const scrollSelectors = [
            '.hl-scroll-body',
            '.hd-scroll-body',
            '.hd-bag-list',
            '.rk-scroll-body',
            '.gm-overlay',
            '.gm-fodder-tray',
            '.gm-swap-list'
          ];
          const savedScrolls = {};
          for (const sel of scrollSelectors) {
            const el = container.querySelector(sel);
            if (el && el.scrollTop > 0) {
              savedScrolls[sel] = el.scrollTop;
            }
          }
          const parentScroll = container.scrollTop;

          container.innerHTML = html;
          container._lastRenderedHtml = html;

          if (parentScroll > 0) container.scrollTop = parentScroll;
          for (const [sel, top] of Object.entries(savedScrolls)) {
            const el = container.querySelector(sel);
            if (el) el.scrollTop = top;
          }
        }

        function renderHeroesTab() {
          const container = document.getElementById('heroesContainer');
          if (!container) return;

          const sortedHeroes = getSortedHeroesList();
          const heroXp = (state.inventory && state.inventory.heroXp) || 0;
          const bones = (state.inventory && state.inventory.bones) || 0;
          const goldenBones = (state.inventory && state.inventory.goldenBones) || 0;
          const gearChests = (state.inventory && state.inventory.gearChest) || 0;
          const pvpPaint = (state.inventory && state.inventory.pvpPaint) || 0;
          const pvePaint = (state.inventory && state.inventory.pvePaint) || 0;
          const bag = Array.isArray(state.equipmentBag) ? state.equipmentBag : [];
          const huntLogs = Array.isArray(state.huntLogs) ? state.huntLogs : [];
          const unreadBattles = getUnreadBattleCount();
          const activeHuntMarches = (state.worldMarches || []).filter((m) => m.kind === 'hunt');
          const newestBattle = huntLogs[0] || null;
          const canRecruitNow = bones > 0 || goldenBones > 0;

          if (!HEROES_LIST.some((h) => h.id === selectedGearHeroId)) {
            selectedGearHeroId = sortedHeroes[0].id;
          }

          // ==================== VIEW A: KAMPFBERICHTE ====================
          if (heroSubTab === 'battles') {
            let html = `
              <div class="hl-shell">
                <header class="hl-header">
                  <button class="hl-back-btn" data-hero-back-list="1" aria-label="Zur Heldenliste">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                  </button>
                  <h2 class="hl-title">Kampfberichte</h2>
                  <div class="hl-header-right">
                    <span class="hl-count-chip mono">${huntLogs.length}</span>
                  </div>
                </header>
                <div class="hl-scroll-body">
                  ${buildHeroBattleLogSubTabHTML(huntLogs, activeHuntMarches)}
                </div>
              </div>
            `;
            setHtmlPreservingScroll(container, html);
            return;
          }

          // ==================== VIEW B: HELDENLISTE (SCREENSHOT 1) ====================
          if (heroSubTab === 'heroes') {
            let alertBannerHtml = '';
            if (activeHuntMarches.length > 0) {
              const m = activeHuntMarches[0];
              const sp = getDinoSpecies(m.speciesId);
              const rem = Math.max(0, (m.phaseEndsAt - Date.now()) / 1000);
              const hasBattle = Boolean(m.battleId);
              alertBannerHtml = `
                <div class="hl-alert-strip ${m.outcome && m.outcome.victory ? 'victory' : ''}">
                  <div class="hl-alert-meta">
                    <div class="hl-alert-title">${hasBattle ? (m.outcome && m.outcome.victory ? `Sieg: ${sp ? sp.name : 'Saurier'} St. ${m.dinoLevel}` : `Rückzug: ${sp ? sp.name : 'Saurier'}`) : `Jagdtrupp: ${sp ? sp.name : 'Saurier'} St. ${m.dinoLevel}`}</div>
                    <div class="hl-alert-sub">${hasBattle ? `Heimkehr in ${fmtClock(rem)}` : `Eintreffen in ${fmtClock(rem)}`}</div>
                  </div>
                  ${
                    hasBattle
                      ? `<button class="hl-alert-btn" data-open-battle="${m.battleId}">Kampf</button>`
                      : `<button class="hl-alert-btn" data-goto-world-dino="${m.dinoId}">Karte</button>`
                  }
                </div>
              `;
            } else if (newestBattle && !newestBattle.read) {
              alertBannerHtml = `
                <div class="hl-alert-strip ${newestBattle.victory ? 'victory' : ''}">
                  <div class="hl-alert-meta">
                    <div class="hl-alert-title">Neues Gefecht: ${newestBattle.speciesName} St. ${newestBattle.dinoLevel}</div>
                    <div class="hl-alert-sub">${newestBattle.victory ? 'Sieg' : 'Niederlage'} · ${newestBattle.rounds.length} Runden</div>
                  </div>
                  <button class="hl-alert-btn" data-open-battle="${newestBattle.id}">Abspielen</button>
                </div>
              `;
            }

            let html = `
              <div class="hl-shell">
                <header class="hl-header">
                  <button class="hl-back-btn" data-hero-back-village="1" aria-label="Zurück zum Dorf" title="Zurück zum Dorf">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                  </button>
                  <h2 class="hl-title">Heldenliste</h2>
                  <div class="hl-header-right">
                    <button class="hl-icon-btn" data-hero-subtab="battles" title="Kampfberichte" aria-label="Kampfberichte">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m14.5 17.5 3 3 3-3-3-3-3 3ZM3 21l9-9M13 3l8 8-4 4-8-8 4-4Z"/></svg>
                      ${unreadBattles > 0 ? `<span class="hl-dot-badge"></span>` : ''}
                    </button>
                  </div>
                </header>

                <div class="hl-scroll-body">
                  ${alertBannerHtml}
                  <div class="hl-grid" role="list">
            `;

            for (const hero of sortedHeroes) {
              const hs = (state.heroes && state.heroes[hero.id]) || {
                unlocked: false,
                level: 1,
                stars: 1,
                shards: 0,
                equipped: createEmptyEquipped(),
                skills: createInitialHeroSkills()
              };
              const hasNotif = heroHasAnyNotification(hero, hs);
              const rarityCls = `is-${hero.rarity}`;
              const shardPct = Math.min(100, Math.round(((hs.shards || 0) / 10) * 100));

              let bottomOverlay = '';
              if (hs.unlocked) {
                const starsHtml = Array.from({ length: 5 }, (_, i) => renderHeroStarSVG(getHeroStarPartsForIndex(hs, i), 11)).join('');
                bottomOverlay = `
                  <div class="hl-card-bottom is-unlocked">
                    <div class="hl-card-lv-row">
                      <span class="hl-card-lv">Lv. ${hs.level || 1}</span>
                      <span class="hl-card-crest-glow">${renderHeroStarSVG(5, 13)}</span>
                    </div>
                    <div class="hl-card-stars">${starsHtml}</div>
                  </div>
                `;
              } else {
                bottomOverlay = `
                  <div class="hl-card-bottom is-locked">
                    <div class="hl-shard-bar">
                      <div class="hl-shard-fill" style="width:${shardPct}%;"></div>
                      <span class="hl-shard-text mono">${hs.shards || 0}/10</span>
                    </div>
                  </div>
                `;
              }

              html += `
                <button
                  type="button"
                  class="hl-card ${rarityCls} ${hs.unlocked ? 'unlocked' : 'locked'}"
                  data-hero-open-detail="${hero.id}"
                  aria-label="${hero.name}"
                >
                  <div class="hl-card-art">
                    ${renderHeroPortraitHTML(hero, 'card')}
                  </div>
                  <span class="hl-card-role">${renderHeroClassCrestSVG(hero.role, 15)}</span>
                  ${hasNotif ? `<span class="hl-card-notif" aria-hidden="true"></span>` : ''}
                  ${bottomOverlay}
                </button>
              `;
            }

            html += `
                  </div>
                </div>

                <div class="hl-footer">
                  <button type="button" class="hl-recruit-btn" data-goto-cave="1">
                    <span>Held rekrutieren</span>
                    ${canRecruitNow ? `<span class="hl-recruit-dot" aria-hidden="true"></span>` : ''}
                  </button>
                </div>
              </div>
            `;

            setHtmlPreservingScroll(container, html);
            return;
          }

          // ==================== VIEW C: HERO DETAIL VIEW (STATS / SKILLS / GEAR — SCREENSHOTS 2 & 3) ====================
          const activeHero = HEROES_LIST.find((h) => h.id === selectedGearHeroId) || sortedHeroes[0];
          const activeState = (state.heroes && state.heroes[activeHero.id]) || {
            unlocked: false,
            level: 1,
            stars: 1,
            shards: 0,
            equipped: createEmptyEquipped(),
            skills: createInitialHeroSkills()
          };
          const activeRoleKey = getHeroRoleKey(activeHero.role);
          const activeRoleInfo = GEAR_ROLE_INFO[activeRoleKey];
          const activeRarity = RARITY_META[activeHero.rarity];
          const rarityCode = getHeroRarityBadgeCode(activeHero.rarity);
          const shortName = getHeroShortName(activeHero);
          const heroTotalPower = activeState.unlocked ? getHeroPower(activeHero, activeState) : activeRarity.basePower;
          const heroGearBonus = getHeroGearPower(activeState);
          const heroSkillBonus = getHeroSkillPower(activeState);
          const bonusPct = getHeroEffectiveBonusPct(activeHero, activeState);
          const troopCap = computeHeroTroopCap(activeHero, activeState);
          const combatStats = getHeroCombatStats(activeHero, activeState);
          const lvlCost = getHeroLevelCost(activeState.level || 1);
          const activeStarTier = getHeroStarTier(activeState);
          const activeEffStars = getHeroEffectiveStars(activeState);
          const isMaxStar = (activeState.stars || 1) >= 5;
          const isFinalStarPart = activeState.unlocked && !isMaxStar && activeStarTier === HERO_STAR_PARTS - 1;
          const shardReq = activeState.unlocked ? getHeroStarPartCost(activeState.stars || 1, activeStarTier) : 10;
          const canLevelUp = activeState.unlocked && (activeState.level || 1) < 50 && heroXp >= lvlCost;
          const canAscend = activeState.unlocked
            ? !isMaxStar && (activeState.shards || 0) >= shardReq
            : (activeState.shards || 0) >= 10;
          const skillsNotif = heroHasUpgradeableSkill(activeHero, activeState);
          const gearNotif = heroHasBetterGearAvailable(activeHero, activeState) || gearChests > 0;
          const relicMeta = HERO_RELIC_META[activeHero.id] || { name: 'Stammes-Siegel', short: 'Siedlungsbonus' };
          const equippedCount = getHeroEquippedCount(activeState);

          // Shared Bottom 3-Tab Switcher (Werte | Fertigkeiten | Ausrüstung)
          const bottomTabsHtml = `
            <nav class="hd-bottom-tabs" role="tablist" aria-label="Helden-Details">
              <button type="button" class="hd-tab-btn ${heroSubTab === 'stats' ? 'active' : ''}" data-hero-subtab="stats">
                <span>Werte</span>
                ${canLevelUp || canAscend ? `<span class="hd-tab-dot"></span>` : ''}
              </button>
              <button type="button" class="hd-tab-btn ${heroSubTab === 'skills' ? 'active' : ''}" data-hero-subtab="skills">
                <span>Fertigkeiten</span>
                ${skillsNotif ? `<span class="hd-tab-dot"></span>` : ''}
              </button>
              <button type="button" class="hd-tab-btn ${heroSubTab === 'gear' ? 'active' : ''}" data-hero-subtab="gear">
                <span>Ausrüstung</span>
                ${gearNotif ? `<span class="hd-tab-dot"></span>` : ''}
              </button>
            </nav>
          `;

          // Optional Lore Drawer
          const loreDrawerHtml = heroDetailLoreOpen
            ? `
              <div class="hd-lore-drawer">
                <div class="hd-lore-title">${activeHero.name} · <span>${activeRarity.label}</span></div>
                <p class="hd-lore-text">${activeHero.lore}</p>
                <div class="hd-lore-bonus">${activeHero.bonusLabel(bonusPct)}</div>
              </div>
            `
            : '';

          // ---------- SUB-VIEW 1: WERTE (SCREENSHOT 2) ----------
          if (heroSubTab === 'stats') {
            const starsRowHtml = Array.from({ length: 5 }, (_, i) =>
              renderHeroStarSVG(getHeroStarPartsForIndex(activeState, i), 24)
            ).join('');

            const starPartsStripHtml =
              activeState.unlocked && !isMaxStar
                ? (() => {
                    const costs = HERO_STAR_PART_COSTS[activeState.stars || 1] || [10, 10, 10, 10, 20];
                    return `
                      <div class="hd-star-parts-strip" aria-label="Stern-Fortschritt in 5 Teilen">
                        <div class="hd-star-parts-head">
                          <span>Stern ${(activeState.stars || 1) + 1} · Teil ${activeStarTier}/5</span>
                          <span class="mono">★ ${activeEffStars.toFixed(1)}</span>
                        </div>
                        <div class="hd-star-parts-track">
                          ${costs
                            .map((c, idx) => {
                              const done = idx < activeStarTier;
                              const isNext = idx === activeStarTier;
                              const isFinal = idx === HERO_STAR_PARTS - 1;
                              return `
                                <div class="hd-star-part-pill ${done ? 'is-done' : ''} ${isNext ? 'is-next' : ''} ${isFinal ? 'is-final' : ''}" title="${isFinal ? `Abschluss-Teil 5/5: ${c} Splitter` : `Teil ${idx + 1}/5: ${c} Splitter`}">
                                  <span class="hd-star-part-idx">${isFinal ? '5★' : `${idx + 1}/5`}</span>
                                  <span class="hd-star-part-cost mono">${done ? '✓' : `${c}`}</span>
                                </div>
                              `;
                            })
                            .join('')}
                        </div>
                      </div>
                    `;
                  })()
                : activeState.unlocked && isMaxStar
                  ? `<div class="hd-star-parts-strip is-maxed"><div class="hd-star-parts-head"><span>Alle 5 Sterne vollendet</span><span class="mono">★ 5.0 MAX</span></div></div>`
                  : '';

            let html = `
              <div class="hd-shell is-${activeHero.rarity}">
                <header class="hd-header">
                  <button type="button" class="hl-back-btn" data-hero-back-list="1" aria-label="Zurück zur Heldenliste">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                  </button>
                  <div class="hd-title-cluster">
                    <div class="hd-name-line">
                      <span class="hd-name">${shortName}</span>
                      <span class="hd-gen-badge">S1</span>
                    </div>
                    <div class="hd-crest-row">
                      <span class="hd-crest-line"></span>
                      <span class="hd-mini-crest" title="${activeHero.role}">${renderHeroClassCrestSVG(activeHero.role, 18)}</span>
                      <span class="hd-mini-crest is-combat" title="Kampf & Siedlung">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" fill="#c2410c" stroke="#fed7aa" stroke-width="1.6"/><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>
                      </span>
                      <span class="hd-crest-line"></span>
                    </div>
                  </div>
                  <button type="button" class="hd-lore-btn ${heroDetailLoreOpen ? 'active' : ''}" data-hero-toggle-lore="1" title="Helden-Infos" aria-label="Helden-Infos">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 0 2 22V5.5Z"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5a2.5 2.5 0 0 1 2.5 2V5.5Z"/></svg>
                  </button>
                </header>

                <div class="hd-scroll-body">
                  ${loreDrawerHtml}

                  <div class="hd-stage">
                    <div class="hd-rarity-stamp is-${activeHero.rarity}">${rarityCode}</div>
                    <button type="button" class="hd-nav-arrow left" data-hero-nav="-1" aria-label="Vorheriger Held">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
                    </button>
                    <div class="hd-hero-figure ${activeState.unlocked ? '' : 'is-locked'}">
                      <div class="hd-figure-frame is-${activeHero.rarity}">
                        ${renderHeroPortraitHTML(activeHero, 'detail')}
                      </div>
                      <div class="hd-ground-shadow"></div>
                    </div>
                    <button type="button" class="hd-nav-arrow right" data-hero-nav="1" aria-label="Nächster Held">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                    </button>

                    <div class="hd-power-banner">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.6" aria-hidden="true"><path d="M12 2.5 4.5 5.6v6.2c0 4.9 3.1 8.5 7.5 9.8 4.4-1.3 7.5-4.9 7.5-9.8V5.6L12 2.5Z"/></svg>
                      <span class="mono">${fmtNum(heroTotalPower)}</span>
                    </div>
                  </div>

                  <div class="hd-star-bar">
                    <div class="hd-stars-group">${starsRowHtml}</div>
                    <button
                      type="button"
                      class="hd-ascend-sq-btn ${canAscend ? 'is-ready' : ''} ${isFinalStarPart ? 'is-final' : ''}"
                      data-hero-ascend="${activeHero.id}"
                      title="${activeState.unlocked ? (isMaxStar ? '5★ Maximum erreicht' : `Stern ${(activeState.stars || 1) + 1} · Teil ${activeStarTier + 1}/5 (${activeState.shards || 0}/${shardReq} Splitter)`) : `Freischalten (${activeState.shards || 0}/10 Splitter)`}"
                      ${activeState.unlocked && isMaxStar ? 'disabled' : ''}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
                    </button>
                  </div>

                  ${starPartsStripHtml}

                  <div class="hd-stat-trio">
                    <div class="hd-trio-cell">
                      <span class="hd-trio-label">${activeHero.role}</span>
                      <span class="hd-trio-val mono">+${bonusPct}%</span>
                    </div>
                    <div class="hd-trio-cell is-center">
                      <span class="hd-trio-label">Level</span>
                      <span class="hd-trio-level mono">${activeState.unlocked ? activeState.level || 1 : 0}</span>
                    </div>
                    <div class="hd-trio-cell">
                      <span class="hd-trio-label">Truppenkapazität</span>
                      <span class="hd-trio-val mono">${fmtNum(troopCap)}</span>
                    </div>
                  </div>

                  <div class="hd-combat-strip">
                    <div class="hd-mini-stat"><span>Angriff</span><strong class="mono">${fmtNum(combatStats.atk)}</strong></div>
                    <div class="hd-mini-stat"><span>Verteidigung</span><strong class="mono">${fmtNum(combatStats.def)}</strong></div>
                    <div class="hd-mini-stat"><span>LP</span><strong class="mono">${fmtNum(combatStats.hp)}</strong></div>
                  </div>

                  <div class="hd-upgrade-box">
                    <div class="hd-passive-note">${activeHero.bonusLabel(bonusPct)}</div>
                    ${
                      activeState.unlocked
                        ? `
                          <div class="hd-upgrade-meta">
                            <span>Helden-XP: <strong class="mono">${fmtNum(heroXp)}</strong></span>
                            <span>Splitter: <strong class="mono">${activeState.shards || 0}/${isMaxStar ? 'MAX' : shardReq}</strong></span>
                          </div>
                          <div class="hd-upgrade-actions">
                            <button type="button" class="hd-btn-primary" data-hero-levelup="${activeHero.id}" ${canLevelUp ? '' : 'disabled'}>
                              ${(activeState.level || 1) >= 50 ? 'Max Level (50)' : `Level +1 (${fmtNum(lvlCost)} XP)`}
                            </button>
                            <button type="button" class="hd-btn-secondary ${isFinalStarPart ? 'is-final' : ''}" data-hero-ascend="${activeHero.id}" ${canAscend ? '' : 'disabled'}>
                              ${
                                isMaxStar
                                  ? '5★ Max'
                                  : isFinalStarPart
                                    ? `Stern ${(activeState.stars || 1) + 1}★ (${shardReq})`
                                    : `Teil ${activeStarTier + 1}/5 (${shardReq})`
                              }
                            </button>
                          </div>
                        `
                        : activeState.shards >= 10
                          ? `
                            <button type="button" class="hd-btn-primary" data-hero-ascend="${activeHero.id}">
                              Mit 10 Splittern freischalten!
                            </button>
                          `
                          : `
                            <div class="hd-locked-hint">Noch nicht rekrutiert · ${activeState.shards || 0}/10 Splitter gesammelt</div>
                            <button type="button" class="hd-btn-primary" data-goto-cave="1">
                              In Heldenhöhle ziehen
                            </button>
                          `
                    }
                  </div>
                </div>

                ${bottomTabsHtml}
              </div>
            `;
            setHtmlPreservingScroll(container, html);
            return;
          }

          // ---------- SUB-VIEW 2: AUSRÜSTUNG (SCREENSHOT 3) ----------
          if (heroSubTab === 'gear') {
            sanitizeActualGearState();
            const leftSlots = ['helm', 'ruestung'];
            const rightSlots = ['waffe', 'amulett'];

            const renderGearSquareSlot = (slotKey) => {
              const slotDef = GEAR_SLOTS.find((s) => s.key === slotKey) || { key: slotKey, title: slotKey };
              const eq = activeState.equipped ? activeState.equipped[slotKey] : null;
              if (eq) syncGearItemComputedStats(eq);
              const rInfo = eq ? GEAR_RARITY_MAP[eq.rarity] || GEAR_RARITIES[0] : null;
              const hasBetter = heroSlotHasBetterGear(activeHero, activeState, slotKey);
              const isSelected = selectedGearSlotFilter === slotKey;
              const enhLv = eq ? Number(eq.enhanceLevel || 0) : 0;
              const mastLv = eq ? Number(eq.masteryLevel || 0) : 0;
              return `
                <button
                  type="button"
                  class="hd-gear-slot ${eq ? `is-filled gear-rarity-${eq.rarity}` : 'is-empty'} ${isSelected ? 'is-selected' : ''}"
                  data-gear-slot-click="${slotKey}"
                  title="${eq ? `${eq.name} (+${enhLv} · Lv.${mastLv} · ${eq.stat})` : `${slotDef.title} (Leer)`}"
                >
                  <span class="hd-gear-slot-role">${renderHeroClassCrestSVG(activeHero.role, 14)}</span>
                  ${hasBetter ? `<span class="hd-gear-slot-up" aria-label="Bessere Ausrüstung verfügbar">▲</span>` : ''}
                  ${eq ? `<span class="hd-gear-slot-bonus mono">+${enhLv}</span>` : ''}
                  <div class="hd-gear-slot-icon">${eq ? renderRucksackGearArtSVG(slotKey, eq.rarity) : renderGearSlotIconSVG(slotKey, rInfo ? rInfo.color : '#93c5fd')}</div>
                  <span class="hd-gear-slot-label">${eq ? `Lv.${mastLv}` : slotDef.title}</span>
                </button>
              `;
            };

            const roleScopedBag = bag.filter((it) => {
              if (!it) return false;
              if (!gearBagShowAll && it.role !== activeRoleKey) return false;
              return true;
            });
            const effectiveTypeFilter = selectedGearSlotFilter || gearInvTypeFilter;
            const matchingBag = filterAndSortGearItems(roleScopedBag, (it) => it, {
              rarityFilter: gearInvRarityFilter,
              typeFilter: effectiveTypeFilter,
              sortBy: gearInvSortBy
            });

            const selectedSlotEq = selectedGearSlotFilter && activeState.equipped ? activeState.equipped[selectedGearSlotFilter] : null;
            const selectedSlotDef = selectedGearSlotFilter ? GEAR_SLOTS.find((s) => s.key === selectedGearSlotFilter) : null;

            let dropsHtml = '';
            if (lastGearDrops && lastGearDrops.length > 0) {
              dropsHtml = `
                <div class="hd-gear-drops">
                  <div class="hd-gear-drops-head">
                    <span>Neu aus Kiste (${lastGearDrops.length}×)</span>
                    <button type="button" class="hd-mini-pill-btn" data-dismiss-gear-drop="1">OK</button>
                  </div>
                  <div class="hd-gear-drops-list">
                    ${lastGearDrops
                      .slice(0, 4)
                      .map((d) => `<span class="hd-drop-chip gear-rarity-${d.rarity}">${d.name.replace(/\s*\([^)]*\)$/, '')} ${d.stat}</span>`)
                      .join('')}
                  </div>
                </div>
              `;
            }

            let html = `
              <div class="hd-shell is-gear-view is-${activeHero.rarity}">
                <header class="hd-header">
                  <button type="button" class="hl-back-btn" data-hero-back-list="1" aria-label="Zurück zur Heldenliste">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                  </button>
                  <div class="hd-title-cluster">
                    <div class="hd-name-line">
                      <span class="hd-name">${shortName}</span>
                    </div>
                  </div>
                  <button type="button" class="hd-lore-btn ${gearChests > 0 ? 'has-chests' : ''}" data-open-gear-chest="1" ${gearChests > 0 ? '' : 'disabled'} title="Ausrüstungskiste öffnen (${gearChests})">
                    <span class="hd-chest-mini-icon">${getInventoryIconSVG('gearChest', '#fbbf24')}</span>
                    <span class="hd-chest-badge mono">${gearChests}</span>
                  </button>
                </header>

                <div class="hd-scroll-body">
                  <div class="hd-gear-rating-line">
                    <span class="hd-gear-star-score">★ ${activeState.unlocked ? activeEffStars.toFixed(1) : '0.0'} Sterne</span>
                    <span class="hd-gear-power-sub mono">Gear +${fmtNum(heroGearBonus)}</span>
                  </div>

                  <div class="hd-gear-stage">
                    <div class="hd-gear-col left">
                      ${leftSlots.map(renderGearSquareSlot).join('')}
                    </div>

                    <div class="hd-gear-center">
                      <div class="hd-gear-figure ${activeState.unlocked ? '' : 'is-locked'}">
                        <div class="hd-figure-frame is-gear is-${activeHero.rarity}">
                          ${renderHeroPortraitHTML(activeHero, 'detail')}
                        </div>
                        <div class="hd-ground-shadow"></div>
                      </div>
                    </div>

                    <div class="hd-gear-col right">
                      ${rightSlots.map(renderGearSquareSlot).join('')}
                    </div>

                    <button type="button" class="hd-nav-arrow left is-low" data-hero-nav="-1" aria-label="Vorheriger Held">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
                    </button>
                    <button type="button" class="hd-nav-arrow right is-low" data-hero-nav="1" aria-label="Nächster Held">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                    </button>
                  </div>

                  <div class="hd-relic-section">
                    <button type="button" class="hd-relic-slot" data-hero-toggle-lore="1" title="${relicMeta.name}: ${activeHero.bonusLabel(bonusPct)}">
                      <div class="hd-relic-frame">
                        <svg width="32" height="32" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                          <rect x="7" y="6" width="22" height="24" rx="4" fill="rgba(56,189,248,0.28)" stroke="#e0f2fe" stroke-width="2"/>
                          <circle cx="18" cy="16" r="5" fill="#fbbf24" stroke="#fff" stroke-width="1.5"/>
                          <path d="M12 24h12" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round"/>
                        </svg>
                      </div>
                      <span class="hd-relic-name">${relicMeta.name}</span>
                      <span class="hd-relic-sub">+${bonusPct}% ${relicMeta.short}</span>
                    </button>
                  </div>

                  ${loreDrawerHtml}

                  <div class="hd-gear-actions-row">
                    <button type="button" class="hd-gear-cta unequip" data-gear-unequip-all="${activeHero.id}" ${equippedCount > 0 ? '' : 'disabled'}>
                      Alle ablegen
                    </button>
                    <button type="button" class="hd-gear-cta quick ${heroHasBetterGearAvailable(activeHero, activeState) ? 'has-upgrade' : ''}" data-gear-quick-equip="${activeHero.id}" ${activeState.unlocked ? '' : 'disabled'}>
                      Schnell ausrüsten
                    </button>
                  </div>

                  ${dropsHtml}

                  <div class="hd-bag-drawer">
                    <div class="hd-bag-head">
                      <div class="hd-bag-title-wrap">
                        <span class="hd-bag-title">
                          ${selectedSlotDef ? `${selectedSlotDef.title}-Rucksack` : `${activeRoleInfo.label}-Rucksack`} (${matchingBag.length}/${roleScopedBag.length})
                        </span>
                        ${
                          selectedSlotDef
                            ? `<button type="button" class="hd-mini-pill-btn" data-gear-slot-click="${selectedSlotDef.key}">Alle Slots</button>`
                            : ''
                        }
                      </div>
                      <div class="hd-bag-head-btns">
                        ${gearChests > 1 ? `<button type="button" class="hd-mini-pill-btn is-gold" data-open-gear-chest="all">Kisten (${Math.min(gearChests, 10)})</button>` : ''}
                        <button type="button" class="hd-mini-pill-btn" data-gear-toggle-all="1">
                          ${gearBagShowAll ? `Nur ${activeRoleInfo.label}` : `Alle Klassen (${bag.length})`}
                        </button>
                      </div>
                    </div>

                    ${buildGearFilterSortBarHTML(roleScopedBag.length, matchingBag.length, true)}

                    ${
                      selectedSlotDef && selectedSlotEq
                        ? `
                          <div class="hd-equipped-strip gear-rarity-${selectedSlotEq.rarity}">
                            <div>
                              <div class="hd-bag-item-name">Angelegt: ${selectedSlotEq.name.replace(/\s*\([^)]*\)$/, '')}</div>
                              <div class="hd-bag-item-sub">${selectedSlotDef.title} · <span class="mono">${selectedSlotEq.stat}</span></div>
                            </div>
                            <button type="button" class="hd-bag-btn is-unequip" data-gear-unequip="${activeHero.id}|${selectedSlotDef.key}">Ablegen</button>
                          </div>
                        `
                        : ''
                    }

                    <div class="hd-bag-list">
                      ${
                        matchingBag.length === 0
                          ? `<div class="hd-bag-empty">Keine passende Ausrüstung für diesen Filter im Rucksack.</div>`
                          : matchingBag
                              .map((item) => {
                                syncGearItemComputedStats(item);
                                const roleInfo = GEAR_ROLE_INFO[item.role] || GEAR_ROLE_INFO.melee;
                                const slotObj = GEAR_SLOTS.find((s) => s.key === item.slot);
                                const matchesHero = item.role === activeRoleKey && activeState.unlocked;
                                return `
                                  <div class="hd-bag-row gear-rarity-${item.rarity}">
                                    <div class="hd-bag-icon" data-open-gear-modal="bag:${item.id}" style="cursor:pointer;">${renderRucksackGearArtSVG(item.slot, item.rarity)}</div>
                                    <div class="hd-bag-meta" data-open-gear-modal="bag:${item.id}" style="cursor:pointer;">
                                      <div class="hd-bag-item-name">${item.name.replace(/\s*\([^)]*\)$/, '')} <span class="mono" style="color:#7dd3fc;font-size:11px;">+${item.enhanceLevel || 0} · Lv.${item.masteryLevel || 0}</span></div>
                                      <div class="hd-bag-item-sub">
                                        <span class="gear-role-tag ${roleInfo.cssClass}">${roleInfo.label}</span>
                                        <span>${slotObj ? slotObj.title : item.slot}</span>
                                        <span class="mono" style="color:#fde68a;">${item.stat}</span>
                                      </div>
                                    </div>
                                    <div class="hd-bag-row-btns">
                                      <button type="button" class="hd-bag-btn" data-open-gear-modal="bag:${item.id}">Details</button>
                                      <button type="button" class="hd-bag-btn is-equip" data-gear-equip="${activeHero.id}|${item.id}" ${matchesHero ? '' : 'disabled'}>
                                        ${!activeState.unlocked ? 'Gesperrt' : item.role === activeRoleKey ? 'Anlegen' : roleInfo.label}
                                      </button>
                                    </div>
                                  </div>
                                `;
                              })
                              .join('')
                      }
                    </div>
                  </div>
                </div>

                ${bottomTabsHtml}
                ${gearModalState.open ? buildGearSystemModalHTML() : ''}
              </div>
            `;
            setHtmlPreservingScroll(container, html);
            return;
          }

          // ---------- SUB-VIEW 3: FERTIGKEITEN (SKILLS) ----------
          const skillsState = ensureHeroSkills(activeState);
          const totalSkLv = getHeroSkillTotalLevels(activeState);
          const heroSkillDefs = HERO_SKILLS_MAP[activeHero.id] || { pvp: [], pve: [] };
          const maxAllowedSkillLv = getHeroMaxSkillLevel(activeState);
          const fullStarsCount = activeState.unlocked
            ? Math.max(0, Math.min(5, Math.floor(Number(activeState.stars ?? 0))))
            : 0;

          const renderBranchHTML = (branch, title, reqLabel, paintHave, paintName) => {
            const list = heroSkillDefs[branch] || [];
            return `
              <div class="hd-skill-card ${branch}">
                <div class="hd-skill-card-head">
                  <span class="hd-skill-card-title">${title}</span>
                  <span class="hd-skill-card-req">${reqLabel}</span>
                </div>
                <div class="hd-skill-list">
                  ${list
                    .map((sk, idx) => {
                      const lv = (skillsState[branch] && skillsState[branch][idx]) || 1;
                      const isMax = lv >= MAX_SKILL_LEVEL;
                      const isStarCapped = activeState.unlocked && !isMax && lv >= maxAllowedSkillLv;
                      const cost = getSkillUpgradeCost(lv);
                      const canUp = activeState.unlocked && !isMax && !isStarCapped && paintHave >= cost;
                      return `
                        <div class="hd-skill-row">
                          <div class="hd-skill-meta">
                            <div class="hd-skill-row-head">
                              <span class="hd-skill-name">${sk.name}</span>
                              <span class="hd-skill-lv ${isMax ? 'max' : isStarCapped ? 'capped' : ''}">Lv. ${lv}/${maxAllowedSkillLv}</span>
                            </div>
                            <div class="hd-skill-desc">${sk.desc(lv)}</div>
                          </div>
                          ${
                            isMax
                              ? `<span class="skill-max-tag">MAX</span>`
                              : isStarCapped
                                ? `<button type="button" class="skill-up-btn is-star-locked" data-upgrade-skill="${activeHero.id}|${branch}|${idx}">
                                    <span>Stern-Limit</span>
                                    <span>Ab ${lv}★</span>
                                  </button>`
                                : `<button type="button" class="skill-up-btn ${branch}" data-upgrade-skill="${activeHero.id}|${branch}|${idx}" ${canUp ? '' : 'disabled'}>
                                    <span>${activeState.unlocked ? 'Aufwerten' : 'Gesperrt'}</span>
                                    <span>${cost} ${paintName}</span>
                                  </button>`
                          }
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;
          };

          let html = `
            <div class="hd-shell is-${activeHero.rarity}">
              <header class="hd-header">
                <button type="button" class="hl-back-btn" data-hero-back-list="1" aria-label="Zurück zur Heldenliste">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                </button>
                <div class="hd-title-cluster">
                  <div class="hd-name-line">
                    <span class="hd-name">${shortName}</span>
                    <span class="hd-gen-badge">S1</span>
                  </div>
                  <div class="hd-crest-row">
                    <span class="hd-crest-line"></span>
                    <span class="hd-mini-crest">${renderHeroClassCrestSVG(activeHero.role, 18)}</span>
                    <span class="hd-skill-sum-pill mono">Skills ${totalSkLv}/36 · +${fmtNum(heroSkillBonus)}</span>
                    <span class="hd-crest-line"></span>
                  </div>
                </div>
                <div class="hd-skills-nav-pair">
                  <button type="button" class="hd-mini-nav" data-hero-nav="-1" aria-label="Vorheriger Held">‹</button>
                  <button type="button" class="hd-mini-nav" data-hero-nav="1" aria-label="Nächster Held">›</button>
                </div>
              </header>

              <div class="hd-scroll-body">
                <div class="hd-skill-cap-banner">
                  <div class="hd-skill-cap-main">
                    <span class="hd-skill-cap-title">Fähigkeits-Limit: <strong class="mono">Max. Lv. ${maxAllowedSkillLv}/${MAX_SKILL_LEVEL}</strong></span>
                    <span class="hd-skill-cap-stars mono">${fullStarsCount}★ / 5★</span>
                  </div>
                  <div class="hd-skill-cap-scale mono">0★→Lv.1 · 1★→Lv.2 · 2★→Lv.3 · 3★→Lv.4 · 4★→Lv.5 · 5★→Lv.6</div>
                </div>

                <div class="hd-paint-row">
                  <div class="hd-paint-box pvp">
                    <div class="hd-paint-left">
                      <div class="paint-icon">${getInventoryIconSVG('pvpPaint', '#f87171')}</div>
                      <div>
                        <div class="paint-label">PvP-Malerei</div>
                        <div class="paint-val mono">${fmtNum(pvpPaint)}</div>
                      </div>
                    </div>
                    <button type="button" class="hd-mini-pill-btn" data-goto-cave="1">Höhle</button>
                  </div>
                  <div class="hd-paint-box pve">
                    <div class="hd-paint-left">
                      <div class="paint-icon">${getInventoryIconSVG('pvePaint', '#34d399')}</div>
                      <div>
                        <div class="paint-label">PvE-Malerei</div>
                        <div class="paint-val mono">${fmtNum(pvePaint)}</div>
                      </div>
                    </div>
                    <button type="button" class="hd-mini-pill-btn" data-goto-wilderness="1">Wildnis</button>
                  </div>
                </div>

                ${renderBranchHTML('pvp', '3× PvP-Fähigkeiten', 'PvP-Malerei', pvpPaint, 'PvP')}
                ${renderBranchHTML('pve', '3× Dinojagd & Wildnis', 'PvE-Malerei', pvePaint, 'PvE')}
              </div>

              ${bottomTabsHtml}
            </div>
          `;
          setHtmlPreservingScroll(container, html);
        }

        // ==================== RUCKSACK & 3-FENSTER AUSRÜSTUNGS-SYSTEM (DETAILS / LEVEL / STUFE) ====================
        const RUCKSACK_TABS = [
          { id: 'resources', labelHtml: 'Ressour-<br>cen' },
          { id: 'boosts', labelHtml: 'Beschleuni-<br>gung' },
          { id: 'bonus', labelHtml: 'Bonus' },
          { id: 'gear', labelHtml: 'Ausrüs-<br>tung' },
          { id: 'other', labelHtml: 'Andere' }
        ];

        // Bereinigt frühere Fake-Presets und synchronisiert ausschließlich die tatsächlichen Ausrüstungsgegenstände
        function sanitizeActualGearState() {
          if (!state) return;
          if (!Array.isArray(state.equipmentBag)) state.equipmentBag = [];

          // Stelle sicher, dass Amethysten & Riesen-Dodo-Runensteine in bestehenden Spielständen initialisiert sind
          if (!state.inventory) state.inventory = createInitialInventory();
          if (typeof state.inventory.amethystSmall !== 'number') state.inventory.amethystSmall = 35;
          if (typeof state.inventory.amethystLarge !== 'number') state.inventory.amethystLarge = 12;
          if (typeof state.inventory.dodoEssence !== 'number') state.inventory.dodoEssence = 40;
          if (typeof state.inventory.vipToken100 !== 'number') state.inventory.vipToken100 = 3;
          if (typeof state.inventory.vipToken500 !== 'number') state.inventory.vipToken500 = 1;

          if (!state.actualGearCleanedV2) {
            state.actualGearCleanedV2 = true;
            // Entferne künstliche rk_preset_* und rk_purple_* Platzhalter aus dem vorherigen Turn
            state.equipmentBag = state.equipmentBag.filter(
              (it) => it && !String(it.id || '').startsWith('rk_preset_') && !String(it.id || '').startsWith('rk_purple_')
            );
            for (const hDef of HEROES_LIST) {
              const hState = state.heroes && state.heroes[hDef.id];
              if (!hState || !hState.equipped) continue;
              for (const slot of GEAR_SLOTS) {
                const eq = hState.equipped[slot.key];
                if (eq && (String(eq.id || '').startsWith('rk_preset_') || String(eq.id || '').startsWith('rk_purple_'))) {
                  hState.equipped[slot.key] = null;
                }
              }
            }
            // Falls gar keine Ausrüstung vorhanden ist, stelle die echten Starter-Gegenstände bereit
            const hasAnyEquipped = HEROES_LIST.some((h) => {
              const hs = state.heroes && state.heroes[h.id];
              return hs && hs.equipped && GEAR_SLOTS.some((s) => Boolean(hs.equipped[s.key]));
            });
            if (state.equipmentBag.length === 0 && !hasAnyEquipped) {
              state.equipmentBag = createInitialEquipmentBag();
            } else {
              // Stelle sicher, dass mindestens 2 goldene Ausrüstungsteile im Rucksack sind, um das Opfern beim Meister-Schmieden zu testen
              const goldInBag = state.equipmentBag.filter((it) => it && it.rarity === 'gold').length;
              if (goldInBag < 2) {
                const starters = createInitialEquipmentBag().filter((it) => it.rarity === 'gold');
                for (const stItem of starters) {
                  if (!state.equipmentBag.some((b) => b.id === stItem.id)) {
                    state.equipmentBag.push(stItem);
                  }
                }
              }
            }
          }

          // Migriere etwaige alte Schuh-Bezeichnungen auf echte Amulett-Namen & synchronisiere Werte
          const fixAmuletName = (item) => {
            if (!item) return;
            if (item.slot === 'amulett' && /stiefel|schuh|boots/i.test(String(item.name || ''))) {
              const rInfo = GEAR_RARITY_MAP[item.rarity] || GEAR_RARITY_MAP.gold;
              const baseName = (GEAR_NAMES[item.role] && GEAR_NAMES[item.role].amulett) || 'Bernstein-Amulett';
              item.name = `${baseName} (${rInfo.label})`;
            }
          };

          for (const hDef of HEROES_LIST) {
            const hState = state.heroes && state.heroes[hDef.id];
            if (!hState || !hState.equipped) continue;
            for (const slot of GEAR_SLOTS) {
              if (hState.equipped[slot.key]) {
                fixAmuletName(hState.equipped[slot.key]);
                syncGearItemComputedStats(hState.equipped[slot.key]);
              }
            }
          }
          for (const item of state.equipmentBag) {
            if (item) {
              delete item.ownerHeroId;
              fixAmuletName(item);
              syncGearItemComputedStats(item);
            }
          }
        }

        function renderRucksackGearArtSVG(slotKey, rarityKey = 'gold') {
          const isPurple = rarityKey === 'purple';
          const isBlue = rarityKey === 'blue';
          const isGreen = rarityKey === 'green';
          const metalLight = isPurple ? '#e9d5ff' : isBlue ? '#bfdbfe' : isGreen ? '#bbf7d0' : '#fde68a';
          const metalMid = isPurple ? '#9333ea' : isBlue ? '#2563eb' : isGreen ? '#16a34a' : '#d97706';
          const leatherDark = isPurple ? '#3b1d5e' : isBlue ? '#1e3a8a' : isGreen ? '#14532d' : '#451a03';
          const leatherMid = isPurple ? '#6d28d9' : isBlue ? '#1d4ed8' : isGreen ? '#15803d' : '#92400e';
          const leatherLight = isPurple ? '#a78bfa' : isBlue ? '#60a5fa' : isGreen ? '#4ade80' : '#d97706';
          const glowCol = isPurple ? '#c084fc' : isBlue ? '#38bdf8' : isGreen ? '#4ade80' : '#f97316';

          if (slotKey === 'waffe') {
            return `
              <svg class="rk-gear-art-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <ellipse cx="32" cy="54" rx="19" ry="4.5" fill="rgba(9,18,34,0.38)"/>
                <!-- Urzeit-Stiel aus Eisenholz mit Lederwicklung & Knochenknauf -->
                <path d="M13 51 L46 16" stroke="#451a03" stroke-width="6.5" stroke-linecap="round"/>
                <path d="M13 51 L46 16" stroke="${leatherLight}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="3.5 4.5"/>
                <circle cx="12.5" cy="51.5" r="4.2" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.6"/>
                <!-- Doppelte Obsidian-Streitaxt-Klinge mit glühenden Glutrunen -->
                <path d="M27 12 C35 6 47 8 54 16 C48 24 40 27 33 24 Z" fill="${leatherDark}" stroke="${metalLight}" stroke-width="2" stroke-linejoin="round"/>
                <path d="M40 24 C43 31 40 39 32 45 C24 38 22 26 28 18 Z" fill="${leatherMid}" stroke="${metalLight}" stroke-width="2" stroke-linejoin="round"/>
                <!-- Scharfe glühende Schneide & Runenader -->
                <path d="M29 12 C37 8 46 10 52 16" stroke="${glowCol}" stroke-width="2.5" stroke-linecap="round"/>
                <path d="M39 27 C40 33 38 39 32 43" stroke="${glowCol}" stroke-width="2.5" stroke-linecap="round"/>
                <!-- Bronzene Krallen-Kopfhalterung & Runenkern -->
                <polygon points="36,16 44,18 42,26 34,24" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.6" stroke-linejoin="round"/>
                <circle cx="39" cy="21" r="3" fill="${glowCol}" stroke="#ffffff" stroke-width="1.1"/>
                <!-- Urzeit-Hornspitze am Axtkopf -->
                <path d="M45 17 L54 8 L49 21 Z" fill="#fef3c7" stroke="#d97706" stroke-width="1.3" stroke-linejoin="round"/>
              </svg>
            `;
          }
          if (slotKey === 'ruestung') {
            return `
              <svg class="rk-gear-art-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <ellipse cx="32" cy="48" rx="22" ry="6" fill="rgba(9,18,34,0.38)"/>
                <path d="M10 28 C10 20 54 20 54 28 L52 40 C52 47 12 47 12 40 Z" fill="${leatherDark}" stroke="#1e1b18" stroke-width="2.4"/>
                <path d="M12 27 C12 21 52 21 52 27 C52 33 12 33 12 27 Z" fill="${leatherMid}" stroke="${leatherLight}" stroke-width="1.5"/>
                <rect x="23" y="27" width="18" height="17" rx="3.5" fill="${metalMid}" stroke="${metalLight}" stroke-width="2"/>
                <rect x="27" y="31" width="10" height="9" rx="1.8" fill="${glowCol}" stroke="#fff" stroke-width="1.1"/>
                <path d="M30 31v9M34 31v9" stroke="#1e1b18" stroke-width="1.4"/>
                <circle cx="17" cy="35" r="2.2" fill="${metalLight}"/>
                <circle cx="47" cy="35" r="2.2" fill="${metalLight}"/>
              </svg>
            `;
          }
          if (slotKey === 'helm') {
            return `
              <svg class="rk-gear-art-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <ellipse cx="32" cy="48" rx="22" ry="6" fill="rgba(9,18,34,0.38)"/>
                <path d="M11 33 C11 22 24 17 32 17 C40 17 53 22 53 33 C53 41 44 45 32 45 C20 45 11 41 11 33 Z" fill="${leatherDark}" stroke="#1e1b18" stroke-width="2.3"/>
                <path d="M14 31 C16 23 25 20 32 20 C39 20 48 23 50 31" fill="${leatherMid}"/>
                <rect x="13" y="25" width="16" height="13" rx="4" fill="#1e293b" stroke="${metalLight}" stroke-width="2.2"/>
                <rect x="35" y="25" width="16" height="13" rx="4" fill="#1e293b" stroke="${metalLight}" stroke-width="2.2"/>
                <rect x="15.5" y="27.5" width="11" height="8" rx="2.2" fill="${isPurple ? '#4ade80' : '#38bdf8'}" fill-opacity="0.78"/>
                <rect x="37.5" y="27.5" width="11" height="8" rx="2.2" fill="${isPurple ? '#4ade80' : '#38bdf8'}" fill-opacity="0.78"/>
                <path d="M17 29h5M39 29h5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
                <path d="M29 30h6" stroke="${metalLight}" stroke-width="2.6" stroke-linecap="round"/>
              </svg>
            `;
          }
          // Echtes Urzeit-Amulett (Halskette mit Knochenperlen, Raptorkrallen-Fassung & leuchtendem Edelstein-Medaillon)
          return `
            <svg class="rk-gear-art-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <ellipse cx="32" cy="54" rx="18" ry="4.5" fill="rgba(9,18,34,0.36)"/>
              <!-- Geflochtene Halsketten-Kordel -->
              <path d="M14 10 C14 23 22 30 32 31 C42 30 50 23 50 10" stroke="#78350f" stroke-width="3.2" stroke-linecap="round"/>
              <path d="M14 10 C14 23 22 30 32 31 C42 30 50 23 50 10" stroke="${metalLight}" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2.5 3.5"/>
              <!-- Knochenperlen & seitliche Reißzähne an der Kette -->
              <circle cx="16.5" cy="18" r="2.6" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.2"/>
              <circle cx="47.5" cy="18" r="2.6" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.2"/>
              <path d="M21 25 L17 34 L24 28 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/>
              <path d="M43 25 L47 34 L40 28 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/>
              <!-- Gold/Bronze-Öse des Medaillons -->
              <circle cx="32" cy="28.5" r="3.6" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.6"/>
              <!-- Äußere Amulett-Fassung mit Urzeit-Krallen -->
              <polygon points="32,29 45,39 32,53 19,39" fill="${leatherDark}" stroke="${metalLight}" stroke-width="2.2" stroke-linejoin="round"/>
              <polygon points="32,32 42,39 32,50 22,39" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.4" stroke-linejoin="round"/>
              <!-- Facettierter leuchtender Amulett-Edelstein im Zentrum -->
              <polygon points="32,34 39.5,39.5 32,47.5 24.5,39.5" fill="${glowCol}" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/>
              <polygon points="32,34 39.5,39.5 32,40.5 24.5,39.5" fill="#ffffff" fill-opacity="0.48"/>
              <circle cx="30" cy="38.2" r="1.4" fill="#ffffff"/>
            </svg>
          `;
        }

        // Gibt ausschließlich die TATSÄCHLICHEN Ausrüstungsgegenstände zurück (1:1 identisch mit Helden & Rucksack)
        function getRucksackGearEntries() {
          sanitizeActualGearState();
          const entries = [];
          const bag = Array.isArray(state.equipmentBag) ? state.equipmentBag : [];

          // 1. Tatsächlich angelegte Ausrüstung auf den Helden
          for (const hDef of HEROES_LIST) {
            const hState = state.heroes && state.heroes[hDef.id];
            if (!hState || !hState.equipped) continue;
            for (const slot of GEAR_SLOTS) {
              const eq = hState.equipped[slot.key];
              if (eq) {
                syncGearItemComputedStats(eq);
                entries.push({
                  key: `eq:${hDef.id}:${slot.key}`,
                  source: 'equipped',
                  heroId: hDef.id,
                  slotKey: slot.key,
                  item: eq
                });
              }
            }
          }

          // 2. Tatsächlich unangelegte Ausrüstung im Rucksack (ohne Fake-Heldenporträt)
          for (const item of bag) {
            if (!item) continue;
            syncGearItemComputedStats(item);
            entries.push({
              key: `bag:${item.id}`,
              source: 'bag',
              heroId: null,
              slotKey: item.slot,
              item
            });
          }

          const rarityOrder = { gold: 0, purple: 1, blue: 2, green: 3, grey: 4 };
          entries.sort((a, b) => {
            // Angelegte Items zuerst, danach nach Seltenheit, Meisterschafts-Level und Aufwertungs-Stufe
            if (a.source !== b.source) return a.source === 'equipped' ? -1 : 1;
            const rDiff = (rarityOrder[a.item.rarity] ?? 5) - (rarityOrder[b.item.rarity] ?? 5);
            if (rDiff !== 0) return rDiff;
            const lvDiff = (b.item.masteryLevel || 0) - (a.item.masteryLevel || 0);
            if (lvDiff !== 0) return lvDiff;
            return (b.item.enhanceLevel || 0) - (a.item.enhanceLevel || 0);
          });

          return entries;
        }

        function resolveGearEntryByKey(entryKey) {
          const entries = getRucksackGearEntries();
          if (!entryKey) return entries[0] || null;
          return entries.find((e) => e.key === entryKey) || entries[0] || null;
        }

        function openGearSystemModal(entryKey, mode = 'details') {
          const entry = resolveGearEntryByKey(entryKey);
          if (!entry) {
            SoundFX.play('error');
            showToast('Keine Ausrüstung vorhanden. Öffne zuerst eine Ausrüstungskiste!', 'warn');
            return;
          }
          gearModalState = {
            open: true,
            mode: mode || 'details',
            entryKey: entry.key,
            swapDrawerOpen: false,
            goldPickerOpen: false,
            selectedGoldIds: [],
            queuedSmallAmethyst: 0,
            queuedLargeAmethyst: 0,
            queuedFodderIds: []
          };
          selectedRucksackKey = entry.key;
          renderAll();
        }

        function closeGearSystemModal() {
          gearModalState.open = false;
          renderAll();
        }

        function computeQueuedEnhancePreview(item) {
          const inv = state.inventory || {};
          const bag = Array.isArray(state.equipmentBag) ? state.equipmentBag : [];
          const qSmall = Math.max(0, Math.min(inv.amethystSmall || 0, gearModalState.queuedSmallAmethyst || 0));
          const qLarge = Math.max(0, Math.min(inv.amethystLarge || 0, gearModalState.queuedLargeAmethyst || 0));
          const validFodderIds = (gearModalState.queuedFodderIds || []).filter((fid) =>
            bag.some((b) => b && String(b.id) === String(fid) && String(b.id) !== String(item.id))
          );

          let fodderXp = 0;
          for (const fid of validFodderIds) {
            const bItem = bag.find((b) => b && String(b.id) === String(fid));
            if (bItem) {
              const rMeta = GEAR_RARITY_MAP[bItem.rarity] || GEAR_RARITIES[0];
              fodderXp += Number(rMeta.xpValue || 15) + Number(bItem.investedEnhanceXp || 0);
            }
          }

          const addedXp = qSmall * 10 + qLarge * 100 + fodderXp;
          let simLevel = Math.max(0, Math.floor(Number(item.enhanceLevel || 0)));
          let simXp = Math.max(0, Math.floor(Number(item.enhanceXp || 0))) + addedXp;

          while (simLevel < 100 && simXp >= getGearEnhanceXpRequired(simLevel)) {
            simXp -= getGearEnhanceXpRequired(simLevel);
            simLevel += 1;
          }
          const nextReq = getGearEnhanceXpRequired(simLevel);
          return {
            qSmall,
            qLarge,
            validFodderIds,
            addedXp,
            simLevel,
            simXp,
            nextReq
          };
        }

        function autoSelectAmethystsForNextStage(item) {
          const inv = state.inventory || {};
          const curLv = Math.max(0, Math.floor(Number(item.enhanceLevel || 0)));
          if (curLv >= 100) {
            showToast('Maximale Aufwertungs-Stufe (+100) bereits erreicht!', 'info');
            return;
          }
          const preview = computeQueuedEnhancePreview(item);
          // Berechne wie viel XP bis zur nächsten Stufe ab preview.simLevel fehlt
          const neededToNext = Math.max(10, preview.nextReq - preview.simXp);
          let rem = neededToNext;

          const availLarge = Math.max(0, (inv.amethystLarge || 0) - preview.qLarge);
          const availSmall = Math.max(0, (inv.amethystSmall || 0) - preview.qSmall);

          let addLarge = 0;
          let addSmall = 0;

          if (rem >= 100 && availLarge > 0) {
            addLarge = Math.min(availLarge, Math.floor(rem / 100));
            rem -= addLarge * 100;
          }
          if (rem > 0 && availSmall > 0) {
            addSmall = Math.min(availSmall, Math.ceil(rem / 10));
            rem -= addSmall * 10;
          }
          if (rem > 0 && availLarge > addLarge) {
            addLarge += 1;
            rem = 0;
          }

          if (addLarge === 0 && addSmall === 0) {
            SoundFX.play('error');
            showToast('Keine weiteren Amethysten verfügbar! Jage Dinos auf der Weltkarte für Nachschub.', 'warn');
            return;
          }
          gearModalState.queuedLargeAmethyst = preview.qLarge + addLarge;
          gearModalState.queuedSmallAmethyst = preview.qSmall + addSmall;
          SoundFX.play('tap');
          renderAll();
        }

        function confirmGearEnhancement() {
          const entry = resolveGearEntryByKey(gearModalState.entryKey);
          if (!entry || !entry.item) return;
          const item = entry.item;
          const preview = computeQueuedEnhancePreview(item);
          if (preview.addedXp <= 0) {
            // Falls noch nichts ausgewählt wurde, versuche automatisch für +1 Stufe auszuwählen
            autoSelectAmethystsForNextStage(item);
            const afterAuto = computeQueuedEnhancePreview(item);
            if (afterAuto.addedXp <= 0) return;
            return confirmGearEnhancement();
          }

          // Materialien & Futter-Ausrüstung abziehen
          state.inventory.amethystSmall = Math.max(0, (state.inventory.amethystSmall || 0) - preview.qSmall);
          state.inventory.amethystLarge = Math.max(0, (state.inventory.amethystLarge || 0) - preview.qLarge);
          if (preview.validFodderIds.length > 0 && Array.isArray(state.equipmentBag)) {
            state.equipmentBag = state.equipmentBag.filter((b) => !preview.validFodderIds.includes(String(b.id)));
          }

          const oldLv = Number(item.enhanceLevel || 0);
          item.enhanceLevel = preview.simLevel;
          item.enhanceXp = preview.simXp;
          item.investedEnhanceXp = Number(item.investedEnhanceXp || 0) + preview.addedXp;
          syncGearItemComputedStats(item);

          gearModalState.queuedSmallAmethyst = 0;
          gearModalState.queuedLargeAmethyst = 0;
          gearModalState.queuedFodderIds = [];

          if (item.enhanceLevel > oldLv) {
            SoundFX.play('horn');
            showToast(`${item.name.replace(/\s*\([^)]*\)$/, '')} auf Stufe +${item.enhanceLevel} aufgewertet (${item.stat})!`, 'ok');
          } else {
            SoundFX.play('complete');
            showToast(`+${preview.addedXp} Ausrüstungs-XP hinzugefügt (${item.enhanceXp}/${preview.nextReq}).`, 'ok');
          }
          saveState();
          renderAll();
        }

        function confirmGearMasteryForging() {
          const entry = resolveGearEntryByKey(gearModalState.entryKey);
          if (!entry || !entry.item) return;
          const item = entry.item;
          const curMastery = Math.max(0, Math.floor(Number(item.masteryLevel || 0)));
          if (curMastery >= 20) {
            SoundFX.play('tap');
            showToast('Maximales Meisterschafts-Level (Lv. 20) bereits erreicht!', 'info');
            return;
          }

          const reqDodo = getRequiredDodoEssenceForMastery(curMastery);
          const reqGold = getRequiredGoldenGearForMastery(curMastery);
          const haveDodo = (state.inventory && state.inventory.dodoEssence) || 0;

          if (haveDodo < reqDodo) {
            SoundFX.play('error');
            showToast(`Benötigt ${reqDodo} Dodoeier (${haveDodo}/${reqDodo}) aus dem Event „Riesen-Dodo-Jagd“.`, 'err');
            return;
          }

          const bag = Array.isArray(state.equipmentBag) ? state.equipmentBag : [];
          const availGoldItems = bag.filter((b) => b && b.rarity === 'gold' && String(b.id) !== String(item.id));
          let chosenIds = (gearModalState.selectedGoldIds || []).filter((gid) =>
            availGoldItems.some((g) => String(g.id) === String(gid))
          );

          // Falls noch nicht genug manuell ausgewählt wurden, fülle automatisch mit verfügbaren goldenen Items auf
          if (chosenIds.length < reqGold) {
            for (const g of availGoldItems) {
              if (!chosenIds.includes(String(g.id))) {
                chosenIds.push(String(g.id));
              }
              if (chosenIds.length >= reqGold) break;
            }
          }

          if (chosenIds.length < reqGold) {
            SoundFX.play('error');
            showToast(
              `Benötigt ${reqGold}× goldene (Mythische) Ausrüstung im Rucksack zum Opfern (${availGoldItems.length}/${reqGold} verfügbar).`,
              'err'
            );
            return;
          }

          const sacrificeIds = chosenIds.slice(0, reqGold);
          state.inventory.dodoEssence -= reqDodo;
          state.equipmentBag = bag.filter((b) => !sacrificeIds.includes(String(b.id)));

          item.masteryLevel = curMastery + 1;
          item.investedDodoEssence = Number(item.investedDodoEssence || 0) + reqDodo;
          syncGearItemComputedStats(item);

          gearModalState.selectedGoldIds = [];
          gearModalState.goldPickerOpen = false;

          SoundFX.play('horn');
          showToast(
            `Meister-Schmieden erfolgreich! ${item.name.replace(/\s*\([^)]*\)$/, '')} erreicht Lv. ${item.masteryLevel} (+${item.masteryLevel * 10}% Werte)!`,
            'ok'
          );
          saveState();
          renderAll();
        }

        function computeGearReforgeRefund(item) {
          if (!item) return { canReforge: false, totalXp: 0, refundXp: 0, refundLarge: 0, refundSmall: 0, totalDodo: 0, refundDodo: 0 };
          const enhLv = Number(item.enhanceLevel || 0);
          const mastLv = Number(item.masteryLevel || 0);
          const enhXp = Number(item.enhanceXp || 0);
          if (enhLv <= 0 && mastLv <= 0 && enhXp <= 0) {
            return { canReforge: false, totalXp: 0, refundXp: 0, refundLarge: 0, refundSmall: 0, totalDodo: 0, refundDodo: 0 };
          }
          let totalXp = Number(item.investedEnhanceXp || 0);
          if (totalXp <= 0) {
            for (let l = 0; l < enhLv; l++) totalXp += getGearEnhanceXpRequired(l);
            totalXp += enhXp;
          }
          let totalDodo = Number(item.investedDodoEssence || 0);
          if (totalDodo <= 0) {
            for (let m = 0; m < mastLv; m++) totalDodo += getRequiredDodoEssenceForMastery(m);
          }

          // Hälfte (50%) der verwendeten Ressourcen zurückerstatten
          const refundXp = Math.floor(totalXp * 0.5);
          const refundLarge = Math.floor(refundXp / 100);
          const refundSmall = Math.max(totalXp > 0 && refundLarge === 0 ? 1 : 0, Math.floor((refundXp % 100) / 10));
          const refundDodo = totalDodo > 0 ? Math.max(1, Math.floor(totalDodo * 0.5)) : 0;

          return {
            canReforge: true,
            totalXp,
            refundXp,
            refundLarge,
            refundSmall,
            totalDodo,
            refundDodo
          };
        }

        function requestReforgeGearEntry() {
          const entry = resolveGearEntryByKey(gearModalState.entryKey);
          if (!entry || !entry.item) return;
          const refundInfo = computeGearReforgeRefund(entry.item);
          if (!refundInfo.canReforge) {
            SoundFX.play('tap');
            showToast('Diese Ausrüstung ist bereits auf Stufe 0 (+0 / Lv. 0).', 'info');
            return;
          }
          SoundFX.play('tap');
          gearModalState.reforgeConfirmOpen = true;
          renderAll();
        }

        function executeReforgeGearEntry() {
          const entry = resolveGearEntryByKey(gearModalState.entryKey);
          if (!entry || !entry.item) return;
          const item = entry.item;
          const refund = computeGearReforgeRefund(item);
          if (!refund.canReforge) {
            gearModalState.reforgeConfirmOpen = false;
            renderAll();
            return;
          }

          if (refund.refundLarge > 0) addInventoryItem('amethystLarge', refund.refundLarge);
          if (refund.refundSmall > 0) addInventoryItem('amethystSmall', refund.refundSmall);
          if (refund.refundDodo > 0) addInventoryItem('dodoEssence', refund.refundDodo);

          item.enhanceLevel = 0;
          item.enhanceXp = 0;
          item.masteryLevel = 0;
          item.investedEnhanceXp = 0;
          item.investedDodoEssence = 0;
          syncGearItemComputedStats(item);

          gearModalState.reforgeConfirmOpen = false;

          SoundFX.play('stoke');
          showToast(
            `Auf 0 zurückgesetzt! 50% Rückerstattung: +${refund.refundLarge} Urzeit-Amethyst, +${refund.refundSmall} Splitter-Amethyst & +${refund.refundDodo} Dodoeier!`,
            'ok'
          );
          saveState();
          renderAll();
        }

        function renderEmpowermentMilestonesHTML(roleLabel, currentEnhanceLv, highlightNext = false) {
          const milestones = [
            { req: 20, badgeCls: 'm20', text: `(Expedition) ${roleLabel}-Verteidigung`, val: '+20.0%' },
            { req: 40, badgeCls: 'm40', text: '(Wildnis) Helden-Lebenspunkte', val: '+7.5%' },
            { req: 60, badgeCls: 'm60', text: `(Expedition) ${roleLabel}-Angriff`, val: '+30.0%' },
            { req: 80, badgeCls: 'm80', text: '(Wildnis) Helden-Verteidigung', val: '+15.0%' }
          ];
          return milestones
            .map((m) => {
              const unlocked = currentEnhanceLv >= m.req;
              const isHighlighted = highlightNext && (unlocked || m.req === 60);
              return `
                <div class="gm-emp-row ${unlocked ? 'is-unlocked' : ''} ${isHighlighted ? 'is-highlight' : ''}">
                  <span class="gm-emp-badge ${m.badgeCls} mono">+${m.req}</span>
                  <span class="gm-emp-desc">${m.text}</span>
                  <strong class="gm-emp-val mono">${m.val}</strong>
                </div>
              `;
            })
            .join('');
        }

        function buildGearSystemModalHTML() {
          if (!gearModalState.open) return '';
          const entries = getRucksackGearEntries();
          const entry = resolveGearEntryByKey(gearModalState.entryKey);
          if (!entry || !entry.item) return '';
          gearModalState.entryKey = entry.key;

          const item = entry.item;
          syncGearItemComputedStats(item);
          const rMeta = GEAR_RARITY_MAP[item.rarity] || GEAR_RARITIES[0];
          const roleInfo = GEAR_ROLE_INFO[item.role] || GEAR_ROLE_INFO.melee;
          const slotDef = GEAR_SLOTS.find((s) => s.key === item.slot) || { key: item.slot, title: item.slot };
          const cleanName = item.name.replace(/\s*\([^)]*\)$/, '');
          const wearingHero = entry.source === 'equipped' && entry.heroId ? HEROES_LIST.find((h) => h.id === entry.heroId) : null;
          const stats = computeGearDetailedStats(item);
          const inv = state.inventory || {};
          const bag = Array.isArray(state.equipmentBag) ? state.equipmentBag : [];

          const renderMiniTileHTML = (enhLv, mastLv, showHero = true) => `
            <div class="rk-gear-tile gm-mini-tile is-${item.rarity || 'gold'}">
              <span class="rk-tile-crest">${renderHeroClassCrestSVG(roleInfo.label, 18)}</span>
              <span class="rk-tile-plus mono">+${enhLv}</span>
              <div class="rk-tile-art">${renderRucksackGearArtSVG(item.slot, item.rarity)}</div>
              ${
                showHero && wearingHero
                  ? `<span class="rk-tile-hero">${renderHeroPortraitHTML(wearingHero, 'mini')}</span>`
                  : ''
              }
              <span class="rk-tile-lv mono">Lv. ${mastLv}</span>
            </div>
          `;

          // ==================== FENSTER 2 (BILD 2): MEISTER-SCHMIEDEN (LEVEL Lv.X ERHÖHEN) ====================
          if (gearModalState.mode === 'mastery') {
            const curLv = stats.masteryLevel;
            const nextLv = Math.min(20, curLv + 1);
            const nextStats = computeGearDetailedStats(item, nextLv, stats.enhanceLevel);
            const reqDodo = getRequiredDodoEssenceForMastery(curLv);
            const haveDodo = inv.dodoEssence || 0;
            const reqGold = getRequiredGoldenGearForMastery(curLv);
            const availGoldItems = bag.filter((b) => b && b.rarity === 'gold' && String(b.id) !== String(item.id));
            const selectedGoldIds = (gearModalState.selectedGoldIds || []).filter((gid) =>
              availGoldItems.some((g) => String(g.id) === String(gid))
            );
            gearModalState.selectedGoldIds = selectedGoldIds;

            const goldPickerHtml = gearModalState.goldPickerOpen
              ? `
                <div class="gm-gold-picker">
                  <div class="gm-gold-picker-head">
                    <span>Goldene Ausrüstung zum Opfern wählen (${selectedGoldIds.length}/${reqGold})</span>
                    <button type="button" class="hd-mini-pill-btn" data-gm-toggle-gold-picker="1">Fertig</button>
                  </div>
                  ${
                    availGoldItems.length === 0
                      ? `<div class="gm-gold-picker-empty">Keine unangelegte goldene (Mythische) Ausrüstung im Rucksack. Öffne Ausrüstungskisten oder lege ein goldenes Teil ab!</div>`
                      : `<div class="gm-gold-picker-grid">
                          ${availGoldItems
                            .map((gItem) => {
                              const gSel = selectedGoldIds.includes(String(gItem.id));
                              const gRole = GEAR_ROLE_INFO[gItem.role] || GEAR_ROLE_INFO.melee;
                              return `
                                <button
                                  type="button"
                                  class="rk-gear-tile is-gold ${gSel ? 'is-selected' : ''}"
                                  data-gm-select-gold="${gItem.id}"
                                  title="${gItem.name}"
                                >
                                  <span class="rk-tile-crest">${renderHeroClassCrestSVG(gRole.label, 16)}</span>
                                  <span class="rk-tile-plus mono">${gSel ? '✓' : `+${gItem.enhanceLevel || 0}`}</span>
                                  <div class="rk-tile-art">${renderRucksackGearArtSVG(gItem.slot, 'gold')}</div>
                                  <span class="rk-tile-lv mono">Lv.${gItem.masteryLevel || 0}</span>
                                </button>
                              `;
                            })
                            .join('')}
                        </div>`
                  }
                </div>
              `
              : '';

            return `
              <div class="gm-overlay is-full-blue" role="dialog" aria-modal="true" aria-label="Meister-Schmieden">
                <div class="gm-mastery-screen">
                  <header class="gm-mastery-top">
                    <button type="button" class="hl-back-btn" data-gm-mode="details" aria-label="Zurück zu Ausrüstungs-Details">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                    </button>
                    <h3 class="gm-mastery-title">Meister-Schmieden (Level)</h3>
                    <button type="button" class="gm-close-btn" data-gm-close="1" aria-label="Schließen">✕</button>
                  </header>

                  <div class="gm-mastery-preview-pair">
                    ${renderMiniTileHTML(stats.enhanceLevel, curLv, false)}
                    <span class="gm-big-chevron" aria-hidden="true">❯</span>
                    ${renderMiniTileHTML(stats.enhanceLevel, nextLv, false)}
                  </div>

                  <div class="gm-mastery-card">
                    <div class="gm-cmp-head">
                      <span>Meisterschafts-Level</span>
                      <div class="gm-cmp-pills">
                        <span class="gm-stage-pill mono">Lv. ${curLv}</span>
                        <span class="gm-green-arr">➜</span>
                        <span class="gm-stage-pill is-purple mono">Lv. ${nextLv}</span>
                      </div>
                    </div>

                    <div class="gm-cmp-rows">
                      <div class="gm-cmp-row">
                        <span class="gm-stat-label">✊ Kampfkraft</span>
                        <span class="gm-cmp-vals mono">
                          <strong>${fmtNum(stats.totalBonus)}</strong>
                          <span class="gm-green-arr">➜</span>
                          <strong class="is-up">${fmtNum(nextStats.totalBonus)}</strong>
                        </span>
                      </div>
                      <div class="gm-cmp-row">
                        <span class="gm-stat-label">🗡️ Helden-Angriff</span>
                        <span class="gm-cmp-vals mono">
                          <strong>${fmtNum(stats.heroAtk)}</strong>
                          <span class="gm-green-arr">➜</span>
                          <strong class="is-up">${fmtNum(nextStats.heroAtk)}</strong>
                        </span>
                      </div>
                      <div class="gm-cmp-row">
                        <span class="gm-stat-label">❤️ Helden-Lebenspunkte</span>
                        <span class="gm-cmp-vals mono">
                          <strong>${fmtNum(stats.heroHp)}</strong>
                          <span class="gm-green-arr">➜</span>
                          <strong class="is-up">${fmtNum(nextStats.heroHp)}</strong>
                        </span>
                      </div>
                      <div class="gm-cmp-row">
                        <span class="gm-stat-label">⚔️ Eskorten-Angriff</span>
                        <span class="gm-cmp-vals mono">
                          <strong>${fmtNum(stats.escortAtk)}</strong>
                          <span class="gm-green-arr">➜</span>
                          <strong class="is-up">${fmtNum(nextStats.escortAtk)}</strong>
                        </span>
                      </div>
                      <div class="gm-cmp-row">
                        <span class="gm-stat-label">🛡️ Eskorten-Lebenspunkte</span>
                        <span class="gm-cmp-vals mono">
                          <strong>${fmtNum(stats.escortHp)}</strong>
                          <span class="gm-green-arr">➜</span>
                          <strong class="is-up">${fmtNum(nextStats.escortHp)}</strong>
                        </span>
                      </div>
                      <div class="gm-cmp-row">
                        <span class="gm-stat-label">🏹 ${stats.lethalityLabel}</span>
                        <span class="gm-cmp-vals mono">
                          <strong>+${stats.lethalityPct}%</strong>
                          <span class="gm-green-arr">➜</span>
                          <strong class="is-up">+${nextStats.lethalityPct}%</strong>
                        </span>
                      </div>
                    </div>

                    <div class="gm-sub-banner">Truppen-Meisterschaft &amp; Verstärkungs-Boni</div>
                    <div class="gm-emp-list">
                      <div class="gm-emp-row is-highlight">
                        <span class="gm-emp-badge m60 mono">Lv.${nextLv}</span>
                        <span class="gm-emp-desc">Truppen-Meisterschaft: Alle Ausrüstungs-Werte</span>
                        <strong class="gm-emp-val mono">+${nextLv * 10}.0%</strong>
                      </div>
                      ${renderEmpowermentMilestonesHTML(roleInfo.label, stats.enhanceLevel, false)}
                    </div>
                  </div>

                  ${goldPickerHtml}

                  <div class="gm-req-pair">
                    <div class="gm-req-slot" title="Dodoeier (Quelle: Event Riesen-Dodo-Jagd)">
                      <div class="gm-req-icon">${getInventoryIconSVG('dodoEssence', '#f59e0b')}</div>
                      <span class="gm-req-count mono ${haveDodo < reqDodo ? 'is-low' : ''}">${haveDodo}/${reqDodo}</span>
                      <span class="gm-req-caption">Dodoeier (Riesen-Dodo-Jagd)</span>
                    </div>

                    <button
                      type="button"
                      class="gm-req-slot is-plus-slot"
                      data-gm-toggle-gold-picker="1"
                      title="Goldene Ausrüstung opfern (${selectedGoldIds.length}/${reqGold})"
                    >
                      ${
                        availGoldItems.length >= reqGold
                          ? `<span class="hl-dot-badge"></span>`
                          : ''
                      }
                      <div class="gm-plus-cross" aria-hidden="true">+</div>
                      <span class="gm-req-count mono ${selectedGoldIds.length < reqGold ? 'is-low' : ''}">${selectedGoldIds.length}/${reqGold}</span>
                      <span class="gm-req-caption">Gold-Ausrüstung</span>
                    </button>
                  </div>

                  <div class="gm-mastery-footer">
                    <button
                      type="button"
                      class="gm-big-blue-btn"
                      data-gm-confirm-mastery="1"
                      ${curLv >= 20 ? 'disabled' : ''}
                    >
                      ${curLv >= 20 ? 'Max. Level (Lv. 20)' : 'Level erhöhen'}
                    </button>
                  </div>
                </div>
              </div>
            `;
          }

          // ==================== FENSTER 3 (BILD 3): AUSRÜSTUNGS-AUFWERTUNG (STUFE +XX MIT AMETHYSTEN) ====================
          if (gearModalState.mode === 'enhance') {
            const preview = computeQueuedEnhancePreview(item);
            const previewStats = computeGearDetailedStats(item, stats.masteryLevel, preview.simLevel);
            const fillPct = Math.min(100, Math.round((preview.simXp / Math.max(1, preview.nextReq)) * 100));
            const availSmall = inv.amethystSmall || 0;
            const availLarge = inv.amethystLarge || 0;
            const rawFodderBag = bag.filter((b) => b && String(b.id) !== String(item.id));
            const fodderBag = filterAndSortGearItems(rawFodderBag);

            return `
              <div class="gm-overlay" role="dialog" aria-modal="true" aria-label="Ausrüstungs-Aufwertung">
                <div class="gm-enhance-layout">
                  <div class="gm-white-dialog">
                    <header class="gm-dialog-head">
                      <button type="button" class="gm-head-back" data-gm-mode="details" aria-label="Zurück zu Details">‹</button>
                      <h3 class="gm-dialog-title">Ausrüstungs-Aufwertung</h3>
                      <button type="button" class="gm-dialog-close" data-gm-close="1" aria-label="Schließen">✕</button>
                    </header>

                    <button type="button" class="gm-side-nav left" data-gm-nav="-1" aria-label="Vorherige Ausrüstung">‹</button>
                    <button type="button" class="gm-side-nav right" data-gm-nav="1" aria-label="Nächste Ausrüstung">›</button>

                    <div class="gm-dialog-body">
                      <div class="gm-enhance-top-tile">
                        ${renderMiniTileHTML(preview.simLevel, stats.masteryLevel, true)}
                      </div>

                      <div class="gm-enhance-stat-card">
                        <div class="gm-enh-head-row">
                          <span>Aufwertungs-Stufe</span>
                          <strong class="mono">
                            Stufe +${stats.enhanceLevel}
                            ${preview.simLevel > stats.enhanceLevel ? `<span class="gm-val-up"> ➜ +${preview.simLevel}</span>` : ''}
                          </strong>
                        </div>
                        <div class="gm-enh-row">
                          <span>✊ Kampfkraft</span>
                          <strong class="mono">
                            ${fmtNum(stats.totalBonus)}
                            ${previewStats.totalBonus > stats.totalBonus ? `<span class="gm-val-up"> ➜ ${fmtNum(previewStats.totalBonus)}</span>` : ''}
                          </strong>
                        </div>
                        <div class="gm-enh-row">
                          <span>🗡️ Helden-Angriff</span>
                          <strong class="mono">
                            ${fmtNum(stats.heroAtk)}
                            ${previewStats.heroAtk > stats.heroAtk ? `<span class="gm-val-up"> ➜ ${fmtNum(previewStats.heroAtk)}</span>` : ''}
                          </strong>
                        </div>
                        <div class="gm-enh-row">
                          <span>❤️ Helden-Lebenspunkte</span>
                          <strong class="mono">
                            ${fmtNum(stats.heroHp)}
                            ${previewStats.heroHp > stats.heroHp ? `<span class="gm-val-up"> ➜ ${fmtNum(previewStats.heroHp)}</span>` : ''}
                          </strong>
                        </div>
                        <div class="gm-enh-row">
                          <span>⚔️ Eskorten-Angriff</span>
                          <strong class="mono">
                            ${fmtNum(stats.escortAtk)}
                            ${previewStats.escortAtk > stats.escortAtk ? `<span class="gm-val-up"> ➜ ${fmtNum(previewStats.escortAtk)}</span>` : ''}
                          </strong>
                        </div>
                        <div class="gm-enh-row">
                          <span>🛡️ Eskorten-Lebenspunkte</span>
                          <strong class="mono">
                            ${fmtNum(stats.escortHp)}
                            ${previewStats.escortHp > stats.escortHp ? `<span class="gm-val-up"> ➜ ${fmtNum(previewStats.escortHp)}</span>` : ''}
                          </strong>
                        </div>
                        <div class="gm-enh-row">
                          <span>🏹 ${stats.lethalityLabel}</span>
                          <strong class="mono">
                            +${stats.lethalityPct}%
                            ${preview.simLevel > stats.enhanceLevel ? `<span class="gm-val-up"> ➜ +${previewStats.lethalityPct}%</span>` : ''}
                          </strong>
                        </div>
                      </div>

                      <div class="gm-xp-bar-row">
                        <span class="gm-xp-lv mono">Stufe +${preview.simLevel}</span>
                        <div class="gm-xp-track">
                          <div class="gm-xp-fill" style="width:${fillPct}%;"></div>
                          <span class="gm-xp-text mono">${preview.simXp}/${preview.nextReq}${preview.addedXp > 0 ? ` (+${preview.addedXp} XP)` : ''}</span>
                        </div>
                      </div>

                      <div class="gm-enh-actions">
                        <button type="button" class="gm-blue-action-btn secondary" data-gm-enhance-auto="1">
                          Auto-Auswahl
                        </button>
                        ${
                          preview.addedXp > 0
                            ? `<button type="button" class="gm-blue-action-btn ghost" data-gm-enhance-clear="1">Leeren</button>`
                            : ''
                        }
                        <button type="button" class="gm-blue-action-btn primary" data-gm-confirm-enhance="1">
                          Stufe aufwerten
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- Unteres 5-Spalten Material- & Ausrüstungs-Tablett (2 Amethysten vorne + Rucksack-Ausrüstung) -->
                  <div class="gm-fodder-tray">
                    ${buildGearFilterSortBarHTML(rawFodderBag.length, fodderBag.length, true)}
                    <div class="gm-fodder-grid">
                      <!-- 1. Splitter-Amethyst (+10 XP, Dinojagd & Wildnis) -->
                      <button
                        type="button"
                        class="gm-fodder-tile is-amethyst-green ${preview.qSmall > 0 ? 'is-queued' : ''}"
                        data-gm-add-amethyst="small"
                        title="Splitter-Amethyst (+10 Ausrüstungs-XP · Quelle: Dinojagd & Wildnis)"
                      >
                        <span class="gm-fodder-xp-tag mono">+10 XP</span>
                        ${preview.qSmall > 0 ? `<span class="gm-fodder-sel-badge mono">-${preview.qSmall}</span>` : ''}
                        <div class="gm-fodder-art">${getInventoryIconSVG('amethystSmall', '#4ade80')}</div>
                        <span class="gm-fodder-qty mono">${availSmall}</span>
                      </button>

                      <!-- 2. Urzeit-Amethyst (+100 XP, Dinojagd-Bosse & Events) -->
                      <button
                        type="button"
                        class="gm-fodder-tile is-amethyst-purple ${preview.qLarge > 0 ? 'is-queued' : ''}"
                        data-gm-add-amethyst="large"
                        title="Urzeit-Amethyst (+100 Ausrüstungs-XP · Quelle: Dinojagd & Event-Belohnung)"
                      >
                        <span class="gm-fodder-xp-tag mono">+100 XP</span>
                        ${preview.qLarge > 0 ? `<span class="gm-fodder-sel-badge mono">-${preview.qLarge}</span>` : ''}
                        <div class="gm-fodder-art">${getInventoryIconSVG('amethystLarge', '#c084fc')}</div>
                        <span class="gm-fodder-qty mono">${availLarge}</span>
                      </button>

                      <!-- 3+. Unangelegte Ausrüstung aus dem Rucksack als Aufwertungs-Material -->
                      ${fodderBag
                        .map((bItem) => {
                          const bRole = GEAR_ROLE_INFO[bItem.role] || GEAR_ROLE_INFO.melee;
                          const bRarity = GEAR_RARITY_MAP[bItem.rarity] || GEAR_RARITIES[0];
                          const isQueued = preview.validFodderIds.includes(String(bItem.id));
                          const xpVal = Number(bRarity.xpValue || 15) + Number(bItem.investedEnhanceXp || 0);
                          return `
                            <button
                              type="button"
                              class="gm-fodder-tile is-gear-${bItem.rarity || 'grey'} ${isQueued ? 'is-queued' : ''}"
                              data-gm-toggle-fodder="${bItem.id}"
                              title="${bItem.name} (+${xpVal} Ausrüstungs-XP)"
                            >
                              <span class="rk-tile-crest">${renderHeroClassCrestSVG(bRole.label, 15)}</span>
                              ${isQueued ? `<span class="gm-fodder-sel-badge mono">✓</span>` : ''}
                              <div class="gm-fodder-art">${renderRucksackGearArtSVG(bItem.slot, bItem.rarity)}</div>
                              <span class="gm-fodder-qty mono">+${xpVal}</span>
                            </button>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                </div>
              </div>
            `;
          }

          // ==================== FENSTER 1 (BILD 1): AUSRÜSTUNGS-DETAILS ====================
          const targetHeroId = wearingHero
            ? wearingHero.id
            : HEROES_LIST.find((h) => state.heroes?.[h.id]?.unlocked && getHeroRoleKey(h.role) === item.role)?.id || selectedGearHeroId;
          const targetHeroDef = HEROES_LIST.find((h) => h.id === targetHeroId) || HEROES_LIST[0];
          const targetHeroState = state.heroes && state.heroes[targetHeroDef.id];

          const swapCandidates = bag.filter(
            (b) => b && b.slot === item.slot && b.role === item.role && String(b.id) !== String(item.id)
          );

          const canMasteryDot =
            (inv.dodoEssence || 0) >= getRequiredDodoEssenceForMastery(stats.masteryLevel) &&
            bag.filter((b) => b && b.rarity === 'gold' && String(b.id) !== String(item.id)).length >=
              getRequiredGoldenGearForMastery(stats.masteryLevel);
          const canEnhanceDot =
            (inv.amethystSmall || 0) * 10 + (inv.amethystLarge || 0) * 100 >=
            getGearEnhanceXpRequired(stats.enhanceLevel) - (item.enhanceXp || 0);

          const swapDrawerHtml = gearModalState.swapDrawerOpen
            ? `
              <div class="gm-swap-drawer">
                <div class="gm-swap-head">
                  <span>Passende ${slotDef.title} (${roleInfo.label}) im Rucksack (${swapCandidates.length})</span>
                  <button type="button" class="hd-mini-pill-btn" data-gm-toggle-swap="1">Schließen</button>
                </div>
                ${
                  swapCandidates.length === 0
                    ? `<div class="gm-swap-empty">Keine weitere ${slotDef.title} für ${roleInfo.label} im Rucksack vorhanden.</div>`
                    : `<div class="gm-swap-list">
                        ${swapCandidates
                          .map((cand) => {
                            syncGearItemComputedStats(cand);
                            return `
                              <div class="gm-swap-row">
                                <span class="gm-swap-name">${cand.name.replace(/\s*\([^)]*\)$/, '')} <strong class="mono">+${cand.enhanceLevel || 0} · Lv.${cand.masteryLevel || 0}</strong></span>
                                <span class="gm-swap-stat mono">${cand.stat}</span>
                                <button type="button" class="hd-mini-pill-btn is-gold" data-gm-swap-with="${targetHeroDef.id}|${cand.id}">Anlegen</button>
                              </div>
                            `;
                          })
                          .join('')}
                      </div>`
                }
              </div>
            `
            : '';

          // Untere 4-Slot-Leiste des Helden + Umschmieden-Button (wie unten in Bild 1)
          const bottomSlotsOrder = ['helm', 'waffe', 'ruestung', 'amulett'];
          const bottomHeroSlotsHtml = bottomSlotsOrder
            .map((sKey) => {
              const sEq = targetHeroState && targetHeroState.equipped ? targetHeroState.equipped[sKey] : null;
              if (sEq) syncGearItemComputedStats(sEq);
              const isCurrentSlot = sKey === item.slot && (wearingHero ? wearingHero.id === targetHeroDef.id : true);
              const sRoleLabel = targetHeroDef.role;
              return `
                <button
                  type="button"
                  class="rk-gear-tile gm-bottom-slot is-${sEq ? sEq.rarity : 'grey'} ${isCurrentSlot ? 'is-glow-active' : ''} ${sEq ? '' : 'is-depleted'}"
                  data-gm-switch-hero-slot="${targetHeroDef.id}|${sKey}"
                  title="${sEq ? sEq.name : 'Leerer Slot'}"
                >
                  <span class="rk-tile-crest">${renderHeroClassCrestSVG(sRoleLabel, 16)}</span>
                  <span class="rk-tile-plus mono">${sEq ? `+${sEq.enhanceLevel || 0}` : '—'}</span>
                  <div class="rk-tile-art">${renderRucksackGearArtSVG(sKey, sEq ? sEq.rarity : 'grey')}</div>
                  <span class="rk-tile-lv mono">${sEq ? `Lv.${sEq.masteryLevel || 0}` : 'Leer'}</span>
                </button>
              `;
            })
            .join('');

          const reforgePreview = computeGearReforgeRefund(item);
          const reforgeConfirmHtml =
            gearModalState.reforgeConfirmOpen && reforgePreview.canReforge
              ? `
                <div class="gm-reforge-confirm-box" role="alertdialog" aria-label="Umschmieden bestätigen">
                  <div class="gm-reforge-confirm-title">⚒️ Ausrüstung auf 0 zurücksetzen?</div>
                  <p class="gm-reforge-confirm-desc">
                    <strong>${cleanName}</strong> wird auf <strong>+0 · Lv. 0</strong> zurückgesetzt. Du erhältst die <strong>Hälfte (50%)</strong> der verwendeten Ressourcen zurück:
                  </p>
                  <div class="gm-reforge-refund-pills mono">
                    <span>🟣 +${reforgePreview.refundLarge} Urzeit-Amethyst</span>
                    <span>🟢 +${reforgePreview.refundSmall} Splitter-Amethyst</span>
                    ${reforgePreview.refundDodo > 0 ? `<span>🥚 +${reforgePreview.refundDodo} Dodoeier</span>` : ''}
                  </div>
                  <div class="gm-reforge-confirm-actions">
                    <button type="button" class="gm-pill-btn is-blue" data-gm-reforge-cancel="1">Abbrechen</button>
                    <button type="button" class="gm-pill-btn is-orange" data-gm-reforge-confirm="1">Umschmieden bestätigen (50%)</button>
                  </div>
                </div>
              `
              : '';

          return `
            <div class="gm-overlay" role="dialog" aria-modal="true" aria-label="Ausrüstungs-Details">
              <div class="gm-details-wrap">
                <div class="gm-white-dialog">
                  <header class="gm-dialog-head">
                    <h3 class="gm-dialog-title">Ausrüstungs-Details</h3>
                    <button type="button" class="gm-dialog-close" data-gm-close="1" aria-label="Schließen">✕</button>
                  </header>

                  ${
                    entries.length > 1
                      ? `
                        <button type="button" class="gm-side-nav left" data-gm-nav="-1" aria-label="Vorherige Ausrüstung">‹</button>
                        <button type="button" class="gm-side-nav right" data-gm-nav="1" aria-label="Nächste Ausrüstung">›</button>
                      `
                      : ''
                  }

                  <div class="gm-dialog-body">
                    <div class="gm-top-summary">
                      ${renderMiniTileHTML(stats.enhanceLevel, stats.masteryLevel, true)}
                      <div class="gm-top-meta">
                        <div class="gm-item-title">${cleanName}</div>
                        <div class="gm-item-rarity is-${item.rarity}">${rMeta.label} · ${roleInfo.label}</div>
                        <div class="gm-item-power mono">✊ ${fmtNum(stats.totalBonus)}</div>
                        <div class="gm-item-wearer">
                          ${wearingHero ? `Angelegt an <strong>${getHeroShortName(wearingHero)}</strong>` : 'Im Rucksack verfügbar'}
                        </div>
                      </div>
                      <div class="gm-top-btns">
                        ${
                          wearingHero
                            ? `<button type="button" class="gm-pill-btn is-orange" data-gm-unequip="${wearingHero.id}|${item.slot}">Ablegen</button>`
                            : `<button type="button" class="gm-pill-btn is-orange" data-gm-equip="${targetHeroDef.id}|${item.id}">Anlegen</button>`
                        }
                        <button type="button" class="gm-pill-btn is-blue" data-gm-toggle-swap="1">Wechseln</button>
                      </div>
                    </div>

                    ${swapDrawerHtml}
                    ${reforgeConfirmHtml}

                    <div class="gm-sec-title">Ausrüstungs-Werte</div>
                    <div class="gm-stats-box">
                      <div class="gm-stat-line">
                        <span>🗡️ Helden-Angriff</span>
                        <strong class="mono">${fmtNum(stats.heroAtk)}</strong>
                      </div>
                      <div class="gm-stat-line">
                        <span>❤️ Helden-Lebenspunkte</span>
                        <strong class="mono">${fmtNum(stats.heroHp)}</strong>
                      </div>
                      <div class="gm-stat-line">
                        <span>⚔️ Eskorten-Angriff</span>
                        <strong class="mono">${fmtNum(stats.escortAtk)}</strong>
                      </div>
                      <div class="gm-stat-line">
                        <span>🛡️ Eskorten-Lebenspunkte</span>
                        <strong class="mono">${fmtNum(stats.escortHp)}</strong>
                      </div>
                      <div class="gm-stat-line">
                        <span>🏹 ${stats.lethalityLabel}</span>
                        <strong class="mono">+${stats.lethalityPct}%</strong>
                      </div>
                    </div>

                    <div class="gm-sec-title">Truppen-Meisterschaft</div>
                    <div class="gm-mastery-box mono">
                      Lv. ${stats.masteryLevel}: +${stats.masteryPct}% Ausrüstungs-Werte
                    </div>

                    <div class="gm-sec-title">Verstärkungs-Boni</div>
                    <div class="gm-emp-box">
                      ${renderEmpowermentMilestonesHTML(roleInfo.label, stats.enhanceLevel, false)}
                    </div>

                    <div class="gm-bottom-cta-pair">
                      <button type="button" class="gm-main-cta" data-gm-mode="mastery">
                        <span>Meister-Schmieden</span>
                        ${canMasteryDot ? `<span class="hl-dot-badge"></span>` : ''}
                      </button>
                      <button type="button" class="gm-main-cta" data-gm-mode="enhance">
                        <span>Stufe aufwerten</span>
                        ${canEnhanceDot ? `<span class="hl-dot-badge"></span>` : ''}
                      </button>
                    </div>
                  </div>
                </div>

                <div class="gm-below-bar">
                  <div class="gm-below-slots">
                    ${bottomHeroSlotsHtml}
                  </div>
                  <button type="button" class="gm-reforge-btn" data-gm-reforge="1" title="Ausrüstung auf 0 zurücksetzen und 50% der Amethysten/Dodoeier zurückerhalten">
                    <span class="gm-reforge-icon">⚒️</span>
                    <span>Umschmieden</span>
                  </button>
                </div>
              </div>
            </div>
          `;
        }

        function handleGearSystemModalClick(e) {
          if (handleGearFilterSortClick(e)) {
            return true;
          }
          const closeBtn = e.target.closest('[data-gm-close]');
          if (closeBtn) {
            SoundFX.play('tap');
            gearModalState.reforgeConfirmOpen = false;
            closeGearSystemModal();
            return true;
          }
          const openModalBtn = e.target.closest('[data-open-gear-modal]');
          if (openModalBtn) {
            SoundFX.play('tap');
            gearModalState.reforgeConfirmOpen = false;
            openGearSystemModal(openModalBtn.dataset.openGearModal, 'details');
            return true;
          }
          const modeBtn = e.target.closest('[data-gm-mode]');
          if (modeBtn) {
            SoundFX.play('tap');
            gearModalState.mode = modeBtn.dataset.gmMode;
            gearModalState.swapDrawerOpen = false;
            gearModalState.goldPickerOpen = false;
            gearModalState.reforgeConfirmOpen = false;
            renderAll();
            return true;
          }
          const navBtn = e.target.closest('[data-gm-nav]');
          if (navBtn) {
            SoundFX.play('tap');
            const delta = Number(navBtn.dataset.gmNav) || 1;
            const entries = getRucksackGearEntries();
            if (entries.length > 0) {
              const curIdx = entries.findIndex((en) => en.key === gearModalState.entryKey);
              const nextIdx = (curIdx < 0 ? 0 : curIdx + delta + entries.length) % entries.length;
              gearModalState.entryKey = entries[nextIdx].key;
              selectedRucksackKey = entries[nextIdx].key;
              gearModalState.swapDrawerOpen = false;
              gearModalState.goldPickerOpen = false;
              gearModalState.reforgeConfirmOpen = false;
              gearModalState.queuedSmallAmethyst = 0;
              gearModalState.queuedLargeAmethyst = 0;
              gearModalState.queuedFodderIds = [];
              renderAll();
            }
            return true;
          }
          const unequipBtn = e.target.closest('[data-gm-unequip]');
          if (unequipBtn) {
            const [hId, slotKey] = unequipBtn.dataset.gmUnequip.split('|');
            const eq = state.heroes?.[hId]?.equipped?.[slotKey];
            const itemId = eq ? eq.id : null;
            unequipGearItem(hId, slotKey);
            if (itemId) {
              gearModalState.entryKey = `bag:${itemId}`;
              selectedRucksackKey = gearModalState.entryKey;
            }
            renderAll();
            return true;
          }
          const equipBtn = e.target.closest('[data-gm-equip]');
          if (equipBtn) {
            const [hId, itemId] = equipBtn.dataset.gmEquip.split('|');
            const bagItem = (state.equipmentBag || []).find((b) => b && String(b.id) === String(itemId));
            const slotKey = bagItem ? bagItem.slot : null;
            // Falls der gewählte Held nicht zur Klasse passt, finde passenden freigeschalteten Helden
            let targetHeroId = hId;
            if (bagItem) {
              const hDef = HEROES_LIST.find((h) => h.id === targetHeroId);
              if (!hDef || getHeroRoleKey(hDef.role) !== bagItem.role || !state.heroes?.[targetHeroId]?.unlocked) {
                const match = HEROES_LIST.find((h) => state.heroes?.[h.id]?.unlocked && getHeroRoleKey(h.role) === bagItem.role);
                if (match) targetHeroId = match.id;
              }
            }
            equipGearItem(targetHeroId, itemId);
            if (slotKey && state.heroes?.[targetHeroId]?.equipped?.[slotKey]?.id === itemId) {
              gearModalState.entryKey = `eq:${targetHeroId}:${slotKey}`;
              selectedRucksackKey = gearModalState.entryKey;
            }
            renderAll();
            return true;
          }
          const toggleSwap = e.target.closest('[data-gm-toggle-swap]');
          if (toggleSwap) {
            SoundFX.play('tap');
            gearModalState.swapDrawerOpen = !gearModalState.swapDrawerOpen;
            renderAll();
            return true;
          }
          const swapWithBtn = e.target.closest('[data-gm-swap-with]');
          if (swapWithBtn) {
            const [hId, itemId] = swapWithBtn.dataset.gmSwapWith.split('|');
            const bagItem = (state.equipmentBag || []).find((b) => b && String(b.id) === String(itemId));
            const slotKey = bagItem ? bagItem.slot : null;
            equipGearItem(hId, itemId);
            gearModalState.swapDrawerOpen = false;
            if (slotKey) {
              gearModalState.entryKey = `eq:${hId}:${slotKey}`;
              selectedRucksackKey = gearModalState.entryKey;
            }
            renderAll();
            return true;
          }
          const switchHeroSlot = e.target.closest('[data-gm-switch-hero-slot]');
          if (switchHeroSlot) {
            const [hId, slotKey] = switchHeroSlot.dataset.gmSwitchHeroSlot.split('|');
            const eq = state.heroes?.[hId]?.equipped?.[slotKey];
            if (eq) {
              SoundFX.play('tap');
              gearModalState.entryKey = `eq:${hId}:${slotKey}`;
              selectedRucksackKey = gearModalState.entryKey;
              gearModalState.reforgeConfirmOpen = false;
              renderAll();
            } else {
              SoundFX.play('tap');
              showToast('Dieser Slot ist aktuell leer.', 'info');
            }
            return true;
          }
          const reforgeBtn = e.target.closest('[data-gm-reforge]');
          if (reforgeBtn) {
            requestReforgeGearEntry();
            return true;
          }
          const reforgeConfirmBtn = e.target.closest('[data-gm-reforge-confirm]');
          if (reforgeConfirmBtn) {
            executeReforgeGearEntry();
            return true;
          }
          const reforgeCancelBtn = e.target.closest('[data-gm-reforge-cancel]');
          if (reforgeCancelBtn) {
            SoundFX.play('tap');
            gearModalState.reforgeConfirmOpen = false;
            renderAll();
            return true;
          }
          const toggleGoldPicker = e.target.closest('[data-gm-toggle-gold-picker]');
          if (toggleGoldPicker) {
            SoundFX.play('tap');
            gearModalState.goldPickerOpen = !gearModalState.goldPickerOpen;
            renderAll();
            return true;
          }
          const selectGoldBtn = e.target.closest('[data-gm-select-gold]');
          if (selectGoldBtn) {
            SoundFX.play('tap');
            const gid = String(selectGoldBtn.dataset.gmSelectGold);
            const cur = gearModalState.selectedGoldIds || [];
            if (cur.includes(gid)) {
              gearModalState.selectedGoldIds = cur.filter((id) => id !== gid);
            } else {
              gearModalState.selectedGoldIds = [...cur, gid];
            }
            renderAll();
            return true;
          }
          const confirmMasteryBtn = e.target.closest('[data-gm-confirm-mastery]');
          if (confirmMasteryBtn) {
            confirmGearMasteryForging();
            return true;
          }
          const addAmethystBtn = e.target.closest('[data-gm-add-amethyst]');
          if (addAmethystBtn) {
            const kind = addAmethystBtn.dataset.gmAddAmethyst;
            if (kind === 'small') {
              const avail = (state.inventory && state.inventory.amethystSmall) || 0;
              if ((gearModalState.queuedSmallAmethyst || 0) < avail) {
                SoundFX.play('tap');
                gearModalState.queuedSmallAmethyst = (gearModalState.queuedSmallAmethyst || 0) + 1;
                renderAll();
              } else {
                SoundFX.play('error');
                showToast('Keine weiteren Splitter-Amethysten im Rucksack (Quelle: Dinojagd).', 'warn');
              }
            } else {
              const avail = (state.inventory && state.inventory.amethystLarge) || 0;
              if ((gearModalState.queuedLargeAmethyst || 0) < avail) {
                SoundFX.play('tap');
                gearModalState.queuedLargeAmethyst = (gearModalState.queuedLargeAmethyst || 0) + 1;
                renderAll();
              } else {
                SoundFX.play('error');
                showToast('Keine weiteren Urzeit-Amethysten im Rucksack (Quelle: Dinojagd & Events).', 'warn');
              }
            }
            return true;
          }
          const toggleFodderBtn = e.target.closest('[data-gm-toggle-fodder]');
          if (toggleFodderBtn) {
            SoundFX.play('tap');
            const fid = String(toggleFodderBtn.dataset.gmToggleFodder);
            const cur = gearModalState.queuedFodderIds || [];
            if (cur.includes(fid)) {
              gearModalState.queuedFodderIds = cur.filter((id) => id !== fid);
            } else {
              gearModalState.queuedFodderIds = [...cur, fid];
            }
            renderAll();
            return true;
          }
          const enhanceAutoBtn = e.target.closest('[data-gm-enhance-auto]');
          if (enhanceAutoBtn) {
            const entry = resolveGearEntryByKey(gearModalState.entryKey);
            if (entry && entry.item) {
              autoSelectAmethystsForNextStage(entry.item);
            }
            return true;
          }
          const enhanceClearBtn = e.target.closest('[data-gm-enhance-clear]');
          if (enhanceClearBtn) {
            SoundFX.play('tap');
            gearModalState.queuedSmallAmethyst = 0;
            gearModalState.queuedLargeAmethyst = 0;
            gearModalState.queuedFodderIds = [];
            renderAll();
            return true;
          }
          const confirmEnhanceBtn = e.target.closest('[data-gm-confirm-enhance]');
          if (confirmEnhanceBtn) {
            confirmGearEnhancement();
            return true;
          }
          return false;
        }

        function renderInventoryTab() {
          const container = document.getElementById('inventoryContainer');
          if (!container) return;

          sanitizeActualGearState();
          const inv = state.inventory || {};
          const validTabIds = RUCKSACK_TABS.map((t) => t.id);
          if (!validTabIds.includes(invFilter)) {
            invFilter = 'gear';
          }

          const gearChests = inv.gearChest || 0;
          const totalCrates = (inv.crateMeat || 0) + (inv.crateWood || 0) + (inv.crateStone || 0) + (inv.crateFur || 0);
          const totalBoosts = (inv.speedup5m || 0) + (inv.speedup15m || 0);

          let tilesHtml = '';
          let dockHtml = '';
          let filterToolbarHtml = '';

          if (invFilter === 'gear') {
            const allGearEntries = getRucksackGearEntries();
            const gearEntries = filterAndSortGearItems(allGearEntries, (e) => e.item);
            filterToolbarHtml = buildGearFilterSortBarHTML(allGearEntries.length, gearEntries.length, false);
            if (!selectedRucksackKey || !gearEntries.some((e) => e.key === selectedRucksackKey)) {
              selectedRucksackKey = gearEntries[0] ? gearEntries[0].key : null;
            }

            // Falls ungenutzte Ausrüstungskisten vorhanden sind, zeige sie als Kisten-Kachel im Rucksack-Grid
            if (gearChests > 0) {
              tilesHtml += `
                <button
                  type="button"
                  class="rk-gear-tile is-gold is-chest-tile"
                  data-inv-use="gearChest"
                  title="Ausrüstungskiste öffnen (${gearChests} verfügbar)"
                >
                  <span class="rk-tile-plus mono">×${gearChests}</span>
                  <span class="rk-tile-up" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 20 20" fill="none"><path d="M10 2 18 10h-4.5v8h-7v-8H2L10 2Z" fill="#4ade80" stroke="#052e16" stroke-width="1.6"/></svg>
                  </span>
                  <div class="rk-tile-art">${getInventoryIconSVG('gearChest', '#fde047')}</div>
                  <span class="rk-tile-lv">Kiste</span>
                </button>
              `;
            }

            const totalAmethystXp = (inv.amethystSmall || 0) * 10 + (inv.amethystLarge || 0) * 100;

            tilesHtml += gearEntries
              .map((entry) => {
                const it = entry.item;
                const roleInfo = GEAR_ROLE_INFO[it.role] || GEAR_ROLE_INFO.melee;
                const roleLabel = roleInfo.label;
                const enhVal = Number(it.enhanceLevel || 0);
                const mastVal = Number(it.masteryLevel || 0);
                const reqXp = getGearEnhanceXpRequired(enhVal) - Number(it.enhanceXp || 0);
                const showUpArrow = totalAmethystXp >= reqXp;
                // Nur tatsächlich auf einem Helden angelegte Ausrüstung zeigt das Helden-Porträt unten links
                const wearingHero = entry.source === 'equipped' && entry.heroId ? HEROES_LIST.find((h) => h.id === entry.heroId) : null;
                const isSelected = selectedRucksackKey === entry.key;

                return `
                  <button
                    type="button"
                    class="rk-gear-tile is-${it.rarity || 'gold'} ${isSelected ? 'is-selected' : ''}"
                    data-rk-select="${entry.key}"
                    title="${it.name} (+${enhVal} · Lv.${mastVal} · ${it.stat})"
                  >
                    <span class="rk-tile-crest">${renderHeroClassCrestSVG(roleLabel, 18)}</span>
                    <span class="rk-tile-plus mono">+${enhVal}</span>
                    ${
                      showUpArrow
                        ? `<span class="rk-tile-up" aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                              <path d="M10 2 18 10h-4.5v8h-7v-8H2L10 2Z" fill="#4ade80" stroke="#064e3b" stroke-width="1.5" stroke-linejoin="round"/>
                            </svg>
                          </span>`
                        : ''
                    }
                    <div class="rk-tile-art">
                      ${renderRucksackGearArtSVG(it.slot, it.rarity)}
                    </div>
                    ${
                      wearingHero
                        ? `<span class="rk-tile-hero" title="Getragen von ${wearingHero.name}">
                            ${renderHeroPortraitHTML(wearingHero, 'mini')}
                          </span>`
                        : ''
                    }
                    <span class="rk-tile-lv mono">Lv.${mastVal}</span>
                  </button>
                `;
              })
              .join('');

            if (gearEntries.length === 0 && gearChests === 0) {
              tilesHtml = `<div class="rk-empty-filter">Keine Ausrüstung für den aktuellen Filter gefunden.</div>`;
            }

            const activeEntry = gearEntries.find((e) => e.key === selectedRucksackKey) || gearEntries[0];
            if (activeEntry) {
              const it = activeEntry.item;
              const roleInfo = GEAR_ROLE_INFO[it.role] || GEAR_ROLE_INFO.melee;
              const slotDef = GEAR_SLOTS.find((s) => s.key === it.slot);
              const wearingHero = activeEntry.source === 'equipped' && activeEntry.heroId ? HEROES_LIST.find((h) => h.id === activeEntry.heroId) : null;
              dockHtml = `
                <footer class="rk-dock">
                  <div class="rk-dock-info">
                    <div class="rk-dock-title">
                      <span>${it.name.replace(/\s*\([^)]*\)$/, '')}</span>
                      <span class="rk-dock-badge mono">+${it.enhanceLevel || 0} · Lv.${it.masteryLevel || 0}</span>
                    </div>
                    <div class="rk-dock-sub">
                      ${roleInfo.label} · ${slotDef ? slotDef.title : it.slot} · <span class="mono">✊ ${fmtNum(it.bonus)}</span>
                      ${wearingHero ? ` · Angelegt an <strong>${getHeroShortName(wearingHero)}</strong>` : ' · Im Rucksack'}
                    </div>
                  </div>
                  <div class="rk-dock-actions">
                    <button type="button" class="rk-dock-btn primary" data-open-gear-modal="${activeEntry.key}">
                      Details &amp; Aufwerten
                    </button>
                  </div>
                </footer>
              `;
            }
          } else {
            const tabCategoryMap = {
              resources: (it) => it.category === 'resources',
              boosts: (it) => it.id === 'speedup5m' || it.id === 'speedup15m',
              bonus: (it) =>
                it.id === 'teleportItem' ||
                it.id === 'shamanTotem' ||
                it.id === 'pvpPaint' ||
                it.id === 'pvePaint' ||
                it.id === 'vipToken100' ||
                it.id === 'vipToken500',
              other: (it) =>
                it.id === 'amethystSmall' ||
                it.id === 'amethystLarge' ||
                it.id === 'dodoEssence' ||
                it.id === 'bones' ||
                it.id === 'goldenBones' ||
                it.id === 'heroXp' ||
                it.id === 'gearChest'
            };
            const matcher = tabCategoryMap[invFilter] || (() => true);
            const items = INVENTORY_ITEMS.filter(matcher);

            const tileEntries = items.map((item) => ({
              key: `item:${item.id}`,
              kind: 'item',
              item,
              qty: inv[item.id] || 0
            }));

            if (invFilter === 'other') {
              for (const hDef of HEROES_LIST) {
                const hState = state.heroes && state.heroes[hDef.id];
                const shards = (hState && hState.shards) || 0;
                tileEntries.push({
                  key: `shard:${hDef.id}`,
                  kind: 'shard',
                  heroDef: hDef,
                  qty: shards
                });
              }
            }

            if (!selectedRucksackKey || !tileEntries.some((e) => e.key === selectedRucksackKey)) {
              selectedRucksackKey = tileEntries[0] ? tileEntries[0].key : null;
            }

            tilesHtml = tileEntries
              .map((entry) => {
                const isSelected = selectedRucksackKey === entry.key;
                if (entry.kind === 'shard') {
                  const h = entry.heroDef;
                  const rarityCls = h.rarity === 'legendary' ? 'gold' : h.rarity === 'epic' ? 'purple' : 'blue';
                  return `
                    <button
                      type="button"
                      class="rk-gear-tile is-${rarityCls} ${isSelected ? 'is-selected' : ''}"
                      data-rk-select="${entry.key}"
                      title="${h.name}-Splitter (${entry.qty})"
                    >
                      <span class="rk-tile-crest">${renderHeroClassCrestSVG(h.role, 18)}</span>
                      <span class="rk-tile-plus mono">×${fmtNum(entry.qty)}</span>
                      <div class="rk-tile-art rk-shard-portrait">
                        ${renderHeroPortraitHTML(h, 'mini')}
                      </div>
                      <span class="rk-tile-lv">${getHeroShortName(h)}</span>
                    </button>
                  `;
                }

                const it = entry.item;
                const qty = entry.qty;
                const tileTone =
                  it.id === 'amethystSmall'
                    ? 'green'
                    : it.id === 'amethystLarge' || it.id === 'dodoEssence'
                      ? 'purple'
                      : it.id === 'vipToken100' || it.id === 'vipToken500'
                        ? 'gold'
                        : invFilter === 'resources'
                          ? 'gold'
                          : invFilter === 'boosts'
                            ? 'blue'
                            : invFilter === 'bonus'
                              ? 'purple'
                              : 'gold';

                return `
                  <button
                    type="button"
                    class="rk-gear-tile is-${tileTone} ${isSelected ? 'is-selected' : ''} ${qty <= 0 ? 'is-depleted' : ''}"
                    data-rk-select="${entry.key}"
                    title="${it.name} (×${fmtNum(qty)})"
                  >
                    <span class="rk-tile-plus mono">×${fmtNum(qty)}</span>
                    <div class="rk-tile-art rk-item-art">
                      ${getInventoryIconSVG(it.id, it.accent)}
                    </div>
                    <span class="rk-tile-lv">${it.name.split(' ')[0].replace(/-$/, '')}</span>
                  </button>
                `;
              })
              .join('');

            const activeEntry = tileEntries.find((e) => e.key === selectedRucksackKey) || tileEntries[0];
            if (activeEntry) {
              if (activeEntry.kind === 'shard') {
                const h = activeEntry.heroDef;
                dockHtml = `
                  <footer class="rk-dock">
                    <div class="rk-dock-info">
                      <div class="rk-dock-title">
                        <span>${h.name} · Helden-Splitter</span>
                        <span class="rk-dock-badge mono">×${fmtNum(activeEntry.qty)}</span>
                      </div>
                      <div class="rk-dock-sub">Wird zum Freischalten und für den 5-teiligen Stern-Aufstieg von ${getHeroShortName(h)} benötigt.</div>
                    </div>
                    <div class="rk-dock-actions">
                      <button type="button" class="rk-dock-btn primary" data-rk-open-hero="${h.id}">Zum Helden</button>
                    </div>
                  </footer>
                `;
              } else {
                const it = activeEntry.item;
                const qty = activeEntry.qty;
                const canUseMultiple =
                  (it.actionType === 'open_crate' ||
                    it.actionType === 'open_gear_chest' ||
                    it.actionType === 'use_shaman_totem' ||
                    it.actionType === 'use_vip_token') &&
                  qty > 1;
                const alwaysClickable =
                  it.actionType === 'goto_skills' ||
                  it.actionType === 'goto_cave' ||
                  it.actionType === 'goto_heroes' ||
                  it.actionType === 'goto_gear_enhance' ||
                  it.actionType === 'goto_gear_mastery';
                dockHtml = `
                  <footer class="rk-dock">
                    <div class="rk-dock-info">
                      <div class="rk-dock-title">
                        <span>${it.name}</span>
                        <span class="rk-dock-badge mono">×${fmtNum(qty)}</span>
                      </div>
                      <div class="rk-dock-sub">${it.desc}</div>
                    </div>
                    <div class="rk-dock-actions">
                      <button type="button" class="rk-dock-btn primary" data-inv-use="${it.id}" ${qty > 0 || alwaysClickable ? '' : 'disabled'}>
                        Verwenden
                      </button>
                      ${
                        canUseMultiple
                          ? `<button type="button" class="rk-dock-btn secondary" data-inv-use-all="${it.id}">Alle (${Math.min(qty, 10)})</button>`
                          : ''
                      }
                    </div>
                  </footer>
                `;
              }
            }
          }

          const summaryDrawerHtml = rucksackSummaryOpen
            ? `
              <div class="rk-summary-drawer">
                <span>Kisten: <strong class="mono">${gearChests}</strong></span>
                <span>Amethysten: <strong class="mono">${inv.amethystSmall || 0} / ${inv.amethystLarge || 0}</strong></span>
                <span>Dodoeier: <strong class="mono">${inv.dodoEssence || 0}</strong></span>
                <span>Pakete: <strong class="mono">${totalCrates}</strong></span>
                ${gearChests > 0 ? `<button type="button" class="hd-mini-pill-btn is-gold" data-inv-use="gearChest">Kiste öffnen</button>` : ''}
              </div>
            `
            : '';

          const html = `
            <div class="rk-shell">
              <header class="rk-header">
                <div class="rk-header-left">
                  <button type="button" class="hl-back-btn" data-inv-back-village="1" aria-label="Zurück zum Dorf">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                  </button>
                  <h2 class="rk-title">Rucksack</h2>
                </div>
                <button
                  type="button"
                  class="rk-stats-btn ${rucksackSummaryOpen ? 'active' : ''}"
                  data-inv-toggle-summary="1"
                  aria-label="Rucksack-Übersicht"
                  title="Rucksack-Statistik & Schnellaktionen"
                >
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="4" y="12" width="4" height="7" rx="1" fill="currentColor"/>
                    <rect x="10" y="6" width="4" height="13" rx="1" fill="currentColor"/>
                    <rect x="16" y="10" width="4" height="9" rx="1" fill="currentColor"/>
                    <path d="M3 20.5h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                  </svg>
                  ${gearChests > 0 ? `<span class="hl-dot-badge"></span>` : ''}
                </button>
              </header>

              ${summaryDrawerHtml}

              <nav class="rk-top-tabs" role="tablist" aria-label="Rucksack Kategorien">
                ${RUCKSACK_TABS.map(
                  (t) => `
                    <button
                      type="button"
                      role="tab"
                      aria-selected="${invFilter === t.id}"
                      class="rk-tab-btn ${invFilter === t.id ? 'active' : ''}"
                      data-inv-filter="${t.id}"
                    >
                      <span>${t.labelHtml}</span>
                    </button>
                  `
                ).join('')}
              </nav>

              <div class="rk-frame">
                ${filterToolbarHtml}
                <div class="rk-scroll-body">
                  <div class="rk-grid">
                    ${tilesHtml}
                  </div>
                </div>
                ${dockHtml}
              </div>

              ${gearModalState.open ? buildGearSystemModalHTML() : ''}
            </div>
          `;

          setHtmlPreservingScroll(container, html);
        }

        function buildHeroCaveSummonHTML() {
          const inv = state.inventory || {};
          const bones = inv.bones || 0;
          const golden = inv.goldenBones || 0;
          const rawLvl = state.buildings.hero_cave.level;
          if (rawLvl <= 0) {
            return `
              <div class="gate-notice" style="margin-bottom:0;">
                <p class="gate-notice-title">Heldenhöhle noch nicht errichtet</p>
                <p class="gate-notice-desc">Wechsle oben auf „Gebäude &amp; Ausbau“, um die Heldenhöhle zuerst zu errichten.</p>
              </div>
            `;
          }
          const caveLvl = Math.max(1, rawLvl);
          const now = Date.now();
          const freeRem = Math.max(0, Math.ceil(((state.heroCaveFreeAt || 0) - now) / 1000));
          const freeReady = freeRem <= 0;

          let html = `
            <p class="info-line">Opfere Urzeit-Knochen oder Goldene Knochen am Altar der Heldenhöhle (Stufe ${caveLvl}). Du kannst Helden, Helden-Splitter, <strong>Ausrüstungskisten</strong> oder reine Ressourcen-Funde erhalten.</p>
            <div class="stat-box" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div>
                <div class="stat-label">Gratis-Knochenfund (Höhle St. ${caveLvl})</div>
                <div class="stat-value" style="font-size:12.5px;color:${freeReady ? '#4ade80' : 'var(--text-secondary)'};">
                  ${freeReady ? 'Bereit zum Einsammeln (+1 Knochen)' : `Nächster Fund in ${fmtClock(freeRem)}`}
                </div>
              </div>
              <button class="inv-use-btn" data-claim-free-bone="1" ${freeReady ? '' : 'disabled'}>${freeReady ? 'Abholen' : 'Lädt...'}</button>
            </div>

            <div class="summon-banner" style="--banner-accent:rgba(214, 158, 92, 0.55);">
              <div class="summon-head">
                <span class="summon-title">
                  ${getInventoryIconSVG('bones', '#e7e5e4')}
                  <span>Knochen-Beschwörung</span>
                </span>
                <span class="summon-stock">${bones} Knochen</span>
              </div>
              <div class="summon-odds">
                Chancen: <strong>55 % Ressourcen & Ausrüstungskisten</strong> · 33 % Seltener Held · 12 % Epischer Held.
              </div>
              <div class="summon-btn-row">
                <button class="btn-secondary" data-summon-banner="normal" data-summon-count="1" ${bones >= 1 ? '' : 'disabled'}>1× Ziehen (1 Kn.)</button>
                <button class="btn-primary" data-summon-banner="normal" data-summon-count="5" ${bones >= 5 ? '' : 'disabled'}>5× Ziehen (5 Kn.)</button>
              </div>
            </div>

            <div class="summon-banner golden">
              <div class="summon-head">
                <span class="summon-title" style="color:#fef08a;">
                  ${getInventoryIconSVG('goldenBones', '#facc15')}
                  <span>Goldene Beschwörung</span>
                </span>
                <span class="summon-stock" style="color:#facc15;">${golden} Gold</span>
              </div>
              <div class="summon-odds">
                Chancen: <strong>35 % Große Funde</strong> (2× Ausrüstungskisten, Pakete, Boosts) · 40 % Epischer Held · <strong style="color:#fde047;">25 % Legendärer Held</strong>.
              </div>
              <div class="summon-btn-row">
                <button class="btn-secondary" data-summon-banner="golden" data-summon-count="1" ${golden >= 1 ? '' : 'disabled'}>1× Ziehen (1 Gold)</button>
                <button class="btn-primary" data-summon-banner="golden" data-summon-count="5" ${golden >= 5 ? '' : 'disabled'}>5× Ziehen (5 Gold)</button>
              </div>
            </div>
          `;

          if (lastSummonResults && lastSummonResults.length > 0) {
            html += `
              <div class="summon-results-box">
                <div class="summon-head">
                  <span style="font-size:12.5px;font-weight:700;color:#fde68a;">Letzte Ziehung (${lastSummonResults.length}×)</span>
                  <button class="jump-btn" data-clear-summon="1">Ausblenden</button>
                </div>
                <div class="summon-result-grid">
                  ${lastSummonResults
                    .map(
                      (r) => `
                    <div class="pull-card" style="--pull-col:${r.color};">
                      <span class="pull-card-type">${r.typeLabel}</span>
                      <span class="pull-card-title">${r.title}</span>
                      <span class="pull-card-sub">${r.sub}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `;
          }

          return html;
        }

        function getBarracksTrainRenderSignature(troopType) {
          const bLvl = state.buildings[troopType] ? state.buildings[troopType].level : 0;
          const activeJob = getActiveTraining(troopType);
          const tiers = ensureTroopTiers()[troopType] || {};
          const tierSig = [1, 2, 3, 4, 5, 6, 7, 8].map((t) => tiers[t] || 0).join(',');
          const fromTier = getSelectedUpgradeFromTier(troopType, bLvl);
          const slotSig = ['slinger', 'clubman', 'dinorider']
            .map((tk) => {
              const lvl = state.buildings[tk] ? state.buildings[tk].level : 0;
              const job = getActiveTraining(tk);
              return `${tk}:${lvl > 0 ? 1 : 0}:${job ? `${job.mode || 'train'}-${job.count}` : 0}`;
            })
            .join('|');
          return `${troopType}:${bLvl}:${activeJob ? `${activeJob.mode || 'train'}-${activeJob.count}` : 'idle'}:${fromTier}:${tierSig}:${slotSig}`;
        }

        function updateBarracksTrainDOM(bodyEl, troopType, syncSource) {
          if (!bodyEl) return;
          const def = TROOP_DEFS[troopType];
          if (!def) return;
          const bState = state.buildings[troopType];
          const bLvl = bState ? bState.level : 0;
          const count = (state.troops && state.troops[troopType]) || 0;
          const maxTier = getMaxUnlockedTroopTier(bLvl);
          const maxTierUnitPower = getTroopTierUnitPower(troopType, maxTier);
          const totalPowerForType = getTroopTotalPowerForType(troopType);
          const now = Date.now();

          const tabBtn = bodyEl.querySelector('[data-barracks-tab="train"]');
          if (tabBtn) tabBtn.textContent = `Ausbildung (${count})`;

          const statCountEl = bodyEl.querySelector('[data-train-stat-count]');
          if (statCountEl) statCountEl.textContent = `${fmtNum(count)} (${def.role} · Max. St. ${maxTier})`;
          const statPowerEl = bodyEl.querySelector('[data-train-stat-power]');
          if (statPowerEl) {
            statPowerEl.textContent = `${fmtNum(totalPowerForType)} (${maxTierUnitPower} KK/Einh. auf St. ${maxTier})`;
          }

          // Simultan-Übersicht aller 3 Kasernen live aktualisieren
          for (const tk of ['slinger', 'clubman', 'dinorider']) {
            const chipStatus = bodyEl.querySelector(`[data-parallel-status="${tk}"]`);
            if (!chipStatus) continue;
            const tLvl = state.buildings[tk] ? state.buildings[tk].level : 0;
            const job = getActiveTraining(tk);
            if (tLvl <= 0) {
              chipStatus.textContent = 'Nicht gebaut';
            } else if (job) {
              const rem = Math.max(0, (job.endsAt - now) / 1000);
              const prefix = job.mode === 'upgrade' ? `Aufw. ${job.count}×` : `${job.count}×`;
              chipStatus.textContent = `${prefix} · ${fmtClock(rem)}`;
            } else {
              chipStatus.textContent = `St. ${getMaxUnlockedTroopTier(tLvl)} bereit`;
            }
          }

          const activeJob = getActiveTraining(troopType);
          if (activeJob) {
            const total = Math.max(1, (activeJob.endsAt - activeJob.startedAt) / 1000);
            const rem = Math.max(0, (activeJob.endsAt - now) / 1000);
            const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
            const remEl = bodyEl.querySelector('[data-train-active-rem]');
            if (remEl) remEl.textContent = fmtClock(rem);
            const fillEl = bodyEl.querySelector('[data-train-active-fill]');
            if (fillEl) fillEl.style.width = `${pct.toFixed(1)}%`;
            const sapBtn = bodyEl.querySelector(`[data-sapphire-speedup="train:${troopType}"]`);
            if (sapBtn) {
              const sapCost = getSapphireInstantCost(rem);
              sapBtn.disabled = getSapphireBalance() < sapCost;
              const costSpan = sapBtn.querySelector('[data-sap-cost]');
              if (costSpan) costSpan.textContent = String(sapCost);
            }
            return;
          }

          // 1) Ausbildungs-Schieberegler aktualisieren
          const selected = getSelectedTrainingCount(troopType, bLvl);
          const maxBatch = getTroopMaxBatchSize(troopType, bLvl);
          const maxAff = getMaxAffordableTroopCount(troopType, bLvl);
          const cost = getTroopTrainingCost(troopType, selected, bLvl);
          const dur = getTroopTrainingDurationSec(troopType, selected, bLvl);
          const affordable = canAfford(cost);

          const rangeEl = bodyEl.querySelector(`[data-train-range="${troopType}"]`);
          const inputEl = bodyEl.querySelector(`[data-train-input="${troopType}"]`);
          if (rangeEl && syncSource !== 'range') {
            rangeEl.max = String(maxBatch);
            rangeEl.value = String(selected);
          }
          if (inputEl && syncSource !== 'input' && document.activeElement !== inputEl) {
            inputEl.max = String(maxBatch);
            inputEl.value = String(selected);
          }

          const affHintEl = bodyEl.querySelector('[data-train-affordable-hint]');
          if (affHintEl) {
            affHintEl.textContent =
              maxAff > 0 ? `Max. leistbar: ${fmtNum(maxAff)} / ${fmtNum(maxBatch)}` : `Max. Kapazität: ${fmtNum(maxBatch)}`;
          }

          const summaryEl = bodyEl.querySelector('[data-train-summary]');
          if (summaryEl) {
            summaryEl.textContent = `+${fmtNum(selected * maxTierUnitPower)} Kampfkraft (St. ${maxTier}) · Dauer: ${fmtDuration(dur)}`;
          }

          const costTitleEl = bodyEl.querySelector('[data-train-cost-title]');
          if (costTitleEl) {
            costTitleEl.textContent = `Ausbildungskosten für ${fmtNum(selected)}× ${def.name} (St. ${maxTier} · ${fmtDuration(dur)})`;
          }

          for (const [res, amt] of Object.entries(cost)) {
            const have = Math.floor(state.resources[res] || 0);
            const itemEl = bodyEl.querySelector(`[data-train-cost-item="${res}"]`);
            if (itemEl) {
              itemEl.classList.toggle('enough', have >= amt);
              itemEl.classList.toggle('short', have < amt);
            }
            const numsEl = bodyEl.querySelector(`[data-train-cost-nums="${res}"]`);
            if (numsEl) {
              numsEl.textContent = `${fmtNum(have)} / ${fmtNum(amt)}`;
            }
          }

          const affPresetBtn = bodyEl.querySelector('[data-train-preset="affordable"]');
          if (affPresetBtn) {
            affPresetBtn.disabled = maxAff <= 0;
            affPresetBtn.textContent = maxAff > 0 ? `Leistbar (${fmtNum(maxAff)})` : 'Leistbar (0)';
          }

          const ctaBtn = bodyEl.querySelector(`[data-train-troop="${troopType}"]`);
          if (ctaBtn) {
            const enabled = bLvl > 0 && affordable;
            ctaBtn.disabled = !enabled;
            ctaBtn.textContent =
              bLvl <= 0
                ? 'Gebäude zuerst errichten'
                : !affordable
                ? 'Ressourcen fehlen'
                : `${fmtNum(selected)}× ${def.name} (St. ${maxTier}) ausbilden (${fmtDuration(dur)})`;
          }

          // 2) Aufwerten-Schieberegler aktualisieren (Stufe X -> Max. Stufe Y)
          if (maxTier >= 2) {
            const fromTier = getSelectedUpgradeFromTier(troopType, bLvl);
            const tiers = ensureTroopTiers()[troopType] || {};
            const availFrom = Math.max(0, Math.floor(Number(tiers[fromTier] || 0)));
            const maxUpgSlider = getMaxUpgradeSliderCount(troopType, fromTier, bLvl);
            const selectedUpg = getSelectedUpgradeCount(troopType, fromTier, bLvl);
            const maxAffUpg = getMaxAffordableUpgradeCount(troopType, fromTier, bLvl);
            const upgCost = getTroopUpgradeCost(troopType, fromTier, maxTier, selectedUpg, bLvl);
            const upgDur = getTroopUpgradeDurationSec(troopType, fromTier, maxTier, selectedUpg, bLvl);
            const upgAffordable = availFrom > 0 && maxUpgSlider > 0 && canAfford(upgCost);
            const powerGainPerUnit = Math.max(
              1,
              getTroopTierUnitPower(troopType, maxTier) - getTroopTierUnitPower(troopType, fromTier)
            );

            const upgRangeEl = bodyEl.querySelector(`[data-upgrade-range="${troopType}"]`);
            const upgInputEl = bodyEl.querySelector(`[data-upgrade-input="${troopType}"]`);
            if (upgRangeEl && syncSource !== 'upgrade-range') {
              upgRangeEl.max = String(Math.max(1, maxUpgSlider));
              upgRangeEl.value = String(selectedUpg);
              upgRangeEl.disabled = maxUpgSlider <= 0;
            }
            if (
              upgInputEl &&
              syncSource !== 'upgrade-input' &&
              document.activeElement !== upgInputEl
            ) {
              upgInputEl.max = String(Math.max(1, maxUpgSlider));
              upgInputEl.value = String(selectedUpg);
              upgInputEl.disabled = maxUpgSlider <= 0;
            }

            const upgHintEl = bodyEl.querySelector('[data-upgrade-limit-hint]');
            if (upgHintEl) {
              upgHintEl.textContent =
                availFrom > 0
                  ? `Vorhanden: ${fmtNum(availFrom)}× St. ${fromTier} · Max. pro Schub: ${fmtNum(maxUpgSlider)}×`
                  : `Keine Soldaten auf St. ${fromTier} vorhanden`;
            }

            const upgSummaryEl = bodyEl.querySelector('[data-upgrade-summary]');
            if (upgSummaryEl) {
              upgSummaryEl.textContent = `St. ${fromTier} → Max. St. ${maxTier} · +${fmtNum(selectedUpg * powerGainPerUnit)} Kampfkraft (+${powerGainPerUnit}/Einh.) · Dauer: ${fmtDuration(upgDur)}`;
            }

            for (const [res, amt] of Object.entries(upgCost)) {
              const have = Math.floor(state.resources[res] || 0);
              const itemEl = bodyEl.querySelector(`[data-upgrade-cost-item="${res}"]`);
              if (itemEl) {
                itemEl.classList.toggle('enough', have >= amt);
                itemEl.classList.toggle('short', have < amt);
              }
              const numsEl = bodyEl.querySelector(`[data-upgrade-cost-nums="${res}"]`);
              if (numsEl) {
                numsEl.textContent = `${fmtNum(have)} / ${fmtNum(amt)}`;
              }
            }

            const upgAffBtn = bodyEl.querySelector('[data-upgrade-preset="affordable"]');
            if (upgAffBtn) {
              upgAffBtn.disabled = maxAffUpg <= 0;
              upgAffBtn.textContent = maxAffUpg > 0 ? `Leistbar (${fmtNum(maxAffUpg)})` : 'Leistbar (0)';
            }

            const upgCtaBtn = bodyEl.querySelector(`[data-upgrade-troop="${troopType}"]`);
            if (upgCtaBtn) {
              upgCtaBtn.disabled = !upgAffordable;
              upgCtaBtn.textContent =
                availFrom <= 0
                  ? `Keine St. ${fromTier} ${def.name} zum Aufwerten`
                  : !canAfford(upgCost)
                  ? 'Ressourcen für Aufwertung fehlen'
                  : `${fmtNum(selectedUpg)}× St. ${fromTier} → St. ${maxTier} aufwerten (${fmtDuration(upgDur)})`;
            }
          }
        }

        function buildBarracksTrainHTML(troopType) {
          const def = TROOP_DEFS[troopType];
          const bState = state.buildings[troopType];
          const count = (state.troops && state.troops[troopType]) || 0;
          const bLvl = bState ? bState.level : 0;
          const maxTier = getMaxUnlockedTroopTier(bLvl);
          const maxTierMeta = TROOP_TIER_MAP[maxTier];
          const maxTierUnitPower = getTroopTierUnitPower(troopType, maxTier);
          const totalPowerForType = getTroopTotalPowerForType(troopType);
          const tiers = ensureTroopTiers()[troopType] || {};

          const baseBatch = getTroopBatchSize(troopType, bLvl);
          const maxBatch = getTroopMaxBatchSize(troopType, bLvl);
          const selected = getSelectedTrainingCount(troopType, bLvl);
          const maxAff = getMaxAffordableTroopCount(troopType, bLvl);
          const cost = getTroopTrainingCost(troopType, selected, bLvl);
          const dur = getTroopTrainingDurationSec(troopType, selected, bLvl);
          const now = Date.now();
          const activeJob = getActiveTraining(troopType);
          const activeTotalCount = getAllActiveTrainings().length;

          const parallelCards = ['slinger', 'clubman', 'dinorider']
            .map((tk) => {
              const tDef = TROOP_DEFS[tk];
              const tLvl = state.buildings[tk] ? state.buildings[tk].level : 0;
              const job = getActiveTraining(tk);
              const isCurrent = tk === troopType;
              let statusText = `St. ${getMaxUnlockedTroopTier(tLvl)} bereit`;
              let stateClass = 'is-idle';
              if (tLvl <= 0) {
                statusText = 'Nicht gebaut';
                stateClass = 'is-locked';
              } else if (job) {
                const rem = Math.max(0, (job.endsAt - now) / 1000);
                const prefix = job.mode === 'upgrade' ? `Aufw. ${job.count}×` : `${job.count}×`;
                statusText = `${prefix} · ${fmtClock(rem)}`;
                stateClass = 'is-running';
              }
              return `
                <button type="button" class="barracks-parallel-chip ${stateClass} ${isCurrent ? 'is-current' : ''}" data-switch-barracks="${tk}">
                  <span class="barracks-parallel-name">${tDef.name}</span>
                  <span class="barracks-parallel-status mono" data-parallel-status="${tk}">${statusText}</span>
                </button>
              `;
            })
            .join('');

          // 8 Stärke-Kategorien (Stufe 1 bis Stufe 8 je nach Lager-Stufe)
          const tierCardsHtml = TROOP_TIER_DEFS.map((tDef) => {
            const tCount = Math.max(0, Math.floor(Number(tiers[tDef.tier] || 0)));
            const tPower = getTroopTierUnitPower(troopType, tDef.tier);
            const isUnlocked = bLvl >= tDef.reqBuildingLevel;
            const isMaxCurrent = bLvl > 0 && tDef.tier === maxTier;
            const canUpgradeThis = isUnlocked && tDef.tier < maxTier && tCount > 0;
            return `
              <div class="barracks-tier-card ${isUnlocked ? 'is-unlocked' : 'is-locked'} ${isMaxCurrent ? 'is-max-tier' : ''} ${tCount > 0 ? 'has-troops' : ''}" style="--tier-col:${tDef.color};">
                <div class="barracks-tier-top">
                  <span class="barracks-tier-badge mono" style="color:${tDef.color};border-color:${tDef.color}55;">St. ${tDef.tier} · Kat. ${tDef.roman}</span>
                  <span class="barracks-tier-power mono">${tPower} KK</span>
                </div>
                <div class="barracks-tier-title">${tDef.title}</div>
                <div class="barracks-tier-bottom">
                  <strong class="barracks-tier-count mono">${fmtNum(tCount)}×</strong>
                  <span class="barracks-tier-status">${
                    isMaxCurrent
                      ? 'Aktuelle Max.-Stufe'
                      : isUnlocked
                      ? canUpgradeThis
                        ? 'Aufwertbar ↑'
                        : 'Freigeschaltet'
                      : `Ab Lager St. ${tDef.reqBuildingLevel}`
                  }</span>
                </div>
              </div>
            `;
          }).join('');

          // Aufwerten-Sektion (niedrigere Soldaten -> aktuelle Maximalstufe, mit Regler & Batch-Limit)
          const fromTier = getSelectedUpgradeFromTier(troopType, bLvl);
          const availFrom = Math.max(0, Math.floor(Number(tiers[fromTier] || 0)));
          const maxUpgSlider = getMaxUpgradeSliderCount(troopType, fromTier, bLvl);
          const selectedUpg = getSelectedUpgradeCount(troopType, fromTier, bLvl);
          const maxAffUpg = getMaxAffordableUpgradeCount(troopType, fromTier, bLvl);
          const upgCost = getTroopUpgradeCost(troopType, fromTier, Math.max(2, maxTier), selectedUpg, bLvl);
          const upgDur = getTroopUpgradeDurationSec(troopType, fromTier, Math.max(2, maxTier), selectedUpg, bLvl);
          const powerGainPerUnit = Math.max(
            1,
            getTroopTierUnitPower(troopType, Math.max(2, maxTier)) - getTroopTierUnitPower(troopType, fromTier)
          );
          const halfUpg = Math.max(1, Math.ceil(maxUpgSlider * 0.5));

          let upgradeSectionHtml = '';
          if (maxTier <= 1) {
            const st1Count = Math.max(0, Math.floor(Number(tiers[1] || 0)));
            upgradeSectionHtml = `
              <div class="barracks-upgrade-card is-locked-preview">
                <div class="barracks-qty-head">
                  <span class="barracks-qty-title">Soldaten aufwerten (Stufe 1 → Max. Stufe)</span>
                  <span class="barracks-qty-hint mono">Freischaltung ab Lager Stufe 2</span>
                </div>
                <p class="info-line" style="margin:4px 0 8px; font-size:11.5px;">
                  Du besitzt aktuell <strong>${fmtNum(st1Count)}× Stufe-1-${def.name}</strong>. Baue dieses Lager auf <strong>Stufe 2 bis 8</strong> aus, um deine niedrigeren Soldaten per Schieberegler schubweise auf die jeweils verfügbare Maximalstufe aufzuwerten!
                </p>
              </div>
            `;
          } else {
            const lowerTierPills = TROOP_TIER_DEFS.filter((t) => t.tier < maxTier)
              .map((t) => {
                const c = Math.max(0, Math.floor(Number(tiers[t.tier] || 0)));
                const active = t.tier === fromTier;
                return `
                  <button
                    type="button"
                    class="barracks-upgrade-tier-pill ${active ? 'active' : ''} ${c > 0 ? 'has-stock' : ''}"
                    data-upgrade-from-tier="${t.tier}"
                    data-upgrade-troop-target="${troopType}"
                  >
                    <span>St. ${t.tier} (${t.roman})</span>
                    <strong class="mono">${fmtNum(c)}×</strong>
                  </button>
                `;
              })
              .join('');

            const upgAffordable = availFrom > 0 && maxUpgSlider > 0 && canAfford(upgCost);
            const upgBtnLabel =
              availFrom <= 0
                ? `Keine St. ${fromTier} ${def.name} zum Aufwerten`
                : !canAfford(upgCost)
                ? 'Ressourcen für Aufwertung fehlen'
                : `${fmtNum(selectedUpg)}× St. ${fromTier} → St. ${maxTier} aufwerten (${fmtDuration(upgDur)})`;

            upgradeSectionHtml = `
              <div class="barracks-upgrade-card">
                <div class="barracks-qty-head">
                  <span class="barracks-qty-title">Soldaten aufwerten (St. ${fromTier} → Max. St. ${maxTier} · Kat. ${maxTierMeta.roman})</span>
                  <span class="barracks-qty-hint mono" data-upgrade-limit-hint>${
                    availFrom > 0
                      ? `Vorhanden: ${fmtNum(availFrom)}× St. ${fromTier} · Max. pro Schub: ${fmtNum(maxUpgSlider)}×`
                      : `Keine Soldaten auf St. ${fromTier} vorhanden`
                  }</span>
                </div>
                <p class="info-line" style="margin:2px 0 8px; font-size:11.5px;">
                  Aufwertungen bringen niedrigere Soldaten immer direkt auf deine verfügbare Maximalstufe (<strong>Stufe ${maxTier} · ${maxTierMeta.title}</strong>). Pro Durchgang kann nur ein Teil-Kontingent aufgewertet werden.
                </p>
                <div class="barracks-upgrade-tier-selector" role="group" aria-label="Niedrigere Soldatenstufe zum Aufwerten wählen">
                  ${lowerTierPills}
                </div>
                <div class="barracks-qty-controls">
                  <input
                    type="range"
                    class="barracks-qty-slider"
                    data-upgrade-range="${troopType}"
                    min="1"
                    max="${Math.max(1, maxUpgSlider)}"
                    step="1"
                    value="${selectedUpg}"
                    aria-label="Anzahl ${def.name} zum Aufwerten"
                    ${maxUpgSlider <= 0 ? 'disabled' : ''}
                  />
                  <input
                    type="number"
                    class="barracks-qty-input mono"
                    data-upgrade-input="${troopType}"
                    min="1"
                    max="${Math.max(1, maxUpgSlider)}"
                    step="1"
                    inputmode="numeric"
                    value="${selectedUpg}"
                    aria-label="Menge ${def.name} zum Aufwerten eingeben"
                    ${maxUpgSlider <= 0 ? 'disabled' : ''}
                  />
                </div>
                <div class="barracks-qty-presets">
                  <button type="button" class="barracks-preset-btn" data-upgrade-preset="one" data-upgrade-troop-target="${troopType}" ${maxUpgSlider <= 0 ? 'disabled' : ''}>1×</button>
                  <button type="button" class="barracks-preset-btn" data-upgrade-preset="half" data-upgrade-troop-target="${troopType}" ${maxUpgSlider <= 0 ? 'disabled' : ''}>50% (${fmtNum(halfUpg)})</button>
                  <button type="button" class="barracks-preset-btn" data-upgrade-preset="affordable" data-upgrade-troop-target="${troopType}" ${maxUpgSlider <= 0 || maxAffUpg <= 0 ? 'disabled' : ''}>${
                    maxAffUpg > 0 ? `Leistbar (${fmtNum(maxAffUpg)})` : 'Leistbar (0)'
                  }</button>
                  <button type="button" class="barracks-preset-btn" data-upgrade-preset="max" data-upgrade-troop-target="${troopType}" ${maxUpgSlider <= 0 ? 'disabled' : ''}>Max. Schub (${fmtNum(maxUpgSlider)})</button>
                </div>
                <div class="barracks-qty-summary" data-upgrade-summary>
                  St. ${fromTier} → Max. St. ${maxTier} · +${fmtNum(selectedUpg * powerGainPerUnit)} Kampfkraft (+${powerGainPerUnit}/Einh.) · Dauer: ${fmtDuration(upgDur)}
                </div>
                <div class="cost-grid" style="margin-top:8px;">
                  ${Object.entries(upgCost)
                    .map(([res, amt]) => {
                      const have = Math.floor(state.resources[res] || 0);
                      return `
                        <div class="cost-item ${have >= amt ? 'enough' : 'short'}" data-upgrade-cost-item="${res}">
                          <span>${RESOURCE_LABELS[res]}</span>
                          <span class="cost-nums" data-upgrade-cost-nums="${res}">${fmtNum(have)} / ${fmtNum(amt)}</span>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
                <button class="btn-primary barracks-upgrade-cta" style="margin-top:10px;" data-upgrade-troop="${troopType}" ${upgAffordable ? '' : 'disabled'}>${upgBtnLabel}</button>
              </div>
            `;
          }

          let html = `
            <div data-barracks-train-root="${troopType}">
              <p class="info-line">${BUILDINGS[troopType].desc}</p>
              <div class="barracks-parallel-wrap">
                <div class="barracks-parallel-head">
                  <span class="sheet-section-title" style="margin:0;">Simultan-Ausbildung (${activeTotalCount} / 3 Kasernen aktiv)</span>
                  <span class="barracks-parallel-hint">Antippen zum Wechseln</span>
                </div>
                <div class="barracks-parallel-grid">${parallelCards}</div>
              </div>
              <div class="stat-grid">
                <div class="stat-box">
                  <div class="stat-label">Ausgebildete ${def.name}</div>
                  <div class="stat-value" data-train-stat-count>${fmtNum(count)} (${def.role} · Max. St. ${maxTier})</div>
                </div>
                <div class="stat-box">
                  <div class="stat-label">Gesamte Kampfkraft</div>
                  <div class="stat-value" style="color:#fbbf24;" data-train-stat-power>${fmtNum(totalPowerForType)} (${maxTierUnitPower} KK/Einh. auf St. ${maxTier})</div>
                </div>
              </div>

              <div class="barracks-tiers-section">
                <div class="barracks-tiers-head">
                  <span class="sheet-section-title" style="margin:0;">8 Soldaten-Stärke-Kategorien (Lager St. ${bLvl} → Max. Soldaten St. ${maxTier})</span>
                  <span class="barracks-tiers-sub mono">Kat. I – VIII</span>
                </div>
                <div class="barracks-tiers-grid">${tierCardsHtml}</div>
              </div>
          `;

          if (activeJob) {
            const total = Math.max(1, (activeJob.endsAt - activeJob.startedAt) / 1000);
            const rem = Math.max(0, (activeJob.endsAt - now) / 1000);
            const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
            const sapCost = getSapphireInstantCost(rem);
            const canSap = getSapphireBalance() >= sapCost;
            const jobTitle =
              activeJob.mode === 'upgrade'
                ? `Aufwertung (${fmtNum(activeJob.count)}× ${def.name}: St. ${activeJob.fromTier || 1} → St. ${activeJob.toTier || maxTier}) läuft...`
                : `Ausbildung (${fmtNum(activeJob.count)}× ${def.name} · St. ${activeJob.toTier || maxTier}) läuft...`;
            html += `
              <div class="barracks-active-card">
                <div class="queue-title"><span>${jobTitle}</span><span class="mono" data-train-active-rem>${fmtClock(rem)}</span></div>
                <div class="prog-bar"><div class="prog-fill" data-train-active-fill style="width:${pct.toFixed(1)}%"></div></div>
                <button type="button" class="sapphire-speedup-btn" data-sapphire-speedup="train:${troopType}" ${canSap ? '' : 'disabled'}>
                  ${SAPPHIRE_ICON_SVG}
                  <span>Mit <strong class="mono" data-sap-cost>${sapCost}</strong> Saphiren sofort abschließen</span>
                </button>
                <p class="info-line" style="font-size:11.5px; color:var(--text-muted); margin-top:8px;">
                  Wechsle oben auf eine andere Kaserne, um gleichzeitig weitere Truppentypen auszubilden oder aufzuwerten.
                </p>
              </div>
            `;
          } else {
            const affordable = canAfford(cost);
            const enabled = bLvl > 0 && affordable;
            const btnLabel =
              bLvl <= 0
                ? 'Gebäude zuerst errichten'
                : !affordable
                ? 'Ressourcen fehlen'
                : `${fmtNum(selected)}× ${def.name} (St. ${maxTier}) ausbilden (${fmtDuration(dur)})`;

            const doubleBatch = Math.min(maxBatch, baseBatch * 2);

            html += `
              ${upgradeSectionHtml}
              <div class="barracks-qty-card">
                <div class="barracks-qty-head">
                  <span class="barracks-qty-title">Neue ${def.name} ausbilden (${maxTierMeta.shortName} · ${maxTierMeta.title})</span>
                  <span class="barracks-qty-hint" data-train-affordable-hint>${
                    maxAff > 0 ? `Max. leistbar: ${fmtNum(maxAff)} / ${fmtNum(maxBatch)}` : `Max. Kapazität: ${fmtNum(maxBatch)}`
                  }</span>
                </div>
                <div class="barracks-qty-controls">
                  <input
                    type="range"
                    class="barracks-qty-slider"
                    data-train-range="${troopType}"
                    min="1"
                    max="${maxBatch}"
                    step="1"
                    value="${selected}"
                    aria-label="Anzahl ${def.name} für die Ausbildung"
                    ${bLvl <= 0 ? 'disabled' : ''}
                  />
                  <input
                    type="number"
                    class="barracks-qty-input mono"
                    data-train-input="${troopType}"
                    min="1"
                    max="${maxBatch}"
                    step="1"
                    inputmode="numeric"
                    value="${selected}"
                    aria-label="Menge ${def.name} eingeben"
                    ${bLvl <= 0 ? 'disabled' : ''}
                  />
                </div>
                <div class="barracks-qty-presets">
                  <button type="button" class="barracks-preset-btn" data-train-preset="base" data-train-troop-target="${troopType}" ${bLvl <= 0 ? 'disabled' : ''}>Standard (${fmtNum(baseBatch)})</button>
                  <button type="button" class="barracks-preset-btn" data-train-preset="double" data-train-troop-target="${troopType}" ${bLvl <= 0 ? 'disabled' : ''}>2× (${fmtNum(doubleBatch)})</button>
                  <button type="button" class="barracks-preset-btn" data-train-preset="affordable" data-train-troop-target="${troopType}" ${bLvl <= 0 || maxAff <= 0 ? 'disabled' : ''}>${
                    maxAff > 0 ? `Leistbar (${fmtNum(maxAff)})` : 'Leistbar (0)'
                  }</button>
                  <button type="button" class="barracks-preset-btn" data-train-preset="max" data-train-troop-target="${troopType}" ${bLvl <= 0 ? 'disabled' : ''}>Max (${fmtNum(maxBatch)})</button>
                </div>
                <div class="barracks-qty-summary" data-train-summary>+${fmtNum(selected * maxTierUnitPower)} Kampfkraft (St. ${maxTier}) · Dauer: ${fmtDuration(dur)}</div>
              </div>
              <div>
                <p class="sheet-section-title" data-train-cost-title>Ausbildungskosten für ${fmtNum(selected)}× ${def.name} (St. ${maxTier} · ${fmtDuration(dur)})</p>
                <div class="cost-grid">
                  ${Object.entries(cost)
                    .map(([res, amt]) => {
                      const have = Math.floor(state.resources[res] || 0);
                      return `
                        <div class="cost-item ${have >= amt ? 'enough' : 'short'}" data-train-cost-item="${res}">
                          <span>${RESOURCE_LABELS[res]}</span>
                          <span class="cost-nums" data-train-cost-nums="${res}">${fmtNum(have)} / ${fmtNum(amt)}</span>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
              <button class="btn-primary" data-train-troop="${troopType}" ${enabled ? '' : 'disabled'}>${btnLabel}</button>
            `;
          }

          html += `</div>`;
          return html;
        }

        function buildInfirmaryUnitSvg(troopKey) {
          if (troopKey === 'dinorider') {
            return `
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 17c1-4 4-6 8-6 2.5 0 4.5-1.5 5.5-4 1.2 1 1.5 2.5 1 4-.8 2.2-2.5 3.5-2.5 6" />
                <path d="M8 17v3M14 17v3M11 7.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
                <path d="M9.5 11 11 8.5l2.5 1.5" />
              </svg>
            `;
          }
          if (troopKey === 'clubman') {
            return `
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="10" cy="6.5" r="2.2" />
                <path d="M6.5 19v-5.5a3.5 3.5 0 0 1 7 0V19" />
                <path d="M16 14 19.2 6.5c.4-.9 1.6-.6 1.5.4l-.8 7.5-3.9-.4Z" />
              </svg>
            `;
          }
          return `
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="10" cy="6.5" r="2.2" />
              <path d="M6.5 19v-5.5a3.5 3.5 0 0 1 7 0V19" />
              <path d="M13.5 11.5c2.2-1 4-2.5 5-4.5" />
              <circle cx="19" cy="6.5" r="1.4" />
            </svg>
          `;
        }

        function buildInfirmaryHealingSlots(troops, totalCount) {
          const safeTotal = Math.max(1, totalCount || 0);
          const maxSlots = Math.min(6, safeTotal);
          const entries = [
            { key: 'slinger', label: 'Schleuderer', count: Math.max(0, Math.floor(Number(troops?.slinger || 0))) },
            { key: 'clubman', label: 'Keulenkämpfer', count: Math.max(0, Math.floor(Number(troops?.clubman || 0))) },
            { key: 'dinorider', label: 'Dino-Reiter', count: Math.max(0, Math.floor(Number(troops?.dinorider || 0))) }
          ].filter((e) => e.count > 0);
          if (entries.length === 0) {
            return [{ key: 'clubman', label: 'Krieger' }];
          }
          const slots = [];
          for (const e of entries) {
            if (slots.length < maxSlots) slots.push({ key: e.key, label: e.label });
          }
          let cursor = 0;
          const weighted = [];
          for (const e of entries) {
            const share = Math.max(1, Math.round((e.count / safeTotal) * maxSlots));
            for (let i = 0; i < share; i++) weighted.push({ key: e.key, label: e.label });
          }
          while (slots.length < maxSlots && weighted.length > 0) {
            slots.push(weighted[cursor % weighted.length]);
            cursor++;
          }
          return slots.slice(0, maxSlots);
        }

        function getInfirmaryHealingStageText(pct, isVolcano) {
          if (pct < 35) {
            return isVolcano
              ? 'Phase 1/3 · Vulkanasche reinigen & Verbrennungen kühlen'
              : 'Phase 1/3 · Wunden reinigen & verbinden';
          }
          if (pct < 75) {
            return isVolcano
              ? 'Phase 2/3 · Heilsud & Basaltkräuter regenerieren die Truppe'
              : 'Phase 2/3 · Kräutersud & Ruhe wirken';
          }
          return 'Phase 3/3 · Kraft & Kampfbereitschaft wiederherstellen';
        }

        function getInfirmaryHealRenderSignature() {
          const bState = state.buildings.infirmary;
          const lvl = bState ? bState.level : 0;
          const inj = state.injuredTroops || { slinger: 0, clubman: 0, dinorider: 0 };
          const vinj = state.volcanoInjuredTroops || { slinger: 0, clubman: 0, dinorider: 0 };
          const ah = state.activeHealing;
          const ahSig = ah
            ? `on:${ah.createdAt || ah.startedAt}:${ah.totalCount}:${ah.volcanoCount || 0}:${ah.troops?.slinger || 0}:${ah.troops?.clubman || 0}:${ah.troops?.dinorider || 0}`
            : 'off';
          const canAffordSig = ah ? 'n' : canAfford(getHealingCostAndDuration().cost) ? 'y' : 'n';
          return `inf:${lvl}:${bState?.workers || 0}:${inj.slinger || 0}:${inj.clubman || 0}:${inj.dinorider || 0}:${vinj.slinger || 0}:${vinj.clubman || 0}:${vinj.dinorider || 0}:${ahSig}:${canAffordSig}`;
        }

        function updateInfirmaryHealDOM(bodyEl) {
          if (!bodyEl || !state.activeHealing) return;
          const now = Date.now();
          const ah = state.activeHealing;
          const total = Math.max(1, (ah.endsAt - ah.startedAt) / 1000);
          const rem = Math.max(0, (ah.endsAt - now) / 1000);
          const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
          const isVolcano = (ah.volcanoCount || 0) > 0;
          const recoveredSoFar = Math.min(ah.totalCount || 0, Math.floor((pct / 100) * (ah.totalCount || 0)));

          const clockEl = bodyEl.querySelector('[data-heal-clock]');
          if (clockEl) clockEl.textContent = fmtClock(rem);

          const pctEl = bodyEl.querySelector('[data-heal-pct]');
          if (pctEl) pctEl.textContent = `${Math.round(pct)} %`;

          const fillEl = bodyEl.querySelector('[data-heal-prog-fill]');
          if (fillEl) fillEl.style.width = `${pct.toFixed(1)}%`;

          const stageTextEl = bodyEl.querySelector('[data-heal-stage-text]');
          if (stageTextEl) stageTextEl.textContent = getInfirmaryHealingStageText(pct, isVolcano);

          const recEl = bodyEl.querySelector('[data-heal-recovered]');
          if (recEl) {
            recEl.textContent = `${recoveredSoFar} / ${ah.totalCount || 0} genesen`;
          }

          const unitNodes = bodyEl.querySelectorAll('[data-heal-unit-idx]');
          const slotCount = Math.max(1, unitNodes.length);
          unitNodes.forEach((node) => {
            const idx = Number(node.getAttribute('data-heal-unit-idx') || 0);
            const startPct = (idx / slotCount) * 100;
            const endPct = ((idx + 1) / slotCount) * 100;
            node.classList.remove('is-wounded', 'is-healing', 'is-recovered');
            if (pct >= endPct) {
              node.classList.add('is-recovered');
            } else if (pct >= startPct) {
              node.classList.add('is-healing');
            } else {
              node.classList.add('is-wounded');
            }
          });

          // Kräutermedizin-Buttons live aktualisieren
          const herbal = getHerbalMedicineOptions(ah);
          const herbalMetaEl = bodyEl.querySelector('[data-herbal-meta]');
          if (herbalMetaEl) {
            const used = ah.herbalUsedCount || 0;
            herbalMetaEl.textContent =
              used > 0
                ? `−25 % sofort (−${fmtDuration(herbal.cutSec)}) · ${used}× angewendet`
                : `−25 % sofort (−${fmtDuration(herbal.cutSec)})`;
          }
          for (const opt of herbal.options) {
            const btn = bodyEl.querySelector(`[data-herbal-heal="${opt.id}"]`);
            if (btn) {
              btn.disabled = !opt.canAfford;
              btn.classList.toggle('is-affordable', opt.canAfford);
              btn.classList.toggle('is-short', !opt.canAfford);
            }
            const stockEl = bodyEl.querySelector(`[data-herbal-stock="${opt.id}"]`);
            if (stockEl) {
              stockEl.textContent = `${fmtNum(opt.have)} / ${fmtNum(opt.cost)}`;
            }
          }

          const freeWrap = bodyEl.querySelector('[data-heal-free-wrap]');
          if (freeWrap) {
            freeWrap.style.display = rem <= getFreeFinishSec() ? 'block' : 'none';
          }
          const sapHealWrap = bodyEl.querySelector('[data-heal-sapphire-wrap]');
          if (sapHealWrap) {
            sapHealWrap.style.display = rem > getFreeFinishSec() ? 'block' : 'none';
            const sapBtn = sapHealWrap.querySelector('[data-sapphire-speedup="heal"]');
            if (sapBtn) {
              const sapCost = getSapphireInstantCost(rem);
              sapBtn.disabled = getSapphireBalance() < sapCost;
              const costSpan = sapBtn.querySelector('[data-sap-cost]');
              if (costSpan) costSpan.textContent = String(sapCost);
            }
          }
        }

        function buildInfirmaryHTML() {
          const bState = state.buildings.infirmary;
          const lvl = bState ? bState.level : 0;
          if (lvl <= 0) {
            return `
              <div class="gate-notice" style="margin-bottom:0;">
                <p class="gate-notice-title">Krankenzelt noch nicht errichtet</p>
                <p class="gate-notice-desc">Wechsle oben auf „Gebäude &amp; Ausbau“, um das Krankenzelt zu errichten und verletzte Einheiten vor dem Tod zu bewahren.</p>
              </div>
            `;
          }
          const now = Date.now();
          const cap = getInfirmaryCapacity(lvl);
          const injured = state.injuredTroops || { slinger: 0, clubman: 0, dinorider: 0 };
          const volcanoWaiting = getTotalVolcanoInjuredTroops();
          const plan = getHealingCostAndDuration();
          const healingCnt = state.activeHealing ? state.activeHealing.totalCount || 0 : 0;
          const usedBeds = plan.total + healingCnt;
          const speedBonusPct = Math.round((lvl - 1) * 10 + (bState.workers || 0) * 15);

          let html = `
            <p class="info-line">Verletzte Einheiten aus Vulkan-Kämpfen, Dinojagden und Gefechten werden im Krankenzelt versorgt. Starte die Heilung, um deine Krieger wieder kampfbereit zu machen.</p>
            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-label">Belegte Betten</div>
                <div class="stat-value mono" style="color:${usedBeds >= cap ? '#f87171' : usedBeds > 0 ? '#fbbf24' : '#4ade80'};">${usedBeds} / ${cap}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Heiltempo-Bonus</div>
                <div class="stat-value mono" style="color:#4ade80;">+${speedBonusPct} % (${bState.workers || 0} Heiler)</div>
              </div>
            </div>
          `;

          if (state.activeHealing) {
            const ah = state.activeHealing;
            const total = Math.max(1, (ah.endsAt - ah.startedAt) / 1000);
            const rem = Math.max(0, (ah.endsAt - now) / 1000);
            const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
            const isVolcanoHeal = (ah.volcanoCount || 0) > 0;
            const recoveredSoFar = Math.min(ah.totalCount || 0, Math.floor((pct / 100) * (ah.totalCount || 0)));
            const slots = buildInfirmaryHealingSlots(ah.troops, ah.totalCount || 1);
            const slotCount = Math.max(1, slots.length);

            html += `
              <section class="inf-heal-stage ${isVolcanoHeal ? 'is-volcano' : ''}" data-infirmary-heal-stage="1" aria-label="Visueller Heilungsprozess">
                <div class="inf-heal-head">
                  <div class="inf-heal-title-group">
                    <span class="inf-heal-title">${isVolcanoHeal ? 'Vulkan-Lazarett · Heilung läuft' : 'Heilungsprozess aktiv'}</span>
                    <span class="inf-heal-sub">
                      <span class="mono" data-heal-recovered="1">${recoveredSoFar} / ${ah.totalCount || 0} genesen</span>
                      ${isVolcanoHeal ? `<span aria-hidden="true">·</span><span class="inf-heal-volc-note">davon ${ah.volcanoCount} aus dem Vulkan-Kampf</span>` : ''}
                    </span>
                  </div>
                  <div class="inf-heal-timer-col">
                    <span class="inf-heal-clock mono" data-heal-clock="1">${fmtClock(rem)}</span>
                    <span class="inf-heal-pct mono" data-heal-pct="1">${Math.round(pct)} %</span>
                  </div>
                </div>

                <div class="inf-heal-canvas" aria-hidden="true">
                  <div class="inf-heal-wave"></div>
                  <div class="inf-heal-cauldron">
                    <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
                      <ellipse cx="18" cy="14" rx="10" ry="3.2" fill="#4ade80" fill-opacity="0.35" stroke="#4ade80" stroke-width="1.4" />
                      <path d="M8 14c0 7.5 3.6 12.5 10 12.5S28 21.5 28 14" fill="#1c1917" stroke="#a8a29e" stroke-width="1.6" />
                      <path d="M11 28.5 9.5 32M25 28.5 26.5 32" stroke="#78716c" stroke-width="1.8" stroke-linecap="round" />
                      <path d="M14 29.5c1.6-1.4 2.6-2 4-2s2.4.6 4 2" stroke="#f97316" stroke-width="1.6" stroke-linecap="round" />
                    </svg>
                    <span class="inf-heal-spark s1">+</span>
                    <span class="inf-heal-spark s2">+</span>
                    <span class="inf-heal-spark s3">+</span>
                    <span class="inf-heal-spark s4">+</span>
                  </div>

                  ${
                    isVolcanoHeal
                      ? `
                        <div class="inf-heal-ash-layer">
                          <span class="inf-ash-mote a1"></span>
                          <span class="inf-ash-mote a2"></span>
                          <span class="inf-ash-mote a3"></span>
                          <span class="inf-ash-mote a4"></span>
                        </div>
                      `
                      : ''
                  }

                  <div class="inf-heal-cots">
                    ${slots
                      .map((slot, idx) => {
                        const startPct = (idx / slotCount) * 100;
                        const endPct = ((idx + 1) / slotCount) * 100;
                        const cls = pct >= endPct ? 'is-recovered' : pct >= startPct ? 'is-healing' : 'is-wounded';
                        return `
                          <div class="inf-heal-cot ${cls}" data-heal-unit-idx="${idx}" title="${slot.label}">
                            <div class="inf-heal-cot-aura"></div>
                            <div class="inf-heal-cot-icon">${buildInfirmaryUnitSvg(slot.key)}</div>
                            <span class="inf-heal-cot-pulse">+</span>
                            <div class="inf-heal-cot-bed"></div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                </div>

                <div class="inf-heal-progress-wrap">
                  <div class="inf-heal-track">
                    <div class="inf-heal-fill" data-heal-prog-fill="1" style="width:${pct.toFixed(1)}%"></div>
                  </div>
                  <div class="inf-heal-stage-text" data-heal-stage-text="1">${getInfirmaryHealingStageText(pct, isVolcanoHeal)}</div>
                </div>

                ${(() => {
                  const herbal = getHerbalMedicineOptions(ah);
                  const used = ah.herbalUsedCount || 0;
                  return `
                    <div class="inf-herbal-box" aria-label="Kräutermedizin zur Heilungsverkürzung">
                      <div class="inf-herbal-head">
                        <span class="inf-herbal-title">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                            <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                          </svg>
                          <span>Kräutermedizin</span>
                        </span>
                        <span class="inf-herbal-meta mono" data-herbal-meta="1">${
                          used > 0
                            ? `−25 % sofort (−${fmtDuration(herbal.cutSec)}) · ${used}× angewendet`
                            : `−25 % sofort (−${fmtDuration(herbal.cutSec)})`
                        }</span>
                      </div>
                      <p class="inf-herbal-desc">Verabreiche Fleisch oder seltene Ressourcen, um die Heilung sofort um 25 % voranzutreiben.</p>
                      <div class="inf-herbal-grid">
                        ${herbal.options
                          .map(
                            (opt) => `
                              <button
                                type="button"
                                class="inf-herbal-btn ${opt.canAfford ? 'is-affordable' : 'is-short'}"
                                data-herbal-heal="${opt.id}"
                                ${opt.canAfford ? '' : 'disabled'}
                              >
                                <span class="inf-herbal-btn-top">
                                  <span class="inf-herbal-btn-name">${opt.label}</span>
                                  <span class="inf-herbal-btn-tier">${opt.tier}</span>
                                </span>
                                <span class="inf-herbal-btn-cost mono" data-herbal-stock="${opt.id}">${fmtNum(opt.have)} / ${fmtNum(opt.cost)}</span>
                              </button>
                            `
                          )
                          .join('')}
                      </div>
                    </div>
                  `;
                })()}

                <div data-heal-free-wrap="1" style="display:${rem <= getFreeFinishSec() ? 'block' : 'none'}; margin-top:10px;">
                  <button class="btn-primary" style="background:var(--state-ok); color:#052e16;" data-free-heal="1">Gratis sofort heilen</button>
                </div>
                <div data-heal-sapphire-wrap="1" style="display:${rem > getFreeFinishSec() ? 'block' : 'none'}; margin-top:10px;">
                  ${(() => {
                    const sapCost = getSapphireInstantCost(rem);
                    const canSap = getSapphireBalance() >= sapCost;
                    return `<button type="button" class="sapphire-speedup-btn" data-sapphire-speedup="heal" ${canSap ? '' : 'disabled'}>${SAPPHIRE_ICON_SVG}<span>Mit <strong class="mono" data-sap-cost>${sapCost}</strong> Saphiren sofort heilen</span></button>`;
                  })()}
                </div>
              </section>
            `;
          } else if (volcanoWaiting > 0) {
            html += `
              <div class="inf-volcano-triage" data-infirmary-heal-stage="1">
                <div class="inf-volcano-triage-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fb923c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 2c.9 3.2 4 5.2 4 9a4 4 0 0 1-8 0c0-1.9.9-3.6 2-5-.2 1.8.8 2.8 2 3 .4-2.2-.2-4.6 0-7ZM4 20l4.5-9h7L20 20H4Z" />
                  </svg>
                </div>
                <div class="inf-volcano-triage-copy">
                  <div class="inf-volcano-triage-title">Verletzte aus dem Vulkan-Kampf</div>
                  <div class="inf-volcano-triage-desc">
                    <strong class="mono">${volcanoWaiting}</strong> ${volcanoWaiting === 1 ? 'Soldat wurde' : 'Soldaten wurden'} beim Gefecht an der Vulkan-Zitadelle verletzt und ${volcanoWaiting === 1 ? 'wartet' : 'warten'} auf Behandlung.
                  </div>
                </div>
              </div>
            `;
          }

          html += `
            <div>
              <p class="sheet-section-title">Verletzte Einheiten im Lazarett (${plan.total})</p>
              <div class="hunt-troop-list">
                ${Object.values(TROOP_DEFS)
                  .map((td) => {
                    const cnt = injured[td.id] || 0;
                    const vCnt = Math.min(cnt, (state.volcanoInjuredTroops && state.volcanoInjuredTroops[td.id]) || 0);
                    return `
                      <div class="hunt-troop-row">
                        <div>
                          <div style="font-size:12px; font-weight:700; color:var(--text-primary);">${td.name}</div>
                          <div style="font-size:10.5px; color:var(--text-muted);">${td.role}${vCnt > 0 ? ` · ${vCnt} vom Vulkan` : ''}</div>
                        </div>
                        <span class="mono" style="font-size:12.5px; font-weight:700; color:${cnt > 0 ? '#fbbf24' : 'var(--text-muted)'};">${cnt} verletzt</span>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `;

          if (!state.activeHealing) {
            if (plan.total > 0) {
              html += `
                <div>
                  <p class="sheet-section-title">Heilkosten &amp; Dauer (${fmtDuration(plan.durationSec)})</p>
                  <div class="cost-grid">
                    ${Object.entries(plan.cost)
                      .map(([res, amt]) => {
                        const have = Math.floor(state.resources[res] || 0);
                        return `
                          <div class="cost-item ${have >= amt ? 'enough' : 'short'}">
                            <span>${RESOURCE_LABELS[res]}</span>
                            <span class="cost-nums">${fmtNum(have)} / ${fmtNum(amt)}</span>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                </div>
                <button class="btn-primary" data-start-heal="1" ${canAfford(plan.cost) ? '' : 'disabled'}>
                  ${canAfford(plan.cost) ? `Alle ${plan.total} Einheiten heilen (${fmtDuration(plan.durationSec)})` : 'Ressourcen fehlen'}
                </button>
                <p class="info-line" style="font-size:11.5px; color:var(--text-muted); margin-top:6px;">
                  Tipp: Während die Heilung läuft, verkürzt Kräutermedizin (Fleisch, Fell oder Urzeit-Knochen) den Heilungsprozess sofort um 25 %.
                </p>
              `;
            } else {
              html += `<div class="req-row met"><div class="req-main"><span class="req-mark">✓</span><span>Alle Einheiten sind wohlauf — keine Verletzten im Krankenzelt.</span></div></div>`;
            }
          }

          return html;
        }

        function buildGraveyardHTML() {
          const bState = state.buildings.graveyard;
          const lvl = bState ? bState.level : 0;
          if (lvl <= 0) {
            return `
              <div class="gate-notice" style="margin-bottom:0;">
                <p class="gate-notice-title">Friedhof noch nicht errichtet</p>
                <p class="gate-notice-desc">Wechsle oben auf „Gebäude &amp; Ausbau“, um den Friedhof zu errichten und gefallene Krieger mit einem Schamanen-Totem wiederzuerwecken.</p>
              </div>
            `;
          }
          const status = ShamanTotemSystem.getStatus(state);
          const fallen = status.fallen;
          const totalFallen = status.totalFallen;
          const totems = status.totems;
          const reviveCap = status.revivePerTotem;
          const canRevive = status.canRevive;

          return `
            <p class="info-line">Gefallene Einheiten, die nicht mehr im Krankenzelt aufgenommen werden konnten, finden hier ihre Ruhe. Opfere ein <strong>Schamanen-Totem</strong>, um bis zu <strong>${reviveCap} gefallene Krieger</strong> sofort wiederzuerwecken.</p>
            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-label">Gefallene Krieger</div>
                <div class="stat-value mono" style="color:${totalFallen > 0 ? '#f87171' : '#4ade80'};">${totalFallen} Einheiten</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Schamanen-Totems</div>
                <div class="stat-value mono" style="color:#2dd4bf;">${totems} verfügbar</div>
              </div>
            </div>
            <div>
              <p class="sheet-section-title">Gefallene Einheiten auf dem Friedhof</p>
              <div class="hunt-troop-list">
                ${Object.values(TROOP_DEFS)
                  .map((td) => {
                    const cnt = fallen[td.id] || 0;
                    return `
                      <div class="hunt-troop-row">
                        <div>
                          <div style="font-size:12px; font-weight:700; color:var(--text-primary);">${td.name}</div>
                          <div style="font-size:10.5px; color:var(--text-muted);">${td.role}</div>
                        </div>
                        <span class="mono" style="font-size:12.5px; font-weight:700; color:${cnt > 0 ? '#f87171' : 'var(--text-muted)'};">${cnt} gefallen</span>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
            <div class="summon-banner" style="--banner-accent:rgba(45, 212, 191, 0.5);">
              <div class="summon-head">
                <span class="summon-title" style="color:#5eead4;">
                  ${getInventoryIconSVG('shamanTotem', '#2dd4bf')}
                  <span>Ritual der Wiedererweckung</span>
                </span>
                <span class="summon-stock" style="color:#2dd4bf;">1 Totem → bis ${reviveCap} Einh.</span>
              </div>
              <div class="summon-odds">
                Stärkste Einheiten (Dinoreiter → Keulenschwinger → Steinschleuderer) werden zuerst erweckt — oder wähle gezielt über das Totem-Ritual. Schamanen-Totems findest du als Beute bei der Dinojagd und kannst sie direkt im Inventar einsetzen.
              </div>
              <button class="btn-primary" style="margin-top:8px;" data-revive-fallen="1" ${canRevive ? '' : 'disabled'}>
                ${totalFallen <= 0 ? 'Keine gefallenen Einheiten' : totems <= 0 ? 'Kein Schamanen-Totem vorhanden' : `Mit 1× Schamanen-Totem wiedererwecken (bis ${Math.min(totalFallen, reviveCap)})`}
              </button>
              ${
                canRevive
                  ? `<div class="btn-row" style="margin-top:6px;">
                      <button class="btn-secondary" data-open-totem-ritual="1">Gezielt wählen</button>
                      ${
                        status.usableTotemsForAll > 1
                          ? `<button class="btn-secondary" data-totem-cast-all="1">Alle erwecken (${status.usableTotemsForAll}× Totems)</button>`
                          : ''
                      }
                    </div>`
                  : ''
              }
            </div>
          `;
        }

        function buildMarketplaceHTML() {
          const bState = state.buildings.marketplace;
          const lvl = bState ? bState.level : 0;
          if (lvl <= 0) {
            return `
              <div class="gate-notice" style="margin-bottom:0;">
                <p class="gate-notice-title">Marktplatz noch nicht errichtet</p>
                <p class="gate-notice-desc">Wechsle oben auf „Gebäude &amp; Ausbau“, um den Marktplatz zu errichten und alle 12 Stunden kostenlos 300 Ausdauer abzuholen.</p>
              </div>
            `;
          }
          const now = Date.now();
          tickStaminaRegen(now);
          const remSec = Math.max(0, Math.ceil(((state.marketClaimAt || 0) - now) / 1000));
          const claimReady = remSec <= 0;
          const curStamina = Math.floor(state.stamina || 0);
          const regenSec = Math.round(getStaminaRegenIntervalMs() / 1000);

          return `
            <p class="info-line">Die Stammes-Händler versorgen deine Jäger alle <strong>12 Stunden</strong> mit <strong>${MARKET_STAMINA_REWARD} kostenloser Ausdauer</strong> für Weltkarten-Dinojagden (${DINO_HUNT_STAMINA_COST} Ausdauer pro Jagd).</p>
            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-label">Aktuelle Jagd-Ausdauer</div>
                <div class="stat-value mono" style="color:#fbbf24;">${curStamina} / ${STAMINA_REGEN_CAP} <span style="font-size:10px; color:var(--text-muted);">(Max ${STAMINA_HARD_CAP})</span></div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Passive Regeneration</div>
                <div class="stat-value mono" style="color:#4ade80;">+1 alle ${fmtDuration(regenSec)}</div>
              </div>
            </div>
            <div class="summon-banner" style="--banner-accent:rgba(245, 158, 11, 0.55);">
              <div class="summon-head">
                <span class="summon-title" style="color:#fde68a;">
                  <span>⚡ Gratis-Ausdauer-Lieferung</span>
                </span>
                <span class="summon-stock" style="color:${claimReady ? '#4ade80' : '#fbbf24'};">${claimReady ? 'Bereit!' : fmtClock(remSec)}</span>
              </div>
              <div class="summon-odds">
                Gewährt alle 12 Stunden kostenlos <strong>+${MARKET_STAMINA_REWARD} Ausdauer</strong> (entspricht ${Math.floor(MARKET_STAMINA_REWARD / DINO_HUNT_STAMINA_COST)} Dinojagden auf der Weltkarte).
              </div>
              <button class="btn-primary" style="margin-top:8px;" data-claim-market-stamina="1" ${claimReady ? '' : 'disabled'}>
                ${claimReady ? `Kostenlos +${MARKET_STAMINA_REWARD} Ausdauer abholen` : `Nächste Lieferung in ${fmtClock(remSec)}`}
              </button>
            </div>
          `;
        }

        function buildWarehouseHTML() {
          const bState = state.buildings.warehouse;
          const lvl = bState ? bState.level : 0;
          if (lvl <= 0) {
            return `
              <div class="gate-notice" style="margin-bottom:0;">
                <p class="gate-notice-title">Lagerhaus noch nicht errichtet</p>
                <p class="gate-notice-desc">Wechsle oben auf „Gebäude &amp; Ausbau“, um das Lagerhaus zu errichten und deine Vorräte vor Plünderungen zu schützen.</p>
              </div>
            `;
          }
          const caps = getWarehouseSafeCaps(lvl);
          const nextCaps = lvl < MAX_LEVEL ? getWarehouseSafeCaps(lvl + 1) : null;
          const resKeys = ['meat', 'wood', 'stone', 'fur'];

          return `
            <p class="info-line">Das verstärkte Basalt-Lagerhaus (Stufe ${lvl}) schützt deine Vorräte mit einer festen <strong>Safe-Kapazität</strong>. Geschützte Mengen können bei künftigen Multiplayer-Angriffen <strong>nicht geplündert</strong> werden.</p>
            <div class="hunt-troop-list">
              ${resKeys
                .map((rk) => {
                  const stock = Math.floor(state.resources[rk] || 0);
                  const safeCap = caps[rk];
                  const protectedAmt = Math.min(stock, safeCap);
                  const exposedAmt = Math.max(0, stock - safeCap);
                  const pct = safeCap > 0 ? Math.min(100, (protectedAmt / safeCap) * 100) : 0;
                  const nextNote = nextCaps ? ` → St. ${lvl + 1}: ${fmtNum(nextCaps[rk])}` : '';
                  return `
                    <div class="stat-box" style="display:flex; flex-direction:column; gap:5px;">
                      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                        <span style="font-size:12px; font-weight:700; color:${RESOURCE_COLORS[rk]};">${RESOURCE_LABELS[rk]}</span>
                        <span class="mono" style="font-size:11px; color:${exposedAmt > 0 ? '#fbbf24' : '#4ade80'}; font-weight:700;">
                          ${exposedAmt > 0 ? `${fmtNum(exposedAmt)} plünderbar` : '100 % geschützt'}
                        </span>
                      </div>
                      <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-secondary);">
                        <span>Geschützt: <strong class="mono" style="color:var(--text-primary);">${fmtNum(protectedAmt)} / ${fmtNum(safeCap)}</strong></span>
                        <span class="mono" style="color:var(--text-muted);">Vorrat: ${fmtNum(stock)}${nextNote}</span>
                      </div>
                      <div class="prog-bar"><div class="prog-fill done" style="width:${pct.toFixed(1)}%"></div></div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `;
        }

        function buildResearchTreeHTML() {
          const wsLvl = state.buildings.workshop.level;
          const shamans = state.buildings.workshop.workers;
          const heroResPct = Math.round(getHeroBonuses().research * 100);
          const vipResPct = getVipBonuses().researchSpeedPct || 0;
          const totalResPct = shamans * 8 + heroResPct + vipResPct;
          const now = Date.now();

          let html = `
            <p class="info-line" style="font-size:12px;">Werkstatt St. ${wsLvl} · Tempo: +${totalResPct} % (inkl. VIP +${vipResPct}%${heroResPct > 0 ? ` &amp; Helden +${heroResPct}%` : ''}) · ${state.completedTechs.length}/${RESEARCH_LIST.length} erforscht</p>
          `;

          if (wsLvl === 0) {
            html += `
              <div class="gate-notice" style="margin-bottom:0;">
                <p class="gate-notice-title">Forschungszelt noch nicht errichtet</p>
                <p class="gate-notice-desc">Wechsle oben auf „Gebäude &amp; Ausbau“, um die Werkstatt / das Schamanen-Zelt zu errichten (erfordert Großes Signalfeuer Stufe 2).</p>
              </div>
            `;
          }

          if (state.activeResearch) {
            const rTech = RESEARCH_LIST.find((t) => t.id === state.activeResearch.techId);
            const total = Math.max(1, (state.activeResearch.endsAt - state.activeResearch.startedAt) / 1000);
            const rem = Math.max(0, (state.activeResearch.endsAt - now) / 1000);
            const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
            html += `
              <div class="game-card state-running">
                <div class="card-top-row">
                  <div>
                    <p class="card-title">Läuft: ${rTech.name}</p>
                    <p class="card-effect">${rTech.effect}</p>
                  </div>
                  <span class="status-text running mono">${fmtClock(rem)}</span>
                </div>
                <div class="prog-bar"><div class="prog-fill" style="width:${pct.toFixed(1)}%"></div></div>
                ${
                  rem <= getFreeFinishSec()
                    ? `<div style="margin-top:10px;"><button class="free-finish-btn" data-action="free-research">Gratis fertigstellen</button></div>`
                    : ''
                }
              </div>
            `;
          }

          const tiers = [1, 2, 3, 4];
          for (const tier of tiers) {
            const techs = RESEARCH_LIST.filter((t) => t.tier === tier);
            const unlockedTier = wsLvl >= tier;
            html += `
              <div class="tier-block" style="margin-bottom:4px;">
                <div class="tier-label">
                  <span>Stufe ${tier} · Forschungszelt St. ${tier}</span>
                  <span style="color:${unlockedTier ? 'var(--state-ok)' : 'var(--text-muted)'}">${unlockedTier ? '✓ Freigeschaltet' : 'Gesperrt'}</span>
                </div>
                <div class="card-list">
            `;

            for (const tech of techs) {
              const info = evaluateResearchStatus(tech);
              const dur = getResearchDuration(tech);
              const costSummary = Object.entries(tech.cost)
                .map(([r, a]) => `${a} ${RESOURCE_LABELS[r]}`)
                .join(' · ');

              let progHtml = '';
              if (info.status === 'running' && state.activeResearch) {
                const total = Math.max(1, (state.activeResearch.endsAt - state.activeResearch.startedAt) / 1000);
                const rem = Math.max(0, (state.activeResearch.endsAt - now) / 1000);
                const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
                progHtml = `<div class="prog-bar"><div class="prog-fill" style="width:${pct.toFixed(1)}%"></div></div>`;
              } else if (info.status === 'done') {
                progHtml = `<div class="prog-bar"><div class="prog-fill done" style="width:100%"></div></div>`;
              }

              html += `
                <button class="game-card state-${info.status}" data-tech="${tech.id}">
                  <div class="card-top-row">
                    <div class="card-title-wrap">
                      <div class="card-icon-box">${getTechIconSVG(tech.id)}</div>
                      <div>
                        <p class="card-title">${tech.name}</p>
                        <p class="card-effect">${tech.effect}</p>
                      </div>
                    </div>
                    <span class="status-text ${info.status}">${info.label}</span>
                  </div>
                  ${progHtml}
                  <div class="card-meta-row">
                    <span>${info.status === 'done' ? 'Dauerhafter Bonus aktiv' : costSummary}</span>
                    <span class="mono">${info.status === 'done' ? '✓ Aktiv' : fmtDuration(dur)}</span>
                  </div>
                </button>
              `;
            }

            html += `</div></div>`;
          }

          return html;
        }

        function renderWildernessTab() {
          const container = document.getElementById('wildernessContainer');
          const scoutLvl = state.buildings.scout.level;
          const maxExp = getMaxExpeditions();
          const freePop = getFreePop();
          const now = Date.now();

          const discoveredCount = DINO_SPECIES.filter((sp) => getBestiaryEntry(sp.id).discovered).length;
          const totalHunted = DINO_SPECIES.reduce((acc, sp) => acc + (getBestiaryEntry(sp.id).huntedCount || 0), 0);

          let html = `
            <div class="section-head">
              <h2 class="section-title">Wildnis &amp; Bestiarium</h2>
              <p class="section-sub">Expeditionen in die Dino-Wildnis &amp; Nachschlagewerk aller entdeckten Saurier</p>
            </div>
            <div class="sheet-tabs" role="tablist">
              <button class="sheet-tab-btn ${wildernessSubTab === 'expeditions' ? 'active' : ''}" data-wild-subtab="expeditions">
                Expeditionen (${state.activeExpeditions.length})
              </button>
              <button class="sheet-tab-btn ${wildernessSubTab === 'bestiary' ? 'active' : ''}" data-wild-subtab="bestiary">
                Dino-Bestiarium (${discoveredCount}/${DINO_SPECIES.length})
              </button>
            </div>
          `;

          if (wildernessSubTab === 'bestiary') {
            html += buildBestiarySubTabHTML(discoveredCount, totalHunted);
            container.innerHTML = html;
            return;
          }

          if (scoutLvl === 0) {
            html += `
              <div class="gate-notice">
                <p class="gate-notice-title">Späher-Posten erforderlich</p>
                <p class="gate-notice-desc">Errichte den Späher-Posten im Dorf (erfordert Jagdhütte Stufe 2), um Jäger auf Expeditionen auszurüsten.</p>
                <button class="btn-secondary" data-jump-building="scout">Zum Späher-Posten im Dorf</button>
              </div>
            `;
          } else {
            const healStr =
              state.pop.injured > 0
                ? ` · ${state.pop.injured} verletzt (${fmtClock((state.pop.injuryHealsAt - now) / 1000)})`
                : '';
            html += `
              <div class="summary-strip">
                <span>Späher-Posten St. ${scoutLvl} · Plätze: <strong class="mono">${state.activeExpeditions.length}/${maxExp}</strong></span>
                <span>Frei: <strong class="mono">${freePop}</strong>${healStr}</span>
              </div>
            `;
          }

          // Aktive Expeditionen
          if (state.activeExpeditions.length > 0) {
            html += `<div class="tier-block"><div class="tier-label"><span>Laufende &amp; abgeschlossene Expeditionen</span></div><div class="card-list">`;
            for (const exp of state.activeExpeditions) {
              const def = EXPEDITIONS.find((e) => e.id === exp.targetId);
              const total = Math.max(1, (exp.endsAt - exp.startedAt) / 1000);
              const rem = Math.max(0, (exp.endsAt - now) / 1000);
              const pct = exp.completed ? 100 : Math.min(100, Math.max(0, ((total - rem) / total) * 100));

              html += `
                <div class="game-card ${exp.completed ? 'state-done' : 'state-running'}">
                  <div class="card-top-row">
                    <div>
                      <p class="card-title">${def.name}</p>
                      <p class="card-effect">${exp.scouts} Späher unterwegs${exp.completed ? ' · Zurück im Lager' : ''}</p>
                    </div>
                    <span class="status-text ${exp.completed ? 'done' : 'running'} mono">${exp.completed ? 'Beute bereit' : fmtClock(rem)}</span>
                  </div>
                  <div class="prog-bar"><div class="prog-fill ${exp.completed ? 'done' : ''}" style="width:${pct.toFixed(1)}%"></div></div>
                  ${
                    exp.completed
                      ? `<div style="margin-top:11px;"><button class="btn-primary" data-collect-exp="${exp.id}">Beute einsammeln</button></div>`
                      : ''
                  }
                </div>
              `;
            }
            html += `</div></div>`;
          }

          // Verfügbare Ziele
          html += `<div class="tier-block"><div class="tier-label"><span>Expeditionsziele</span><span>${hasTech('nets') ? 'Schlingen & Netze aktiv (-20% Zeit)' : ''}</span></div><div class="card-list">`;

          for (const def of EXPEDITIONS) {
            const unlocked = scoutLvl >= def.reqScoutLevel;
            const dur = getExpeditionDuration(def);
            const riskPct = Math.round(getExpeditionRisk(def) * 100);
            const canSend = unlocked && state.activeExpeditions.length < maxExp && freePop >= def.scoutsNeeded;
            const lootPreview = Object.entries(def.loot)
              .map(([r, rng]) => `${RESOURCE_LABELS[r]} ${rng[0]}–${rng[1]}`)
              .join(' · ');

            html += `
              <div class="game-card ${unlocked ? '' : 'state-locked'}">
                <div class="card-top-row">
                  <div>
                    <p class="card-title">${def.name}</p>
                    <p class="card-effect">${def.desc}</p>
                  </div>
                  <span class="status-text ${unlocked ? 'ready' : 'locked'}">${unlocked ? fmtDuration(dur) : `Späher St. ${def.reqScoutLevel}`}</span>
                </div>
                <div class="exp-loot-line">${lootPreview}</div>
                <div class="exp-actions-row">
                  <span style="font-size:11.5px; color:var(--text-muted);">
                    ${def.scoutsNeeded} Späher · Risiko: <strong class="mono">${riskPct}%</strong> (${def.riskLabel})
                  </span>
                  ${
                    unlocked
                      ? `<button class="btn-secondary" data-send-exp="${def.id}" ${canSend ? '' : 'disabled'}>Entsenden</button>`
                      : `<button class="jump-btn" data-jump-building="scout">Späher St. ${def.reqScoutLevel}</button>`
                  }
                </div>
              </div>
            `;
          }

          html += `</div></div>`;
          container.innerHTML = html;
        }

        function buildBestiarySubTabHTML(discoveredCount, totalHunted) {
          const huntedSpeciesCount = DINO_SPECIES.filter((sp) => (getBestiaryEntry(sp.id).huntedCount || 0) > 0).length;
          let html = `
            <div class="summary-strip">
              <span>Entdeckt: <strong class="mono">${discoveredCount}/${DINO_SPECIES.length}</strong> · Erjagt: <strong class="mono">${totalHunted}×</strong></span>
              <button class="jump-btn" data-goto-worldmap="1">Auf Weltkarte jagen</button>
            </div>
            <div class="filter-row">
              <button class="filter-chip ${bestiaryFilter === 'all' ? 'active' : ''}" data-bestiary-filter="all">Alle (${DINO_SPECIES.length})</button>
              <button class="filter-chip ${bestiaryFilter === 'discovered' ? 'active' : ''}" data-bestiary-filter="discovered">Entdeckt (${discoveredCount})</button>
              <button class="filter-chip ${bestiaryFilter === 'hunted' ? 'active' : ''}" data-bestiary-filter="hunted">Erjagt (${huntedSpeciesCount})</button>
            </div>
            <div class="card-list">
          `;

          const filtered = DINO_SPECIES.filter((sp) => {
            const e = getBestiaryEntry(sp.id);
            if (bestiaryFilter === 'discovered') return e.discovered;
            if (bestiaryFilter === 'hunted') return (e.huntedCount || 0) > 0;
            return true;
          });

          if (filtered.length === 0) {
            html += `
              <div class="gate-notice">
                <p class="gate-notice-title">Noch keine Saurier in dieser Kategorie</p>
                <p class="gate-notice-desc">Entsende Jagdtrupps mit Helden und Soldaten auf der Weltkarte oder schließe Wildnis-Expeditionen ab, um Saurierarten zu entdecken und zu erjagen.</p>
                <button class="btn-primary" data-goto-worldmap="1">Zur Weltkarte</button>
              </div>
            `;
          }

          for (const sp of filtered) {
            const entry = getBestiaryEntry(sp.id);
            const isDisc = entry.discovered;
            const isHunted = (entry.huntedCount || 0) > 0;
            const matchingSpawn = WORLD_DINOS.find((d) => (getWorldDinoState(d.id)?.speciesId || d.speciesId) === sp.id);
            const samplePower = getDinoCombatPower(sp, sp.levelRange[0]);
            const maxPower = getDinoCombatPower(sp, sp.levelRange[1]);

            if (!isDisc) {
              html += `
                <div class="bestiary-card is-undiscovered" style="--dino-accent:${sp.accent};">
                  <div class="bestiary-head">
                    <div class="bestiary-icon" style="border-color:rgba(168,162,158,0.32);">
                      ${getDinoIconSVG(sp.id, 26, '#78716c')}
                    </div>
                    <div style="flex:1; min-width:0;">
                      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                        <p class="card-title" style="color:var(--text-secondary);">Unbekannter Saurier (???)</p>
                        <span class="status-text locked mono">St. ${sp.levelRange[0]}–${sp.levelRange[1]}</span>
                      </div>
                      <p class="card-effect">Lebensraum: ${sp.habitat}</p>
                    </div>
                  </div>
                  <div class="exp-actions-row">
                    <span style="font-size:11px; color:var(--text-muted);">Auf Weltkarte angreifen oder Expedition abschließen zum Entdecken</span>
                    ${
                      matchingSpawn
                        ? `<button class="jump-btn" data-goto-world-dino="${matchingSpawn.id}">Auf Karte suchen</button>`
                        : ''
                    }
                  </div>
                </div>
              `;
              continue;
            }

            const statusBadge = isHunted
              ? `<span class="status-text done mono">${entry.huntedCount}× erjagt · Rekord St. ${entry.highestLevel}</span>`
              : `<span class="status-text running">Entdeckt · Noch nicht erlegt</span>`;

            html += `
              <div class="bestiary-card ${isHunted ? 'is-hunted' : ''}" style="--dino-accent:${sp.accent};">
                <div class="bestiary-head">
                  <div class="bestiary-icon">
                    ${getDinoIconSVG(sp.id, 28, sp.accent)}
                  </div>
                  <div style="flex:1; min-width:0;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                      <p class="card-title">${sp.name}</p>
                      ${statusBadge}
                    </div>
                    <p class="card-effect">${sp.tier} · St. ${sp.levelRange[0]}–${sp.levelRange[1]} · KK ${fmtNum(samplePower)}–${fmtNum(maxPower)}</p>
                  </div>
                </div>
                <p style="font-size:12px; color:var(--text-secondary); line-height:1.45;">${sp.desc}</p>
                <div>
                  <div style="font-size:10.5px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:5px;">Stärken</div>
                  <div class="bestiary-strength-list">
                    ${sp.strengths.map((st) => `<span class="bestiary-strength-chip">${st}</span>`).join('')}
                  </div>
                </div>
                <div class="bestiary-counter-box">${sp.weaknessTip}</div>
                <div>
                  <div style="font-size:10.5px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:5px;">Beute-Chancen bei Jagdsieg</div>
                  <div class="bestiary-loot-grid">
                    ${sp.lootTable
                      .map(
                        (lt) => `
                        <div class="bestiary-loot-row">
                          <span style="color:var(--text-primary); font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${lt.label} (${lt.min === lt.max ? lt.min : `${lt.min}–${lt.max}`})</span>
                          <span class="mono" style="color:${lt.chancePct >= 80 ? '#4ade80' : lt.chancePct >= 40 ? '#fbbf24' : '#f472b6'}; font-weight:700;">${lt.chancePct}%</span>
                        </div>
                      `
                      )
                      .join('')}
                  </div>
                </div>
                <div class="exp-actions-row">
                  <span style="font-size:11px; color:var(--text-muted);">Gebiet: ${sp.habitat}</span>
                  ${
                    matchingSpawn
                      ? `<button class="jump-btn" data-goto-world-dino="${matchingSpawn.id}">Jagen gehen</button>`
                      : ''
                  }
                </div>
              </div>
            `;
          }

          html += `</div>`;
          return html;
        }

        /* =====================================================================
           9B. WELTKARTE RENDERING (1200×1200 CANVAS, SMOOTH ZOOM, MINIMAP & MÄRSCHE)
           ===================================================================== */
        const worldMapBgImage = new Image();
        worldMapBgImage.referrerPolicy = 'no-referrer';
        worldMapBgImage.src = '/assets/aistudio/image_aa58bba1.png';
        worldMapBgImage.onload = () => {
          if (activeTab === 'worldmap') {
            applyWorldCamera(worldCam.cx, worldCam.cy, worldCam.zoom);
          }
        };

        function getWorldViewportSize() {
          const vp = document.getElementById('worldMapViewport');
          const vw = vp ? vp.clientWidth || 380 : 380;
          const vh = vp ? vp.clientHeight || 600 : 600;
          return { vp, vw, vh };
        }

        function getWorldMinZoom(vw, vh) {
          return Math.max(0.24, Math.min(vw, vh) / WORLD_GRID_COLS);
        }

        function isWorldMap3DReady() {
          return Boolean(window.WorldMap3D && window.WorldMap3D.isReady());
        }

        function getWorldIsoYScale() {
          return isWorldMap3DReady() ? window.WorldMap3D.getIsoYScale() : 1;
        }

        function clampWorldCameraState(cx, cy, zoom) {
          const { vw, vh } = getWorldViewportSize();
          const minZoom = getWorldMinZoom(vw, vh);
          const z = Math.max(minZoom, Math.min(WORLD_CAM_MAX_ZOOM, Number(zoom) || WORLD_CAM_DEFAULT_ZOOM));
          const isoY = getWorldIsoYScale();
          const halfW = vw / (2 * z);
          const halfH = vh / (2 * z * isoY);
          let nextCx = cx;
          let nextCy = cy;
          if (WORLD_GRID_COLS * z <= vw) {
            nextCx = WORLD_GRID_COLS / 2;
          } else {
            nextCx = Math.max(halfW, Math.min(WORLD_GRID_COLS - halfW, cx));
          }
          if (WORLD_GRID_ROWS * z * isoY <= vh) {
            nextCy = WORLD_GRID_ROWS / 2;
          } else {
            nextCy = Math.max(halfH, Math.min(WORLD_GRID_ROWS - halfH, cy));
          }
          return { cx: nextCx, cy: nextCy, zoom: z, minZoom, vw, vh };
        }

        function worldToScreen(wx, wy, vw, vh) {
          if (isWorldMap3DReady()) {
            const pt = window.WorldMap3D.projectWorld(wx, wy, 0);
            return { sx: pt.sx, sy: pt.sy };
          }
          return {
            sx: vw / 2 + (wx - worldCam.cx) * worldCam.zoom,
            sy: vh / 2 + (wy - worldCam.cy) * worldCam.zoom
          };
        }

        function screenToWorld(sx, sy, vw, vh) {
          if (isWorldMap3DReady()) {
            return window.WorldMap3D.unprojectScreen(sx, sy);
          }
          return {
            wx: worldCam.cx + (sx - vw / 2) / worldCam.zoom,
            wy: worldCam.cy + (sy - vh / 2) / worldCam.zoom
          };
        }

        function stopWorldCamAnimation() {
          if (worldCam.rafId) {
            cancelAnimationFrame(worldCam.rafId);
            worldCam.rafId = 0;
          }
        }

        function scheduleWorldCamAnimation() {
          if (worldCam.rafId) return;
          worldCam.lastFrameTs = performance.now();
          const step = (ts) => {
            worldCam.rafId = 0;
            if (activeTab !== 'worldmap') return;
            const dt = Math.min(0.05, Math.max(0.001, (ts - worldCam.lastFrameTs) / 1000));
            worldCam.lastFrameTs = ts;
            const alpha = 1 - Math.exp(-14 * dt);
            const nextZoom = worldCam.zoom + (worldCam.targetZoom - worldCam.zoom) * alpha;
            const nextCx = worldCam.cx + (worldCam.targetCx - worldCam.cx) * alpha;
            const nextCy = worldCam.cy + (worldCam.targetCy - worldCam.cy) * alpha;
            const done =
              Math.abs(worldCam.targetZoom - nextZoom) < 0.004 &&
              Math.abs(worldCam.targetCx - nextCx) < 0.03 &&
              Math.abs(worldCam.targetCy - nextCy) < 0.03;
            if (done) {
              applyWorldCamera(worldCam.targetCx, worldCam.targetCy, worldCam.targetZoom);
            } else {
              applyWorldCamera(nextCx, nextCy, nextZoom);
              worldCam.rafId = requestAnimationFrame(step);
            }
          };
          worldCam.rafId = requestAnimationFrame(step);
        }

        function setWorldCameraTarget(cx, cy, zoom, animate = true) {
          const clamped = clampWorldCameraState(cx, cy, zoom);
          worldCam.targetCx = clamped.cx;
          worldCam.targetCy = clamped.cy;
          worldCam.targetZoom = clamped.zoom;
          if (!animate) {
            stopWorldCamAnimation();
            applyWorldCamera(clamped.cx, clamped.cy, clamped.zoom);
          } else {
            scheduleWorldCamAnimation();
          }
        }

        function zoomWorldMapAt(factor, focalSx, focalSy, animate = true) {
          const { vw, vh } = getWorldViewportSize();
          const fx = typeof focalSx === 'number' ? focalSx : vw / 2;
          const fy = typeof focalSy === 'number' ? focalSy : vh / 2;
          const isoY = getWorldIsoYScale();
          const baseZoom = animate ? worldCam.targetZoom : worldCam.zoom;
          const baseCx = animate ? worldCam.targetCx : worldCam.cx;
          const baseCy = animate ? worldCam.targetCy : worldCam.cy;
          const worldX = baseCx + (fx - vw / 2) / baseZoom;
          const worldY = baseCy + (fy - vh / 2) / (baseZoom * isoY);
          const minZoom = getWorldMinZoom(vw, vh);
          const nextZoom = Math.max(minZoom, Math.min(WORLD_CAM_MAX_ZOOM, baseZoom * factor));
          const nextCx = worldX - (fx - vw / 2) / nextZoom;
          const nextCy = worldY - (fy - vh / 2) / (nextZoom * isoY);
          setWorldCameraTarget(nextCx, nextCy, nextZoom, animate);
        }

        function drawWorldMapCanvas(vw, vh) {
          const canvas = document.getElementById('worldMapCanvas');
          if (isWorldMap3DReady()) {
            if (canvas && canvas.style.display !== 'none') canvas.style.display = 'none';
            window.WorldMap3D.setCamera(worldCam.cx, worldCam.cy, worldCam.zoom, vw, vh);
            return;
          }
          if (!canvas) return;
          if (canvas.style.display === 'none') canvas.style.display = 'block';
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const targetW = Math.max(1, Math.round(vw * dpr));
          const targetH = Math.max(1, Math.round(vh * dpr));
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#110e0d';
          ctx.fillRect(0, 0, vw, vh);

          const zoom = worldCam.zoom;
          const mapLeft = vw / 2 - worldCam.cx * zoom;
          const mapTop = vh / 2 - worldCam.cy * zoom;
          const mapW = WORLD_GRID_COLS * zoom;
          const mapH = WORLD_GRID_ROWS * zoom;

          // 1. Vulkanischer Weltkarten-Hintergrund (1200×1200 Kontinent)
          if (worldMapBgImage.complete && worldMapBgImage.naturalWidth > 0) {
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(worldMapBgImage, mapLeft, mapTop, mapW, mapH);
          } else {
            const grad = ctx.createRadialGradient(
              mapLeft + mapW * 0.5,
              mapTop + mapH * 0.5,
              mapW * 0.04,
              mapLeft + mapW * 0.5,
              mapTop + mapH * 0.5,
              mapW * 0.65
            );
            grad.addColorStop(0, '#431407');
            grad.addColorStop(0.35, '#291c15');
            grad.addColorStop(1, '#141110');
            ctx.fillStyle = grad;
            ctx.fillRect(mapLeft, mapTop, mapW, mapH);
          }

          // Sichtbarer Kachelbereich für O(sichtbare Kacheln)-Rendering
          const visMinX = Math.max(0, Math.floor(worldCam.cx - vw / (2 * zoom)) - 1);
          const visMaxX = Math.min(WORLD_GRID_COLS, Math.ceil(worldCam.cx + vw / (2 * zoom)) + 1);
          const visMinY = Math.max(0, Math.floor(worldCam.cy - vh / (2 * zoom)) - 1);
          const visMaxY = Math.min(WORLD_GRID_ROWS, Math.ceil(worldCam.cy + vh / (2 * zoom)) + 1);

          // 2. Teleport-Hindernis-Overlay (nur sichtbare Kacheln oder Zonenformen bei Weitwinkel)
          if (teleportGhost.active) {
            if (zoom >= 6) {
              const ownUid = mpWorld.session ? mpWorld.session.uid : null;
              const startX = Math.max(0, visMinX);
              const endX = Math.min(WORLD_GRID_COLS - 1, visMaxX);
              const startY = Math.max(0, visMinY);
              const endY = Math.min(WORLD_GRID_ROWS - 1, visMaxY);

              for (let gy = startY; gy <= endY; gy++) {
                const sy = mapTop + gy * zoom;
                for (let gx = startX; gx <= endX; gx++) {
                  const st = getWorldTileState(gx, gy);
                  if (st === TILE_BLOCKED) {
                    ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
                    ctx.fillRect(mapLeft + gx * zoom, sy, zoom, zoom);
                  } else if (st === TILE_OCCUPIED) {
                    ctx.fillStyle = 'rgba(245, 158, 11, 0.26)';
                    ctx.fillRect(mapLeft + gx * zoom, sy, zoom, zoom);
                  }
                }
              }

              // Belegte 2×2-Flächen anderer Spieler einzeichnen
              ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
              for (const s of mpWorld.settlements || []) {
                if (ownUid && s.uid === ownUid) continue;
                if (s.tileX + 2 < startX || s.tileX > endX || s.tileY + 2 < startY || s.tileY > endY) continue;
                ctx.fillRect(mapLeft + s.tileX * zoom, mapTop + s.tileY * zoom, zoom * 2, zoom * 2);
              }
            } else {
              // Übersichts-Zonen bei Herauszoomen im Teleport-Modus
              ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
              ctx.beginPath();
              ctx.ellipse(mapLeft + 600 * zoom, mapTop + 600 * zoom, 145 * zoom, 145 * zoom, 0, 0, Math.PI * 2);
              ctx.fill();
              const blockedRects = [
                [530, 110, 140, 120],
                [530, 970, 140, 120],
                [110, 530, 120, 140],
                [970, 530, 120, 140],
                [0, 0, 96, 96],
                [1104, 0, 96, 96],
                [0, 1104, 96, 96],
                [1104, 1104, 96, 96]
              ];
              for (const [rx, ry, rw, rh] of blockedRects) {
                ctx.fillRect(mapLeft + rx * zoom, mapTop + ry * zoom, rw * zoom, rh * zoom);
              }
              ctx.fillStyle = 'rgba(245, 158, 11, 0.26)';
              const npcRects = [
                [230, 210, 46, 46],
                [925, 210, 46, 46],
                [925, 945, 46, 46]
              ];
              for (const [rx, ry, rw, rh] of npcRects) {
                ctx.fillRect(mapLeft + rx * zoom, mapTop + ry * zoom, rw * zoom, rh * zoom);
              }
            }
          }

          // 2b. 15×15 Allianz-Gebietsfelder (HQ & Totempfähle) im 2D-Fallback zeichnen
          const fieldPx = ALLIANCE_FIELD_SIZE * zoom;
          if (fieldPx >= 2) {
            for (const ali of mpWorld.alliances || []) {
              const col = ali.emblemColor || '#ea580c';
              const drawAliField = (cx, cy, isHq) => {
                const fx = mapLeft + (cx - ALLIANCE_FIELD_HALF) * zoom;
                const fy = mapTop + (cy - ALLIANCE_FIELD_HALF) * zoom;
                if (fx + fieldPx < 0 || fx > vw || fy + fieldPx < 0 || fy > vh) return;
                ctx.save();
                ctx.globalAlpha = isHq ? 0.18 : 0.13;
                ctx.fillStyle = col;
                ctx.fillRect(fx, fy, fieldPx, fieldPx);
                ctx.globalAlpha = isHq ? 0.85 : 0.65;
                ctx.strokeStyle = col;
                ctx.lineWidth = isHq ? 2 : 1.4;
                if (!isHq) ctx.setLineDash([5, 3]);
                ctx.strokeRect(fx + 0.5, fy + 0.5, fieldPx - 1, fieldPx - 1);
                ctx.restore();
              };
              if (ali.hq) drawAliField(ali.hq.tileX, ali.hq.tileY, true);
              for (const t of ali.totems || []) {
                drawAliField(t.tileX, t.tileY, false);
              }
            }
            if (allianceBuildGhost.active) {
              const gx = mapLeft + (allianceBuildGhost.cx - ALLIANCE_FIELD_HALF) * zoom;
              const gy = mapTop + (allianceBuildGhost.cy - ALLIANCE_FIELD_HALF) * zoom;
              ctx.save();
              ctx.fillStyle = allianceBuildGhost.valid ? 'rgba(34, 197, 94, 0.22)' : 'rgba(239, 68, 68, 0.25)';
              ctx.fillRect(gx, gy, fieldPx, fieldPx);
              ctx.strokeStyle = allianceBuildGhost.valid ? '#4ade80' : '#f87171';
              ctx.lineWidth = 2.2;
              ctx.setLineDash([6, 4]);
              ctx.strokeRect(gx + 0.5, gy + 0.5, fieldPx - 1, fieldPx - 1);
              ctx.restore();
            }
          }

          // 3. Adaptives Raster (50er Sektoren -> 10er Blöcke -> 1×1 Einzelkacheln je nach Zoom)
          const drawGridLines = (step, strokeStyle, lineWidth) => {
            ctx.beginPath();
            const firstX = Math.max(0, Math.floor(visMinX / step) * step);
            const lastX = Math.min(WORLD_GRID_COLS, Math.ceil(visMaxX / step) * step);
            const firstY = Math.max(0, Math.floor(visMinY / step) * step);
            const lastY = Math.min(WORLD_GRID_ROWS, Math.ceil(visMaxY / step) * step);
            const yTop = Math.max(0, mapTop);
            const yBot = Math.min(vh, mapTop + mapH);
            const xLeft = Math.max(0, mapLeft);
            const xRight = Math.min(vw, mapLeft + mapW);
            for (let gx = firstX; gx <= lastX; gx += step) {
              const x = Math.round(mapLeft + gx * zoom) + 0.5;
              ctx.moveTo(x, yTop);
              ctx.lineTo(x, yBot);
            }
            for (let gy = firstY; gy <= lastY; gy += step) {
              const y = Math.round(mapTop + gy * zoom) + 0.5;
              ctx.moveTo(xLeft, y);
              ctx.lineTo(xRight, y);
            }
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = lineWidth;
            ctx.stroke();
          };

          if (zoom >= 8 || (teleportGhost.active && zoom >= 6)) {
            const tileAlpha = teleportGhost.active ? 0.22 : Math.min(0.18, (zoom - 7) * 0.015);
            drawGridLines(1, `rgba(245, 239, 230, ${tileAlpha.toFixed(3)})`, 1);
            drawGridLines(10, 'rgba(245, 158, 11, 0.24)', 1);
          } else if (zoom >= 1.8) {
            drawGridLines(10, 'rgba(245, 239, 230, 0.08)', 1);
            drawGridLines(50, 'rgba(245, 158, 11, 0.16)', 1);
          } else {
            drawGridLines(50, 'rgba(245, 239, 230, 0.09)', 1);
            drawGridLines(200, 'rgba(245, 158, 11, 0.18)', 1);
          }

          // 4. Dezente Sektor-Koordinaten im Nahzoom
          if (zoom >= 14) {
            ctx.fillStyle = 'rgba(253, 230, 138, 0.55)';
            ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
            const stepLbl = zoom >= 26 ? 5 : 10;
            const firstX = Math.max(0, Math.floor(visMinX / stepLbl) * stepLbl);
            const firstY = Math.max(0, Math.floor(visMinY / stepLbl) * stepLbl);
            for (let gy = firstY; gy <= visMaxY; gy += stepLbl) {
              for (let gx = firstX; gx <= visMaxX; gx += stepLbl) {
                const sx = mapLeft + gx * zoom + 4;
                const sy = mapTop + gy * zoom + 12;
                if (sx > 8 && sx < vw - 52 && sy > 70 && sy < vh - 40) {
                  ctx.fillText(`${gx},${gy}`, sx, sy);
                }
              }
            }
          }

          // 5. Äußerer Rahmen der 1200×1200-Weltkarte
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(mapLeft + 0.5, mapTop + 0.5, mapW - 1, mapH - 1);
        }

        function updateProjectedWorldMarkers(vw, vh) {
          const markersEl = document.getElementById('worldMapMarkers');
          if (!markersEl) return;
          const is3d = isWorldMap3DReady();
          markersEl.classList.toggle('wm-zoom-far', worldCam.zoom < WORLD_CAM_DEFAULT_ZOOM * 0.72);
          markersEl.classList.toggle('wm-zoom-very-far', worldCam.zoom < WORLD_CAM_DEFAULT_ZOOM * 0.45);
          const scale = Math.max(
            0.78,
            Math.min(1.06, 0.84 + Math.log2(Math.max(0.25, worldCam.zoom) / 0.65) * 0.055)
          );
          const margin = 96;
          const nodes = markersEl.children;
          for (let i = 0; i < nodes.length; i++) {
            const el = nodes[i];
            const wx = Number(el.dataset.wx);
            const wy = Number(el.dataset.wy);
            if (!Number.isFinite(wx) || !Number.isFinite(wy)) continue;
            const { sx, sy } = worldToScreen(wx, wy, vw, vh);
            if (sx < -margin || sx > vw + margin || sy < -margin || sy > vh + margin) {
              if (el.style.display !== 'none') el.style.display = 'none';
            } else {
              if (el.style.display === 'none') el.style.display = '';
              // In 3D mode anchor the Village-style plaque neatly below each 3D miniature's base
              const yOffsetPx = is3d ? Number(el.dataset.yOff || 8) : 0;
              const yAnchor = is3d ? `${yOffsetPx}px` : '-50%';
              const isDinoOrNode =
                el.classList.contains('is-dino') ||
                el.classList.contains('is-resource') ||
                el.classList.contains('is-ali-node');
              const markerScale = isDinoOrNode ? scale * 0.88 : scale;
              el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, ${yAnchor}) scale(${markerScale.toFixed(3)})`;
            }
          }
        }

        // Prüft strikt, ob ein Trupp aktuell auf der Weltkarte unterwegs ist (Hin- oder Rückmarsch, Ziel noch nicht erreicht)
        function isMarchActivelyTraveling(march, nowMs = Date.now()) {
          if (!march) return false;
          if (march.phase !== 'marching_out' && march.phase !== 'marching_back') return false;
          const startedAt = Number(march.startedAt || 0);
          const endsAt = Number(march.phaseEndsAt || 0);
          if (nowMs >= endsAt) return false;
          const total = Math.max(1000, endsAt - startedAt);
          const prog = (nowMs - startedAt) / total;
          return prog >= 0 && prog < 1;
        }

        // BUILDING_EPIC_TIERS & getBuildingEpicTierInfo imported from ./villageBuildings

        // Kompaktes Restzeit-Badge unterhalb der 3D-Raptoren (2D-Raptoren entfernt — Darstellung erfolgt rein über WorldMap3D)
        function renderMarchTimerBadgeSVG(mx, my, accentColor = '#fbbf24', remSec = null) {
          if (typeof remSec !== 'number' || remSec <= 0) return '';
          return `
            <g class="wm-march-timer" transform="translate(${mx.toFixed(1)}, ${(my + 26).toFixed(1)})">
              <rect x="-22" y="-7" width="44" height="14" rx="7" fill="rgba(12, 10, 9, 0.86)" stroke="${accentColor}" stroke-width="1.15"/>
              <text x="0" y="3" text-anchor="middle" fill="#fef3c7" font-size="8.5" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${fmtClock(remSec)}</text>
            </g>
          `;
        }

        let worldMarchAnimRaf = null;
        function ensureWorldMarchAnimLoop() {
          if (worldMarchAnimRaf) return;
          let lastDraw = 0;
          const tick = (ts) => {
            if (activeTab !== 'worldmap') {
              worldMarchAnimRaf = null;
              return;
            }
            const now = Date.now();
            const hasMovingOwn = (state.worldMarches || []).some((m) => isMarchActivelyTraveling(m, now));
            const hasMovingOther = (mpWorld.marches || []).some(
              (om) => om.status === 'active' && now < (om.endsAt || 0)
            );
            if (ts - lastDraw >= 80 || (!hasMovingOwn && !hasMovingOther)) {
              lastDraw = ts;
              const { vw, vh } = getWorldViewportSize();
              renderWorldMarchSvg(vw, vh);
            }
            if (!hasMovingOwn && !hasMovingOther) {
              worldMarchAnimRaf = null;
              return;
            }
            worldMarchAnimRaf = requestAnimationFrame(tick);
          };
          worldMarchAnimRaf = requestAnimationFrame(tick);
        }

        function renderWorldMarchSvg(vw, vh) {
          const svgEl = document.getElementById('worldMarchSvg');
          if (!svgEl) return;
          svgEl.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
          const now = Date.now();
          const home = getHomePos();
          const ownUid = mpWorld.session ? mpWorld.session.uid : null;
          const homePt = worldToScreen(home.wx, home.wy, vw, vh);
          let svgHtml = '';
          let anyMoving = false;

          for (const march of state.worldMarches || []) {
            // Marschroute & Timer-Badge werden NUR angezeigt, solange der 3D-Trupp unterwegs ist,
            // und sofort ausgeblendet, sobald das Ziel erreicht wurde (prog >= 1 oder gathering/occupying/attacking).
            if (!isMarchActivelyTraveling(march, now)) continue;

            const isHunt = march.kind === 'hunt';
            const isVolcano = march.kind === 'volcano';
            const livePos = isVolcano ? VOLCANO_POS : isHunt ? getDinoPos(march.dinoId) : getNodePos(march.nodeId);
            const txPct = typeof march.targetX === 'number' ? march.targetX : livePos ? livePos.xPct : null;
            const tyPct = typeof march.targetY === 'number' ? march.targetY : livePos ? livePos.yPct : null;
            if (txPct === null || tyPct === null) continue;
            const targetWx = (txPct / 100) * WORLD_GRID_COLS;
            const targetWy = (tyPct / 100) * WORLD_GRID_ROWS;
            const tPt = worldToScreen(targetWx, targetWy, vw, vh);
            const total = Math.max(1000, march.phaseEndsAt - march.startedAt);
            const prog = Math.min(1, Math.max(0, (now - march.startedAt) / total));
            if (prog >= 1) continue;

            const remSec = Math.max(0, (march.phaseEndsAt - now) / 1000);
            if (march.phase === 'marching_out') {
              anyMoving = true;
              const curWx = home.wx + (targetWx - home.wx) * prog;
              const curWy = home.wy + (targetWy - home.wy) * prog;
              const curPt = worldToScreen(curWx, curWy, vw, vh);
              const strokeCol = isVolcano ? '#f97316' : isHunt ? '#f87171' : '#fbbf24';
              const lineCls = isVolcano ? 'volcano-out' : isHunt ? 'hunt-out' : 'out';
              svgHtml += `<line class="wm-march-line ${lineCls}" x1="${homePt.sx.toFixed(1)}" y1="${homePt.sy.toFixed(1)}" x2="${tPt.sx.toFixed(1)}" y2="${tPt.sy.toFixed(1)}" />`;
              svgHtml += renderMarchTimerBadgeSVG(curPt.sx, curPt.sy, strokeCol, remSec);
            } else if (march.phase === 'marching_back') {
              anyMoving = true;
              const curWx = targetWx + (home.wx - targetWx) * prog;
              const curWy = targetWy + (home.wy - targetWy) * prog;
              const curPt = worldToScreen(curWx, curWy, vw, vh);
              svgHtml += `<line class="wm-march-line ${isHunt ? 'hunt-back' : 'back'}" x1="${tPt.sx.toFixed(1)}" y1="${tPt.sy.toFixed(1)}" x2="${homePt.sx.toFixed(1)}" y2="${homePt.sy.toFixed(1)}" />`;
              svgHtml += renderMarchTimerBadgeSVG(curPt.sx, curPt.sy, '#4ade80', remSec);
            }
          }

          // Fremde Spielermärsche auf der gemeinsamen Weltkarte einzeichnen (Route + Timer unter den 3D-Raptoren)
          for (const om of mpWorld.marches || []) {
            if (ownUid && om.uid === ownUid) continue;
            if (om.status !== 'active') continue;
            const dur = Math.max(1000, (om.endsAt || now + 10000) - (om.startedAt || now));
            const p = Math.min(1, Math.max(0, (now - (om.startedAt || now)) / dur));
            if (p >= 1) continue;
            anyMoving = true;
            const fromWx = (om.fromX / 100) * WORLD_GRID_COLS;
            const fromWy = (om.fromY / 100) * WORLD_GRID_ROWS;
            const toWx = (om.toX / 100) * WORLD_GRID_COLS;
            const toWy = (om.toY / 100) * WORLD_GRID_ROWS;
            const p1 = worldToScreen(fromWx, fromWy, vw, vh);
            const p2 = worldToScreen(toWx, toWy, vw, vh);
            const curPt = worldToScreen(fromWx + (toWx - fromWx) * p, fromWy + (toWy - fromWy) * p, vw, vh);
            const remSec = Math.max(0, ((om.endsAt || now) - now) / 1000);
            svgHtml += `<line class="wm-march-line other-player" x1="${p1.sx.toFixed(1)}" y1="${p1.sy.toFixed(1)}" x2="${p2.sx.toFixed(1)}" y2="${p2.sy.toFixed(1)}" />`;
            svgHtml += renderMarchTimerBadgeSVG(curPt.sx, curPt.sy, '#38bdf8', remSec);
          }
          svgEl.innerHTML = svgHtml;
          if (anyMoving && activeTab === 'worldmap') {
            ensureWorldMarchAnimLoop();
          }
        }

        function positionTeleportGhostElement(vw, vh) {
          const preview = document.getElementById('wmGhostPreview');
          if (!preview) return;
          const isoY = getWorldIsoYScale();
          const sizePx = Math.max(38, 2 * worldCam.zoom);
          const heightPx = Math.max(30, sizePx * isoY);
          const centerPt = worldToScreen(teleportGhost.anchorX + 1, teleportGhost.anchorY + 1, vw, vh);
          preview.style.left = `${(centerPt.sx - sizePx / 2).toFixed(1)}px`;
          preview.style.top = `${(centerPt.sy - heightPx / 2).toFixed(1)}px`;
          preview.style.width = `${sizePx.toFixed(1)}px`;
          preview.style.height = `${heightPx.toFixed(1)}px`;
        }

        function positionAllianceBuildGhostElement(vw, vh) {
          const preview = document.getElementById('wmAliGhostPreview');
          if (!preview) return;
          const isoY = getWorldIsoYScale();
          const sizePx = Math.max(64, ALLIANCE_FIELD_SIZE * worldCam.zoom);
          const heightPx = Math.max(48, sizePx * isoY);
          const centerPt = worldToScreen(allianceBuildGhost.cx + 0.5, allianceBuildGhost.cy + 0.5, vw, vh);
          preview.style.left = `${(centerPt.sx - sizePx / 2).toFixed(1)}px`;
          preview.style.top = `${(centerPt.sy - heightPx / 2).toFixed(1)}px`;
          preview.style.width = `${sizePx.toFixed(1)}px`;
          preview.style.height = `${heightPx.toFixed(1)}px`;
        }

        function applyWorldCamera(cx, cy, zoom = worldCam.zoom) {
          const clamped = clampWorldCameraState(cx, cy, zoom);
          worldCam.cx = clamped.cx;
          worldCam.cy = clamped.cy;
          worldCam.zoom = clamped.zoom;

          const readout = document.getElementById('wmCoordReadout');
          if (readout) {
            const tileX = Math.max(0, Math.min(WORLD_GRID_COLS - 1, Math.round(worldCam.cx)));
            const tileY = Math.max(0, Math.min(WORLD_GRID_ROWS - 1, Math.round(worldCam.cy)));
            readout.textContent = `[X: ${tileX}, Y: ${tileY}]`;
          }

          const zoomReadout = document.getElementById('wmZoomReadout');
          if (zoomReadout) {
            const ratio = worldCam.zoom / WORLD_CAM_DEFAULT_ZOOM;
            zoomReadout.textContent = ratio >= 9.95 ? `${ratio.toFixed(0)}×` : `${Math.round(ratio * 100)}%`;
          }

          drawWorldMapCanvas(clamped.vw, clamped.vh);
          updateProjectedWorldMarkers(clamped.vw, clamped.vh);
          renderWorldMarchSvg(clamped.vw, clamped.vh);
          renderWorldMinimapViewport(clamped.vw, clamped.vh);
          if (teleportGhost.active) {
            positionTeleportGhostElement(clamped.vw, clamped.vh);
          }
          if (allianceBuildGhost.active) {
            positionAllianceBuildGhostElement(clamped.vw, clamped.vh);
          }
        }

        function centerWorldMapOn(xPct, yPct, opts = {}) {
          const wx = (Number(xPct) / 100) * WORLD_GRID_COLS;
          const wy = (Number(yPct) / 100) * WORLD_GRID_ROWS;
          const targetZoom =
            typeof opts.zoom === 'number'
              ? opts.zoom
              : typeof opts.minZoom === 'number'
              ? Math.max(worldCam.zoom, opts.minZoom)
              : worldCam.zoom;
          setWorldCameraTarget(wx, wy, targetZoom, opts.animate !== false);
        }

        function renderWorldMinimapViewport(vw, vh) {
          const rect = document.getElementById('wmMiniViewportRect');
          if (!rect) return;
          const topLeft = screenToWorld(0, 0, vw, vh);
          const bottomRight = screenToWorld(vw, vh, vw, vh);
          const leftTile = Math.min(topLeft.wx, bottomRight.wx);
          const topTile = Math.min(topLeft.wy, bottomRight.wy);
          const visW = Math.max(1, Math.abs(bottomRight.wx - topLeft.wx));
          const visH = Math.max(1, Math.abs(bottomRight.wy - topLeft.wy));
          const scale = 120 / WORLD_GRID_COLS;
          const rx = Math.max(0, Math.min(120, leftTile * scale));
          const ry = Math.max(0, Math.min(120, topTile * scale));
          const rw = Math.max(4, Math.min(120 - rx, visW * scale));
          const rh = Math.max(4, Math.min(120 - ry, visH * scale));
          rect.setAttribute('x', rx.toFixed(1));
          rect.setAttribute('y', ry.toFixed(1));
          rect.setAttribute('width', rw.toFixed(1));
          rect.setAttribute('height', rh.toFixed(1));
        }

        function setGhostAnchor(rawX, rawY) {
          const ax = Math.max(0, Math.min(WORLD_GRID_COLS - 2, Math.round(rawX)));
          const ay = Math.max(0, Math.min(WORLD_GRID_ROWS - 2, Math.round(rawY)));
          teleportGhost.anchorX = ax;
          teleportGhost.anchorY = ay;
          teleportGhost.validation = validateGhost2x2(ax, ay);
          teleportGhost.valid = teleportGhost.validation.valid;
          renderTeleportGhostUI();
        }

        let selectedEmptyTile = null;
        let selectedWorldNodePreviewId = null;

        function getWorldNodeUnitAndResourceSummary(nodeId) {
          const info = getWorldNodeInfo(nodeId);
          if (!info) return null;
          const nState = getWorldNodeState(nodeId);
          const pos = getNodePos(nodeId);
          const march = getActiveMarchForNode(nodeId);
          const enemyOcc = getEnemyNodeOccupant(nodeId);

          const reqUnitTier = Math.max(1, Math.min(8, Math.floor(Number(info.level || 1))));
          const reqTierDef = TROOP_TIER_MAP[reqUnitTier] || TROOP_TIER_DEFS[0];
          const reqUnitCount = Math.max(2, reqUnitTier * 3);
          const reqCombatPower = enemyOcc
            ? Math.max(50, Math.round((enemyOcc.squadPower || 50) * 1.05))
            : Math.max(30, reqUnitTier * 45);

          const tiersByTroop = ensureTroopTiers();
          let highestOwnedTier = 1;
          let highestUnlockedTier = 1;
          let qualifiedUnitsOwned = 0;
          let totalOwnedSoldiers = 0;
          let totalAvailSoldiers = 0;

          for (const tk of ['slinger', 'clubman', 'dinorider']) {
            const bLvl = (state.buildings && state.buildings[tk] && state.buildings[tk].level) || 0;
            const unlockedT = getMaxUnlockedTroopTier(bLvl);
            if (unlockedT > highestUnlockedTier) highestUnlockedTier = unlockedT;

            const avail = getAvailableTroopCount(tk);
            totalAvailSoldiers += avail;

            const tMap = (tiersByTroop && tiersByTroop[tk]) || {};
            for (let t = 1; t <= 8; t++) {
              const cnt = Math.max(0, Math.floor(Number(tMap[t] || 0)));
              if (cnt > 0) {
                totalOwnedSoldiers += cnt;
                if (t > highestOwnedTier) highestOwnedTier = t;
                if (t >= reqUnitTier) qualifiedUnitsOwned += cnt;
              }
            }
          }

          const playerTierDef = TROOP_TIER_MAP[highestOwnedTier] || TROOP_TIER_DEFS[0];
          const isTierMet =
            highestOwnedTier >= reqUnitTier &&
            (qualifiedUnitsOwned >= Math.min(reqUnitCount, Math.max(1, totalOwnedSoldiers)) || reqUnitTier === 1);

          // Vorschau-Trupp (freie Helden & Soldaten) für erwartete Beute berechnen
          const busyHeroes = getDeployedHeroIds();
          const previewHeroes = HEROES_LIST.filter(
            (h) => state.heroes && state.heroes[h.id] && state.heroes[h.id].unlocked && !busyHeroes.has(h.id)
          )
            .sort((a, b) => getHeroPower(b, state.heroes[b.id]) - getHeroPower(a, state.heroes[a.id]))
            .slice(0, 3)
            .map((h) => h.id);
          const previewTroops = {
            slinger: getAvailableTroopCount('slinger'),
            clubman: getAvailableTroopCount('clubman'),
            dinorider: getAvailableTroopCount('dinorider')
          };
          const hasCombatForce = previewHeroes.length > 0 || totalAvailSoldiers > 0;
          const carryCap = computeGatherCarryCapacity(info, previewHeroes, previewTroops);
          const remaining = Math.max(0, Number(nState.remaining || 0));
          const expectedYield = Math.min(remaining, carryCap);
          const tierBonusPct = highestOwnedTier >= reqUnitTier ? Math.min(35, 8 + reqUnitTier * 3) : 0;
          const bonusYield = tierBonusPct > 0 ? Math.round(expectedYield * (tierBonusPct / 100)) : 0;
          const travelSec = getWorldMarchTravelSec(pos || info);
          const gatherSec = getWorldGatherDurationSec(
            info,
            Math.max(1, expectedYield || info.capacity),
            previewHeroes,
            previewTroops
          );
          const squadInfo = computeGatherSquadPower(
            previewHeroes,
            previewTroops,
            hasCombatForce ? 0 : info.workersNeeded
          );
          const coordX = pos ? pos.coordX : Math.round((info.xPct / 100) * WORLD_GRID_COLS);
          const coordY = pos ? pos.coordY : Math.round((info.yPct / 100) * WORLD_GRID_ROWS);

          return {
            info,
            nState,
            pos,
            march,
            enemyOcc,
            coordX,
            coordY,
            reqUnitTier,
            reqTierDef,
            reqUnitCount,
            reqCombatPower,
            highestOwnedTier,
            highestUnlockedTier,
            playerTierDef,
            qualifiedUnitsOwned,
            totalOwnedSoldiers,
            totalAvailSoldiers,
            isTierMet,
            carryCap,
            remaining,
            capacity: info.capacity,
            expectedYield,
            tierBonusPct,
            bonusYield,
            travelSec,
            gatherSec,
            squadPower: squadInfo.total,
            hasCombatForce,
            previewHeroCount: previewHeroes.length
          };
        }

        function clearWorldNodePreview() {
          if (!selectedWorldNodePreviewId) return;
          selectedWorldNodePreviewId = null;
          const popup = document.getElementById('wmNodeInfoPopup');
          if (popup) {
            popup.classList.remove('visible');
            popup.innerHTML = '';
          }
          document.querySelectorAll('.wm-node.is-resource.is-preview-selected').forEach((el) => {
            el.classList.remove('is-preview-selected');
          });
        }

        function renderWorldNodePreviewPopup() {
          const popup = document.getElementById('wmNodeInfoPopup');
          if (!popup) return;
          if (!selectedWorldNodePreviewId || teleportGhost.active || allianceBuildGhost.active) {
            popup.classList.remove('visible');
            popup.innerHTML = '';
            return;
          }
          const summary = getWorldNodeUnitAndResourceSummary(selectedWorldNodePreviewId);
          if (!summary) {
            popup.classList.remove('visible');
            popup.innerHTML = '';
            return;
          }

          const {
            info,
            march,
            enemyOcc,
            coordX,
            coordY,
            reqUnitTier,
            reqTierDef,
            reqUnitCount,
            reqCombatPower,
            highestOwnedTier,
            playerTierDef,
            qualifiedUnitsOwned,
            totalAvailSoldiers,
            isTierMet,
            carryCap,
            remaining,
            capacity,
            expectedYield,
            tierBonusPct,
            bonusYield,
            travelSec,
            gatherSec,
            squadPower,
            hasCombatForce
          } = summary;

          const resLabel = RESOURCE_LABELS[info.resource] || info.resource;
          const resColor = RESOURCE_COLORS[info.resource] || '#fbbf24';
          const activeMarches = (state.worldMarches || []).length;
          const maxMarches = getMaxWorldMarches();
          const hasSlot = activeMarches < maxMarches;
          const freePop = getFreePop();
          const canQuickStart =
            !march &&
            remaining > 0 &&
            hasSlot &&
            (enemyOcc ? hasCombatForce : hasCombatForce || freePop >= info.workersNeeded);

          const statusBadgeHtml = march
            ? `<span class="wm-nip-status is-own">⏳ Eigener Trupp im Einsatz</span>`
            : enemyOcc
            ? `<span class="wm-nip-status is-enemy">⚔ Besetzt von ${escapeHtmlMp(enemyOcc.tribeName || 'Feind')} (KK ${fmtNum(enemyOcc.squadPower || 50)})</span>`
            : remaining <= 0
            ? `<span class="wm-nip-status is-depleted">Erschöpft · Regeneriert</span>`
            : `<span class="wm-nip-status is-free">🌿 Freie Wildnis-Sammelstelle</span>`;

          popup.innerHTML = `
            <div class="wm-nip-card" style="--nip-accent:${resColor};">
              <div class="wm-nip-header">
                <div class="wm-nip-title-group">
                  <div class="wm-nip-eyebrow">
                    <span class="wm-nip-lvl-badge">Stufe ${info.level}</span>
                    <span class="wm-nip-type">Wildnis-Sammelstelle · ${resLabel}</span>
                    <span class="mono wm-nip-coord">[X: ${coordX}, Y: ${coordY}]</span>
                  </div>
                  <div class="wm-nip-title-row">
                    <h3 class="wm-nip-title">${escapeHtmlMp(info.name)}</h3>
                    ${statusBadgeHtml}
                  </div>
                </div>
                <button type="button" class="wm-nip-close" data-wm-preview-close="1" aria-label="Infofenster schließen">×</button>
              </div>

              <div class="wm-nip-grid">
                <div class="wm-nip-section is-resources">
                  <div class="wm-nip-sec-head">
                    <span class="wm-nip-sec-label">Zu erwartende Ressourcen</span>
                    <span class="mono wm-nip-sec-tag" style="color:${resColor};">Vorrat ${fmtNum(remaining)} / ${fmtNum(capacity)}</span>
                  </div>
                  <div class="wm-nip-res-main">
                    <span class="wm-nip-res-yield mono" style="color:${resColor};">
                      +${fmtNum(expectedYield)} ${resLabel}
                    </span>
                    ${
                      bonusYield > 0
                        ? `<span class="wm-nip-res-bonus mono" title="Stufen-Effizienzbonus durch Einheiten ab Stufe ${reqUnitTier}">+${fmtNum(bonusYield)} Bonus (+${tierBonusPct}%)</span>`
                        : `<span class="wm-nip-res-cap mono">Traglast max. ${fmtNum(carryCap)}</span>`
                    }
                  </div>
                  <div class="wm-nip-meta-line mono">
                    <span>Marsch: ${fmtDuration(travelSec)}</span>
                    <span>·</span>
                    <span>Sammelzeit: ~${fmtDuration(gatherSec)}</span>
                  </div>
                </div>

                <div class="wm-nip-section is-units ${isTierMet ? 'is-met' : 'is-warn'}">
                  <div class="wm-nip-sec-head">
                    <span class="wm-nip-sec-label">Erforderliche Stufe der Einheiten</span>
                    <span class="wm-nip-req-pill ${isTierMet ? 'met' : 'warn'}">
                      ${isTierMet ? '✓ Erfüllt' : `⚠ St. ${reqUnitTier} nötig`}
                    </span>
                  </div>
                  <div class="wm-nip-unit-req">
                    <strong class="wm-nip-tier-name" style="color:${reqTierDef.color || '#fde68a'};">
                      Stufe ${reqUnitTier} · Kat. ${reqTierDef.roman} (${reqTierDef.title})
                    </strong>
                    <span class="mono wm-nip-power-req">
                      Mind. ${reqUnitCount} Einheiten · Empf. KK ${fmtNum(reqCombatPower)}
                    </span>
                  </div>
                  <div class="wm-nip-player-tier mono">
                    <span>Deine Einheiten: <strong>bis St. ${highestOwnedTier} (Kat. ${playerTierDef.roman})</strong></span>
                    <span>·</span>
                    <span>${fmtNum(qualifiedUnitsOwned)}× St.${reqUnitTier}+ (${fmtNum(totalAvailSoldiers)} frei)</span>
                  </div>
                </div>
              </div>

              <div class="wm-nip-actions">
                <button
                  type="button"
                  class="wm-nip-btn-primary"
                  data-wm-preview-attack="${info.id}"
                >
                  ${
                    march
                      ? 'Trupp-Status & Rückruf öffnen'
                      : enemyOcc
                      ? `⚔ Trupp wählen & Angriff vorbereiten`
                      : `🌿 Sammeln`
                  }
                </button>
                ${
                  !march && remaining > 0
                    ? `<button
                        type="button"
                        class="wm-nip-btn-quick"
                        data-wm-preview-quick-launch="${info.id}"
                        ${canQuickStart ? '' : 'disabled'}
                        title=" Direkt mit bestem verfügbaren Trupp starten (KK ${fmtNum(squadPower)})"
                      >
                        ⚡ Direkt starten (KK ${fmtNum(squadPower)})
                      </button>`
                    : ''
                }
              </div>
            </div>
          `;
          popup.classList.add('visible');
        }

        function selectWorldNodePreview(nodeId) {
          const info = getWorldNodeInfo(nodeId);
          if (!info) return;
          clearEmptyTileSelection();
          selectedWorldNodePreviewId = nodeId;
          renderWorldNodePreviewPopup();
          document.querySelectorAll('.wm-node.is-resource[data-wm-node]').forEach((el) => {
            el.classList.toggle('is-preview-selected', el.getAttribute('data-wm-node') === String(nodeId));
          });
        }

        function clearEmptyTileSelection() {
          selectedEmptyTile = null;
          const bar = document.getElementById('wmEmptyTileBar');
          if (bar) bar.classList.remove('visible');
        }

        function renderEmptyTileBar() {
          const bar = document.getElementById('wmEmptyTileBar');
          if (!bar) return;
          if (!selectedEmptyTile || teleportGhost.active || allianceBuildGhost.active) {
            bar.classList.remove('visible');
            return;
          }
          const { ax, ay } = selectedEmptyTile;
          const check = validateGhost2x2(ax, ay);
          const tpCount = (state.inventory && state.inventory.teleportItem) || 0;
          const coordEl = document.getElementById('wmEmptyTileCoord');
          const subEl = document.getElementById('wmEmptyTileSub');
          const ctaBtn = document.getElementById('btnWmEmptyTeleport');
          const ctaLabel = document.getElementById('wmEmptyTpBtnLabel');
          if (coordEl) coordEl.textContent = `[X: ${ax}, Y: ${ay}]`;
          if (subEl) {
            subEl.textContent = check.valid
              ? `2×2 Fläche frei · ${tpCount}× Teleport-Item verfügbar`
              : `2×2 Prüfung: ${check.reason}`;
          }
          if (ctaLabel) {
            ctaLabel.textContent = `Siedlung teleportieren (${tpCount})`;
          }
          if (ctaBtn) {
            ctaBtn.disabled = false;
          }
          bar.classList.add('visible');
        }

        function selectWorldEmptyTile(wx, wy) {
          const ax = Math.max(0, Math.min(WORLD_GRID_COLS - 2, Math.floor(wx - 0.5)));
          const ay = Math.max(0, Math.min(WORLD_GRID_ROWS - 2, Math.floor(wy - 0.5)));
          selectedEmptyTile = { ax, ay };
          SoundFX.play('tap');
          renderEmptyTileBar();
        }

        function enterTeleportGhostMode(targetAx, targetAy) {
          clearEmptyTileSelection();
          if (allianceBuildGhost.active) {
            allianceBuildGhost.active = false;
            allianceBuildGhost.dragging = false;
          }
          const home = getHomePos();
          teleportGhost.active = true;
          const startX =
            typeof targetAx === 'number' && Number.isFinite(targetAx)
              ? Math.floor(targetAx)
              : worldCam.initialized
              ? Math.floor(worldCam.cx) - 1
              : home.tileX + 2;
          const startY =
            typeof targetAy === 'number' && Number.isFinite(targetAy)
              ? Math.floor(targetAy)
              : worldCam.initialized
              ? Math.floor(worldCam.cy) - 1
              : home.tileY;
          setGhostAnchor(startX, startY);
          // Zoome angenehm nah an das 1×1-Kachelraster heran, damit 2×2-Platzierung präzise ist
          const comfortableZoom = Math.max(worldCam.zoom, 22);
          setWorldCameraTarget(teleportGhost.anchorX + 1, teleportGhost.anchorY + 1, comfortableZoom, true);
          SoundFX.play('tap');
          renderWorldMap();
        }

        function exitTeleportGhostMode() {
          teleportGhost.active = false;
          teleportGhost.dragging = false;
          clearEmptyTileSelection();
          renderWorldMap();
        }

        async function confirmTeleportGhost() {
          if (!teleportGhost.active) return;
          const targetX = teleportGhost.anchorX;
          const targetY = teleportGhost.anchorY;
          const check = validateGhost2x2(targetX, targetY);
          if (!check.valid) {
            SoundFX.play('error');
            showToast(`Ungültige Position: ${check.reason}`, 'err');
            return;
          }
          const tpItems = (state.inventory && state.inventory.teleportItem) || 0;
          if (tpItems <= 0) {
            SoundFX.play('error');
            showToast('Kein Siedlungs-Teleport-Item mehr im Inventar.', 'err');
            return;
          }

          // Serverseitige atomare 2x2-Prüfung gegen andere Spielerdörfer
          if (window.DinoMultiplayer) {
            const srvResp = await window.DinoMultiplayer.teleportSettlement({
              bonfireLevel: state.buildings.bonfire.level,
              power: computeVillagePowerMp(),
              tileX: targetX,
              tileY: targetY
            });
            if (srvResp && !srvResp.ok) {
              SoundFX.play('error');
              showToast(srvResp.reason || 'Diese 2×2-Fläche wurde gerade belegt.', 'err');
              renderWorldMap();
              return;
            }
          }

          state.inventory.teleportItem -= 1;
          state.homeTile = { x: targetX, y: targetY };
          teleportGhost.active = false;
          teleportGhost.dragging = false;
          const home = getHomePos();
          SoundFX.play('horn');
          showToast(`Siedlung nach [X: ${home.coordX}, Y: ${home.coordY}] teleportiert!`, 'ok');
          saveState();
          renderAll();
          centerWorldMapOn(home.xPct, home.yPct, { animate: true });
        }

        function setAllianceGhostPos(rawX, rawY) {
          const tx = Math.max(ALLIANCE_FIELD_HALF + 1, Math.min(WORLD_GRID_COLS - ALLIANCE_FIELD_HALF - 2, Math.round(rawX)));
          const ty = Math.max(ALLIANCE_FIELD_HALF + 1, Math.min(WORLD_GRID_ROWS - ALLIANCE_FIELD_HALF - 2, Math.round(rawY)));
          allianceBuildGhost.cx = tx;
          allianceBuildGhost.cy = ty;
          allianceBuildGhost.validation = validateAlliancePlacement(allianceBuildGhost.kind, tx, ty);
          allianceBuildGhost.valid = Boolean(allianceBuildGhost.validation && allianceBuildGhost.validation.valid);
          renderAllianceBuildGhostUI();
        }

        function enterAlliancePlacementMode(kind) {
          const mode = kind === 'totem' ? 'totem' : 'hq';
          const myAli = getMyAllianceLive();
          if (!myAli) {
            showToast('Tritt zuerst einer Allianz bei.', 'err');
            return;
          }
          if (teleportGhost.active) {
            teleportGhost.active = false;
            teleportGhost.dragging = false;
          }
          allianceBuildGhost.active = true;
          allianceBuildGhost.kind = mode;
          allianceBuildGhost.submitting = false;

          // Günstige Startposition: für Totem direkt neben dem HQ (oder letztem Totem), für HQ nahe eigenem Dorf
          const home = getHomePos();
          let startX = home.tileX + 8;
          let startY = home.tileY;
          if (mode === 'totem' && myAli.hq) {
            const lastAnchor =
              Array.isArray(myAli.totems) && myAli.totems.length > 0
                ? myAli.totems[myAli.totems.length - 1]
                : myAli.hq;
            startX = lastAnchor.tileX + 12;
            startY = lastAnchor.tileY;
          }
          setAllianceGhostPos(startX, startY);
          // Zoom ~10, damit ein 15×15-Feld komplett auf dem Bildschirm sichtbar ist
          setWorldCameraTarget(allianceBuildGhost.cx + 0.5, allianceBuildGhost.cy + 0.5, 10, true);
          SoundFX.play('tap');
          renderWorldMap();
        }

        function exitAlliancePlacementMode() {
          allianceBuildGhost.active = false;
          allianceBuildGhost.dragging = false;
          allianceBuildGhost.submitting = false;
          renderWorldMap();
        }

        function renderAllianceBuildGhostUI() {
          const ghostLayer = document.getElementById('wmGhostLayer');
          const bar = document.getElementById('wmAllianceBuildBar');
          syncWorldMap3DEntities();

          if (!allianceBuildGhost.active) {
            if (bar) bar.classList.remove('visible');
            if (!teleportGhost.active && ghostLayer) ghostLayer.innerHTML = '';
            return;
          }

          if (bar) bar.classList.add('visible');
          const { vw, vh } = getWorldViewportSize();
          const isoY = getWorldIsoYScale();
          const v =
            allianceBuildGhost.validation ||
            validateAlliancePlacement(allianceBuildGhost.kind, allianceBuildGhost.cx, allianceBuildGhost.cy);
          const isTotem = allianceBuildGhost.kind === 'totem';
          const label = isTotem ? 'Allianz-Totempfahl (15×15)' : 'Allianz-Hauptstützpunkt (HQ)';
          const sizePx = Math.max(64, ALLIANCE_FIELD_SIZE * worldCam.zoom);
          const heightPx = Math.max(48, sizePx * isoY);
          const centerPt = worldToScreen(allianceBuildGhost.cx + 0.5, allianceBuildGhost.cy + 0.5, vw, vh);
          const leftPx = centerPt.sx - sizePx / 2;
          const topPx = centerPt.sy - heightPx / 2;

          if (ghostLayer) {
            const capNote =
              isTotem && v.capturedNodes.length > 0
                ? ` · ${v.capturedNodes.length} Sammelstelle${v.capturedNodes.length === 1 ? '' : 'n'} im 15×15-Feld`
                : '';
            ghostLayer.innerHTML = `
              <div
                class="wm-ghost-15x15 ${v.valid ? 'is-valid' : 'is-invalid'} ${allianceBuildGhost.dragging ? 'dragging' : ''}"
                id="wmAliGhostPreview"
                style="left:${leftPx.toFixed(1)}px; top:${topPx.toFixed(1)}px; width:${sizePx.toFixed(1)}px; height:${heightPx.toFixed(1)}px;"
              >
                <div class="wm-ghost-15x15-core">
                  <span>${isTotem ? 'TOTEM' : 'HQ'}</span>
                </div>
                <span class="wm-ghost-badge">${v.valid ? `✓ 15×15 [${allianceBuildGhost.cx}, ${allianceBuildGhost.cy}]${capNote}` : `✕ ${escapeHtmlMp(v.reason)}`}</span>
                <span class="wm-ghost-drag-hint">15×15 Ziehen oder Tippen</span>
              </div>
            `;
          }

          const statusEl = document.getElementById('wmAliBuildStatusText');
          const coordEl = document.getElementById('wmAliBuildCoordText');
          const helpEl = document.getElementById('wmAliBuildHelpText');
          const confirmBtn = document.getElementById('btnWmAliBuildConfirm');

          if (statusEl) {
            statusEl.className = 'wm-tp-status-pill ' + (v.valid ? 'valid' : 'invalid');
            statusEl.textContent = v.valid
              ? `✓ ${label} gültig`
              : `✕ ${v.reason || 'Position nicht erlaubt'}`;
          }
          if (coordEl) {
            coordEl.textContent = `Zentrum [${allianceBuildGhost.cx}, ${allianceBuildGhost.cy}] · 15×15`;
          }
          if (helpEl) {
            if (isTotem) {
              helpEl.textContent =
                v.capturedNodes.length > 0
                  ? `${v.capturedNodes.length} Allianz-Sammelstelle${v.capturedNodes.length === 1 ? '' : 'n'} im 15×15-Gebiet (${v.newlyCaptured} neu für euer Allianz-Lager).`
                  : 'Ziehe das 15×15-Feld an eine Allianz-Sammelstelle (muss an HQ oder bestehenden Totempfahl anschließen).';
            } else {
              helpEl.textContent =
                'Ziehe die Vorschau oder tippe auf ein freies Feld. Von diesem HQ aus errichtet ihr eure 15×15 Allianz-Totempfähle.';
            }
          }
          if (confirmBtn) {
            confirmBtn.disabled = !v.valid || allianceBuildGhost.submitting;
            confirmBtn.textContent = allianceBuildGhost.submitting
              ? 'Wird errichtet...'
              : isTotem
              ? 'Totempfahl errichten'
              : 'Hauptstützpunkt errichten';
          }
        }

        async function confirmAllianceBuildGhost() {
          if (!allianceBuildGhost.active || allianceBuildGhost.submitting) return;
          const v = validateAlliancePlacement(allianceBuildGhost.kind, allianceBuildGhost.cx, allianceBuildGhost.cy);
          if (!v.valid) {
            SoundFX.play('error');
            showToast(v.reason || 'Ungültige Position.', 'err');
            return;
          }
          if (!window.DinoMultiplayer) {
            showToast('Multiplayer-Verbindung nicht bereit.', 'err');
            return;
          }
          allianceBuildGhost.submitting = true;
          renderAllianceBuildGhostUI();
          const res =
            allianceBuildGhost.kind === 'totem'
              ? await window.DinoMultiplayer.buildAllianceTotem(allianceBuildGhost.cx, allianceBuildGhost.cy)
              : await window.DinoMultiplayer.buildAllianceHQ(allianceBuildGhost.cx, allianceBuildGhost.cy);
          allianceBuildGhost.submitting = false;

          if (!res || !res.ok) {
            SoundFX.play('error');
            showToast((res && res.error) || 'Bau fehlgeschlagen.', 'err');
            renderAllianceBuildGhostUI();
            return;
          }

          const builtKind = allianceBuildGhost.kind;
          const bx = allianceBuildGhost.cx;
          const by = allianceBuildGhost.cy;
          allianceBuildGhost.active = false;
          allianceBuildGhost.dragging = false;
          SoundFX.play('horn');
          if (builtKind === 'totem') {
            const cap = Number(res.capturedCount || 0);
            showToast(
              cap > 0
                ? `Allianz-Totempfahl bei [${bx}, ${by}] errichtet! ${cap} Allianz-Sammelstelle${cap === 1 ? '' : 'n'} sammeln nun fürs Allianz-Lager.`
                : `Allianz-Totempfahl (15×15) bei [${bx}, ${by}] errichtet!`,
              'ok'
            );
          } else {
            showToast(`Allianz-Hauptstützpunkt bei [${bx}, ${by}] errichtet!`, 'ok');
          }
          renderWorldMap();
        }

        function syncWorldMap3DEntities() {
          if (!isWorldMap3DReady()) return;
          const now = Date.now();
          const home = getHomePos();
          const ownUid = mpWorld.session ? mpWorld.session.uid : null;
          const settlements = [
            {
              id: 'home',
              isOwn: true,
              wx: home.wx,
              wy: home.wy,
              bonfireLevel: state.buildings.bonfire.level,
              tribeName: (mpWorld.session && mpWorld.session.tribeName) || 'Meine Siedlung'
            }
          ];
          for (const pl of mpWorld.settlements || []) {
            if (ownUid && pl.uid === ownUid) continue;
            settlements.push({
              id: String(pl.uid),
              isOwn: false,
              wx: Number(pl.tileX) + 1,
              wy: Number(pl.tileY) + 1,
              bonfireLevel: Number(pl.bonfireLevel) || 1,
              tribeName: pl.tribeName || 'Fremdstamm'
            });
          }

          const nodes = [];
          for (const def of WORLD_NODES) {
            const info = getWorldNodeInfo(def.id);
            const nState = getWorldNodeState(def.id);
            const pos = getNodePos(def.id);
            if (!info || !pos) continue;
            const march = getActiveMarchForNode(def.id);
            const enemyOcc = getEnemyNodeOccupant(def.id);
            nodes.push({
              id: def.id,
              resource: info.resource,
              level: info.level,
              wx: pos.wx,
              wy: pos.wy,
              depleted: nState.remaining <= 0 && !march,
              activeGather: Boolean(march),
              enemyOccupied: Boolean(enemyOcc && !march)
            });
          }

          const dinos = [];
          for (const dDef of WORLD_DINOS) {
            const dState = getWorldDinoState(dDef.id);
            const sp = getDinoSpecies(dState.speciesId);
            const pos = getDinoPos(dDef.id);
            if (!sp || !pos) continue;
            const march = getActiveMarchForDino(dDef.id);
            dinos.push({
              id: dDef.id,
              speciesId: sp.id,
              level: dState.level,
              accent: sp.accent,
              wx: pos.wx,
              wy: pos.wy,
              respawning: dState.respawnAt > now && !march,
              activeHunt: Boolean(march)
            });
          }

          const allianceStructures = [];
          for (const ali of mpWorld.alliances || []) {
            const col = ali.emblemColor || '#ea580c';
            if (ali.hq) {
              allianceStructures.push({
                id: `hq:${ali.allianceId}`,
                kind: 'hq',
                allianceId: ali.allianceId,
                tag: ali.tag,
                color: col,
                wx: Number(ali.hq.tileX) + 0.5,
                wy: Number(ali.hq.tileY) + 0.5,
                fieldSize: ALLIANCE_FIELD_SIZE
              });
            }
            for (const t of ali.totems || []) {
              allianceStructures.push({
                id: `${ali.allianceId}|${t.totemId}`,
                kind: 'totem',
                allianceId: ali.allianceId,
                tag: ali.tag,
                color: col,
                wx: Number(t.tileX) + 0.5,
                wy: Number(t.tileY) + 0.5,
                fieldSize: ALLIANCE_FIELD_SIZE
              });
            }
          }

          const allianceNodes = (mpWorld.allianceNodes || []).map((an) => ({
            id: an.nodeId,
            resource: an.resource,
            wx: Number(an.tileX) + 0.5,
            wy: Number(an.tileY) + 0.5,
            ownerColor: an.ownerEmblemColor || null
          }));

          // Aktive Märsche (nur solange der Trupp unterwegs ist) an die 3D-Weltkarte übergeben
          const marches3D = [];
          for (const march of state.worldMarches || []) {
            if (!isMarchActivelyTraveling(march, now)) continue;
            const isHunt = march.kind === 'hunt';
            const isVolcano = march.kind === 'volcano';
            const livePos = isVolcano ? VOLCANO_POS : isHunt ? getDinoPos(march.dinoId) : getNodePos(march.nodeId);
            const txPct = typeof march.targetX === 'number' ? march.targetX : livePos ? livePos.xPct : null;
            const tyPct = typeof march.targetY === 'number' ? march.targetY : livePos ? livePos.yPct : null;
            if (txPct === null || tyPct === null) continue;
            const targetWx = (txPct / 100) * WORLD_GRID_COLS;
            const targetWy = (tyPct / 100) * WORLD_GRID_ROWS;
            const isBack = march.phase === 'marching_back';
            const color = isBack ? '#4ade80' : isVolcano ? '#f97316' : isHunt ? '#f87171' : '#fbbf24';
            marches3D.push({
              id: String(march.id),
              fromWx: isBack ? targetWx : home.wx,
              fromWy: isBack ? targetWy : home.wy,
              toWx: isBack ? home.wx : targetWx,
              toWy: isBack ? home.wy : targetWy,
              startedAt: Number(march.startedAt),
              endsAt: Number(march.phaseEndsAt),
              color
            });
          }
          for (const om of mpWorld.marches || []) {
            if (ownUid && om.uid === ownUid) continue;
            if (om.status !== 'active' || now >= (om.endsAt || 0)) continue;
            marches3D.push({
              id: `mp:${om.marchId || om.uid}`,
              fromWx: (Number(om.fromX) / 100) * WORLD_GRID_COLS,
              fromWy: (Number(om.fromY) / 100) * WORLD_GRID_ROWS,
              toWx: (Number(om.toX) / 100) * WORLD_GRID_COLS,
              toWy: (Number(om.toY) / 100) * WORLD_GRID_ROWS,
              startedAt: Number(om.startedAt || now),
              endsAt: Number(om.endsAt || now + 10000),
              color: '#38bdf8'
            });
          }

          const volcanoState = getVolcanoState();
          window.WorldMap3D.syncEntities({
            settlements,
            nodes,
            dinos,
            volcano: {
              phase: volcanoState.phase,
              holderStatus: getVolcanoHolderStatus(volcanoState)
            },
            teleportGhost: {
              active: Boolean(teleportGhost.active),
              anchorX: teleportGhost.anchorX,
              anchorY: teleportGhost.anchorY,
              valid: Boolean(teleportGhost.valid)
            },
            allianceStructures,
            allianceNodes,
            allianceBuildGhost: {
              active: Boolean(allianceBuildGhost.active),
              kind: allianceBuildGhost.kind,
              cx: allianceBuildGhost.cx + 0.5,
              cy: allianceBuildGhost.cy + 0.5,
              fieldSize: ALLIANCE_FIELD_SIZE,
              valid: Boolean(allianceBuildGhost.valid)
            },
            marches: marches3D
          });
        }

        function renderTeleportGhostUI() {
          const ghostLayer = document.getElementById('wmGhostLayer');
          const tpBar = document.getElementById('wmTeleportBar');
          const tpBtn = document.getElementById('btnWmTeleportMode');
          const tpBtnLabel = document.getElementById('wmTpBtnLabel');
          const tpCount = (state.inventory && state.inventory.teleportItem) || 0;

          if (tpBtn) tpBtn.classList.toggle('active', teleportGhost.active);
          if (tpBtnLabel) tpBtnLabel.textContent = teleportGhost.active ? 'Aktiv' : `Teleport (${tpCount})`;

          syncWorldMap3DEntities();

          if (!teleportGhost.active) {
            if (ghostLayer && !allianceBuildGhost.active) ghostLayer.innerHTML = '';
            if (tpBar) tpBar.classList.remove('visible');
            return;
          }

          if (tpBar) tpBar.classList.add('visible');

          const { vw, vh } = getWorldViewportSize();
          const isoY = getWorldIsoYScale();
          const v = teleportGhost.validation || validateGhost2x2(teleportGhost.anchorX, teleportGhost.anchorY);
          const coordX = teleportGhost.anchorX;
          const coordY = teleportGhost.anchorY;
          const freeCount = v.cells.filter((c) => c.free).length;
          const strokeCol = v.valid ? '#86efac' : '#fca5a5';
          const fillCol = v.valid ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.42)';
          const sizePx = Math.max(38, 2 * worldCam.zoom);
          const heightPx = Math.max(30, sizePx * isoY);
          const centerPt = worldToScreen(teleportGhost.anchorX + 1, teleportGhost.anchorY + 1, vw, vh);
          const leftPx = centerPt.sx - sizePx / 2;
          const topPx = centerPt.sy - heightPx / 2;

          const cellsHtml = v.cells
            .map((c) => `<div class="wm-ghost-cell ${c.free ? 'cell-free' : 'cell-blocked'}"></div>`)
            .join('');

          if (ghostLayer) {
            ghostLayer.innerHTML = `
              <div
                class="wm-ghost-2x2 ${v.valid ? 'is-valid' : 'is-invalid'} ${teleportGhost.dragging ? 'dragging' : ''}"
                id="wmGhostPreview"
                style="left:${leftPx.toFixed(1)}px; top:${topPx.toFixed(1)}px; width:${sizePx.toFixed(1)}px; height:${heightPx.toFixed(1)}px;"
              >
                ${cellsHtml}
                <div class="wm-ghost-silhouette">
                  <svg width="42" height="42" viewBox="0 0 56 56" fill="none" aria-hidden="true">
                    <rect x="6" y="10" width="44" height="36" rx="6" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2" stroke-dasharray="4 2"/>
                    <path d="M15 36 L22 22 L29 36 Z" fill="${strokeCol}" opacity="0.85"/>
                    <path d="M29 36 L36 24 L42 36 Z" fill="${strokeCol}" opacity="0.7"/>
                    <path d="M28 14 C31 18 33 21 33 25 A5 5 0 1 1 23 25 C23 21 25 18 28 14 Z" fill="${v.valid ? '#fde047' : '#f87171'}" />
                  </svg>
                </div>
                <span class="wm-ghost-badge">${v.valid ? `✓ Frei [${coordX}, ${coordY}]` : `✕ Belegt (${freeCount}/4)`}</span>
                <span class="wm-ghost-drag-hint">2×2 Ziehen</span>
              </div>
            `;
          }

          const statusEl = document.getElementById('wmTpStatusText');
          const coordEl = document.getElementById('wmTpCoordText');
          const helpEl = document.getElementById('wmTpHelpText');
          const confirmBtn = document.getElementById('btnWmTpConfirm');

          if (statusEl) {
            statusEl.className = 'wm-tp-status-pill ' + (v.valid ? 'valid' : 'invalid');
            statusEl.textContent = v.valid
              ? `✓ Alle 4 Kacheln frei (2×2 gültig)`
              : `✕ Blockiert (${freeCount}/4 frei · ${v.reason})`;
          }
          if (coordEl) {
            coordEl.textContent = `Raster [${coordX}, ${coordY}] / 1200×1200`;
          }
          if (helpEl) {
            helpEl.textContent =
              tpCount > 0
                ? `Ziehe die 2×2-Vorschau über das Raster oder tippe ein Ziel an · ${tpCount}× Teleport-Item verfügbar.`
                : 'Kein Siedlungs-Teleport mehr vorhanden — Vorschau nur zur Ansicht.';
          }
          if (confirmBtn) {
            confirmBtn.disabled = !v.valid || tpCount <= 0;
            confirmBtn.textContent =
              tpCount <= 0
                ? 'Kein Teleport-Item'
                : v.valid
                ? `Hierhin teleportieren (-1 Item)`
                : 'Ungültige Position (Rot)';
          }
        }

        function renderWorldMap() {
          const now = Date.now();
          const { vp, vw, vh } = getWorldViewportSize();
          if (!vp) return;
          const home = getHomePos();

          // 0. Marschwarteschlangen-Anzeige im Weltkarten-HUD
          const qPill = document.getElementById('wmQueuePill');
          if (qPill) {
            const activeQ = (state.worldMarches || []).length;
            const maxQ = getMaxWorldMarches();
            const nextUnlock = getNextMarchQueueUnlockLevel();
            qPill.innerHTML = `
              <span>Marschwarteschlangen <strong class="mono">${activeQ}/${maxQ}</strong></span>
              <span class="wm-q-sub">${nextUnlock ? `Nächste ab Feuer St. ${nextUnlock}` : 'Max. 5 erreicht'}</span>
            `;
          }

          // 0b. 3D-Weltkarten-Modelle (Siedlungen, 48 Sammelstellen, 40 Dinos & 2×2 Teleport-Pad) synchronisieren
          syncWorldMap3DEntities();

          // 1. Dorf-Plaketten (.wm-caption) unter jedem 3D-Modell für klare Lesbarkeit & Klickbarkeit
          const markersEl = document.getElementById('worldMapMarkers');
          const bfLvl = state.buildings.bonfire.level;
          const ownUid = mpWorld.session ? mpWorld.session.uid : null;
          const ownTribeLabel = escapeHtmlMp((mpWorld.session && mpWorld.session.tribeName) || 'Meine Siedlung');
          const volcanoState = getVolcanoState();
          const vHolderStatus = getVolcanoHolderStatus(volcanoState);
          const vIsBattle = volcanoState.phase === 'battle';
          const vCountdown = vIsBattle
            ? fmtVolcanoCountdown(volcanoState.battleEndsAt - now)
            : fmtVolcanoCountdown(volcanoState.nextBattleAt - now);
          const vRulerLabel = volcanoState.holderTribeName
            ? `👑 ${escapeHtmlMp(volcanoState.holderTribeName)}`
            : 'Vulkan-Wächter';
          const ownEpic = getBuildingEpicTierInfo(bfLvl);
          const ownEpicBadgeHtml =
            ownEpic.tier > 0
              ? `<span class="wm-epic-tier-badge tier-${ownEpic.tier}" title="Signalfeuer-Evolutionsstufe: ${ownEpic.current.title}">★${ownEpic.current.roman}</span>`
              : '';
          let markersHtml = `
            <button
              class="wm-node is-volcano ${vIsBattle ? 'is-battle' : 'is-peace'} ${vHolderStatus === 'own' ? 'is-own' : vHolderStatus === 'enemy' ? 'is-enemy' : ''}"
              data-wm-volcano="1"
              data-wx="600"
              data-wy="600"
              data-y-off="24"
              aria-label="Vulkan-Zitadelle Zentrum [600, 600]"
            >
              <div class="wm-caption">
                <div class="wm-cap-row">
                  <span class="wm-cap-lvl">${vIsBattle ? '⚔ KAMPF' : '🛡 SCHILD'}</span>
                  <span class="wm-cap-name">Vulkan-Zitadelle</span>
                </div>
                <span class="wm-cap-meta">${vRulerLabel} · ${vIsBattle ? `Endet ${vCountdown}` : `In ${vCountdown}`}</span>
              </div>
            </button>
            <button
              class="wm-node own-settlement wm-tier-${ownEpic.tier}"
              data-wm-home="1"
              data-wx="${home.wx}"
              data-wy="${home.wy}"
              data-y-off="14"
              aria-label="${ownTribeLabel} Stufe ${bfLvl} (${ownEpic.current.title})"
            >
              <div class="wm-caption">
                <div class="wm-cap-row">
                  <span class="wm-home-house-ico" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c1.8 3.2 4.5 5.4 4.5 9a4.5 4.5 0 1 1-9 0c0-2.2 1.2-4.4 2.5-6.2.4 1.6 1.2 2.4 2 2.4 0-1.8 0-3.4 0-5.2Z"/><path d="M4 20h16"/></svg></span>
                  ${ownEpicBadgeHtml}
                  <span class="wm-cap-lvl">St.${bfLvl}</span>
                  <span class="wm-cap-name">${ownTribeLabel}</span>
                </div>
                <span class="wm-cap-meta">${ownEpic.current.title} · [${home.coordX}, ${home.coordY}]</span>
              </div>
            </button>
          `;

          // Andere echte Spielerdörfer auf der gemeinsamen 1200×1200-Weltkarte (synchronisiert mit deren Signalfeuer-Stufe)
          for (const pl of mpWorld.settlements || []) {
            if (ownUid && pl.uid === ownUid) continue;
            const wx = Number(pl.tileX) + 1;
            const wy = Number(pl.tileY) + 1;
            const safeName = escapeHtmlMp(pl.tribeName || 'Fremdstamm');
            const plEpic = getBuildingEpicTierInfo(pl.bonfireLevel || 1);
            const plEpicBadge =
              plEpic.tier > 0
                ? `<span class="wm-epic-tier-badge tier-${plEpic.tier}" title="${plEpic.current.title}">★${plEpic.current.roman}</span>`
                : '';
            markersHtml += `
              <button
                class="wm-node other-settlement wm-tier-${plEpic.tier}"
                data-wm-player="${escapeHtmlMp(pl.uid)}"
                data-wx="${wx}"
                data-wy="${wy}"
                data-y-off="13"
                aria-label="Spielerstamm ${safeName} Stufe ${pl.bonfireLevel} (${plEpic.current.title})"
              >
                <div class="wm-caption">
                  <div class="wm-cap-row">
                    ${plEpicBadge}
                    <span class="wm-cap-lvl">St.${pl.bonfireLevel}</span>
                    <span class="wm-cap-name">${safeName}</span>
                  </div>
                </div>
              </button>
            `;
          }

          for (const def of WORLD_NODES) {
            const info = getWorldNodeInfo(def.id);
            const nState = getWorldNodeState(def.id);
            const pos = getNodePos(def.id);
            if (!info || !pos) continue;
            const march = getActiveMarchForNode(def.id);
            const enemyOcc = getEnemyNodeOccupant(def.id);
            const depleted = nState.remaining <= 0 && !march;
            const accent = RESOURCE_COLORS[info.resource] || '#f59e0b';
            const wx = pos.wx.toFixed(2);
            const wy = pos.wy.toFixed(2);
            let progHtml = '';
            if (march) {
              const total = Math.max(1000, march.phaseEndsAt - march.startedAt);
              const pct = Math.min(100, Math.max(4, ((now - march.startedAt) / total) * 100));
              progHtml = `<div class="wm-mini-prog"><div class="wm-mini-prog-fill" style="width:${pct.toFixed(1)}%"></div></div>`;
            }
            const subLabel = march
              ? march.phase === 'marching_out'
                ? 'Hinmarsch'
                : march.phase === 'occupying'
                ? 'Gefecht...'
                : march.phase === 'gathering'
                ? 'Sammelt...'
                : 'Rückmarsch'
              : enemyOcc
              ? `⚔ ${escapeHtmlMp(enemyOcc.tribeName || 'Feind')}`
              : `${nState.remaining} ${RESOURCE_LABELS[info.resource]}`;

            markersHtml += `
              <button
                class="wm-node is-resource ${depleted ? 'depleted' : ''} ${march ? 'active-gather' : ''} ${enemyOcc && !march ? 'occupied-enemy' : ''} ${selectedWorldNodePreviewId === def.id ? 'is-preview-selected' : ''}"
                data-wm-node="${def.id}"
                data-wx="${wx}"
                data-wy="${wy}"
                data-y-off="12"
                style="--node-accent:${accent};"
                aria-label="${info.name} Stufe ${info.level}${enemyOcc ? ` · Besetzt von ${escapeHtmlMp(enemyOcc.tribeName)}` : ''}"
              >
                <div class="wm-caption">
                  <div class="wm-cap-row">
                    <span class="wm-cap-dot"></span>
                    <span class="wm-cap-lvl">${info.level}</span>
                    <span class="wm-cap-name">${subLabel}</span>
                    <span class="wm-cap-gather-btn" data-wm-node-gather="${def.id}">${
                      march ? 'Status' : enemyOcc ? '⚔ Angriff' : 'Sammeln'
                    }</span>
                  </div>
                  ${progHtml}
                </div>
              </button>
            `;
          }

          for (const dDef of WORLD_DINOS) {
            const dState = getWorldDinoState(dDef.id);
            const sp = getDinoSpecies(dState.speciesId);
            const pos = getDinoPos(dDef.id);
            if (!sp || !pos) continue;
            const march = getActiveMarchForDino(dDef.id);
            const respawning = dState.respawnAt > now && !march;
            const wx = pos.wx.toFixed(2);
            const wy = pos.wy.toFixed(2);
            let progHtml = '';
            if (march) {
              const total = Math.max(1000, march.phaseEndsAt - march.startedAt);
              const pct = Math.min(100, Math.max(4, ((now - march.startedAt) / total) * 100));
              progHtml = `<div class="wm-mini-prog"><div class="wm-mini-prog-fill" style="width:${pct.toFixed(1)}%"></div></div>`;
            }
            const shortDino = sp.name.split('-').pop();
            const subLabel = respawning
              ? `Respawn ${fmtClock(Math.max(0, (dState.respawnAt - now) / 1000))}`
              : march
              ? march.phase === 'marching_out'
                ? 'Jagd...'
                : 'Rückmarsch'
              : shortDino;

            markersHtml += `
              <button
                class="wm-node is-dino ${respawning ? 'depleted' : ''} ${march ? 'active-hunt' : ''}"
                data-wm-dino="${dDef.id}"
                data-wx="${wx}"
                data-wy="${wy}"
                data-y-off="14"
                style="--node-accent:${sp.accent};"
                aria-label="${sp.name} Stufe ${dState.level}"
              >
                <div class="wm-caption">
                  <div class="wm-cap-row">
                    <span class="wm-cap-dot"></span>
                    <span class="wm-cap-lvl">${dState.level}</span>
                    <span class="wm-cap-name">${subLabel}</span>
                  </div>
                  ${progHtml}
                </div>
              </button>
            `;
          }

          // Allianz-Hauptstützpunkte & 15×15 Totempfähle
          const myAliLive = getMyAllianceLive();
          for (const ali of mpWorld.alliances || []) {
            const isOwnAli = Boolean(myAliLive && myAliLive.allianceId === ali.allianceId);
            const col = ali.emblemColor || '#ea580c';
            const safeTag = escapeHtmlMp(ali.tag || 'ALI');
            const safeAliName = escapeHtmlMp(ali.name || 'Allianz');
            if (ali.hq) {
              markersHtml += `
                <button
                  class="wm-node is-ali-hq ${isOwnAli ? 'is-own' : ''}"
                  data-wm-ali-hq="${escapeHtmlMp(ali.allianceId)}"
                  data-wx="${(Number(ali.hq.tileX) + 0.5).toFixed(2)}"
                  data-wy="${(Number(ali.hq.tileY) + 0.5).toFixed(2)}"
                  data-y-off="16"
                  style="--ali-accent:${col};"
                  aria-label="Allianz-Hauptstützpunkt [${safeTag}] ${safeAliName}"
                >
                  <div class="wm-caption">
                    <div class="wm-cap-row">
                      <span class="wm-cap-lvl">HQ</span>
                      <span class="wm-cap-name">[${safeTag}] ${safeAliName}</span>
                    </div>
                    <span class="wm-cap-meta">15×15 Kern · [${ali.hq.tileX}, ${ali.hq.tileY}]</span>
                  </div>
                </button>
              `;
            }
            for (let ti = 0; ti < (ali.totems || []).length; ti++) {
              const t = ali.totems[ti];
              markersHtml += `
                <button
                  class="wm-node is-ali-totem ${isOwnAli ? 'is-own' : ''}"
                  data-wm-ali-totem="${escapeHtmlMp(ali.allianceId)}|${escapeHtmlMp(t.totemId)}"
                  data-wx="${(Number(t.tileX) + 0.5).toFixed(2)}"
                  data-wy="${(Number(t.tileY) + 0.5).toFixed(2)}"
                  data-y-off="11"
                  style="--ali-accent:${col};"
                  aria-label="Allianz-Totempfahl [${safeTag}] #${ti + 1}"
                >
                  <div class="wm-caption">
                    <div class="wm-cap-row">
                      <span class="wm-cap-lvl">15×15</span>
                      <span class="wm-cap-name">[${safeTag}] Totem #${ti + 1}</span>
                    </div>
                  </div>
                </button>
              `;
            }
          }

          // Allianz-Sammelstellen auf der Weltkarte
          for (const an of mpWorld.allianceNodes || []) {
            const resAccent = RESOURCE_COLORS[an.resource] || '#fbbf24';
            const ownerCol = an.ownerEmblemColor || resAccent;
            const isOwnNode = Boolean(myAliLive && an.ownerAllianceId === myAliLive.allianceId);
            const ownerBadge = an.ownerAllianceTag ? `[${escapeHtmlMp(an.ownerAllianceTag)}]` : 'Frei';
            markersHtml += `
              <button
                class="wm-node is-ali-node ${an.ownerAllianceId ? 'is-claimed' : ''} ${isOwnNode ? 'is-own' : ''}"
                data-wm-ali-node="${escapeHtmlMp(an.nodeId)}"
                data-wx="${(Number(an.tileX) + 0.5).toFixed(2)}"
                data-wy="${(Number(an.tileY) + 0.5).toFixed(2)}"
                data-y-off="14"
                style="--node-accent:${resAccent}; --ali-accent:${ownerCol};"
                aria-label="Allianz-Sammelstelle ${escapeHtmlMp(an.name)}"
              >
                <div class="wm-caption">
                  <div class="wm-cap-row">
                    <span class="wm-cap-dot"></span>
                    <span class="wm-cap-lvl">${ownerBadge}</span>
                    <span class="wm-cap-name">${escapeHtmlMp(an.name)}</span>
                  </div>
                  <span class="wm-cap-meta">+${an.ratePerMin} ${RESOURCE_LABELS[an.resource] || an.resource}/Min</span>
                </div>
              </button>
            `;
          }
          markersEl.innerHTML = markersHtml;

          // 2. Interaktive quadratische 1:1 Minimap (1200×1200 -> 120×120)
          const miniSvg = document.getElementById('wmMinimapSvg');
          const mScale = 120 / WORLD_GRID_COLS;
          const vMiniRingColor = vIsBattle
            ? '#f97316'
            : vHolderStatus === 'own'
            ? '#4ade80'
            : '#38bdf8';
          let miniHtml = `
            <rect width="120" height="120" fill="#181412" />
            <circle cx="60" cy="60" r="15" fill="${vIsBattle ? 'rgba(249,115,22,0.34)' : 'rgba(56,189,248,0.18)'}" stroke="${vMiniRingColor}" stroke-width="1" />
            <circle cx="60" cy="60" r="6.5" fill="${vHolderStatus === 'own' ? '#22c55e' : '#ea580c'}" />
          `;
          // 15×15 Allianz-Gebiete auf der Minimap
          for (const ali of mpWorld.alliances || []) {
            const col = ali.emblemColor || '#ea580c';
            const sizeMini = Math.max(1.8, ALLIANCE_FIELD_SIZE * mScale);
            if (ali.hq) {
              const hx = (ali.hq.tileX - ALLIANCE_FIELD_HALF) * mScale;
              const hy = (ali.hq.tileY - ALLIANCE_FIELD_HALF) * mScale;
              miniHtml += `<rect x="${hx.toFixed(1)}" y="${hy.toFixed(1)}" width="${sizeMini.toFixed(1)}" height="${sizeMini.toFixed(1)}" fill="${col}" fill-opacity="0.35" stroke="${col}" stroke-width="0.9" />`;
            }
            for (const t of ali.totems || []) {
              const tx = (t.tileX - ALLIANCE_FIELD_HALF) * mScale;
              const ty = (t.tileY - ALLIANCE_FIELD_HALF) * mScale;
              miniHtml += `<rect x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" width="${sizeMini.toFixed(1)}" height="${sizeMini.toFixed(1)}" fill="${col}" fill-opacity="0.28" stroke="${col}" stroke-width="0.6" />`;
            }
          }
          for (const an of mpWorld.allianceNodes || []) {
            const ax = (an.tileX + 0.5) * mScale;
            const ay = (an.tileY + 0.5) * mScale;
            const col = an.ownerEmblemColor || '#fbbf24';
            miniHtml += `<rect x="${(ax - 1.3).toFixed(1)}" y="${(ay - 1.3).toFixed(1)}" width="2.6" height="2.6" transform="rotate(45 ${ax.toFixed(1)} ${ay.toFixed(1)})" fill="${col}" stroke="#14100d" stroke-width="0.4" />`;
          }
          for (const march of state.worldMarches || []) {
            if (march.phase !== 'marching_out' && march.phase !== 'marching_back') continue;
            const total = Math.max(1000, march.phaseEndsAt - march.startedAt);
            const prog = Math.min(1, Math.max(0, (now - march.startedAt) / total));
            if (prog >= 1) continue;
            const isHunt = march.kind === 'hunt';
            const isVolcano = march.kind === 'volcano';
            const livePos = isVolcano ? VOLCANO_POS : isHunt ? getDinoPos(march.dinoId) : getNodePos(march.nodeId);
            const tx = typeof march.targetX === 'number' ? march.targetX : livePos ? livePos.xPct : null;
            const ty = typeof march.targetY === 'number' ? march.targetY : livePos ? livePos.yPct : null;
            if (tx === null || ty === null) continue;
            const col = march.phase === 'marching_back' ? '#4ade80' : isVolcano ? '#f97316' : isHunt ? '#f87171' : '#fbbf24';
            miniHtml += `<line x1="${(home.wx * mScale).toFixed(1)}" y1="${(home.wy * mScale).toFixed(1)}" x2="${(tx * 1.2).toFixed(1)}" y2="${(ty * 1.2).toFixed(1)}" stroke="${col}" stroke-width="1.2" opacity="0.88" />`;
          }
          for (const def of WORLD_NODES) {
            const info = getWorldNodeInfo(def.id);
            const nState = getWorldNodeState(def.id);
            const enemyOcc = getEnemyNodeOccupant(def.id);
            if (!info) continue;
            const col = enemyOcc ? '#ef4444' : nState.remaining > 0 ? RESOURCE_COLORS[info.resource] : '#57534e';
            miniHtml += `<circle cx="${(info.xPct * 1.2).toFixed(1)}" cy="${(info.yPct * 1.2).toFixed(1)}" r="${enemyOcc ? '2.3' : '1.85'}" fill="${col}" />`;
          }
          for (const dDef of WORLD_DINOS) {
            const dState = getWorldDinoState(dDef.id);
            const col = dState.respawnAt > now ? '#57534e' : '#f87171';
            miniHtml += `<circle cx="${(dState.xPct * 1.2).toFixed(1)}" cy="${(dState.yPct * 1.2).toFixed(1)}" r="1.85" fill="${col}" />`;
          }
          for (const pl of mpWorld.settlements || []) {
            if (ownUid && pl.uid === ownUid) continue;
            const mx = (Number(pl.tileX) + 1) * mScale;
            const my = (Number(pl.tileY) + 1) * mScale;
            miniHtml += `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="2.8" fill="#38bdf8" stroke="#082f49" stroke-width="0.9" />`;
          }
          miniHtml += `<circle cx="${(home.wx * mScale).toFixed(1)}" cy="${(home.wy * mScale).toFixed(1)}" r="3.4" fill="#4ade80" stroke="#052e16" stroke-width="1" />`;
          miniHtml += `<rect id="wmMiniViewportRect" x="0" y="0" width="24" height="24" fill="rgba(245,239,230,0.1)" stroke="#f5efe6" stroke-width="1.2" rx="1.5" />`;
          miniSvg.innerHTML = miniHtml;

          // 3. Kamera anwenden (zeichnet Canvas, projiziert Marker, Marsch-SVG & Minimap-Rechteck)
          if (!worldCam.initialized && vp.clientWidth > 0) {
            worldCam.initialized = true;
            setWorldCameraTarget(home.wx, home.wy, WORLD_CAM_DEFAULT_ZOOM, false);
          } else {
            applyWorldCamera(worldCam.cx, worldCam.cy, worldCam.zoom);
          }

          // 4. Ghost-Teleport-Modus, Allianz-Bau-Modus oder Marsch-Warteschlange
          renderTeleportGhostUI();
          renderAllianceBuildGhostUI();

          const marchBar = document.getElementById('wmMarchBar');
          const hintStrip = document.getElementById('wmHintStrip');
          const marches = state.worldMarches || [];
          if (teleportGhost.active || allianceBuildGhost.active) {
            marchBar.classList.remove('visible');
            hintStrip.style.display = 'none';
          } else if (marches.length === 0) {
            marchBar.classList.remove('visible');
            marchBar.innerHTML = '';
            hintStrip.style.display = 'block';
          } else {
            hintStrip.style.display = 'none';
            marchBar.classList.add('visible');
            marchBar.innerHTML = marches
              .map((m) => {
                const rem = Math.max(0, (m.phaseEndsAt - now) / 1000);
                if (m.kind === 'volcano') {
                  const soldCnt = (m.troops?.slinger || 0) + (m.troops?.clubman || 0) + (m.troops?.dinorider || 0);
                  const hCnt = (m.heroes || []).length;
                  const phaseText =
                    m.phase === 'marching_out'
                      ? `${m.isReinforce ? 'Verstärkung' : 'Sturmangriff'} (${hCnt} Helden · ${soldCnt} Soldaten)`
                      : m.phase === 'attacking'
                      ? 'Gefecht um die Vulkan-Zitadelle...'
                      : `Rückmarsch (${hCnt} Helden · ${soldCnt} Soldaten)`;
                  return `
                    <div class="wm-march-card is-volcano" data-wm-focus-volcano="1">
                      <div class="wm-march-meta">
                        <div class="wm-march-title">
                          <span style="color:#fed7aa;">🌋 Vulkan-Zitadelle [600, 600]</span>
                          <span class="mono">${fmtClock(rem)}</span>
                        </div>
                        <div class="wm-march-phase">${phaseText}</div>
                      </div>
                      ${
                        m.phase === 'marching_out'
                          ? `<button class="wm-recall-btn" data-wm-recall="${m.id}">Zurück</button>`
                          : `<span class="mono" style="font-size:11px; color:var(--state-ok); font-weight:700;">${m.phase === 'attacking' ? 'Kampf' : 'Heimweg'}</span>`
                      }
                    </div>
                  `;
                }
                if (m.kind === 'hunt') {
                  const sp = getDinoSpecies(m.speciesId);
                  const dDef = getWorldDinoDef(m.dinoId);
                  if (!sp || !dDef) return '';
                  const soldCnt = (m.troops?.slinger || 0) + (m.troops?.clubman || 0) + (m.troops?.dinorider || 0);
                  const hCnt = (m.heroes || []).length;
                  const phaseText =
                    m.phase === 'marching_out'
                      ? `Jagd-Hinmarsch (${hCnt} Helden · ${soldCnt} Soldaten)`
                      : m.outcome && m.outcome.victory
                      ? `Rückmarsch mit Beute (Sieg!)`
                      : m.outcome
                      ? `Rückzug zur Siedlung`
                      : `Rückmarsch (${hCnt} Helden · ${soldCnt} Soldaten)`;
                  return `
                    <div class="wm-march-card is-hunt" data-wm-focus-dino="${dDef.id}">
                      <div class="wm-march-meta">
                        <div class="wm-march-title">
                          <span style="color:#fecaca;">Jagd: ${sp.name} (St. ${m.dinoLevel})</span>
                          <span class="mono">${fmtClock(rem)}</span>
                        </div>
                        <div class="wm-march-phase">${phaseText}</div>
                      </div>
                      ${
                        m.phase !== 'marching_back'
                          ? `<button class="wm-recall-btn" data-wm-recall="${m.id}">Zurück</button>`
                          : m.battleId
                          ? `<button class="battle-watch-btn" data-open-battle="${m.battleId}">Kampf-Log</button>`
                          : `<span class="mono" style="font-size:11px; color:var(--state-ok); font-weight:700;">Heimweg</span>`
                      }
                    </div>
                  `;
                }

                const info = getWorldNodeInfo(m.nodeId);
                const nodeTitle = m.targetName || (info ? info.name : 'Sammelstelle');
                const nodeLvl = m.targetLevel || (info ? info.level : 1);
                const resKey = m.targetResource || (info ? info.resource : 'wood');
                const hCnt = (m.heroes || []).length;
                const soldCnt = (m.troops?.slinger || 0) + (m.troops?.clubman || 0) + (m.troops?.dinorider || 0);
                const squadLabel =
                  hCnt > 0 || soldCnt > 0
                    ? `${hCnt} Helden · ${soldCnt} Soldaten`
                    : `${m.workers || 1} Sammler`;
                const phaseText =
                  m.phase === 'marching_out'
                    ? `Hinmarsch (${squadLabel})`
                    : m.phase === 'occupying'
                    ? `Sammelstelle sichern / PvP...`
                    : m.phase === 'gathering'
                    ? `Sammelt ${RESOURCE_LABELS[resKey]} (${squadLabel})`
                    : `Rückmarsch (+${m.carriedAmount} ${RESOURCE_LABELS[resKey]})`;
                return `
                  <div class="wm-march-card" data-wm-focus-node="${m.nodeId}">
                    <div class="wm-march-meta">
                      <div class="wm-march-title">
                        <span>${nodeTitle} (St. ${nodeLvl})</span>
                        <span class="mono">${fmtClock(rem)}</span>
                      </div>
                      <div class="wm-march-phase">${phaseText}</div>
                    </div>
                    ${
                      m.phase !== 'marching_back'
                        ? `<button class="wm-recall-btn" data-wm-recall="${m.id}">Zurück</button>`
                        : `<span class="mono" style="font-size:11px; color:var(--state-ok); font-weight:700;">Heimweg</span>`
                    }
                  </div>
                `;
              })
              .join('');
          }
          renderWorldNodePreviewPopup();
        }

        /* =====================================================================
           10. DETAIL-POPUPS (GEBÄUDE, FORSCHUNG & WELTKARTE)
           ===================================================================== */
        function openBuildingSheet(buildingId, preferredSubTab) {
          const def = BUILDINGS[buildingId];
          if (!def) return;
          if (!BuildingRegistry.isVisibleInUI(buildingId, state)) {
            const missingText = BuildingRegistry.getMissingRequirementsText(buildingId, state);
            SoundFX.play('error');
            showToast(
              `${def.name} noch nicht freigeschaltet${missingText ? ` (Benötigt: ${missingText})` : ''}.`,
              'warn'
            );
            return;
          }
          let defaultSub = preferredSubTab || 'building';
          if (!preferredSubTab) {
            if (buildingId === 'workshop') {
              defaultSub = state.buildings.workshop.level > 0 ? 'tree' : 'building';
            } else if (buildingId === 'hero_cave') {
              defaultSub = state.buildings.hero_cave.level > 0 ? 'summon' : 'building';
            } else if (buildingId === 'infirmary') {
              defaultSub = state.buildings.infirmary.level > 0 ? 'heal' : 'building';
            } else if (buildingId === 'graveyard') {
              defaultSub = state.buildings.graveyard.level > 0 ? 'revive' : 'building';
            } else if (buildingId === 'marketplace') {
              defaultSub = state.buildings.marketplace.level > 0 ? 'market' : 'building';
            } else if (buildingId === 'warehouse') {
              defaultSub = state.buildings.warehouse.level > 0 ? 'vault' : 'building';
            } else if (def && def.troopType) {
              defaultSub = state.buildings[buildingId].level > 0 ? 'train' : 'building';
            }
          }
          openSheet = { type: 'building', id: buildingId, subTab: defaultSub };
          document.getElementById('detailBackdrop')?.classList.add('open');
          renderSheet();
        }

        function openResearchSheet(techId) {
          openSheet = { type: 'research', id: techId };
          document.getElementById('detailBackdrop')?.classList.add('open');
          renderSheet();
        }

        function openWorldNodeSheet(nodeId) {
          initGatherDraft(nodeId);
          openSheet = { type: 'worldNode', id: nodeId };
          document.getElementById('detailBackdrop')?.classList.add('open');
          renderSheet();
        }

        function openWorldDinoSheet(dinoId) {
          initHuntDraft(dinoId);
          openSheet = { type: 'worldDino', id: dinoId };
          document.getElementById('detailBackdrop')?.classList.add('open');
          renderSheet();
        }

        function openOwnSettlementSheet() {
          openSheet = { type: 'ownSettlement', id: 'home' };
          document.getElementById('detailBackdrop')?.classList.add('open');
          renderSheet();
        }

        function openAllianceNodeSheet(nodeId) {
          openSheet = { type: 'allianceNode', id: String(nodeId) };
          document.getElementById('detailBackdrop')?.classList.add('open');
          renderSheet();
        }

        function renderAllianceNodeSheet(nodeId) {
          const an = (mpWorld.allianceNodes || []).find((n) => n.nodeId === nodeId);
          if (!an) {
            closeSheet();
            return;
          }
          const myAli = getMyAllianceLive();
          const resLabel = RESOURCE_LABELS[an.resource] || an.resource;
          const isOwnedByMe = Boolean(myAli && an.ownerAllianceId === myAli.allianceId);
          const ownerText = an.ownerAllianceId
            ? `[${escapeHtmlMp(an.ownerAllianceTag || 'ALI')}] ${escapeHtmlMp(an.ownerAllianceName || 'Allianz')}`
            : 'Noch unbesetzt (Frei)';
          document.getElementById('sheetTitle').textContent = an.name || 'Allianz-Sammelstelle';
          document.getElementById('sheetSub').textContent = `Allianz-Sammelstelle · ${resLabel} · [X: ${an.tileX}, Y: ${an.tileY}]`;

          const canBuildTotemHere =
            Boolean(myAli && myAli.hq && !isOwnedByMe) &&
            Number(myAli.skills?.territory_totems?.level || 0) >= 1;

          document.getElementById('sheetBody').innerHTML = `
            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-label">Rohstoff</div>
                <div class="stat-value" style="color:${RESOURCE_COLORS[an.resource] || '#fbbf24'};">${resLabel}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Basis-Ertrag fürs Lager</div>
                <div class="stat-value mono">+${an.ratePerMin} / Min</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Zugeordnete Allianz</div>
                <div class="stat-value" style="color:${isOwnedByMe ? '#4ade80' : an.ownerAllianceId ? '#fb923c' : '#fde68a'};">${ownerText}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Bisher gesammelt</div>
                <div class="stat-value mono">${fmtNum(an.totalHarvested || 0)} ${resLabel}</div>
              </div>
            </div>
            <div class="stat-box" style="font-size:12px; color:var(--text-secondary); line-height:1.45;">
              Sobald diese Allianz-Sammelstelle von dem <strong>15×15-Gebietsfeld eines Allianz-Totempfahls</strong> erreicht wird, wird sie automatisch dieser Allianz zugeordnet und liefert laufend <strong>${resLabel}</strong> direkt ins gemeinsame <strong>Allianz-Lager</strong>.
            </div>
            ${
              canBuildTotemHere
                ? `<button class="btn-primary" data-ali-place-from-sheet="totem|${an.tileX}|${an.tileY}">Totempfahl in Richtung dieser Sammelstelle bauen</button>`
                : ''
            }
          `;
        }

        function openAllianceStructureSheet(kind, refId) {
          openSheet = { type: 'allianceStructure', id: String(refId), subTab: kind };
          document.getElementById('detailBackdrop')?.classList.add('open');
          renderSheet();
        }

        function renderAllianceStructureSheet(kind, refId) {
          const isHq = kind === 'hq';
          let ali = null;
          let struct = null;
          let totemIdx = 0;
          if (isHq) {
            const cleanId = String(refId).replace(/^hq:/, '');
            ali = (mpWorld.alliances || []).find((a) => a.allianceId === cleanId);
            struct = ali ? ali.hq : null;
          } else {
            const [aliId, totemId] = String(refId).split('|');
            ali = (mpWorld.alliances || []).find((a) => a.allianceId === aliId);
            if (ali && Array.isArray(ali.totems)) {
              totemIdx = ali.totems.findIndex((t) => t.totemId === totemId);
              struct = totemIdx >= 0 ? ali.totems[totemIdx] : null;
            }
          }
          if (!ali || !struct) {
            closeSheet();
            return;
          }
          const myAli = getMyAllianceLive();
          const isOwn = Boolean(myAli && myAli.allianceId === ali.allianceId);
          const tx = Number(struct.tileX);
          const ty = Number(struct.tileY);
          const coveredNodes = (mpWorld.allianceNodes || []).filter(
            (n) => Math.abs(n.tileX - tx) <= ALLIANCE_FIELD_HALF && Math.abs(n.tileY - ty) <= ALLIANCE_FIELD_HALF
          );

          document.getElementById('sheetTitle').textContent = isHq
            ? `[${ali.tag}] Allianz-Hauptstützpunkt`
            : `[${ali.tag}] Allianz-Totempfahl #${totemIdx + 1}`;
          document.getElementById('sheetSub').textContent = `${ali.name} · 15×15 Gebietsfeld · [X: ${tx}, Y: ${ty}]`;

          const canExpandTotem =
            isOwn &&
            Boolean(myAli && myAli.hq) &&
            Number(myAli.skills?.territory_totems?.level || 0) >= 1;

          document.getElementById('sheetBody').innerHTML = `
            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-label">Allianz</div>
                <div class="stat-value" style="color:${ali.emblemColor || '#fbbf24'};">[${escapeHtmlMp(ali.tag)}] ${escapeHtmlMp(ali.name)}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Gebietsfeld</div>
                <div class="stat-value mono">15×15 (${tx - 7}..${tx + 7}, ${ty - 7}..${ty + 7})</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Errichtet von</div>
                <div class="stat-value">${escapeHtmlMp(struct.builtByTribeName || 'Allianzführung')}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Sammelstellen im Feld</div>
                <div class="stat-value mono">${coveredNodes.length}</div>
              </div>
            </div>
            ${
              coveredNodes.length > 0
                ? `<div class="stat-box" style="font-size:12px; color:var(--text-secondary);">
                    <strong style="color:var(--text-primary); display:block; margin-bottom:4px;">Umschlossene Allianz-Sammelstellen:</strong>
                    ${coveredNodes
                      .map(
                        (n) =>
                          `<div>• ${escapeHtmlMp(n.name)} (+${n.ratePerMin} ${RESOURCE_LABELS[n.resource] || n.resource}/Min)</div>`
                      )
                      .join('')}
                  </div>`
                : `<div class="stat-box" style="font-size:12px; color:var(--text-secondary);">
                    ${
                      isHq
                        ? 'Von diesem Hauptstützpunkt aus können angrenzende 15×15 Allianz-Totempfähle errichtet werden, um Allianz-Sammelstellen anzuschließen.'
                        : 'Dieses 15×15-Feld erweitert euer Allianzgebiet. Verbinde weitere Totempfähle, um neue Allianz-Sammelstellen zu erreichen.'
                    }
                  </div>`
            }
            ${
              canExpandTotem
                ? `<button class="btn-primary" data-ali-place-from-sheet="totem|${tx + 12}|${ty}">Nächsten 15×15 Totempfahl anschließen</button>`
                : ''
            }
          `;
        }

        function openVolcanoSheet() {
          initVolcanoDraft();
          openSheet = { type: 'volcano', id: 'central_volcano' };
          document.getElementById('detailBackdrop')?.classList.add('open');
          renderSheet();
          if (window.DinoMultiplayer && typeof window.DinoMultiplayer.refreshVolcanoState === 'function') {
            void window.DinoMultiplayer.refreshVolcanoState().then((fresh) => {
              if (fresh) {
                mpWorld.volcano = fresh;
                reconcileVolcanoGarrisonWithServer(fresh);
                if (openSheet && openSheet.type === 'volcano') renderVolcanoSheet();
              }
            });
          }
        }

        function renderVolcanoSheet() {
          const v = getVolcanoState();
          const now = Date.now();
          const isBattle = v.phase === 'battle';
          const holderStatus = getVolcanoHolderStatus(v);
          const activeMarch = getActiveMarchForVolcano();
          const travelSec = Math.max(8, Math.min(28, getWorldMarchTravelSec(VOLCANO_POS)));

          document.getElementById('sheetTitle').textContent = 'Vulkan-Zitadelle';
          document.getElementById('sheetSub').textContent = `Server-Weltwunder · Zyklus #${v.cycleNumber} (alle 4 Wochen) · [X: 600, Y: 600]`;

          // Bereinige volcanoDraft
          const busyHeroes = getDeployedHeroIds();
          volcanoDraft.heroIds = (volcanoDraft.heroIds || [])
            .filter((id) => !busyHeroes.has(id) && state.heroes && state.heroes[id] && state.heroes[id].unlocked)
            .slice(0, 3);
          for (const tk of Object.keys(TROOP_DEFS)) {
            volcanoDraft.troops[tk] = Math.min(getAvailableTroopCount(tk), Math.max(0, volcanoDraft.troops[tk] || 0));
          }

          const totalSelectedSoldiers = Object.keys(TROOP_DEFS).reduce((s, k) => s + (volcanoDraft.troops[k] || 0), 0);
          const selectedHeroCount = volcanoDraft.heroIds.length;
          const squadInfo = computeGatherSquadPower(volcanoDraft.heroIds, volcanoDraft.troops, 0);
          const garrisonPower = Math.max(1, Number(v.garrisonPower) || 380);
          const countdownText = isBattle
            ? fmtVolcanoCountdown(v.battleEndsAt - now)
            : fmtVolcanoCountdown(v.nextBattleAt - now);
          const rulerName = v.holderTribeName ? escapeHtmlMp(v.holderTribeName) : 'Vulkan-Wächter (Neutral)';
          const garrisonHeroNames = Array.isArray(v.garrisonHeroNames) && v.garrisonHeroNames.length
            ? v.garrisonHeroNames.map((n) => escapeHtmlMp(n)).join(', ')
            : 'Kaldera-Wache';

          const ratio = squadInfo.total / garrisonPower;
          const oddsLabel =
            holderStatus === 'own'
              ? 'Verstärkt eigene Garnison'
              : selectedHeroCount === 0 && totalSelectedSoldiers === 0
              ? 'Trupp auswählen'
              : ratio >= 1.2
              ? 'Hohe Eroberungschance'
              : ratio >= 0.95
              ? 'Offener Großkampf (±10%)'
              : 'Garnison aktuell stärker';
          const oddsColor =
            holderStatus === 'own'
              ? '#4ade80'
              : ratio >= 1.2
              ? '#4ade80'
              : ratio >= 0.95
              ? '#fbbf24'
              : '#f87171';

          let html = `
            <div class="volcano-hero-banner ${isBattle ? '' : 'is-peace'} ${holderStatus === 'own' ? 'is-own' : ''}">
              <div class="volcano-banner-head">
                <span class="volcano-phase-badge ${isBattle ? 'is-battle' : 'is-peace'}">
                  ${isBattle ? '⚔ Server-Kampf Aktiv' : '🛡 4-Wochen Kaldera-Schild'}
                </span>
                <span class="mono" style="font-size:11px; color:#fde68a; font-weight:700;">Zyklus #${v.cycleNumber}</span>
              </div>
              <div class="volcano-countdown-box">
                <div>
                  <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em;">
                    ${isBattle ? 'Kampf-Fenster schließt in' : 'Nächster 4-Wochen-Kampf in'}
                  </div>
                  <div style="font-size:11.5px; color:var(--text-secondary); margin-top:2px;">
                    ${isBattle ? 'Alle Stämme können die Zitadelle jetzt angreifen & erobern!' : 'Der Herrscher regiert unter dem Schutzschild bis zum nächsten Zyklus.'}
                  </div>
                </div>
                <div class="mono" style="font-size:15px; font-weight:800; color:${isBattle ? '#fb923c' : '#7dd3fc'}; white-space:nowrap;">
                  ${countdownText}
                </div>
              </div>
              <div class="stat-grid">
                <div class="stat-box">
                  <div class="stat-label">Herrscher der Kaldera</div>
                  <div class="stat-value" style="color:${holderStatus === 'own' ? '#4ade80' : v.holderUid ? '#fca5a5' : '#fde68a'};">
                    ${v.holderUid ? `👑 ${rulerName}` : rulerName}
                  </div>
                </div>
                <div class="stat-box">
                  <div class="stat-label">Garnison-Kampfkraft</div>
                  <div class="stat-value mono" style="color:#fb923c;">KK ${fmtNum(garrisonPower)}</div>
                </div>
              </div>
              <div style="font-size:11px; color:var(--text-secondary);">
                Verteidiger: <strong style="color:var(--text-primary);">${garrisonHeroNames}</strong> · Marschzeit: <span class="mono">${fmtDuration(travelSec)}</span>
              </div>
            </div>

            ${(() => {
              const liveBuffs = v.activeBuffs || computeVolcanoAllianceBuffs(v);
              const myActiveBuffs = getActiveVolcanoAllianceBuffs();
              const isBeneficiary = myActiveBuffs.isOwnBeneficiary;
              const allianceLabel = liveBuffs.holderAllianceTag
                ? `[${escapeHtmlMp(liveBuffs.holderAllianceTag)}] ${escapeHtmlMp(liveBuffs.holderAllianceName || '')}`
                : v.holderTribeName
                ? escapeHtmlMp(v.holderTribeName)
                : 'Unbesetzt';
              return `
                <div>
                  <p class="sheet-section-title">
                    Allianz-Vulkan-Buffs ${
                      isBeneficiary
                        ? '(AKTIV FÜR DEINE ALLIANZ!)'
                        : liveBuffs.active
                        ? `(Aktiv für ${allianceLabel})`
                        : '(Je nach Helden & Einheiten)'
                    }
                  </p>
                  <div class="volcano-buff-grid">
                    <div class="volcano-buff-chip" style="${isBeneficiary ? 'border-color:rgba(74,222,128,0.45);' : ''}">
                      <div class="volcano-buff-val" style="color:${isBeneficiary ? '#4ade80' : '#fbbf24'};">+${liveBuffs.resourceProdPct || 0}%</div>
                      <div class="volcano-buff-lbl">Ressourcen-Prod.</div>
                    </div>
                    <div class="volcano-buff-chip" style="${isBeneficiary ? 'border-color:rgba(56,189,248,0.45);' : ''}">
                      <div class="volcano-buff-val" style="color:${isBeneficiary ? '#38bdf8' : '#7dd3fc'};">+${liveBuffs.troopSpeedPct || 0}%</div>
                      <div class="volcano-buff-lbl">Truppentempo</div>
                    </div>
                    <div class="volcano-buff-chip">
                      <div class="volcano-buff-val">${liveBuffs.tier > 0 ? `Stufe ${liveBuffs.tier}` : '—'}</div>
                      <div class="volcano-buff-lbl">${escapeHtmlMp(liveBuffs.tierLabel || 'Garnison')}</div>
                    </div>
                  </div>
                  <div style="font-size:10.5px; color:var(--text-muted); margin-top:5px; line-height:1.4;">
                    Temporärer Allianz-Segen aus stationierten Helden &amp; ${fmtNum(liveBuffs.stationedTroopsTotal || 0)} Einheiten im Vulkan${liveBuffs.nextTierTroops ? ` (nächste Stufe ab ${fmtNum(liveBuffs.nextTierTroops)} Einheiten)` : ' (Max-Stufe erreicht)'}.
                  </div>
                </div>
              `;
            })()}
            ${
              state.volcanoGarrison && state.volcanoGarrison.active
                ? (() => {
                    const gSnap = getVolcanoGarrisonSnapshot();
                    return `
                      <div class="stat-box" style="margin-top:8px; border-color:rgba(74, 222, 128, 0.35);">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                          <span style="font-size:12px; font-weight:700; color:#4ade80;">Eigene Besatzung im Vulkan</span>
                          <span class="mono" style="font-size:11.5px; font-weight:700; color:#fde68a;">${fmtNum(gSnap.totalTroops)} Soldaten · ${gSnap.heroIds.length}/3 Helden</span>
                        </div>
                        <div class="mono" style="font-size:11px; color:var(--text-secondary); margin-top:4px;">
                          ${gSnap.troops.slinger} Steinschleuderer · ${gSnap.troops.clubman} Keulenkämpfer · ${gSnap.troops.dinorider} Dino-Reiter
                        </div>
                        <div style="font-size:10.5px; color:var(--text-muted); margin-top:4px; line-height:1.4;">
                          Alle Helden und Soldaten bleiben im Vulkan stationiert, bis ein anderer Stamm sie vertreibt. Verletzte aus abgewehrten Angriffen landen direkt im Krankenzelt.
                        </div>
                      </div>
                    `;
                  })()
                : ''
            }
          `;

          if (activeMarch) {
            const total = Math.max(1000, activeMarch.phaseEndsAt - activeMarch.startedAt);
            const rem = Math.max(0, (activeMarch.phaseEndsAt - now) / 1000);
            const pct = Math.min(100, Math.max(0, ((now - activeMarch.startedAt) / total) * 100));
            const phaseLabel =
              activeMarch.phase === 'marching_out'
                ? activeMarch.isReinforce
                  ? 'Verstärkung marschiert zur Vulkan-Zitadelle'
                  : 'Sturmtrupp marschiert zur Vulkan-Zitadelle'
                : activeMarch.phase === 'attacking'
                ? 'Entscheidungsschlacht an der Kaldera...'
                : 'Sturmtrupp auf dem Rückweg';
            html += `
              <div class="stat-box">
                <div class="queue-title"><span>${phaseLabel}</span><span class="mono">${fmtClock(rem)}</span></div>
                <div class="prog-bar"><div class="prog-fill ${activeMarch.phase === 'marching_back' ? 'done' : ''}" style="width:${pct.toFixed(1)}%"></div></div>
                <div style="margin-top:6px; font-size:11px; color:var(--text-secondary);">
                  Kampfkraft: <strong class="mono">KK ${fmtNum(activeMarch.squadPower || 0)}</strong>
                </div>
              </div>
            `;
            if (activeMarch.phase === 'marching_out') {
              html += `<button class="btn-secondary" data-wm-recall="${activeMarch.id}">Sturmtrupp zurückrufen</button>`;
            }
          } else if (isBattle) {
            const unlockedHeroes = HEROES_LIST.filter((h) => state.heroes && state.heroes[h.id] && state.heroes[h.id].unlocked);
            html += `
              <div>
                <p class="sheet-section-title">Helden für den Vulkan-Kampf wählen (${selectedHeroCount} / 3)</p>
                <div class="hunt-hero-grid">
                  ${unlockedHeroes
                    .map((h) => {
                      const hSt = state.heroes[h.id];
                      const inVolcano = isHeroInVolcanoGarrison(h.id);
                      const busy = busyHeroes.has(h.id);
                      const sel = volcanoDraft.heroIds.includes(h.id);
                      const pwr = getHeroPower(h, hSt);
                      const buffProf = getVolcanoHeroBuffProfile(h.id);
                      const buffTag = buffProf
                        ? [
                            buffProf.resourceProdPct > 0 ? `+${buffProf.resourceProdPct}% Prod` : '',
                            buffProf.troopSpeedPct > 0 ? `+${buffProf.troopSpeedPct}% Tempo` : ''
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : '';
                      return `
                        <button class="hunt-hero-btn ${sel ? 'selected' : ''}" data-volcano-toggle-hero="${h.id}" ${busy ? 'disabled' : ''}>
                          <div style="display:flex; width:100%; justify-content:space-between; align-items:center; gap:4px;">
                            <span style="font-size:11.5px; font-weight:700; color:var(--text-primary);">${h.name.split(' ')[0]}</span>
                            <span class="mono" style="font-size:10px; color:${inVolcano ? '#4ade80' : busy ? '#f87171' : sel ? '#fbbf24' : 'var(--text-muted)'};">${inVolcano ? 'Im Vulkan' : busy ? 'Im Einsatz' : `KK ${fmtNum(pwr)}`}</span>
                          </div>
                          <span style="font-size:10px; color:var(--text-secondary);">St. ${hSt.level} · ${h.role}</span>
                          ${buffTag ? `<span class="mono" style="font-size:9.5px; color:#fbbf24; margin-top:1px;">${buffTag}</span>` : ''}
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>
              <div>
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
                  <p class="sheet-section-title" style="margin:0;">Soldaten für den Sturmangriff</p>
                  <div style="display:inline-flex; gap:5px;">
                    <button class="hunt-mini-btn" data-volcano-fill-all="1">Alle</button>
                    <button class="hunt-mini-btn" data-volcano-clear="1">0</button>
                  </div>
                </div>
                <div class="hunt-troop-list">
                  ${Object.entries(TROOP_DEFS)
                    .map(([tk, td]) => {
                      const avail = getAvailableTroopCount(tk);
                      const chosen = volcanoDraft.troops[tk] || 0;
                      const unitHint =
                        tk === 'dinorider'
                          ? 'Tempo-Fokus'
                          : tk === 'clubman'
                          ? 'Prod.-Fokus'
                          : 'Mix-Buff';
                      return `
                        <div class="hunt-troop-row">
                          <div>
                            <div style="font-size:12px; font-weight:700; color:var(--text-primary);">${td.name} <span style="font-size:9.5px; font-weight:600; color:#fbbf24;">(${unitHint})</span></div>
                            <div class="mono" style="font-size:10.5px; color:var(--text-secondary);">Gewählt: ${chosen} / ${avail} frei</div>
                          </div>
                          <div class="hunt-troop-controls">
                            <button class="hunt-mini-btn" data-volcano-troop-delta="${tk}|-10" ${chosen <= 0 ? 'disabled' : ''}>-10</button>
                            <button class="hunt-mini-btn" data-volcano-troop-delta="${tk}|-1" ${chosen <= 0 ? 'disabled' : ''}>−</button>
                            <button class="hunt-mini-btn" data-volcano-troop-delta="${tk}|1" ${chosen >= avail ? 'disabled' : ''}>+</button>
                            <button class="hunt-mini-btn" data-volcano-troop-max="${tk}" ${chosen >= avail ? 'disabled' : ''}>Max</button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
              ${(() => {
                const draftHeroNames = volcanoDraft.heroIds.map((id) => {
                  const hd = HEROES_LIST.find((h) => h.id === id);
                  return hd ? hd.name.split(' ')[0] : id;
                });
                const combinedHeroIds =
                  holderStatus === 'own' && Array.isArray(v.garrisonHeroIds)
                    ? Array.from(new Set([...v.garrisonHeroIds, ...volcanoDraft.heroIds])).slice(0, 3)
                    : volcanoDraft.heroIds;
                const combinedHeroNames =
                  holderStatus === 'own' && Array.isArray(v.garrisonHeroNames)
                    ? Array.from(new Set([...v.garrisonHeroNames, ...draftHeroNames])).slice(0, 3)
                    : draftHeroNames;
                const combinedTroops =
                  holderStatus === 'own'
                    ? {
                        slinger: (v.garrisonTroops?.slinger || 0) + (volcanoDraft.troops.slinger || 0),
                        clubman: (v.garrisonTroops?.clubman || 0) + (volcanoDraft.troops.clubman || 0),
                        dinorider: (v.garrisonTroops?.dinorider || 0) + (volcanoDraft.troops.dinorider || 0)
                      }
                    : volcanoDraft.troops;
                const draftPreview = previewVolcanoSquadBuffs(combinedHeroIds, combinedHeroNames, combinedTroops);
                return `
                  <div class="stat-box" style="display:flex; flex-direction:column; gap:4px; border-color:rgba(245,158,11,0.34);">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                      <span style="font-size:11.5px; color:var(--text-secondary);">Sturmtrupp-KK: <strong class="mono" style="color:var(--text-primary);">${fmtNum(squadInfo.total)}</strong></span>
                      <span style="font-size:11.5px; font-weight:700; color:${oddsColor};">${oddsLabel}</span>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; font-size:10.5px; color:var(--text-secondary); padding-top:4px; border-top:1px solid rgba(255,255,255,0.06);">
                      <span>Allianz-Buff-Vorschau (${escapeHtmlMp(draftPreview.tierLabel)}):</span>
                      <span class="mono" style="font-weight:700; color:#fde68a;">+${draftPreview.resourceProdPct}% Prod · +${draftPreview.troopSpeedPct}% Tempo</span>
                    </div>
                  </div>
                `;
              })()}
              <button
                class="btn-primary"
                data-volcano-launch="1"
                ${(selectedHeroCount === 0 && totalSelectedSoldiers === 0) || state.worldMarches.length >= getMaxWorldMarches() ? 'disabled' : ''}
              >
                ${
                  state.worldMarches.length >= getMaxWorldMarches()
                    ? `Alle ${getMaxWorldMarches()} Marschwarteschlangen belegt`
                    : holderStatus === 'own'
                    ? `🛡 Vulkan-Garnison verstärken (KK ${fmtNum(squadInfo.total)})`
                    : `🌋 Vulkan-Zitadelle angreifen (KK ${fmtNum(squadInfo.total)})`
                }
              </button>
            `;
          } else {
            html += `
              <div class="stat-box" style="text-align:center; padding:12px;">
                <div style="font-size:12.5px; font-weight:700; color:#7dd3fc;">🛡 Kaldera-Schild aktiv</div>
                <div style="font-size:11px; color:var(--text-secondary); margin-top:4px; line-height:1.45;">
                  Die Vulkan-Zitadelle wird alle <strong>4 Wochen</strong> für 6 Stunden vom gesamten Server umkämpft. Rüste deine Helden & Kasernen aus, bis der Schild in <strong class="mono" style="color:#fde68a;">${countdownText}</strong> fällt!
                </div>
              </div>
            `;
          }

          const logs = Array.isArray(v.recentBattles) ? v.recentBattles : [];
          html += `
            <div>
              <p class="sheet-section-title">Kaldera-Chronik (Letzte Kämpfe)</p>
              <div class="volcano-log-list">
                ${
                  logs.length === 0
                    ? `<div class="volcano-log-row">Noch keine Kämpfe in diesem Server-Zyklus aufgezeichnet. Sei der erste Stamm, der die Zitadelle stürmt!</div>`
                    : logs
                        .slice(0, 6)
                        .map((b) => {
                          const atk = escapeHtmlMp(b.attackerTribeName || 'Stamm');
                          const def = escapeHtmlMp(b.defenderTribeName || 'Vulkan-Wächter');
                          const ts = new Date(b.timestamp || now).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
                          const isReinforce = Boolean(b.reinforced);
                          const isConquest = Boolean(b.attackerWon && !isReinforce);
                          const label = isReinforce
                            ? `🛡 Verstärkt: ${atk}`
                            : isConquest
                            ? `👑 Eroberung: ${atk} besiegt ${def}`
                            : `🛡 Abgewehrt: ${atk} vs. ${def}`;
                          return `
                            <div class="volcano-log-row ${isConquest ? 'is-conquest' : ''}">
                              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:2px;">
                                <strong style="color:${isConquest ? '#fed7aa' : 'var(--text-primary)'};">
                                  ${label}
                                </strong>
                                <span class="mono" style="font-size:10px; color:var(--text-muted);">${ts}</span>
                              </div>
                              <div class="mono" style="font-size:10px; color:var(--text-muted);">
                                Angriff KK ${fmtNum(b.attackerPower || 0)} · Verteidigung KK ${fmtNum(b.defenderPower || 0)} · Zyklus #${b.cycleNumber || v.cycleNumber}
                              </div>
                            </div>
                          `;
                        })
                        .join('')
                }
              </div>
            </div>
          `;

          document.getElementById('sheetBody').innerHTML = html;
        }

        function openShamanTotemSheet() {
          ShamanTotemSystem.initDraft(state);
          openSheet = { type: 'shamanTotem', id: 'shamanTotem' };
          document.getElementById('detailBackdrop').classList.add('open');
          renderSheet();
        }

        function renderShamanTotemSheet() {
          const status = ShamanTotemSystem.getStatus(state);
          document.getElementById('sheetTitle').textContent = 'Schamanen-Totem';
          document.getElementById('sheetSub').textContent = status.graveyardBuilt
            ? `Aktives Ritual-Item · Friedhof St. ${status.graveyardLevel} · ${status.totems}× verfügbar`
            : `Aktives Ritual-Item · ${status.totems}× im Inventar`;

          if (!status.graveyardBuilt) {
            const missingText = BuildingRegistry.getMissingRequirementsText('graveyard', state);
            document.getElementById('sheetBody').innerHTML = `
              <div class="summon-banner" style="--banner-accent:rgba(45, 212, 191, 0.5);">
                <div class="summon-head">
                  <span class="summon-title" style="color:#5eead4;">
                    ${getInventoryIconSVG('shamanTotem', '#2dd4bf')}
                    <span>Friedhof erforderlich</span>
                  </span>
                  <span class="summon-stock" style="color:#2dd4bf;">${status.totems}× Totem</span>
                </div>
                <div class="summon-odds">
                  Um gefallene Krieger mit einem <strong>Schamanen-Totem</strong> wiederzubeleben, muss der <strong>Friedhof</strong> im Dorf errichtet sein.
                  ${status.totalFallen > 0 ? `<br/>Aktuell warten <strong>${status.totalFallen} gefallene Krieger</strong> auf ihre Wiedererweckung.` : ''}
                </div>
                ${
                  status.graveyardVisible
                    ? `<button class="btn-primary" style="margin-top:8px;" data-jump-building="graveyard" data-jump-subtab="building">Friedhof errichten →</button>`
                    : `<div class="req-row missing" style="margin-top:8px;">
                        <div class="req-main"><span class="req-mark">✕</span><span>Voraussetzung: ${missingText || 'Krankenzelt St. 1'}</span></div>
                      </div>`
                }
              </div>
            `;
            return;
          }

          const draft = ShamanTotemSystem.getDraft();
          const selectedTotal = ShamanTotemSystem.getDraftTotal();
          const budget = status.revivePerTotem;
          const remainingSlots = Math.max(0, budget - selectedTotal);
          const canCastCustom = status.canRevive && selectedTotal > 0;

          const troopRows = ShamanTotemSystem.PRIORITY_ORDER.map((key) => {
            const td = TROOP_DEFS[key];
            const avail = status.fallen[key] || 0;
            const chosen = draft[key] || 0;
            const maxForThis = Math.min(avail, chosen + remainingSlots);
            return `
              <div class="hunt-troop-row">
                <div>
                  <div style="font-size:12px; font-weight:700; color:var(--text-primary);">${td.name} <span style="font-size:10.5px; color:var(--text-muted);">(${td.role})</span></div>
                  <div class="mono" style="font-size:10.5px; color:${avail > 0 ? '#fca5a5' : 'var(--text-muted)'};">Gewählt: ${chosen} / ${avail} gefallen</div>
                </div>
                <div class="hunt-troop-controls">
                  <button class="hunt-mini-btn" data-totem-delta="${key}|-5" ${chosen <= 0 ? 'disabled' : ''}>-5</button>
                  <button class="hunt-mini-btn" data-totem-delta="${key}|-1" ${chosen <= 0 ? 'disabled' : ''}>−</button>
                  <button class="hunt-mini-btn" data-totem-delta="${key}|1" ${chosen >= maxForThis ? 'disabled' : ''}>+</button>
                  <button class="hunt-mini-btn" data-totem-max="${key}" ${chosen >= maxForThis ? 'disabled' : ''}>Max</button>
                </div>
              </div>
            `;
          }).join('');

          document.getElementById('sheetBody').innerHTML = `
            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-label">Schamanen-Totems</div>
                <div class="stat-value mono" style="color:#2dd4bf;">${status.totems} verfügbar</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Gefallene (Friedhof St. ${status.graveyardLevel})</div>
                <div class="stat-value mono" style="color:${status.totalFallen > 0 ? '#f87171' : '#4ade80'};">${status.totalFallen} Einheiten</div>
              </div>
            </div>
            <div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
                <p class="sheet-section-title" style="margin:0;">Einheiten wählen (${selectedTotal} / ${budget} pro Totem)</p>
                <div style="display:inline-flex; gap:5px;">
                  <button class="hunt-mini-btn" data-totem-auto="1" ${status.totalFallen <= 0 ? 'disabled' : ''}>Auto</button>
                  <button class="hunt-mini-btn" data-totem-clear="1" ${selectedTotal <= 0 ? 'disabled' : ''}>0</button>
                </div>
              </div>
              <div class="hunt-troop-list">${troopRows}</div>
            </div>
            <div class="summon-banner" style="--banner-accent:rgba(45, 212, 191, 0.5);">
              <div class="summon-head">
                <span class="summon-title" style="color:#5eead4;">
                  ${getInventoryIconSVG('shamanTotem', '#2dd4bf')}
                  <span>Wiederbelebung auslösen</span>
                </span>
                <span class="summon-stock" style="color:#2dd4bf;">1 Totem → bis ${budget} Einh.</span>
              </div>
              <div class="summon-odds">
                Wiederbelebte Krieger kehren sofort kampfbereit in dein Stammesheer zurück. Ein Ausbau des Friedhofs erhöht die Kapazität pro Totem (+3 Einheiten/Stufe).
              </div>
              <button class="btn-primary" style="margin-top:8px;" data-totem-cast-custom="1" ${canCastCustom ? '' : 'disabled'}>
                ${
                  status.totalFallen <= 0
                    ? 'Keine gefallenen Einheiten'
                    : status.totems <= 0
                    ? 'Kein Schamanen-Totem vorhanden'
                    : selectedTotal <= 0
                    ? 'Einheiten auswählen'
                    : `1× Schamanen-Totem einsetzen (${selectedTotal} Einh. wiederbeleben)`
                }
              </button>
              ${
                status.canRevive && status.usableTotemsForAll > 1
                  ? `<button class="btn-secondary" style="margin-top:6px; width:100%;" data-totem-cast-all="1">Alle mit ${status.usableTotemsForAll}× Schamanen-Totems wiederbeleben</button>`
                  : ''
              }
            </div>
          `;
        }

        function closeSheet() {
          openSheet = null;
          document.getElementById('detailBackdrop')?.classList.remove('open');
        }

        function renderSheet() {
          if (!openSheet || !document.getElementById('sheetTitle') || !document.getElementById('sheetBody')) return;
          if (openSheet.type === 'building') {
            renderBuildingSheet(openSheet.id, openSheet.subTab || 'building');
          } else if (openSheet.type === 'research') {
            renderResearchSheet(openSheet.id);
          } else if (openSheet.type === 'worldNode') {
            renderWorldNodeSheet(openSheet.id);
          } else if (openSheet.type === 'worldDino') {
            renderWorldDinoSheet(openSheet.id);
          } else if (openSheet.type === 'ownSettlement') {
            renderOwnSettlementSheet();
          } else if (openSheet.type === 'volcano') {
            renderVolcanoSheet();
          } else if (openSheet.type === 'shamanTotem') {
            renderShamanTotemSheet();
          } else if (openSheet.type === 'allianceNode') {
            renderAllianceNodeSheet(openSheet.id);
          } else if (openSheet.type === 'allianceStructure') {
            renderAllianceStructureSheet(openSheet.subTab || 'hq', openSheet.id);
          }
        }

        function renderWorldDinoSheet(dinoId) {
          const def = getWorldDinoDef(dinoId);
          if (!def) return;
          const dState = getWorldDinoState(dinoId);
          const sp = getDinoSpecies(dState.speciesId);
          if (!sp) return;
          const now = Date.now();
          const march = getActiveMarchForDino(dinoId);
          const bestEntry = getBestiaryEntry(sp.id);
          const dinoPos = getDinoPos(dinoId) || def;
          const dinoPower = getDinoCombatPower(sp, dState.level);
          const travelSec = getWorldMarchTravelSec(dinoPos);
          const activeMarches = (state.worldMarches || []).length;
          const maxMarches = getMaxWorldMarches();
          const coordX = dinoPos.coordX ?? Math.round((dinoPos.xPct / 100) * WORLD_GRID_COLS);
          const coordY = dinoPos.coordY ?? Math.round((dinoPos.yPct / 100) * WORLD_GRID_ROWS);

          document.getElementById('sheetTitle').textContent = `${sp.name} · St. ${dState.level}`;
          document.getElementById('sheetSub').textContent = `${sp.tier} · Empf. KK ${fmtNum(dinoPower)} · [X: ${coordX}, Y: ${coordY}]`;

          let html = `
            <div class="bestiary-head" style="padding:10px; border-radius:12px; background:rgba(16,13,11,0.85); border:1px solid var(--border-subtle);">
              <div class="bestiary-icon" style="--dino-accent:${sp.accent};">
                ${getDinoIconSVG(sp.id, 28, sp.accent)}
              </div>
              <div style="flex:1; min-width:0;">
                <div style="font-size:12px; color:var(--text-secondary); line-height:1.4;">${sp.desc}</div>
                <div style="margin-top:4px; font-size:11px; color:${bestEntry.huntedCount > 0 ? '#4ade80' : '#fbbf24'}; font-weight:600;">
                  ${bestEntry.huntedCount > 0 ? `Im Bestiarium · ${bestEntry.huntedCount}× erjagt` : bestEntry.discovered ? 'Im Bestiarium entdeckt' : 'Unentdeckte Art — Jagd schaltet Bestiarium frei!'}
                </div>
              </div>
            </div>
            <div class="bestiary-strength-list">
              ${sp.strengths.map((s) => `<span class="bestiary-strength-chip">${s}</span>`).join('')}
            </div>
            <div class="bestiary-counter-box">${sp.weaknessTip}</div>
            <div class="bestiary-loot-grid">
              ${sp.lootTable
                .map(
                  (lt) => `
                  <div class="bestiary-loot-row">
                    <span style="color:var(--text-primary); font-weight:600;">${lt.label}</span>
                    <span class="mono" style="color:${lt.chancePct >= 80 ? '#4ade80' : '#fbbf24'}; font-weight:700;">${lt.chancePct}%</span>
                  </div>
                `
                )
                .join('')}
            </div>
          `;

          if (march) {
            const total = Math.max(1000, march.phaseEndsAt - march.startedAt);
            const rem = Math.max(0, (march.phaseEndsAt - now) / 1000);
            const pct = Math.min(100, Math.max(0, ((now - march.startedAt) / total) * 100));
            const phaseLabel =
              march.phase === 'marching_out'
                ? 'Jagdtrupp auf dem Hinmarsch'
                : march.outcome && march.outcome.victory
                ? 'Sieg! Trupp kehrt mit Beute zurück'
                : 'Trupp kehrt zur Siedlung zurück';
            html += `
              <div class="stat-box">
                <div class="queue-title"><span>${phaseLabel}</span><span class="mono">${fmtClock(rem)}</span></div>
                <div class="prog-bar"><div class="prog-fill ${march.phase === 'marching_back' ? 'done' : ''}" style="width:${pct.toFixed(1)}%"></div></div>
              </div>
            `;
            if (march.phase !== 'marching_back') {
              html += `<button class="btn-secondary" data-wm-recall="${march.id}">Jagdtrupp zurückrufen</button>`;
            }
            document.getElementById('sheetBody').innerHTML = html;
            return;
          }

          if (dState.respawnAt > now) {
            const respRem = Math.max(0, (dState.respawnAt - now) / 1000);
            html += `
              <div class="req-row missing">
                <div class="req-main"><span class="req-mark">✕</span><span>Saurier wurde erlegt · Neuer Saurier erscheint in <strong class="mono">${fmtClock(respRem)}</strong></span></div>
              </div>
            `;
            document.getElementById('sheetBody').innerHTML = html;
            return;
          }

          // Bereinige Entwurf von inzwischen beschäftigten Helden / Truppen
          const busyHeroes = getDeployedHeroIds();
          huntDraft.heroIds = (huntDraft.heroIds || []).filter((id) => !busyHeroes.has(id) && state.heroes && state.heroes[id] && state.heroes[id].unlocked);
          for (const tk of Object.keys(TROOP_DEFS)) {
            huntDraft.troops[tk] = Math.min(getAvailableTroopCount(tk), Math.max(0, huntDraft.troops[tk] || 0));
          }

          // 3 Helden-Klassen-Slots (streng max. 1 pro Art: Nahkampf, Tank, Fernkampf)
          const roleSlots = ['Nahkampf', 'Tank', 'Fernkampf'].map((role) => {
            const hId = huntDraft.heroIds.find((id) => {
              const hd = HEROES_LIST.find((h) => h.id === id);
              return hd && hd.role === role;
            });
            const hd = hId ? HEROES_LIST.find((h) => h.id === hId) : null;
            return `
              <div class="hunt-slot-box ${hd ? 'filled' : ''}">
                <div class="hunt-slot-role">${role}</div>
                <div class="hunt-slot-name">${hd ? hd.name.split(' ')[0] : 'Leer'}</div>
              </div>
            `;
          });

          const unlockedHeroes = HEROES_LIST.filter((h) => state.heroes && state.heroes[h.id] && state.heroes[h.id].unlocked);

          html += `
            <div>
              <p class="sheet-section-title">Helden wählen (Max. 3 · nur 1 Held pro Art)</p>
              <div class="hunt-class-slots">${roleSlots.join('')}</div>
              <div class="hunt-hero-grid" style="margin-top:8px;">
                ${unlockedHeroes
                  .map((h) => {
                    const hSt = state.heroes[h.id];
                    const busy = busyHeroes.has(h.id);
                    const sel = huntDraft.heroIds.includes(h.id);
                    const pwr = getHeroPower(h, hSt);
                    return `
                      <button class="hunt-hero-btn ${sel ? 'selected' : ''}" data-hunt-toggle-hero="${h.id}" ${busy ? 'disabled' : ''}>
                        <div style="display:flex; width:100%; justify-content:space-between; align-items:center; gap:4px;">
                          <span style="font-size:11.5px; font-weight:700; color:var(--text-primary);">${h.name.split(' ')[0]}</span>
                          <span class="mono" style="font-size:10px; color:${busy ? '#f87171' : sel ? '#fbbf24' : 'var(--text-muted)'};">${busy ? 'Im Einsatz' : `KK ${fmtNum(pwr)}`}</span>
                        </div>
                        <span style="font-size:10px; color:var(--text-secondary);">${h.role} · St. ${hSt.level}</span>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `;

          // Ausgebildete Soldaten auswählen
          const totalAvailSoldiers = Object.keys(TROOP_DEFS).reduce((s, k) => s + getAvailableTroopCount(k), 0);
          const totalSelectedSoldiers = Object.keys(TROOP_DEFS).reduce((s, k) => s + (huntDraft.troops[k] || 0), 0);

          html += `
            <div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
                <p class="sheet-section-title" style="margin:0;">Ausgebildete Soldaten (${totalSelectedSoldiers} gewählt)</p>
                <div style="display:inline-flex; gap:5px;">
                  <button class="hunt-mini-btn" data-hunt-fill-all="1" ${totalAvailSoldiers <= 0 ? 'disabled' : ''}>Alle</button>
                  <button class="hunt-mini-btn" data-hunt-clear="1" ${totalSelectedSoldiers <= 0 ? 'disabled' : ''}>0</button>
                </div>
              </div>
              <div class="hunt-troop-list">
                ${Object.values(TROOP_DEFS)
                  .map((td) => {
                    const avail = getAvailableTroopCount(td.id);
                    const chosen = huntDraft.troops[td.id] || 0;
                    return `
                      <div class="hunt-troop-row">
                        <div>
                          <div style="font-size:12px; font-weight:700; color:var(--text-primary);">${td.name} <span style="font-size:10.5px; color:var(--text-muted);">(${td.role})</span></div>
                          <div class="mono" style="font-size:10.5px; color:var(--text-secondary);">Gewählt: ${chosen} / ${avail} frei · ${td.powerPerUnit} KK</div>
                        </div>
                        <div class="hunt-troop-controls">
                          <button class="hunt-mini-btn" data-hunt-troop-delta="${td.id}|-5" ${chosen <= 0 ? 'disabled' : ''}>-5</button>
                          <button class="hunt-mini-btn" data-hunt-troop-delta="${td.id}|-1" ${chosen <= 0 ? 'disabled' : ''}>−</button>
                          <button class="hunt-mini-btn" data-hunt-troop-delta="${td.id}|1" ${chosen >= avail ? 'disabled' : ''}>+</button>
                          <button class="hunt-mini-btn" data-hunt-troop-max="${td.id}" ${chosen >= avail ? 'disabled' : ''}>Max</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `;

          const squadInfo = computeHuntSquadPower(huntDraft.heroIds, huntDraft.troops, sp);
          const ratio = squadInfo.total / Math.max(1, dinoPower);
          const verdict =
            totalSelectedSoldiers <= 0
              ? { label: 'Soldaten wählen', color: '#f87171' }
              : ratio >= 1.3
              ? { label: 'Sicherer Sieg (0 Verluste)', color: '#4ade80' }
              : ratio >= 1.0
              ? { label: 'Hohe Siegchance', color: '#86efac' }
              : ratio >= 0.78
              ? { label: 'Knappes Gefecht', color: '#fbbf24' }
              : { label: 'Sehr riskant', color: '#f87171' };

          tickStaminaRegen(now);
          const curStamina = Math.floor(state.stamina || 0);
          const hasStamina = curStamina >= DINO_HUNT_STAMINA_COST;
          const hasQueueSlot = activeMarches < maxMarches;
          const canLaunch = hasQueueSlot && totalSelectedSoldiers > 0 && hasStamina;
          const bonusNotes = [];
          if (squadInfo.pveBonusPct > 0) bonusNotes.push(`PvE-Skills +${squadInfo.pveBonusPct}%`);
          if (squadInfo.counterBonusPct > 0) bonusNotes.push(`Klassen-Konter +${squadInfo.counterBonusPct}%`);
          if (squadInfo.vipPowerPct > 0) bonusNotes.push(`VIP-Kampfkraft +${squadInfo.vipPowerPct}%`);
          const vipMarchPct = getVipBonuses().marchSpeedPct || 0;

          html += `
            <div class="hunt-power-bar">
              <div>
                <div style="font-size:10.5px; color:var(--text-muted);">Trupp-Kampfkraft vs. Dino</div>
                <div class="mono" style="font-size:13px; font-weight:700; color:var(--text-primary);">${fmtNum(squadInfo.total)} <span style="color:var(--text-muted);">/</span> ${fmtNum(dinoPower)}</div>
                ${bonusNotes.length ? `<div style="font-size:10px; color:#86efac;">${bonusNotes.join(' · ')}</div>` : ''}
              </div>
              <span style="font-size:11.5px; font-weight:700; color:${verdict.color}; text-align:right;">${verdict.label}</span>
            </div>
            <div class="req-list">
              <div class="req-row ${hasStamina ? 'met' : 'missing'}">
                <div class="req-main"><span class="req-mark">${hasStamina ? '✓' : '✕'}</span><span>Jagd-Ausdauer (${curStamina} / ${DINO_HUNT_STAMINA_COST} benötigt)</span></div>
                ${
                  !hasStamina
                    ? BuildingRegistry.isVisibleInUI('marketplace', state)
                      ? `<button class="jump-btn" data-jump-building="marketplace" data-jump-subtab="${state.buildings.marketplace.level > 0 ? 'market' : 'building'}">Marktplatz →</button>`
                      : `<span style="font-size:10px; color:var(--text-muted); text-align:right;">Marktplatz: ${BuildingRegistry.getMissingRequirementsText('marketplace', state)}</span>`
                    : ''
                }
              </div>
              <div class="req-row ${hasQueueSlot ? 'met' : 'missing'}">
                <div class="req-main"><span class="req-mark">${hasQueueSlot ? '✓' : '✕'}</span><span>Marschwarteschlange frei (${activeMarches}/${maxMarches} · Marsch ${fmtDuration(travelSec)}${vipMarchPct > 0 ? ` · VIP +${vipMarchPct}% Tempo` : ''})</span></div>
              </div>
              <div class="req-row ${totalSelectedSoldiers > 0 ? 'met' : 'missing'}">
                <div class="req-main"><span class="req-mark">${totalSelectedSoldiers > 0 ? '✓' : '✕'}</span><span>Mindestens 1 ausgebildeter Soldat ausgewählt (${totalSelectedSoldiers} gewählt)</span></div>
              </div>
            </div>
            <div class="btn-row">
              <button class="btn-secondary" data-goto-bestiary="1">Bestiarium</button>
              <button class="btn-primary" data-hunt-launch="${def.id}" ${canLaunch ? '' : 'disabled'}>
                ${!hasStamina ? 'Ausdauer fehlt' : !hasQueueSlot ? 'Warteschlangen voll' : totalSelectedSoldiers <= 0 ? 'Soldaten nötig' : `Jagdtrupp entsenden (-${DINO_HUNT_STAMINA_COST} Ausd.)`}
              </button>
            </div>
            ${
              getMyAllianceLive()
                ? `<button class="btn-secondary" style="width:100%; margin-top:8px; border-color:rgba(245,158,11,0.45); color:#fbbf24;" data-rally-start-dino="${def.id}">Allianz-Rally gegen ${sp.name} starten</button>`
                : ''
            }
          `;

          document.getElementById('sheetBody').innerHTML = html;
        }

        function renderOwnSettlementSheet() {
          const bfLvl = state.buildings.bonfire.level;
          const rates = computeEconomyRates();
          const emberPct = Math.round(state.ember);
          const overheat = isOverheatMode();
          const activeMarches = (state.worldMarches || []).length;
          const maxMarches = getMaxWorldMarches();
          const nextQueueLvl = getNextMarchQueueUnlockLevel();
          const home = getHomePos();
          const tpItems = (state.inventory && state.inventory.teleportItem) || 0;

          document.getElementById('sheetTitle').textContent = 'Meine Siedlung';
          document.getElementById('sheetSub').textContent = `Signalfeuer Stufe ${bfLvl} / ${MAX_LEVEL} · [X: ${home.coordX}, Y: ${home.coordY}]`;

          const html = `
            <p class="sheet-desc">Dein befestigtes 2×2-Urzeit-Lager auf der Weltkarte. Von hier aus entsendest du Sammeltrupps und Dino-Jagdtrupps über deine Marschwarteschlangen.</p>
            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-label">Bewohner (Frei / Gesamt)</div>
                <div class="stat-value mono">${getFreePop()} / ${state.pop.total} (Max ${getPopMax()})</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Marschwarteschlangen</div>
                <div class="stat-value mono">${activeMarches} / ${maxMarches}${nextQueueLvl ? ` (nächste St. ${nextQueueLvl})` : ' (Max)'}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Signalfeuer &amp; Modus</div>
                <div class="stat-value">${emberPct}% · ${overheat ? 'Überheizen' : 'Normal'}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Siedlungs-Teleports</div>
                <div class="stat-value mono" style="color:#38bdf8;">${tpItems} verfügbar</div>
              </div>
            </div>
            <div class="btn-row">
              <button class="btn-primary" data-enter-village="1">Dorf betreten</button>
            </div>
            <p class="info-line" style="font-size:11px; color:var(--text-muted); margin-top:4px;">Tipp: Tippe eine leere Fläche auf der Weltkarte an, um deine Siedlung dorthin zu teleportieren.</p>
          `;
          document.getElementById('sheetBody').innerHTML = html;
        }

        function renderWorldNodeSheet(nodeId) {
          const info = getWorldNodeInfo(nodeId);
          if (!info) return;
          const nState = getWorldNodeState(nodeId);
          const pos = getNodePos(nodeId);
          const march = getActiveMarchForNode(nodeId);
          const enemyOcc = getEnemyNodeOccupant(nodeId);
          const now = Date.now();
          const freePop = getFreePop();
          const activeMarches = (state.worldMarches || []).length;
          const maxMarches = getMaxWorldMarches();
          const travelSec = getWorldMarchTravelSec(pos || info);
          const coordX = pos ? pos.coordX : Math.round((info.xPct / 100) * WORLD_GRID_COLS);
          const coordY = pos ? pos.coordY : Math.round((info.yPct / 100) * WORLD_GRID_ROWS);

          document.getElementById('sheetTitle').textContent = info.name;
          document.getElementById('sheetSub').textContent = `Stufe ${info.level} · ${RESOURCE_LABELS[info.resource]} · [X: ${coordX}, Y: ${coordY}]`;

          let html = `<p class="sheet-desc">${info.desc}</p>`;

          // Bereinige gatherDraft von inzwischen beschäftigten Helden / Truppen
          const busyHeroes = getDeployedHeroIds();
          gatherDraft.heroIds = (gatherDraft.heroIds || [])
            .filter((id) => !busyHeroes.has(id) && state.heroes && state.heroes[id] && state.heroes[id].unlocked)
            .slice(0, 3);
          for (const tk of Object.keys(TROOP_DEFS)) {
            gatherDraft.troops[tk] = Math.min(getAvailableTroopCount(tk), Math.max(0, gatherDraft.troops[tk] || 0));
          }

          const totalAvailSoldiers = Object.keys(TROOP_DEFS).reduce((s, k) => s + getAvailableTroopCount(k), 0);
          const totalSelectedSoldiers = Object.keys(TROOP_DEFS).reduce((s, k) => s + (gatherDraft.troops[k] || 0), 0);
          const selectedHeroCount = gatherDraft.heroIds.length;
          const usingCombatSquad = selectedHeroCount > 0 || totalSelectedSoldiers > 0;
          const carryCap = computeGatherCarryCapacity(info, gatherDraft.heroIds, gatherDraft.troops);
          const plannedAmount = Math.min(nState.remaining, carryCap);
          const gatherSec = getWorldGatherDurationSec(info, Math.max(1, plannedAmount), gatherDraft.heroIds, gatherDraft.troops);
          const speedMult = getGatherSquadSpeedMult(info.resource, gatherDraft.heroIds, gatherDraft.troops);
          const squadInfo = computeGatherSquadPower(gatherDraft.heroIds, gatherDraft.troops, usingCombatSquad ? 0 : info.workersNeeded);

          if (enemyOcc && !march) {
            const enemySoldiers =
              (enemyOcc.troops?.slinger || 0) + (enemyOcc.troops?.clubman || 0) + (enemyOcc.troops?.dinorider || 0);
            const enemyHeroes = (enemyOcc.heroIds || []).length;
            const remOccSec = Math.max(0, (enemyOcc.gatherEndsAt - now) / 1000);
            const ratio = squadInfo.total / Math.max(1, enemyOcc.squadPower || 50);
            const oddsLabel =
              !usingCombatSquad
                ? 'Helden/Soldaten nötig'
                : ratio >= 1.25
                ? 'Sehr hohe Siegchance'
                : ratio >= 1.02
                ? 'Vorteil (Glücksfaktor ±12%)'
                : ratio >= 0.84
                ? 'Knappes PvP-Gefecht (±12% Glück)'
                : 'Gegner deutlich stärker';
            const oddsColor =
              !usingCombatSquad
                ? '#f87171'
                : ratio >= 1.25
                ? '#4ade80'
                : ratio >= 1.02
                ? '#86efac'
                : ratio >= 0.84
                ? '#fbbf24'
                : '#f87171';

            html += `
              <div class="gather-pvp-banner">
                <div class="gather-pvp-banner-head">
                  <span>⚔ Besetzt von ${escapeHtmlMp(enemyOcc.tribeName || 'Fremdstamm')} (Feuer St. ${enemyOcc.bonfireLevel || 1})</span>
                  <span class="mono">KK ${fmtNum(enemyOcc.squadPower || 50)}</span>
                </div>
                <div class="gather-pvp-banner-sub">
                  Trupp vor Ort: <strong>${enemyHeroes} Helden · ${enemySoldiers} Soldaten</strong> · Sammelt noch <span class="mono">${fmtClock(remOccSec)}</span>.<br/>
                  Schicke bis zu 3 Helden + Soldaten hinein, um den Spieler anzugreifen — bist du stärker (mit etwas Kampfglück), vertreibst du ihn und übernimmst die Sammelstelle!
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; margin-top:2px;">
                  <span style="color:var(--text-secondary);">Deine PvP-KK: <strong class="mono">${fmtNum(squadInfo.total)}</strong></span>
                  <span style="font-weight:700; color:${oddsColor};">${oddsLabel}</span>
                </div>
              </div>
            `;
          }

          const nodePreviewReq = getWorldNodeUnitAndResourceSummary(nodeId);
          const reqUnitTier = nodePreviewReq ? nodePreviewReq.reqUnitTier : Math.max(1, Math.min(8, info.level || 1));
          const reqTierDef = (nodePreviewReq && nodePreviewReq.reqTierDef) || TROOP_TIER_MAP[reqUnitTier] || TROOP_TIER_DEFS[0];
          const highestOwnedTier = nodePreviewReq ? nodePreviewReq.highestOwnedTier : 1;
          const playerTierDef = (nodePreviewReq && nodePreviewReq.playerTierDef) || TROOP_TIER_MAP[highestOwnedTier] || TROOP_TIER_DEFS[0];
          const qualifiedUnitsOwned = nodePreviewReq ? nodePreviewReq.qualifiedUnitsOwned : 0;
          const isTierMet = nodePreviewReq ? nodePreviewReq.isTierMet : true;
          const reqUnitCount = nodePreviewReq ? nodePreviewReq.reqUnitCount : Math.max(2, reqUnitTier * 3);
          const reqCombatPower = nodePreviewReq ? nodePreviewReq.reqCombatPower : Math.max(30, reqUnitTier * 45);
          const tierBonusPct = nodePreviewReq ? nodePreviewReq.tierBonusPct : 0;
          const bonusYield = tierBonusPct > 0 ? Math.round(plannedAmount * (tierBonusPct / 100)) : 0;

          html += `
            <div class="wm-sheet-scout-box ${isTierMet ? 'is-met' : 'is-warn'}">
              <div class="wm-sheet-scout-head">
                <span class="wm-sheet-scout-title">Wildnis-Aufklärung vor Angriff</span>
                <span class="wm-nip-req-pill ${isTierMet ? 'met' : 'warn'}">
                  ${isTierMet ? `✓ Einheiten-Stufe ${reqUnitTier} erfüllt` : `⚠ Einheiten-Stufe ${reqUnitTier} erforderlich`}
                </span>
              </div>
              <div class="wm-sheet-scout-grid">
                <div class="wm-sheet-scout-col">
                  <span class="wm-sheet-scout-label">Zu erwartende Ressourcen</span>
                  <strong class="mono" style="color:${RESOURCE_COLORS[info.resource]}; font-size:13px;">
                    +${fmtNum(plannedAmount)} ${RESOURCE_LABELS[info.resource]}${bonusYield > 0 ? ` (+${fmtNum(bonusYield)} Bonus)` : ''}
                  </strong>
                  <span class="mono" style="font-size:10.5px; color:var(--text-secondary);">
                    Vorrat: ${fmtNum(nState.remaining)} / ${fmtNum(info.capacity)} ${RESOURCE_LABELS[info.resource]} · Max. Traglast ${fmtNum(carryCap)}
                  </span>
                </div>
                <div class="wm-sheet-scout-col">
                  <span class="wm-sheet-scout-label">Erforderliche Stufe der Einheiten</span>
                  <strong style="color:${reqTierDef.color || '#fde68a'}; font-size:12.5px;">
                    Stufe ${reqUnitTier} · Kat. ${reqTierDef.roman} (${reqTierDef.title})
                  </strong>
                  <span class="mono" style="font-size:10.5px; color:var(--text-secondary);">
                    Empf.: ab ${reqUnitCount} Einheiten (KK ${fmtNum(reqCombatPower)}) · Dein Stand: St. ${highestOwnedTier} (Kat. ${playerTierDef.roman}, ${qualifiedUnitsOwned}× St.${reqUnitTier}+)
                  </span>
                </div>
              </div>
            </div>
            <div class="stat-grid">
              <div class="stat-box">
                <div class="stat-label">Verbleibender Vorrat</div>
                <div class="stat-value mono" style="color:${RESOURCE_COLORS[info.resource]}">${nState.remaining} / ${info.capacity} ${RESOURCE_LABELS[info.resource]}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Traglast / Beute</div>
                <div class="stat-value mono">${plannedAmount} ${RESOURCE_LABELS[info.resource]} (Max ${carryCap})</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Marschzeit (einfach)</div>
                <div class="stat-value mono">${fmtDuration(travelSec)}${getVipBonuses().marchSpeedPct > 0 ? ` (VIP +${getVipBonuses().marchSpeedPct}%)` : hasTech('nets') ? ' (-20%)' : ''}</div>
              </div>
              <div class="stat-box">
                <div class="stat-label">Sammeldauer</div>
                <div class="stat-value mono">${fmtDuration(gatherSec)}${speedMult > 1 ? ` (+${Math.round((speedMult - 1) * 100)}%)` : ''}</div>
              </div>
            </div>
          `;

          if (march) {
            const total = Math.max(1000, march.phaseEndsAt - march.startedAt);
            const rem = Math.max(0, (march.phaseEndsAt - now) / 1000);
            const pct = Math.min(100, Math.max(0, ((now - march.startedAt) / total) * 100));
            const mRes = march.targetResource || info.resource;
            const mHeroNames = (march.heroes || [])
              .map((hId) => HEROES_LIST.find((h) => h.id === hId)?.name.split(' ')[0])
              .filter(Boolean);
            const mSoldCnt = (march.troops?.slinger || 0) + (march.troops?.clubman || 0) + (march.troops?.dinorider || 0);
            const phaseLabel =
              march.phase === 'marching_out'
                ? 'Trupp auf dem Hinmarsch'
                : march.phase === 'occupying'
                ? 'Sichert Sammelstelle (PvP)...'
                : march.phase === 'gathering'
                ? `Sammelt ${RESOURCE_LABELS[mRes]} (wird gegen Angriffe verteidigt)`
                : `Auf dem Rückweg mit +${march.carriedAmount} ${RESOURCE_LABELS[mRes]}`;

            html += `
              <div class="stat-box">
                <div class="queue-title"><span>${phaseLabel}</span><span class="mono">${fmtClock(rem)}</span></div>
                <div class="prog-bar"><div class="prog-fill ${march.phase === 'marching_back' ? 'done' : ''}" style="width:${pct.toFixed(1)}%"></div></div>
                <div style="margin-top:6px; font-size:11px; color:var(--text-secondary);">
                  Trupp: ${mHeroNames.length ? mHeroNames.join(', ') : `${march.workers || 0} Dorfbewohner`} · ${mSoldCnt} Soldaten · <strong class="mono">KK ${fmtNum(march.squadPower || 0)}</strong>
                </div>
              </div>
            `;
            if (march.phase !== 'marching_back') {
              html += `<button class="btn-secondary" data-wm-recall="${march.id}">Trupp zurückrufen${march.phase === 'gathering' ? ' (bisherige Beute behalten)' : ''}</button>`;
            }
          } else {
            // 3-Helden-Auswahl für die Sammelstelle
            const unlockedHeroes = HEROES_LIST.filter((h) => state.heroes && state.heroes[h.id] && state.heroes[h.id].unlocked);
            html += `
              <div>
                <p class="sheet-section-title">Helden für Sammelstelle wählen (${selectedHeroCount} / 3)</p>
                <div class="hunt-hero-grid">
                  ${unlockedHeroes
                    .map((h) => {
                      const hSt = state.heroes[h.id];
                      const busy = busyHeroes.has(h.id);
                      const sel = gatherDraft.heroIds.includes(h.id);
                      const pwr = getHeroPower(h, hSt);
                      return `
                        <button class="hunt-hero-btn ${sel ? 'selected' : ''}" data-gather-toggle-hero="${h.id}" ${busy ? 'disabled' : ''}>
                          <div style="display:flex; width:100%; justify-content:space-between; align-items:center; gap:4px;">
                            <span style="font-size:11.5px; font-weight:700; color:var(--text-primary);">${h.name.split(' ')[0]}</span>
                            <span class="mono" style="font-size:10px; color:${busy ? '#f87171' : sel ? '#fbbf24' : 'var(--text-muted)'};">${busy ? 'Im Einsatz' : `KK ${fmtNum(pwr)}`}</span>
                          </div>
                          <span style="font-size:10px; color:var(--text-secondary);">${h.role} · St. ${hSt.level}</span>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;

            // Ausgebildete Soldaten auswählen
            html += `
              <div>
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
                  <p class="sheet-section-title" style="margin:0;">Soldaten mitschicken (${totalSelectedSoldiers} gewählt)</p>
                  <div style="display:inline-flex; gap:5px;">
                    <button class="hunt-mini-btn" data-gather-fill-all="1" ${totalAvailSoldiers <= 0 ? 'disabled' : ''}>Alle</button>
                    <button class="hunt-mini-btn" data-gather-clear="1" ${totalSelectedSoldiers <= 0 ? 'disabled' : ''}>0</button>
                  </div>
                </div>
                <div class="hunt-troop-list">
                  ${Object.values(TROOP_DEFS)
                    .map((td) => {
                      const avail = getAvailableTroopCount(td.id);
                      const chosen = gatherDraft.troops[td.id] || 0;
                      return `
                        <div class="hunt-troop-row">
                          <div>
                            <div style="font-size:12px; font-weight:700; color:var(--text-primary);">${td.name} <span style="font-size:10.5px; color:var(--text-muted);">(${td.role})</span></div>
                            <div class="mono" style="font-size:10.5px; color:var(--text-secondary);">Gewählt: ${chosen} / ${avail} frei · ${td.powerPerUnit} KK</div>
                          </div>
                          <div class="hunt-troop-controls">
                            <button class="hunt-mini-btn" data-gather-troop-delta="${td.id}|-5" ${chosen <= 0 ? 'disabled' : ''}>-5</button>
                            <button class="hunt-mini-btn" data-gather-troop-delta="${td.id}|-1" ${chosen <= 0 ? 'disabled' : ''}>−</button>
                            <button class="hunt-mini-btn" data-gather-troop-delta="${td.id}|1" ${chosen >= avail ? 'disabled' : ''}>+</button>
                            <button class="hunt-mini-btn" data-gather-troop-max="${td.id}" ${chosen >= avail ? 'disabled' : ''}>Max</button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `;

            const hasSlot = activeMarches < maxMarches;
            const hasForce = enemyOcc ? usingCombatSquad : usingCombatSquad || freePop >= info.workersNeeded;
            const canSend = hasSlot && hasForce && nState.remaining > 0;

            html += `
              <div class="hunt-power-bar">
                <div>
                  <div style="font-size:10.5px; color:var(--text-muted);">Sammeltrupp-Kampfkraft (PvP-Schutz)</div>
                  <div class="mono" style="font-size:13px; font-weight:700; color:var(--text-primary);">KK ${fmtNum(squadInfo.total)}${squadInfo.pvpBonusPct > 0 ? ` <span style="font-size:10px; color:#86efac;">(PvP-Skills +${squadInfo.pvpBonusPct}%)</span>` : ''}</div>
                </div>
                <span style="font-size:11px; font-weight:700; color:${usingCombatSquad ? '#4ade80' : '#fbbf24'}; text-align:right;">
                  ${usingCombatSquad ? `${selectedHeroCount} Helden · ${totalSelectedSoldiers} Soldaten` : `Fallback: ${info.workersNeeded} Dorfbewohner`}
                </span>
              </div>
              <div class="req-list">
                <div class="req-row ${hasSlot ? 'met' : 'missing'}">
                  <div class="req-main"><span class="req-mark">${hasSlot ? '✓' : '✕'}</span><span>Freier Marschwarteschlangen-Slot (${activeMarches}/${maxMarches} aktiv)</span></div>
                </div>
                <div class="req-row ${hasForce ? 'met' : 'missing'}">
                  <div class="req-main"><span class="req-mark">${hasForce ? '✓' : '✕'}</span><span>${
                    enemyOcc
                      ? 'Mindestens 1 Held oder Soldat für PvP-Angriff nötig'
                      : usingCombatSquad
                      ? `Kampf-Sammeltrupp bereit (kein Dorfbewohner nötig)`
                      : `${info.workersNeeded} freie Dorfbewohner oder Helden/Soldaten (${freePop} Bewohner frei)`
                  }</span></div>
                </div>
              </div>
              <button class="btn-primary" data-wm-send="${info.id}" ${canSend ? '' : 'disabled'}>
                ${
                  !hasSlot
                    ? 'Alle Marschwarteschlangen belegt'
                    : !hasForce
                    ? enemyOcc
                      ? 'Helden oder Soldaten zum Angreifen wählen'
                      : 'Helden/Soldaten oder freie Bewohner nötig'
                    : enemyOcc
                    ? `⚔ Sammelstelle angreifen & erobern (KK ${fmtNum(squadInfo.total)})`
                    : `Sammeltrupp entsenden (${plannedAmount} ${RESOURCE_LABELS[info.resource]})`
                }
              </button>
            `;
          }

          document.getElementById('sheetBody').innerHTML = html;
        }

        function renderBuildingSheet(buildingId, subTab = 'building') {
          const def = BUILDINGS[buildingId];
          const bState = state.buildings[buildingId];
          const bonfireLvl = state.buildings.bonfire.level;
          const evalReq = evaluateBuildingRequirements(buildingId);
          const rates = computeEconomyRates();
          const now = Date.now();
          const isBuildingThis = state.activeBuild && state.activeBuild.buildingId === buildingId;

          document.getElementById('sheetTitle').textContent = def.name;
          const capText = def.isMain
            ? `Stufe ${bState.level} / ${MAX_LEVEL} · Setzt globales Stufen-Limit`
            : `Stufe ${bState.level} / ${MAX_LEVEL} · Aktuelles Cap: Stufe ${bonfireLvl} (Signalfeuer)`;
          document.getElementById('sheetSub').textContent = capText;

          let html = '';

          // Für das Forschungsgebäude (Werkstatt / Schamanen-Zelt): Umschalter Forschungsbaum <-> Gebäude & Ausbau
          if (buildingId === 'workshop') {
            html += `
              <div class="sheet-tabs" role="tablist">
                <button class="sheet-tab-btn ${subTab === 'tree' ? 'active' : ''}" data-workshop-tab="tree">Forschungsbaum (${state.completedTechs.length}/${RESEARCH_LIST.length})</button>
                <button class="sheet-tab-btn ${subTab === 'building' ? 'active' : ''}" data-workshop-tab="building">Gebäude &amp; Ausbau</button>
              </div>
            `;
            if (subTab === 'tree') {
              html += buildResearchTreeHTML();
              document.getElementById('sheetBody').innerHTML = html;
              return;
            }
          }

          // Für die Heldenhöhle: Umschalter Knochen-Beschwörung <-> Gebäude & Ausbau
          if (buildingId === 'hero_cave') {
            const inv = state.inventory || {};
            html += `
              <div class="sheet-tabs" role="tablist">
                <button class="sheet-tab-btn ${subTab === 'summon' ? 'active' : ''}" data-cave-tab="summon">Beschwörung (${inv.bones || 0} / ${inv.goldenBones || 0})</button>
                <button class="sheet-tab-btn ${subTab === 'building' ? 'active' : ''}" data-cave-tab="building">Gebäude &amp; Ausbau</button>
              </div>
            `;
            if (subTab === 'summon') {
              html += buildHeroCaveSummonHTML();
              document.getElementById('sheetBody').innerHTML = html;
              return;
            }
          }

          // Für Kasernen (Steinschleuderer, Keulenschwinger, Dinoreiter): Ausbildung <-> Gebäude & Ausbau
          if (def.troopType) {
            const tCount = (state.troops && state.troops[def.troopType]) || 0;
            const bodyEl = document.getElementById('sheetBody');
            if (subTab === 'train' && bodyEl) {
              const nextSig = getBarracksTrainRenderSignature(def.troopType);
              if (
                bodyEl.dataset.barracksTrainSig === nextSig &&
                bodyEl.querySelector(`[data-barracks-train-root="${def.troopType}"]`)
              ) {
                updateBarracksTrainDOM(bodyEl, def.troopType);
                return;
              }
            }
            html += `
              <div class="sheet-tabs" role="tablist">
                <button class="sheet-tab-btn ${subTab === 'train' ? 'active' : ''}" data-barracks-tab="train">Ausbildung (${tCount})</button>
                <button class="sheet-tab-btn ${subTab === 'building' ? 'active' : ''}" data-barracks-tab="building">Gebäude &amp; Ausbau</button>
              </div>
            `;
            if (subTab === 'train') {
              html += buildBarracksTrainHTML(def.troopType);
              if (bodyEl) {
                bodyEl.innerHTML = html;
                bodyEl.dataset.barracksTrainSig = getBarracksTrainRenderSignature(def.troopType);
              }
              return;
            }
          }

          // Für Krankenzelt: Heilung <-> Gebäude & Ausbau
          if (buildingId === 'infirmary') {
            const injCnt = getTotalInjuredTroops();
            const bodyEl = document.getElementById('sheetBody');
            if (subTab === 'heal' && bodyEl) {
              const nextSig = getInfirmaryHealRenderSignature();
              if (bodyEl.dataset.infirmaryHealSig === nextSig && bodyEl.querySelector('[data-infirmary-heal-stage]')) {
                updateInfirmaryHealDOM(bodyEl);
                return;
              }
            }
            html += `
              <div class="sheet-tabs" role="tablist">
                <button class="sheet-tab-btn ${subTab === 'heal' ? 'active' : ''}" data-infirmary-tab="heal">Lazarett (${injCnt})</button>
                <button class="sheet-tab-btn ${subTab === 'building' ? 'active' : ''}" data-infirmary-tab="building">Gebäude &amp; Ausbau</button>
              </div>
            `;
            if (subTab === 'heal') {
              html += buildInfirmaryHTML();
              if (bodyEl) {
                bodyEl.innerHTML = html;
                bodyEl.dataset.infirmaryHealSig = getInfirmaryHealRenderSignature();
              }
              return;
            }
          }

          // Für Friedhof: Wiedererweckung <-> Gebäude & Ausbau
          if (buildingId === 'graveyard') {
            const falCnt = getTotalFallenTroops();
            html += `
              <div class="sheet-tabs" role="tablist">
                <button class="sheet-tab-btn ${subTab === 'revive' ? 'active' : ''}" data-graveyard-tab="revive">Friedhof (${falCnt})</button>
                <button class="sheet-tab-btn ${subTab === 'building' ? 'active' : ''}" data-graveyard-tab="building">Gebäude &amp; Ausbau</button>
              </div>
            `;
            if (subTab === 'revive') {
              html += buildGraveyardHTML();
              document.getElementById('sheetBody').innerHTML = html;
              return;
            }
          }

          // Für Marktplatz: Gratis-Ausdauer <-> Gebäude & Ausbau
          if (buildingId === 'marketplace') {
            html += `
              <div class="sheet-tabs" role="tablist">
                <button class="sheet-tab-btn ${subTab === 'market' ? 'active' : ''}" data-marketplace-tab="market">Ausdauer (+${MARKET_STAMINA_REWARD})</button>
                <button class="sheet-tab-btn ${subTab === 'building' ? 'active' : ''}" data-marketplace-tab="building">Gebäude &amp; Ausbau</button>
              </div>
            `;
            if (subTab === 'market') {
              html += buildMarketplaceHTML();
              document.getElementById('sheetBody').innerHTML = html;
              return;
            }
          }

          // Für Lagerhaus: Ressourcenschutz <-> Gebäude & Ausbau
          if (buildingId === 'warehouse') {
            html += `
              <div class="sheet-tabs" role="tablist">
                <button class="sheet-tab-btn ${subTab === 'vault' ? 'active' : ''}" data-warehouse-tab="vault">Safe-Kapazität</button>
                <button class="sheet-tab-btn ${subTab === 'building' ? 'active' : ''}" data-warehouse-tab="building">Gebäude &amp; Ausbau</button>
              </div>
            `;
            if (subTab === 'vault') {
              html += buildWarehouseHTML();
              document.getElementById('sheetBody').innerHTML = html;
              return;
            }
          }

          html += `<p class="info-line">${def.desc}</p>`;

          // Epische 5-Stufen-Gebäude-Evolution (Stufe 5, 10, 15, 20, 25)
          const epicInfo = getBuildingEpicTierInfo(bState.level);
          const nextEpicMilestone = epicInfo.next
            ? `Nächste epische Optik-Verwandlung ab <strong>Stufe ${epicInfo.next.minLevel}</strong> (${epicInfo.next.title})`
            : 'Höchste epische Evolutionsstufe erreicht!';
          const worldSyncNote =
            buildingId === 'bonfire'
              ? '<div style="margin-top:4px; font-size:10.5px; color:#86efac;">🌍 <strong>Weltkarten-Synchronisation aktiv:</strong> Jede 5-Stufen-Verwandlung des Signalfeuers verändert sofort auch das Aussehen deiner Siedlung auf der Weltkarte!</div>'
              : '';
          html += `
            <div class="building-epic-tier-card tier-${epicInfo.tier}" style="--epic-accent:${epicInfo.current.color};">
              <div class="building-epic-tier-head">
                <span class="building-epic-tier-title">
                  ${epicInfo.tier > 0 ? `<span class="b-epic-badge tier-${epicInfo.tier}">★${epicInfo.current.roman}</span>` : ''}
                  <span>Optik-Stufe: ${epicInfo.current.title}</span>
                </span>
                <span class="mono" style="font-size:10.5px; color:${epicInfo.current.color};">Alle 5 Stufen</span>
              </div>
              <div class="building-epic-tier-desc">${epicInfo.current.desc}</div>
              <div class="building-epic-tier-steps">
                ${BUILDING_EPIC_TIERS.slice(1)
                  .map(
                    (t) =>
                      `<span class="epic-step-chip ${bState.level >= t.minLevel ? 'unlocked' : ''}" style="--chip-col:${t.color};">St.${t.minLevel} ★${t.roman}</span>`
                  )
                  .join('')}
              </div>
              <div class="building-epic-tier-next">${nextEpicMilestone}</div>
              ${worldSyncNote}
            </div>
          `;

          // Leistungs-Übersicht
          if (buildingId === 'bonfire') {
            const emberPct = Math.round(state.ember);
            const eSt = getEmberStatus(emberPct);
            const overheat = isOverheatMode();
            const curQueues = getMaxWorldMarches();
            const nextQueueLvl = getNextMarchQueueUnlockLevel();
            const emberStatusLabel = !rates.autoFeedActive
              ? 'Kein Holz!'
              : overheat
              ? 'Auto · Überheizt'
              : `Auto · ${eSt.label}`;
            const emberStatusColor = !rates.autoFeedActive
              ? '#ef4444'
              : overheat
              ? '#fb923c'
              : eSt.color;
            html += `
              <div>
                <p class="sheet-section-title">Glut-Anzeige, Signalfeuer &amp; Heizmodus</p>
                <div class="bonfire-ember-card">
                  <div class="bonfire-ember-head">
                    <span class="mono">Glut ${emberPct}%</span>
                    <span style="color:${emberStatusColor};">${emberStatusLabel}</span>
                  </div>
                  <div class="bonfire-ember-track">
                    <div class="ember-bar-fill" style="width:${emberPct}%;"></div>
                  </div>
                </div>
                <div class="stat-grid">
                  <div class="stat-box">
                    <div class="stat-label">Auto-Verbrauch</div>
                    <div class="stat-value">-${Math.round(rates.woodBurn)} Holz/Min.</div>
                  </div>
                  <div class="stat-box">
                    <div class="stat-label">Marschwarteschlangen (Max 5)</div>
                    <div class="stat-value mono" style="color:#fde68a;">${(state.worldMarches || []).length} / ${curQueues} aktiv</div>
                  </div>
                  <div class="stat-box">
                    <div class="stat-label">Nächste Warteschlange</div>
                    <div class="stat-value mono">${nextQueueLvl ? `Ab Signalfeuer St. ${nextQueueLvl}` : 'Alle 5 freigeschaltet'}</div>
                  </div>
                  <div class="stat-box">
                    <div class="stat-label">Heizmodus</div>
                    <div class="stat-value" style="color:${overheat ? '#fb923c' : '#fde68a'};">${overheat ? 'Überheizt (1,8× Holz)' : 'Normalmodus'}</div>
                  </div>
                </div>
                <div class="mode-switch-lg" style="margin-top:10px;" role="group" aria-label="Dauerhafter Signalfeuer-Modus">
                  <button class="mode-lg-btn ${!overheat ? 'active-normal' : ''}" data-set-fire-mode="normal">
                    <span>Normalmodus</span>
                    <span class="mode-lg-sub">Standard-Holz · Basiswärme</span>
                  </button>
                  <button class="mode-lg-btn ${overheat ? 'active-overheat' : ''}" data-set-fire-mode="overheat">
                    <span>Überheizmodus</span>
                    <span class="mode-lg-sub">1,8× Holz · Voller Sturmschutz</span>
                  </button>
                </div>
                <p class="info-line" style="font-size:11.5px; color:var(--text-muted); margin-top:7px;">
                  Der gewählte Modus bleibt dauerhaft aktiv. Marschwarteschlangen steigen mit dem Signalfeuer (St. 1/4/9/15/21 → bis 5 Märsche, Max-Stufe ${MAX_LEVEL}).
                </p>
              </div>
            `;
          } else if (buildingId === 'hut') {
            html += `
              <div class="stat-grid">
                <div class="stat-box">
                  <div class="stat-label">Aktuelles Bewohner-Limit</div>
                  <div class="stat-value">${state.pop.total} / ${getPopMax()} Bewohner</div>
                </div>
                <div class="stat-box">
                  <div class="stat-label">Nächste Stufe</div>
                  <div class="stat-value">${evalReq.isMax ? 'Maximal' : `Max. ${def.popCap(bState.level + 1)} Bewohner`}</div>
                </div>
              </div>
            `;
          } else if (bState.level > 0) {
            let stat1Label = 'Aktuelle Leistung';
            let stat1Val = '—';
            let stat2Label = 'Nächste Stufe';
            let stat2Val = evalReq.isMax ? 'Maximal' : `+${def.maxWorkers ? def.maxWorkers(bState.level + 1) - def.maxWorkers(bState.level) : 0} Slot`;

            const vipActive = getVipBonuses();
            if (buildingId === 'hunter') {
              stat1Label = `Ertrag (VIP +${vipActive.resProdPct}%)`;
              stat1Val = `+${Math.round(rates.meatProd)} Fleisch · +${Math.round(rates.furNet)} Fell/m`;
              stat2Label = 'Fallenbau-Bonus';
              stat2Val = hasTech('traps') ? 'Aktiv (+1 passiver Slot)' : 'Nicht erforscht';
            } else if (buildingId === 'lumber') {
              stat1Label = `Holz-Ausbeute (VIP +${vipActive.resProdPct}%)`;
              stat1Val = `+${Math.round(rates.woodProd)} Holz/Min.`;
              stat2Label = 'Steinbeile-Bonus';
              stat2Val = hasTech('axes') ? '+25 % aktiv' : 'Nicht erforscht';
            } else if (buildingId === 'quarry') {
              stat1Label = `Stein-Ausbeute (VIP +${vipActive.resProdPct}%)`;
              stat1Val = `+${Math.round(rates.stoneNet)} Stein/Min.`;
              stat2Label = 'Schlägel & Keile';
              stat2Val = hasTech('wedges') ? '+25 % aktiv' : 'Nicht erforscht';
            } else if (buildingId === 'workshop') {
              stat1Label = 'Forschungstempo';
              stat1Val = `+${bState.workers * 8 + Math.round(getHeroBonuses().research * 100) + (vipActive.researchSpeedPct || 0)} % Bonus`;
              stat2Label = 'Forschungsstufen';
              stat2Val = `Bis Stufe ${Math.min(4, bState.level)} offen`;
            } else if (buildingId === 'scout') {
              stat1Label = 'Expeditions-Plätze';
              stat1Val = `${state.activeExpeditions.length} / ${getMaxExpeditions()} aktiv`;
              stat2Label = 'Marsch- & Spähertempo';
              stat2Val = `+${bState.workers * 6 + (vipActive.marchSpeedPct || 0)} % schneller`;
            } else if (buildingId === 'hero_cave') {
              const cdSec = Math.round(Math.max(240000, FREE_BONE_COOLDOWN_MS - (bState.level - 1) * 35000) / 1000);
              stat1Label = 'Ressourcen-Fund-Bonus';
              stat1Val = `+${(bState.level - 1) * 15} % Beute`;
              stat2Label = 'Gratis-Knochen Intervall';
              stat2Val = fmtDuration(cdSec);
            } else if (buildingId === 'infirmary') {
              stat1Label = 'Betten-Kapazität';
              stat1Val = `${getTotalInjuredTroops()} / ${getInfirmaryCapacity(bState.level)} Betten`;
              stat2Label = 'Heiltempo-Bonus';
              stat2Val = `+${Math.round((bState.level - 1) * 10 + (bState.workers || 0) * 15)} % schneller`;
            } else if (buildingId === 'graveyard') {
              stat1Label = 'Gefallene Einheiten';
              stat1Val = `${getTotalFallenTroops()} auf dem Friedhof`;
              stat2Label = 'Wiedererweckung / Totem';
              stat2Val = `Bis zu ${getGraveyardRevivePerTotem(bState.level)} Einheiten`;
            } else if (buildingId === 'marketplace') {
              const remSec = Math.max(0, Math.ceil(((state.marketClaimAt || 0) - now) / 1000));
              stat1Label = 'Gratis-Ausdauer (12h)';
              stat1Val = remSec <= 0 ? `+${MARKET_STAMINA_REWARD} abholbereit!` : `In ${fmtClock(remSec)}`;
              stat2Label = 'Ausdauer-Regen-Bonus';
              stat2Val = `+${bState.level * 5} % Tempo`;
            } else if (buildingId === 'warehouse') {
              const caps = getWarehouseSafeCaps(bState.level);
              stat1Label = 'Safe-Schutz (Fleisch/Holz)';
              stat1Val = `je ${fmtNum(caps.wood)} geschützt`;
              stat2Label = 'Safe-Schutz (Stein/Fell)';
              stat2Val = `${fmtNum(caps.stone)} / ${fmtNum(caps.fur)}`;
            } else if (def.troopType) {
              const tDef = TROOP_DEFS[def.troopType];
              const cnt = (state.troops && state.troops[def.troopType]) || 0;
              stat1Label = `Bestand (${tDef.role})`;
              stat1Val = `${fmtNum(cnt)} Einheiten`;
              stat2Label = 'Ausbildungs-Losgröße';
              stat2Val = `${tDef.batchSize + Math.floor((bState.level - 1) * 1.5)}× pro Auftrag`;
            }

            html += `
              <div class="stat-grid">
                <div class="stat-box"><div class="stat-label">${stat1Label}</div><div class="stat-value">${stat1Val}</div></div>
                <div class="stat-box"><div class="stat-label">${stat2Label}</div><div class="stat-value">${stat2Val}</div></div>
              </div>
            `;
          }

          // Arbeiter-Zuweisung direkt im Detailfenster ([-], [+])
          if (def.hasWorkers && bState.level > 0) {
            const maxW = def.maxWorkers(bState.level);
            const free = getFreePop();
            html += `
              <div>
                <p class="sheet-section-title">Arbeitsplatz-Zuweisung (${def.workerLabel} · ${free} Bewohner frei)</p>
                <div class="worker-control-row">
                  <div style="font-size:12px; color:var(--text-secondary);">${def.workerDesc}</div>
                  <div class="worker-stepper">
                    <button class="step-btn" data-worker-id="${buildingId}" data-worker-delta="-1" ${bState.workers <= 0 ? 'disabled' : ''} aria-label="Arbeiter entfernen">−</button>
                    <span class="worker-count-display">${bState.workers}/${maxW}</span>
                    <button class="step-btn" data-worker-id="${buildingId}" data-worker-delta="1" ${bState.workers >= maxW || free <= 0 ? 'disabled' : ''} aria-label="Arbeiter hinzufügen">+</button>
                  </div>
                </div>
              </div>
            `;
          }

          // Ausbau-Bereich & STRIKTE ABHÄNGIGKEITS-CHECKLISTE
          if (!evalReq.isMax) {
            const target = evalReq.targetLevel;
            const cost = getBuildingCost(buildingId, target);
            const dur = getBuildingDuration(buildingId, target);

            html += `<div><p class="sheet-section-title">Voraussetzungen für Stufe ${target}</p><div class="req-list">`;
            for (const chk of evalReq.checks) {
              html += `
                <div class="req-row ${chk.met ? 'met' : 'missing'}">
                  <div class="req-main">
                    <span class="req-mark">${chk.met ? '✓' : '✕'}</span>
                    <span>${chk.label}</span>
                  </div>
                  <span class="req-status-tag mono">${chk.met ? 'Erfüllt' : `Fehlt (${chk.currentText})`}</span>
                </div>
              `;
            }
            html += `</div>`;

            if (evalReq.nextHint) {
              html += `
                <div class="next-step-hint">
                  <span>${evalReq.nextHint.text}</span>
                  <button class="jump-btn" data-jump-building="${evalReq.nextHint.buildingId}">${evalReq.nextHint.buttonLabel} →</button>
                </div>
              `;
            }
            html += `</div>`;

            // Kosten & Bauzeit
            const vipBuildPct = getVipBonuses().buildSpeedPct || 0;
            html += `<div><p class="sheet-section-title">Kosten &amp; Bauzeit (Dauer: ${fmtDuration(dur)}${vipBuildPct > 0 ? ` · VIP +${vipBuildPct}% Bautempo` : ''})</p><div class="cost-grid">`;
            for (const [res, amt] of Object.entries(cost)) {
              const have = Math.floor(state.resources[res] || 0);
              const ok = have >= amt;
              html += `
                <div class="cost-item ${ok ? 'enough' : 'short'}">
                  <span>${RESOURCE_LABELS[res]}</span>
                  <span class="cost-nums">${fmtNum(have)} / ${fmtNum(amt)}</span>
                </div>
              `;
            }
            html += `</div></div>`;

            // Ausbau-Button oder laufender Fortschritt
            if (isBuildingThis) {
              const total = Math.max(1, (state.activeBuild.endsAt - state.activeBuild.startedAt) / 1000);
              const rem = Math.max(0, (state.activeBuild.endsAt - now) / 1000);
              const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
              const sapCost = getSapphireInstantCost(rem);
              const canSap = getSapphireBalance() >= sapCost;
              html += `
                <div>
                  <div class="queue-title"><span>Ausbau auf Stufe ${target} läuft...</span><span class="mono">${fmtClock(rem)}</span></div>
                  <div class="prog-bar"><div class="prog-fill" style="width:${pct.toFixed(1)}%"></div></div>
                  ${
                    rem <= getFreeFinishSec()
                      ? `<button class="btn-primary" style="margin-top:10px; background:var(--state-ok); color:#052e16;" data-action="free-build">Gratis sofort fertigstellen</button>`
                      : `<button type="button" class="sapphire-speedup-btn" data-sapphire-speedup="build" ${canSap ? '' : 'disabled'}>${SAPPHIRE_ICON_SVG}<span>Mit <strong class="mono">${sapCost}</strong> Saphiren sofort fertigstellen</span></button>`
                  }
                </div>
              `;
            } else {
              const busyOther = Boolean(state.activeBuild);
              const affordable = canAfford(cost);
              const enabled = evalReq.allMet && affordable && !busyOther;
              let btnText = bState.level === 0 ? `Errichten (Stufe 1)` : `Ausbauen auf Stufe ${target}`;
              if (busyOther) btnText = `Anderer Bauauftrag aktiv`;
              else if (!evalReq.allMet) btnText = `Voraussetzungen fehlen`;
              else if (!affordable) btnText = `Ressourcen fehlen`;

              html += `<button class="btn-primary" data-upgrade-building="${buildingId}" ${enabled ? '' : 'disabled'}>${btnText}</button>`;
            }
          } else {
            html += `<div class="req-row met"><div class="req-main"><span class="req-mark">✓</span><span>Maximale Ausbaustufe (${MAX_LEVEL}) erreicht.</span></div></div>`;
          }

          document.getElementById('sheetBody').innerHTML = html;
        }

        function renderResearchSheet(techId) {
          const tech = RESEARCH_LIST.find((t) => t.id === techId);
          if (!tech) return;
          const info = evaluateResearchStatus(tech);
          const dur = getResearchDuration(tech);
          const now = Date.now();

          document.getElementById('sheetTitle').textContent = tech.name;
          document.getElementById('sheetSub').textContent = `Urzeit-Forschung · Status: ${info.label}`;

          let html = `
            <button class="back-inline-btn" data-back-research-tree="1">← Zurück zum Forschungsbaum</button>
            <p class="info-line">${tech.detail}</p>
            <div class="stat-box">
              <div class="stat-label">Dauerhafter Effekt</div>
              <div class="stat-value" style="font-family:var(--font-body); font-size:13.5px; color:var(--accent-amber);">${tech.effect}</div>
            </div>
          `;

          if (info.status !== 'done') {
            html += `<div><p class="sheet-section-title">Voraussetzungen</p><div class="req-list">`;
            for (const chk of info.checks) {
              html += `
                <div class="req-row ${chk.met ? 'met' : 'missing'}">
                  <div class="req-main">
                    <span class="req-mark">${chk.met ? '✓' : '✕'}</span>
                    <span>${chk.label}</span>
                  </div>
                  <span class="req-status-tag mono">${chk.met ? 'Erfüllt' : `Fehlt (${chk.currentText})`}</span>
                </div>
              `;
            }
            html += `</div>`;

            const missingWs = info.checks.find((c) => !c.met && c.targetBuildingId);
            if (missingWs) {
              html += `
                <div class="next-step-hint">
                  <span>Als Nächstes: Werkstatt / Schamanen-Zelt auf Stufe ${missingWs.neededLevel} ausbauen.</span>
                  <button class="jump-btn" data-jump-building="workshop" data-jump-subtab="building">Gebäude ausbauen →</button>
                </div>
              `;
            }
            html += `</div>`;

            html += `<div><p class="sheet-section-title">Forschungskosten &amp; Dauer (${fmtDuration(dur)})</p><div class="cost-grid">`;
            for (const [res, amt] of Object.entries(tech.cost)) {
              const have = Math.floor(state.resources[res] || 0);
              const ok = have >= amt;
              html += `
                <div class="cost-item ${ok ? 'enough' : 'short'}">
                  <span>${RESOURCE_LABELS[res]}</span>
                  <span class="cost-nums">${fmtNum(have)} / ${fmtNum(amt)}</span>
                </div>
              `;
            }
            html += `</div></div>`;

            if (info.status === 'running' && state.activeResearch) {
              const total = Math.max(1, (state.activeResearch.endsAt - state.activeResearch.startedAt) / 1000);
              const rem = Math.max(0, (state.activeResearch.endsAt - now) / 1000);
              const pct = Math.min(100, Math.max(0, ((total - rem) / total) * 100));
              const sapCost = getSapphireInstantCost(rem);
              const canSap = getSapphireBalance() >= sapCost;
              html += `
                <div>
                  <div class="queue-title"><span>Forschung läuft...</span><span class="mono">${fmtClock(rem)}</span></div>
                  <div class="prog-bar"><div class="prog-fill" style="width:${pct.toFixed(1)}%"></div></div>
                  ${
                    rem <= getFreeFinishSec()
                      ? `<button class="btn-primary" style="margin-top:10px; background:var(--state-ok); color:#052e16;" data-action="free-research">Gratis sofort abschließen</button>`
                      : `<button type="button" class="sapphire-speedup-btn" data-sapphire-speedup="research" ${canSap ? '' : 'disabled'}>${SAPPHIRE_ICON_SVG}<span>Mit <strong class="mono">${sapCost}</strong> Saphiren sofort abschließen</span></button>`
                  }
                </div>
              `;
            } else {
              const busyOther = Boolean(state.activeResearch);
              const label = busyOther
                ? 'Andere Forschung aktiv'
                : info.status === 'locked'
                ? 'Voraussetzungen fehlen'
                : !canAfford(tech.cost)
                ? 'Ressourcen fehlen'
                : `Forschung starten (${fmtDuration(dur)})`;
              html += `<button class="btn-primary" data-start-tech="${tech.id}" ${info.canStart ? '' : 'disabled'}>${label}</button>`;
            }
          } else {
            html += `<div class="req-row met"><div class="req-main"><span class="req-mark">✓</span><span>Diese Urzeit-Technologie ist vollständig erforscht und dauerhaft aktiv.</span></div></div>`;
          }

          document.getElementById('sheetBody').innerHTML = html;
        }

        function renderAll() {
          if (!isShellMounted()) return;
          renderHUD();
          if (activeTab === 'village') renderVillageMap();
          else if (activeTab === 'worldmap') renderWorldMap();
          else if (activeTab === 'heroes') renderHeroesTab();
          else if (activeTab === 'inventory') renderInventoryTab();
          else if (activeTab === 'wilderness') renderWildernessTab();

          if (openSheet) renderSheet();
        }

        function switchTab(tabName) {
          const valid = ['village', 'worldmap', 'heroes', 'inventory', 'wilderness', 'alliance'];
          if (!valid.includes(tabName)) tabName = 'village';
          activeTab = tabName;
          document.querySelectorAll('.tab-view').forEach((v) => v.classList.remove('active'));
          const nextTabEl = document.getElementById(`tab-${tabName}`);
          if (nextTabEl) nextTabEl.classList.add('active');
          document.querySelectorAll('.tab-btn').forEach((b) => {
            b.classList.toggle('active', b.dataset.tab === tabName);
          });
          SoundFX.play('tap');
          if (window.Village3D) {
            window.Village3D.setVisible(tabName === 'village');
          }
          if (window.WorldMap3D) {
            window.WorldMap3D.setVisible(tabName === 'worldmap');
          }
          if (tabName === 'village') resizeVillageScene();
          if (tabName === 'worldmap' && window.WorldMap3D) window.WorldMap3D.resize();
          renderAll();
          if (typeof emitSnapshot === 'function') emitSnapshot();
        }

        /* =====================================================================
           11. ZENTRALE MODALE (RÜCKKEHR-BERICHT & EINSTELLUNGEN / RESET)
           ===================================================================== */
        function openCenterModal(html) {
          const backdrop = document.getElementById('centerModalBackdrop');
          const content = document.getElementById('centerModalContent');
          if (!backdrop || !content) return;
          content.innerHTML = html;
          backdrop.classList.add('open');
        }

        function closeCenterModal() {
          document.getElementById('centerModalBackdrop')?.classList.remove('open');
        }

        /* =====================================================================
           11B. KAMPF-ANIMATIONEN & KAMPF-LOG-POPUPS (HELDEN-REITER & DINOJAGD)
           ===================================================================== */
        function getBattleLogById(battleId) {
          if (!battleId || !Array.isArray(state.huntLogs)) return null;
          return state.huntLogs.find((b) => b.id === battleId) || null;
        }

        function getUnreadBattleCount() {
          if (!Array.isArray(state.huntLogs)) return 0;
          return state.huntLogs.filter((b) => !b.read).length;
        }

        function markAllBattlesRead() {
          if (!Array.isArray(state.huntLogs)) return;
          let changed = false;
          for (const b of state.huntLogs) {
            if (!b.read) {
              b.read = true;
              changed = true;
            }
          }
          if (changed) {
            saveState();
            renderHUD();
            if (activeTab === 'heroes') renderHeroesTab();
          }
        }

        function fmtBattleTimeAgo(ts) {
          const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
          if (diffSec < 60) return `vor ${diffSec}s`;
          if (diffSec < 3600) return `vor ${Math.floor(diffSec / 60)}m`;
          if (diffSec < 86400) return `vor ${Math.floor(diffSec / 3600)} Std.`;
          return `vor ${Math.floor(diffSec / 86400)} Tg.`;
        }

        function formatBattleLootSummary(battle) {
          const parts = [];
          for (const [rk, rv] of Object.entries(battle.resources || {})) {
            if (rv > 0) parts.push(`+${fmtNum(rv)} ${RESOURCE_LABELS[rk] || rk}`);
          }
          for (const [ik, iv] of Object.entries(battle.items || {})) {
            if (iv > 0) {
              const itDef = INVENTORY_ITEMS.find((x) => x.id === ik);
              parts.push(`+${iv} ${itDef ? itDef.name : ik}`);
            }
          }
          if (battle.xp > 0) parts.push(`+${fmtNum(battle.xp)} Helden-XP`);
          return parts;
        }

        function buildHeroBattleLogSubTabHTML(huntLogs, activeHuntMarches) {
          const wins = huntLogs.filter((b) => b.victory).length;
          const losses = huntLogs.length - wins;
          const totalXp = huntLogs.reduce((acc, b) => acc + (b.xp || 0), 0);
          const unreadCount = getUnreadBattleCount();

          let html = `
            <div class="summary-strip" style="margin-bottom:10px;">
              <span>Siege: <strong class="mono" style="color:#86efac;">${wins}</strong> · Niederlagen: <strong class="mono" style="color:#fca5a5;">${losses}</strong></span>
              <span>XP-Beute: <strong class="mono" style="color:#60a5fa;">+${fmtNum(totalXp)}</strong></span>
            </div>
          `;

          if (activeHuntMarches.length > 0) {
            html += `<div class="card-list" style="margin-bottom:10px;">`;
            const now = Date.now();
            for (const m of activeHuntMarches) {
              const sp = getDinoSpecies(m.speciesId);
              const rem = Math.max(0, (m.phaseEndsAt - now) / 1000);
              const soldCnt = (m.troops?.slinger || 0) + (m.troops?.clubman || 0) + (m.troops?.dinorider || 0);
              const heroNames = (m.heroes || [])
                .map((id) => {
                  const hd = HEROES_LIST.find((x) => x.id === id);
                  return hd ? hd.name.split(' ')[0] : id;
                })
                .join(', ');
              html += `
                <div class="battle-log-card is-unread">
                  <div class="battle-log-head">
                    <div class="battle-log-dino">
                      <div class="battle-log-dino-icon">${sp ? getDinoIconSVG(sp.id, 24, sp.accent) : ''}</div>
                      <div style="min-width:0;">
                        <div class="battle-log-title">${sp ? sp.name : 'Saurier'} (St. ${m.dinoLevel})</div>
                        <div class="battle-log-meta-line">
                          ${m.phase === 'marching_out' ? `Hinmarsch · Kampf in ${fmtClock(rem)}` : `Rückmarsch · Ankunft in ${fmtClock(rem)}`}
                        </div>
                      </div>
                    </div>
                    ${
                      m.battleId
                        ? `<button class="battle-watch-btn" data-open-battle="${m.battleId}">Kampf abspielen</button>`
                        : `<button class="jump-btn" data-goto-world-dino="${m.dinoId}">Karte</button>`
                    }
                  </div>
                  <div class="battle-log-squad-line">
                    <span>Helden: ${heroNames || 'Keine'}</span>
                    <span class="mono">${soldCnt} Soldaten · Macht ${fmtNum(m.squadPower || 0)}</span>
                  </div>
                </div>
              `;
            }
            html += `</div>`;
          }

          html += `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
              <div class="filter-row" role="tablist" style="margin-bottom:0;flex:1;">
                <button class="filter-btn ${battleLogFilter === 'all' ? 'active' : ''}" data-battle-filter="all">Alle (${huntLogs.length})</button>
                <button class="filter-btn ${battleLogFilter === 'victory' ? 'active' : ''}" data-battle-filter="victory">Siege (${wins})</button>
                <button class="filter-btn ${battleLogFilter === 'defeat' ? 'active' : ''}" data-battle-filter="defeat">Niederlagen (${losses})</button>
              </div>
              ${unreadCount > 0 ? `<button class="jump-btn" data-mark-battles-read="1">Alle gelesen</button>` : ''}
            </div>
          `;

          const filtered = huntLogs.filter((b) => {
            if (battleLogFilter === 'victory') return b.victory;
            if (battleLogFilter === 'defeat') return !b.victory;
            return true;
          });

          if (filtered.length === 0) {
            html += `
              <div class="stat-box" style="display:flex;flex-direction:column;gap:10px;align-items:flex-start;">
                <div style="font-size:13px;font-weight:700;color:var(--text-primary);">
                  ${huntLogs.length === 0 ? 'Noch keine Dino-Gefechte aufgezeichnet' : 'Keine Gefechte in diesem Filter'}
                </div>
                <p class="info-line" style="margin:0;">
                  Entsende auf der Weltkarte einen Jagdtrupp (bis zu 3 Helden + Soldaten) gegen einen wilden Dino, um hier die animierten Kampfberichte abzuspielen.
                </p>
                <button class="btn-primary" data-goto-worldmap="1">Zur Weltkarte (Dinos jagen)</button>
              </div>
            `;
            return html;
          }

          html += `<div class="card-list">`;
          for (const b of filtered) {
            const lootParts = formatBattleLootSummary(b);
            const heroNames = b.heroes.length ? b.heroes.map((h) => h.shortName).join(', ') : 'Nur Soldaten';
            html += `
              <div class="battle-log-card ${b.read ? '' : 'is-unread'}">
                <div class="battle-log-head">
                  <div class="battle-log-dino">
                    <div class="battle-log-dino-icon">${getDinoIconSVG(b.speciesId, 24, b.speciesAccent || '#fca5a5')}</div>
                    <div style="min-width:0;">
                      <div class="battle-log-title">${b.speciesName} · St. ${b.dinoLevel}</div>
                      <div class="battle-log-meta-line">
                        ${fmtBattleTimeAgo(b.timestamp)} · ${b.rounds.length} Runden · Macht ${fmtNum(b.squadPower)} vs ${fmtNum(b.dinoPower)}
                      </div>
                    </div>
                  </div>
                  <span class="battle-outcome-label ${b.victory ? 'victory' : 'defeat'}">
                    ${b.victory ? 'SIEG' : 'NIEDERLAGE'}
                  </span>
                </div>
                <div class="battle-log-squad-line">
                  <span>Helden: ${heroNames}</span>
                  <span class="mono">${b.totalSent} Soldaten${b.lostTotal > 0 ? ` (−${b.lostTotal})` : ' (0 Verluste)'}</span>
                </div>
                <div class="battle-log-loot-line">
                  ${
                    b.victory
                      ? `Beute: ${lootParts.length ? lootParts.join(' · ') : 'Keine Beute'}${b.newlyDiscovered ? ' · Neu im Bestiarium!' : ''}`
                      : `<span style="color:#fca5a5;">Rückzug nach hartem Gefecht${b.weaknessTip ? ` · Tipp: ${b.weaknessTip}` : ''}</span>`
                  }
                </div>
                <div class="battle-log-actions">
                  <button class="btn-primary" style="min-height:38px;font-size:12px;" data-open-battle="${b.id}">Kampf abspielen</button>
                  <button class="btn-secondary" style="min-height:38px;font-size:12px;" data-open-battle-instant="${b.id}">Kampf-Log</button>
                </div>
              </div>
            `;
          }
          html += `</div>`;
          return html;
        }

        function hideBattleAlertBanner() {
          const banner = document.getElementById('battleAlertBanner');
          if (banner) {
            banner.classList.remove('visible');
            banner.innerHTML = '';
          }
          if (battleBannerTimer) {
            clearTimeout(battleBannerTimer);
            battleBannerTimer = null;
          }
        }

        function showBattleAlertBanner(battle) {
          const banner = document.getElementById('battleAlertBanner');
          if (!banner || !battle) return;
          if (battleBannerTimer) clearTimeout(battleBannerTimer);

          banner.className = `battle-alert-banner visible ${battle.victory ? 'victory' : ''}`;
          banner.innerHTML = `
            <div class="battle-alert-meta">
              <div class="battle-alert-icon">${getDinoIconSVG(battle.speciesId, 22, battle.speciesAccent || '#fca5a5')}</div>
              <div class="battle-alert-text">
                <div class="battle-alert-title">
                  Gefecht: ${battle.speciesName} St. ${battle.dinoLevel} (${battle.victory ? 'Sieg!' : 'Rückzug'})
                </div>
                <div class="battle-alert-sub">
                  ${battle.heroes.map((h) => h.shortName).join(', ') || 'Jagdtrupp'} · ${battle.rounds.length} Runden
                </div>
              </div>
            </div>
            <div class="battle-alert-actions">
              <button class="battle-watch-btn" data-open-battle="${battle.id}">Ansehen</button>
              <button class="battle-dismiss-btn" data-dismiss-battle-banner="1" aria-label="Hinweis schließen">×</button>
            </div>
          `;

          battleBannerTimer = setTimeout(() => {
            hideBattleAlertBanner();
          }, 9500);
        }

        function handleLiveDinoBattleTriggered(battle) {
          if (!battle) return;
          const centerOpen = Boolean(document.getElementById('centerModalBackdrop')?.classList.contains('open'));
          if (activeTab === 'heroes' && !centerOpen && !battleAnimState.active) {
            openBattleReplayModal(battle.id, { animate: true });
          } else {
            showBattleAlertBanner(battle);
          }
          renderHUD();
          if (activeTab === 'heroes') renderHeroesTab();
        }

        function clearBattleAnimTimers() {
          for (const t of battleAnimState.timers) clearTimeout(t);
          battleAnimState.timers = [];
        }

        function closeBattleModal() {
          clearBattleAnimTimers();
          battleAnimState.active = false;
          battleAnimState.battleId = null;
          battleAnimState.finished = false;
          const backdrop = document.getElementById('battleModalBackdrop');
          if (backdrop) backdrop.classList.remove('open');
        }

        function renderBattleLogEntryHTML(round) {
          const isSquad = round.actorSide === 'squad';
          const dmgLabel = round.isShield
            ? `−${fmtNum(round.damage)} GEBLOCKT`
            : round.isCrit
            ? `−${fmtNum(round.damage)} KRIT!`
            : `−${fmtNum(round.damage)}`;
          const dmgCol = isSquad ? (round.isCrit ? '#fb923c' : '#fde047') : round.isShield ? '#93c5fd' : '#fca5a5';
          return `
            <div class="battle-log-entry ${isSquad ? 'squad' : 'dino'}">
              <div class="battle-log-entry-head">
                <span class="battle-log-actor">R${round.round} · ${round.actorName} (${round.actionName})</span>
                <span class="battle-log-dmg" style="color:${dmgCol};">${dmgLabel}</span>
              </div>
              <div>${round.logText}</div>
            </div>
          `;
        }

        function buildBattleOutcomeHTML(battle) {
          const lootParts = formatBattleLootSummary(battle);
          const lossText =
            battle.lostTotal > 0
              ? `Truppenverluste: ${battle.lostTotal} von ${battle.totalSent} Soldaten`
              : `Verlustfrei (${battle.totalSent}/${battle.totalSent} Soldaten unverletzt)`;
          return `
            <div class="battle-result-card ${battle.victory ? 'victory' : 'defeat'}">
              <div class="battle-result-title">
                <span>${battle.victory ? 'SIEG ÜBER DEN SAURIER!' : 'JAGDTRUPP IM RÜCKZUG'}</span>
                <span class="mono" style="font-size:11px;">${battle.rounds.length} Runden</span>
              </div>
              <div style="font-size:11px;color:var(--text-secondary);">
                ${lossText}${battle.counterMatched ? ' · Klassen-Konter aktiv (+15%)' : ''}
              </div>
              ${
                battle.victory
                  ? `
                    <div class="battle-loot-grid">
                      ${
                        lootParts.length
                          ? lootParts.map((p) => `<span class="battle-loot-entry">${p}</span>`).join('')
                          : `<span class="battle-loot-entry">Erfahrung gesammelt</span>`
                      }
                      ${battle.newlyDiscovered ? `<span class="battle-loot-entry" style="border-color:rgba(251,191,36,0.55);color:#fde047;">Neu im Bestiarium!</span>` : ''}
                    </div>
                  `
                  : `
                    <div style="font-size:11px;color:#fecaca;line-height:1.4;">
                      ${battle.weaknessTip ? `Taktik-Hinweis: ${battle.weaknessTip}` : 'Stärke deine Helden mit Gear oder trainiere mehr Soldaten für den nächsten Versuch.'}
                    </div>
                  `
              }
            </div>
          `;
        }

        function updateBattleArenaHP(battle, squadHp, dinoHp) {
          const sqPct = Math.max(0, Math.min(100, Math.round((squadHp / Math.max(1, battle.squadHpMax)) * 100)));
          const dnPct = Math.max(0, Math.min(100, Math.round((dinoHp / Math.max(1, battle.dinoHpMax)) * 100)));
          const sqFill = document.getElementById('battleSquadHpFill');
          const dnFill = document.getElementById('battleDinoHpFill');
          const sqTxt = document.getElementById('battleSquadHpText');
          const dnTxt = document.getElementById('battleDinoHpText');
          if (sqFill) sqFill.style.transform = `scaleX(${(sqPct / 100).toFixed(3)})`;
          if (dnFill) dnFill.style.transform = `scaleX(${(dnPct / 100).toFixed(3)})`;
          if (sqTxt) sqTxt.textContent = `${fmtNum(squadHp)}/${fmtNum(battle.squadHpMax)} (${sqPct}%)`;
          if (dnTxt) dnTxt.textContent = `${fmtNum(dinoHp)}/${fmtNum(battle.dinoHpMax)} (${dnPct}%)`;
        }

        function spawnBattleFx(round) {
          const fxLayer = document.getElementById('battleFxLayer');
          if (!fxLayer || prefersReducedMotion) return;
          const isSquad = round.actorSide === 'squad';

          // Projektil / Ansturm-Spur
          const proj = document.createElement('div');
          proj.className = `battle-proj ${isSquad ? 'to-dino' : 'to-squad'}`;
          fxLayer.appendChild(proj);

          // Treffer-Hieb SVG
          const slash = document.createElement('div');
          slash.className = `battle-slash ${isSquad ? 'on-dino' : 'on-squad'}`;
          const strokeCol = isSquad ? (round.isCrit ? '#fb923c' : '#fde047') : round.isShield ? '#60a5fa' : '#f87171';
          slash.innerHTML = `<svg viewBox="0 0 64 64" width="56" height="56" fill="none"><path d="M12 52 L52 12 M18 40 L44 14 M24 50 L50 24" stroke="${strokeCol}" stroke-width="4" stroke-linecap="round"/></svg>`;
          fxLayer.appendChild(slash);

          // Schwebender Schadenswert
          const dmgEl = document.createElement('div');
          dmgEl.className = `battle-dmg-float ${isSquad ? 'on-dino' : 'on-squad'} ${round.isCrit ? 'crit' : ''} ${round.isShield ? 'shield' : ''}`;
          dmgEl.textContent = round.isShield
            ? `BLOCK −${fmtNum(round.damage)}`
            : round.isCrit
            ? `−${fmtNum(round.damage)} KRIT!`
            : `−${fmtNum(round.damage)}`;
          fxLayer.appendChild(dmgEl);

          const cleanupTimer = setTimeout(() => {
            proj.remove();
            slash.remove();
            dmgEl.remove();
          }, 760);
          battleAnimState.timers.push(cleanupTimer);
        }

        function finishBattlePresentation(battle, silentSound = false) {
          clearBattleAnimTimers();
          battleAnimState.finished = true;

          const lastRound = battle.rounds[battle.rounds.length - 1];
          if (lastRound) {
            updateBattleArenaHP(battle, lastRound.squadHp, lastRound.dinoHp);
          }

          const roundInd = document.getElementById('battleRoundIndicator');
          if (roundInd) {
            roundInd.textContent = battle.victory ? 'GEFECHT BEENDET · SIEG' : 'GEFECHT BEENDET · RÜCKZUG';
          }

          const dinoStage = document.getElementById('battleDinoStage');
          if (dinoStage && battle.victory) {
            dinoStage.classList.add('is-defeated');
          }

          const feed = document.getElementById('battleLogFeed');
          if (feed) {
            feed.innerHTML = battle.rounds.map((r) => renderBattleLogEntryHTML(r)).join('');
            feed.scrollTop = feed.scrollHeight;
          }

          const outcomeSlot = document.getElementById('battleOutcomeSlot');
          if (outcomeSlot) {
            outcomeSlot.innerHTML = buildBattleOutcomeHTML(battle);
          }

          const skipBtn = document.getElementById('btnBattleSkip');
          if (skipBtn) skipBtn.style.display = 'none';
          const replayBtn = document.getElementById('btnBattleReplay');
          if (replayBtn) replayBtn.style.display = 'inline-flex';

          if (!silentSound) {
            SoundFX.play(battle.victory ? 'victory' : 'defeat');
          }
        }

        function playBattleRoundStep(battle, idx) {
          if (!battleAnimState.active || battleAnimState.battleId !== battle.id) return;
          if (idx >= battle.rounds.length) {
            finishBattlePresentation(battle, false);
            return;
          }

          const round = battle.rounds[idx];
          const isSquad = round.actorSide === 'squad';
          const arena = document.getElementById('battleArena');
          const dinoStage = document.getElementById('battleDinoStage');
          const roundInd = document.getElementById('battleRoundIndicator');
          const heroTokens = Array.from(document.querySelectorAll('.battle-hero-token'));

          if (roundInd) {
            roundInd.textContent = `Runde ${round.round} / ${battle.rounds.length}`;
          }

          // Vorherige Animationsklassen entfernen
          if (arena) arena.classList.remove('shake');
          if (dinoStage) dinoStage.classList.remove('is-attacking', 'is-hit');
          heroTokens.forEach((el) => el.classList.remove('is-attacking', 'is-hit', 'is-shield'));

          // Force reflow für sauberen Neustart der Keyframes
          if (arena) void arena.offsetWidth;

          if (isSquad) {
            const actingToken =
              heroTokens.find((el) => el.dataset.battleHeroId === round.heroId) || heroTokens[0];
            if (actingToken) actingToken.classList.add('is-attacking');
            if (dinoStage) dinoStage.classList.add('is-hit');
            if (round.isCrit && arena) arena.classList.add('shake');
            SoundFX.play(round.isCrit ? 'crit' : 'hit');
          } else {
            if (dinoStage) dinoStage.classList.add('is-attacking');
            heroTokens.forEach((el) => {
              if (round.isShield && el.dataset.battleHeroId === round.heroId) {
                el.classList.add('is-shield');
              } else {
                el.classList.add('is-hit');
              }
            });
            if (arena) arena.classList.add('shake');
            SoundFX.play('roar');
          }

          spawnBattleFx(round);
          updateBattleArenaHP(battle, round.squadHp, round.dinoHp);

          const feed = document.getElementById('battleLogFeed');
          if (feed) {
            feed.insertAdjacentHTML('beforeend', renderBattleLogEntryHTML(round));
            feed.scrollTop = feed.scrollHeight;
          }

          const stepDelay = battleAnimState.speed === 2 ? 430 : 820;
          const nextTimer = setTimeout(() => playBattleRoundStep(battle, idx + 1), stepDelay);
          battleAnimState.timers.push(nextTimer);
        }

        function openBattleReplayModal(battleId, opts = { animate: true }) {
          const battle = getBattleLogById(battleId);
          if (!battle) return;

          hideBattleAlertBanner();
          clearBattleAnimTimers();

          if (!battle.read) {
            battle.read = true;
            saveState();
            renderHUD();
            if (activeTab === 'heroes') renderHeroesTab();
          }

          battleAnimState.active = true;
          battleAnimState.battleId = battle.id;
          battleAnimState.finished = false;

          const shouldAnimate = Boolean(opts && opts.animate !== false) && !prefersReducedMotion;
          const heroTokensHtml = battle.heroes.length
            ? battle.heroes
                .map(
                  (h) => `
                    <div class="battle-hero-token" data-battle-hero-id="${h.id}" style="--hero-col:${h.color};">
                      <div class="battle-hero-icon">${getHeroRoleIconSVG(h.role, h.color)}</div>
                      <div class="battle-hero-label">
                        <div class="battle-hero-name">${h.shortName}</div>
                        <div class="battle-hero-role">${h.role} · Lv.${h.level}</div>
                      </div>
                    </div>
                  `
                )
                .join('')
            : `
                <div class="battle-hero-token" data-battle-hero-id="squad">
                  <div class="battle-hero-label">
                    <div class="battle-hero-name">Stammes-Trupp</div>
                    <div class="battle-hero-role">${battle.totalSent} Soldaten</div>
                  </div>
                </div>
              `;

          const troopsNote = [];
          if (battle.troopsSent.slinger > 0) troopsNote.push(`${battle.troopsSent.slinger} Schleud.`);
          if (battle.troopsSent.clubman > 0) troopsNote.push(`${battle.troopsSent.clubman} Keulen`);
          if (battle.troopsSent.dinorider > 0) troopsNote.push(`${battle.troopsSent.dinorider} Reiter`);

          const content = document.getElementById('battleModalContent');
          content.innerHTML = `
            <div class="battle-modal-head">
              <div style="min-width:0;">
                <h3 class="battle-modal-title">Jagd-Gefecht · ${battle.speciesName}</h3>
                <div class="battle-modal-sub">St. ${battle.dinoLevel} · Macht ${fmtNum(battle.squadPower)} vs ${fmtNum(battle.dinoPower)}</div>
              </div>
              <div class="battle-head-controls">
                <button class="battle-speed-btn" data-battle-speed="1">${battleAnimState.speed}×</button>
                <button class="close-btn" data-battle-close="1" aria-label="Kampfbericht schließen">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
                </button>
              </div>
            </div>
            <div class="battle-modal-body">
              <div class="battle-arena" id="battleArena">
                <div class="battle-round-bar">
                  <span class="battle-round-indicator" id="battleRoundIndicator">
                    ${shouldAnimate ? 'Gefecht beginnt...' : battle.victory ? 'GEFECHT BEENDET · SIEG' : 'GEFECHT BEENDET · RÜCKZUG'}
                  </span>
                  <span>${battle.counterMatched ? 'Konter +15%' : 'Standard-Formation'}</span>
                </div>
                <div class="battle-stage-grid">
                  <div class="battle-side">
                    <div class="battle-hero-stack">${heroTokensHtml}</div>
                    <div class="battle-troop-footnote">${troopsNote.join(' · ') || `${battle.totalSent} Soldaten`}</div>
                  </div>
                  <div class="battle-vs-center">
                    <span class="battle-vs-mark">VS</span>
                  </div>
                  <div class="battle-side">
                    <div class="battle-dino-stage" id="battleDinoStage">
                      ${getDinoIconSVG(battle.speciesId, 52, battle.speciesAccent || '#fca5a5')}
                      <div class="battle-dino-name">${battle.speciesName}</div>
                      <div class="battle-dino-pwr">St. ${battle.dinoLevel} · ${fmtNum(battle.dinoPower)}</div>
                    </div>
                  </div>
                  <div class="battle-fx-layer" id="battleFxLayer"></div>
                </div>
                <div class="battle-hp-row">
                  <div class="battle-hp-box">
                    <div class="battle-hp-meta">
                      <span>Jagdtrupp</span>
                      <span class="mono" id="battleSquadHpText">${fmtNum(battle.squadHpMax)}/${fmtNum(battle.squadHpMax)} (100%)</span>
                    </div>
                    <div class="battle-hp-track">
                      <div class="battle-hp-fill squad" id="battleSquadHpFill"></div>
                    </div>
                  </div>
                  <div class="battle-hp-box">
                    <div class="battle-hp-meta">
                      <span>Saurier</span>
                      <span class="mono" id="battleDinoHpText">${fmtNum(battle.dinoHpMax)}/${fmtNum(battle.dinoHpMax)} (100%)</span>
                    </div>
                    <div class="battle-hp-track">
                      <div class="battle-hp-fill dino" id="battleDinoHpFill"></div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="battle-log-feed" id="battleLogFeed" aria-live="polite"></div>
              <div id="battleOutcomeSlot"></div>

              <div class="battle-modal-footer">
                <button class="btn-secondary" id="btnBattleSkip" data-battle-skip="1" style="${shouldAnimate ? '' : 'display:none;'}">Überspringen</button>
                <button class="btn-secondary" id="btnBattleReplay" data-battle-replay="${battle.id}" style="${shouldAnimate ? 'display:none;' : ''}">Nochmal</button>
                ${
                  activeTab !== 'heroes' || heroSubTab !== 'battles'
                    ? `<button class="btn-secondary" data-battle-goto-log="1">Kampf-Log</button>`
                    : ''
                }
                <button class="btn-primary" data-battle-close="1">Schließen</button>
              </div>
            </div>
          `;

          document.getElementById('battleModalBackdrop')?.classList.add('open');

          if (shouldAnimate) {
            updateBattleArenaHP(battle, battle.squadHpMax, battle.dinoHpMax);
            const startTimer = setTimeout(() => playBattleRoundStep(battle, 0), 260);
            battleAnimState.timers.push(startTimer);
          } else {
            finishBattlePresentation(battle, true);
          }
        }

        function showOfflineReport(report) {
          const gains = Object.entries(report.gained)
            .filter(([, v]) => v !== 0)
            .map(([r, v]) => `${v > 0 ? '+' : ''}${v} ${RESOURCE_LABELS[r]}`)
            .join(' · ');

          const events = [];
          if (report.completedBuilds.length) events.push(`Abgeschlossen: ${report.completedBuilds.join(', ')}`);
          if (report.completedResearch.length) events.push(`Erforscht: ${report.completedResearch.join(', ')}`);
          if (report.finishedExpeditions > 0) events.push(`${report.finishedExpeditions} Expedition(en) zurückgekehrt`);
          if (report.worldDeliveries > 0) events.push(`${report.worldDeliveries} Sammeltrupp(s) von der Weltkarte geliefert`);
          if (report.newVillagers > 0) events.push(`+${report.newVillagers} neue(r) Bewohner`);

          openCenterModal(`
            <h3>Willkommen zurück am Feuer</h3>
            <p class="info-line">Du warst <strong class="mono">${fmtDuration(report.elapsedSec)}</strong> abwesend. Dein Stamm hat weitergearbeitet:</p>
            <div class="stat-box">
              <div class="stat-label">Ressourcen-Veränderung</div>
              <div class="stat-value" style="font-size:12.5px; margin-top:4px;">${gains || 'Ausgeglichen'}</div>
            </div>
            ${
              events.length
                ? `<div class="stat-box"><div class="stat-label">Ereignisse</div><div style="font-size:12.5px; color:var(--text-primary); margin-top:4px;">${events.join('<br>')}</div></div>`
                : ''
            }
            <button class="btn-primary" id="btnCloseCenterModal">Weiterführen</button>
          `);
        }

        /* =====================================================================
           11b. TÄGLICHES LOGIN-BELOHNUNGSSYSTEM (SAPHIRE & RESSOURCEN-PAKETE)
           ===================================================================== */
        const DAILY_LOGIN_REWARDS = [
          {
            day: 1,
            title: 'Tag 1 · Späher-Proviant',
            sapphires: 25,
            packages: [
              { itemId: 'crateMeat', count: 1, shortLabel: '1× Fleisch-Paket' },
              { itemId: 'crateWood', count: 1, shortLabel: '1× Holz-Bündel' }
            ]
          },
          {
            day: 2,
            title: 'Tag 2 · Basalt-Nachschub',
            sapphires: 35,
            packages: [
              { itemId: 'crateStone', count: 1, shortLabel: '1× Basalt-Kiste' },
              { itemId: 'crateFur', count: 1, shortLabel: '1× Fell-Ballen' }
            ]
          },
          {
            day: 3,
            title: 'Tag 3 · Jäger-Tribut',
            sapphires: 45,
            packages: [
              { itemId: 'crateMeat', count: 2, shortLabel: '2× Fleisch-Paket' },
              { itemId: 'crateWood', count: 2, shortLabel: '2× Holz-Bündel' }
            ]
          },
          {
            day: 4,
            title: 'Tag 4 · Krater-Vorräte',
            sapphires: 55,
            packages: [
              { itemId: 'crateStone', count: 2, shortLabel: '2× Basalt-Kiste' },
              { itemId: 'crateFur', count: 2, shortLabel: '2× Fell-Ballen' }
            ]
          },
          {
            day: 5,
            title: 'Tag 5 · Stammes-Karawane',
            sapphires: 70,
            packages: [
              { itemId: 'crateMeat', count: 2, shortLabel: '2× Fleisch-Paket' },
              { itemId: 'crateWood', count: 2, shortLabel: '2× Holz-Bündel' },
              { itemId: 'crateStone', count: 1, shortLabel: '1× Basalt-Kiste' }
            ]
          },
          {
            day: 6,
            title: 'Tag 6 · Ältesten-Hort',
            sapphires: 85,
            packages: [
              { itemId: 'crateStone', count: 2, shortLabel: '2× Basalt-Kiste' },
              { itemId: 'crateFur', count: 2, shortLabel: '2× Fell-Ballen' },
              { itemId: 'speedup5m', count: 1, shortLabel: '1× 5m-Beschleuniger' }
            ]
          },
          {
            day: 7,
            title: 'Tag 7 · Große Häuptlings-Truhe',
            sapphires: 150,
            isGrand: true,
            packages: [
              { itemId: 'crateMeat', count: 2, shortLabel: '2× Fleisch-Paket' },
              { itemId: 'crateWood', count: 2, shortLabel: '2× Holz-Bündel' },
              { itemId: 'crateStone', count: 2, shortLabel: '2× Basalt-Kiste' },
              { itemId: 'crateFur', count: 2, shortLabel: '2× Fell-Ballen' },
              { itemId: 'goldenBones', count: 1, shortLabel: '1× Goldener Knochen' }
            ]
          }
        ];

        let pendingAfterDailyLoginClose = null;

        function getLocalDayKey(ts = Date.now()) {
          const d = new Date(ts);
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          return `${yyyy}-${mm}-${dd}`;
        }

        function ensureDailyLoginState() {
          if (!state.dailyLogin || typeof state.dailyLogin !== 'object') {
            state.dailyLogin = { lastClaimDate: null, streak: 0, totalClaimedDays: 0 };
          }
          return state.dailyLogin;
        }

        function canClaimDailyLogin() {
          const dl = ensureDailyLoginState();
          return dl.lastClaimDate !== getLocalDayKey();
        }

        function getDailyLoginActiveDay() {
          const dl = ensureDailyLoginState();
          if (canClaimDailyLogin()) {
            return ((dl.streak || 0) % 7) + 1;
          }
          return ((Math.max(1, dl.streak || 1) - 1) % 7) + 1;
        }

        function claimDailyLoginReward() {
          if (!canClaimDailyLogin()) {
            showToast('Du hast deine heutige Login-Belohnung bereits abgeholt.', 'info');
            return false;
          }
          const dl = ensureDailyLoginState();
          const activeDay = getDailyLoginActiveDay();
          const reward = DAILY_LOGIN_REWARDS.find((r) => r.day === activeDay) || DAILY_LOGIN_REWARDS[0];

          addSapphires(reward.sapphires);
          const pkgNames = [];
          for (const pkg of reward.packages) {
            addInventoryItem(pkg.itemId, pkg.count);
            pkgNames.push(pkg.shortLabel);
          }

          dl.lastClaimDate = getLocalDayKey();
          dl.streak = (dl.streak || 0) + 1;
          dl.totalClaimedDays = (dl.totalClaimedDays || 0) + 1;

          SoundFX.play('complete');
          saveState();
          renderHUD();
          if (activeTab === 'inventory') renderInventory();

          const summaryText = `+${reward.sapphires} Saphire & ${pkgNames.join(', ')}`;
          pushVillageNotice('build', `Tagesbelohnung Tag ${reward.day}`, summaryText);
          showToast(`Tag ${reward.day} abgeholt: ${summaryText}!`, 'ok');

          openDailyLoginModal({ keepCallback: true, justClaimedDay: reward.day });
          return true;
        }

        function renderSapphireSvg(size = 14) {
          return `
            <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="flex-shrink:0;">
              <polygon points="12,2 21,9 17.5,21 6.5,21 3,9" fill="#38bdf8" stroke="#bae6fd" stroke-width="1.6"/>
              <polygon points="12,2 17,9 12,21 7,9" fill="#0284c7" opacity="0.58"/>
              <polyline points="3,9 21,9" stroke="#e0f2fe" stroke-width="1.3"/>
            </svg>
          `;
        }

        function openDailyLoginModal(options = {}) {
          if (typeof options.onAfterClose === 'function') {
            pendingAfterDailyLoginClose = options.onAfterClose;
          } else if (!options.keepCallback) {
            pendingAfterDailyLoginClose = null;
          }

          const dl = ensureDailyLoginState();
          const claimable = canClaimDailyLogin();
          const activeDay = getDailyLoginActiveDay();
          const todayReward = DAILY_LOGIN_REWARDS.find((r) => r.day === activeDay) || DAILY_LOGIN_REWARDS[0];

          const renderCrateSvg = (itemId) => {
            const colorMap = {
              crateMeat: '#f87171',
              crateWood: '#fb923c',
              crateStone: '#94a3b8',
              crateFur: '#fbbf24',
              speedup5m: '#38bdf8',
              goldenBones: '#facc15'
            };
            const fill = colorMap[itemId] || '#fbbf24';
            return `
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="flex-shrink:0;">
                <rect x="3" y="6" width="18" height="14" rx="2.5" fill="${fill}" fill-opacity="0.24" stroke="${fill}" stroke-width="1.8"/>
                <path d="M3 11h18M12 6v14" stroke="${fill}" stroke-width="1.6" stroke-linecap="round"/>
              </svg>
            `;
          };

          const cardsHtml = DAILY_LOGIN_REWARDS.map((r) => {
            const isPast = r.day < activeDay || (r.day === activeDay && !claimable);
            const isToday = r.day === activeDay && claimable;
            const isJustClaimed = options.justClaimedDay === r.day || (r.day === activeDay && !claimable);
            const stateClass = isToday
              ? 'is-today'
              : isPast
              ? 'is-claimed'
              : 'is-upcoming';
            const statusBadge = isToday
              ? '<span class="dl-day-status is-today">HEUTE</span>'
              : isPast
              ? '<span class="dl-day-status is-claimed">✓ Erhalten</span>'
              : `<span class="dl-day-status">Tag ${r.day}</span>`;

            const pkgsHtml = r.packages
              .map(
                (p) => `
                  <span class="dl-pkg-chip">
                    ${renderCrateSvg(p.itemId)}
                    <span>${escapeHtmlMp(p.shortLabel)}</span>
                  </span>
                `
              )
              .join('');

            return `
              <div class="dl-day-card ${stateClass} ${r.isGrand ? 'is-grand' : ''} ${isJustClaimed ? 'is-just-claimed' : ''}">
                <div class="dl-day-head">
                  <span class="dl-day-num mono">TAG ${r.day}</span>
                  ${statusBadge}
                </div>
                <div class="dl-sapphire-pill mono">
                  ${renderSapphireSvg(15)}
                  <span>+${r.sapphires} Saphire</span>
                </div>
                <div class="dl-pkg-list">
                  ${pkgsHtml}
                </div>
              </div>
            `;
          }).join('');

          const todayPackagesDetail = todayReward.packages
            .map((p) => {
              const def = INVENTORY_ITEMS[p.itemId];
              return def ? `${p.count}× ${def.name}` : p.shortLabel;
            })
            .join(' · ');

          openCenterModal(`
            <div class="daily-login-modal">
              <div class="dl-header">
                <div class="dl-header-emblem">
                  ${renderSapphireSvg(26)}
                </div>
                <div class="dl-header-text">
                  <div class="dl-eyebrow">TÄGLICHE STAMMES-GABE · 7-TAGE-ZYKLUS</div>
                  <h3>Tägliche Login-Belohnung</h3>
                  <p class="dl-sub">Sichere dir jeden Tag beim ersten Spielstart Saphire und wertvolle Ressourcen-Pakete für dein Dorf.</p>
                </div>
              </div>

              <div class="dl-streak-bar">
                <div class="dl-streak-info">
                  <span class="dl-streak-label">Aktueller Login-Tag</span>
                  <strong class="mono">Tag ${activeDay} / 7 (${dl.totalClaimedDays || 0} gesamt)</strong>
                </div>
                <div class="dl-balance-pill mono">
                  ${renderSapphireSvg(14)}
                  <span>${Math.floor(state.sapphires || 0)} Saphire</span>
                </div>
              </div>

              <div class="dl-calendar-grid">
                ${cardsHtml}
              </div>

              <div class="dl-today-spotlight ${claimable ? 'is-ready' : 'is-done'}">
                <div class="dl-today-head">
                  <strong>${escapeHtmlMp(todayReward.title)}</strong>
                  <span class="mono">${claimable ? 'Bereit zum Abholen' : 'Heute bereits abgeholt ✓'}</span>
                </div>
                <div class="dl-today-desc">
                  <strong>+${todayReward.sapphires} Saphire</strong> sowie <span>${escapeHtmlMp(todayPackagesDetail)}</span> (im Rucksack einlösbar).
                </div>
              </div>

              <div class="dl-actions">
                ${
                  claimable
                    ? `<button class="btn-primary dl-claim-btn" id="btnClaimDailyLogin">
                        ${renderSapphireSvg(16)}
                        <span>Belohnung abholen (+${todayReward.sapphires} Saphire &amp; Pakete)</span>
                      </button>`
                    : `<div class="btn-row">
                        <button class="btn-secondary" id="btnDailyLoginToBag">Rucksack öffnen</button>
                        <button class="btn-primary" id="btnCloseDailyLogin">Weiter ins Dorf</button>
                      </div>`
                }
              </div>
            </div>
          `);
        }

        function escapeHtmlMp(str) {
          return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
        }

        let currentVipPreviewLevel = null;

        function formatFreeFinishLabel(sec) {
          const s = Math.max(30, Number(sec || 30));
          if (s < 60) return `${s} Sek.`;
          const m = Math.floor(s / 60);
          const rem = s % 60;
          return rem > 0 ? `${m}m ${rem}s` : `${m} Min.`;
        }

        function claimDailyVipPoints() {
          if (!canClaimDailyVipPoints()) {
            showToast('Tägliche VIP-Punkte wurden heute bereits abgeholt.', 'info');
            return;
          }
          const infoBefore = getVipInfo();
          const dailyPts = 100 + (infoBefore.level - 1) * 20;
          const today = new Date().toISOString().slice(0, 10);
          state.vipDailyClaimDate = today;
          state.vipPoints = getVipPoints() + dailyPts;
          const infoAfter = getVipInfo();
          SoundFX.play('complete');
          if (infoAfter.level > infoBefore.level) {
            currentVipPreviewLevel = Math.min(VIP_LEVELS.length, infoAfter.level + 1);
            showToast(`VIP-Stufe ${infoAfter.level} (${infoAfter.current.title}) erreicht! (+${dailyPts} VIP-Punkte)`, 'ok');
          } else {
            showToast(`Tägliche VIP-Gabe abgeholt: +${dailyPts} VIP-Punkte!`, 'ok');
          }
          saveState();
          renderAll();
          openVipModal(currentVipPreviewLevel);
        }

        function useVipTokenInModal(itemId, useAll = false, returnToUpgradeModal = true) {
          const def = INVENTORY_ITEMS.find((i) => i.id === itemId);
          if (!def || def.actionType !== 'use_vip_token') return;
          const owned = Math.max(0, Math.floor(Number((state.inventory && state.inventory[itemId]) || 0)));
          if (owned <= 0) {
            SoundFX.play('warn');
            showToast(`Keine ${def.name} im Rucksack vorhanden.`, 'warn');
            return;
          }
          const countToUse = useAll ? owned : 1;
          const ptsPerToken = Math.max(10, Number(def.vipPoints || 100));
          const ptsGain = ptsPerToken * countToUse;
          const infoBefore = getVipInfo();
          state.inventory[itemId] = owned - countToUse;
          state.vipPoints = getVipPoints() + ptsGain;
          const infoAfter = getVipInfo();
          SoundFX.play('complete');
          if (infoAfter.level > infoBefore.level) {
            currentVipPreviewLevel = Math.min(VIP_LEVELS.length, infoAfter.level + 1);
            showToast(`VIP-Stufe ${infoAfter.level} (${infoAfter.current.title}) erreicht! (+${ptsGain.toLocaleString('de-DE')} VIP-Punkte)`, 'ok');
          } else {
            showToast(`+${ptsGain.toLocaleString('de-DE')} VIP-Punkte durch ${countToUse}× ${def.name} erhalten!`, 'ok');
          }
          saveState();
          renderAll();
          if (returnToUpgradeModal) {
            openVipUpgradeModal();
          } else {
            openVipModal(currentVipPreviewLevel);
          }
        }

        function buyVipPointsWithSapphires(pointsGain, sapphireCost, returnToUpgradeModal = true) {
          const pts = Math.max(1, Math.floor(Number(pointsGain || 0)));
          const cost = Math.max(1, Math.floor(Number(sapphireCost || 0)));
          const curSap = Math.max(0, Math.floor(Number(state.sapphires || 0)));
          if (curSap < cost) {
            SoundFX.play('warn');
            showToast(`Nicht genug Saphire (${curSap.toLocaleString('de-DE')}/${cost.toLocaleString('de-DE')} benötigt).`, 'warn');
            return;
          }
          const infoBefore = getVipInfo();
          state.sapphires = curSap - cost;
          state.vipPoints = getVipPoints() + pts;
          const infoAfter = getVipInfo();
          SoundFX.play('complete');
          if (infoAfter.level > infoBefore.level) {
            currentVipPreviewLevel = Math.min(VIP_LEVELS.length, infoAfter.level + 1);
            showToast(`VIP-Stufe ${infoAfter.level} (${infoAfter.current.title}) erreicht! (+${pts.toLocaleString('de-DE')} VIP-Punkte)`, 'ok');
          } else {
            showToast(`+${pts.toLocaleString('de-DE')} VIP-Punkte für ${cost.toLocaleString('de-DE')} Saphire erworben!`, 'ok');
          }
          saveState();
          renderAll();
          if (returnToUpgradeModal) {
            openVipUpgradeModal();
          } else {
            openVipModal(currentVipPreviewLevel);
          }
        }

        function openVipUpgradeModal() {
          const vip = getVipInfo();
          const curDef = vip.current;
          const token100Count = Math.max(0, Math.floor(Number((state.inventory && state.inventory.vipToken100) || 0)));
          const token500Count = Math.max(0, Math.floor(Number((state.inventory && state.inventory.vipToken500) || 0)));
          const curSapphires = Math.max(0, Math.floor(Number(state.sapphires || 0)));
          const neededNext = vip.next ? vip.pointsNeededForNext : 0;
          const fillNextSapCost = neededNext > 0 ? Math.max(1, Math.ceil(neededNext * 0.45)) : 0;

          openCenterModal(`
            <div class="vip-modal-wrap vip-upgrade-modal-wrap">
              <div class="modal-head vip-modal-head">
                <div class="vip-head-title-group">
                  <button type="button" class="vip-back-btn" id="btnBackToVipModal" aria-label="Zurück zur VIP-Übersicht">← Zurück</button>
                  <div>
                    <div class="vip-eyebrow">VIP-PUNKTE AUFLADEN</div>
                    <h3>Aufwertungs-Option wählen</h3>
                  </div>
                </div>
                <div class="vip-head-right">
                  <div class="vip-sapphire-pill mono">
                    ${renderSapphireSvg(14)}
                    <span>${curSapphires.toLocaleString('de-DE')}</span>
                  </div>
                  <button class="sheet-close" id="btnCloseCenterModal" aria-label="Schließen">✕</button>
                </div>
              </div>

              <div class="vip-progress-card">
                <div class="vip-progress-top">
                  <div class="vip-badge-pair">
                    <span class="vip-rank-chip current">VIP ${vip.level}</span>
                    ${
                      vip.next
                        ? `<span class="vip-rank-arrow">→</span><span class="vip-rank-chip next">VIP ${vip.next.level} (${escapeHtmlMp(vip.next.title)})</span>`
                        : `<span class="vip-rank-chip max">MAXIMALE STUFE ERREICHT</span>`
                    }
                  </div>
                  <div class="vip-points-readout mono">
                    <strong>${vip.points.toLocaleString('de-DE')}</strong>
                    <span>/ ${vip.next ? vip.next.reqPoints.toLocaleString('de-DE') : curDef.reqPoints.toLocaleString('de-DE')} VIP-Punkte</span>
                  </div>
                </div>
                <div class="vip-prog-track">
                  <div class="vip-prog-fill" style="width: ${vip.pct.toFixed(1)}%"></div>
                </div>
                <div class="vip-progress-foot">
                  <span>${
                    vip.next
                      ? `Noch <strong class="mono">${vip.pointsNeededForNext.toLocaleString('de-DE')} VIP-Punkte</strong> bis VIP ${vip.next.level}`
                      : 'Maximale VIP-Stufe erreicht!'
                  }</span>
                </div>
              </div>

              <div class="vip-upgrade-choice-section">
                <div class="vip-choice-group-title">1. VIP-Punkte-Token aus dem Rucksack einsetzen</div>
                <div class="vip-upgrade-grid">
                  <div class="vip-up-card">
                    <div class="vip-up-top-row">
                      <div class="vip-up-icon">${getInventoryIconSVG('vipToken100')}</div>
                      <div class="vip-up-info">
                        <strong>VIP-Punkte-Token (+100)</strong>
                        <span class="mono">Besitz: ${token100Count}×</span>
                      </div>
                    </div>
                    <div class="vip-up-btn-row">
                      <button
                        type="button"
                        class="btn-primary vip-action-btn"
                        data-vip-use-token="vipToken100"
                        data-vip-use-all="0"
                        ${token100Count > 0 ? '' : 'disabled'}
                      >
                        ${token100Count > 0 ? '1× nutzen (+100)' : 'Nicht vorrätig (0)'}
                      </button>
                      ${
                        token100Count > 1
                          ? `<button
                              type="button"
                              class="btn-secondary vip-action-btn"
                              data-vip-use-token="vipToken100"
                              data-vip-use-all="1"
                            >
                              Alle (${token100Count}× = +${(token100Count * 100).toLocaleString('de-DE')})
                            </button>`
                          : ''
                      }
                    </div>
                  </div>

                  <div class="vip-up-card">
                    <div class="vip-up-top-row">
                      <div class="vip-up-icon">${getInventoryIconSVG('vipToken500')}</div>
                      <div class="vip-up-info">
                        <strong>Großes VIP-Token (+500)</strong>
                        <span class="mono">Besitz: ${token500Count}×</span>
                      </div>
                    </div>
                    <div class="vip-up-btn-row">
                      <button
                        type="button"
                        class="btn-primary vip-action-btn"
                        data-vip-use-token="vipToken500"
                        data-vip-use-all="0"
                        ${token500Count > 0 ? '' : 'disabled'}
                      >
                        ${token500Count > 0 ? '1× nutzen (+500)' : 'Nicht vorrätig (0)'}
                      </button>
                      ${
                        token500Count > 1
                          ? `<button
                              type="button"
                              class="btn-secondary vip-action-btn"
                              data-vip-use-token="vipToken500"
                              data-vip-use-all="1"
                            >
                              Alle (${token500Count}× = +${(token500Count * 500).toLocaleString('de-DE')})
                            </button>`
                          : ''
                      }
                    </div>
                  </div>
                </div>

                <div class="vip-choice-group-title" style="margin-top:4px;">2. VIP-Punkte direkt mit Saphiren erwerben</div>
                <div class="vip-upgrade-grid">
                  <div class="vip-up-card is-sapphire">
                    <div class="vip-up-top-row">
                      <div class="vip-up-icon">${renderSapphireSvg(26)}</div>
                      <div class="vip-up-info">
                        <strong>+100 VIP-Punkte</strong>
                        <span class="mono">Kleines Paket</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      class="btn-primary vip-action-btn is-sap-btn"
                      data-vip-buy-sap="100"
                      data-vip-sap-cost="50"
                      ${curSapphires >= 50 ? '' : 'disabled'}
                    >
                      ${renderSapphireSvg(13)}
                      <span>50 Saphire</span>
                    </button>
                  </div>

                  <div class="vip-up-card is-sapphire">
                    <div class="vip-up-top-row">
                      <div class="vip-up-icon">${renderSapphireSvg(26)}</div>
                      <div class="vip-up-info">
                        <strong>+500 VIP-Punkte</strong>
                        <span class="mono">10% Saphir-Rabatt</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      class="btn-primary vip-action-btn is-sap-btn"
                      data-vip-buy-sap="500"
                      data-vip-sap-cost="225"
                      ${curSapphires >= 225 ? '' : 'disabled'}
                    >
                      ${renderSapphireSvg(13)}
                      <span>225 Saphire</span>
                    </button>
                  </div>

                  <div class="vip-up-card is-sapphire">
                    <div class="vip-up-top-row">
                      <div class="vip-up-icon">${renderSapphireSvg(26)}</div>
                      <div class="vip-up-info">
                        <strong>+2.500 VIP-Punkte</strong>
                        <span class="mono">20% Saphir-Rabatt</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      class="btn-primary vip-action-btn is-sap-btn"
                      data-vip-buy-sap="2500"
                      data-vip-sap-cost="1000"
                      ${curSapphires >= 1000 ? '' : 'disabled'}
                    >
                      ${renderSapphireSvg(13)}
                      <span>1.000 Saphire</span>
                    </button>
                  </div>

                  ${
                    vip.next && neededNext > 0
                      ? `<div class="vip-up-card is-sapphire is-levelup-card">
                          <div class="vip-up-top-row">
                            <div class="vip-up-icon">${renderSapphireSvg(26)}</div>
                            <div class="vip-up-info">
                              <strong>Sofort auf VIP ${vip.next.level}</strong>
                              <span class="mono">+${neededNext.toLocaleString('de-DE')} Pkt. benötigt</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            class="btn-primary vip-action-btn is-sap-btn"
                            data-vip-buy-sap="${neededNext}"
                            data-vip-sap-cost="${fillNextSapCost}"
                            ${curSapphires >= fillNextSapCost ? '' : 'disabled'}
                          >
                            ${renderSapphireSvg(13)}
                            <span>${fillNextSapCost.toLocaleString('de-DE')} Saphire</span>
                          </button>
                        </div>`
                      : ''
                  }
                </div>
              </div>
            </div>
          `);
        }

        function openVipModal(previewLevelOverride) {
          const vip = getVipInfo();
          const maxVipLvl = VIP_LEVELS[VIP_LEVELS.length - 1].level;
          let targetPreviewLvl =
            typeof previewLevelOverride === 'number'
              ? previewLevelOverride
              : currentVipPreviewLevel || (vip.next ? vip.next.level : vip.level);
          targetPreviewLvl = Math.max(1, Math.min(maxVipLvl, Math.floor(targetPreviewLvl)));
          currentVipPreviewLevel = targetPreviewLvl;

          const curDef = vip.current;
          const previewDef = VIP_LEVELS.find((v) => v.level === targetPreviewLvl) || curDef;
          const dailyClaimReady = canClaimDailyVipPoints();
          const dailyPtsAmount = 100 + (vip.level - 1) * 20;
          const token100Count = Math.max(0, Math.floor(Number((state.inventory && state.inventory.vipToken100) || 0)));
          const token500Count = Math.max(0, Math.floor(Number((state.inventory && state.inventory.vipToken500) || 0)));
          const totalTokens = token100Count + token500Count;
          const curSapphires = Math.max(0, Math.floor(Number(state.sapphires || 0)));

          const bonusRows = [
            {
              label: 'Rohstoff-Produktion (Dorf & Sammeln)',
              curVal: `+${curDef.resProdPct}%`,
              prevVal: `+${previewDef.resProdPct}%`,
              diff: previewDef.resProdPct - curDef.resProdPct
            },
            {
              label: 'Bau-Geschwindigkeit',
              curVal: `+${curDef.buildSpeedPct}%`,
              prevVal: `+${previewDef.buildSpeedPct}%`,
              diff: previewDef.buildSpeedPct - curDef.buildSpeedPct
            },
            {
              label: 'Forschungs-Tempo',
              curVal: `+${curDef.researchSpeedPct}%`,
              prevVal: `+${previewDef.researchSpeedPct}%`,
              diff: previewDef.researchSpeedPct - curDef.researchSpeedPct
            },
            {
              label: 'Truppen- & Marschgeschwindigkeit',
              curVal: `+${curDef.marchSpeedPct}%`,
              prevVal: `+${previewDef.marchSpeedPct}%`,
              diff: previewDef.marchSpeedPct - curDef.marchSpeedPct
            },
            {
              label: 'Truppen-Kampfkraft',
              curVal: `+${curDef.troopPowerPct}%`,
              prevVal: `+${previewDef.troopPowerPct}%`,
              diff: previewDef.troopPowerPct - curDef.troopPowerPct
            },
            {
              label: 'Sofort-Bau (Gratis-Schwelle)',
              curVal: formatFreeFinishLabel(curDef.freeFinishSec),
              prevVal: formatFreeFinishLabel(previewDef.freeFinishSec),
              diff: previewDef.freeFinishSec - curDef.freeFinishSec
            },
            {
              label: 'Zusätzliche Marsch-Warteschlange',
              curVal: curDef.extraMarchSlot > 0 ? `+${curDef.extraMarchSlot} Marsch` : '—',
              prevVal: previewDef.extraMarchSlot > 0 ? `+${previewDef.extraMarchSlot} Marsch` : '—',
              diff: previewDef.extraMarchSlot - curDef.extraMarchSlot
            }
          ];

          const bonusRowsHtml = bonusRows
            .map(
              (r) => `
              <div class="vip-bonus-row ${r.diff > 0 ? 'has-upgrade' : ''}">
                <span class="vip-bonus-label">${r.label}</span>
                <div class="vip-bonus-vals mono">
                  <span class="vip-val-cur">${r.curVal}</span>
                  ${
                    previewDef.level !== curDef.level
                      ? `<span class="vip-val-arrow">→</span>
                         <span class="vip-val-prev ${r.diff > 0 ? 'is-higher' : ''}">${r.prevVal}</span>`
                      : ''
                  }
                </div>
              </div>
            `
            )
            .join('');

          const levelPillsHtml = VIP_LEVELS.map(
            (v) => `
              <button
                type="button"
                class="vip-lvl-step ${v.level === previewDef.level ? 'is-selected' : ''} ${v.level <= curDef.level ? 'is-unlocked' : ''}"
                data-vip-preview="${v.level}"
              >
                VIP ${v.level}
              </button>
            `
          ).join('');

          openCenterModal(`
            <div class="vip-modal-wrap">
              <div class="modal-head vip-modal-head">
                <div class="vip-head-title-group">
                  <div class="vip-crown-emblem">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none">
                      <path d="M2.5 18.5H21.5L19.5 7.5L15 12L12 4.5L9 12L4.5 7.5L2.5 18.5Z" fill="#facc15" stroke="#ca8a04" stroke-width="1.5" stroke-linejoin="round"/>
                      <circle cx="12" cy="4.2" r="1.6" fill="#fef08a"/>
                      <circle cx="4.2" cy="7.2" r="1.4" fill="#fde047"/>
                      <circle cx="19.8" cy="7.2" r="1.4" fill="#fde047"/>
                      <rect x="3" y="19" width="18" height="2.4" rx="1.1" fill="#ca8a04"/>
                    </svg>
                  </div>
                  <div>
                    <div class="vip-eyebrow">STAMMES-PRIVILEGIEN &amp; AUTOMATISCHE BONI</div>
                    <h3>VIP ${vip.level} · ${escapeHtmlMp(curDef.title)}</h3>
                  </div>
                </div>
                <div class="vip-head-right">
                  <div class="vip-sapphire-pill mono">
                    ${renderSapphireSvg(14)}
                    <span>${curSapphires.toLocaleString('de-DE')}</span>
                  </div>
                  <button class="sheet-close" id="btnCloseCenterModal" aria-label="Schließen">✕</button>
                </div>
              </div>

              <div class="vip-progress-card">
                <div class="vip-progress-top">
                  <div class="vip-badge-pair">
                    <span class="vip-rank-chip current">VIP ${vip.level}</span>
                    ${
                      vip.next
                        ? `<span class="vip-rank-arrow">→</span><span class="vip-rank-chip next">VIP ${vip.next.level} (${escapeHtmlMp(vip.next.title)})</span>`
                        : `<span class="vip-rank-chip max">MAXIMALE STUFE ERREICHT</span>`
                    }
                  </div>
                  <div class="vip-points-readout mono">
                    <strong>${vip.points.toLocaleString('de-DE')}</strong>
                    <span>/ ${vip.next ? vip.next.reqPoints.toLocaleString('de-DE') : curDef.reqPoints.toLocaleString('de-DE')} VIP-Punkte</span>
                  </div>
                </div>
                <div class="vip-prog-track">
                  <div class="vip-prog-fill" style="width: ${vip.pct.toFixed(1)}%"></div>
                </div>
                <div class="vip-progress-foot">
                  <span>${
                    vip.next
                      ? `Noch <strong class="mono">${vip.pointsNeededForNext.toLocaleString('de-DE')} VIP-Punkte</strong> bis VIP ${vip.next.level}`
                      : 'Alle VIP-Privilegien auf höchster Stufe freigeschaltet!'
                  }</span>
                  <button
                    type="button"
                    class="vip-daily-claim-btn ${dailyClaimReady ? 'is-ready' : 'is-claimed'}"
                    id="btnVipDailyClaim"
                    ${dailyClaimReady ? '' : 'disabled'}
                  >
                    ${
                      dailyClaimReady
                        ? `🎁 Gratis +${dailyPtsAmount} VIP-Punkte abholen`
                        : '✓ Tägliche Punkte abgeholt'
                    }
                  </button>
                </div>
              </div>

              <div class="vip-active-summary-strip">
                <span class="vip-summary-chip">⚡ Produktion +${curDef.resProdPct}%</span>
                <span class="vip-summary-chip">🔨 Bau +${curDef.buildSpeedPct}%</span>
                <span class="vip-summary-chip">🦖 Marsch +${curDef.marchSpeedPct}%</span>
                <span class="vip-summary-chip">⚔ Kampfkraft +${curDef.troopPowerPct}%</span>
              </div>

              <div class="vip-level-selector">
                <button
                  type="button"
                  class="vip-nav-arrow"
                  data-vip-preview="${Math.max(1, previewDef.level - 1)}"
                  ${previewDef.level <= 1 ? 'disabled' : ''}
                  aria-label="Vorherige VIP-Stufe"
                >◀</button>
                <div class="vip-level-steps-scroll">
                  ${levelPillsHtml}
                </div>
                <button
                  type="button"
                  class="vip-nav-arrow"
                  data-vip-preview="${Math.min(maxVipLvl, previewDef.level + 1)}"
                  ${previewDef.level >= maxVipLvl ? 'disabled' : ''}
                  aria-label="Nächste VIP-Stufe"
                >▶</button>
              </div>

              <div class="vip-bonuses-card">
                <div class="vip-bonuses-head">
                  <span>Aktive Boni (VIP ${curDef.level})</span>
                  <span>${
                    previewDef.level !== curDef.level
                      ? `Vorschau: VIP ${previewDef.level} (${escapeHtmlMp(previewDef.title)} · ab ${previewDef.reqPoints.toLocaleString('de-DE')} Pkt.)`
                      : `Stufe VIP ${curDef.level} aktiv`
                  }</span>
                </div>
                <div class="vip-bonuses-list">
                  ${bonusRowsHtml}
                </div>
              </div>

              <div class="vip-upgrade-single-bar">
                <button type="button" class="btn-primary vip-open-upgrade-btn" id="btnOpenVipUpgradeModal">
                  <div class="vip-open-upgrade-left">
                    <span class="vip-open-upgrade-plus">⊕</span>
                    <div class="vip-open-upgrade-texts">
                      <strong>VIP-Punkte aufwerten</strong>
                      <span>VIP-Token oder Saphire im Auswahlfenster einsetzen</span>
                    </div>
                  </div>
                  <span class="vip-open-upgrade-badge mono">
                    ${totalTokens > 0 ? `${totalTokens}× Token bereit` : `${curSapphires.toLocaleString('de-DE')} Saphire`} →
                  </span>
                </button>
              </div>
            </div>
          `);
        }

        const PROFILE_AVATAR_STORAGE_KEY = 'glut_basalt_profile_avatar_v1';
        let cachedProfileAvatar = null;
        let profileAvatarLoaded = false;

        function loadStoredProfileAvatar() {
          if (profileAvatarLoaded) return cachedProfileAvatar;
          profileAvatarLoaded = true;
          try {
            const raw = localStorage.getItem(PROFILE_AVATAR_STORAGE_KEY);
            if (!raw) {
              cachedProfileAvatar = null;
              return null;
            }
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              if (parsed.type === 'upload' && typeof parsed.src === 'string' && parsed.src.startsWith('data:image/')) {
                cachedProfileAvatar = parsed;
                return parsed;
              }
              if (parsed.type === 'hero' && typeof parsed.heroId === 'string' && HERO_PORTRAIT_IMAGES[parsed.heroId]) {
                cachedProfileAvatar = parsed;
                return parsed;
              }
            }
          } catch (_) {
            // Ignore malformed local storage
          }
          cachedProfileAvatar = null;
          return null;
        }

        function saveStoredProfileAvatar(avatarObj) {
          cachedProfileAvatar = avatarObj || null;
          profileAvatarLoaded = true;
          try {
            if (!avatarObj) {
              localStorage.removeItem(PROFILE_AVATAR_STORAGE_KEY);
            } else {
              localStorage.setItem(PROFILE_AVATAR_STORAGE_KEY, JSON.stringify(avatarObj));
            }
          } catch (_) {
            showToast('Profilbild konnte lokal nicht gespeichert werden (Speicher voll).', 'err');
          }
        }

        function resolveActiveProfileAvatarUrl() {
          const saved = loadStoredProfileAvatar();
          if (saved && saved.type === 'upload' && saved.src) {
            return saved.src;
          }
          if (saved && saved.type === 'hero' && HERO_PORTRAIT_IMAGES[saved.heroId]) {
            return HERO_PORTRAIT_IMAGES[saved.heroId];
          }
          const sessionPhoto = mpWorld && mpWorld.session && mpWorld.session.photoURL;
          if (typeof sessionPhoto === 'string' && sessionPhoto.trim().length > 0) {
            return sessionPhoto.trim();
          }
          return null;
        }

        function getPlayerCombatPowerBreakdown() {
          let buildings = 0;
          for (const id of BUILDING_ORDER) {
            const b = state.buildings && state.buildings[id];
            if (b && b.level > 0) {
              buildings += b.level * (id === 'bonfire' ? 180 : 65);
            }
          }
          let heroes = 0;
          for (const def of HEROES_LIST) {
            const hs = state.heroes && state.heroes[def.id];
            if (hs && hs.unlocked) {
              heroes += getHeroPower(def, hs);
            }
          }
          const troops = getTroopTotalPower();
          const research = Array.isArray(state.completedTechs) ? state.completedTechs.length * 140 : 0;
          const total = Math.max(100, Math.round(buildings + heroes + troops + research));
          return {
            buildings: Math.round(buildings),
            heroes: Math.round(heroes),
            troops: Math.round(troops),
            research: Math.round(research),
            total
          };
        }

        function fmtPowerHud(powerVal) {
          const v = Math.max(0, Math.round(Number(powerVal || 0)));
          if (v >= 1000000) {
            return (v / 1000000).toFixed(2).replace('.', ',') + 'M';
          }
          return v.toLocaleString('de-DE');
        }

        function renderProfileHud() {
          const breakdown = getPlayerCombatPowerBreakdown();
          const powerEl = document.getElementById('hud-total-power');
          const powerBtn = document.getElementById('btnHudPower');
          if (powerEl) {
            powerEl.textContent = fmtPowerHud(breakdown.total);
          }
          if (powerBtn) {
            powerBtn.title = `Gesamte Kampfkraft: ${breakdown.total.toLocaleString('de-DE')} (Gebäude ${breakdown.buildings.toLocaleString('de-DE')} · Helden ${breakdown.heroes.toLocaleString('de-DE')} · Truppen ${breakdown.troops.toLocaleString('de-DE')} · Forschung ${breakdown.research.toLocaleString('de-DE')})`;
          }

          const tribeEl = document.getElementById('hud-tribe-name');
          if (tribeEl) {
            const tribeName = (mpWorld && mpWorld.session && mpWorld.session.tribeName) || 'Glutstamm';
            const myAlliance =
              window.DinoMultiplayer && typeof window.DinoMultiplayer.getWorldData === 'function'
                ? window.DinoMultiplayer.getWorldData().myAlliance
                : null;
            tribeEl.textContent = myAlliance && myAlliance.tag ? `[${myAlliance.tag}] ${tribeName}` : tribeName;
          }

          const imgEl = document.getElementById('hudProfileImg');
          const fallbackEl = document.getElementById('hudProfileFallback');
          if (imgEl && fallbackEl) {
            const url = resolveActiveProfileAvatarUrl();
            if (url) {
              if (imgEl.dataset.boundSrc !== url) {
                imgEl.dataset.boundSrc = url;
                imgEl.onerror = () => {
                  imgEl.classList.add('hidden');
                  fallbackEl.classList.remove('hidden');
                };
                imgEl.onload = () => {
                  imgEl.classList.remove('hidden');
                  fallbackEl.classList.add('hidden');
                };
                imgEl.src = url;
              } else if (imgEl.complete && imgEl.naturalWidth > 0) {
                imgEl.classList.remove('hidden');
                fallbackEl.classList.add('hidden');
              }
            } else {
              imgEl.removeAttribute('src');
              delete imgEl.dataset.boundSrc;
              imgEl.classList.add('hidden');
              fallbackEl.classList.remove('hidden');
            }
          }
        }

        function handleProfileAvatarFileUpload(file) {
          if (!file) return;
          if (!file.type || !file.type.startsWith('image/')) {
            showToast('Bitte wähle eine gültige Bilddatei (JPG, PNG oder WebP).', 'err');
            return;
          }
          if (file.size > 10 * 1024 * 1024) {
            showToast('Das Bild ist zu groß (maximal 10 MB).', 'err');
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              try {
                const size = 160;
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                if (!ctx) return;
                const minSide = Math.min(img.width, img.height);
                const sx = Math.max(0, Math.floor((img.width - minSide) / 2));
                const sy = Math.max(0, Math.floor((img.height - minSide) / 2));
                ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
                saveStoredProfileAvatar({ type: 'upload', src: dataUrl });
                renderProfileHud();
                openProfileModal();
                SoundFX.play('complete');
                showToast('Profilbild aktualisiert.', 'ok');
              } catch (_) {
                showToast('Profilbild konnte nicht verarbeitet werden.', 'err');
              }
            };
            img.onerror = () => {
              showToast('Bild konnte nicht geladen werden.', 'err');
            };
            img.src = String(reader.result || '');
          };
          reader.readAsDataURL(file);
        }

        function openProfileModal() {
          const breakdown = getPlayerCombatPowerBreakdown();
          const vip = getVipInfo();
          const sess = (mpWorld && mpWorld.session) || {};
          const tribeName = sess.tribeName || 'Glutstamm';
          const bonfireLvl = (state.buildings && state.buildings.bonfire && state.buildings.bonfire.level) || 1;
          const activeUrl = resolveActiveProfileAvatarUrl();
          const saved = loadStoredProfileAvatar();
          const hasGooglePhoto = Boolean(sess.photoURL);

          const avatarPreviewHtml = activeUrl
            ? `<img src="${escapeHtmlMp(activeUrl)}" alt="Aktuelles Profilbild" referrerpolicy="no-referrer" />`
            : `<svg viewBox="0 0 48 48" width="44" height="44" fill="none" aria-hidden="true">
                <circle cx="24" cy="18" r="8" fill="#d97706" fill-opacity="0.28" stroke="#fbbf24" stroke-width="2"/>
                <path d="M11 39c1.8-6.8 6.5-10.5 13-10.5S35.2 32.2 37 39" fill="#ea580c" fill-opacity="0.24" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/>
                <path d="M18 11.5 24 6l6 5.5" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>`;

          const heroPresetHtml = HEROES_LIST.map((hero) => {
            const imgSrc = HERO_PORTRAIT_IMAGES[hero.id];
            if (!imgSrc) return '';
            const isSelected = saved && saved.type === 'hero' && saved.heroId === hero.id;
            return `
              <button
                type="button"
                class="profile-preset-btn ${isSelected ? 'is-active' : ''}"
                data-profile-hero-avatar="${escapeHtmlMp(hero.id)}"
                title="${escapeHtmlMp(hero.name)} als Profilbild wählen"
                aria-label="${escapeHtmlMp(hero.name)} als Profilbild wählen"
              >
                <img src="${escapeHtmlMp(imgSrc)}" alt="${escapeHtmlMp(hero.name)}" />
              </button>
            `;
          }).join('');

          openCenterModal(`
            <div class="profile-modal-wrap">
              <div class="modal-head profile-modal-head">
                <div>
                  <div class="profile-eyebrow">STAMMESFÜHRER-PROFIL</div>
                  <h3 style="margin:2px 0 0;">Profil &amp; Kampfkraft</h3>
                </div>
                <button class="close-btn" id="btnCloseCenterModal" aria-label="Schließen">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
                </button>
              </div>

              <div class="profile-hero-card">
                <div class="profile-avatar-large">${avatarPreviewHtml}</div>
                <div class="profile-identity">
                  <h4 class="profile-name">${escapeHtmlMp(tribeName)}</h4>
                  <div class="profile-submeta">Signalfeuer St. ${bonfireLvl} · VIP ${vip.level} (${escapeHtmlMp(vip.current.title)})</div>
                  <div class="profile-submeta">${sess.isGuest === false && sess.email ? escapeHtmlMp(sess.email) : 'Lokaler Stamm'}</div>
                </div>
              </div>

              <div class="profile-total-power-box">
                <div class="profile-total-power-left">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/><path d="M9.5 17.5 21 6V3h-3L6.5 14.5"/><path d="m11 19-6-6"/><path d="m8 16-4 4"/><path d="m5 21-2-2"/></svg>
                  <span class="profile-total-power-label">Gesamte Kampfkraft</span>
                </div>
                <span class="profile-total-power-val mono">${breakdown.total.toLocaleString('de-DE')}</span>
              </div>

              <div class="profile-power-grid">
                <div class="profile-power-item">
                  <span class="profile-power-item-label">Gebäude</span>
                  <span class="profile-power-item-val mono">${breakdown.buildings.toLocaleString('de-DE')}</span>
                </div>
                <div class="profile-power-item">
                  <span class="profile-power-item-label">Helden &amp; Ausrüstung</span>
                  <span class="profile-power-item-val mono">${breakdown.heroes.toLocaleString('de-DE')}</span>
                </div>
                <div class="profile-power-item">
                  <span class="profile-power-item-label">Truppen (inkl. VIP)</span>
                  <span class="profile-power-item-val mono">${breakdown.troops.toLocaleString('de-DE')}</span>
                </div>
                <div class="profile-power-item">
                  <span class="profile-power-item-label">Forschung</span>
                  <span class="profile-power-item-val mono">${breakdown.research.toLocaleString('de-DE')}</span>
                </div>
              </div>

              <div>
                <div class="profile-section-title">Profilbild festlegen</div>
                <input type="file" id="profileAvatarFileInput" accept="image/*" style="display:none;" />
                <div class="profile-upload-row">
                  <button type="button" class="profile-upload-btn" id="btnProfileUploadAvatar">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                    <span>Bild hochladen</span>
                  </button>
                  <button type="button" class="profile-reset-btn" id="btnProfileResetAvatar">
                    ${hasGooglePhoto ? 'Google-Bild nutzen' : 'Standard-Symbol'}
                  </button>
                </div>
              </div>

              <div>
                <div class="profile-section-title">Oder Helden-Porträt wählen</div>
                <div class="profile-preset-grid">${heroPresetHtml}</div>
              </div>
            </div>
          `);

          const fileInput = document.getElementById('profileAvatarFileInput');
          if (fileInput) {
            fileInput.addEventListener('change', (ev) => {
              const target = ev.target;
              const file = target && target.files && target.files[0];
              if (file) {
                handleProfileAvatarFileUpload(file);
              }
            });
          }
        }

        function computeVillagePowerMp() {
          return getPlayerCombatPowerBreakdown().total;
        }

        function renderWorldChatUI() {
          const listEl = document.getElementById('mpChatList');
          const onlineEl = document.getElementById('mpChatOnlineLabel');
          const badgeEl = document.getElementById('mpChatUnreadBadge');
          const ownUid = mpWorld.session ? mpWorld.session.uid : null;

          if (onlineEl) {
            const count = Math.max(1, mpWorld.onlinePlayers || 1);
            onlineEl.textContent = `${count} ${count === 1 ? 'Stamm' : 'Stämme'} online`;
          }
          if (badgeEl) {
            if (mpWorld.unreadChat > 0 && !mpWorld.chatOpen) {
              badgeEl.style.display = 'inline-flex';
              badgeEl.textContent = mpWorld.unreadChat > 99 ? '99+' : String(mpWorld.unreadChat);
            } else {
              badgeEl.style.display = 'none';
            }
          }
          if (!listEl) return;
          const msgs = mpWorld.chat || [];
          if (msgs.length === 0) {
            listEl.innerHTML = '<div style="font-size:12px;color:#a8a29e;text-align:center;margin-top:24px;">Noch keine Nachrichten im Welt-Chat.</div>';
            return;
          }
          listEl.innerHTML = msgs
            .map((m) => {
              const isMine = ownUid && m.uid === ownUid;
              const d = new Date(m.createdAt || Date.now());
              const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
              return `
                <div class="mp-chat-msg ${isMine ? 'is-mine' : ''}">
                  <div class="mp-chat-msg-meta">
                    <span class="mp-chat-sender">${escapeHtmlMp(m.tribeName || 'Stamm')} <span class="mp-chat-lvl">· Feuer St.${m.bonfireLevel || 1}</span></span>
                    <span class="mp-chat-lvl mono">${timeStr}</span>
                  </div>
                  <div>${escapeHtmlMp(m.text)}</div>
                </div>
              `;
            })
            .join('');
          listEl.scrollTop = listEl.scrollHeight;
        }

        function toggleWorldChatDrawer(forceOpen) {
          const drawer = document.getElementById('worldChatDrawer');
          if (!drawer) return;
          mpWorld.chatOpen = typeof forceOpen === 'boolean' ? forceOpen : !mpWorld.chatOpen;
          drawer.classList.toggle('open', mpWorld.chatOpen);
          if (mpWorld.chatOpen) {
            mpWorld.unreadChat = 0;
            if (mpWorld.chat.length > 0) {
              mpWorld.lastSeenChatId = mpWorld.chat[mpWorld.chat.length - 1].messageId;
            }
            renderWorldChatUI();
          }
        }

        function openSettingsModal() {
          const nextRot = getBonfireSecondReq(state.buildings.bonfire.level);
          const rotName = BUILDINGS[nextRot.buildingId].name;
          const sess = (window.DinoMultiplayer && window.DinoMultiplayer.getSession()) || {
            isGuest: true,
            email: null,
            tribeName: 'Glutstamm',
            cloudSynced: false,
            onlinePlayers: 1
          };
          const safeTribe = escapeHtmlMp(sess.tribeName || 'Glutstamm');
          const accountHtml = sess.isGuest
            ? `
              <div class="mp-account-box">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong style="font-size:12.5px;color:#fde68a;">Konto &amp; Cloud-Sicherung</strong>
                  <span style="font-size:11px;color:#fbbf24;">Gast-Modus</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-secondary);">
                  Du spielst sofort online als Gast. Verknüpfe dein Google-Konto, um dein Dorf dauerhaft in der Cloud (und für die spätere Unity-Version) zu sichern.
                </div>
                <div class="mp-tribe-row">
                  <input class="mp-tribe-input" id="mpTribeNameInput" type="text" maxlength="28" value="${safeTribe}" placeholder="Stammesname" />
                  <button class="btn-secondary" id="btnMpSaveTribeName" style="min-height:36px;padding:0 12px;">Name</button>
                </div>
                <button class="btn-primary" id="btnMpGoogleSignIn" style="min-height:40px;">Mit Google-Konto verknüpfen &amp; sichern</button>
              </div>
            `
            : `
              <div class="mp-account-box">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <strong style="font-size:12.5px;color:#86efac;">Cloud-Konto aktiv</strong>
                  <span style="font-size:11px;color:#86efac;">${escapeHtmlMp(sess.email || 'Google verknüpft')}</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-secondary);">
                  Dein Spielstand wird automatisch in Cloud Firestore gesichert und steht geräteübergreifend sowie später in Unity bereit.
                </div>
                <div class="mp-tribe-row">
                  <input class="mp-tribe-input" id="mpTribeNameInput" type="text" maxlength="28" value="${safeTribe}" placeholder="Stammesname" />
                  <button class="btn-secondary" id="btnMpSaveTribeName" style="min-height:36px;padding:0 12px;">Name</button>
                </div>
                <div class="btn-row">
                  <button class="btn-secondary" id="btnMpForceCloudSave">Jetzt sichern</button>
                  <button class="btn-secondary" id="btnMpSignOut">Abmelden</button>
                </div>
              </div>
            `;

          openCenterModal(`
            <h3>Lager-Einstellungen</h3>
            ${accountHtml}
            <div class="stat-box">
              <div class="stat-label">Nächste Signalfeuer-Regel (St. ${state.buildings.bonfire.level} → ${Math.min(MAX_LEVEL, state.buildings.bonfire.level + 1)})</div>
              <div style="font-size:12.5px; color:var(--text-primary); margin-top:4px;">
                ${
                  state.buildings.bonfire.level >= MAX_LEVEL
                    ? 'Maximale Stufe erreicht.'
                    : `Wohnhütte ≥ St. ${state.buildings.bonfire.level} und ${rotName} ≥ St. ${state.buildings.bonfire.level}`
                }
              </div>
            </div>
            <div class="btn-row">
              <button class="btn-secondary" id="btnToggleSound">Ton: ${state.soundEnabled ? 'AN' : 'AUS'}</button>
              <button class="btn-secondary" id="btnShowTitle">Titelbild</button>
            </div>
            <button class="btn-secondary" id="btnOpenDailyLogin" style="width:100%; border-color:rgba(56,189,248,0.45); color:#bae6fd;">
              Tägliche Login-Belohnung (Tag ${getDailyLoginActiveDay()}/7${canClaimDailyLogin() ? ' · Bereit!' : ' · ✓'})
            </button>
            <button class="btn-danger" id="btnConfirmResetAsk">Neues Spiel starten (Reset)</button>
            <button class="btn-primary" id="btnCloseCenterModal">Zurück ins Lager</button>
          `);
        }

        function openResetConfirmModal() {
          openCenterModal(`
            <h3>Siedlung wirklich zurücksetzen?</h3>
            <p class="info-line">Alle Gebäudestufen, Forschungen, Ressourcen und Expeditionen werden unwiderruflich gelöscht.</p>
            <div class="btn-row">
              <button class="btn-secondary" id="btnCancelReset">Abbrechen</button>
              <button class="btn-danger" id="btnExecuteReset">Endgültig löschen</button>
            </div>
          `);
        }

        /* =====================================================================
           12. PARTIKEL-CANVAS (FUNKEN, ASCHESTURM & KÄLTE-KRISTALLE)
           ===================================================================== */
        const canvas = document.getElementById('particleCanvas');
        const ctx = canvas.getContext('2d');
        const particles = [];
        const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        function resizeVillageScene() {
          if (window.Village3D) window.Village3D.resize();
        }

        function resizeCanvas() {
          resizeVillageScene();
          if (window.WorldMap3D) {
            window.WorldMap3D.resize();
            if (activeTab === 'worldmap') {
              applyWorldCamera(worldCam.cx, worldCam.cy, worldCam.zoom);
            }
          }
          const stage = document.getElementById('villageStage');
          if (!stage) return;
          const rect = stage.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.max(1, Math.floor(rect.width * dpr));
          canvas.height = Math.max(1, Math.floor(rect.height * dpr));
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        let lastFrameTs = performance.now();
        function animateParticles(ts) {
          const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
          lastFrameTs = ts;

          const w = canvas.clientWidth || 380;
          const h = canvas.clientHeight || 620;
          ctx.clearRect(0, 0, w, h);

          if (!prefersReducedMotion && activeTab === 'village') {
            // Wetter-Partikel (Asche oder Frost) über der 3D-Szene; Signalfeuer-Funken laufen direkt in 3D!
            const isStorm = state.weather.phase === 'storm';
            const isWarn = state.weather.phase === 'warning';
            const weatherChance = isStorm ? 0.8 : isWarn ? 0.22 : 0.07;
            if (Math.random() < weatherChance && particles.length < 110) {
              const isCold = (isStorm || isWarn) && state.weather.type === 'cold';
              particles.push({
                kind: isCold ? 'frost' : 'ash',
                x: Math.random() * (w + 60) - 30,
                y: -8,
                vx: isStorm ? (isCold ? -38 : -54) + Math.random() * 18 : -10 + Math.random() * 8,
                vy: isStorm ? 65 + Math.random() * 55 : 18 + Math.random() * 22,
                life: 5.5,
                age: 0,
                size: isCold ? 1.8 + Math.random() * 2.2 : 1.5 + Math.random() * 2.4
              });
            }

            for (let i = particles.length - 1; i >= 0; i--) {
              const p = particles[i];
              p.age += dt;
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              if (p.kind === 'spark') {
                p.vx += Math.sin(ts * 0.004 + i) * 6 * dt;
              }
              const alpha = Math.max(0, 1 - p.age / p.life);
              if (alpha <= 0 || p.y > h + 15 || p.y < -25 || p.x < -40 || p.x > w + 40) {
                particles.splice(i, 1);
                continue;
              }
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
              if (p.kind === 'spark') {
                ctx.fillStyle = `rgba(251, 146, 60, ${(alpha * 0.85).toFixed(2)})`;
              } else if (p.kind === 'frost') {
                ctx.fillStyle = `rgba(186, 230, 253, ${(alpha * 0.65).toFixed(2)})`;
              } else {
                ctx.fillStyle = `rgba(180, 170, 160, ${(alpha * 0.45).toFixed(2)})`;
              }
              ctx.fill();
            }
          }

          requestAnimationFrame(animateParticles);
        }

        /* =====================================================================
           13. EVENT-DELEGATION & INITIALISIERUNG
           ===================================================================== */
        function bindEvents() {
          // Titelbildschirm starten
          document.getElementById('btnStartGame')?.addEventListener('click', () => {
            state.started = true;
            SoundFX.play('horn');
            document.getElementById('titleScreen')?.classList.add('hidden');
            saveState();
            renderAll();
            if (typeof emitSnapshot === 'function') emitSnapshot();
          });

          // Tastatur-Start auf Titelbildschirm + Escape schließt Sheet
          window.addEventListener('keydown', (e) => {
            const title = document.getElementById('titleScreen');
            if (title && !title.classList.contains('hidden') && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              document.getElementById('btnStartGame')?.click();
            } else if (e.key === 'Escape') {
              closeSheet();
              closeCenterModal();
            }
          });

          // Bottom Tabs
          document.querySelectorAll('.tab-btn').forEach((btn) => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
          });

          // Signalfeuer-Modus wird jetzt ausschließlich über das Signalfeuer-Menü umgestellt
          document.getElementById('btnQueueFreeFinish')?.addEventListener('click', tryFreeFinishBuild);
          document.getElementById('btnQueueSapphireFinish')?.addEventListener('click', (e) => {
            const btn = e.currentTarget;
            const target = btn && btn.dataset ? btn.dataset.queueSapTarget : '';
            if (target === 'build') {
              accelerateWithSapphires('build');
            } else if (target && target.startsWith('train:')) {
              accelerateWithSapphires('train', target.slice(6));
            }
          });
          document.getElementById('btnSettings').addEventListener('click', () => {
            SoundFX.play('tap');
            openSettingsModal();
          });

          document.getElementById('btnHudVip')?.addEventListener('click', () => {
            SoundFX.play('tap');
            openVipModal();
          });

          const openProfileFromHud = () => {
            SoundFX.play('tap');
            openProfileModal();
          };
          document.getElementById('btnHudProfile')?.addEventListener('click', openProfileFromHud);
          document.getElementById('btnHudPower')?.addEventListener('click', openProfileFromHud);
          document.getElementById('btnHudProfileMeta')?.addEventListener('click', openProfileFromHud);

          // 3D-Dorf auf Signalfeuer zentrieren
          const btnVillageCenter = document.getElementById('btnVillageCenter');
          if (btnVillageCenter) {
            btnVillageCenter.addEventListener('click', () => {
              SoundFX.play('tap');
              if (window.Village3D) window.Village3D.centerOn('bonfire');
            });
          }

          // Admin-Test-Button: Alle Gebäude auf Knopfdruck auf Level 1, 5, 10, 15, 20 oder 25 setzen
          const villageAdminBar = document.getElementById('villageAdminBar');
          const syncAdminLevelButtonHighlight = () => {
            if (!villageAdminBar || !state || !state.buildings) return;
            const bfLvl = state.buildings.bonfire ? state.buildings.bonfire.level : 1;
            const allSame = Object.keys(BUILDINGS).every(
              (id) => state.buildings[id] && state.buildings[id].level === bfLvl
            );
            villageAdminBar.querySelectorAll('[data-admin-bldg-lvl]').forEach((btn) => {
              const lvl = Number(btn.getAttribute('data-admin-bldg-lvl'));
              btn.classList.toggle('active', allSame && lvl === bfLvl);
            });
          };
          if (villageAdminBar) {
            villageAdminBar.addEventListener('click', (e) => {
              const btn = e.target.closest('[data-admin-bldg-lvl]');
              if (!btn) return;
              const targetLevel = Math.max(1, Math.min(25, Number(btn.getAttribute('data-admin-bldg-lvl')) || 5));
              for (const id of Object.keys(BUILDINGS)) {
                if (!state.buildings[id]) {
                  state.buildings[id] = { level: targetLevel, workers: 0 };
                } else {
                  state.buildings[id].level = targetLevel;
                }
              }
              state.activeBuild = null;
              state.ember = 100;
              const tierInfo = getBuildingEpicTierInfo(targetLevel);
              SoundFX.play('complete');
              saveState();
              renderAll();
              if (typeof syncWorldMap3DEntities === 'function') {
                syncWorldMap3DEntities();
              }
              syncAdminLevelButtonHighlight();
              showToast(
                `⚡ Admin-Test: Alle 15 Gebäude auf St. ${targetLevel} (${tierInfo.badge}: ${tierInfo.title}) gesetzt!`,
                'ok'
              );
            });
            syncAdminLevelButtonHighlight();
          }

          // Gebäude-Plaketten auf der 3D-Karte anklicken
          document.getElementById('mapNodes').addEventListener('click', (e) => {
            if (window.Village3D && window.Village3D.isDragging()) return;
            const node = e.target.closest('[data-building]');
            if (!node) return;
            SoundFX.play('tap');
            openBuildingSheet(node.dataset.building);
          });

          // Weltkarte: Ziehen (Pan), Mausrad-Zoom, 2-Finger-Pinch-Zoom, Doppelklick-Zoom & 2x2 Ghost-Ziehen
          const wmViewport = document.getElementById('worldMapViewport');
          const clientToWorldTile = (clientX, clientY) => {
            const rect = wmViewport.getBoundingClientRect();
            const sx = clientX - rect.left;
            const sy = clientY - rect.top;
            const pt = screenToWorld(sx, sy, rect.width || 380, rect.height || 600);
            return { wx: pt.wx, wy: pt.wy, sx, sy, rect };
          };

          const getTwoPointerInfo = () => {
            const pts = Array.from(worldCam.activePointers.values());
            if (pts.length < 2) return null;
            const a = pts[0];
            const b = pts[1];
            return {
              dist: Math.max(12, Math.hypot(b.x - a.x, b.y - a.y)),
              midX: (a.x + b.x) / 2,
              midY: (a.y + b.y) / 2
            };
          };

          // Mausrad-Zoom um die Cursor-Position (analog zum 3D-Dorf)
          wmViewport.addEventListener(
            'wheel',
            (e) => {
              if (e.target.closest('.wm-march-bar') || e.target.closest('.wm-teleport-bar')) return;
              e.preventDefault();
              const rect = wmViewport.getBoundingClientRect();
              const fx = e.clientX - rect.left;
              const fy = e.clientY - rect.top;
              const delta = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
              const factor = Math.exp(-delta * 0.0018);
              zoomWorldMapAt(factor, fx, fy, true);
            },
            { passive: false }
          );

          // Doppelklick auf freie Weltkarte zoomt geschmeidig hinein
          wmViewport.addEventListener('dblclick', (e) => {
            if (
              e.target.closest('.wm-top-bar') ||
              e.target.closest('.wm-march-bar') ||
              e.target.closest('.wm-node-info-popup') ||
              e.target.closest('.wm-teleport-bar') ||
              e.target.closest('.wm-node')
            ) {
              return;
            }
            const rect = wmViewport.getBoundingClientRect();
            zoomWorldMapAt(2.1, e.clientX - rect.left, e.clientY - rect.top, true);
          });

          wmViewport.addEventListener('pointerdown', (e) => {
            if (
              e.target.closest('.wm-top-bar') ||
              e.target.closest('.wm-march-bar') ||
              e.target.closest('.wm-node-info-popup') ||
              e.target.closest('.wm-teleport-bar') ||
              e.target.closest('.wm-ali-build-bar')
            ) {
              return;
            }

            // Direktes Ziehen der 15×15 Allianz-Bauvorschau
            const aliGhostEl = e.target.closest('#wmAliGhostPreview');
            if (allianceBuildGhost.active && aliGhostEl) {
              e.stopPropagation();
              const pt = clientToWorldTile(e.clientX, e.clientY);
              allianceBuildGhost.dragging = true;
              allianceBuildGhost.pointerId = e.pointerId;
              allianceBuildGhost.offsetTileX = pt.wx - allianceBuildGhost.cx;
              allianceBuildGhost.offsetTileY = pt.wy - allianceBuildGhost.cy;
              try {
                wmViewport.setPointerCapture(e.pointerId);
              } catch (_) {}
              renderAllianceBuildGhostUI();
              return;
            }

            // Direktes Ziehen der 2x2-Ghost-Vorschau über das 1200×1200-Raster
            const ghostEl = e.target.closest('#wmGhostPreview');
            if (teleportGhost.active && ghostEl) {
              e.stopPropagation();
              const pt = clientToWorldTile(e.clientX, e.clientY);
              teleportGhost.dragging = true;
              teleportGhost.pointerId = e.pointerId;
              teleportGhost.offsetTileX = pt.wx - teleportGhost.anchorX;
              teleportGhost.offsetTileY = pt.wy - teleportGhost.anchorY;
              try {
                wmViewport.setPointerCapture(e.pointerId);
              } catch (_) {}
              renderTeleportGhostUI();
              return;
            }

            stopWorldCamAnimation();
            worldCam.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

            if (worldCam.activePointers.size >= 2) {
              const info = getTwoPointerInfo();
              if (info) {
                const rect = wmViewport.getBoundingClientRect();
                const midSx = info.midX - rect.left;
                const midSy = info.midY - rect.top;
                const wPt = screenToWorld(midSx, midSy, rect.width || 380, rect.height || 600);
                worldCam.pinchActive = true;
                worldCam.dragging = false;
                worldCam.moved = true;
                worldCam.pinchStartDist = info.dist;
                worldCam.pinchStartZoom = worldCam.zoom;
                worldCam.pinchWorldX = wPt.wx;
                worldCam.pinchWorldY = wPt.wy;
                wmViewport.classList.add('dragging');
              }
              return;
            }

            worldCam.pinchActive = false;
            worldCam.dragging = true;
            worldCam.moved = false;
            worldCam.pointerId = e.pointerId;
            worldCam.startX = e.clientX;
            worldCam.startY = e.clientY;
            worldCam.originCx = worldCam.cx;
            worldCam.originCy = worldCam.cy;
          });

          wmViewport.addEventListener('pointermove', (e) => {
            if (allianceBuildGhost.active && allianceBuildGhost.dragging && e.pointerId === allianceBuildGhost.pointerId) {
              const pt = clientToWorldTile(e.clientX, e.clientY);
              const nextCx = Math.round(pt.wx - allianceBuildGhost.offsetTileX);
              const nextCy = Math.round(pt.wy - allianceBuildGhost.offsetTileY);
              if (nextCx !== allianceBuildGhost.cx || nextCy !== allianceBuildGhost.cy) {
                setAllianceGhostPos(nextCx, nextCy);
              }
              return;
            }
            if (teleportGhost.active && teleportGhost.dragging && e.pointerId === teleportGhost.pointerId) {
              const pt = clientToWorldTile(e.clientX, e.clientY);
              const nextAx = Math.round(pt.wx - teleportGhost.offsetTileX);
              const nextAy = Math.round(pt.wy - teleportGhost.offsetTileY);
              if (nextAx !== teleportGhost.anchorX || nextAy !== teleportGhost.anchorY) {
                setGhostAnchor(nextAx, nextAy);
              }
              return;
            }

            if (worldCam.activePointers.has(e.pointerId)) {
              worldCam.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }

            // 2-Finger-Pinch-Zoom + gleichzeitiges Verschieben um den Finger-Mittelpunkt
            if (worldCam.pinchActive && worldCam.activePointers.size >= 2) {
              const info = getTwoPointerInfo();
              if (info) {
                const rect = wmViewport.getBoundingClientRect();
                const vw = rect.width || 380;
                const vh = rect.height || 600;
                const isoY = getWorldIsoYScale();
                const minZoom = getWorldMinZoom(vw, vh);
                const ratio = info.dist / Math.max(12, worldCam.pinchStartDist);
                const nextZoom = Math.max(minZoom, Math.min(WORLD_CAM_MAX_ZOOM, worldCam.pinchStartZoom * ratio));
                const midSx = info.midX - rect.left;
                const midSy = info.midY - rect.top;
                const nextCx = worldCam.pinchWorldX - (midSx - vw / 2) / nextZoom;
                const nextCy = worldCam.pinchWorldY - (midSy - vh / 2) / (nextZoom * isoY);
                setWorldCameraTarget(nextCx, nextCy, nextZoom, false);
              }
              return;
            }

            if (!worldCam.dragging || e.pointerId !== worldCam.pointerId) return;
            const dx = e.clientX - worldCam.startX;
            const dy = e.clientY - worldCam.startY;
            if (!worldCam.moved && Math.hypot(dx, dy) > 6) {
              worldCam.moved = true;
              wmViewport.classList.add('dragging');
              try {
                wmViewport.setPointerCapture(e.pointerId);
              } catch (_) {}
            }
            if (worldCam.moved) {
              const isoY = getWorldIsoYScale();
              const nextCx = worldCam.originCx - dx / worldCam.zoom;
              const nextCy = worldCam.originCy - dy / (worldCam.zoom * isoY);
              setWorldCameraTarget(nextCx, nextCy, worldCam.zoom, false);
            }
          });

          const endWorldDrag = (e) => {
            if (allianceBuildGhost.dragging && e.pointerId === allianceBuildGhost.pointerId) {
              allianceBuildGhost.dragging = false;
              try {
                if (wmViewport.hasPointerCapture(e.pointerId)) wmViewport.releasePointerCapture(e.pointerId);
              } catch (_) {}
              renderAllianceBuildGhostUI();
              return;
            }
            if (teleportGhost.dragging && e.pointerId === teleportGhost.pointerId) {
              teleportGhost.dragging = false;
              try {
                if (wmViewport.hasPointerCapture(e.pointerId)) wmViewport.releasePointerCapture(e.pointerId);
              } catch (_) {}
              renderTeleportGhostUI();
              return;
            }

            worldCam.activePointers.delete(e.pointerId);

            if (worldCam.pinchActive) {
              if (worldCam.activePointers.size < 2) {
                worldCam.pinchActive = false;
                if (worldCam.activePointers.size === 1) {
                  const [remId, remPt] = Array.from(worldCam.activePointers.entries())[0];
                  worldCam.dragging = true;
                  worldCam.pointerId = remId;
                  worldCam.startX = remPt.x;
                  worldCam.startY = remPt.y;
                  worldCam.originCx = worldCam.cx;
                  worldCam.originCy = worldCam.cy;
                } else {
                  wmViewport.classList.remove('dragging');
                  setTimeout(() => {
                    worldCam.moved = false;
                  }, 0);
                }
              }
              return;
            }

            if (!worldCam.dragging || e.pointerId !== worldCam.pointerId) return;
            const wasMoved = worldCam.moved;
            worldCam.dragging = false;
            wmViewport.classList.remove('dragging');
            try {
              if (wmViewport.hasPointerCapture(e.pointerId)) wmViewport.releasePointerCapture(e.pointerId);
            } catch (_) {}

            // Tippen auf die Weltkarte im Allianz-Bau-Modus snappt das 15×15-Feld direkt dorthin
            if (
              !wasMoved &&
              allianceBuildGhost.active &&
              !e.target.closest('.wm-top-bar') &&
              !e.target.closest('.wm-ali-build-bar')
            ) {
              const pt = clientToWorldTile(e.clientX, e.clientY);
              SoundFX.play('tap');
              setAllianceGhostPos(Math.floor(pt.wx), Math.floor(pt.wy));
            } else if (!wasMoved && teleportGhost.active && !e.target.closest('.wm-top-bar') && !e.target.closest('.wm-teleport-bar')) {
              const pt = clientToWorldTile(e.clientX, e.clientY);
              const targetAx = Math.floor(pt.wx - 0.5);
              const targetAy = Math.floor(pt.wy - 0.5);
              SoundFX.play('tap');
              setGhostAnchor(targetAx, targetAy);
            } else if (
              !wasMoved &&
              !teleportGhost.active &&
              !allianceBuildGhost.active &&
              !e.target.closest('.wm-node') &&
              !e.target.closest('.wm-top-bar') &&
              !e.target.closest('.wm-march-bar') &&
              !e.target.closest('.wm-node-info-popup') &&
              !e.target.closest('.wm-empty-tile-bar') &&
              !e.target.closest('.wm-teleport-bar') &&
              !e.target.closest('.wm-ali-build-bar')
            ) {
              // Direktes Antippen auf ein 3D-Modell (Siedlung, Sammelstelle, Dino oder Allianz-Struktur) per Raycast
              const rect = wmViewport.getBoundingClientRect();
              const pick = isWorldMap3DReady()
                ? window.WorldMap3D.pickEntityAt(e.clientX - rect.left, e.clientY - rect.top)
                : null;
              if (pick) {
                clearEmptyTileSelection();
                SoundFX.play('tap');
                if (pick.kind === 'volcano') {
                  clearWorldNodePreview();
                  openVolcanoSheet();
                } else if (pick.kind === 'home') {
                  clearWorldNodePreview();
                  openOwnSettlementSheet();
                } else if (pick.kind === 'player') {
                  clearWorldNodePreview();
                  const pl = (mpWorld.settlements || []).find((s) => String(s.uid) === String(pick.id));
                  if (pl) {
                    const worldData = window.DinoMultiplayer?.getWorldData?.();
                    const resolved = resolvePlayerSettlementTarget(pl, {
                      alliances: mpWorld.alliances || [],
                      myAlliance: worldData?.myAlliance || null,
                      ownUid: mpWorld.session?.uid || null
                    });
                    if (resolved && typeof hooks.onSelectPlayerSettlement === 'function') {
                      hooks.onSelectPlayerSettlement(resolved);
                    } else {
                      showToast(`${pl.tribeName} · Signalfeuer St. ${pl.bonfireLevel} · Macht ${pl.power} · Grid [${pl.tileX}, ${pl.tileY}]`, 'info');
                    }
                  }
                } else if (pick.kind === 'node') {
                  if (selectedWorldNodePreviewId === String(pick.id)) {
                    clearWorldNodePreview();
                    openWorldNodeSheet(pick.id);
                  } else {
                    selectWorldNodePreview(pick.id);
                  }
                } else if (pick.kind === 'dino') {
                  clearWorldNodePreview();
                  openWorldDinoSheet(pick.id);
                } else if (pick.kind === 'alliance_node') {
                  clearWorldNodePreview();
                  openAllianceNodeSheet(pick.id);
                } else if (pick.kind === 'alliance_hq') {
                  clearWorldNodePreview();
                  openAllianceStructureSheet('hq', pick.id);
                } else if (pick.kind === 'alliance_totem') {
                  clearWorldNodePreview();
                  openAllianceStructureSheet('totem', pick.id);
                }
              } else {
                // Leere Fläche auf der Weltkarte angetippt -> Infofenster schließen & Siedlung-Teleport-Leiste anzeigen
                clearWorldNodePreview();
                const pt = clientToWorldTile(e.clientX, e.clientY);
                selectWorldEmptyTile(pt.wx, pt.wy);
              }
            }

            if (wasMoved) {
              clearEmptyTileSelection();
              setTimeout(() => {
                worldCam.moved = false;
              }, 0);
            }
          };
          wmViewport.addEventListener('pointerup', endWorldDrag);
          wmViewport.addEventListener('pointercancel', endWorldDrag);

          document.getElementById('worldMapMarkers').addEventListener('click', (e) => {
            if (teleportGhost.active || allianceBuildGhost.active) return;
            clearEmptyTileSelection();
            if (worldCam.moved) {
              worldCam.moved = false;
              return;
            }
            const volcanoBtn = e.target.closest('[data-wm-volcano]');
            if (volcanoBtn) {
              SoundFX.play('tap');
              openVolcanoSheet();
              return;
            }
            const homeBtn = e.target.closest('[data-wm-home]');
            if (homeBtn) {
              SoundFX.play('tap');
              openOwnSettlementSheet();
              return;
            }
            const aliNodeBtn = e.target.closest('[data-wm-ali-node]');
            if (aliNodeBtn) {
              SoundFX.play('tap');
              openAllianceNodeSheet(aliNodeBtn.dataset.wmAliNode);
              return;
            }
            const aliHqBtn = e.target.closest('[data-wm-ali-hq]');
            if (aliHqBtn) {
              SoundFX.play('tap');
              openAllianceStructureSheet('hq', aliHqBtn.dataset.wmAliHq);
              return;
            }
            const aliTotemBtn = e.target.closest('[data-wm-ali-totem]');
            if (aliTotemBtn) {
              SoundFX.play('tap');
              openAllianceStructureSheet('totem', aliTotemBtn.dataset.wmAliTotem);
              return;
            }
            const playerBtn = e.target.closest('[data-wm-player]');
            if (playerBtn) {
              const pl = (mpWorld.settlements || []).find((s) => s.uid === playerBtn.dataset.wmPlayer);
              if (pl) {
                SoundFX.play('tap');
                const worldData = window.DinoMultiplayer?.getWorldData?.();
                const resolved = resolvePlayerSettlementTarget(pl, {
                  alliances: mpWorld.alliances || [],
                  myAlliance: worldData?.myAlliance || null,
                  ownUid: mpWorld.session?.uid || null
                });
                if (resolved && typeof hooks.onSelectPlayerSettlement === 'function') {
                  hooks.onSelectPlayerSettlement(resolved);
                } else {
                  showToast(`${pl.tribeName} · Signalfeuer St. ${pl.bonfireLevel} · Macht ${pl.power} · Grid [${pl.tileX}, ${pl.tileY}]`, 'info');
                }
              }
              return;
            }
            const gatherBtn = e.target.closest('[data-wm-node-gather]');
            if (gatherBtn) {
              e.stopPropagation();
              SoundFX.play('tap');
              const gatherNodeId = gatherBtn.dataset.wmNodeGather;
              clearWorldNodePreview();
              openWorldNodeSheet(gatherNodeId);
              return;
            }
            const nodeBtn = e.target.closest('[data-wm-node]');
            if (nodeBtn) {
              SoundFX.play('tap');
              const clickedNodeId = nodeBtn.dataset.wmNode;
              if (selectedWorldNodePreviewId === String(clickedNodeId)) {
                clearWorldNodePreview();
                openWorldNodeSheet(clickedNodeId);
              } else {
                selectWorldNodePreview(clickedNodeId);
              }
              return;
            }
            const dinoBtn = e.target.closest('[data-wm-dino]');
            if (dinoBtn) {
              SoundFX.play('tap');
              clearWorldNodePreview();
              openWorldDinoSheet(dinoBtn.dataset.wmDino);
            }
          });

          const wmNodeInfoPopupEl = document.getElementById('wmNodeInfoPopup');
          if (wmNodeInfoPopupEl) {
            wmNodeInfoPopupEl.addEventListener('click', (e) => {
              const closeBtn = e.target.closest('[data-wm-preview-close]');
              if (closeBtn) {
                e.stopPropagation();
                SoundFX.play('tap');
                clearWorldNodePreview();
                return;
              }
              const attackBtn = e.target.closest('[data-wm-preview-attack]');
              if (attackBtn) {
                e.stopPropagation();
                SoundFX.play('tap');
                const targetNodeId = attackBtn.dataset.wmPreviewAttack;
                clearWorldNodePreview();
                openWorldNodeSheet(targetNodeId);
                return;
              }
              const quickBtn = e.target.closest('[data-wm-preview-quick-launch]');
              if (quickBtn) {
                e.stopPropagation();
                const targetNodeId = quickBtn.dataset.wmPreviewQuickLaunch;
                initGatherDraft(targetNodeId);
                launchWorldMarch(targetNodeId);
                clearWorldNodePreview();
                renderWorldMap();
              }
            });
          }

          document.getElementById('btnWmCenterHome').addEventListener('click', () => {
            SoundFX.play('tap');
            const home = getHomePos();
            centerWorldMapOn(home.xPct, home.yPct, { minZoom: WORLD_CAM_DEFAULT_ZOOM, animate: true });
          });

          const btnWmZoomIn = document.getElementById('btnWmZoomIn');
          if (btnWmZoomIn) {
            btnWmZoomIn.addEventListener('click', () => {
              SoundFX.play('tap');
              zoomWorldMapAt(1.65, undefined, undefined, true);
            });
          }

          const btnWmZoomOut = document.getElementById('btnWmZoomOut');
          if (btnWmZoomOut) {
            btnWmZoomOut.addEventListener('click', () => {
              SoundFX.play('tap');
              zoomWorldMapAt(1 / 1.65, undefined, undefined, true);
            });
          }

          const btnWmZoomFit = document.getElementById('btnWmZoomFit');
          if (btnWmZoomFit) {
            btnWmZoomFit.addEventListener('click', () => {
              SoundFX.play('tap');
              const { vw, vh } = getWorldViewportSize();
              const fitZoom = getWorldMinZoom(vw, vh);
              if (Math.abs(worldCam.zoom - fitZoom) < 0.08) {
                const home = getHomePos();
                setWorldCameraTarget(home.wx, home.wy, WORLD_CAM_DEFAULT_ZOOM, true);
              } else {
                setWorldCameraTarget(WORLD_GRID_COLS / 2, WORLD_GRID_ROWS / 2, fitZoom, true);
              }
            });
          }

          document.getElementById('btnWmTeleportMode')?.addEventListener('click', () => {
            if (teleportGhost.active) {
              SoundFX.play('tap');
              exitTeleportGhostMode();
            } else {
              enterTeleportGhostMode();
            }
          });

          document.getElementById('btnWmEmptyTeleport')?.addEventListener('click', () => {
            if (selectedEmptyTile) {
              enterTeleportGhostMode(selectedEmptyTile.ax, selectedEmptyTile.ay);
            } else {
              enterTeleportGhostMode();
            }
          });

          document.getElementById('btnWmEmptyClose')?.addEventListener('click', () => {
            SoundFX.play('tap');
            clearEmptyTileSelection();
          });

          document.getElementById('btnWmTpCancel').addEventListener('click', () => {
            SoundFX.play('tap');
            exitTeleportGhostMode();
          });

          document.getElementById('btnWmTpConfirm').addEventListener('click', confirmTeleportGhost);

          const btnWmAliBuildCancel = document.getElementById('btnWmAliBuildCancel');
          if (btnWmAliBuildCancel) {
            btnWmAliBuildCancel.addEventListener('click', () => {
              SoundFX.play('tap');
              exitAlliancePlacementMode();
            });
          }
          const btnWmAliBuildConfirm = document.getElementById('btnWmAliBuildConfirm');
          if (btnWmAliBuildConfirm) {
            btnWmAliBuildConfirm.addEventListener('click', confirmAllianceBuildGhost);
          }

          const sheetBodyEl = document.getElementById('sheetBody');
          if (sheetBodyEl) {
            sheetBodyEl.addEventListener('click', (e) => {
              const placeBtn = e.target.closest('[data-ali-place-from-sheet]');
              if (placeBtn) {
                const [kind, sx, sy] = String(placeBtn.dataset.aliPlaceFromSheet || '').split('|');
                closeSheet();
                enterAlliancePlacementMode(kind === 'hq' ? 'hq' : 'totem');
                const nx = Number(sx);
                const ny = Number(sy);
                if (Number.isFinite(nx) && Number.isFinite(ny)) {
                  setAllianceGhostPos(nx, ny);
                  setWorldCameraTarget(nx + 0.5, ny + 0.5, 10, true);
                }
              }
            });
          }

          document.getElementById('wmMinimap').addEventListener('click', (e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
            SoundFX.play('tap');
            centerWorldMapOn(rx * 100, ry * 100, { animate: true });
          });

          document.getElementById('wmMarchBar').addEventListener('click', (e) => {
            const openBattleBtn = e.target.closest('[data-open-battle]');
            if (openBattleBtn) {
              e.stopPropagation();
              SoundFX.play('tap');
              openBattleReplayModal(openBattleBtn.dataset.openBattle, { animate: true });
              return;
            }
            const recallBtn = e.target.closest('[data-wm-recall]');
            if (recallBtn) {
              e.stopPropagation();
              recallWorldMarch(recallBtn.dataset.wmRecall);
              return;
            }
            const focusCard = e.target.closest('[data-wm-focus-node]');
            if (focusCard) {
              const nodeId = focusCard.dataset.wmFocusNode;
              const pos = getNodePos(nodeId);
              if (pos) {
                SoundFX.play('tap');
                centerWorldMapOn(pos.xPct, pos.yPct);
                openWorldNodeSheet(nodeId);
              }
              return;
            }
            const focusVolcano = e.target.closest('[data-wm-focus-volcano]');
            if (focusVolcano) {
              SoundFX.play('tap');
              centerWorldMapOn(VOLCANO_POS.xPct, VOLCANO_POS.yPct);
              openVolcanoSheet();
              return;
            }
            const focusDino = e.target.closest('[data-wm-focus-dino]');
            if (focusDino) {
              const dinoId = focusDino.dataset.wmFocusDino;
              const pos = getDinoPos(dinoId);
              if (pos) {
                SoundFX.play('tap');
                centerWorldMapOn(pos.xPct, pos.yPct);
                openWorldDinoSheet(dinoId);
              }
            }
          });

          // Helden-Tab Klicks
          document.getElementById('heroesContainer').addEventListener('click', (e) => {
            const openDetailCard = e.target.closest('[data-hero-open-detail]');
            if (openDetailCard) {
              SoundFX.play('tap');
              selectedGearHeroId = openDetailCard.dataset.heroOpenDetail;
              heroSubTab = 'stats';
              selectedGearSlotFilter = null;
              heroDetailLoreOpen = false;
              renderHeroesTab();
              return;
            }
            const backToListBtn = e.target.closest('[data-hero-back-list]');
            if (backToListBtn) {
              SoundFX.play('tap');
              heroSubTab = 'heroes';
              selectedGearSlotFilter = null;
              heroDetailLoreOpen = false;
              renderHeroesTab();
              return;
            }
            const backToVillageBtn = e.target.closest('[data-hero-back-village]');
            if (backToVillageBtn) {
              SoundFX.play('tap');
              switchTab('village');
              return;
            }
            const navHeroBtn = e.target.closest('[data-hero-nav]');
            if (navHeroBtn) {
              SoundFX.play('tap');
              const delta = Number(navHeroBtn.dataset.heroNav) || 1;
              const list = getSortedHeroesList();
              const curIdx = list.findIndex((h) => h.id === selectedGearHeroId);
              const nextIdx = (curIdx < 0 ? 0 : curIdx + delta + list.length) % list.length;
              selectedGearHeroId = list[nextIdx].id;
              selectedGearSlotFilter = null;
              heroDetailLoreOpen = false;
              renderHeroesTab();
              return;
            }
            const toggleLoreBtn = e.target.closest('[data-hero-toggle-lore]');
            if (toggleLoreBtn) {
              SoundFX.play('tap');
              heroDetailLoreOpen = !heroDetailLoreOpen;
              renderHeroesTab();
              return;
            }
            if (handleGearSystemModalClick(e)) {
              return;
            }
            const gearSlotBtn = e.target.closest('[data-gear-slot-click]');
            if (gearSlotBtn) {
              SoundFX.play('tap');
              const key = gearSlotBtn.dataset.gearSlotClick;
              const activeState = state.heroes && state.heroes[selectedGearHeroId];
              const eq = activeState && activeState.equipped ? activeState.equipped[key] : null;
              if (eq) {
                openGearSystemModal(`eq:${selectedGearHeroId}:${key}`, 'details');
                return;
              }
              selectedGearSlotFilter = selectedGearSlotFilter === key ? null : key;
              renderHeroesTab();
              return;
            }
            const unequipAllBtn = e.target.closest('[data-gear-unequip-all]');
            if (unequipAllBtn) {
              unequipAllHeroGear(unequipAllBtn.dataset.gearUnequipAll);
              return;
            }
            const quickEquipBtn = e.target.closest('[data-gear-quick-equip]');
            if (quickEquipBtn) {
              quickEquipHeroGear(quickEquipBtn.dataset.gearQuickEquip);
              return;
            }
            const openBattleBtn = e.target.closest('[data-open-battle]');
            if (openBattleBtn) {
              SoundFX.play('tap');
              openBattleReplayModal(openBattleBtn.dataset.openBattle, { animate: true });
              return;
            }
            const openBattleInstantBtn = e.target.closest('[data-open-battle-instant]');
            if (openBattleInstantBtn) {
              SoundFX.play('tap');
              openBattleReplayModal(openBattleInstantBtn.dataset.openBattleInstant, { animate: false });
              return;
            }
            const battleFilterBtn = e.target.closest('[data-battle-filter]');
            if (battleFilterBtn) {
              SoundFX.play('tap');
              battleLogFilter = battleFilterBtn.dataset.battleFilter;
              renderHeroesTab();
              return;
            }
            const markReadBtn = e.target.closest('[data-mark-battles-read]');
            if (markReadBtn) {
              SoundFX.play('tap');
              markAllBattlesRead();
              return;
            }
            const gotoWmDino = e.target.closest('[data-goto-world-dino]');
            if (gotoWmDino) {
              const dinoId = gotoWmDino.dataset.gotoWorldDino;
              const pos = getDinoPos(dinoId);
              SoundFX.play('tap');
              switchTab('worldmap');
              if (pos) {
                centerWorldMapOn(pos.xPct, pos.yPct);
                openWorldDinoSheet(dinoId);
              }
              return;
            }
            const gotoWm = e.target.closest('[data-goto-worldmap]');
            if (gotoWm) {
              SoundFX.play('tap');
              switchTab('worldmap');
              return;
            }
            const chestBtn = e.target.closest('[data-open-gear-chest]');
            if (chestBtn) {
              openGearChest(chestBtn.dataset.openGearChest === 'all');
              return;
            }
            const dismissDrop = e.target.closest('[data-dismiss-gear-drop]');
            if (dismissDrop) {
              SoundFX.play('tap');
              lastGearDrops = [];
              renderHeroesTab();
              return;
            }
            const subTabBtn = e.target.closest('[data-hero-subtab]');
            if (subTabBtn) {
              SoundFX.play('tap');
              heroSubTab = subTabBtn.dataset.heroSubtab;
              selectedGearSlotFilter = null;
              heroDetailLoreOpen = false;
              renderHeroesTab();
              return;
            }
            const openHeroSkills = e.target.closest('[data-hero-open-skills]');
            if (openHeroSkills) {
              SoundFX.play('tap');
              selectedGearHeroId = openHeroSkills.dataset.heroOpenSkills;
              heroSubTab = 'skills';
              renderHeroesTab();
              return;
            }
            const upgradeSkillBtn = e.target.closest('[data-upgrade-skill]');
            if (upgradeSkillBtn) {
              const [hId, branch, idxStr] = upgradeSkillBtn.dataset.upgradeSkill.split('|');
              upgradeHeroSkill(hId, branch, Number(idxStr));
              return;
            }
            const gotoWilderness = e.target.closest('[data-goto-wilderness]');
            if (gotoWilderness) {
              SoundFX.play('tap');
              switchTab('wilderness');
              return;
            }
            const openHeroGear = e.target.closest('[data-hero-open-gear]');
            if (openHeroGear) {
              SoundFX.play('tap');
              selectedGearHeroId = openHeroGear.dataset.heroOpenGear;
              heroSubTab = 'gear';
              renderHeroesTab();
              return;
            }
            const selectGearHero = e.target.closest('[data-gear-select-hero]');
            if (selectGearHero) {
              SoundFX.play('tap');
              selectedGearHeroId = selectGearHero.dataset.gearSelectHero;
              renderHeroesTab();
              return;
            }
            const equipBtn = e.target.closest('[data-gear-equip]');
            if (equipBtn) {
              const [hId, itemId] = equipBtn.dataset.gearEquip.split('|');
              equipGearItem(hId, itemId);
              return;
            }
            const unequipBtn = e.target.closest('[data-gear-unequip]');
            if (unequipBtn) {
              const [hId, slotKey] = unequipBtn.dataset.gearUnequip.split('|');
              unequipGearItem(hId, slotKey);
              return;
            }
            const dismantleBtn = e.target.closest('[data-gear-dismantle]');
            if (dismantleBtn) {
              dismantleGearItem(dismantleBtn.dataset.gearDismantle);
              return;
            }
            const toggleAllBtn = e.target.closest('[data-gear-toggle-all]');
            if (toggleAllBtn) {
              SoundFX.play('tap');
              gearBagShowAll = !gearBagShowAll;
              renderHeroesTab();
              return;
            }
            const filterBtn = e.target.closest('[data-hero-filter]');
            if (filterBtn) {
              SoundFX.play('tap');
              heroFilter = filterBtn.dataset.heroFilter;
              renderHeroesTab();
              return;
            }
            const lvlBtn = e.target.closest('[data-hero-levelup]');
            if (lvlBtn) {
              levelUpHero(lvlBtn.dataset.heroLevelup);
              return;
            }
            const ascBtn = e.target.closest('[data-hero-ascend]');
            if (ascBtn) {
              ascendHero(ascBtn.dataset.heroAscend);
              return;
            }
            const caveBtn = e.target.closest('[data-goto-cave]');
            if (caveBtn) {
              SoundFX.play('tap');
              switchTab('village');
              openBuildingSheet('hero_cave', 'summon');
            }
          });

          // Helden-Menü Swipe-Logik (Wischen wechselt zwischen den Helden, nicht zwischen Werte/Fertigkeiten/Ausrüstung)
          (() => {
            const hc = document.getElementById('heroesContainer');
            if (!hc) return;
            const HERO_DETAIL_TABS = ['stats', 'skills', 'gear'];
            let swipeState = null;

            const resetVisual = () => {
              const body = hc.querySelector('.hd-scroll-body');
              if (body) {
                body.style.transform = '';
                body.classList.remove('is-swiping');
              }
            };

            hc.addEventListener('pointerdown', (e) => {
              if (!HERO_DETAIL_TABS.includes(heroSubTab)) return;
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              if (e.target && e.target.closest && e.target.closest('input, textarea, select, [role="slider"], [data-no-tab-swipe]')) {
                return;
              }
              swipeState = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                startTime: performance.now(),
                axis: null
              };
            });

            hc.addEventListener('pointermove', (e) => {
              if (!swipeState || e.pointerId !== swipeState.pointerId) return;
              const dx = e.clientX - swipeState.startX;
              const dy = e.clientY - swipeState.startY;
              if (!swipeState.axis) {
                if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
                swipeState.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
              }
              if (swipeState.axis !== 'x') return;

              const damped = Math.max(-32, Math.min(32, dx * 0.28));
              const body = hc.querySelector('.hd-scroll-body');
              if (body) {
                body.classList.add('is-swiping');
                body.style.transform = `translate3d(${damped}px, 0, 0)`;
              }
            });

            const finishSwipe = (e, canceled = false) => {
              if (!swipeState || e.pointerId !== swipeState.pointerId) return;
              const st = swipeState;
              swipeState = null;
              resetVisual();

              if (canceled || st.axis !== 'x' || !HERO_DETAIL_TABS.includes(heroSubTab)) return;
              const dx = e.clientX - st.startX;
              const dy = e.clientY - st.startY;
              const dt = Math.max(16, performance.now() - st.startTime);
              const velocity = Math.abs(dx) / dt;
              const passed = Math.abs(dx) >= 48 || (Math.abs(dx) >= 24 && velocity >= 0.35);

              if (passed && Math.abs(dx) > Math.abs(dy) * 1.15) {
                const delta = dx < 0 ? 1 : -1;
                const list = getSortedHeroesList();
                if (list.length > 1) {
                  const curIdx = list.findIndex((h) => h.id === selectedGearHeroId);
                  const nextIdx = (curIdx < 0 ? 0 : curIdx + delta + list.length) % list.length;
                  SoundFX.play('tap');
                  selectedGearHeroId = list[nextIdx].id;
                  selectedGearSlotFilter = null;
                  heroDetailLoreOpen = false;
                  renderHeroesTab();
                }
              }
            };

            hc.addEventListener('pointerup', (e) => finishSwipe(e, false));
            hc.addEventListener('pointercancel', (e) => finishSwipe(e, true));
          })();

          // Inventar-Tab (Rucksack) Klicks & Swipe-Logik
          const invContainer = document.getElementById('inventoryContainer');
          invContainer.addEventListener('click', (e) => {
            if (handleGearSystemModalClick(e)) {
              return;
            }
            const backVillage = e.target.closest('[data-inv-back-village]');
            if (backVillage) {
              SoundFX.play('tap');
              switchTab('village');
              return;
            }
            const toggleSummary = e.target.closest('[data-inv-toggle-summary]');
            if (toggleSummary) {
              SoundFX.play('tap');
              rucksackSummaryOpen = !rucksackSummaryOpen;
              renderInventoryTab();
              return;
            }
            const selectTile = e.target.closest('[data-rk-select]');
            if (selectTile) {
              SoundFX.play('tap');
              const rkKey = selectTile.dataset.rkSelect;
              selectedRucksackKey = rkKey;
              if (invFilter === 'gear' && (rkKey.startsWith('eq:') || rkKey.startsWith('bag:'))) {
                openGearSystemModal(rkKey, 'details');
                return;
              }
              renderInventoryTab();
              return;
            }
            const openHeroBtn = e.target.closest('[data-rk-open-hero]');
            if (openHeroBtn) {
              SoundFX.play('tap');
              selectedGearHeroId = openHeroBtn.dataset.rkOpenHero || selectedGearHeroId;
              heroSubTab = invFilter === 'gear' ? 'gear' : 'stats';
              switchTab('heroes');
              return;
            }
            const gotoGear = e.target.closest('[data-goto-gear]');
            if (gotoGear) {
              SoundFX.play('tap');
              heroSubTab = 'gear';
              switchTab('heroes');
              return;
            }
            const filterBtn = e.target.closest('[data-inv-filter]');
            if (filterBtn) {
              SoundFX.play('tap');
              invFilter = filterBtn.dataset.invFilter;
              selectedRucksackKey = null;
              renderInventoryTab();
              return;
            }
            const useAllBtn = e.target.closest('[data-inv-use-all]');
            if (useAllBtn) {
              useInventoryItem(useAllBtn.dataset.invUseAll, true);
              return;
            }
            const useBtn = e.target.closest('[data-inv-use]');
            if (useBtn) {
              useInventoryItem(useBtn.dataset.invUse, false);
            }
          });

          // Rucksack Horizontal-Swipe zwischen den 5 Reitern (Ressourcen | Beschleunigung | Bonus | Ausrüstung | Andere)
          (() => {
            if (!invContainer) return;
            const TAB_IDS = RUCKSACK_TABS.map((t) => t.id);
            let swipeState = null;

            const resetVisual = () => {
              const body = invContainer.querySelector('.rk-scroll-body');
              if (body) {
                body.style.transform = '';
                body.classList.remove('is-swiping');
              }
            };

            invContainer.addEventListener('pointerdown', (e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              if (e.target && e.target.closest && e.target.closest('input, textarea, select, [role="slider"]')) return;
              swipeState = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                startTime: performance.now(),
                axis: null
              };
            });

            invContainer.addEventListener('pointermove', (e) => {
              if (!swipeState || e.pointerId !== swipeState.pointerId) return;
              const dx = e.clientX - swipeState.startX;
              const dy = e.clientY - swipeState.startY;
              if (!swipeState.axis) {
                if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
                swipeState.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
              }
              if (swipeState.axis !== 'x') return;
              const curIdx = TAB_IDS.indexOf(invFilter);
              const atEdge = (curIdx === 0 && dx > 0) || (curIdx === TAB_IDS.length - 1 && dx < 0);
              const damped = Math.max(-28, Math.min(28, dx * (atEdge ? 0.14 : 0.28)));
              const body = invContainer.querySelector('.rk-scroll-body');
              if (body) {
                body.classList.add('is-swiping');
                body.style.transform = `translate3d(${damped}px, 0, 0)`;
              }
            });

            const finishInvSwipe = (e, canceled = false) => {
              if (!swipeState || e.pointerId !== swipeState.pointerId) return;
              const st = swipeState;
              swipeState = null;
              resetVisual();
              if (canceled || st.axis !== 'x') return;
              const dx = e.clientX - st.startX;
              const dy = e.clientY - st.startY;
              const dt = Math.max(16, performance.now() - st.startTime);
              const velocity = Math.abs(dx) / dt;
              const passed = Math.abs(dx) >= 48 || (Math.abs(dx) >= 24 && velocity >= 0.35);
              if (passed && Math.abs(dx) > Math.abs(dy) * 1.15) {
                const curIdx = TAB_IDS.indexOf(invFilter);
                const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
                if (nextIdx >= 0 && nextIdx < TAB_IDS.length) {
                  SoundFX.play('tap');
                  invFilter = TAB_IDS[nextIdx];
                  selectedRucksackKey = null;
                  renderInventoryTab();
                }
              }
            };

            invContainer.addEventListener('pointerup', (e) => finishInvSwipe(e, false));
            invContainer.addEventListener('pointercancel', (e) => finishInvSwipe(e, true));
          })();

          // Wildnis-Tab Klicks (Expeditionen & Dino-Bestiarium)
          document.getElementById('wildernessContainer').addEventListener('click', (e) => {
            const subTabBtn = e.target.closest('[data-wild-subtab]');
            if (subTabBtn) {
              SoundFX.play('tap');
              wildernessSubTab = subTabBtn.dataset.wildSubtab;
              renderWildernessTab();
              return;
            }
            const bestFilterBtn = e.target.closest('[data-bestiary-filter]');
            if (bestFilterBtn) {
              SoundFX.play('tap');
              bestiaryFilter = bestFilterBtn.dataset.bestiaryFilter;
              renderWildernessTab();
              return;
            }
            const gotoWmDino = e.target.closest('[data-goto-world-dino]');
            if (gotoWmDino) {
              const dinoId = gotoWmDino.dataset.gotoWorldDino;
              const pos = getDinoPos(dinoId);
              SoundFX.play('tap');
              switchTab('worldmap');
              if (pos) {
                centerWorldMapOn(pos.xPct, pos.yPct);
                openWorldDinoSheet(dinoId);
              }
              return;
            }
            const gotoWm = e.target.closest('[data-goto-worldmap]');
            if (gotoWm) {
              SoundFX.play('tap');
              switchTab('worldmap');
              return;
            }
            const collectBtn = e.target.closest('[data-collect-exp]');
            if (collectBtn) {
              collectExpedition(collectBtn.dataset.collectExp);
              return;
            }
            const sendBtn = e.target.closest('[data-send-exp]');
            if (sendBtn) {
              launchExpedition(sendBtn.dataset.sendExp);
              return;
            }
            const jump = e.target.closest('[data-jump-building]');
            if (jump) {
              const targetId = jump.dataset.jumpBuilding;
              if (!BuildingRegistry.isVisibleInUI(targetId, state)) {
                openBuildingSheet(targetId, 'building');
                return;
              }
              switchTab('village');
              openBuildingSheet(targetId, 'building');
            }
          });

          // Detail-Sheet Schließen & Aktionen
          document.getElementById('btnCloseSheet').addEventListener('click', closeSheet);
          document.getElementById('detailBackdrop').addEventListener('click', (e) => {
            if (e.target.id === 'detailBackdrop') closeSheet();
          });

          document.getElementById('sheetBody').addEventListener('click', (e) => {
            const huntHeroBtn = e.target.closest('[data-hunt-toggle-hero]');
            if (huntHeroBtn) {
              toggleHuntDraftHero(huntHeroBtn.dataset.huntToggleHero);
              return;
            }
            const huntDeltaBtn = e.target.closest('[data-hunt-troop-delta]');
            if (huntDeltaBtn) {
              const [tKey, dStr] = huntDeltaBtn.dataset.huntTroopDelta.split('|');
              adjustHuntDraftTroop(tKey, Number(dStr));
              return;
            }
            const huntMaxBtn = e.target.closest('[data-hunt-troop-max]');
            if (huntMaxBtn) {
              setHuntDraftTroopMax(huntMaxBtn.dataset.huntTroopMax);
              return;
            }
            const huntFillBtn = e.target.closest('[data-hunt-fill-all]');
            if (huntFillBtn) {
              fillHuntDraftAllTroops();
              return;
            }
            const huntClearBtn = e.target.closest('[data-hunt-clear]');
            if (huntClearBtn) {
              clearHuntDraftTroops();
              return;
            }
            const huntLaunchBtn = e.target.closest('[data-hunt-launch]');
            if (huntLaunchBtn) {
              launchDinoHunt(huntLaunchBtn.dataset.huntLaunch);
              return;
            }
            const rallyStartDinoBtn = e.target.closest('[data-rally-start-dino]');
            if (rallyStartDinoBtn) {
              const dinoId = String(rallyStartDinoBtn.dataset.rallyStartDino || '');
              const def = getWorldDinoDef(dinoId);
              const dState = def ? getWorldDinoState(dinoId) : null;
              const sp = dState ? getDinoSpecies(dState.speciesId) : null;
              if (def && dState && sp && typeof hooks.onRequestStartRallyFromMap === 'function') {
                const dinoPos = getDinoPos(dinoId) || def;
                const coordX = Math.max(0, Math.min(1200, Math.round(dinoPos.coordX ?? (dinoPos.xPct / 100) * WORLD_GRID_COLS)));
                const coordY = Math.max(0, Math.min(1200, Math.round(dinoPos.coordY ?? (dinoPos.yPct / 100) * WORLD_GRID_ROWS)));
                const basePower = Math.max(250, Math.round(getDinoCombatPower(sp, dState.level) * 2.4));
                const lvl = Math.max(1, Math.floor(dState.level || 1));
                SoundFX.play('horn');
                closeSheet();
                hooks.onRequestStartRallyFromMap({
                  targetId: `map_${def.id}_lv${lvl}`,
                  targetName: `${sp.name} (Boss St. ${lvl})`,
                  type: lvl >= 20 ? 'titan' : 'dino_boss',
                  icon: sp.id || 'tyrannosaurus',
                  x: coordX,
                  y: coordY,
                  level: lvl,
                  power: basePower,
                  hpMax: basePower * 5,
                  hpCurrent: basePower * 5,
                  rewardResources: {
                    meat: Math.round(650 + lvl * 280),
                    wood: Math.round(450 + lvl * 210),
                    stone: Math.round(400 + lvl * 200),
                    fur: Math.round(280 + lvl * 130)
                  }
                });
              }
              return;
            }
            const gotoBestiaryBtn = e.target.closest('[data-goto-bestiary]');
            if (gotoBestiaryBtn) {
              SoundFX.play('tap');
              closeSheet();
              wildernessSubTab = 'bestiary';
              switchTab('wilderness');
              return;
            }
            const sapSpeedupBtn = e.target.closest('[data-sapphire-speedup]');
            if (sapSpeedupBtn) {
              const spec = String(sapSpeedupBtn.dataset.sapphireSpeedup || '');
              if (spec === 'build') {
                accelerateWithSapphires('build');
              } else if (spec === 'research') {
                accelerateWithSapphires('research');
              } else if (spec === 'heal') {
                accelerateWithSapphires('heal');
              } else if (spec.startsWith('train:')) {
                accelerateWithSapphires('train', spec.slice(6));
              }
              return;
            }
            const startTpBtn = e.target.closest('[data-start-teleport]');
            if (startTpBtn) {
              closeSheet();
              if (activeTab !== 'worldmap') switchTab('worldmap');
              enterTeleportGhostMode();
              return;
            }
            const enterVillageBtn = e.target.closest('[data-enter-village]');
            if (enterVillageBtn) {
              closeSheet();
              switchTab('village');
              return;
            }
            const gatherHeroBtn = e.target.closest('[data-gather-toggle-hero]');
            if (gatherHeroBtn) {
              toggleGatherDraftHero(gatherHeroBtn.dataset.gatherToggleHero);
              return;
            }
            const gatherDeltaBtn = e.target.closest('[data-gather-troop-delta]');
            if (gatherDeltaBtn) {
              const [tKey, dStr] = gatherDeltaBtn.dataset.gatherTroopDelta.split('|');
              adjustGatherDraftTroop(tKey, Number(dStr));
              return;
            }
            const gatherMaxBtn = e.target.closest('[data-gather-troop-max]');
            if (gatherMaxBtn) {
              setGatherDraftTroopMax(gatherMaxBtn.dataset.gatherTroopMax);
              return;
            }
            const gatherFillBtn = e.target.closest('[data-gather-fill-all]');
            if (gatherFillBtn) {
              fillGatherDraftAllTroops();
              return;
            }
            const gatherClearBtn = e.target.closest('[data-gather-clear]');
            if (gatherClearBtn) {
              clearGatherDraftTroops();
              return;
            }
            const wmSendBtn = e.target.closest('[data-wm-send]');
            if (wmSendBtn) {
              launchWorldMarch(wmSendBtn.dataset.wmSend);
              return;
            }
            const volHeroBtn = e.target.closest('[data-volcano-toggle-hero]');
            if (volHeroBtn) {
              toggleVolcanoDraftHero(volHeroBtn.dataset.volcanoToggleHero);
              return;
            }
            const volTroopDeltaBtn = e.target.closest('[data-volcano-troop-delta]');
            if (volTroopDeltaBtn) {
              const [tKey, dStr] = volTroopDeltaBtn.dataset.volcanoTroopDelta.split('|');
              adjustVolcanoDraftTroop(tKey, Number(dStr));
              return;
            }
            const volTroopMaxBtn = e.target.closest('[data-volcano-troop-max]');
            if (volTroopMaxBtn) {
              setVolcanoDraftTroopMax(volTroopMaxBtn.dataset.volcanoTroopMax);
              return;
            }
            const volFillBtn = e.target.closest('[data-volcano-fill-all]');
            if (volFillBtn) {
              fillVolcanoDraftAllTroops();
              return;
            }
            const volClearBtn = e.target.closest('[data-volcano-clear]');
            if (volClearBtn) {
              clearVolcanoDraftTroops();
              return;
            }
            const volLaunchBtn = e.target.closest('[data-volcano-launch]');
            if (volLaunchBtn) {
              launchVolcanoMarch();
              return;
            }
            const wmRecallBtn = e.target.closest('[data-wm-recall]');
            if (wmRecallBtn) {
              recallWorldMarch(wmRecallBtn.dataset.wmRecall);
              return;
            }
            const wsTabBtn = e.target.closest('[data-workshop-tab]');
            if (wsTabBtn && openSheet && openSheet.type === 'building' && openSheet.id === 'workshop') {
              SoundFX.play('tap');
              openSheet.subTab = wsTabBtn.dataset.workshopTab;
              renderSheet();
              return;
            }
            const caveTabBtn = e.target.closest('[data-cave-tab]');
            if (caveTabBtn && openSheet && openSheet.type === 'building' && openSheet.id === 'hero_cave') {
              SoundFX.play('tap');
              openSheet.subTab = caveTabBtn.dataset.caveTab;
              renderSheet();
              return;
            }
            const barracksTabBtn = e.target.closest('[data-barracks-tab]');
            if (barracksTabBtn && openSheet && openSheet.type === 'building') {
              SoundFX.play('tap');
              openSheet.subTab = barracksTabBtn.dataset.barracksTab;
              renderSheet();
              return;
            }
            const infTabBtn = e.target.closest('[data-infirmary-tab]');
            if (infTabBtn && openSheet && openSheet.type === 'building' && openSheet.id === 'infirmary') {
              SoundFX.play('tap');
              openSheet.subTab = infTabBtn.dataset.infirmaryTab;
              renderSheet();
              return;
            }
            const gyTabBtn = e.target.closest('[data-graveyard-tab]');
            if (gyTabBtn && openSheet && openSheet.type === 'building' && openSheet.id === 'graveyard') {
              SoundFX.play('tap');
              openSheet.subTab = gyTabBtn.dataset.graveyardTab;
              renderSheet();
              return;
            }
            const mktTabBtn = e.target.closest('[data-marketplace-tab]');
            if (mktTabBtn && openSheet && openSheet.type === 'building' && openSheet.id === 'marketplace') {
              SoundFX.play('tap');
              openSheet.subTab = mktTabBtn.dataset.marketplaceTab;
              renderSheet();
              return;
            }
            const whTabBtn = e.target.closest('[data-warehouse-tab]');
            if (whTabBtn && openSheet && openSheet.type === 'building' && openSheet.id === 'warehouse') {
              SoundFX.play('tap');
              openSheet.subTab = whTabBtn.dataset.warehouseTab;
              renderSheet();
              return;
            }
            const startHealBtn = e.target.closest('[data-start-heal]');
            if (startHealBtn) {
              startTroopHealing();
              return;
            }
            const freeHealBtn = e.target.closest('[data-free-heal]');
            if (freeHealBtn) {
              tryFreeFinishHealing();
              return;
            }
            const herbalHealBtn = e.target.closest('[data-herbal-heal]');
            if (herbalHealBtn) {
              applyHerbalMedicine(herbalHealBtn.dataset.herbalHeal);
              return;
            }
            const reviveFallenBtn = e.target.closest('[data-revive-fallen]');
            if (reviveFallenBtn) {
              reviveFallenTroops('auto');
              return;
            }
            const openTotemRitualBtn = e.target.closest('[data-open-totem-ritual]');
            if (openTotemRitualBtn) {
              SoundFX.play('tap');
              openShamanTotemSheet();
              return;
            }
            const totemDeltaBtn = e.target.closest('[data-totem-delta]');
            if (totemDeltaBtn) {
              const [tk, dStr] = totemDeltaBtn.dataset.totemDelta.split('|');
              SoundFX.play('tap');
              ShamanTotemSystem.adjustDraft(tk, Number(dStr || 0));
              renderSheet();
              return;
            }
            const totemMaxBtn = e.target.closest('[data-totem-max]');
            if (totemMaxBtn) {
              SoundFX.play('tap');
              ShamanTotemSystem.setDraftMax(totemMaxBtn.dataset.totemMax);
              renderSheet();
              return;
            }
            const totemAutoBtn = e.target.closest('[data-totem-auto]');
            if (totemAutoBtn) {
              SoundFX.play('tap');
              ShamanTotemSystem.initDraft(state);
              renderSheet();
              return;
            }
            const totemClearBtn = e.target.closest('[data-totem-clear]');
            if (totemClearBtn) {
              SoundFX.play('tap');
              ShamanTotemSystem.clearDraft();
              renderSheet();
              return;
            }
            const totemCastCustomBtn = e.target.closest('[data-totem-cast-custom]');
            if (totemCastCustomBtn) {
              ShamanTotemSystem.executeRevival({ mode: 'custom', selection: ShamanTotemSystem.getDraft() });
              return;
            }
            const totemCastAllBtn = e.target.closest('[data-totem-cast-all]');
            if (totemCastAllBtn) {
              ShamanTotemSystem.executeRevival({ mode: 'all' });
              return;
            }
            const claimMarketBtn = e.target.closest('[data-claim-market-stamina]');
            if (claimMarketBtn) {
              claimMarketStamina();
              return;
            }
            const freeBoneBtn = e.target.closest('[data-claim-free-bone]');
            if (freeBoneBtn) {
              claimFreeCaveBone();
              return;
            }
            const summonBtn = e.target.closest('[data-summon-banner]');
            if (summonBtn) {
              summonFromHeroCave(summonBtn.dataset.summonBanner, Number(summonBtn.dataset.summonCount || 1));
              return;
            }
            const clearSummonBtn = e.target.closest('[data-clear-summon]');
            if (clearSummonBtn) {
              lastSummonResults = [];
              renderSheet();
              return;
            }
            const switchBarracksBtn = e.target.closest('[data-switch-barracks]');
            if (switchBarracksBtn) {
              const targetTk = switchBarracksBtn.dataset.switchBarracks;
              if (targetTk && BUILDINGS[targetTk]) {
                SoundFX.play('tap');
                if (window.Village3D && activeTab === 'village') {
                  window.Village3D.centerOn(targetTk);
                }
                const targetLvl = state.buildings[targetTk] ? state.buildings[targetTk].level : 0;
                openBuildingSheet(targetTk, targetLvl > 0 ? 'train' : 'building');
              }
              return;
            }
            const trainPresetBtn = e.target.closest('[data-train-preset]');
            if (trainPresetBtn) {
              const targetTk = trainPresetBtn.dataset.trainTroopTarget;
              const preset = trainPresetBtn.dataset.trainPreset;
              if (targetTk && TROOP_DEFS[targetTk]) {
                const bLvl = state.buildings[targetTk] ? state.buildings[targetTk].level : 1;
                const base = getTroopBatchSize(targetTk, bLvl);
                const max = getTroopMaxBatchSize(targetTk, bLvl);
                let nextVal = base;
                if (preset === 'double') nextVal = Math.min(max, base * 2);
                else if (preset === 'affordable') nextVal = Math.max(1, getMaxAffordableTroopCount(targetTk, bLvl));
                else if (preset === 'max') nextVal = max;
                SoundFX.play('tap');
                setSelectedTrainingCount(targetTk, nextVal);
              }
              return;
            }
            const trainBtn = e.target.closest('[data-train-troop]');
            if (trainBtn) {
              startTroopTraining(trainBtn.dataset.trainTroop);
              return;
            }
            const upgFromTierBtn = e.target.closest('[data-upgrade-from-tier]');
            if (upgFromTierBtn) {
              const targetTk = upgFromTierBtn.dataset.upgradeTroopTarget;
              const fromTier = Number(upgFromTierBtn.dataset.upgradeFromTier || 1);
              if (targetTk && TROOP_DEFS[targetTk]) {
                SoundFX.play('tap');
                setSelectedUpgradeFromTier(targetTk, fromTier);
              }
              return;
            }
            const upgPresetBtn = e.target.closest('[data-upgrade-preset]');
            if (upgPresetBtn) {
              const targetTk = upgPresetBtn.dataset.upgradeTroopTarget;
              const preset = upgPresetBtn.dataset.upgradePreset;
              if (targetTk && TROOP_DEFS[targetTk]) {
                const bLvl = state.buildings[targetTk] ? state.buildings[targetTk].level : 1;
                const fromTier = getSelectedUpgradeFromTier(targetTk, bLvl);
                const maxUpg = Math.max(1, getMaxUpgradeSliderCount(targetTk, fromTier, bLvl));
                let nextVal = 1;
                if (preset === 'half') nextVal = Math.max(1, Math.ceil(maxUpg * 0.5));
                else if (preset === 'affordable') {
                  nextVal = Math.max(1, getMaxAffordableUpgradeCount(targetTk, fromTier, bLvl));
                } else if (preset === 'max') {
                  nextVal = maxUpg;
                }
                SoundFX.play('tap');
                setSelectedUpgradeCount(targetTk, nextVal);
              }
              return;
            }
            const upgTroopBtn = e.target.closest('[data-upgrade-troop]');
            if (upgTroopBtn) {
              startTroopUpgrade(upgTroopBtn.dataset.upgradeTroop);
              return;
            }
            const backTreeBtn = e.target.closest('[data-back-research-tree]');
            if (backTreeBtn) {
              SoundFX.play('tap');
              openBuildingSheet('workshop', 'tree');
              return;
            }
            const techCard = e.target.closest('[data-tech]');
            if (techCard) {
              SoundFX.play('tap');
              openResearchSheet(techCard.dataset.tech);
              return;
            }
            const modeBtn = e.target.closest('[data-set-fire-mode]');
            if (modeBtn) {
              setFireMode(modeBtn.dataset.setFireMode);
              return;
            }
            const workerBtn = e.target.closest('[data-worker-id]');
            if (workerBtn) {
              adjustWorker(workerBtn.dataset.workerId, Number(workerBtn.dataset.workerDelta));
              return;
            }
            const upBtn = e.target.closest('[data-upgrade-building]');
            if (upBtn) {
              startUpgrade(upBtn.dataset.upgradeBuilding);
              return;
            }
            const techBtn = e.target.closest('[data-start-tech]');
            if (techBtn) {
              startResearch(techBtn.dataset.startTech);
              return;
            }
            const jumpBtn = e.target.closest('[data-jump-building]');
            if (jumpBtn) {
              const targetId = jumpBtn.dataset.jumpBuilding;
              const subTab = jumpBtn.dataset.jumpSubtab || 'building';
              if (!BuildingRegistry.isVisibleInUI(targetId, state)) {
                openBuildingSheet(targetId, subTab);
                return;
              }
              SoundFX.play('tap');
              if (activeTab !== 'village') switchTab('village');
              if (window.Village3D) window.Village3D.centerOn(targetId);
              openBuildingSheet(targetId, subTab);
              return;
            }
            const actionBtn = e.target.closest('[data-action]');
            if (actionBtn) {
              const act = actionBtn.dataset.action;
              if (act === 'free-build') tryFreeFinishBuild();
              else if (act === 'free-research') tryFreeFinishResearch();
            }
          });

          // Live-Updates für Ausbildungs- & Aufwertungs-Schieberegler im Detail-Sheet
          document.getElementById('detailBackdrop').addEventListener('input', (e) => {
            const rangeEl = e.target.closest('[data-train-range]');
            if (rangeEl) {
              const tk = rangeEl.dataset.trainRange;
              setSelectedTrainingCount(tk, rangeEl.value, 'range');
              const bodyEl = document.getElementById('sheetBody');
              const inputEl = bodyEl?.querySelector(`[data-train-input="${tk}"]`);
              if (inputEl) inputEl.value = String(getSelectedTrainingCount(tk, state.buildings[tk]?.level || 1));
              return;
            }
            const inputEl = e.target.closest('[data-train-input]');
            if (inputEl) {
              const tk = inputEl.dataset.trainInput;
              if (inputEl.value === '') return;
              setSelectedTrainingCount(tk, inputEl.value, 'input');
              return;
            }
            const upgRangeEl = e.target.closest('[data-upgrade-range]');
            if (upgRangeEl) {
              const tk = upgRangeEl.dataset.upgradeRange;
              setSelectedUpgradeCount(tk, upgRangeEl.value, 'upgrade-range');
              const bodyEl = document.getElementById('sheetBody');
              const upgInputEl = bodyEl?.querySelector(`[data-upgrade-input="${tk}"]`);
              const bLvl = state.buildings[tk]?.level || 1;
              const fromTier = getSelectedUpgradeFromTier(tk, bLvl);
              if (upgInputEl) upgInputEl.value = String(getSelectedUpgradeCount(tk, fromTier, bLvl));
              return;
            }
            const upgInputEl = e.target.closest('[data-upgrade-input]');
            if (upgInputEl) {
              const tk = upgInputEl.dataset.upgradeInput;
              if (upgInputEl.value === '') return;
              setSelectedUpgradeCount(tk, upgInputEl.value, 'upgrade-input');
            }
          });

          document.getElementById('detailBackdrop').addEventListener('change', (e) => {
            const inputEl = e.target.closest('[data-train-input]');
            if (inputEl) {
              const tk = inputEl.dataset.trainInput;
              const bLvl = state.buildings[tk] ? state.buildings[tk].level : 1;
              const raw = inputEl.value === '' ? getTroopBatchSize(tk, bLvl) : inputEl.value;
              setSelectedTrainingCount(tk, raw);
              inputEl.value = String(getSelectedTrainingCount(tk, bLvl));
              return;
            }
            const upgInputEl = e.target.closest('[data-upgrade-input]');
            if (upgInputEl) {
              const tk = upgInputEl.dataset.upgradeInput;
              const bLvl = state.buildings[tk] ? state.buildings[tk].level : 1;
              const fromTier = getSelectedUpgradeFromTier(tk, bLvl);
              const raw = upgInputEl.value === '' ? 1 : upgInputEl.value;
              setSelectedUpgradeCount(tk, raw);
              upgInputEl.value = String(getSelectedUpgradeCount(tk, fromTier, bLvl));
            }
          });

          // Center Modal Events
          document.getElementById('centerModalBackdrop').addEventListener('click', async (e) => {
            if (e.target.closest('#btnProfileUploadAvatar')) {
              SoundFX.play('tap');
              document.getElementById('profileAvatarFileInput')?.click();
              return;
            }
            if (e.target.closest('#btnProfileResetAvatar')) {
              SoundFX.play('tap');
              saveStoredProfileAvatar(null);
              renderProfileHud();
              openProfileModal();
              showToast('Standard-Profilbild wiederhergestellt.', 'ok');
              return;
            }
            const heroAvatarBtn = e.target.closest('[data-profile-hero-avatar]');
            if (heroAvatarBtn) {
              const heroId = heroAvatarBtn.dataset.profileHeroAvatar;
              if (heroId && HERO_PORTRAIT_IMAGES[heroId]) {
                SoundFX.play('tap');
                saveStoredProfileAvatar({ type: 'hero', heroId });
                renderProfileHud();
                openProfileModal();
                showToast('Helden-Porträt als Profilbild gesetzt.', 'ok');
              }
              return;
            }
            if (e.target.closest('#btnClaimDailyLogin')) {
              claimDailyLoginReward();
              return;
            }
            const vipPreviewBtn = e.target.closest('[data-vip-preview]');
            if (vipPreviewBtn) {
              const targetLvl = Number(vipPreviewBtn.dataset.vipPreview || 1);
              SoundFX.play('tap');
              openVipModal(targetLvl);
              return;
            }
            if (e.target.closest('#btnOpenVipUpgradeModal')) {
              SoundFX.play('tap');
              openVipUpgradeModal();
              return;
            }
            if (e.target.closest('#btnBackToVipModal')) {
              SoundFX.play('tap');
              openVipModal(currentVipPreviewLevel);
              return;
            }
            if (e.target.closest('#btnVipDailyClaim')) {
              claimDailyVipPoints();
              return;
            }
            const vipTokenBtn = e.target.closest('[data-vip-use-token]');
            if (vipTokenBtn) {
              const useAll = vipTokenBtn.dataset.vipUseAll === '1';
              useVipTokenInModal(vipTokenBtn.dataset.vipUseToken, useAll, true);
              return;
            }
            const vipSapBtn = e.target.closest('[data-vip-buy-sap]');
            if (vipSapBtn) {
              const pts = Number(vipSapBtn.dataset.vipBuySap || 100);
              const cost = Number(vipSapBtn.dataset.vipSapCost || 50);
              buyVipPointsWithSapphires(pts, cost, true);
              return;
            }
            if (e.target.closest('#btnOpenDailyLogin')) {
              SoundFX.play('tap');
              openDailyLoginModal();
              return;
            }
            if (e.target.closest('#btnDailyLoginToBag')) {
              SoundFX.play('tap');
              const afterCb = pendingAfterDailyLoginClose;
              pendingAfterDailyLoginClose = null;
              closeCenterModal();
              switchTab('inventory');
              if (typeof afterCb === 'function') setTimeout(afterCb, 220);
              return;
            }
            if (
              e.target.id === 'centerModalBackdrop' ||
              e.target.id === 'btnCloseCenterModal' ||
              e.target.id === 'btnCancelReset' ||
              e.target.closest('#btnCloseDailyLogin')
            ) {
              const afterCb = pendingAfterDailyLoginClose;
              pendingAfterDailyLoginClose = null;
              closeCenterModal();
              if (typeof afterCb === 'function') {
                setTimeout(afterCb, 180);
              }
              return;
            }
            if (e.target.id === 'btnMpSaveTribeName') {
              const inp = document.getElementById('mpTribeNameInput');
              if (inp && window.DinoMultiplayer) {
                const updated = window.DinoMultiplayer.setTribeName(inp.value);
                SoundFX.play('tap');
                showToast(`Stammesname geändert zu „${updated}“.`, 'ok');
                renderWorldMap();
              }
              return;
            }
            if (e.target.id === 'btnMpGoogleSignIn') {
              if (!window.DinoMultiplayer) return;
              SoundFX.play('tap');
              const res = await window.DinoMultiplayer.signInWithGoogle();
              if (res.ok) {
                showToast('Google-Konto verknüpft! Spielstand wird in der Cloud gesichert.', 'ok');
                openSettingsModal();
              } else {
                showToast('Anmeldung abgebrochen oder fehlgeschlagen.', 'warn');
              }
              return;
            }
            if (e.target.id === 'btnMpForceCloudSave') {
              if (window.DinoMultiplayer) {
                window.DinoMultiplayer.saveToCloud(state, true);
                SoundFX.play('tap');
                showToast('Spielstand wurde in Cloud Firestore gesichert.', 'ok');
              }
              return;
            }
            if (e.target.id === 'btnMpSignOut') {
              if (window.DinoMultiplayer) {
                await window.DinoMultiplayer.signOut();
                SoundFX.play('tap');
                showToast('Abgemeldet. Du spielst im Gast-Modus weiter.', 'info');
                openSettingsModal();
              }
              return;
            }
            if (e.target.id === 'btnToggleSound') {
              state.soundEnabled = !state.soundEnabled;
              SoundFX.enabled = state.soundEnabled;
              saveState();
              openSettingsModal();
              return;
            }
            if (e.target.id === 'btnShowTitle') {
              closeCenterModal();
              document.getElementById('titleScreen')?.classList.remove('hidden');
              return;
            }
            if (e.target.id === 'btnConfirmResetAsk') {
              openResetConfirmModal();
              return;
            }
            if (e.target.id === 'btnExecuteReset') {
              localStorage.removeItem(STORAGE_KEY);
              state = createInitialState();
              state.started = true;
              worldCam.initialized = false;
              saveState();
              closeCenterModal();
              closeBattleModal();
              closeSheet();
              switchTab('village');
              showToast('Neuer Stamm am Großen Signalfeuer gegründet.', 'ok');
            }
          });

          // Live-Gefecht Banner Events
          document.getElementById('battleAlertBanner').addEventListener('click', (e) => {
            const openBtn = e.target.closest('[data-open-battle]');
            if (openBtn) {
              SoundFX.play('tap');
              openBattleReplayModal(openBtn.dataset.openBattle, { animate: true });
              return;
            }
            if (e.target.closest('[data-dismiss-battle-banner]')) {
              SoundFX.play('tap');
              hideBattleAlertBanner();
            }
          });

          // Kampf-Animation & Kampf-Log Modal Events
          document.getElementById('battleModalBackdrop').addEventListener('click', (e) => {
            if (e.target.id === 'battleModalBackdrop' || e.target.closest('[data-battle-close]')) {
              SoundFX.play('tap');
              closeBattleModal();
              return;
            }
            const speedBtn = e.target.closest('[data-battle-speed]');
            if (speedBtn) {
              SoundFX.play('tap');
              battleAnimState.speed = battleAnimState.speed === 1 ? 2 : 1;
              speedBtn.textContent = `${battleAnimState.speed}×`;
              return;
            }
            if (e.target.closest('[data-battle-skip]')) {
              const battle = getBattleLogById(battleAnimState.battleId);
              if (battle) {
                SoundFX.play('tap');
                finishBattlePresentation(battle, false);
              }
              return;
            }
            const replayBtn = e.target.closest('[data-battle-replay]');
            if (replayBtn) {
              SoundFX.play('tap');
              openBattleReplayModal(replayBtn.dataset.battleReplay, { animate: true });
              return;
            }
            if (e.target.closest('[data-battle-goto-log]')) {
              SoundFX.play('tap');
              closeBattleModal();
              heroSubTab = 'battles';
              switchTab('heroes');
            }
          });

          // Welt-Chat Events
          const chatFab = document.getElementById('btnWorldChatFab');
          if (chatFab) {
            chatFab.addEventListener('click', () => {
              SoundFX.play('tap');
              toggleWorldChatDrawer();
            });
          }
          const chatClose = document.getElementById('btnCloseWorldChat');
          if (chatClose) {
            chatClose.addEventListener('click', () => {
              SoundFX.play('tap');
              toggleWorldChatDrawer(false);
            });
          }
          const chatForm = document.getElementById('mpChatForm');
          if (chatForm) {
            chatForm.addEventListener('submit', async (e) => {
              e.preventDefault();
              const inp = document.getElementById('mpChatInput');
              if (!inp || !window.DinoMultiplayer) return;
              const text = inp.value.trim();
              if (!text) return;
              inp.value = '';
              const res = await window.DinoMultiplayer.sendChat(text, state.buildings.bonfire.level);
              if (!res.ok) {
                showToast(res.error || 'Nachricht konnte nicht gesendet werden.', 'err');
              }
            });
          }

          document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && battleAnimState.active) {
              closeBattleModal();
            } else if (e.key === 'Escape' && mpWorld.chatOpen) {
              toggleWorldChatDrawer(false);
            }
          });

          window.addEventListener('resize', () => {
            resizeCanvas();
            if (activeTab === 'worldmap') applyWorldCamera(worldCam.cx, worldCam.cy, worldCam.zoom);
          });
          window.addEventListener('beforeunload', saveState);
        }

        function bootstrapMultiplayer() {
          if (!window.DinoMultiplayer) return;
          window.DinoMultiplayer.init({
            onSessionChange: (session) => {
              mpWorld.session = session;
              mpWorld.onlinePlayers = session.onlinePlayers || 1;
              if (mpWorld.volcano) {
                reconcileVolcanoGarrisonWithServer(mpWorld.volcano);
              }
              renderWorldChatUI();
              renderProfileHud();
            },
            onWorldUpdate: ({ settlements, marches, nodeOccupants, dynamicSpawns, volcano, alliances, allianceNodes, onlinePlayers }) => {
              mpWorld.settlements = settlements || [];
              mpWorld.marches = marches || [];
              mpWorld.nodeOccupants = nodeOccupants || [];
              mpWorld.dynamicSpawns = dynamicSpawns || [];
              if (Array.isArray(alliances)) {
                mpWorld.alliances = alliances;
              }
              if (Array.isArray(allianceNodes)) {
                mpWorld.allianceNodes = allianceNodes;
              }
              if (volcano) {
                mpWorld.volcano = volcano;
                reconcileVolcanoGarrisonWithServer(volcano);
              }
              mpWorld.onlinePlayers = onlinePlayers || 1;
              applyRemoteDynamicSpawns(mpWorld.dynamicSpawns);
              if (activeTab === 'worldmap') {
                renderWorldMap();
              }
              if (openSheet && openSheet.type === 'worldNode') {
                renderWorldNodeSheet(openSheet.id);
              } else if (openSheet && openSheet.type === 'volcano') {
                renderVolcanoSheet();
              } else if (openSheet && openSheet.type === 'allianceNode') {
                renderAllianceNodeSheet(openSheet.id);
              } else if (openSheet && openSheet.type === 'allianceStructure') {
                renderAllianceStructureSheet(openSheet.subTab || 'hq', openSheet.id);
              }
              renderWorldChatUI();
            },
            onNodeContest: (contest, myUid) => {
              try {
                if (!contest || !myUid) return;
                if (contest.defenderUid !== myUid) return;
                const march = (state.worldMarches || []).find(
                  (m) => (m.kind || 'gather') === 'gather' && m.nodeId === contest.nodeId && (m.phase === 'gathering' || m.phase === 'occupying')
                );
                const info = getWorldNodeInfo(contest.nodeId);
                const nodeName = (march && march.targetName) || (info ? info.name : 'Sammelstelle');
                const resKey = (march && march.targetResource) || (info ? info.resource : 'wood');
                const cas = march ? applyPvpCasualtiesToMarch(march, contest.defenderLossRate || 0) : { lostTotal: 0, injuredTotal: 0, fallenTotal: 0 };
                const casNote = formatCasualtyNote(cas);

                if (contest.attackerWon) {
                  if (march) {
                    const now = Date.now();
                    const kept = Math.max(0, Number(contest.defenderCollectedBeforeEviction || 0));
                    const nState = getWorldNodeState(contest.nodeId);
                    if (nState && kept > 0) {
                      nState.remaining = Math.max(0, nState.remaining - kept);
                    }
                    march.carriedAmount = kept;
                    march.phase = 'marching_back';
                    march.startedAt = now;
                    march.phaseEndsAt = now + march.travelSec * 1000;
                  }
                  SoundFX.play('error');
                  showToast(
                    `⚔ Überfall auf „${nodeName}“! ${contest.attackerTribeName} hat deinen Trupp vertrieben${
                      march && march.carriedAmount > 0 ? ` (Rückzug mit ${march.carriedAmount} ${RESOURCE_LABELS[resKey]})` : ''
                    }.${casNote}`,
                    'err'
                  );
                } else {
                  SoundFX.play('complete');
                  showToast(
                    `🛡 Sammelstelle „${nodeName}“ gegen ${contest.attackerTribeName} erfolgreich verteidigt!${casNote}`,
                    'ok'
                  );
                }
                saveState();
                renderAll();
              } catch {
                // ignore non-fatal pvp event sync error
              }
            },
            onChatUpdate: (messages) => {
              const prevLen = mpWorld.chat.length;
              mpWorld.chat = messages || [];
              const newest = mpWorld.chat.length > 0 ? mpWorld.chat[mpWorld.chat.length - 1] : null;
              if (!mpWorld.chatOpen && newest && newest.messageId !== mpWorld.lastSeenChatId && prevLen > 0) {
                mpWorld.unreadChat += 1;
              }
              if (mpWorld.chatOpen && newest) {
                mpWorld.lastSeenChatId = newest.messageId;
              }
              renderWorldChatUI();
            },
            onTradeCompleted: (trade, myUid) => {
              try {
                if (!trade || trade.status !== 'completed' || !trade.fromConfirmed || !trade.toConfirmed) return;
                const validKeys = ['meat', 'wood', 'stone', 'fur'];
                const isSender = trade.fromUid === myUid;
                const isRecipient = trade.toUid === myUid;
                if (!isSender && !isRecipient) return;
                const giveRes = isSender ? trade.offerResource : trade.requestResource;
                const giveAmt = Math.max(1, Math.floor(Number(isSender ? trade.offerAmount : trade.requestAmount) || 0));
                const getRes = isSender ? trade.requestResource : trade.offerResource;
                const getAmt = Math.max(1, Math.floor(Number(isSender ? trade.requestAmount : trade.offerAmount) || 0));
                if (!validKeys.includes(giveRes) || !validKeys.includes(getRes) || giveRes === getRes) return;

                state.resources[giveRes] = Math.max(0, Number(state.resources[giveRes] || 0) - giveAmt);
                state.resources[getRes] = Number(state.resources[getRes] || 0) + getAmt;

                if (typeof SoundFX !== 'undefined' && typeof SoundFX.play === 'function') {
                  SoundFX.play('upgrade');
                }
                if (typeof saveState === 'function') saveState();
                if (typeof renderAll === 'function') renderAll();
                if (typeof emitSnapshot === 'function') emitSnapshot();

                const partnerName = isSender ? trade.toTribeName : trade.fromTribeName;
                const partnerUid = isSender ? trade.toUid : trade.fromUid;
                const giveLabel = RESOURCE_LABELS[giveRes] || giveRes;
                const getLabel = RESOURCE_LABELS[getRes] || getRes;
                if (typeof showToast === 'function') {
                  showToast(
                    `Handel mit ${partnerName} beidseitig bestätigt: -${giveAmt} ${giveLabel} → +${getAmt} ${getLabel}`,
                    'ok'
                  );
                }

                const partnerSettlement = (mpWorld.settlements || []).find((s) => s.uid === partnerUid);
                if (partnerSettlement && typeof broadcastNeighborCaravan === 'function') {
                  broadcastNeighborCaravan(partnerSettlement, `Handel: ${partnerName}`);
                }
                if (isSender && window.DinoMultiplayer) {
                  void window.DinoMultiplayer.sendChat(
                    `🤝 Handel mit ${partnerName} beidseitig bestätigt: ${giveAmt} ${giveLabel} ↔ ${getAmt} ${getLabel}.`,
                    state?.buildings?.bonfire?.level || 1
                  ).catch(() => {});
                }
              } catch {
                // ignore non-fatal trade settlement error
              }
            },
            onCloudStateLoaded: (cloudState, tribeName) => {
              if (cloudState && typeof cloudState === 'object' && cloudState.buildings) {
                try {
                  localStorage.setItem(STORAGE_KEY, JSON.stringify(cloudState));
                  const merged = loadState();
                  if (merged) {
                    state = merged;
                    renderAll();
                    showToast(`Cloud-Spielstand für „${tribeName}“ geladen!`, 'ok');
                  }
                } catch {
                  // ignore
                }
              }
            },
            getCurrentLocalState: () => state,
            getCurrentSettlementMeta: () => ({
              bonfireLevel: state.buildings.bonfire.level,
              power: computeVillagePowerMp(),
              tileX: state.homeTile.x,
              tileY: state.homeTile.y
            })
          });

          // Alle 60 Sekunden Siedlungsstatus (Stufe/Macht/Position) auf gemeinsamer Weltkarte synchronisieren (nur bei Änderungen an Firestore)
          setInterval(() => {
            if (!isShellMounted() || !window.DinoMultiplayer) return;
            window.DinoMultiplayer.syncSettlement({
              bonfireLevel: state.buildings.bonfire.level,
              power: computeVillagePowerMp(),
              tileX: state.homeTile.x,
              tileY: state.homeTile.y,
              autoAssignIfOccupied: true
            });
          }, 60000);
        }

        function bootstrapVillage3D() {
          const mount = document.getElementById('village3dMount');
          const nodes = document.getElementById('mapNodes');
          if (!mount || !nodes || !window.Village3D) return;
          window.Village3D.init(mount, nodes, {
            onSelectBuilding: (id) => {
              SoundFX.play('tap');
              openBuildingSheet(id);
            }
          });
          window.Village3D.setVisible(activeTab === 'village');
          renderVillageMap();
        }

        function bootstrapWorldMap3D() {
          const mount = document.getElementById('worldMap3dMount');
          if (!mount || !window.WorldMap3D) return;
          const ok = window.WorldMap3D.init(mount);
          if (!ok) return;
          window.WorldMap3D.setVisible(activeTab === 'worldmap');
          syncWorldMap3DEntities();
          if (activeTab === 'worldmap') {
            renderWorldMap();
          }
        }

        function init() {
          const loaded = loadState();
          let offlineReport = null;
          if (loaded) {
            offlineReport = runOfflineSimulation(loaded);
            const note = document.getElementById('titleSaveNote');
            if (note) note.textContent = `Gespeichertes Lager · Signalfeuer Stufe ${state.buildings.bonfire.level} · ${state.pop.total} Bewohner`;
            const startBtn = document.getElementById('btnStartGame');
            if (startBtn) startBtn.textContent = 'Lager fortsetzen';
          }

          bindEvents();
          bootstrapVillage3D();
          bootstrapWorldMap3D();
          window.addEventListener('village3d-ready', bootstrapVillage3D, { once: true });
          window.addEventListener('worldmap3d-ready', bootstrapWorldMap3D, { once: true });
          // Multiplayer-Bridge direkt oder nach Modul-Ladung initialisieren
          if (window.DinoMultiplayer) {
            bootstrapMultiplayer();
          } else {
            window.addEventListener('load', bootstrapMultiplayer, { once: true });
          }
          resizeCanvas();
          renderAll();
          requestAnimationFrame(animateParticles);

          // 1-Sekunden-Game-Loop
          setInterval(gameTick, 1000);

          // Beim ersten Spielstart des Tages automatisch das tägliche Login-Belohnungsfenster öffnen
          document.getElementById('btnStartGame')?.addEventListener('click', () => {
            setTimeout(() => {
              const pendingReport = offlineReport;
              offlineReport = null;
              if (canClaimDailyLogin()) {
                openDailyLoginModal({
                  onAfterClose: pendingReport ? () => showOfflineReport(pendingReport) : null
                });
              } else if (pendingReport) {
                showOfflineReport(pendingReport);
              }
            }, 220);
          });
        }

        
  // Starte das Spiel im gemounteten React-DOM
  init();

  function getTroopTrainingSnapshot() {
    const keys = ["slinger", "clubman", "dinorider"];
    const slots = {};
    let activeCount = 0;
    let totalPower = 0;
    const allTiers = ensureTroopTiers();
    for (const tk of keys) {
      const def = TROOP_DEFS[tk];
      const bLvl = state?.buildings?.[tk]?.level || 0;
      const ownedCount = Math.max(0, Math.floor(Number(state?.troops?.[tk] || 0)));
      const maxTier = getMaxUnlockedTroopTier(bLvl);
      const maxTierMeta = TROOP_TIER_MAP[maxTier] || TROOP_TIER_DEFS[0];
      const maxTierUnitPower = getTroopTierUnitPower(tk, maxTier);
      const baseBatch = getTroopBatchSize(tk, Math.max(1, bLvl));
      const maxBatch = getTroopMaxBatchSize(tk, Math.max(1, bLvl));
      const baseDurationSec = getTroopTrainingDurationSec(tk, baseBatch, Math.max(1, bLvl));
      const job = getActiveTraining(tk);
      if (job) activeCount += 1;

      const tkTiers = allTiers[tk] || {};
      const tierCounts = {};
      const tierPowers = {};
      let lowerTierTotal = 0;
      for (let t = 1; t <= 8; t++) {
        const c = Math.max(0, Math.floor(Number(tkTiers[t] || 0)));
        tierCounts[t] = c;
        tierPowers[t] = getTroopTierUnitPower(tk, t);
        if (t < maxTier) lowerTierTotal += c;
      }

      const typePower = getTroopTotalPowerForType(tk);
      totalPower += typePower;

      const upgradeFromTier = getSelectedUpgradeFromTier(tk, Math.max(1, bLvl));
      const upgradeAvailable = maxTier >= 2 ? Math.max(0, Math.floor(Number(tkTiers[upgradeFromTier] || 0))) : 0;
      const upgradeMaxSlider = maxTier >= 2 ? getMaxUpgradeSliderCount(tk, upgradeFromTier, bLvl) : 0;
      const upgradeBatchLimit = getTroopUpgradeBatchLimit(tk, Math.max(1, bLvl));

      slots[tk] = {
        troopType: tk,
        name: def?.name || tk,
        role: def?.role || "",
        buildingLevel: bLvl,
        ownedCount,
        powerPerUnit: maxTierUnitPower,
        totalTypePower: typePower,
        maxTier,
        maxTierTitle: maxTierMeta.title,
        maxTierShortName: maxTierMeta.shortName,
        tierCounts,
        tierPowers,
        lowerTierTotal,
        upgradeFromTier,
        upgradeAvailable,
        upgradeMaxSlider,
        upgradeBatchLimit,
        baseBatch,
        maxBatch,
        baseDurationSec,
        baseCost: getTroopTrainingCost(tk, baseBatch, Math.max(1, bLvl)),
        activeJob: job
          ? {
              count: Number(job.count || 0),
              mode: job.mode === "upgrade" ? "upgrade" : "train",
              fromTier: typeof job.fromTier === "number" ? job.fromTier : undefined,
              toTier: typeof job.toTier === "number" ? job.toTier : maxTier,
              startedAt: Number(job.startedAt || 0),
              endsAt: Number(job.endsAt || 0)
            }
          : null
      };
    }
    return { activeCount, totalPower, slots };
  }

  // Synchronisiere aktuelle Kerndaten (Signalfeuer-Stufe, Macht, Tab, Ressourcen, Glut, Heimat-Kachel) regelmäßig mit React-Komponenten
  function emitSnapshot() {
    notifyReact({
      bonfireLevel: state?.buildings?.bonfire?.level || 1,
      power: typeof computeVillagePowerMp === "function" ? computeVillagePowerMp() : 100,
      activeTab: typeof activeTab === "string" ? activeTab : "village",
      started: Boolean(state?.started),
      ember: Math.round(Number(state?.ember || 0)),
      sapphires: getSapphireBalance(),
      resources: {
        meat: Math.floor(Number(state?.resources?.meat || 0)),
        wood: Math.floor(Number(state?.resources?.wood || 0)),
        stone: Math.floor(Number(state?.resources?.stone || 0)),
        fur: Math.floor(Number(state?.resources?.fur || 0))
      },
      homeTile: {
        x: typeof state?.homeTile?.x === "number" ? state.homeTile.x : DEFAULT_HOME_TILE.x,
        y: typeof state?.homeTile?.y === "number" ? state.homeTile.y : DEFAULT_HOME_TILE.y
      },
      volcanoMobilization:
        typeof getVolcanoMobilizationSnapshot === "function" ? getVolcanoMobilizationSnapshot() : undefined,
      troopTraining: getTroopTrainingSnapshot()
    });
  }
  emitSnapshot();
  setInterval(emitSnapshot, 1000);

  const broadcastNeighborCaravan = (target, label) => {
    try {
      if (!window.DinoMultiplayer || !target) return;
      const homeX = typeof state?.homeTile?.x === "number" ? state.homeTile.x : DEFAULT_HOME_TILE.x;
      const homeY = typeof state?.homeTile?.y === "number" ? state.homeTile.y : DEFAULT_HOME_TILE.y;
      const fromX = ((homeX + 1) / WORLD_GRID_COLS) * 100;
      const fromY = ((homeY + 1) / WORLD_GRID_ROWS) * 100;
      const toX = ((Number(target.tileX) + 1) / WORLD_GRID_COLS) * 100;
      const toY = ((Number(target.tileY) + 1) / WORLD_GRID_ROWS) * 100;
      const marchId = `ally_${Date.now()}_${Math.floor(Math.random() * 9999)}`;
      void window.DinoMultiplayer.broadcastMarch({
        marchId,
        kind: "gather",
        fromX,
        fromY,
        toX,
        toY,
        targetLabel: label,
        durationMs: 12000
      });
      setTimeout(() => {
        if (window.DinoMultiplayer) {
          void window.DinoMultiplayer.completeMarch(marchId);
        }
      }, 12500);
    } catch {
      // ignore non-fatal multiplayer caravan broadcast error
    }
  };

  runtimeHandle = {
    jumpToWorldTile(tileX, tileY) {
      try {
        const clampedX = Math.max(0, Math.min(WORLD_GRID_COLS - 1, Math.round(Number(tileX) || 0)));
        const clampedY = Math.max(0, Math.min(WORLD_GRID_ROWS - 1, Math.round(Number(tileY) || 0)));
        if (typeof switchTab === "function") switchTab("worldmap");
        const xPct = ((clampedX + 1) / WORLD_GRID_COLS) * 100;
        const yPct = ((clampedY + 1) / WORLD_GRID_ROWS) * 100;
        setTimeout(() => {
          if (typeof centerWorldMapOn === "function") {
            centerWorldMapOn(xPct, yPct, { minZoom: 6, animate: true });
          }
          if (window.WorldMap3D && typeof window.WorldMap3D.focusCoordinates === "function") {
            window.WorldMap3D.focusCoordinates(clampedX + 1, clampedY + 1);
          }
        }, 60);
      } catch {
        // ignore
      }
    },
    startAlliancePlacement(kind) {
      try {
        if (typeof closeSheet === "function") closeSheet();
        if (typeof switchTab === "function") switchTab("worldmap");
        setTimeout(() => {
          if (typeof enterAlliancePlacementMode === "function") {
            enterAlliancePlacementMode(kind === "totem" ? "totem" : "hq");
          }
        }, 70);
      } catch {
        // ignore
      }
    },
    focusVolcano() {
      try {
        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play("tap");
        }
        if (typeof switchTab === "function") switchTab("worldmap");
        if (typeof centerWorldMapOn === "function") {
          setTimeout(() => centerWorldMapOn(VOLCANO_POS.xPct, VOLCANO_POS.yPct, { minZoom: 6, animate: true }), 60);
        }
      } catch {
        // ignore
      }
    },
    openVolcano() {
      try {
        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play("tap");
        }
        if (typeof switchTab === "function") switchTab("worldmap");
        if (typeof centerWorldMapOn === "function") {
          setTimeout(() => centerWorldMapOn(VOLCANO_POS.xPct, VOLCANO_POS.yPct, { minZoom: 6, animate: true }), 60);
        }
        if (typeof openVolcanoSheet === "function") {
          setTimeout(() => openVolcanoSheet(), 90);
        }
      } catch {
        // ignore
      }
    },
    adjustVolcanoMobilizationTroop(troopType, delta) {
      try {
        if (typeof getActiveMarchForVolcano === "function" && getActiveMarchForVolcano()) return;
        if (typeof adjustVolcanoDraftTroop === "function") {
          adjustVolcanoDraftTroop(troopType, Number(delta || 0));
        }
      } catch {
        // ignore
      }
    },
    fillAllVolcanoMobilization() {
      try {
        if (typeof getActiveMarchForVolcano === "function" && getActiveMarchForVolcano()) return;
        if (typeof fillVolcanoDraftAllTroops === "function") {
          fillVolcanoDraftAllTroops();
        }
      } catch {
        // ignore
      }
    },
    clearVolcanoMobilization() {
      try {
        if (typeof getActiveMarchForVolcano === "function" && getActiveMarchForVolcano()) return;
        if (typeof clearVolcanoDraftTroops === "function") {
          clearVolcanoDraftTroops();
        }
      } catch {
        // ignore
      }
    },
    upgradeTroops(troopType, fromTier, count) {
      try {
        if (!TROOP_DEFS[troopType]) {
          return { ok: false, started: [], message: "Unbekannter Soldatentyp." };
        }
        const res = startTroopUpgrade(troopType, fromTier, count);
        emitSnapshot();
        return {
          ok: Boolean(res?.ok),
          started: res?.ok
            ? [{ troopType, name: TROOP_DEFS[troopType].name, count: res.count || count }]
            : [],
          message: res?.message || "Aufwertung abgeschlossen."
        };
      } catch {
        return { ok: false, started: [], message: "Soldaten konnten nicht aufgewertet werden." };
      }
    },
    trainMultipleTroops(orders) {
      try {
        if (!orders || typeof orders !== "object") {
          return { ok: false, started: [], message: "Keine Truppen ausgewählt." };
        }
        const slots = ensureActiveTrainings();
        const validKeys = ["slinger", "clubman", "dinorider"];
        const queue = [];
        const totalCost = { meat: 0, wood: 0, stone: 0, fur: 0 };

        for (const tk of validKeys) {
          const rawQty = Number(orders[tk] || 0);
          if (!Number.isFinite(rawQty) || rawQty <= 0) continue;
          const def = TROOP_DEFS[tk];
          const bLvl = state?.buildings?.[tk]?.level || 0;
          if (!def || bLvl <= 0) continue;
          if (slots[tk]) continue;
          const maxBatch = getTroopMaxBatchSize(tk, bLvl);
          const count = Math.max(1, Math.min(maxBatch, Math.floor(rawQty)));
          const cost = getTroopTrainingCost(tk, count, bLvl);
          const dur = getTroopTrainingDurationSec(tk, count, bLvl);
          const toTier = getMaxUnlockedTroopTier(bLvl);
          for (const [res, amt] of Object.entries(cost)) {
            totalCost[res] = (totalCost[res] || 0) + amt;
          }
          queue.push({ troopType: tk, def, count, dur, toTier });
        }

        if (queue.length === 0) {
          if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
            SoundFX.play("error");
          }
          return {
            ok: false,
            started: [],
            message: "Keine bereiten Kasernen ausgewählt (gebaut & frei)."
          };
        }

        if (!canAfford(totalCost)) {
          if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
            SoundFX.play("error");
          }
          const msg = "Nicht genügend Ressourcen für die kombinierte Ausbildung.";
          if (typeof showToast === "function") showToast(msg, "err");
          return { ok: false, started: [], message: msg };
        }

        payCost(totalCost);
        const now = Date.now();
        const started = [];
        for (const item of queue) {
          trainingAmountDraft[item.troopType] = item.count;
          slots[item.troopType] = {
            troopType: item.troopType,
            count: item.count,
            mode: "train",
            toTier: item.toTier,
            startedAt: now,
            endsAt: now + item.dur * 1000
          };
          started.push({
            troopType: item.troopType,
            name: `${item.def.name} (St. ${item.toTier})`,
            count: item.count
          });
        }

        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play("build");
        }
        const summary = started.map((s) => `${s.count}× ${s.name}`).join(" · ");
        const msg = `Ausbildung gestartet: ${summary}`;
        if (typeof showToast === "function") showToast(msg, "ok");
        if (typeof pushVillageNotice === "function") {
          pushVillageNotice({
            key: `train-batch-${started.map((s) => s.troopType).join("-")}`,
            kind: "train",
            title: started.length > 1 ? `Ausbildung (${started.length} Kasernen)` : "Ausbildung gestartet",
            detail: summary,
            pct: 5
          });
        }
        if (typeof saveState === "function") saveState();
        if (typeof renderAll === "function") renderAll();
        emitSnapshot();
        return { ok: true, started, message: msg };
      } catch {
        return { ok: false, started: [], message: "Ausbildung konnte nicht gestartet werden." };
      }
    },
    accelerateWithSapphires(kind, targetId) {
      try {
        return accelerateWithSapphires(kind, targetId);
      } catch {
        return false;
      }
    },
    openBarracksBuilding(troopType) {
      try {
        if (!BUILDINGS[troopType]) return;
        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play("tap");
        }
        if (typeof switchTab === "function" && activeTab !== "village") {
          switchTab("village");
        }
        if (window.Village3D) {
          window.Village3D.centerOn(troopType);
        }
        const lvl = state?.buildings?.[troopType]?.level || 0;
        if (typeof openBuildingSheet === "function") {
          openBuildingSheet(troopType, lvl > 0 ? "train" : "building");
        }
      } catch {
        // ignore
      }
    },
    visitSettlement(target) {
      try {
        if (!target) return;
        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play("tap");
        }
        if (typeof switchTab === "function") switchTab("worldmap");
        if (typeof renderWorldMap === "function") renderWorldMap();
        const xPct = ((Number(target.tileX) + 1) / WORLD_GRID_COLS) * 100;
        const yPct = ((Number(target.tileY) + 1) / WORLD_GRID_ROWS) * 100;
        setTimeout(() => {
          if (typeof centerWorldMapOn === "function") {
            centerWorldMapOn(xPct, yPct, { minZoom: 6, animate: true });
          }
          const marker = document.querySelector(
            `.wm-node.other-settlement[data-wm-player="${CSS.escape(String(target.uid || ""))}"]`
          );
          if (marker) {
            marker.classList.remove("is-visited-pulse");
            void marker.offsetWidth;
            marker.classList.add("is-visited-pulse");
            setTimeout(() => marker.classList.remove("is-visited-pulse"), 2600);
          }
          if (typeof showToast === "function") {
            showToast(
              `Besuche ${target.tribeName} · Signalfeuer St. ${target.bonfireLevel} · Macht ${target.power} · Grid [${target.tileX}, ${target.tileY}]`,
              "info"
            );
          }
        }, 70);
      } catch {
        // ignore
      }
    },
    tradeResourcesWithNeighbor(req) {
      try {
        const validKeys = ["meat", "wood", "stone", "fur"];
        if (
          !req ||
          !req.target ||
          !validKeys.includes(req.offerResource) ||
          !validKeys.includes(req.requestResource) ||
          req.offerResource === req.requestResource
        ) {
          return { ok: false, message: "Ungültige Handelsauswahl." };
        }
        const offerAmt = Math.max(1, Math.floor(Number(req.offerAmount || 0)));
        const reqAmt = Math.max(1, Math.floor(Number(req.requestAmount || 0)));
        const currentStock = Math.floor(Number(state?.resources?.[req.offerResource] || 0));
        if (currentStock < offerAmt) {
          return {
            ok: false,
            message: `Zu wenig ${RESOURCE_LABELS[req.offerResource]} (${currentStock}/${offerAmt}).`
          };
        }

        state.resources[req.offerResource] = Math.max(0, state.resources[req.offerResource] - offerAmt);
        state.resources[req.requestResource] = (state.resources[req.requestResource] || 0) + reqAmt;

        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play("upgrade");
        }
        if (typeof saveState === "function") saveState();
        if (typeof renderAll === "function") renderAll();
        emitSnapshot();

        const offerLabel = RESOURCE_LABELS[req.offerResource] || req.offerResource;
        const reqLabel = RESOURCE_LABELS[req.requestResource] || req.requestResource;
        const msg = `Handel mit ${req.target.tribeName}: -${offerAmt} ${offerLabel} → +${reqAmt} ${reqLabel}`;
        if (typeof showToast === "function") showToast(msg, "ok");

        broadcastNeighborCaravan(req.target, `Handel: ${req.target.tribeName}`);
        if (window.DinoMultiplayer) {
          void window.DinoMultiplayer.sendChat(
            `🤝 Karawane an ${req.target.tribeName}: ${offerAmt} ${offerLabel} gegen ${reqAmt} ${reqLabel} getauscht.`,
            state?.buildings?.bonfire?.level || 1
          ).catch(() => {});
        }
        return { ok: true, message: msg };
      } catch {
        return { ok: false, message: "Handel konnte nicht abgeschlossen werden." };
      }
    },
    supportNeighborBonfire(target) {
      try {
        if (!target) return { ok: false, message: "Kein Zielstamm gewählt." };
        const woodCost = 20;
        const currentWood = Math.floor(Number(state?.resources?.wood || 0));
        if (currentWood < woodCost) {
          return {
            ok: false,
            message: `Benötigt ${woodCost} Holz für Signalfeuer-Unterstützung (vorhanden: ${currentWood}).`
          };
        }

        state.resources.wood = Math.max(0, state.resources.wood - woodCost);
        state.ember = Math.min(100, Number(state.ember || 0) + 8);
        state.morale = Math.min(100, Number(state.morale || 100) + 3);

        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play("upgrade");
        }
        if (typeof saveState === "function") saveState();
        if (typeof renderAll === "function") renderAll();
        emitSnapshot();

        const msg = `Signalfeuer von ${target.tribeName} mit ${woodCost} Holz unterstützt (+8% eigene Glut, +3 Moral).`;
        if (typeof showToast === "function") showToast(msg, "ok");

        broadcastNeighborCaravan(target, `Feuerhilfe: ${target.tribeName}`);
        if (window.DinoMultiplayer) {
          void window.DinoMultiplayer.sendChat(
            `🔥 Unterstützt das Signalfeuer von ${target.tribeName} mit ${woodCost} Feuerholz!`,
            state?.buildings?.bonfire?.level || 1
          ).catch(() => {});
        }
        return { ok: true, message: msg };
      } catch {
        return { ok: false, message: "Signalfeuer-Unterstützung fehlgeschlagen." };
      }
    },
    getBuildingRegistry() {
      return BuildingRegistry;
    },
    getShamanTotemSystem() {
      return ShamanTotemSystem;
    },
    spendResources(cost) {
      try {
        if (!spendResourceStock(state?.resources, cost)) return false;
        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play("upgrade");
        }
        if (typeof saveState === "function") saveState();
        if (typeof renderAll === "function") renderAll();
        emitSnapshot();
        return true;
      } catch {
        return false;
      }
    },
    refundResources(refund) {
      try {
        if (!refundResourceStock(state?.resources, refund)) return;
        if (typeof saveState === "function") saveState();
        if (typeof renderAll === "function") renderAll();
        emitSnapshot();
      } catch {
        // ignore refund failure
      }
    },
    getRallyTroopSnapshot() {
      const availSlinger = getAvailableTroopCount("slinger");
      const availClubman = getAvailableTroopCount("clubman");
      const availRider = getAvailableTroopCount("dinorider");
      const map = state?.inRallyTroops && typeof state.inRallyTroops === "object" ? state.inRallyTroops : {};
      let inSlinger = 0;
      let inClubman = 0;
      let inRider = 0;
      for (const entry of Object.values(map)) {
        if (!entry || typeof entry !== "object") continue;
        inSlinger += Math.max(0, Math.floor(Number(entry.slinger || 0)));
        inClubman += Math.max(0, Math.floor(Number(entry.clubman || 0)));
        inRider += Math.max(0, Math.floor(Number(entry.dinorider || 0)));
      }
      const vipPowerPct = typeof getVipBonuses === "function" ? Number(getVipBonuses().troopPowerPct || 0) : 0;
      const calcUnitPower = (tk, fallback) => {
        const owned = Math.max(0, Math.floor(Number(state?.troops?.[tk] || 0)));
        if (owned > 0 && typeof getTroopTotalPowerForType === "function") {
          const total = getTroopTotalPowerForType(tk);
          const raw = total / (1 + vipPowerPct / 100);
          return Math.max(1, Math.round(raw / owned));
        }
        return Number(TROOP_DEFS?.[tk]?.powerPerUnit || fallback);
      };
      return {
        available: { slinger: availSlinger, rider: availRider, clubber: availClubman },
        inRally: { slinger: inSlinger, rider: inRider, clubber: inClubman },
        unitPower: {
          slinger: calcUnitPower("slinger", 10),
          rider: calcUnitPower("dinorider", 22),
          clubber: calcUnitPower("clubman", 12)
        },
        vipPowerPct,
        infirmaryLevel: Number(state?.buildings?.infirmary?.level || 0),
        graveyardLevel: Number(state?.buildings?.graveyard?.level || 0)
      };
    },
    reserveTroopsForRally(rallyId, rallyTroops) {
      try {
        if (!rallyId || !rallyTroops || !state?.troops) {
          return { ok: false, message: "Spielzustand nicht bereit." };
        }
        const reqSlinger = Math.max(0, Math.floor(Number(rallyTroops.slinger || 0)));
        const reqRider = Math.max(0, Math.floor(Number(rallyTroops.rider || 0)));
        const reqClubber = Math.max(0, Math.floor(Number(rallyTroops.clubber || 0)));
        if (reqSlinger + reqRider + reqClubber <= 0) {
          return { ok: false, message: "Mindestens 1 Einheit auswählen." };
        }
        if (
          reqSlinger > getAvailableTroopCount("slinger") ||
          reqRider > getAvailableTroopCount("dinorider") ||
          reqClubber > getAvailableTroopCount("clubman")
        ) {
          return { ok: false, message: "Nicht genügend freie Truppen verfügbar." };
        }
        state.troops.slinger = Math.max(0, Number(state.troops.slinger || 0) - reqSlinger);
        state.troops.dinorider = Math.max(0, Number(state.troops.dinorider || 0) - reqRider);
        state.troops.clubman = Math.max(0, Number(state.troops.clubman || 0) - reqClubber);
        if (typeof ensureTroopTiers === "function") ensureTroopTiers();
        if (!state.inRallyTroops || typeof state.inRallyTroops !== "object") {
          state.inRallyTroops = {};
        }
        state.inRallyTroops[rallyId] = {
          slinger: reqSlinger,
          dinorider: reqRider,
          clubman: reqClubber
        };
        if (typeof saveState === "function") saveState();
        if (window.DinoMultiplayer) {
          window.DinoMultiplayer.saveToCloud(state, true);
        }
        if (typeof renderAll === "function") renderAll();
        emitSnapshot();
        return { ok: true };
      } catch {
        return { ok: false, message: "Truppen konnten nicht für die Rally reserviert werden." };
      }
    },
    rollbackRallyReservation(rallyId) {
      try {
        if (!rallyId || !state?.inRallyTroops || !state.inRallyTroops[rallyId]) return;
        const entry = state.inRallyTroops[rallyId];
        if (!state.troops) state.troops = { slinger: 0, clubman: 0, dinorider: 0 };
        state.troops.slinger = Number(state.troops.slinger || 0) + Math.max(0, Math.floor(Number(entry.slinger || 0)));
        state.troops.dinorider = Number(state.troops.dinorider || 0) + Math.max(0, Math.floor(Number(entry.dinorider || 0)));
        state.troops.clubman = Number(state.troops.clubman || 0) + Math.max(0, Math.floor(Number(entry.clubman || 0)));
        delete state.inRallyTroops[rallyId];
        if (typeof ensureTroopTiers === "function") ensureTroopTiers();
        if (typeof saveState === "function") saveState();
        if (typeof renderAll === "function") renderAll();
        emitSnapshot();
      } catch {
        // ignore rollback failure
      }
    },
    applyRallyReturn(rallyId, outcome, targetName) {
      try {
        if (!rallyId || !outcome) return false;
        if (!state.troops) state.troops = { slinger: 0, clubman: 0, dinorider: 0 };
        if (!state.injuredTroops) state.injuredTroops = { slinger: 0, clubman: 0, dinorider: 0 };
        if (!state.fallenTroops) state.fallenTroops = { slinger: 0, clubman: 0, dinorider: 0 };
        if (!state.resources) state.resources = { meat: 0, wood: 0, stone: 0, fur: 0 };

        const surv = outcome.surviving || {};
        const wound = outcome.wounded || {};
        const dead = outcome.dead || {};
        const loot = outcome.loot || {};

        // 1. Überlebende zurück in aktive Truppen
        const sSurv = Math.max(0, Math.floor(Number(surv.slinger || 0)));
        const rSurv = Math.max(0, Math.floor(Number(surv.rider || 0)));
        const cSurv = Math.max(0, Math.floor(Number(surv.clubber || 0)));
        state.troops.slinger = Number(state.troops.slinger || 0) + sSurv;
        state.troops.dinorider = Number(state.troops.dinorider || 0) + rSurv;
        state.troops.clubman = Number(state.troops.clubman || 0) + cSurv;

        // 2. Verwundete (70%) direkt ins Krankenzelt
        const sWound = Math.max(0, Math.floor(Number(wound.slinger || 0)));
        const rWound = Math.max(0, Math.floor(Number(wound.rider || 0)));
        const cWound = Math.max(0, Math.floor(Number(wound.clubber || 0)));
        state.injuredTroops.slinger = Number(state.injuredTroops.slinger || 0) + sWound;
        state.injuredTroops.dinorider = Number(state.injuredTroops.dinorider || 0) + rWound;
        state.injuredTroops.clubman = Number(state.injuredTroops.clubman || 0) + cWound;

        // 3. Gefallene (30%) direkt in die Friedhof-Statistik
        const sDead = Math.max(0, Math.floor(Number(dead.slinger || 0)));
        const rDead = Math.max(0, Math.floor(Number(dead.rider || 0)));
        const cDead = Math.max(0, Math.floor(Number(dead.clubber || 0)));
        state.fallenTroops.slinger = Number(state.fallenTroops.slinger || 0) + sDead;
        state.fallenTroops.dinorider = Number(state.fallenTroops.dinorider || 0) + rDead;
        state.fallenTroops.clubman = Number(state.fallenTroops.clubman || 0) + cDead;

        // 4. Beute aufs Ressourcenkonto buchen
        let totalLoot = 0;
        for (const rk of ["meat", "wood", "stone", "fur"]) {
          const amt = Math.max(0, Math.floor(Number(loot[rk] || 0)));
          if (amt > 0) {
            state.resources[rk] = Number(state.resources[rk] || 0) + amt;
            totalLoot += amt;
          }
        }

        // 5. Rally-Bindung freigeben & genau 1x speichern (lokal + Cloud)
        if (state.inRallyTroops && typeof state.inRallyTroops === "object") {
          delete state.inRallyTroops[rallyId];
        }
        if (typeof ensureTroopTiers === "function") ensureTroopTiers();
        if (typeof saveState === "function") saveState();
        if (window.DinoMultiplayer) {
          window.DinoMultiplayer.saveToCloud(state, true);
        }
        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play(totalLoot > 0 ? "complete" : "tap");
        }
        if (typeof showToast === "function") {
          const totalWound = sWound + rWound + cWound;
          const totalSurv = sSurv + rSurv + cSurv;
          showToast(
            `Rally-Rückkehr (${targetName || "Ziel"}): ${totalSurv} zurück, ${totalWound} im Krankenzelt${totalLoot > 0 ? `, +${totalLoot} Beute` : ""}.`,
            "ok"
          );
        }
        if (typeof renderAll === "function") renderAll();
        emitSnapshot();
        return true;
      } catch {
        return false;
      }
    },
    dispatchSettlementAction(action, target, troops) {
      try {
        if (!target || !target.uid) {
          return { ok: false, message: "Kein gültiges Siedlungsziel ausgewählt." };
        }
        const kindAction = action === "reinforce" ? "reinforce" : action === "scout" ? "scout" : "attack";
        const sCnt = Math.max(0, Math.floor(Number(troops?.slinger || 0)));
        const rCnt = Math.max(0, Math.floor(Number(troops?.rider || 0)));
        const cCnt = Math.max(0, Math.floor(Number(troops?.clubber || 0)));
        const totalUnits = sCnt + rCnt + cCnt;

        if (kindAction !== "scout") {
          if (totalUnits <= 0) {
            return { ok: false, message: "Bitte wähle mindestens 1 Einheit aus." };
          }
          const availS = typeof getAvailableTroopCount === "function" ? getAvailableTroopCount("slinger") : 0;
          const availR = typeof getAvailableTroopCount === "function" ? getAvailableTroopCount("dinorider") : 0;
          const availC = typeof getAvailableTroopCount === "function" ? getAvailableTroopCount("clubman") : 0;
          if (sCnt > availS || rCnt > availR || cCnt > availC) {
            return { ok: false, message: "Nicht genügend freie Truppen in der Siedlung verfügbar." };
          }
        }

        const homePos = getHomePos();
        const travelSec = calcSettlementActionTravelSec({ target, homePos, action: kindAction });
        const durationMs = Math.max(4000, travelSec * 1000);
        const fromX = homePos.xPct;
        const fromY = homePos.yPct;
        const toX = ((Number(target.tileX) + 1) / WORLD_GRID_COLS) * 100;
        const toY = ((Number(target.tileY) + 1) / WORLD_GRID_ROWS) * 100;
        const marchId = `${kindAction}_${Date.now()}_${Math.floor(Math.random() * 9999)}`;
        const labelPrefix =
          kindAction === "scout"
            ? "Späher"
            : kindAction === "reinforce"
            ? "Verstärkung"
            : "Angriff";
        const targetLabel = `${labelPrefix}: ${target.playerName}`.slice(0, 64);

        if (window.DinoMultiplayer && typeof window.DinoMultiplayer.broadcastMarch === "function") {
          void window.DinoMultiplayer.broadcastMarch({
            marchId,
            kind: kindAction === "attack" ? "hunt" : "gather",
            fromX,
            fromY,
            toX,
            toY,
            targetLabel,
            durationMs
          });
          setTimeout(() => {
            if (window.DinoMultiplayer && typeof window.DinoMultiplayer.completeMarch === "function") {
              void window.DinoMultiplayer.completeMarch(marchId);
            }
            if (typeof showToast === "function") {
              if (kindAction === "scout") {
                showToast(
                  `Spähbericht [${target.playerName} · X:${target.tileX} Y:${target.tileY}]: Signalfeuer St. ${target.bonfireLevel}, Kraft ${fmtNum(target.power)}.`,
                  "info"
                );
              } else if (kindAction === "reinforce") {
                showToast(
                  `Verstärkung (${fmtNum(totalUnits)} Einheiten) hat die Siedlung von ${target.playerName} erreicht.`,
                  "ok"
                );
              } else {
                showToast(
                  `Angriffstrupp (${fmtNum(totalUnits)} Einheiten) hat die Siedlung von ${target.playerName} [X:${target.tileX} Y:${target.tileY}] erreicht.`,
                  "ok"
                );
              }
            }
          }, durationMs + 300);
        }

        if (typeof SoundFX !== "undefined" && typeof SoundFX.play === "function") {
          SoundFX.play(kindAction === "attack" ? "horn" : "tap");
        }

        const msg =
          kindAction === "scout"
            ? `Späher unterwegs zu ${target.playerName} (${travelSec}s).`
            : kindAction === "reinforce"
            ? `Verstärkung (${fmtNum(totalUnits)} Einheiten) zu ${target.playerName} entsandt (${travelSec}s).`
            : `Angriffstrupp (${fmtNum(totalUnits)} Einheiten) gegen ${target.playerName} gestartet (${travelSec}s).`;

        if (typeof showToast === "function") {
          showToast(msg, "ok");
        }
        return { ok: true, message: msg };
      } catch {
        return { ok: false, message: "Marsch konnte nicht gestartet werden." };
      }
    },
    forceSave() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // ignore
      }
      if (window.DinoMultiplayer) {
        window.DinoMultiplayer.saveToCloud(state, true);
        window.DinoMultiplayer.syncSettlement({
          bonfireLevel: state.buildings.bonfire.level,
          power: computeVillagePowerMp(),
          tileX: state.homeTile.x,
          tileY: state.homeTile.y,
          autoAssignIfOccupied: true
        });
      }
    }
  };
  return runtimeHandle;
}
