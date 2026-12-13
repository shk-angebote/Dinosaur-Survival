/**
 * Lebendiges Signalfeuer (Grafik-Etappe 3, 13.12.2026): Flammenzungen, Funken, Rauch und Schein.
 * Alles folgt der Glutstärke, ein schwaches Feuer bleibt also sichtbar schwach.
 */
import * as THREE from 'three';

/** Lage eines Teilchens i von n in seinem Lebenslauf (u = 0 geboren, 1 verloschen). */
export function riseAt(t: number, i: number, n: number, lifeSec: number): { u: number; y: number; alpha: number } {
  const u = (t / lifeSec + i / n) % 1;
  return { u, y: u, alpha: Math.min(1, u * 8) * (1 - u) };
}

/** Runder, weicher Fleck als Bild für Flammen, Funken und Rauch. */
function softDot(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createFireEffects(): { group: THREE.Group; update: (t: number, strength: number) => void } {
  const group = new THREE.Group();
  const dot = softDot();
  const sprite = (color: number, additive: boolean) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: dot, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending })
    );
    group.add(s);
    return s;
  };

  const glow = sprite(0xff7a1a, true);
  glow.position.y = 2.7;
  const smoke = Array.from({ length: 9 }, () => sprite(0xa89a90, false));
  const tongues = Array.from({ length: 16 }, (_, i) => sprite(i % 3 === 0 ? 0xffd34d : 0xff6a12, true));

  const SPARKS = 46;
  const positions = new Float32Array(SPARKS * 3);
  const colors = new Float32Array(SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const sparks = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({ size: 0.24, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  sparks.frustumCulled = false;
  group.add(sparks);

  return {
    group,
    update: (t, strength) => {
      const power = Math.max(0.1, Math.min(1.4, strength));
      glow.scale.setScalar(4.2 + power * 3.4 + Math.sin(t * 9) * 0.2);
      glow.material.opacity = 0.16 + power * 0.18;

      tongues.forEach((s, i) => {
        const p = riseAt(t, i, tongues.length, 0.9);
        const a = i * 2.4;
        const r = 0.65 * (1 - p.u);
        s.position.set(Math.cos(a) * r + Math.sin(t * 5 + i) * 0.08, 2.2 + p.y * 3.1 * power, Math.sin(a) * r);
        s.scale.setScalar((1.8 - p.u * 1.4) * (0.45 + power * 0.55));
        s.material.opacity = p.alpha * 0.85;
      });

      smoke.forEach((s, i) => {
        const p = riseAt(t, i, smoke.length, 6);
        s.position.set(Math.sin(i * 3 + p.u * 4) * 0.35 + p.u * 1.8, 3.4 + p.y * 4.2, -p.u * 0.6);
        s.scale.setScalar(0.8 + p.u * 2.4);
        s.material.opacity = p.alpha * 0.55 * Math.min(1, power + 0.2);
      });

      for (let i = 0; i < SPARKS; i++) {
        const p = riseAt(t, (i * 7) % SPARKS, SPARKS, 2.2);
        const a = i * 1.7 + t * 0.6;
        const spread = 0.3 + p.u * (0.5 + (i % 5) * 0.28);
        positions[i * 3] = Math.cos(a) * spread;
        positions[i * 3 + 1] = 2.3 + p.y * (2.4 + (i % 4) * 0.8) * power;
        positions[i * 3 + 2] = Math.sin(a) * spread;
        const bright = i / SPARKS < power ? p.alpha : 0;
        colors[i * 3] = bright * 1.4;
        colors[i * 3 + 1] = bright * 0.65;
        colors[i * 3 + 2] = bright * 0.15;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      sparkGeo.attributes.color.needsUpdate = true;
    },
  };
}
