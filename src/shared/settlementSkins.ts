export type SettlementSkinId = 'default' | 'waterfall_trex_fortress';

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
      'Die klassische Glut-&-Basalt-Darstellung mit dem animierten 3D-Signalfeuer in der Siedlung und auf der Weltkarte.',
    imageUrl: null,
    aspectRatio: 1,
    unlockedForTesting: true,
  },
] as const;

export function isValidSettlementSkinId(value: unknown): value is SettlementSkinId {
  return value === 'default' || value === 'waterfall_trex_fortress';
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
