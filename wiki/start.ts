/** Wiki: Einstieg. Die Schritte kommen aus missionRules.ts, die Gebiete der Karte aus worldZones.ts. */
import { MAX_CHARACTERS_PER_WORLD } from '../src/shared/characterRules.ts';
import { FREE_FINISH_SEC } from '../src/shared/buildingRules.ts';
import { DINO_HUNT_STAMINA_COST, HUNT_SAFE_RATIO, MAX_HUNT_MARCHES } from '../src/shared/huntRules.ts';
import { MISSIONS, type MissionTarget } from '../src/shared/missionRules.ts';
import { PVP_MIN_BONFIRE } from '../src/shared/pvpRules.ts';
import { VOLCANO_FIRST_BATTLE_AFTER_DAYS } from '../src/shared/volcanoSchedule.ts';
import { SECOND_ZONE_AFTER_DAYS } from '../src/shared/worldZones.ts';
import { num } from './buildings.ts';
import { esc, type Kit } from './kit.ts';

/** Ab dieser Stufe des Signalfeuers ist die Allianz im Spiel offen (villageBuildings.js, der Test vergleicht). */
export const ALLIANCE_FROM_BONFIRE = 6;

export function addStart(kit: Kit): void {
  const url = `${kit.root}/start`;
  const link = (path: string, label: string): string => `<a href="${kit.root}/${path}">${label}</a>`;
  const step = (text: string, t: MissionTarget): string => {
    const label = esc(text);
    switch (t.kind) {
      case 'building': return kit.buildingLink(t.buildingId, text);
      case 'research': return link('forschung', label);
      case 'train': return link('truppen', label);
      case 'hunt': return link('dinos', label);
      case 'alliance': return link('allianz', label);
    }
  };
  kit.entry('Einstieg', 'Erklärung', url, 'Die ersten Schritte und Tipps', 'anfaenger einsteiger hilfe tipps start erste schritte karte gebiete');
  kit.add(url, {
    title: 'Einstieg', section: 'start', lead: 'So kommst du gut durch die ersten Tage.',
    body: `<h2>Die ersten Schritte</h2>
<p>Im Spiel zeigt dir die Leiste „Nächstes Ziel“ immer, was als Nächstes dran ist. Das ist die ganze Reihe. Tippe einen Schritt an, um mehr darüber zu lesen.</p>
${kit.table('Die ersten Schritte', ['Schritt', 'Was zu tun ist'], MISSIONS.map((m, i) => [String(i + 1), step(m.text, m.target)]), 1)}
<h2>Tipps für den Anfang</h2>
${kit.notes([
      `Das ${kit.buildingLink('bonfire', 'Signalfeuer')} ist das wichtigste Gebäude. Mit jeder Stufe dürfen auch die anderen Gebäude höher werden.`,
      'Verteile deine Bewohner als Arbeiter. Ohne Arbeiter bringen Jagdhütte, Holzfäller und Steinbruch wenig.',
      `Sind höchstens ${FREE_FINISH_SEC} Sekunden Bauzeit übrig, stellst du kostenlos fertig. Mit ${link('vip', 'VIP')} geht das früher.`,
      `Schau vor jeder Jagd auf die Kampfkraft. Mit ${num((HUNT_SAFE_RATIO - 1) * 100)} % mehr als der Dino verlierst du keine Soldaten. Eine Jagd kostet ${DINO_HUNT_STAMINA_COST} Ausdauer.`,
      `Du kannst bis zu ${MAX_HUNT_MARCHES} Trupps gleichzeitig losschicken, zum Beispiel zum Jagen und zum Sammeln.`,
      `Hol jeden Tag deine Login-Belohnung und schau nach den ${link('events/wochenziele', 'Wochenzielen')}.`,
      `Unter Signalfeuer ${PVP_MIN_BONFIRE} kann dich niemand angreifen. Lies vorher, wie du dich bei ${link('angriffe', 'Angriffen')} schützt.`,
      `Ab Signalfeuer ${ALLIANCE_FROM_BONFIRE} ist die ${link('allianz', 'Allianz')} offen. Tritt früh einer bei, denn ihre Boni gelten für jedes Mitglied.`,
      `Du kannst in jeder Welt ${MAX_CHARACTERS_PER_WORLD === 2 ? 'zwei' : MAX_CHARACTERS_PER_WORLD} Charaktere spielen. Jeder hat sein eigenes Dorf. Waren lassen sich zwischen ihnen nicht tauschen.`,
    ])}
<h2 id="karte">Die Gebiete der Weltkarte</h2>
<p>In der Mitte der Karte liegt der Vulkan. Eine neue Welt öffnet sich Schritt für Schritt von außen nach innen. Was noch zu ist, liegt im Nebel.</p>
${kit.table('Gebiete der Weltkarte', ['Gebiet', 'Offen', 'Was dich erwartet'], [
      ['Startgebiet', 'von Anfang an', `Dein Dorf, schwächere ${link('dinos', 'Dinos')}, Sammelstellen und der ${link('events/weltboss', 'Weltboss')}`],
      ['2. Gebiet', `${SECOND_ZONE_AFTER_DAYS} Tage nach dem Start der Welt`, `Stärkere Dinos und die vier ${link('events/dino-hoehlen', 'Dino-Höhlen')}`],
      ['Kampfbereich und Vulkan', `am Tag der ersten Vulkanschlacht, frühestens nach ${VOLCANO_FIRST_BATTLE_AFTER_DAYS} Tagen`, `Der ${link('events/vulkan', 'Kampf um den Vulkan')} und die vier Dinonester`],
    ], 2)}`,
  });
}
