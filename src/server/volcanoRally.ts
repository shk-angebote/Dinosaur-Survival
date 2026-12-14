/** Allianz-Rally auf den Vulkan: Ziel und Anzeige-Daten kommen vom Server. */
import type { WorldVolcanoStateDTO } from '../shared/apiTypes.ts';
import { volcanoTarget } from '../shared/volcanoRallyTarget.ts';
import type { RallyTargetDTO } from '../shared/rallyEngine.ts';

export function volcanoRallyTarget(v: WorldVolcanoStateDTO): RallyTargetDTO | null {
  return v.phase === 'battle' ? volcanoTarget(v.garrisonPower) : null;
}
