/** Tresor: So viel je Rohstoff ist vor Plünderung geschützt. */
export function calcWarehouseSafeCaps(level: number): Record<'meat' | 'wood' | 'stone' | 'fur', number> {
  const lvl = Number(level) || 0;
  if (lvl <= 0) return { meat: 0, wood: 0, stone: 0, fur: 0 };
  const scale =
    lvl <= 10
      ? Math.pow(1.42, lvl - 1)
      : Math.pow(1.42, 9) * Math.pow(1.22, lvl - 10);
  return {
    meat: Math.round(500 * scale),
    wood: Math.round(500 * scale),
    stone: Math.round(350 * scale),
    fur: Math.round(250 * scale),
  };
}
