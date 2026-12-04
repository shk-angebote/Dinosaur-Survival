import {
  getLanguage,
  getMarchSkinDisplayMeta,
  getSettlementSkinDisplayMeta,
} from './i18n';

export type SettlementSkinId =
  | 'default'
  | 'waterfall1'
  | 'waterfall3'
  | 'lavatown'
  | 'ghosttown';

export interface SettlementSkinDefinition {
  id: SettlementSkinId;
  name: string;
  subtitle: string;
  description: string;
  modelUrl: string | null;
  imageUrl: string | null;
  aspectRatio: number;
  accentHex: string;
  isDefault?: boolean;
  unlockedForTesting: boolean;
}

export const DEFAULT_SETTLEMENT_SKIN_ID: SettlementSkinId = 'default';

export const DEFAULT_SETTLEMENT_SKIN_MODEL_URL: string | null = null;

export const SETTLEMENT_SKINS: readonly SettlementSkinDefinition[] = [
  {
    id: 'default',
    name: 'Standard-Siedlung',
    subtitle: 'Klassisches Stammesdorf',
    description:
      'Zeigt das traditionelle Urzeit-Stammesdorf mit klassischem Signalfeuer entsprechend deiner aktuellen Signalfeuer-Stufe.',
    modelUrl: null,
    imageUrl: null,
    aspectRatio: 1,
    accentHex: '#f59e0b',
    isDefault: true,
    unlockedForTesting: true,
  },
  {
    id: 'waterfall1',
    name: 'Wasserfall 1',
    subtitle: 'Free-Skin · 3D-Wasserfall-Siedlung',
    description:
      'Die 3D-Wasserfall-Siedlung mit fließenden Kaskaden und feinem Sprühnebel für dein zentrales Signalfeuer und die Weltkarte.',
    modelUrl: '/assets/models/textures/Siedlung/free/waterfallone.glb',
    imageUrl: null,
    aspectRatio: 1,
    accentHex: '#38bdf8',
    unlockedForTesting: true,
  },
  {
    id: 'waterfall3',
    name: 'Wasserfall 3',
    subtitle: 'Free-Skin · 3D-Wasserfall-Zitadelle',
    description:
      'Ausgebaute 3D-Wasserfall-Siedlung mit mächtigen Kaskaden und Felsbastion für dein zentrales Signalfeuer und die Weltkarte.',
    modelUrl: '/assets/models/textures/Siedlung/free/waterfallthree.glb',
    imageUrl: null,
    aspectRatio: 1,
    accentHex: '#0ea5e9',
    unlockedForTesting: true,
  },
  {
    id: 'lavatown',
    name: 'Lavastadt',
    subtitle: 'Free-Skin · 3D-Vulkan-Siedlung',
    description:
      'Glühende 3D-Lavastadt aus dunklem Basalt und feurigen Magmaströmen für dein Dorfzentrum und deine Präsenz in der Wildnis.',
    modelUrl: '/assets/models/textures/Siedlung/free/lavatown.glb',
    imageUrl: null,
    aspectRatio: 1,
    accentHex: '#f97316',
    unlockedForTesting: true,
  },
  {
    id: 'ghosttown',
    name: 'Geisterstadt',
    subtitle: 'Free-Skin · 3D-Nebel-Siedlung',
    description:
      'Mystische 3D-Geisterstadt mit verwitterten Türmen und düsterer Ausstrahlung für dein Signalfeuer und die 6×6-Weltkarte.',
    modelUrl: '/assets/models/textures/Siedlung/free/Ghosttown.glb',
    imageUrl: null,
    aspectRatio: 1,
    accentHex: '#a78bfa',
    unlockedForTesting: true,
  },
] as const;

for (const skin of SETTLEMENT_SKINS) {
  const fallback = {
    name: skin.name,
    subtitle: skin.subtitle,
    description: skin.description,
  };
  Object.defineProperties(skin, {
    name: {
      get: () => getSettlementSkinDisplayMeta(skin.id, fallback).name,
      enumerable: true,
    },
    subtitle: {
      get: () => getSettlementSkinDisplayMeta(skin.id, fallback).subtitle,
      enumerable: true,
    },
    description: {
      get: () => getSettlementSkinDisplayMeta(skin.id, fallback).description,
      enumerable: true,
    },
  });
}

export function isValidSettlementSkinId(value: unknown): value is SettlementSkinId {
  return (
    value === 'default' ||
    value === 'waterfall1' ||
    value === 'waterfall3' ||
    value === 'lavatown' ||
    value === 'ghosttown'
  );
}

export function normalizeSettlementSkinId(value: unknown): SettlementSkinId {
  return isValidSettlementSkinId(value) ? value : DEFAULT_SETTLEMENT_SKIN_ID;
}

export function getSettlementSkinById(id: unknown): SettlementSkinDefinition {
  const normalized = normalizeSettlementSkinId(id);
  return (
    SETTLEMENT_SKINS.find((skin) => skin.id === normalized) ||
    SETTLEMENT_SKINS[0]
  );
}

export function getSettlementSkinModelUrl(id: unknown): string | null {
  return getSettlementSkinById(id).modelUrl;
}

export type MarchSkinId =
  | 'default'
  | 'icy_dragon'
  | 'ember_pack'
  | 'obsidian_frost'
  | 'jade_alpha';

