import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

/** Weltkarte ohne echte Grafik: merkt sich nur, wie groß ihre Zeichenfläche zuletzt war. */
async function fakeMap(mount: { clientWidth: number; clientHeight: number }) {
  const host = globalThis as { window?: unknown };
  host.window ??= {};
  await import('../src/worldmap3d.ts');
  const shared = (host.window as { WorldMap3D: object }).WorldMap3D;
  const map = Object.create(shared);
  const sizes: string[] = [];
  Object.assign(map, {
    initialized: true,
    visible: false,
    surfaceReleased: false,
    width: 390,
    height: 638,
    mountEl: mount,
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: { setSize: (w: number, h: number) => sizes.push(`${w}x${h}`) },
    checkContext: () => {},
    clearMarchEntries: () => {},
    scheduleNextFrame: () => {},
    updateCameraTransform: () => {}
  });
  return { map, sizes };
}

test('nie geöffnete Weltkarte belegt beim Start keine Zeichenfläche', async () => {
  const { map, sizes } = await fakeMap({ clientWidth: 0, clientHeight: 0 });
  map.setVisible(false);
  map.setVisible(false);
  assert.deepEqual(sizes, ['1x1']);
});

test('ändert sich das Fenster im Dorf, bleibt die Karte klein; beim Öffnen passt sie wieder', async () => {
  const mount = { clientWidth: 0, clientHeight: 0 };
  const { map, sizes } = await fakeMap(mount);
  map.setVisible(false);
  map.resize();
  assert.equal(sizes.at(-1), '1x1');
  Object.assign(mount, { clientWidth: 800, clientHeight: 300 });
  map.setVisible(true);
  assert.equal(sizes.at(-1), '800x300');
  map.setVisible(false);
  assert.equal(sizes.at(-1), '1x1');
});
