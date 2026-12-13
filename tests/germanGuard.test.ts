/**
 * Wächter gegen neuen deutschen Text ohne Übersetzung.
 *
 * Durchsucht den Quelltext nach deutschen Textstücken. Jedes muss übersetzt werden (Zeile in einer
 * der uiText*-Tabellen oder t('…')-Schlüssel) oder schon in tests/fixtures/german-known.txt stehen.
 * Die Liste neu schreiben: UPDATE_GERMAN_KNOWN=1 setzen und den Test laufen lassen.
 *
 * Grenze: erkannt wird nur Text mit Umlauten oder typischen deutschen Wörtern.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tm } from '../src/shared/mailI18n.ts';

const KNOWN = 'tests/fixtures/german-known.txt';
const GERMAN =
  /[äöüÄÖÜß]|\b(der|das|und|nicht|ist|ein|eine|dein|deine|du|mit|für|bitte|wurde|kein|keine|noch|nur|von|zum|zur|bei|auf|genug)\b/i;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    // Die Übersetzungstabellen selbst enthalten naturgemäß Deutsch.
    return /\.(ts|tsx|js)$/.test(e.name) && !/^(i18n|uiText|mailI18n)/.test(e.name) ? [full] : [];
  });
}

/** Zerlegt Quelltext ohne Kommentare in die Textstücke zwischen Anführungszeichen, Tags und Klammern. */
export function germanSegments(source: string): string[] {
  return source
    .replace(/(^|[\s{(;])\/\*[\s\S]*?\*\//g, '$1')
    .split(/\r?\n/)
    .map((line) => line.replace(/(^|[^:\\'"`])\/\/.*$/, '$1').replace(/\$\{[^{}]*\}/g, '5'))
    .flatMap((line) => line.split(/['"`<>{}]/))
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((part) => part.length > 2 && GERMAN.test(part));
}

test('die Suche findet deutschen Text und übergeht Kommentare', () => {
  const found = germanSegments("// Überschrift\nconst a = 'Nicht genug Holz.'; /* für später */\n<p>Zurück</p>");
  assert.deepEqual(found, ['Nicht genug Holz.', 'Zurück']);
});

test('kein neuer deutscher Text ohne Übersetzung', () => {
  const found = new Set<string>();
  for (const file of [...sourceFiles('src'), 'server.ts']) {
    for (const part of germanSegments(fs.readFileSync(file, 'utf8'))) {
      if (tm(part, 'en') === part) found.add(part);
    }
  }
  if (process.env.UPDATE_GERMAN_KNOWN) fs.writeFileSync(KNOWN, [...found].sort().join('\n') + '\n');
  const known = new Set(fs.existsSync(KNOWN) ? fs.readFileSync(KNOWN, 'utf8').split(/\r?\n/) : []);
  const fresh = [...found].filter((part) => !known.has(part));
  assert.deepEqual(
    fresh,
    [],
    'Neuer deutscher Text ohne Übersetzung. Bitte in eine src/shared/uiText*.ts eintragen (8 Sprachen).'
  );
});
