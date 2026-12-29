// Sicherung außerhalb des Servers. Anleitung: docs/sicherung.md
//   packen  (auf dem Server, jede Nacht): beide Welten, Postfächer und Geschenkcodes in ein Paket
//   holen   (auf dem PC, täglich): neuestes Paket abholen, prüfen, ablegen, Altes aufräumen
//   pruefen (überall): ein vorhandenes Paket prüfen
// Braucht nur Node 24 und tar, keine Zusatzpakete.
// Beim Holen zählt nur der angegebene Schlüssel, nicht die SSH-Einstellungen des PCs (-F none).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const TAG = 86_400_000;
const NAME = /^ashvale-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})\.tar\.gz$/;
const AUF_DEM_SERVER = 7;
const TAGE = 30;
const MONATE = 12;

const nameFuer = (ms) => `ashvale-${new Date(ms).toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}.tar.gz`;
const zeitAus = (name) => { const m = NAME.exec(name); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN; };
const summe = (datei) => createHash('sha256').update(readFileSync(datei)).digest('hex');
const pakete = (ordner) => readdirSync(ordner).filter((n) => NAME.test(n)).sort().reverse();
const warte = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// Auf dem PC das tar von Windows: Das aus Git hält „G:“ für einen anderen Rechner
const TAR = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe') : 'tar';
function tar(args, cwd) {
  const r = spawnSync(TAR, args, { cwd, encoding: 'utf8' });
  if (r.error || r.status !== 0) throw new Error(`tar: ${r.error?.message || r.stderr}`);
}

function alleDateien(ordner, vor = '') {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? alleDateien(path.join(ordner, e.name), `${vor}${e.name}/`) : [vor + e.name]));
}

/** Öffnet eine Kopie der Welt, prüft sie und zählt Spieler und Allianzen. */
function zaehlen(datei) {
  const db = new DatabaseSync(datei, { readOnly: true });
  try {
    const ok = db.prepare('pragma integrity_check').get().integrity_check;
    if (ok !== 'ok') throw new Error(`Datenbank beschädigt: ${ok}`);
    const n = (t) => db.prepare(`select count(*) c from ${t}`).get().c;
    return { players: n('players'), alliances: n('alliances') };
  } finally { db.close(); }
}

/** Kopiert die Welt, ohne sie zu sperren: Schreibt der Spielserver gerade, wird es noch einmal versucht. */
function weltKopieren(von, nach, pause) {
  const db = path.join(von, 'world.db');
  const stand = () => { const s = statSync(db); return `${s.mtimeMs}/${s.size}/${existsSync(`${db}-journal`)}`; };
  let fehler;
  for (let i = 0; i < 20; i++) {
    if (i) warte(pause);
    const vorher = stand();
    if (vorher.endsWith('true')) continue;
    copyFileSync(db, path.join(nach, 'world.db'));
    if (stand() !== vorher) continue;
    try { return zaehlen(path.join(nach, 'world.db')); } catch (e) { fehler = e; }
  }
  throw fehler || new Error(`${db} wird ununterbrochen beschrieben`);
}

export function packen({ welten, ziel, now = Date.now(), pause = 500 }) {
  mkdirSync(ziel, { recursive: true });
  const arbeit = mkdtempSync(path.join(os.tmpdir(), 'ashvale-paket-'));
  try {
    const info = { erstellt: new Date(now).toISOString(), welten: {}, dateien: {} };
    for (const [name, ordner] of Object.entries(welten)) {
      const nach = path.join(arbeit, name);
      mkdirSync(nach);
      info.welten[name] = weltKopieren(ordner, nach, pause);
      for (const teil of ['mail', 'gift-codes.json', 'moderation.json', 'reset-sicherungen']) if (existsSync(path.join(ordner, teil))) cpSync(path.join(ordner, teil), path.join(nach, teil), { recursive: true });
    }
    for (const f of alleDateien(arbeit)) info.dateien[f] = summe(path.join(arbeit, f));
    writeFileSync(path.join(arbeit, 'inhalt.json'), JSON.stringify(info, null, 1));
    const datei = path.join(ziel, nameFuer(now));
    const halb = path.join(arbeit, '..', `${path.basename(arbeit)}.tar.gz`);
    try {
      tar(['-czf', halb, 'inhalt.json', ...Object.keys(welten)], arbeit);
      copyFileSync(halb, `${datei}.neu`);
    } finally { rmSync(halb, { force: true }); }
    chmodSync(`${datei}.neu`, 0o640);
    renameSync(`${datei}.neu`, datei);
    for (const alt of pakete(ziel).slice(AUF_DEM_SERVER)) rmSync(path.join(ziel, alt));
    return datei;
  } finally { rmSync(arbeit, { recursive: true, force: true }); }
}

