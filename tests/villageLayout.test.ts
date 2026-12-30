import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Liest die Gebäude-Plätze direkt aus dem Quelltext von village3d.ts (die Datei braucht Three.js und ist im Testlauf nicht ladbar).
const src = readFileSync(new URL('../src/village3d.ts', import.meta.url), 'utf8');

function layout(id: string): { x: number; z: number; radius: number } {
  const m = src.match(new RegExp(`\\n\\s*${id}: \\{ x: (-?[\\d.]+), z: (-?[\\d.]+), radius: ([\\d.]+)`));
  assert.ok(m, `Platz für ${id} nicht gefunden`);
  return { x: Number(m[1]), z: Number(m[2]), radius: Number(m[3]) };
}

const weite = Number(src.match(/const DORF_WEITE = ([\d.]+)/)?.[1]);

test('Werkstatt steht mit Abstand zur Barrikade (kein Berühren der Torplattform)', () => {
  assert.ok(weite > 0);
  const werkstatt = layout('workshop');
  const wall = layout('barricade');
  const abstand = (wall.z - werkstatt.z) * weite;
  // Mittelpunkt-Abstand muss mindestens Werkstatt-Radius + halbe Wall-Tiefe (1,4) + 1,5 Luft betragen.
  assert.ok(abstand >= werkstatt.radius + 1.4 + 1.5, `Abstand ${abstand} ist zu klein`);
});

test('Barrikade steht so tief, dass die Knopfleiste der Gebäude davor Platz hat', () => {
  const wall = layout('barricade');
  for (const id of ['workshop', 'dinorider', 'scout', 'infirmary', 'graveyard']) {
    assert.ok((wall.z - layout(id).z) * weite >= 11, `${id} steht zu nah an der Barrikade`);
  }
  const maxZ = Number(src.match(/maxZ: ([\d.]+) \* DORF_WEITE/)?.[1]);
  assert.ok(maxZ >= wall.z, 'man kann bis zur Barrikade schieben');
});

test('Ein Tipp auf die Knopfleiste wählt nicht das Gebäude dahinter aus', () => {
  assert.match(src, /closest\('\[data-building\], \.bldg-actions,[^']*button'\)/);
  assert.match(src, /!wasMoved && !clickedButton/);
});

test('Werkstatt überlappt nicht mit Dino-Reiter und Späher', () => {
  const w = layout('workshop');
  for (const id of ['dinorider', 'scout']) {
    const o = layout(id);
    const d = Math.hypot((w.x - o.x) * weite, (w.z - o.z) * weite);
    assert.ok(d >= w.radius + o.radius + 1, `${id}: Abstand ${d} zu klein`);
  }
});
