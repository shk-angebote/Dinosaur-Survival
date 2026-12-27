/**
 * Warnung im Jagdfenster, wenn der Dino stärker ist als der gewählte Trupp, sonst ''.
 * Übersetzt wird beim Anzeigen (src/shared/domI18n.ts), die Zeilen stehen in src/shared/uiTextWorld.ts.
 */
export function huntWarningHtml(squadPower: number, dinoPower: number, fmtNum: (n: number) => string): string {
  const missing = Math.ceil(dinoPower - squadPower);
  if (missing <= 0) return '';
  const times = dinoPower / Math.max(1, squadPower);
  return `
    <div class="hunt-warning">
      <strong>${times >= 2 ? `Dieser Dino ist ${fmtNum(times)}-mal so stark wie dein Trupp.` : 'Dieser Dino ist stärker als dein Trupp.'}</strong>
      <span>Dir fehlen ${fmtNum(missing)} Kampfkraft.</span>
      <span>Bei einer Niederlage verlierst du bis zu ein Viertel deiner Soldaten, mindestens einen.</span>
    </div>`;
}
