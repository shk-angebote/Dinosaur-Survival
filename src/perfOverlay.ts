/**
 * Messanzeige für die Handy-Leistung (Aufgabe 14).
 * Einschalten: "?perf=1" an die Adresse hängen (bleibt danach an), ausschalten: "?perf=0".
 * Zeigt Bildrate, schlechtestes Bild, Zeichenaufrufe, Dreiecke, Texturen und (in Chrome) Speicher.
 * Ist die Anzeige aus, kostet sie nichts: es läuft keine Schleife und es wird nichts gemessen.
 * Der Spielstand wird nie verändert.
 */
import type { WebGLRenderer } from 'three';

const STORAGE_KEY = 'ashvale_perf';

/** Ist die Anzeige an? "perf=1" schaltet ein, "perf=0" aus, sonst gilt der gemerkte Wert. */
export function perfEnabled(search: string, stored: string | null): { on: boolean; remember: '1' | '0' | null } {
  const param = new URLSearchParams(search).get('perf');
  if (param === '1') return { on: true, remember: '1' };
  if (param === '0') return { on: false, remember: '0' };
  return { on: stored === '1', remember: null };
}

/** Bildrate aus den Zeitstempeln der letzten Sekunde. */
export class FpsMeter {
  private times: number[] = [];

  push(nowMs: number): void {
    this.times.push(nowMs);
    const cutoff = nowMs - 1000;
    while (this.times.length > 1 && this.times[0] < cutoff) this.times.shift();
  }

  /** fps = Bilder pro Sekunde, worstMs = längster Abstand zwischen zwei Bildern in dieser Sekunde. */
  stats(): { fps: number; worstMs: number } {
    const t = this.times;
    if (t.length < 2) return { fps: 0, worstMs: 0 };
    let worst = 0;
    for (let i = 1; i < t.length; i++) worst = Math.max(worst, t[i] - t[i - 1]);
    return { fps: Math.round(((t.length - 1) * 1000) / (t[t.length - 1] - t[0])), worstMs: Math.round(worst) };
  }
}

export interface RendererSample {
  name: string;
  frame: number;
  calls: number;
  triangles: number;
  textures: number;
  geometries: number;
  width: number;
  height: number;
}

/** Ein Textzeile pro Renderer. */
export function formatRendererLine(s: RendererSample): string {
  return `${s.name}: ${s.calls} Aufrufe · ${(s.triangles / 1000).toFixed(1)}k Dreiecke · ${s.textures} Tex · ${s.geometries} Geo · ${s.width}x${s.height}`;
}

const renderers = new Map<string, WebGLRenderer>();
const lastFrame = new Map<string, number>();
let started = false;

function sample(name: string, r: WebGLRenderer): RendererSample {
  return {
    name,
    frame: r.info.render.frame,
    calls: r.info.render.calls,
    triangles: r.info.render.triangles,
    textures: r.info.memory.textures,
    geometries: r.info.memory.geometries,
    width: r.domElement.width,
    height: r.domElement.height,
  };
}

function start(): void {
  if (started || typeof document === 'undefined') return;
  started = true;
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;left:4px;top:4px;z-index:100000;pointer-events:none;background:rgba(0,0,0,.72);color:#9f9;' +
    'font:11px/1.35 monospace;padding:4px 6px;border-radius:4px;white-space:pre;max-width:96vw';
  document.body.appendChild(box);

  const meter = new FpsMeter();
  const loop = (t: number) => {
    meter.push(t);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  setInterval(() => {
    const { fps, worstMs } = meter.stats();
    const lines = [`${fps} FPS · schlechtestes Bild ${worstMs} ms`];
    for (const [name, r] of renderers) {
      const s = sample(name, r);
      // Ansichten, die seit der letzten Messung nichts gezeichnet haben, sind als "ruht" markiert
      lines.push(formatRendererLine(s) + (lastFrame.get(name) === s.frame ? ' · ruht' : ''));
      lastFrame.set(name, s.frame);
    }
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const heap = mem ? ` · JS ${Math.round(mem.usedJSHeapSize / 1048576)} MB` : '';
    lines.push(`Fenster ${innerWidth}x${innerHeight} · Pixeldichte ${devicePixelRatio}${heap}`);
    box.textContent = lines.join('\n');
  }, 500);
}

/** Kurzfassung der Ansicht, die gerade zeichnet, für die Absturzmeldung. `seen` merkt sich die Bildzähler zwischen zwei Aufrufen. */
export function activeViewLine(seen: Map<string, number>, seconds: number): string {
  let line = '';
  for (const [name, r] of renderers) {
    const s = sample(name, r);
    const frames = s.frame - (seen.get(name) ?? s.frame);
    seen.set(name, s.frame);
    if (frames > 0) line = `${name} ${Math.round(frames / seconds)}fps ${s.calls}c ${s.textures}tex ${s.geometries}geo`;
  }
  return line;
}

/** Meldet einen 3D-Renderer an. Die Anzeige startet nur, wenn sie eingeschaltet ist. */
export function registerPerfRenderer(name: string, renderer: WebGLRenderer): void {
  if (typeof window === 'undefined') return;
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    /* Speicher gesperrt: dann gilt nur die Adresse */
  }
  const { on, remember } = perfEnabled(window.location.search, stored);
  if (remember) {
    try {
      window.localStorage.setItem(STORAGE_KEY, remember);
    } catch {
      /* egal */
    }
  }
  renderers.set(name, renderer);
  if (on) start();
}
