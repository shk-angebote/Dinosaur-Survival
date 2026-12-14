import * as THREE from 'three';

/** Feuerwall-Schutzschild: flackernder Flammenring, der eng um eine Siedlung liegt. */
const outerGeo = new THREE.ConeGeometry(0.17, 0.72, 6).translate(0, 0.36, 0);
const innerGeo = new THREE.ConeGeometry(0.09, 0.46, 6).translate(0, 0.23, 0);
const outerMat = new THREE.MeshBasicMaterial({ color: 0xff4d0a, transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false });
const innerMat = new THREE.MeshBasicMaterial({ color: 0xffd23a, toneMapped: false });
const emberMat = new THREE.MeshBasicMaterial({ color: 0xff7a18, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });

export function buildFirewall(radius: number, flameSize = 1): THREE.Group {
  const group = new THREE.Group();
  const glow = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.09, 6, 48), emberMat);
  glow.rotation.x = Math.PI / 2;
  glow.position.y = 0.09;
  group.add(glow);
  const count = Math.round((radius * 22) / flameSize);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const flame = new THREE.Group();
    flame.add(new THREE.Mesh(outerGeo, outerMat), new THREE.Mesh(innerGeo, innerMat));
    flame.position.set(Math.cos(a) * radius, 0.05, Math.sin(a) * radius);
    flame.userData.phase = i * 2.39;
    flame.userData.size = flameSize;
    group.add(flame);
  }
  return group;
}

export function animateFirewall(group: THREE.Group, t: number): void {
  for (const flame of group.children) {
    const phase = flame.userData.phase as number | undefined;
    if (phase === undefined) continue;
    const s = 0.8 + Math.sin(t * 8.3 + phase) * 0.24 + Math.sin(t * 13.7 + phase * 1.7) * 0.14;
    const size = flame.userData.size as number;
    flame.scale.set(size, s * size, size);
    flame.rotation.set(Math.sin(t * 5.1 + phase) * 0.13, t * 2 + phase, Math.cos(t * 4.3 + phase) * 0.13);
  }
}
