import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { drawObsidian } from '../obsidianAura';
import { MARCH_CREATURES, buildMarchCreature, loadMarchCreature, type MarchCreatureId } from '../services/marchCreatures';

/** Bild des Obsidianvulkans, genauso umgefärbt wie im Spiel. */
export const ObsidianPreview: React.FC<{ imageUrl: string; className: string }> = ({ imageUrl, className }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) drawObsidian(ref.current, imageUrl);
  }, [imageUrl]);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
};

/** Standbild einer Marschfigur. Der 3D-Speicher wird sofort wieder frei, das schont Handys. */
export const MarchCreaturePreview: React.FC<{ id: MarchCreatureId; className: string }> = ({ id, className }) => {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    void loadMarchCreature(id).then((template) => {
      if (!template || gone) return;
      let renderer: THREE.WebGLRenderer | null = null;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        renderer.setSize(640, 280, false);
        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xffe8d0, 0x402a50, 2.2));
        const key = new THREE.DirectionalLight(0xffd9a0, 3);
        key.position.set(4, 6, 5);
        const rim = new THREE.DirectionalLight(0xb060ff, 3);
        rim.position.set(-5, 3, -4);
        scene.add(key, rim);
        const creature = buildMarchCreature(MARCH_CREATURES[id], template, new THREE.MeshBasicMaterial({ visible: false }));
        creature.update(0.25);
        scene.add(creature.group);
        const box = new THREE.Box3().setFromObject(creature.group);
        const center = box.getCenter(new THREE.Vector3());
        const reach = box.getSize(new THREE.Vector3()).length();
        const camera = new THREE.PerspectiveCamera(26, 640 / 280, 0.1, 100);
        camera.position.set(center.x + reach * 1.35, center.y + reach * 0.35, center.z + reach * 0.75);
        camera.lookAt(center);
        renderer.render(scene, camera);
        setSrc(renderer.domElement.toDataURL('image/png'));
        creature.release();
      } catch {
        // Ohne 3D bleibt die Fläche leer, Name und Beschreibung stehen darunter
      } finally {
        renderer?.dispose();
        renderer?.forceContextLoss();
      }
    });
    return () => {
      gone = true;
    };
  }, [id]);
  return src ? <img src={src} alt="" className={className} /> : null;
};
