/**
 * Neutrale Wächter an Vulkan und Dinonestern: so stark wie dieser Dino auf der Karte, wie bei den Dino-Höhlen (caveBattle.ts).
 * HIER ANPASSEN. Ein Nest schafft ein guter Einzeltrupp, für den Vulkan braucht es in der Regel eine Rallye.
 */
import { DINO_SPECIES, getDinoCombatPower } from './dinoRules.ts';

export const VOLCANO_GUARDIANS = {
  nest: { species: 'stegosaurus', level: 9 },
  volcano: { species: 'ankylosaurus', level: 15 },
};
/** Testschalter VOLCANO_EASY=true: ein Hundertstel der Stärke. */
const EASY_DIVISOR = 100;

export function volcanoGuardianPower(place: keyof typeof VOLCANO_GUARDIANS, easy = false): number {
  const { species, level } = VOLCANO_GUARDIANS[place];
  return Math.round(getDinoCombatPower(DINO_SPECIES.find((s) => s.id === species), level) / (easy ? EASY_DIVISOR : 1));
}
