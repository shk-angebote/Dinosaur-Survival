import type { AllianceDTO, AllianceSummaryDTO, WorldSettlementDTO } from '../shared/apiTypes';
import type { RallyTargetDTO } from '../shared/rallyEngine';
import type { WorldPlayerTarget } from './gameRuntime';

export function resolvePlayerSettlementTarget(
  settlement: WorldSettlementDTO | null | undefined,
  context?: {
    alliances?: AllianceSummaryDTO[];
    myAlliance?: AllianceDTO | null;
    ownUid?: string | null;
  }
): WorldPlayerTarget | null;

export function buildSettlementRallyTarget(
  target: WorldPlayerTarget | null | undefined
): RallyTargetDTO | null;

export function formatSettlementShareMessage(
  target: WorldPlayerTarget | null | undefined
): string;

export function calcSettlementActionTravelSec(params: {
  target: Pick<WorldPlayerTarget, 'tileX' | 'tileY'>;
  homePos: { xPct: number; yPct: number };
  action?: 'scout' | 'reinforce' | 'attack';
}): number;

export function calcDeployedHeroIds(state: any): Set<string>;
export function calcDeployedTroops(state: any): { slinger: number; clubman: number; dinorider: number };
export function calcAvailableTroopCount(state: any, troopType: string): number;
export function getDinoIconSVG(speciesId: string, size?: number, color?: string): string;
