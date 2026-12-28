/**
 * Ersetzt eine Spieler-Kennung überall in einem Weltbestand, als Wert und als Schlüssel, beliebig tief (Gast wird Google-Konto).
 * Die Stellen einzeln aufzuzählen ginge schief, sobald eine neue dazukommt: Ein Sammeltrupp, der gerade unterwegs ist,
 * käme zum Beispiel nie an, weil die Sammelstelle noch die alte Kennung kennt.
 */
export function renameUid(data: unknown, from: string, to: string): void {
  const visit = (value: unknown): unknown => {
    if (value === from) return to;
    if (value instanceof Map) {
      for (const [key, old] of [...value]) {
        const next = visit(old);
        if (key === from) {
          value.delete(key);
          value.set(to, next);
        } else if (next !== old) value.set(key, next);
      }
    } else if (value && typeof value === 'object') {
      const o = value as Record<string, unknown>;
      for (const key of Object.keys(o)) {
        const next = visit(o[key]);
        if (key === from) {
          delete o[key];
          o[to] = next;
        } else if (next !== o[key]) o[key] = next;
      }
    }
    return value;
  };
  visit(data);
}
