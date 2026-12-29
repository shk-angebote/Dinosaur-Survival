// Ausfallmeldung: prüft beide Welten über die öffentliche Adresse und meldet „alles gut“ an Healthchecks.io.
// Antwortet eine Welt nicht, bleibt die Meldung aus. Nach 5 Minuten Stille schickt der Dienst die Nachricht,
// also auch dann, wenn der ganze Server weg ist. Anleitung: docs/sicherung.md
// WACHE_WELTEN = Adressen mit Leerzeichen getrennt, WACHE_MELDEN = Meldeadresse (steht nur in /etc/ashvale-wache.env)
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const holen = (url) => fetch(url, { signal: AbortSignal.timeout(10_000), cache: 'no-store' });

/** Liefert die Störungen; leer = beide Welten antworten richtig. */
export async function stoerungen(welten, abruf = holen) {
  const liste = await Promise.all(welten.map(async (url) => {
    try {
      const r = await abruf(url);
      if (!r.ok) return `${url}: Antwort ${r.status}`;
      const d = await r.json();
      return d.ok === true && d.service === 'dinosaur-survival-server' ? '' : `${url}: unerwartete Antwort`;
    } catch (e) { return `${url}: ${e.cause?.code || e.message}`; }
  }));
  return liste.filter(Boolean);
}

export async function wache({ welten, melden, abruf = holen }) {
  if (!welten.length || !melden) throw new Error('WACHE_WELTEN oder WACHE_MELDEN fehlt');
  const fehler = await stoerungen(welten, abruf);
  if (fehler.length) return fehler;
  try {
    const r = await abruf(melden);
    return r.ok ? [] : [`Meldung nicht angenommen: ${r.status}`];
  } catch (e) { return [`Meldung nicht angekommen: ${e.cause?.code || e.message}`]; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fehler = await wache({ welten: (process.env.WACHE_WELTEN || '').split(/\s+/).filter(Boolean), melden: process.env.WACHE_MELDEN }).catch((e) => [e.message]);
  for (const f of fehler) console.error(f);
  process.exitCode = fehler.length ? 1 : 0;
}
