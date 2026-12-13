/**
 * Grenzen für das Verschieben der Weltkarte. Die Bildmitte darf bis auf den Rand, damit man auch
 * die äußersten Felder sieht (bei der schrägen Ansicht und unter den Knöpfen sonst nicht möglich).
 */
export function clampMapCenter(value: number, size: number, visible: number): number {
  if (size <= visible) return size / 2;
  return Math.max(0, Math.min(size, value));
}
