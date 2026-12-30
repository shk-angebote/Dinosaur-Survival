/** Ein Stern aus fünf Teilen (Helden und Begleiter). `parts`: wie viele Teile leuchten, true = alle. */
import { HERO_STAR_PARTS } from '../shared/heroRules';

const HERO_STAR_PETAL_PATHS = (() => {
  const cx = 12;
  const cy = 12;
  const R = 9.8;
  const r = 4.45;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const pt = (rad: number, dist: number) => `${(cx + Math.cos(rad) * dist).toFixed(2)},${(cy + Math.sin(rad) * dist).toFixed(2)}`;
  const paths: string[] = [];
  for (let k = 0; k < 5; k++) {
    const tipDeg = -90 + k * 72;
    const leftDeg = tipDeg - 36;
    const rightDeg = tipDeg + 36;
    paths.push(`M${cx},${cy} L${pt(toRad(leftDeg), r)} L${pt(toRad(tipDeg), R)} L${pt(toRad(rightDeg), r)} Z`);
  }
  return paths;
})();

export function renderHeroStarSVG(fillPartsOrBool: number | boolean, size = 14): string {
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
    const fill = lit ? (isFull ? '#fbbf24' : '#f59e0b') : 'rgba(214, 197, 175, 0.22)';
    const stroke = lit ? '#fef3c7' : 'rgba(214, 197, 175, 0.36)';
    return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="0.95" stroke-linejoin="round"/>`;
  }).join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true" class="hd-star-svg ${isFull ? 'is-filled' : isPartial ? 'is-partial' : ''}">${petalsHtml}</svg>`;
}
