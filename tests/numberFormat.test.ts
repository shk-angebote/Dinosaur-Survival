/** Zahlen in den Fenstern: Nachkommastellen mit Komma, wie überall im Spiel („3,5 %“ statt „3.5%“). */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EventCalendarView } from '../src/components/EventCalendarView.tsx';
import { SUPPORTED_LANGUAGES, getLanguage, setLanguage, t } from '../src/shared/i18n.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { fn, source } from './fixtures/gameRuntime.ts';

const windows = () => readdirSync('src/components', { recursive: true }).map(String).filter((file) => file.endsWith('.tsx'));

test('Kein Fenster zeigt Nachkommastellen mit Punkt', () => {
  const wrong = windows().flatMap((file) => {
    // Breiten von Balken sind keine Anzeige, dort muss der Punkt stehen
    const source = readFileSync(`src/components/${file}`, 'utf8').replace(/width:\s*`[^`]*`/g, '');
    return [...source.matchAll(/.*\.toFixed\([1-9]\)(?!\.replace\('\.', ','\)).*/g)].map((m) => `${file}: ${m[0].trim()}`);
  });
  assert.deepEqual(wrong, []);
});

test('Sterne der Helden stehen mit Komma da („★ 5,0“)', () => {
  const stars = [...source.matchAll(/(?:activeEffStars|getHeroEffectiveStars\(\w+\))\.toFixed\(1\)[^\s})]*/g)].map((m) => m[0]);
  assert.ok(stars.length >= 3, String(stars));
  for (const call of stars) assert.match(call, /\.toFixed\(1\)\.replace\('\.',/);
  assert.doesNotMatch(source, /★ \d\.\d/);
});

test('Tausender stehen überall mit Punkt, egal welche Sprache der Browser hat', () => {
  const files = [...windows().map((file) => `src/components/${file}`), 'src/game/gameRuntime.js'];
  const wrong = files.flatMap((file) => readFileSync(file, 'utf8').split('\n').flatMap((line, i) => (line.includes('.toLocaleString()') ? [`${file}:${i + 1}`] : [])));
  assert.deepEqual(wrong, []);
});

test('Vorräte stehen nicht als nackte Zahl da („83.490“ statt „83490“)', () => {
  const wrong = windows().flatMap((file) => [...readFileSync(`src/components/${file}`, 'utf8').matchAll(/\{Math\.floor\((?:resources|warehouse)\.\w+\)\}/g)].map((m) => `${file}: ${m[0]}`));
  assert.deepEqual(wrong, []);
});

test('Zahlen unter 10.000 haben einen Tausenderpunkt, darüber wird gekürzt', () => {
  const { fmtNum, fmtRate } = new Function(`${fn('fmtNum')}\n${fn('fmtRate')}\nreturn { fmtNum, fmtRate };`)();
  assert.deepEqual([0, 999, 5842.7, 9999, 10_000, 113_300, 2_500_000].map(fmtNum), ['0', '999', '5.842', '9.999', '10,0k', '113,3k', '2,5M']);
  assert.deepEqual([0, 75, 1234, -2100].map(fmtRate), ['0/m', '+75/m', '+1.234/m', '-2.100/m']);
});

test('Schild der Ausbildungsgebäude: Stufe und Soldaten, kurz wie bei den anderen Gebäuden', () => {
  const sign = source.match(/else if \(def\.troopType\) \{\s*const cnt = [^\n]*\s*metaText = `([^`]*)`/)?.[1] ?? '';
  assert.equal(sign, "St. ${bState.level} · ${cnt.toLocaleString('de-DE')} Soldaten");
  for (const { code } of SUPPORTED_LANGUAGES) if (code !== 'de') assert.doesNotMatch(tm('St. 12 · 5.846 Soldaten', code), /St\.|Soldaten$/, code);
});

test('Kopfzeile der Allianz: Jede Zahl hat eine Beschriftung', () => {
  const subtitle = readFileSync('src/components/AllianceDashboard.tsx', 'utf8').match(/className="ali-subtitle">\s*\{myAlliance\s*\? `([^\n]*)`\n/)?.[1] ?? '';
  const numbers = subtitle.split(' · ').filter((part) => /memberCount|totalSkillLevels/.test(part));
  assert.equal(numbers.length, 2, subtitle);
  for (const part of numbers) assert.match(part, /^\$\{t\('alliance\.tab\.\w+'\)\} /);
});

test('Spieler in der Nähe: ganze Felder, Kampfkraft als „KK“, und jede Zeile ist übersetzt', () => {
  const source = readFileSync('src/components/MultiplayerHubDrawer.tsx', 'utf8');
  assert.doesNotMatch(source, /Macht \{|Grid \[/);
  for (const line of ['Urzeit-Zitadelle (St. 20) · 5.000 KK', '648 Felder · [867, 126]', 'Signalfeuer St. 20 · 5.000 KK · [224, 47]']) {
    for (const { code } of SUPPORTED_LANGUAGES) {
      if (code !== 'de') assert.doesNotMatch(tm(line, code), /Zitadelle|Felder|Signalfeuer|St\.|KK/, `${code}: ${tm(line, code)}`);
    }
  }
});

test('Spielfeld und Karte: Truppenzahlen, Kampfkraft und Saphire haben einen Tausenderpunkt', () => {
  const formatted = /fmt[A-Z]\w*\(|toLocaleString|'/;
  const wrong = [
    ...source.matchAll(/\$\{([^{}`]*)\}(?:<\/\w+>)? (?:Soldaten|Einheiten|Kampfkraft|KK|Saphire)\b/g),
    // „Marschgröße: 4.071 von 5.000“, „Gewählt: 1.200 / 4.071 frei“, „(4.071 gewählt)“, „Soldaten (−1.200)“
    ...source.matchAll(/(?:Marschgröße: |Besatzung: |Gewählt: |Soldaten \(|\(−)\$\{([^{}`]*)\}/g),
  ].filter((m) => !formatted.test(m[1])).map((m) => m[0]);
  assert.deepEqual(wrong, []);
  const fmtInt = new Function(`${fn('fmtInt')}\nreturn fmtInt;`)();
  assert.deepEqual([0, 71.9, 4071, 317_099, undefined].map(fmtInt), ['0', '71', '4.071', '317.099', '0']);
});

test('Marschkarte: Auch der Sturmangriff auf den Vulkan ist übersetzt', () => {
  for (const { code } of SUPPORTED_LANGUAGES) {
    if (code !== 'de') assert.doesNotMatch(tm('Sturmangriff (3 Helden · 4.071 Soldaten)', code), /Sturmangriff/, code);
  }
});

test('Fenster: Mengen, Kosten und Truppen stehen nicht als nackte Zahl da', () => {
  const name = '(?:[\\w?]+\\.)*(?:\\w*[aA]mount|\\w*Amt|amt|meat|wood|stone|fur|sapphires|slinger|clubman|dinorider|\\w*[tT]roops|\\w*Stock|stock|unitBasePower|effectiveUnitPower|\\w*[cC]apacity|marchLimit|totalSelected|haveInStorage)';
  const wrong = windows().filter((file) => file !== 'VillageTrainingWidget.tsx').flatMap((file) =>
    readFileSync(`src/components/${file}`, 'utf8').split('\n').flatMap((line, i) =>
      // „attr={wert}“ ist keine Anzeige, und Schlüssel oder Klassen auch nicht
      /key=|className=|id=|console\./.test(line) ? [] : [...line.matchAll(new RegExp(`(?<!=)\\{${name}\\}`, 'g'))].map((m) => `${file}:${i + 1}: ${m[0]}`)));
  assert.deepEqual(wrong, []);
});

test('Eingesetzte Zahlen bekommen in jeder Sprache Punkt und Komma, Namen von Spielern bleiben unverändert', () => {
  const before = getLanguage();
  try {
    for (const { code } of SUPPORTED_LANGUAGES) {
      setLanguage(code);
      assert.match(t('ev.buff.unitsStationed', { count: 4071 }), /4\.071/, code);
      assert.match(t('ev.chart.aboveTarget', { diff: '306.704', pct: 3050 }), /3\.050/, code);
    }
    assert.equal(t('gibt.es.nicht', { n: 12.5, m: 7 }, '{n} % von {m}'), '12,5 % von 7');
    assert.equal(t('gibt.es.nicht', { name: 'A$&B 1234' }, 'Hallo {name}'), 'Hallo A$&B 1234');
  } finally {
    setLanguage(before);
  }
});

test('Eventkalender: Wochentag in der Sprache des Spiels, Datum und Uhrzeit überall gleich', () => {
  const before = getLanguage();
  const at = new Date(2026, 11, 28, 13, 5).getTime(); // Montag, Ortszeit
  const days: Record<string, RegExp> = { de: /Mo/, en: /Mon/, tr: /Pzt/, fr: /lun/, pl: /pon/, nl: /ma/, ko: /월/, zh: /周一|週一/ };
  try {
    for (const { code } of SUPPORTED_LANGUAGES) {
      setLanguage(code);
      const html = renderToStaticMarkup(createElement(EventCalendarView, { entries: [{ id: 'x', kind: 'market', title: 'Marktplatz', status: 'upcoming', at }], nowMs: at - 1000, input: { nowMs: at - 1000, volcano: null, nextBossUnlockAt: null, nextMarketResetAt: null, dodo: null } }));
      const when = html.match(/>([^<>]*28\.12\., 13:05[^<>]*)</)?.[1];
      assert.match(when ?? '', days[code], `${code}: ${when ?? html.slice(-400)}`);
    }
  } finally {
    setLanguage(before);
  }
});

test('Texttabellen: Nachkommastellen stehen in jeder Sprache mit Komma (der Punkt trennt überall Tausender)', () => {
  const wrong = readdirSync('src/shared').filter((name) => /^(i18n|uiText|mailI18n)/.test(name)).flatMap((name) =>
    readFileSync(`src/shared/${name}`, 'utf8').split('\n').flatMap((line, i) =>
      /^\s*(\/\/|\*|\/\*)/.test(line) ? [] : [...line.replace(/\$\{[^}]*\}/g, '').matchAll(/(?<![\d.])\d+\.\d{1,2}(?![\d.])/g)].map((m) => `${name}:${i + 1}: ${m[0]}`)));
  assert.deepEqual(wrong, []);
});
