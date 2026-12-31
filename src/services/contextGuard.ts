/**
 * Holt eine 3D-Ansicht zurück, der das Gerät die Grafik entzogen hat. Handys tun das bei knappem Speicher oder während
 * die Seite im Hintergrund liegt. Ohne Hilfe bleibt das Bild schwarz, bis jemand die Seite neu lädt.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { closeRenderer } from './gpuMemory';

/** So oft wird nachgesehen. HIER ANPASSEN: kürzer hilft schneller, lässt dem Gerät aber weniger Zeit für die eigene Rückgabe. */
export const GUARD_EVERY_MS = 1500;
/** So viele neue Zeichenflächen werden versucht, bevor der Hinweis zum Neuladen kommt. */
export const GUARD_TRIES = 3;

type Renderer = Pick<THREE.WebGLRenderer, 'getContext' | 'domElement'>;

export type GuardResult = 'restored' | 'rebuilt' | 'failed';

export interface GuardHost<R extends Renderer> {
  current(): R | null;
  /** Ansicht offen und Seite im Vordergrund? Nur dann lohnt eine neue Zeichenfläche. */
  active(): boolean;
  /** Neue, fertig eingestellte Zeichenfläche (noch nicht eingehängt). Darf werfen. */
  create(): R;
  close(renderer: R): void;
  /** Neue Zeichenfläche übernehmen. */
  swap(fresh: R): void;
  /** Berechnete Bilder (Umgebungslicht) sind mit der alten Grafik verloren: neu anlegen. */
  refresh(): void;
  report(result: GuardResult, lostMs: number): void;
}

const isLost = (r: Renderer) => r.getContext().isContextLost();

/**
 * Liefert die Prüfung, die regelmäßig laufen muss. Sie fragt die Grafik selbst, weil das Ereignis im Hintergrund
 * verloren gehen kann. Erst beim zweiten Mal in Folge wird neu gebaut: Oft gibt das Gerät die Grafik selbst zurück.
 */
export function createContextGuard<R extends Renderer>(host: GuardHost<R>, now: () => number = () => performance.now()) {
  let lostAt: number | null = null;
  let seen = 0;
  let tries = 0;

  const done = (result: GuardResult) => {
    host.report(result, now() - (lostAt ?? now()));
    lostAt = null;
    seen = 0;
    tries = 0;
  };

  const check = (): void => {
    const renderer = host.current();
    if (!renderer || tries >= GUARD_TRIES) return;
    if (!isLost(renderer)) {
      if (lostAt === null) return;
      host.refresh();
      done('restored');
      return;
    }
    lostAt ??= now();
    if (!host.active()) {
      seen = 0;
      return;
    }
    seen += 1;
    if (seen < 2) return;
    let fresh: R | null = null;
    try {
      fresh = host.create();
      if (isLost(fresh)) throw new Error('context lost');
      host.swap(fresh);
      host.refresh();
      host.close(renderer);
      done('rebuilt');
    } catch {
      if (fresh && host.current() !== fresh) host.close(fresh);
      seen = 0;
      tries += 1;
      if (tries >= GUARD_TRIES) host.report('failed', now() - lostAt);
    }
  };

  return {
    check,
    /** Das Gerät hat die Grafik weggenommen, auch wenn sie bis zur nächsten Prüfung schon zurück ist. */
    noteLost: () => {
      lostAt ??= now();
    }
  };
}

/** Umgebungslicht für glänzende Oberflächen. */
export function roomEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return texture;
}

let noticeShown = false;
/** Letzter Ausweg: Das Gerät gibt keine Grafik mehr her, nur Neuladen hilft. */
function showReloadNotice(): void {
  if (noticeShown) return;
  noticeShown = true;
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.style.cssText =
    'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9000;width:min(320px,86vw);padding:18px;border-radius:14px;background:#1d1613;border:1px solid #b45309;color:#fef3c7;text-align:center;font-size:14px;line-height:1.45';
  const text = document.createElement('p');
  text.textContent = 'Dein Gerät zeigt die 3D-Ansicht gerade nicht mehr an. Lade das Spiel neu, dein Dorf ist gespeichert.';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn-primary';
  button.style.cssText = 'margin-top:14px;width:100%;min-height:44px';
  button.textContent = 'Neu laden';
  button.addEventListener('click', () => location.reload());
  box.append(text, button);
  document.body.append(box);
}

export interface ViewGuard {
  name: string;
  mount: HTMLElement;
  scene: THREE.Scene;
  renderer(): THREE.WebGLRenderer | null;
  visible(): boolean;
  create(): THREE.WebGLRenderer;
  /** Neue Zeichenfläche merken und die Größe an das Fenster anpassen. */
  adopt(fresh: THREE.WebGLRenderer): void;
  report(name: string, result: GuardResult, lostMs: number): void;
}

/** Überwacht eine Ansicht, solange die Seite offen ist. Liefert eine Prüfung für den Moment des Einblendens. */
export function guardView(view: ViewGuard): () => void {
  const watch = (r: THREE.WebGLRenderer | null) => r?.domElement.addEventListener('webglcontextlost', () => guard.noteLost());
  const guard = createContextGuard<THREE.WebGLRenderer>({
    current: view.renderer,
    active: () => view.visible() && document.visibilityState === 'visible',
    create: view.create,
    close: closeRenderer,
    swap: (fresh) => {
      view.mount.append(fresh.domElement);
      view.adopt(fresh);
      watch(fresh);
    },
    refresh: () => {
      view.scene.environment?.dispose();
      view.scene.environment = roomEnvironment(view.renderer()!);
    },
    report: (result, lostMs) => {
      view.report(view.name, result, lostMs);
      if (result === 'failed') showReloadNotice();
    }
  });
  watch(view.renderer());
  window.setInterval(guard.check, GUARD_EVERY_MS);
  return guard.check;
}
