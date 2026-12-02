import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createIcyDragonModelInstance,
  getCachedIcyDragonModelTemplate,
  loadIcyDragonModelTemplate,
  releaseIcyDragonModelInstance,
  type NormalizedIcyDragonTemplate,
} from '../services/icyDragonModelLoader';

interface IcyDragonPreviewProps {
  accentHex?: string;
  routeColor?: string;
  dashArray?: string;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const rendererName = String(
        gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || ''
      ).toLowerCase();
      if (
        rendererName.includes('swiftshader') ||
        rendererName.includes('llvmpipe') ||
        rendererName.includes('software') ||
        rendererName.includes('mesa')
      ) {
        return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

export const IcyDragonPreview: React.FC<IcyDragonPreviewProps> = ({
  accentHex = '#38bdf8',
  routeColor = '#67e8f9',
  dashArray = '10 5',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState<boolean>(false);

  useEffect(() => {
    const hostEl = hostRef.current;
    if (!hostEl) return;

    let cancelled = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let envTex: THREE.Texture | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let animId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let camera: THREE.PerspectiveCamera | null = null;

    const cleanupThree = () => {
      if (animId) {
        cancelAnimationFrame(animId);
        clearTimeout(animId);
        animId = 0;
      }
      if (mixer) {
        releaseIcyDragonModelInstance(mixer);
        mixer = null;
      }
      if (envTex) {
        try {
          envTex.dispose();
        } catch {
          // Ignore
        }
        envTex = null;
      }
      if (renderer) {
        try {
          renderer.dispose();
          renderer.domElement?.remove();
        } catch {
          // Ignore
        }
        renderer = null;
      }
      camera = null;
    };

    const mountWithTemplate = (template: NormalizedIcyDragonTemplate) => {
      if (cancelled || !hostEl.isConnected) return;
      const w = hostEl.clientWidth;
      const h = hostEl.clientHeight;
      if (w <= 0 || h <= 0) return;

      cleanupThree();

      try {
        const isSoftGl = detectSoftwareWebGL();
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftGl,
          alpha: true,
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(
          isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
        );
        renderer.setSize(w, h, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.04;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.pointerEvents = 'none';

        hostEl.innerHTML = '';
        hostEl.appendChild(renderer.domElement);

        const scene = new THREE.Scene();

        try {
          const pmrem = new THREE.PMREMGenerator(renderer);
          envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
          scene.environment = envTex;
          scene.environmentIntensity = 0.78;
          pmrem.dispose();
        } catch {
          // Proceed with direct lights if PMREM fails
        }

        const ambient = new THREE.AmbientLight(0xdbeafe, 0.42);
        scene.add(ambient);

        const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.85);
        scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xf0f9ff, 1.55);
        keyLight.position.set(3.6, 5.2, 4.4);
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
        rimLight.position.set(-4.0, 2.4, -3.5);
        scene.add(rimLight);

        const instance = createIcyDragonModelInstance(template, {
          targetSize: 2.35,
          hoverOffsetY: 0,
          timeScale: 1.0,
        });
        mixer = instance.mixer;

        // Auto-fit cloned animated dragon reliably inside the preview camera frustum
        instance.group.updateMatrixWorld(true);
        instance.group.traverse((obj) => {
          if (obj instanceof THREE.SkinnedMesh) {
            obj.skeleton?.update();
            obj.computeBoundingBox();
          }
        });
        const box = new THREE.Box3().setFromObject(instance.group);
        const size = new THREE.Vector3(2.2, 1.6, 2.2);
        const center = new THREE.Vector3(0, 0.8, 0);
        if (!box.isEmpty()) {
          box.getSize(size);
          box.getCenter(center);
        }

        const pivot = new THREE.Group();
        if (Number.isFinite(center.x) && Number.isFinite(center.y) && Number.isFinite(center.z)) {
          instance.group.position.set(-center.x, -center.y, -center.z);
        }
        pivot.add(instance.group);
        pivot.rotation.y = Math.PI * 0.24;
        scene.add(pivot);

        const maxExtent = THREE.MathUtils.clamp(
          Math.max(size.x, size.y, size.z),
          1.0,
          3.4
        );
        camera = new THREE.PerspectiveCamera(36, w / Math.max(1, h), 0.1, 100);
        const fitDist = Math.max(2.8, maxExtent * 1.55);
        camera.position.set(0, maxExtent * 0.34, fitDist);
        camera.lookAt(0, 0, 0);

        renderer.render(scene, camera);
        if (!cancelled) {
          setWebglReady(true);
        }

        let lastTime = performance.now();
        const tick = () => {
          if (cancelled || !renderer || !camera || !hostEl.isConnected) return;
          try {
            const now = performance.now();
            const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
            lastTime = now;

            if (mixer) {
              mixer.update(dt);
            }
            pivot.rotation.y += dt * 0.44;
            renderer.render(scene, camera);
          } catch {
            cleanupThree();
            if (!cancelled) setWebglReady(false);
            return;
          }

          if (isSoftGl) {
            animId = window.setTimeout(tick, 75);
          } else {
            animId = requestAnimationFrame(tick);
          }
        };

        if (isSoftGl) {
          animId = window.setTimeout(tick, 75);
        } else {
          animId = requestAnimationFrame(tick);
        }
      } catch {
        cleanupThree();
        if (!cancelled) setWebglReady(false);
      }
    };

    let loadedTemplate: NormalizedIcyDragonTemplate | null = null;

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (cancelled) return;
        const nw = hostEl.clientWidth;
        const nh = hostEl.clientHeight;
        if (nw <= 0 || nh <= 0) return;
        if (!renderer && loadedTemplate) {
          mountWithTemplate(loadedTemplate);
        } else if (renderer && camera) {
          renderer.setSize(nw, nh, false);
          camera.aspect = nw / Math.max(1, nh);
          camera.updateProjectionMatrix();
        }
      });
      resizeObserver.observe(hostEl);
    }

    const startLoadAndMount = async () => {
      try {
        const cached = getCachedIcyDragonModelTemplate();
        const tpl = cached || (await loadIcyDragonModelTemplate(4));
        if (cancelled || !tpl) {
          if (!cancelled) setWebglReady(false);
          return;
        }
        loadedTemplate = tpl;
        if (hostEl.clientWidth > 0 && hostEl.clientHeight > 0) {
          mountWithTemplate(tpl);
        }
      } catch {
        if (!cancelled) setWebglReady(false);
      }
    };

    void startLoadAndMount();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      cleanupThree();
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Crisp 2D SVG Fallback (always available if WebGL is unavailable or GLB not yet loaded) */}
      <div
        className={`absolute inset-0 flex items-center justify-center transition-opacity duration-300 ${
          webglReady ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <svg
          viewBox="0 0 280 116"
          className="h-full w-full"
          fill="none"
          aria-hidden="true"
        >
          {/* Frostige Marschspur */}
          <line
            x1="18"
            y1="82"
            x2="262"
            y2="34"
            stroke={routeColor}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={dashArray}
            opacity="0.88"
          />
          <circle cx="24" cy="81" r="5" fill="#4ade80" opacity="0.85" />
          <circle cx="258" cy="35" r="6" fill={accentHex} opacity="0.92" />

          {/* Frost-Aura unter dem Drachen */}
          <ellipse
            cx="144"
            cy="68"
            rx="50"
            ry="16"
            fill="rgba(56,189,248,0.12)"
            stroke={routeColor}
            strokeWidth="1.6"
            opacity="0.55"
          />

          {/* Stilisierter 2D-Eisdrache (Fallback-Silhouette) */}
          <g transform="translate(86 16)">
            {/* Linker & rechter Eisflügel */}
            <path
              d="M52 44 L16 14 L28 32 L10 28 L34 46 Z"
              fill="#0284c7"
              fillOpacity="0.85"
              stroke="#bae6fd"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M64 38 L94 8 L88 26 L108 22 L76 44 Z"
              fill="#0ea5e9"
              fillOpacity="0.9"
              stroke="#e0f2fe"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* Schwanz */}
            <path
              d="M44 50 Q22 58 6 70 Q24 66 48 56 Z"
              fill="#0369a1"
              stroke="#7dd3fc"
              strokeWidth="1.3"
            />
            {/* Körper, Hals & gehörnter Kopf */}
            <path
              d="M42 48 L66 36 L86 30 L96 24 L91 34 L82 40 L64 52 Z"
              fill="#0c4a6e"
              stroke="#bae6fd"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Eiskamm & Auge */}
            <path
              d="M52 41 L57 33 L62 38 L68 30 L72 35"
              stroke="#e0f2fe"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="88" cy="30" r="1.8" fill="#f0f9ff" />
          </g>
        </svg>
      </div>

      {/* 3D WebGL Preview Container */}
      <div
        ref={hostRef}
        className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${
          webglReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />
    </div>
  );
};