/** Packt aus, vergleicht jede Prüfsumme und öffnet beide Datenbanken. Wirft bei jeder Abweichung. */
export function pruefen(datei) {
  const arbeit = mkdtempSync(path.join(os.tmpdir(), 'ashvale-pruefen-'));
  try {
    tar(['-xzf', path.resolve(datei), '-C', arbeit]);
    const info = JSON.parse(readFileSync(path.join(arbeit, 'inhalt.json'), 'utf8'));
    const da = alleDateien(arbeit).filter((f) => f !== 'inhalt.json').sort();
    if (JSON.stringify(da) !== JSON.stringify(Object.keys(info.dateien).sort())) throw new Error('Im Paket fehlen Dateien');
    for (const f of da) if (summe(path.join(arbeit, f)) !== info.dateien[f]) throw new Error(`Prüfsumme falsch: ${f}`);
    for (const [name, soll] of Object.entries(info.welten)) {
      if (JSON.stringify(zaehlen(path.join(arbeit, name, 'world.db'))) !== JSON.stringify(soll)) throw new Error(`${name}: Anzahl stimmt nicht`);
    }
    return info;
  } finally { rmSync(arbeit, { recursive: true, force: true }); }
}

/** Welche Pakete bleiben: die 30 neuesten Tage und der erste Stand jedes Monats für ein Jahr. */
export function behalten(namen, now = Date.now()) {
  const sortiert = namen.filter((n) => NAME.test(n)).sort().reverse();
  const bleibt = new Set();
  const tage = new Set();
  for (const n of sortiert) {
    const tag = n.slice(8, 16);
    if (tage.size >= TAGE && !tage.has(tag)) break;
    if (!tage.has(tag)) { tage.add(tag); bleibt.add(n); }
  }
  const heute = new Date(now);
  const grenze = Date.UTC(heute.getUTCFullYear(), heute.getUTCMonth() - (MONATE - 1), 1);
  const monate = new Map();
  for (const n of sortiert) if (zeitAus(n) >= grenze) monate.set(n.slice(8, 14), n);
  for (const n of monate.values()) bleibt.add(n);
  return bleibt;
}

export function ablegen(inhalt, ordner, now = Date.now()) {
  mkdirSync(ordner, { recursive: true });
  const neu = path.join(ordner, 'wird-geprueft.tmp');
  try {
    writeFileSync(neu, inhalt);
    const info = pruefen(neu);
    const erstellt = Date.parse(info.erstellt);
    const datei = path.join(ordner, nameFuer(erstellt));
    renameSync(neu, datei);
    const bleibt = behalten(readdirSync(ordner), now);
    for (const n of pakete(ordner)) if (!bleibt.has(n)) rmSync(path.join(ordner, n));
    return { datei, info, veraltet: now - erstellt > 2 * TAG };
  } finally { rmSync(neu, { force: true }); }
}

function holen({ server, schluessel, ordner }) {
  const r = spawnSync('ssh', ['-T', '-F', 'none', '-i', schluessel, '-o', 'IdentityAgent=none', '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20', server], { maxBuffer: 1 << 30, timeout: 600_000, windowsHide: true });
  if (r.error || r.status !== 0) throw new Error(`Server nicht erreichbar: ${r.error?.message || String(r.stderr).trim()}`);
  return ablegen(r.stdout, ordner);
}

/** Adresse des Wächters, der sich meldet, wenn tagelang keine Sicherung ankommt. Ohne Datei: aus. */
export function adresseLesen(ordner) {
  const datei = path.join(ordner, 'meldeadresse.txt');
  return existsSync(datei) ? readFileSync(datei, 'utf8').trim() : '';
}

/** Meldet eine frische Sicherung. Klappt das nicht, bleibt die Sicherung trotzdem gültig. */
export async function sicherungMelden({ ordner, veraltet, abruf = (url) => fetch(url, { signal: AbortSignal.timeout(10_000) }) }) {
  const url = adresseLesen(ordner);
  if (!url || veraltet) return '';
  try { const r = await abruf(url); return r.ok ? '' : `Meldung nicht angenommen: ${r.status}`; } catch (e) { return `Meldung nicht angekommen: ${e.message}`; }
}

async function befehl([was, ...rest]) {
  const wert = (n) => { const i = rest.indexOf(`--${n}`); if (i < 0) throw new Error(`--${n} fehlt`); return rest[i + 1]; };
  if (was === 'packen') return console.log('Paket:', packen({ welten: { welt1: wert('welt1'), welt2: wert('welt2') }, ziel: wert('ziel') }));
  if (was === 'pruefen') return console.log(JSON.stringify(pruefen(rest[0]).welten));
  if (was !== 'holen') throw new Error('Befehle: packen, holen, pruefen');
  const ordner = wert('ordner');
  mkdirSync(ordner, { recursive: true });
  const zeile = (t) => { console.log(t); appendFileSync(path.join(ordner, 'protokoll.txt'), `${new Date().toLocaleString('de-DE')}  ${t}\n`); };
  try {
    const { datei, info, veraltet } = holen({ server: wert('server'), schluessel: wert('schluessel'), ordner });
    const text = Object.entries(info.welten).map(([n, w]) => `${n}: ${w.players} Spieler, ${w.alliances} Allianzen`).join(' | ');
    zeile(`${veraltet ? 'ACHTUNG, Paket ist älter als 2 Tage' : 'OK'}  ${path.basename(datei)}  ${text}`);
    if (veraltet) process.exitCode = 1;
    const hinweis = await sicherungMelden({ ordner, veraltet });
    if (hinweis) zeile(`HINWEIS  ${hinweis}`);
  } catch (e) { zeile(`FEHLER  ${e.message}`); process.exitCode = 1; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await befehl(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