export interface MarchSkinDefinition {
  id: MarchSkinId;
  name: string;
  subtitle: string;
  description: string;
  lineColorOut: string | null;
  lineColorBack: string | null;
  lineDashArray: string | null;
  accentHex: string;
  raptorPrimaryHex: number;
  raptorFlankHex: number;
  raptorCrestHex: number;
  trailRingHex: number | null;
  unlockedForTesting: boolean;
  has3dModel?: boolean;
}

export const DEFAULT_MARCH_SKIN_ID: MarchSkinId = 'default';

export const MARCH_SKINS: readonly MarchSkinDefinition[] = [
  {
    id: 'icy_dragon',
    name: 'Eisdrache',
    subtitle: 'Animiertes 3D-Modell · Kostenloser Test-Marschskin',
    description:
      'Schickt bei deinen eigenen aktiven Märschen einen animierten 3D-Eisdrachen in Marschrichtung über die Weltkarte – samt frostiger Marschspur und automatischem Fallback.',
    lineColorOut: '#67e8f9',
    lineColorBack: '#bae6fd',
    lineDashArray: '10 5',
    accentHex: '#38bdf8',
    raptorPrimaryHex: 0x0c4a6e,
    raptorFlankHex: 0x0369a1,
    raptorCrestHex: 0xbae6fd,
    trailRingHex: 0x67e8f9,
    unlockedForTesting: true,
    has3dModel: true,
  },
  {
    id: 'ember_pack',
    name: 'Glut-Raptorenrudel',
    subtitle: 'Magma-Spur & brennende Rudel-Fährte · Test-Freischaltung',
    description:
      'Hüllt deine eigenen Marschtrupps auf der Weltkarte in glühende Lava-Sättel, feurige Raptorenkämme und eine leuchtende Glut-Marschlinie.',
    lineColorOut: '#fb923c',
    lineColorBack: '#facc15',
    lineDashArray: '9 5',
    accentHex: '#ff6b2b',
    raptorPrimaryHex: 0x991b1b,
    raptorFlankHex: 0xc2410c,
    raptorCrestHex: 0xfde047,
    trailRingHex: 0xf97316,
    unlockedForTesting: true,
  },
  {
    id: 'obsidian_frost',
    name: 'Obsidian-Frostjäger',
    subtitle: 'Eisblaue Marschlinie & dunkle Basalt-Raptoren',
    description:
      'Verwandelt deine Marschtruppen in nachtschwarze Obsidian-Raptoren mit leuchtend eisblauen Kämmen und klarer Frost-Route.',
    lineColorOut: '#38bdf8',
    lineColorBack: '#7dd3fc',
    lineDashArray: '11 5',
    accentHex: '#38bdf8',
    raptorPrimaryHex: 0x1e293b,
    raptorFlankHex: 0x0f172a,
    raptorCrestHex: 0x7dd3fc,
    trailRingHex: 0x38bdf8,
    unlockedForTesting: true,
  },
  {
    id: 'jade_alpha',
    name: 'Smaragd-Alpha-Fährte',
    subtitle: 'Dschungel-Jade-Rudel & smaragdgrüne Spur',
    description:
      'Schmückt dein Marschrudel mit smaragdgrünen Urzeit-Schuppen, goldenen Kämmen und einer markanten Jade-Marschlinie.',
    lineColorOut: '#34d399',
    lineColorBack: '#86efac',
    lineDashArray: '8 4',
    accentHex: '#10b981',
    raptorPrimaryHex: 0x065f46,
    raptorFlankHex: 0x047857,
    raptorCrestHex: 0xfde68a,
    trailRingHex: 0x34d399,
    unlockedForTesting: true,
  },
  {
    id: 'default',
    name: 'Standard-Marsch',
    subtitle: 'Klassisches Rudel & Standard-Marschlinien',
    description:
      'Die klassische Glut-&-Basalt-Darstellung für deine Marschtrupps und Marschlinien auf der Weltkarte.',
    lineColorOut: null,
    lineColorBack: null,
    lineDashArray: null,
    accentHex: '#fbbf24',
    raptorPrimaryHex: 0xea580c,
    raptorFlankHex: 0xd97706,
    raptorCrestHex: 0xfbbf24,
    trailRingHex: null,
    unlockedForTesting: true,
  },
] as const;

for (const mSkin of MARCH_SKINS) {
  const fallback = {
    name: mSkin.name,
    subtitle: mSkin.subtitle,
    description: mSkin.description,
  };
  Object.defineProperties(mSkin, {
    name: {
      get: () => getMarchSkinDisplayMeta(mSkin.id, fallback).name,
      enumerable: true,
    },
    subtitle: {
      get: () => getMarchSkinDisplayMeta(mSkin.id, fallback).subtitle,
      enumerable: true,
    },
    description: {
      get: () => getMarchSkinDisplayMeta(mSkin.id, fallback).description,
      enumerable: true,
    },
  });
}

export function isValidMarchSkinId(value: unknown): value is MarchSkinId {
  return (
    value === 'default' ||
    value === 'icy_dragon' ||
    value === 'ember_pack' ||
    value === 'obsidian_frost' ||
    value === 'jade_alpha'
  );
}

export function normalizeMarchSkinId(value: unknown): MarchSkinId {
  return isValidMarchSkinId(value) ? value : DEFAULT_MARCH_SKIN_ID;
}

export function getMarchSkinById(id: unknown): MarchSkinDefinition {
  const normalized = normalizeMarchSkinId(id);
  return (
    MARCH_SKINS.find((skin) => skin.id === normalized) ||
    MARCH_SKINS[MARCH_SKINS.length - 1]
  );
}
