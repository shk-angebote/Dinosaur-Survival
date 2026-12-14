/** Der Vulkan als Rally-Ziel (Server und Browser). Die Stärke ist die der aktuellen Besatzung. */
import type { RallyTargetDTO } from './rallyEngine.ts';

export function volcanoTarget(garrisonPower: number): RallyTargetDTO {
  const power = Math.max(80, Math.round(garrisonPower || 0));
  return {
    targetId: 'volcano',
    targetName: 'Vulkan-Zitadelle',
    type: 'volcano',
    icon: '🌋',
    x: 600,
    y: 600,
    level: 1,
    power,
    hpMax: power,
    hpCurrent: power,
    rewardResources: { meat: 0, wood: 0, stone: 0, fur: 0 },
  };
}
