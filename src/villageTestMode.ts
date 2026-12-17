/**
 * Testschalter für das Dorf: zeigt das Signalfeuer in einer bestimmten Ausbaustufe und mit einem
 * bestimmten Feuerzustand (aus, normal, max), ohne den Spielstand zu ändern. Nur die Anzeige wird verändert.
 * Aufruf: Adresse mit `?dorftest=1` öffnen, dann erscheint links oben ein kleines Feld.
 */

export type FireTestMode = 'aus' | 'normal' | 'max';

export interface VillageOverride {
  /** Signalfeuer-Stufe, die gezeigt wird (1, 5, 10, 15, 20, 25) oder `null` = echte Stufe */
  level: number | null;
  /** Feuerzustand oder `null` = echter Zustand */
  fire: FireTestMode | null;
}

export const villageOverride: VillageOverride = { level: null, fire: null };

/** Wird nach jedem Klick im Testfeld am Fenster ausgelöst (die Weltkarte zeichnet dann neu). */
export const VILLAGE_OVERRIDE_EVENT = 'ashvale-village-override';

/** Gebäude mit 3D-Modellen, deren Stufe das Testfeld umstellt. */
const TEST_BUILDINGS = ['bonfire', 'graveyard', 'hero_cave', 'hunter', 'hut', 'lumber', 'marketplace', 'quarry', 'scout', 'warehouse'];

export const TEST_LEVELS = [1, 5, 10, 15, 20, 25];

interface SnapshotLike {
  ember: number;
  overheat: boolean;
  autoFeedActive: boolean;
  buildings: { id: string; level: number; isBuilding?: boolean }[];
}

/** Reine Funktion: liefert eine Kopie mit den Testwerten, der echte Schnappschuss bleibt unverändert. */
export function applyVillageOverride<T extends SnapshotLike>(snap: T, o: VillageOverride): T {
  if (o.level === null && o.fire === null) return snap;
  const out = { ...snap, buildings: snap.buildings.map((b) => ({ ...b })) } as T;
  if (o.level !== null) {
    for (const b of out.buildings) {
      if (!TEST_BUILDINGS.includes(b.id)) continue;
      Object.assign(b, { level: o.level, isBuilding: false, isLocked: false, isVisible: true });
    }
  }
  if (o.fire === 'aus') {
    out.autoFeedActive = false;
    out.overheat = false;
    out.ember = Math.min(out.ember, 10);
  } else if (o.fire === 'normal') {
    out.autoFeedActive = true;
    out.overheat = false;
    out.ember = 80;
  } else if (o.fire === 'max') {
    out.autoFeedActive = true;
    out.overheat = true;
    out.ember = 100;
  }
  return out;
}

export function villageTestModeRequested(): boolean {
  try {
    return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('dorftest') === '1';
  } catch {
    return false;
  }
}

/** Kleines Feld links oben mit Knöpfen; `onChange` wird nach jedem Klick aufgerufen. */
export function mountVillageTestPanel(onChange: () => void): void {
  if (typeof document === 'undefined' || document.getElementById('village-test-panel')) return;
  const box = document.createElement('div');
  box.id = 'village-test-panel';
  box.style.cssText =
    'position:fixed;left:6px;top:70px;z-index:99999;background:rgba(20,14,10,.92);color:#f5e6c8;font:12px/1.3 system-ui,sans-serif;' +
    'padding:6px 8px;border:1px solid #c9a15a;border-radius:8px;max-width:220px;';
  const mk = (label: string, group: HTMLElement, set: () => void, isActive: () => boolean) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'margin:2px;padding:3px 7px;border-radius:5px;border:1px solid #7a5a2a;background:#3a2a18;color:inherit;cursor:pointer;';
    b.addEventListener('click', () => {
      set();
      refresh();
      onChange();
      window.dispatchEvent(new Event(VILLAGE_OVERRIDE_EVENT));
    });
    (b as HTMLButtonElement & { _active: () => boolean })._active = isActive;
    group.appendChild(b);
  };
  const title = document.createElement('div');
  title.textContent = '3D-Modelle testen';
  title.style.cssText = 'font-weight:700;margin-bottom:2px;';
  const lv = document.createElement('div');
  lv.append('Stufe:');
  const fire = document.createElement('div');
  fire.append('Feuer:');
  box.append(title, lv, fire);
  for (const n of TEST_LEVELS) mk(String(n), lv, () => (villageOverride.level = n), () => villageOverride.level === n);
  mk('echt', lv, () => (villageOverride.level = null), () => villageOverride.level === null);
  for (const m of ['aus', 'normal', 'max'] as FireTestMode[]) mk(m, fire, () => (villageOverride.fire = m), () => villageOverride.fire === m);
  mk('echt', fire, () => (villageOverride.fire = null), () => villageOverride.fire === null);
  const refresh = () => {
    box.querySelectorAll('button').forEach((el) => {
      const active = (el as HTMLButtonElement & { _active: () => boolean })._active();
      (el as HTMLElement).style.background = active ? '#b4691e' : '#3a2a18';
    });
  };
  refresh();
  document.body.appendChild(box);
}
