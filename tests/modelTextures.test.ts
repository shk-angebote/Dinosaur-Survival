import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/** Größte Kante eines Bildes in einem 3D-Modell. Mehr sprengt auf dem iPhone den Speicher (Absturz beim Entsenden). */
const MAX_EDGE = 1024;

function imageSize(d: Buffer): [number, number] {
  if (d[0] === 0x89) return [d.readUInt32BE(16), d.readUInt32BE(20)];
  if (d[0] === 0xff) {
    for (let i = 2; i < d.length; i += 2 + d.readUInt16BE(i + 2)) {
      if (d[i + 1] >= 0xc0 && d[i + 1] <= 0xc3) return [d.readUInt16BE(i + 7), d.readUInt16BE(i + 5)];
    }
  }
  if (d.toString('ascii', 8, 12) === 'WEBP') {
    const kind = d.toString('ascii', 12, 16);
    if (kind === 'VP8X') return [1 + d.readUIntLE(24, 3), 1 + d.readUIntLE(27, 3)];
    if (kind === 'VP8 ') return [d.readUInt16LE(26) & 0x3fff, d.readUInt16LE(28) & 0x3fff];
    const n = d.readUInt32LE(21);
    return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)];
  }
  throw new Error('unbekanntes Bildformat');
}

test('kein Bild in einem 3D-Modell ist größer als 1024 Pixel', () => {
  const root = 'public/assets/models';
  const tooBig: string[] = [];
  for (const name of fs.readdirSync(root, { recursive: true }) as string[]) {
    if (!name.endsWith('.glb')) continue;
    const file = fs.readFileSync(path.join(root, name));
    const jsonLength = file.readUInt32LE(12);
    const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
    const bin = 20 + jsonLength + 8;
    for (const image of gltf.images ?? []) {
      if (image.bufferView === undefined) continue;
      const view = gltf.bufferViews[image.bufferView];
      const start = bin + (view.byteOffset ?? 0);
      const [w, h] = imageSize(file.subarray(start, start + view.byteLength));
      if (w > MAX_EDGE || h > MAX_EDGE) tooBig.push(`${name} ${w}x${h}`);
    }
  }
  assert.deepEqual(tooBig, []);
});
