/** Wiki: Einstieg. Die Schritte kommen aus missionRules.ts, die Gebiete der Karte aus worldZones.ts. */
import { MAX_CHARACTERS_PER_WORLD } from '../src/shared/characterRules.ts';
import { FREE_FINISH_SEC } from '../src/shared/buildingRules.ts';
import { DINO_HUNT_STAMINA_COST, HUNT_SAFE_RATIO, MAX_HUNT_MARCHES } from '../src/shared/huntRules.ts';
import { MISSIONS, type MissionTarget } from '../src/shared/missionRules.ts';
import { PVP_MIN_BONFIRE } from '../src/shared/pvpRules.ts';
import { VOLCANO_FIRST_BATTLE_AFTER_DAYS } from '../src/shared/volcanoSchedule.ts';
import { SECOND_ZONE_AFTER_DAYS } from '../src/shared/worldZones.ts';
import { num, T, tr } from './i18n.ts';
import { esc, type Kit } from './kit.ts';

/** Ab dieser Stufe des Signalfeuers ist die Allianz im Spiel offen (villageBuildings.js, der Test vergleicht). */
export const ALLIANCE_FROM_BONFIRE = 6;
/** Ab dieser Stufe des Signalfeuers lässt sich die Taverne bauen (villageBuildings.js, der Test vergleicht). */
export const TAVERN_FROM_BONFIRE = 5;

export function addStart(kit: Kit): void {
  const url = `${kit.root}/start`;
  const link = (path: string, label: string): string => `<a href="${kit.root}/${path}">${label}</a>`;
  const step = (text: string, t: MissionTarget): string => {
    const label = esc(tr(text));
    switch (t.kind) {
      case 'building': return kit.buildingLink(t.buildingId, tr(text));
      case 'research': return link('forschung', label);
      case 'train': return link('truppen', label);
      case 'hunt': return link('dinos', label);
      case 'alliance': return link('allianz', label);
    }
  };
  kit.entry(T`Einstieg`, T`Erklärung`, url, T`Die ersten Schritte und Tipps`, T`anfaenger einsteiger hilfe tipps start erste schritte karte gebiete`);
  kit.add(url, {
    title: T`Einstieg`, section: 'start', lead: T`So kommst du gut durch die ersten Tage.`,
    body: `<h2>${T`Die ersten Schritte`}</h2>
<p>${T`Im Spiel zeigt dir die Leiste „Nächstes Ziel“ immer, was als Nächstes dran ist. Das ist die ganze Reihe. Tippe einen Schritt an, um mehr darüber zu lesen.`}</p>
${kit.table(T`Die ersten Schritte`, [T`Schritt`, T`Was zu tun ist`], MISSIONS.map((m, i) => [String(i + 1), step(m.text, m.target)]), 1)}
<h2>${T`Tipps für den Anfang`}</h2>
${kit.notes([
      T`Das ${kit.buildingLink('bonfire', T`Signalfeuer`)} ist das wichtigste Gebäude. Mit jeder Stufe dürfen auch die anderen Gebäude höher werden.`,
      T`Verteile deine Bewohner als Arbeiter. Ohne Arbeiter bringen Jagdhütte, Holzfäller und Steinbruch wenig.`,
      T`Sind höchstens ${FREE_FINISH_SEC} Sekunden Bauzeit übrig, stellst du kostenlos fertig. Mit ${link('vip', T`VIP`)} geht das früher.`,
      T`Schau vor jeder Jagd auf die Kampfkraft. Mit ${num((HUNT_SAFE_RATIO - 1) * 100)} % mehr als der Dino verlierst du keine Soldaten. Eine Jagd kostet ${DINO_HUNT_STAMINA_COST} Ausdauer.`,
      T`Bau ab Signalfeuer ${TAVERN_FROM_BONFIRE} die ${kit.buildingLink('tavern', T`Taverne`)}. Mit ihr passen mehr Soldaten in deine Märsche. Für stärkere Dinos und Bosse brauchst du beides, Platz und genug Soldaten.`,
      T`Du kannst bis zu ${MAX_HUNT_MARCHES} Trupps gleichzeitig losschicken, zum Beispiel zum Jagen und zum Sammeln.`,
      T`Hol jeden Tag deine Login-Belohnung und schau nach den ${link('events/wochenziele', T`Wochenzielen`)}.`,
      T`Unter Signalfeuer ${PVP_MIN_BONFIRE} kann dich niemand angreifen. Lies vorher, wie du dich bei ${link('angriffe', T`Angriffen`)} schützt.`,
      T`Ab Signalfeuer ${ALLIANCE_FROM_BONFIRE} ist die ${link('allianz', T`Allianz`)} offen. Tritt früh einer bei, denn ihre Boni gelten für jedes Mitglied.`,
      T`Du kannst in jeder Welt ${MAX_CHARACTERS_PER_WORLD} Charaktere spielen. Jeder hat sein eigenes Dorf. Waren lassen sich zwischen ihnen nicht tauschen.`,
    ])}
<h2 id="karte">${T`Die Gebiete der Weltkarte`}</h2>
<p>${T`In der Mitte der Karte liegt der Vulkan. Eine neue Welt öffnet sich Schritt für Schritt von außen nach innen. Was noch zu ist, liegt im Nebel.`}</p>
${kit.table(T`Gebiete der Weltkarte`, [T`Gebiet`, T`Offen`, T`Was dich erwartet`], [
      [T`Startgebiet`, T`von Anfang an`, T`Dein Dorf, schwächere ${link('dinos', T`Dinos`)}, Sammelstellen und der ${link('events/weltboss', T`Weltboss`)}`],
      [T`2. Gebiet`, T`${SECOND_ZONE_AFTER_DAYS} Tage nach dem Start der Welt`, T`Stärkere Dinos und die vier ${link('events/dino-hoehlen', T`Dino-Höhlen`)}`],
      [T`Kampfbereich und Vulkan`, T`am Tag der ersten Vulkanschlacht, frühestens nach ${VOLCANO_FIRST_BATTLE_AFTER_DAYS} Tagen`, T`Der ${link('events/vulkan', T`Kampf um den Vulkan`)} und die vier Dinonester`],
    ], 2)}`,
  });
}
