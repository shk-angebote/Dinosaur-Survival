import {
  getLanguage,
  getMarchSkinDisplayMeta,
  getSettlementSkinDisplayMeta,
} from './i18n';

export type SettlementSkinId = 'default' | 'waterfall_trex_fortress' | 'lava_citadel' | 'obsidian_volcano';

export interface SettlementSkinDefinition {
  id: SettlementSkinId;
  name: string;
  subtitle: string;
  description: string;
  imageUrl: string | null;
  aspectRatio: number;
  unlockedForTesting: boolean;
}

export const DEFAULT_SETTLEMENT_SKIN_ID: SettlementSkinId = 'default';

export const WATERFALL_TREX_SKIN_URL =
  '/assets/aistudio/ElevenLabs_Background_removal_ece6b787.png';

export const SETTLEMENT_SKINS: readonly SettlementSkinDefinition[] = [
  {
    id: 'obsidian_volcano',
    name: 'Obsidianvulkan',
    subtitle: '200 Obsidian-Fragmente · Vorteil im Umkreis',
    description:
      'Festung aus schwarzem Vulkanglas. Alle Siedlungen im Umkreis von 10 Feldern bilden 5 % schneller aus, heilen 5 % schneller und marschieren 5 % schneller, auch deine eigene.',
    // Vorläufig: das Bild der Lava-Zitadelle, umgefärbt (obsidianAura.ts)
    imageUrl: '/assets/images/lava_citadel.webp#obsidian',
    aspectRatio: 1520 / 1350,
    unlockedForTesting: false,
  },
  {
    id: 'lava_citadel',
    name: 'Lava-Zitadelle',
    subtitle: 'Nur für den Feuerfürsten · fließende Lava',
    description:
      'Gemalte Festung mit Flammen, fließender Lava und Rauch. Nur der amtierende Feuerfürst kann sie wählen; sie ersetzt sein Signalfeuer und seine Siedlung auf der Weltkarte.',
    imageUrl: '/assets/images/lava_citadel.webp',
    aspectRatio: 1520 / 1350,
    unlockedForTesting: false,
  },
  {
    id: 'waterfall_trex_fortress',
    name: 'Wasserfall-Bastion',
    subtitle: '2,5D-Signalfeuer & Weltkarte · Test-Freischaltung',
    description:
      'Ersetzt in deiner Siedlung das Signalfeuer und auf der Weltkarte deine eigene Siedlung durch die plastische 2,5D-Wasserfall-Festung mit T-Rex-Reiter.',
    imageUrl: WATERFALL_TREX_SKIN_URL,
    aspectRatio: 864 / 1152,
    unlockedForTesting: true,
  },
  {
    id: 'default',
    name: 'Standard-Siedlung',
    subtitle: 'Klassisches Signalfeuer · Basalt-Dorf',
    description:
      'Das befestigte Stammesdorf auf der Weltkarte. In der Siedlung bleibt das Signalfeuer unverändert.',
    imageUrl: '/assets/images/settlement_default.webp',
    aspectRatio: 1,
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
  return value === 'default' || value === 'waterfall_trex_fortress' || value === 'lava_citadel' || value === 'obsidian_volcano';
}

export function normalizeSettlementSkinId(value: unknown): SettlementSkinId {
  return isValidSettlementSkinId(value) ? value : DEFAULT_SETTLEMENT_SKIN_ID;
}

export function getSettlementSkinById(id: unknown): SettlementSkinDefinition {
  const normalized = normalizeSettlementSkinId(id);
  return (
    SETTLEMENT_SKINS.find((skin) => skin.id === normalized) ||
    SETTLEMENT_SKINS[SETTLEMENT_SKINS.length - 1]
  );
}

export type MarchSkinId =
  | 'default'
  | 'fire_lord'
  | 'ruler_march'
  | 'sabertooth_pack'
  | 'xmas_raptor'
  | 'icy_dragon'
  | 'ember_pack'
  | 'obsidian_frost'
  | 'jade_alpha';

export interface MarchSkinDefinition {
  id: MarchSkinId;
  name: string;
  subtitle: string;
  description: string;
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
    id: 'ruler_march',
    name: 'Obsidian-Tyrann des Herrschers',
    subtitle: '10.000 Herrscherpunkte',
    description:
      'Ein gepanzerter Lava-Tyrannosaurus führt deine Märsche über die Weltkarte. Alle Spieler sehen ihn.',
    lineDashArray: '14 5',
    accentHex: '#b98cff',
    raptorPrimaryHex: 0x2c2436,
    raptorFlankHex: 0x54466a,
    raptorCrestHex: 0xff7a2a,
    trailRingHex: 0xb98cff,
    unlockedForTesting: false,
    has3dModel: true,
  },
  {
    id: 'fire_lord',
    name: 'Magmadrache des Feuerfürsten',
    subtitle: 'Nur für den Feuerfürsten · +1,5 % Tödlichkeit',
    description:
      'Gepanzerter Reiter auf einem Magmadrachen. Nur der amtierende Feuerfürst kann ihn wählen; ausgewählt gibt er +1,5 % Tödlichkeit in Anzeige und Kämpfen.',
    lineDashArray: '12 5',
    accentHex: '#ff5a1f',
    raptorPrimaryHex: 0x3a2f33,
    raptorFlankHex: 0x7f1d1d,
    raptorCrestHex: 0xff8a1f,
    trailRingHex: 0xf97316,
    unlockedForTesting: false,
    has3dModel: true,
  },
  {
    id: 'icy_dragon',
    name: 'Eisdrache',
    subtitle: 'Animiertes 3D-Modell · Kostenloser Test-Marschskin',
    description:
      'Schickt bei deinen eigenen aktiven Märschen einen animierten 3D-Eisdrachen in Marschrichtung über die Weltkarte – samt frostiger Marschspur und automatischem Fallback.',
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
    id: 'sabertooth_pack',
    name: 'Säbelzahn-Kriegsrudel',
    subtitle: 'Drei gepanzerte Säbelzahntiger · Test-Freischaltung',
    description:
      'Deine Märsche ziehen als Rudel aus drei gepanzerten Säbelzahntigern im Galopp über die Weltkarte.',
    lineDashArray: '10 5',
    accentHex: '#e8952e',
    raptorPrimaryHex: 0xc9822f,
    raptorFlankHex: 0x4a2a16,
    raptorCrestHex: 0xebd9b4,
    trailRingHex: 0xf0a83c,
    unlockedForTesting: true,
    has3dModel: true,
  },
  {
    id: 'xmas_raptor',
    name: 'Weihnachtsraptor',
    subtitle: 'Mit Mütze, Schal und Lichterkette · Test-Freischaltung',
    description:
      'Ein festlich geschmückter Raptor trägt bei deinen Märschen sein Geschenk über die Weltkarte.',
    lineDashArray: '8 5',
    accentHex: '#e5484d',
    raptorPrimaryHex: 0x3c6b41,
    raptorFlankHex: 0x8e1518,
    raptorCrestHex: 0xf2eee4,
    trailRingHex: 0x46c46a,
    unlockedForTesting: true,
    has3dModel: true,
  },
  {
    id: 'ember_pack',
    name: 'Glut-Raptorenrudel',
    subtitle: 'Magma-Spur & brennende Rudel-Fährte · Test-Freischaltung',
    description:
      'Hüllt deine eigenen Marschtrupps auf der Weltkarte in glühende Lava-Sättel, feurige Raptorenkämme und eine leuchtende Glut-Marschlinie.',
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
    value === 'fire_lord' ||
    value === 'ruler_march' ||
    value === 'icy_dragon' ||
    value === 'sabertooth_pack' ||
    value === 'xmas_raptor' ||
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
