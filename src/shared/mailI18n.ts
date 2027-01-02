/**
 * Übersetzt Systemberichte beim ANZEIGEN. Gespeichert bleibt der deutsche Text, damit auch alte
 * Berichte mit der Sprache wechseln. Reihenfolge je Zeile: de, en, tr, fr, pl, nl, ko, zh.
 * Neue Berichtstexte: hier eine Zeile mit {platzhaltern} ergänzen (tests/mailI18n.test.ts prüft das).
 */
import { getLanguage, type LanguageCode } from './i18n.ts';
import { BUILDING_TEXT_ROWS } from './uiTextVillage.ts';
import { WORLD_TEXT_ROWS } from './uiTextWorld.ts';
import { WILD_TEXT_ROWS } from './uiTextWild.ts';
import { MISC_TEXT_ROWS } from './uiTextMisc.ts';
import { ALLIANCE_TEXT_ROWS } from './uiTextAlliance.ts';
import { BATTLE_TEXT_ROWS } from './uiTextBattle.ts';
import { ONLINE_TEXT_ROWS } from './uiTextOnline.ts';
import { GAME_TEXT_ROWS } from './uiTextGame.ts';
import { GAME_ALLIANCE_TEXT_ROWS } from './uiTextGameAlliance.ts';
import { DODO_TEXT_ROWS } from './uiTextDodo.ts';
import { SERVER_TEXT_ROWS } from './uiTextServer.ts';
import { SERVER_ALLIANCE_TEXT_ROWS } from './uiTextServerAlliance.ts';
import { WORLD_BOSS_TEXT_ROWS } from './uiTextWorldBoss.ts';
import { STABLE_TEXT_ROWS } from './uiTextStable.ts';
import { PROFILE_TEXT_ROWS } from './uiTextProfile.ts';
import { CAVE_TEXT_ROWS } from './uiTextCaves.ts';
import { RALLY_TEXT_ROWS } from './uiTextRally.ts';
import { SHOP_TEXT_ROWS } from './uiTextShop.ts';
import { ACCOUNT_TEXT_ROWS } from './uiTextAccount.ts';
import { BATTLE_REPORT_TEXT_ROWS } from './uiTextBattleReport.ts';
import { SQUAD_TEXT_ROWS } from './uiTextSquads.ts';
import { JOIN_TEXT_ROWS } from './uiTextJoin.ts';
import { WORLD_NODE_NAME_ROWS } from './i18nWorldAndCombat.ts';

const ORDER: LanguageCode[] = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];

export const MAIL_TEXT_ROWS: string[][] = [
  // Absender und Titel
  ['Kriegsrat', 'War Council', 'Savaş Konseyi', 'Conseil de guerre', 'Rada Wojenna', 'Krijgsraad', '전쟁 평의회', '战争议会'],
  ['Späher-Posten', 'Scout Post', 'Gözcü Karakolu', 'Poste d’éclaireurs', 'Posterunek zwiadu', 'Verkennerspost', '정찰 초소', '侦察哨'],
  ['Allianz-Kriegsrat', 'Alliance War Council', 'İttifak Savaş Konseyi', 'Conseil de guerre de l’alliance', 'Rada Wojenna Sojuszu', 'Krijgsraad van de alliantie', '동맹 전쟁 평의회', '联盟战争议会'],
  ['Vulkan-Wache', 'Volcano Watch', 'Yanardağ Nöbeti', 'Garde du volcan', 'Straż Wulkanu', 'Vulkaanwacht', '화산 경비대', '火山守卫'],
  ['Geschenkcode-System', 'Gift code system', 'Hediye kodu sistemi', 'Système de codes cadeaux', 'System kodów prezentowych', 'Cadeaucodesysteem', '선물 코드 시스템', '礼包码系统'],
  ['Kampfbericht', 'Battle report', 'Savaş raporu', 'Rapport de combat', 'Raport bitewny', 'Gevechtsrapport', '전투 보고서', '战斗报告'],
  ['Spähbericht', 'Scout report', 'Keşif raporu', 'Rapport d’éclaireur', 'Raport zwiadu', 'Verkennersrapport', '정찰 보고서', '侦察报告'],
  ['Angreifer Sieg', 'Attack won', 'Saldırı zaferi', 'Victoire de l’attaque', 'Zwycięski atak', 'Aanval gewonnen', '공격 승리', '进攻胜利'],
  ['Angreifer Niederlage', 'Attack lost', 'Saldırı yenilgisi', 'Défaite de l’attaque', 'Przegrany atak', 'Aanval verloren', '공격 패배', '进攻失败'],
  ['Defensive Sieg', 'Defence won', 'Savunma zaferi', 'Victoire de la défense', 'Zwycięska obrona', 'Verdediging gewonnen', '방어 승리', '防守胜利'],
  ['Defensive Niederlage', 'Defence lost', 'Savunma yenilgisi', 'Défaite de la défense', 'Przegrana obrona', 'Verdediging verloren', '방어 패배', '防守失败'],
  ['Im Welt-Chat teilen', 'Share in world chat', 'Dünya sohbetinde paylaş', 'Partager dans le chat mondial', 'Udostępnij na czacie świata', 'Delen in de wereldchat', '월드 채팅에 공유', '分享到世界聊天'],
  ['Im Allianz-Chat teilen', 'Share in alliance chat', 'İttifak sohbetinde paylaş', 'Partager dans le chat d’alliance', 'Udostępnij na czacie sojuszu', 'Delen in de alliantiechat', '동맹 채팅에 공유', '分享到联盟聊天'],
  ['Bericht kopieren', 'Copy report', 'Raporu kopyala', 'Copier le rapport', 'Kopiuj raport', 'Rapport kopiëren', '보고서 복사', '复制报告'],
  // Kampfberichte
  ['Du hast {name} besiegt!', 'You defeated {name}!', '{name} yenildi: zafer senin!', 'Tu as vaincu {name} !', 'Pokonujesz: {name}!', 'Je hebt {name} verslagen!', '{name}에게 승리했습니다!', '你击败了{name}！'],
  ['Du wurdest von {name} besiegt!', 'You were defeated by {name}!', '{name} seni yendi!', 'Tu as été vaincu par {name} !', 'Przegrywasz z: {name}!', 'Je bent verslagen door {name}!', '{name}에게 패배했습니다!', '你被{name}击败了！'],
  ['Du hast den Angriff von {name} abgewehrt!', 'You repelled the attack by {name}!', '{name} saldırısını püskürttün!', 'Tu as repoussé l’attaque de {name} !', 'Odpierasz atak: {name}!', 'Je hebt de aanval van {name} afgeslagen!', '{name}의 공격을 막아냈습니다!', '你击退了{name}的进攻！'],
  ['{name} hat deine Schwadron bei {place} besiegt!', '{name} defeated your squad at {place}!', '{name}, {place} yakınında birliğini yendi!', '{name} a vaincu ton escouade à {place} !', '{name} pokonuje twój oddział przy: {place}!', '{name} heeft je eskader bij {place} verslagen!', '{name}이(가) {place}에서 당신의 부대를 격파했습니다!', '{name}在{place}击败了你的小队！'],
  ['Sammelstellen-Regel: Beim Kampf um „{place}“ entstehen ausschließlich Verletzte (Angreifer: {a}, Verteidiger: {d}) und KEINE Verluste (0 Gefallene).', 'Gathering node rule: fighting over “{place}” only causes wounded (attacker: {a}, defender: {d}) and NO losses (0 fallen).', 'Toplama noktası kuralı: “{place}” için yapılan savaşta yalnızca yaralı olur (saldıran: {a}, savunan: {d}), kayıp YOKTUR (0 ölü).', 'Règle des points de récolte : le combat pour « {place} » ne fait que des blessés (attaquant : {a}, défenseur : {d}) et AUCUNE perte (0 mort).', 'Zasada punktów zbierania: walka o „{place}” powoduje tylko rannych (atakujący: {a}, obrońca: {d}) i ŻADNYCH strat (0 poległych).', 'Regel voor verzamelplekken: een gevecht om “{place}” geeft alleen gewonden (aanvaller: {a}, verdediger: {d}) en GEEN verliezen (0 gesneuvelden).', '채집지 규칙: “{place}” 전투에서는 부상자만 발생하며(공격: {a}, 방어: {d}) 전사자는 없습니다(0명).', '采集点规则：争夺“{place}”只会产生伤员（进攻方：{a}，防守方：{d}），不会有阵亡（0人）。'],
  ['Siedlungs-Kampfregel: Angreifer ({an}) erhält Verletzte ({a}) & Verluste ({af}). Verteidiger ({dn}) erhält zuerst Verletzte fürs Krankenzelt ({d}) und nur bei vollem Krankenzelt Verluste ({df}).', 'Settlement battle rule: the attacker ({an}) takes wounded ({a}) and losses ({af}). The defender ({dn}) first gets wounded for the infirmary ({d}) and losses only when it is full ({df}).', 'Yerleşim savaşı kuralı: saldıran ({an}) yaralı ({a}) ve kayıp ({af}) verir. Savunan ({dn}) önce revire yaralı ({d}) gönderir, kayıp yalnızca revir doluysa olur ({df}).', 'Règle des villages : l’attaquant ({an}) subit des blessés ({a}) et des pertes ({af}). Le défenseur ({dn}) envoie d’abord des blessés à l’infirmerie ({d}) et ne perd des hommes que si elle est pleine ({df}).', 'Zasada walki o osadę: atakujący ({an}) ma rannych ({a}) i straty ({af}). Obrońca ({dn}) najpierw wysyła rannych do lazaretu ({d}), a straty ponosi tylko, gdy jest pełny ({df}).', 'Regel voor dorpsgevechten: de aanvaller ({an}) krijgt gewonden ({a}) en verliezen ({af}). De verdediger ({dn}) krijgt eerst gewonden voor de ziekentent ({d}) en pas verliezen als die vol is ({df}).', '거점 전투 규칙: 공격자({an})는 부상자({a})와 전사자({af})가 발생합니다. 방어자({dn})는 먼저 부상자가 치료소로 가며({d}), 치료소가 가득 찬 경우에만 전사자가 발생합니다({df}).', '据点战斗规则：进攻方（{an}）承受伤员（{a}）和阵亡（{af}）。防守方（{dn}）的伤员先进医疗帐篷（{d}），帐篷满员后才会阵亡（{df}）。'],
  ['Ergebnis / Beute: {loot}.', 'Result / loot: {loot}.', 'Sonuç / ganimet: {loot}.', 'Résultat / butin : {loot}.', 'Wynik / łup: {loot}.', 'Resultaat / buit: {loot}.', '결과 / 전리품: {loot}.', '结果 / 战利品：{loot}。'],
  ['Aufmarsch bei [X:{x} Y:{y}] ({place}): {a} ({ap} KK) trifft auf {d} ({dp} KK).', 'Clash at [X:{x} Y:{y}] ({place}): {a} ({ap} power) meets {d} ({dp} power).', '[X:{x} Y:{y}] ({place}) karşılaşması: {a} ({ap} güç) ile {d} ({dp} güç).', 'Affrontement en [X:{x} Y:{y}] ({place}) : {a} ({ap} PC) contre {d} ({dp} PC).', 'Starcie przy [X:{x} Y:{y}] ({place}): {a} ({ap} mocy) kontra {d} ({dp} mocy).', 'Treffen bij [X:{x} Y:{y}] ({place}): {a} ({ap} kracht) tegen {d} ({dp} kracht).', '[X:{x} Y:{y}] ({place}) 교전: {a}(전투력 {ap}) 대 {d}(전투력 {dp}).', '在[X:{x} Y:{y}]（{place}）交战：{a}（战力{ap}）对阵{d}（战力{dp}）。'],
  ['Siedlungs-Barrikade St. {l} gewährt dem Verteidiger +{p} % Verteidigungsbonus und Plünderungsschutz.', 'Settlement barricade Lv. {l} gives the defender +{p} % defence and protects against plunder.', 'Yerleşim barikatı Sv. {l} savunana +%{p} savunma ve yağma koruması sağlar.', 'La barricade niv. {l} donne au défenseur +{p} % de défense et protège du pillage.', 'Barykada osady poz. {l} daje obrońcy +{p} % obrony i chroni przed grabieżą.', 'Dorpsbarricade nv. {l} geeft de verdediger +{p} % verdediging en beschermt tegen plundering.', '거점 바리케이드 Lv.{l}: 방어자 방어력 +{p} % 및 약탈 보호.', '{l}级据点路障为防守方提供+{p}%防御并防止掠夺。'],
  ['Gefecht im offenen Gelände um „{place}“.', 'Battle in open terrain for “{place}”.', '“{place}” için açık arazide çarpışma.', 'Combat en terrain découvert pour « {place} ».', 'Bitwa w otwartym terenie o „{place}”.', 'Gevecht in open terrein om “{place}”.', '“{place}”을(를) 두고 벌인 야전.', '在野外争夺“{place}”。'],
  ['Kampfausgang: {result} · Ergebnis/Beute: {loot}.', 'Outcome: {result} · Result/loot: {loot}.', 'Savaş sonucu: {result} · Sonuç/ganimet: {loot}.', 'Issue : {result} · Résultat/butin : {loot}.', 'Rozstrzygnięcie: {result} · Wynik/łup: {loot}.', 'Uitslag: {result} · Resultaat/buit: {loot}.', '전투 결과: {result} · 결과/전리품: {loot}.', '战斗结局：{result} · 结果/战利品：{loot}。'],
  ['Ziel gesichert', 'Target secured', 'Hedef ele geçirildi', 'Cible sécurisée', 'Cel zdobyty', 'Doel veiliggesteld', '목표 확보', '目标已占领'],
  ['Keine Beute', 'No loot', 'Ganimet yok', 'Aucun butin', 'Brak łupu', 'Geen buit', '전리품 없음', '无战利品'],
  ['Sammelstelle „{name}“ erobert', 'Gathering node “{name}” captured', '“{name}” toplama noktası ele geçirildi', 'Point de récolte « {name} » conquis', 'Zdobyto punkt zbierania „{name}”', 'Verzamelplek “{name}” veroverd', '채집지 “{name}” 점령', '已夺取采集点“{name}”'],
  ['Angriff auf „{name}“ abgewehrt', 'Attack on “{name}” repelled', '“{name}” saldırısı püskürtüldü', 'Attaque sur « {name} » repoussée', 'Atak na „{name}” odparty', 'Aanval op “{name}” afgeslagen', '“{name}” 공격이 격퇴됨', '对“{name}”的进攻被击退'],
  ['Sammelstelle „{name}“ erfolgreich verteidigt', 'Gathering node “{name}” defended', '“{name}” toplama noktası savunuldu', 'Point de récolte « {name} » défendu', 'Obroniono punkt zbierania „{name}”', 'Verzamelplek “{name}” verdedigd', '채집지 “{name}” 방어 성공', '成功守住采集点“{name}”'],
  ['Von Sammelstelle „{name}“ vertrieben', 'Driven off gathering node “{name}”', '“{name}” toplama noktasından kovuldun', 'Chassé du point de récolte « {name} »', 'Wyparto cię z punktu „{name}”', 'Verdreven van verzamelplek “{name}”', '채집지 “{name}”에서 쫓겨남', '被赶出采集点“{name}”'],
  ['Sammelstelle „{name}“ erobert (Trupp sammelt {amount} {res})', 'Gathering node “{name}” captured (squad gathers {amount} {res})', '“{name}” ele geçirildi (birlik {amount} {res} topluyor)', '« {name} » conquis (l’escouade récolte {amount} {res})', 'Zdobyto „{name}” (oddział zbiera {amount} {res})', '“{name}” veroverd (eskader verzamelt {amount} {res})', '“{name}” 점령 (부대가 {res} {amount} 채집)', '已夺取“{name}”（小队采集{amount}{res}）'],
  ['Siedlungs-Barrikade durchbrochen', 'Settlement barricade breached', 'Yerleşim barikatı aşıldı', 'Barricade du village percée', 'Barykada osady przełamana', 'Dorpsbarricade doorbroken', '거점 바리케이드 돌파', '已突破据点路障'],
  ['An der feindlichen Siedlungs-Barrikade abgewehrt', 'Stopped at the enemy barricade', 'Düşman barikatında durduruldu', 'Repoussé à la barricade ennemie', 'Zatrzymano na barykadzie wroga', 'Gestuit bij de vijandelijke barricade', '적의 바리케이드에서 저지됨', '在敌方路障前被击退'],
  ['Allianz-Rally gegen „{name}“ abgeschlossen', 'Alliance rally against “{name}” completed', '“{name}” ittifak seferi tamamlandı', 'Ralliement contre « {name} » terminé', 'Rajd sojuszu na „{name}” zakończony', 'Alliantierally tegen “{name}” voltooid', '“{name}” 동맹 집결 공격 완료', '对“{name}”的联盟集结已结束'],
  ['{name} (Allianz-Rally)', '{name} (alliance rally)', '{name} (ittifak seferi)', '{name} (ralliement)', '{name} (rajd sojuszu)', '{name} (alliantierally)', '{name} (동맹 집결)', '{name}（联盟集结）'],
  ['Sammelstelle', 'Gathering node', 'Toplama noktası', 'Point de récolte', 'Punkt zbierania', 'Verzamelplek', '채집지', '采集点'],
  ['Rally-Ziel', 'Rally target', 'Sefer hedefi', 'Cible du ralliement', 'Cel rajdu', 'Rallydoel', '집결 목표', '集结目标'],
  ['Fremdstamm', 'Foreign tribe', 'Yabancı kabile', 'Tribu étrangère', 'Obce plemię', 'Vreemde stam', '다른 부족', '外族部落'],
  ['+{n} Fleisch', '+{n} meat', '+{n} et', '+{n} viande', '+{n} mięsa', '+{n} vlees', '+{n} 고기', '+{n} 肉'],
  ['+{n} Holz', '+{n} wood', '+{n} odun', '+{n} bois', '+{n} drewna', '+{n} hout', '+{n} 나무', '+{n} 木材'],
  ['+{n} Stein', '+{n} stone', '+{n} taş', '+{n} pierre', '+{n} kamienia', '+{n} steen', '+{n} 돌', '+{n} 石头'],
  ['+{n} Fell', '+{n} hide', '+{n} post', '+{n} fourrure', '+{n} skór', '+{n} vacht', '+{n} 가죽', '+{n} 毛皮'],
  ['+{n} Saphire', '+{n} sapphires', '+{n} safir', '+{n} saphirs', '+{n} szafirów', '+{n} saffieren', '+{n} 사파이어', '+{n} 蓝宝石'],
  ['+{n} Gegenstand', '+{n} item', '+{n} eşya', '+{n} objet', '+{n} przedmiot', '+{n} voorwerp', '+{n} 아이템', '+{n} 件物品'],
  ['+{n} Gegenstände', '+{n} items', '+{n} eşya', '+{n} objets', '+{n} przedmiotów', '+{n} voorwerpen', '+{n} 아이템', '+{n} 件物品'],
  ['Fleisch', 'Meat', 'Et', 'Viande', 'Mięso', 'Vlees', '고기', '肉'],
  ['Holz', 'Wood', 'Odun', 'Bois', 'Drewno', 'Hout', '나무', '木材'],
  ['Stein', 'Stone', 'Taş', 'Pierre', 'Kamień', 'Steen', '돌', '石头'],
  ['Fell', 'Hide', 'Post', 'Fourrure', 'Skóry', 'Vacht', '가죽', '毛皮'],
  ['Saphire', 'Sapphires', 'Safir', 'Saphirs', 'Szafiry', 'Saffieren', '사파이어', '蓝宝石'],
  // Spähbericht
  ['Spähen erfolgreich', 'Scouting successful', 'Keşif başarılı', 'Reconnaissance réussie', 'Zwiad udany', 'Verkenning geslaagd', '정찰 성공', '侦察成功'],
  ['Du hast die Siedlung von {name} gespäht', 'You scouted the settlement of {name}', '{name} yerleşimini gözetledin', 'Tu as espionné le village de {name}', 'Zwiad w osadzie: {name}', 'Je hebt het dorp van {name} verkend', '{name}의 거점을 정찰했습니다', '你侦察了{name}的据点'],
  ['Aufklärung von {name} bei [X:{x} Y:{y}] abgeschlossen. Signalfeuer St. {l}, Barrikade St. {b} ({c}/{m} SP), Schwadron insgesamt {n} Einheiten.', 'Scouting of {name} at [X:{x} Y:{y}] complete. Signal fire Lv. {l}, barricade Lv. {b} ({c}/{m} HP), squad total {n} units.', '{name} keşfi [X:{x} Y:{y}] tamamlandı. İşaret ateşi Sv. {l}, barikat Sv. {b} ({c}/{m} can), toplam {n} birlik.', 'Reconnaissance de {name} en [X:{x} Y:{y}] terminée. Feu de signal niv. {l}, barricade niv. {b} ({c}/{m} PV), escouade : {n} unités.', 'Zwiad: {name} [X:{x} Y:{y}] zakończony. Ognisko poz. {l}, barykada poz. {b} ({c}/{m} PW), razem {n} jednostek.', 'Verkenning van {name} bij [X:{x} Y:{y}] voltooid. Signaalvuur nv. {l}, barricade nv. {b} ({c}/{m} LP), eskader in totaal {n} eenheden.', '[X:{x} Y:{y}] {name} 정찰 완료. 봉화대 Lv.{l}, 바리케이드 Lv.{b} ({c}/{m} HP), 부대 총 {n}명.', '对{name}[X:{x} Y:{y}]的侦察已完成。烽火台{l}级，路障{b}级（{c}/{m}耐久），部队共{n}人。'],
  // Verstärkung
  ['Allianz-Verstärkung: {name}', 'Alliance reinforcement: {name}', 'İttifak takviyesi: {name}', 'Renfort d’alliance : {name}', 'Wsparcie sojuszu: {name}', 'Alliantieversterking: {name}', '동맹 증원: {name}', '联盟增援：{name}'],
  ['Dein Verstärkungstrupp ({n} Einheiten, Kampfkraft {p}) hat die verbündete Siedlung von {name} bei [X:{x} Y:{y}] verstärkt und kehrt nun in deine Siedlung zurück.', 'Your reinforcement ({n} units, power {p}) supported the allied settlement of {name} at [X:{x} Y:{y}] and is now returning home.', 'Takviye birliğin ({n} asker, güç {p}) {name} müttefik yerleşimini [X:{x} Y:{y}] destekledi ve şimdi geri dönüyor.', 'Ton renfort ({n} unités, puissance {p}) a soutenu le village allié de {name} en [X:{x} Y:{y}] et rentre chez toi.', 'Twoje wsparcie ({n} jednostek, moc {p}) wzmocniło sojuszniczą osadę: {name} [X:{x} Y:{y}] i wraca do domu.', 'Je versterking ({n} eenheden, kracht {p}) heeft het bondgenootdorp van {name} bij [X:{x} Y:{y}] geholpen en keert terug.', '증원 부대({n}명, 전투력 {p})가 {name}의 동맹 거점 [X:{x} Y:{y}]을 지원하고 귀환 중입니다.', '你的增援部队（{n}人，战力{p}）支援了{name}位于[X:{x} Y:{y}]的盟友据点，正在返回。'],
  // Vulkan (schreibt der Server)
  ['Aus der Vulkan-Zitadelle vertrieben', 'Driven out of the Volcano Citadel', 'Yanardağ Kalesi’nden kovuldun', 'Chassé de la citadelle du volcan', 'Wyparto cię z Cytadeli Wulkanu', 'Verdreven uit de Vulkaancitadel', '화산 요새에서 쫓겨남', '被逐出火山要塞'],
  ['Angriff auf die Vulkan-Zitadelle abgewehrt', 'Attack on the Volcano Citadel repelled', 'Yanardağ Kalesi saldırısı püskürtüldü', 'Attaque sur la citadelle du volcan repoussée', 'Odparto atak na Cytadelę Wulkanu', 'Aanval op de Vulkaancitadel afgeslagen', '화산 요새 공격 방어', '成功击退对火山要塞的进攻'],
  ['Angreifer: {name}', 'Attacker: {name}', 'Saldıran: {name}', 'Attaquant : {name}', 'Atakujący: {name}', 'Aanvaller: {name}', '공격자: {name}', '进攻方：{name}'],
  ['{name} hat deine Besatzung angegriffen (Kampfkraft {a} gegen {d}).', '{name} attacked your garrison (power {a} vs {d}).', '{name} garnizonuna saldırdı (güç {a} - {d}).', '{name} a attaqué ta garnison (puissance {a} contre {d}).', '{name} atakuje twoją załogę (moc {a} kontra {d}).', '{name} viel je bezetting aan (kracht {a} tegen {d}).', '{name}이(가) 주둔군을 공격했습니다(전투력 {a} 대 {d}).', '{name}进攻了你的驻军（战力{a}对{d}）。'],
  ['{n} Soldaten sind betroffen (Krankenzelt, bei voller Belegung Friedhof). Deine Helden und die übrigen Soldaten sind heimgekehrt.', '{n} soldiers are affected (infirmary, or graveyard if it is full). Your heroes and the remaining soldiers have returned home.', '{n} asker etkilendi (revir, doluysa mezarlık). Kahramanların ve kalan askerlerin eve döndü.', '{n} soldats sont touchés (infirmerie, ou cimetière si elle est pleine). Tes héros et les autres soldats sont rentrés.', 'Ucierpiało {n} żołnierzy (lazaret, a gdy pełny – cmentarz). Bohaterowie i pozostali żołnierze wrócili do domu.', '{n} soldaten zijn getroffen (ziekentent, of begraafplaats als die vol is). Je helden en overige soldaten zijn thuis.', '병사 {n}명 피해(치료소, 가득 차면 묘지). 영웅과 남은 병사는 귀환했습니다.', '{n}名士兵受损（进入医疗帐篷，满员则进墓地）。你的英雄和其余士兵已返回。'],
  ['{n} Soldaten wurden verletzt und liegen im Krankenzelt. Der Rest hält die Zitadelle.', '{n} soldiers were wounded and are in the infirmary. The rest hold the citadel.', '{n} asker yaralandı ve revirde. Kalanlar kaleyi tutuyor.', '{n} soldats blessés sont à l’infirmerie. Les autres tiennent la citadelle.', '{n} rannych żołnierzy leży w lazarecie. Reszta trzyma cytadelę.', '{n} soldaten zijn gewond en liggen in de ziekentent. De rest houdt de citadel.', '병사 {n}명이 부상으로 치료소에 있습니다. 나머지는 요새를 지킵니다.', '{n}名士兵受伤，正在医疗帐篷。其余士兵继续守卫要塞。'],
  // Angriffe auf Siedlungen (schreibt der Server)
  ['Stammeswache', 'Tribe Watch', 'Kabile Nöbeti', 'Garde de la tribu', 'Straż Plemienia', 'Stamwacht', '부족 경비대', '部落守卫'],
  ['Angriff auf eine Siedlung gewonnen', 'Attack on a settlement won', 'Yerleşim saldırısı kazanıldı', 'Attaque d’un village réussie', 'Wygrany atak na osadę', 'Aanval op een nederzetting gewonnen', '정착지 공격 승리', '进攻营地胜利'],
  ['Angriff auf eine Siedlung verloren', 'Attack on a settlement lost', 'Yerleşim saldırısı kaybedildi', 'Attaque d’un village échouée', 'Przegrany atak na osadę', 'Aanval op een nederzetting verloren', '정착지 공격 패배', '进攻营地失败'],
  ['Deine Siedlung wurde geplündert', 'Your settlement was plundered', 'Yerleşimin yağmalandı', 'Ton village a été pillé', 'Twoja osada została splądrowana', 'Je nederzetting is geplunderd', '정착지가 약탈당했습니다', '你的营地遭到掠夺'],
  ['Angriff auf deine Siedlung abgewehrt', 'Attack on your settlement repelled', 'Yerleşimine yapılan saldırı püskürtüldü', 'Attaque sur ton village repoussée', 'Odparto atak na twoją osadę', 'Aanval op je nederzetting afgeslagen', '정착지 공격 방어', '成功击退对你营地的进攻'],
  ['Angriff abgebrochen', 'Attack called off', 'Saldırı iptal edildi', 'Attaque annulée', 'Atak przerwany', 'Aanval afgebroken', '공격 취소', '进攻取消'],
  ['Gegner: {name}', 'Opponent: {name}', 'Rakip: {name}', 'Adversaire : {name}', 'Przeciwnik: {name}', 'Tegenstander: {name}', '상대: {name}', '对手：{name}'],
  ['Du hast die Siedlung von {name} angegriffen (Kampfkraft {a} gegen {d}).', 'You attacked the settlement of {name} (power {a} vs {d}).', '{name} yerleşimine saldırdın (güç {a} - {d}).', 'Tu as attaqué le village de {name} (puissance {a} contre {d}).', 'Zaatakowano osadę gracza {name} (moc {a} kontra {d}).', 'Je viel de nederzetting van {name} aan (kracht {a} tegen {d}).', '{name}의 정착지를 공격했습니다(전투력 {a} 대 {d}).', '你进攻了{name}的营地（战力{a}对{d}）。'],
  ['{n} Soldaten sind verletzt (Krankenzelt, bei voller Belegung Friedhof).', '{n} soldiers are hurt (infirmary, or graveyard if it is full).', '{n} asker yaralandı (revir, doluysa mezarlık).', '{n} soldats sont blessés (infirmerie, ou cimetière si elle est pleine).', 'Rannych żołnierzy: {n} (lazaret, a gdy pełny – cmentarz).', '{n} soldaten zijn gewond (ziekentent, of begraafplaats als die vol is).', '병사 {n}명 부상(치료소, 가득 차면 묘지).', '{n}名士兵受伤（进入医疗帐篷，满员则进墓地）。'],
  ['Beute: {a} Nahrung, {b} Holz, {c} Basalt, {d} Felle.', 'Loot: {a} food, {b} wood, {c} basalt, {d} furs.', 'Ganimet: {a} yiyecek, {b} odun, {c} bazalt, {d} kürk.', 'Butin : {a} nourriture, {b} bois, {c} basalte, {d} fourrures.', 'Łup: {a} jedzenia, {b} drewna, {c} bazaltu, {d} futer.', 'Buit: {a} voedsel, {b} hout, {c} basalt, {d} vachten.', '전리품: 식량 {a}, 나무 {b}, 현무암 {c}, 모피 {d}.', '战利品：食物{a}、木材{b}、玄武岩{c}、毛皮{d}。'],
  ['{name} hat deine Siedlung angegriffen (Kampfkraft {a} gegen {d}).', '{name} attacked your settlement (power {a} vs {d}).', '{name} yerleşimine saldırdı (güç {a} - {d}).', '{name} a attaqué ton village (puissance {a} contre {d}).', '{name} atakuje twoją osadę (moc {a} kontra {d}).', '{name} viel je nederzetting aan (kracht {a} tegen {d}).', '{name}이(가) 정착지를 공격했습니다(전투력 {a} 대 {d}).', '{name}进攻了你的营地（战力{a}对{d}）。'],
  ['{n} deiner Soldaten wurden verletzt und liegen im Krankenzelt.', '{n} of your soldiers were wounded and are in the infirmary.', '{n} askerin yaralandı ve revirde.', '{n} de tes soldats sont blessés et à l’infirmerie.', 'Twoi ranni żołnierze w lazarecie: {n}.', '{n} van je soldaten zijn gewond en liggen in de ziekentent.', '병사 {n}명이 부상으로 치료소에 있습니다.', '你的{n}名士兵受伤，正在医疗帐篷。'],
  ['Ein Feuerwall schützt deine Siedlung für 1 Stunde.', 'A wall of fire protects your settlement for 1 hour.', 'Bir ateş duvarı yerleşimini 1 saat koruyor.', 'Un mur de feu protège ton village pendant 1 heure.', 'Ognisty mur chroni twoją osadę przez 1 godzinę.', 'Een vuurmuur beschermt je nederzetting 1 uur.', '화염벽이 1시간 동안 정착지를 보호합니다.', '火墙将保护你的营地1小时。'],
  ['Die Siedlung von {name} war nicht mehr angreifbar. Deine Truppen kehren ohne Kampf zurück.', 'The settlement of {name} could no longer be attacked. Your troops return without a fight.', '{name} yerleşimine artık saldırılamıyor. Birliklerin savaşmadan dönüyor.', 'Le village de {name} ne pouvait plus être attaqué. Tes troupes rentrent sans combattre.', 'Osady gracza {name} nie można było już zaatakować. Twoje wojska wracają bez walki.', 'De nederzetting van {name} kon niet meer worden aangevallen. Je troepen keren zonder gevecht terug.', '{name}의 정착지를 더 이상 공격할 수 없습니다. 부대는 전투 없이 귀환합니다.', '{name}的营地已无法进攻。你的部队未经战斗返回。'],
  ['{name} greift deine Siedlung an!', '{name} is attacking your settlement!', '{name} yerleşimine saldırıyor!', '{name} attaque ton village !', '{name} atakuje twoją osadę!', '{name} valt je nederzetting aan!', '{name}이(가) 정착지를 공격합니다!', '{name}正在进攻你的营地！'],
  ['{name} späht deine Siedlung aus!', '{name} is scouting your settlement!', '{name} yerleşimini gözetliyor!', '{name} espionne ton village !', '{name} szpieguje twoją osadę!', '{name} verkent je nederzetting!', '{name}이(가) 정착지를 정찰하고 있습니다!', '{name}正在侦察你的营地！'],
  ['Höchstens {n} Soldaten mit diesen Helden.', 'At most {n} soldiers with these heroes.', 'Bu kahramanlarla en fazla {n} asker.', 'Au plus {n} soldats avec ces héros.', 'Najwyżej {n} żołnierzy z tymi bohaterami.', 'Hoogstens {n} soldaten met deze helden.', '이 영웅들로는 병사 최대 {n}명.', '这些英雄最多带{n}名士兵。'],
  ['Verstärkung und Rallye gegen andere Siedlungen kommen später.', 'Reinforcements and rallies against other settlements will come later.', 'Diğer yerleşimlere takviye ve ortak sefer daha sonra gelecek.', 'Le renfort et le rassemblement contre les autres camps arriveront plus tard.', 'Wsparcie i rajd na inne osady pojawią się później.', 'Versterken en rally’s tegen andere nederzettingen volgen later.', '다른 정착지에 대한 지원, 집결은 추후 추가됩니다.', '对其他定居点的增援和集结将在以后推出。'],
  ['{n} Soldaten sind gefallen, {m} verletzt (Krankenzelt, bei voller Belegung Friedhof).', '{n} soldiers have fallen, {m} are hurt (infirmary, or graveyard if it is full).', '{n} asker öldü, {m} yaralandı (revir, doluysa mezarlık).', '{n} soldats sont tombés, {m} sont blessés (infirmerie, ou cimetière si elle est pleine).', 'Poległych: {n}, rannych: {m} (lazaret, a gdy pełny – cmentarz).', '{n} soldaten zijn gesneuveld, {m} gewond (ziekentent, of begraafplaats als die vol is).', '병사 {n}명 전사, {m}명 부상(치료소, 가득 차면 묘지).', '{n}名士兵阵亡，{m}名受伤（进入医疗帐篷，满员则进墓地）。'],
  ['Ein Teil deiner Verluste fällt, je überlegener du bist, desto weniger. Der Rest kommt ins Krankenzelt, bei voller Belegung auf den Friedhof. Dein Feuerwall erlischt beim Angriff.', 'Some of your losses die, fewer the stronger you are. The rest go to the infirmary, or to the graveyard if it is full. Your wall of fire goes out when you attack.', 'Kayıplarının bir kısmı ölür; ne kadar güçlüysen o kadar az. Kalanlar revire, doluysa mezarlığa gider. Saldırınca ateş duvarın söner.', 'Une partie de tes pertes meurt, d’autant moins que tu es supérieur. Les autres vont à l’infirmerie, ou au cimetière si elle est pleine. Ton mur de feu s’éteint quand tu attaques.', 'Część strat ginie – tym mniej, im masz większą przewagę. Reszta trafia do lazaretu, a gdy pełny – na cmentarz. Twój ognisty mur gaśnie, gdy atakujesz.', 'Een deel van je verliezen sneuvelt, minder naarmate je sterker bent. De rest gaat naar de ziekentent, of naar de begraafplaats als die vol is. Je vuurmuur dooft als je aanvalt.', '손실의 일부는 전사하며, 우세할수록 적어집니다. 나머지는 치료소로, 가득 차면 묘지로 갑니다. 공격하면 화염벽이 꺼집니다.', '部分损失会阵亡，你越占优势阵亡越少。其余进入医疗帐篷，满员则进墓地。发起进攻后你的火墙会熄灭。'],
  ['Diese Siedlung lässt sich nicht ausspähen.', 'This settlement cannot be scouted.', 'Bu yerleşim gözetlenemez.', 'Ce village ne peut pas être espionné.', 'Tej osady nie da się zwiadować.', 'Deze nederzetting kan niet worden verkend.', '이 정착지는 정찰할 수 없습니다.', '无法侦察该营地。'],
  ['Nicht genug Fleisch zum Spähen.', 'Not enough meat for scouting.', 'Gözetlemek için yeterli et yok.', 'Pas assez de viande pour espionner.', 'Za mało mięsa na zwiad.', 'Niet genoeg vlees om te verkennen.', '정찰에 필요한 고기가 부족합니다.', '侦察所需的肉不足。'],
  ['Spähen abgebrochen', 'Scouting cancelled', 'Keşif iptal edildi', 'Reconnaissance annulée', 'Zwiad przerwany', 'Verkenning afgebroken', '정찰 취소', '侦察中止'],
  ['Die Siedlung von {name} war nicht mehr zu erreichen. Dein Spähtrupp kehrt ohne Bericht zurück.', 'The settlement of {name} could no longer be reached. Your scouts return without a report.', '{name} yerleşimine artık ulaşılamadı. Gözcülerin raporsuz dönüyor.', 'Le village de {name} n’était plus accessible. Tes éclaireurs rentrent sans rapport.', 'Do osady {name} nie dało się już dotrzeć. Zwiadowcy wracają bez raportu.', 'De nederzetting van {name} was niet meer bereikbaar. Je verkenners keren zonder rapport terug.', '{name}의 정착지에 더 이상 닿을 수 없었습니다. 정찰대가 보고 없이 돌아옵니다.', '已无法抵达{name}的营地。侦察队空手而归。'],
  ['Aufklärung von {name} bei [X:{x} Y:{y}] abgeschlossen. Signalfeuer St. {l}, Barrikade St. {b}, {n} Soldaten zu Hause (Verteidigungskraft {p}).', 'Scouting of {name} at [X:{x} Y:{y}] complete. Signal fire lv. {l}, barricade lv. {b}, {n} soldiers at home (defence power {p}).', '{name} keşfi [X:{x} Y:{y}] tamamlandı. İşaret ateşi sv. {l}, barikat sv. {b}, evde {n} asker (savunma gücü {p}).', 'Reconnaissance de {name} en [X:{x} Y:{y}] terminée. Feu de signal niv. {l}, barricade niv. {b}, {n} soldats sur place (puissance de défense {p}).', 'Zwiad {name} w [X:{x} Y:{y}] zakończony. Ognisko sygnałowe poz. {l}, barykada poz. {b}, żołnierzy w domu: {n} (siła obrony {p}).', 'Verkenning van {name} bij [X:{x} Y:{y}] voltooid. Signaalvuur niv. {l}, barricade niv. {b}, {n} soldaten thuis (verdedigingskracht {p}).', '{name} 정찰 완료 [X:{x} Y:{y}]. 봉화대 Lv.{l}, 바리케이드 Lv.{b}, 주둔 병사 {n}명(방어력 {p}).', '对{name}的侦察完成 [X:{x} Y:{y}]。烽火台 {l}级，路障 {b}级，驻守士兵{n}名（防御战力{p}）。'],
  ['Ein Feuerwall schützt deine Siedlung für 10 Minuten.', 'A wall of fire protects your settlement for 10 minutes.', 'Bir ateş duvarı yerleşimini 10 dakika koruyor.', 'Un mur de feu protège ton village pendant 10 minutes.', 'Ognisty mur chroni twoją osadę przez 10 minut.', 'Een vuurmuur beschermt je nederzetting 10 minuten lang.', '화염벽이 10분 동안 정착지를 보호합니다.', '火墙将保护你的营地10分钟。'],
  ["Ein Feuerring schützt deine Siedlung für 10 Minuten.", "A Fire Ring protects your settlement for 10 minutes.", "Bir Ateş Halkası yerleşimini 10 dakika koruyor.", "Un anneau de feu protège ton village pendant 10 minutes.", "Pierścień ognia chroni twoją osadę przez 10 minut.", "Een vuurring beschermt je nederzetting 10 minuten.", "불꽃 고리가 10분 동안 정착지를 보호합니다.", "火环将保护你的营地 10 分钟。"],
  ["Ein Teil deiner Verluste fällt, je überlegener du bist, desto weniger. Der Rest kommt ins Krankenzelt, bei voller Belegung auf den Friedhof. Dein Feuerring erlischt beim Angriff.", "Part of your losses die, the fewer the stronger you are. The rest go to the sick tent, or the graveyard when it is full. Your Fire Ring goes out when you attack.", "Kayıpların bir kısmı ölür; ne kadar üstünsen o kadar az. Kalanlar revire, doluysa mezarlığa gider. Saldırınca Ateş Halkan söner.", "Une partie de tes pertes meurt, d’autant moins que tu es supérieur. Le reste va à la tente des malades, ou au cimetière si elle est pleine. Ton anneau de feu s’éteint quand tu attaques.", "Część strat ginie, tym mniej, im jesteś silniejszy. Reszta trafia do namiotu chorych, a gdy jest pełny, na cmentarz. Twój pierścień ognia gaśnie przy ataku.", "Een deel van je verliezen sneuvelt, minder naarmate je sterker bent. De rest gaat naar de ziekentent, of naar het kerkhof als die vol is. Je vuurring dooft bij de aanval.", "손실의 일부는 사망하며, 우세할수록 적습니다. 나머지는 치료 천막으로, 가득 차면 묘지로 갑니다. 공격하면 불꽃 고리가 꺼집니다.", "部分损失会阵亡，你越占优势越少。其余进入伤兵帐篷，已满则进入墓地。你发动攻击时火环会熄灭。"],
  // Geschenkcodes
  ['Geschenkcode eingelöst: {code}', 'Gift code redeemed: {code}', 'Hediye kodu kullanıldı: {code}', 'Code cadeau utilisé : {code}', 'Wykorzystano kod: {code}', 'Cadeaucode ingewisseld: {code}', '선물 코드 사용: {code}', '礼包码已兑换：{code}'],
  ['Admin-Testpaket: {code}', 'Admin test package: {code}', 'Yönetici test paketi: {code}', 'Paquet de test admin : {code}', 'Pakiet testowy admina: {code}', 'Admin-testpakket: {code}', '관리자 테스트 패키지: {code}', '管理员测试礼包：{code}'],
  ['Testpaket: {code}', 'Test package: {code}', 'Test paketi: {code}', 'Paquet de test : {code}', 'Pakiet testowy: {code}', 'Testpakket: {code}', '테스트 패키지: {code}', '测试礼包：{code}'],
  ['Starterpaket: 500 Saphire, Basalt, Nahrung & Holz', 'Starter pack: 500 sapphires, basalt, food & wood', 'Başlangıç paketi: 500 safir, bazalt, yiyecek ve odun', 'Pack de départ : 500 saphirs, basalte, nourriture et bois', 'Pakiet startowy: 500 szafirów, bazalt, jedzenie i drewno', 'Startpakket: 500 saffieren, basalt, voedsel en hout', '스타터 패키지: 사파이어 500, 현무암, 식량, 나무', '新手礼包：500蓝宝石、玄武岩、食物和木材'],
  ['1.000× Heldensplitter, Kisten, Knochen & alle 15 Beschleuniger', '1,000× hero shards, chests, bones & all 15 speed-ups', '1.000× kahraman parçası, sandık, kemik ve 15 hızlandırıcının tümü', '1 000× fragments de héros, coffres, os et les 15 accélérateurs', '1000× odłamki bohaterów, skrzynie, kości i wszystkie 15 przyspieszeń', '1000× heldenscherven, kisten, botten en alle 15 versnellers', '영웅 조각·상자·뼈 1,000개와 가속 아이템 15종 전부', '1000×英雄碎片、宝箱、骨头和全部15种加速道具'],
  ['10× Marsch-Tempo 25 % und 10× Marsch-Tempo 50 %', '10× march speed 25 % and 10× march speed 50 %', '10× %25 yürüyüş hızı ve 10× %50 yürüyüş hızı', '10× vitesse de marche 25 % et 10× vitesse de marche 50 %', '10× tempo marszu 25 % i 10× tempo marszu 50 %', '10× marstempo 25 % en 10× marstempo 50 %', '행군 속도 25 % 10개와 50 % 10개', '10×行军加速25%和10×行军加速50%'],
  ['Dein Geschenkcode „{code}“ wurde erfolgreich bestätigt!', 'Your gift code “{code}” was confirmed!', '“{code}” hediye kodun onaylandı!', 'Ton code cadeau « {code} » a été validé !', 'Twój kod „{code}” został potwierdzony!', 'Je cadeaucode “{code}” is bevestigd!', '선물 코드 “{code}”가 확인되었습니다!', '你的礼包码“{code}”已验证成功！'],
  ['Im Anhang findest du dein kleines Starterpaket mit 500 Saphiren sowie Vorräten an Basalt, Nahrung und Holz.', 'Attached is your small starter pack with 500 sapphires plus basalt, food and wood.', 'Ekte 500 safir ile bazalt, yiyecek ve odundan oluşan küçük başlangıç paketin var.', 'En pièce jointe : ton petit pack de départ avec 500 saphirs, du basalte, de la nourriture et du bois.', 'W załączniku mały pakiet startowy: 500 szafirów oraz bazalt, jedzenie i drewno.', 'In de bijlage zit je kleine startpakket met 500 saffieren plus basalt, voedsel en hout.', '첨부된 스타터 패키지에는 사파이어 500개와 현무암, 식량, 나무가 들어 있습니다.', '附件是你的新手小礼包：500蓝宝石以及玄武岩、食物和木材。'],
  ['Klicke unten auf „Belohnung einsammeln“ (oder „Lesen & Alles Nehmen“ in der Nachrichtenliste), um die Inhalte deinem Lager gutzuschreiben.', 'Tap “Collect reward” below (or “Read & take all” in the message list) to add the contents to your storage.', 'İçeriği depona eklemek için aşağıdaki “Ödülü topla” (veya listede “Oku ve hepsini al”) düğmesine dokun.', 'Touche « Récupérer » ci-dessous (ou « Tout lire et prendre » dans la liste) pour ajouter le contenu à ton entrepôt.', 'Kliknij „Odbierz nagrodę” poniżej (lub „Przeczytaj i zabierz” na liście), aby dodać zawartość do magazynu.', 'Tik hieronder op “Beloning ophalen” (of “Lezen & alles nemen” in de lijst) om de inhoud aan je opslag toe te voegen.', '아래 “보상 받기”(또는 목록의 “읽고 모두 받기”)를 누르면 창고에 지급됩니다.', '点击下方“领取奖励”（或消息列表中的“全部阅读并领取”），内容将存入你的仓库。'],
  ['Dieses Admin-Testpaket enthält jeweils 1.000 Stück aller allgemeinen Heldensplitter (Blau, Lila, Gold), Ausrüstungskisten, Urzeit-Knochen, Goldenen Knochen sowie sämtlicher Beschleuniger (Allgemein, Bauen, Ausbildung, Forschung, Heilung in 1h, 8h und 24h).', 'This admin test package contains 1,000 of each: all general hero shards (blue, purple, gold), gear chests, primal bones, golden bones and all speed-ups (general, building, training, research, healing in 1h, 8h and 24h).', 'Bu yönetici test paketi her birinden 1.000 adet içerir: tüm genel kahraman parçaları (mavi, mor, altın), ekipman sandıkları, ilkel kemik, altın kemik ve tüm hızlandırıcılar (genel, inşaat, eğitim, araştırma, tedavi; 1s, 8s, 24s).', 'Ce paquet de test contient 1 000 exemplaires de chaque : fragments de héros généraux (bleu, violet, or), coffres d’équipement, os primitifs, os dorés et tous les accélérateurs (général, construction, entraînement, recherche, soins en 1 h, 8 h et 24 h).', 'Pakiet testowy zawiera po 1000 sztuk: wszystkie ogólne odłamki bohaterów (niebieskie, fioletowe, złote), skrzynie ekwipunku, pradawne kości, złote kości i wszystkie przyspieszenia (ogólne, budowa, szkolenie, badania, leczenie: 1 h, 8 h, 24 h).', 'Dit admin-testpakket bevat van alles 1000 stuks: alle algemene heldenscherven (blauw, paars, goud), uitrustingskisten, oerbotten, gouden botten en alle versnellers (algemeen, bouwen, training, onderzoek, genezing in 1u, 8u en 24u).', '이 테스트 패키지에는 일반 영웅 조각(파랑, 보라, 금), 장비 상자, 원시 뼈, 황금 뼈, 모든 가속 아이템(일반, 건설, 훈련, 연구, 치료 1·8·24시간)이 각각 1,000개씩 들어 있습니다.', '本测试礼包各含1000个：全部通用英雄碎片（蓝、紫、金）、装备宝箱、远古骨头、黄金骨头以及全部加速道具（通用、建造、训练、研究、治疗，1小时、8小时、24小时）。'],
  ['Erst beim Klick auf „Belohnung einsammeln“ (oder „Lesen & Alles Nehmen“) werden die Gegenstände deinem Spielerinventar gutgeschrieben.', 'The items are added to your inventory only when you tap “Collect reward” (or “Read & take all”).', 'Eşyalar ancak “Ödülü topla” (veya “Oku ve hepsini al”) dediğinde envanterine eklenir.', 'Les objets ne sont ajoutés à ton inventaire qu’après « Récupérer » (ou « Tout lire et prendre »).', 'Przedmioty trafią do ekwipunku dopiero po kliknięciu „Odbierz nagrodę” (lub „Przeczytaj i zabierz”).', 'De voorwerpen komen pas in je inventaris als je op “Beloning ophalen” (of “Lezen & alles nemen”) tikt.', '“보상 받기”(또는 “읽고 모두 받기”)를 눌러야 인벤토리에 지급됩니다.', '只有点击“领取奖励”（或“全部阅读并领取”）后，物品才会进入背包。'],
  ['Dein Testpaket mit Tempo-Items für laufende Märsche.', 'Your test package with speed items for marches in progress.', 'Süren yürüyüşler için hız eşyaları içeren test paketin.', 'Ton paquet de test avec des objets d’accélération pour les marches en cours.', 'Twój pakiet testowy z przyspieszeniami dla trwających marszów.', 'Je testpakket met tempo-items voor lopende marsen.', '진행 중인 행군용 속도 아이템 테스트 패키지입니다.', '用于行军中部队的加速道具测试礼包。'],
  ['Allgemeiner Heldensplitter (Blau)', 'General hero shard (blue)', 'Genel kahraman parçası (mavi)', 'Fragment de héros général (bleu)', 'Ogólny odłamek bohatera (niebieski)', 'Algemene heldenscherf (blauw)', '일반 영웅 조각(파랑)', '通用英雄碎片（蓝）'],
  ['Allgemeiner Heldensplitter (Lila)', 'General hero shard (purple)', 'Genel kahraman parçası (mor)', 'Fragment de héros général (violet)', 'Ogólny odłamek bohatera (fioletowy)', 'Algemene heldenscherf (paars)', '일반 영웅 조각(보라)', '通用英雄碎片（紫）'],
  ['Allgemeiner Heldensplitter (Gold)', 'General hero shard (gold)', 'Genel kahraman parçası (altın)', 'Fragment de héros général (or)', 'Ogólny odłamek bohatera (złoty)', 'Algemene heldenscherf (goud)', '일반 영웅 조각(금)', '通用英雄碎片（金）'],
  ['Ausrüstungskiste', 'Gear chest', 'Ekipman sandığı', 'Coffre d’équipement', 'Skrzynia ekwipunku', 'Uitrustingskist', '장비 상자', '装备宝箱'],
  ['Urzeit-Knochen', 'Primal bones', 'İlkel kemik', 'Os primitifs', 'Pradawne kości', 'Oerbotten', '원시 뼈', '远古骨头'],
  ['Goldene Knochen', 'Golden bones', 'Altın kemik', 'Os dorés', 'Złote kości', 'Gouden botten', '황금 뼈', '黄金骨头'],
  ['Marsch-Tempo {p} %', 'March speed {p} %', 'Yürüyüş hızı %{p}', 'Vitesse de marche {p} %', 'Tempo marszu {p} %', 'Marstempo {p} %', '행군 속도 {p} %', '行军加速{p}%'],
  // Werte-Boni und Helden
  ['{unit}-Angriff', '{unit} attack', '{unit} saldırısı', '{unit} : attaque', '{unit}: atak', '{unit}: aanval', '{unit} 공격력', '{unit}攻击'],
  ['{unit}-Verteidigung', '{unit} defence', '{unit} savunması', '{unit} : défense', '{unit}: obrona', '{unit}: verdediging', '{unit} 방어력', '{unit}防御'],
  ['{unit}-Tödlichkeit', '{unit} lethality', '{unit} öldürücülüğü', '{unit} : létalité', '{unit}: śmiertelność', '{unit}: dodelijkheid', '{unit} 치명력', '{unit}杀伤'],
  ['{unit}-Gesundheit', '{unit} health', '{unit} canı', '{unit} : santé', '{unit}: zdrowie', '{unit}: gezondheid', '{unit} 체력', '{unit}生命'],
  ['Keulenschwinger', 'Clubmen', 'Sopacılar', 'Porteurs de massue', 'Maczugownicy', 'Knuppelvechters', '몽둥이병', '棒兵'],
  ['Dinoreiter', 'Dino riders', 'Dino binicileri', 'Cavaliers de dinos', 'Jeźdźcy dinozaurów', 'Dinoruiters', '공룡 기수', '恐龙骑手'],
  ['Steinschleuderer', 'Slingers', 'Sapancılar', 'Frondeurs', 'Procarze', 'Slingeraars', '투석병', '投石兵'],
  ['Nahkampf', 'Melee', 'Yakın dövüş', 'Mêlée', 'Walka wręcz', 'Nabij', '근접', '近战'],
  ['Fernkampf', 'Ranged', 'Uzak dövüş', 'Distance', 'Dystans', 'Afstand', '원거리', '远程'],
  ['Tank', 'Tank', 'Tank', 'Tank', 'Tank', 'Tank', '탱커', '坦克'],
  // Postfach: Beschriftungen und Meldungen
  ['Belohnung konnte nicht eingesammelt werden.', 'The reward could not be collected.', 'Ödül toplanamadı.', 'Impossible de récupérer la récompense.', 'Nie udało się odebrać nagrody.', 'De beloning kon niet worden opgehaald.', '보상을 받을 수 없습니다.', '无法领取奖励。'],
  ['Belohnung eingesammelt: {list}.', 'Reward collected: {list}.', 'Ödül toplandı: {list}.', 'Récompense récupérée : {list}.', 'Odebrano nagrodę: {list}.', 'Beloning opgehaald: {list}.', '보상 획득: {list}.', '已领取奖励：{list}。'],
  ['Belohnung eingesammelt.', 'Reward collected.', 'Ödül toplandı.', 'Récompense récupérée.', 'Odebrano nagrodę.', 'Beloning opgehaald.', '보상을 받았습니다.', '已领取奖励。'],
  ['Alle Nachrichten gelesen & {n} Belohnungen abgeholt.', 'All messages read & {n} rewards collected.', 'Tüm mesajlar okundu, {n} ödül alındı.', 'Tous les messages lus et {n} récompenses récupérées.', 'Przeczytano wszystko i odebrano nagrody: {n}.', 'Alle berichten gelezen en {n} beloningen opgehaald.', '모든 메시지를 읽고 보상 {n}개를 받았습니다.', '已读全部消息并领取{n}份奖励。'],
  ['Alle Nachrichten gelesen & {n} Belohnung abgeholt.', 'All messages read & {n} reward collected.', 'Tüm mesajlar okundu, {n} ödül alındı.', 'Tous les messages lus et {n} récompense récupérée.', 'Przeczytano wszystko i odebrano {n} nagrodę.', 'Alle berichten gelezen en {n} beloning opgehaald.', '모든 메시지를 읽고 보상 {n}개를 받았습니다.', '已读全部消息并领取{n}份奖励。'],
  ['Alle Nachrichten gelesen & {n} Belohnungen abgeholt ({list}).', 'All messages read & {n} rewards collected ({list}).', 'Tüm mesajlar okundu, {n} ödül alındı ({list}).', 'Tous les messages lus et {n} récompenses récupérées ({list}).', 'Przeczytano wszystko i odebrano nagrody: {n} ({list}).', 'Alle berichten gelezen en {n} beloningen opgehaald ({list}).', '모든 메시지를 읽고 보상 {n}개를 받았습니다 ({list}).', '已读全部消息并领取{n}份奖励（{list}）。'],
  ['Alle Nachrichten gelesen & {n} Belohnung abgeholt ({list}).', 'All messages read & {n} reward collected ({list}).', 'Tüm mesajlar okundu, {n} ödül alındı ({list}).', 'Tous les messages lus et {n} récompense récupérée ({list}).', 'Przeczytano wszystko i odebrano {n} nagrodę ({list}).', 'Alle berichten gelezen en {n} beloning opgehaald ({list}).', '모든 메시지를 읽고 보상 {n}개를 받았습니다 ({list}).', '已读全部消息并领取{n}份奖励（{list}）。'],
  ['Alle Nachrichten als gelesen markiert.', 'All messages marked as read.', 'Tüm mesajlar okundu olarak işaretlendi.', 'Tous les messages sont marqués comme lus.', 'Wszystkie wiadomości oznaczone jako przeczytane.', 'Alle berichten als gelezen gemarkeerd.', '모든 메시지를 읽음 처리했습니다.', '全部消息已标记为已读。'],
  ['Nachricht konnte nicht gelöscht werden.', 'The message could not be deleted.', 'Mesaj silinemedi.', 'Impossible de supprimer le message.', 'Nie można usunąć wiadomości.', 'Het bericht kon niet worden verwijderd.', '메시지를 삭제할 수 없습니다.', '无法删除消息。'],
  ['Nachricht gelöscht.', 'Message deleted.', 'Mesaj silindi.', 'Message supprimé.', 'Wiadomość usunięta.', 'Bericht verwijderd.', '메시지를 삭제했습니다.', '消息已删除。'],
  ['Keine gelesenen Nachrichten (ohne Stern oder offene Belohnung) zum Löschen.', 'No read messages to delete (without star or open reward).', 'Silinecek okunmuş mesaj yok (yıldızsız ve ödülsüz).', 'Aucun message lu à supprimer (sans étoile ni récompense).', 'Brak przeczytanych wiadomości do usunięcia (bez gwiazdki i nagrody).', 'Geen gelezen berichten om te verwijderen (zonder ster of beloning).', '삭제할 읽은 메시지가 없습니다(별표·미수령 보상 제외).', '没有可删除的已读消息（星标和未领奖励除外）。'],
  ['{n} gelesene Nachrichten gelöscht.', '{n} read messages deleted.', '{n} okunmuş mesaj silindi.', '{n} messages lus supprimés.', 'Usunięto przeczytane wiadomości: {n}.', '{n} gelezen berichten verwijderd.', '읽은 메시지 {n}개를 삭제했습니다.', '已删除{n}条已读消息。'],
  ['{n} gelesene Nachricht gelöscht.', '{n} read message deleted.', '{n} okunmuş mesaj silindi.', '{n} message lu supprimé.', 'Usunięto przeczytaną wiadomość: {n}.', '{n} gelezen bericht verwijderd.', '읽은 메시지 {n}개를 삭제했습니다.', '已删除{n}条已读消息。'],
  ['Geteilter Bericht im Postfach unter „Stern“ gespeichert.', 'Shared report saved to your mailbox under “Star”.', 'Paylaşılan rapor posta kutusunda “Yıldız” altına kaydedildi.', 'Rapport partagé enregistré sous « Étoile ».', 'Udostępniony raport zapisany w zakładce „Gwiazdka”.', 'Gedeeld rapport opgeslagen onder “Ster”.', '공유된 보고서를 “별표”에 저장했습니다.', '分享的报告已保存到“星标”。'],
  ['Nachricht im Tab „Stern“ gespeichert.', 'Message saved in the “Star” tab.', 'Mesaj “Yıldız” sekmesine kaydedildi.', 'Message enregistré dans l’onglet « Étoile ».', 'Wiadomość zapisana w zakładce „Gwiazdka”.', 'Bericht opgeslagen onder “Ster”.', '메시지를 “별표” 탭에 저장했습니다.', '消息已保存到“星标”。'],
  ['Stern-Markierung entfernt.', 'Star removed.', 'Yıldız kaldırıldı.', 'Étoile retirée.', 'Usunięto gwiazdkę.', 'Ster verwijderd.', '별표를 해제했습니다.', '已取消星标。'],
  ['Bericht konnte nicht im Welt-Chat geteilt werden.', 'The report could not be shared in world chat.', 'Rapor dünya sohbetinde paylaşılamadı.', 'Impossible de partager le rapport dans le chat mondial.', 'Nie udało się udostępnić na czacie świata.', 'Het rapport kon niet in de wereldchat worden gedeeld.', '월드 채팅에 공유할 수 없습니다.', '无法分享到世界频道。'],
  ['Bericht als klickbare Karte im Welt-Chat geteilt!', 'Report shared as a card in world chat!', 'Rapor dünya sohbetinde kart olarak paylaşıldı!', 'Rapport partagé dans le chat mondial !', 'Raport udostępniony na czacie świata!', 'Rapport als kaart gedeeld in de wereldchat!', '월드 채팅에 카드로 공유했습니다!', '报告已分享到世界频道！'],
  ['Bericht konnte nicht im Allianz-Chat geteilt werden.', 'The report could not be shared in alliance chat.', 'Rapor ittifak sohbetinde paylaşılamadı.', 'Impossible de partager le rapport dans le chat d’alliance.', 'Nie udało się udostępnić na czacie sojuszu.', 'Het rapport kon niet in de alliantiechat worden gedeeld.', '동맹 채팅에 공유할 수 없습니다.', '无法分享到联盟频道。'],
  ['Bericht als klickbare Karte im Allianz-Chat geteilt!', 'Report shared as a card in alliance chat!', 'Rapor ittifak sohbetinde kart olarak paylaşıldı!', 'Rapport partagé dans le chat d’alliance !', 'Raport udostępniony na czacie sojuszu!', 'Rapport als kaart gedeeld in de alliantiechat!', '동맹 채팅에 카드로 공유했습니다!', '报告已分享到联盟频道！'],
  ['Bericht in die Zwischenablage kopiert!', 'Report copied to the clipboard!', 'Rapor panoya kopyalandı!', 'Rapport copié dans le presse-papiers !', 'Raport skopiowany do schowka!', 'Rapport naar het klembord gekopieerd!', '보고서를 클립보드에 복사했습니다!', '报告已复制到剪贴板！'],
  ['Geteilt: {text}', 'Shared: {text}', 'Paylaşıldı: {text}', 'Partagé : {text}', 'Udostępniono: {text}', 'Gedeeld: {text}', '공유됨: {text}', '已分享：{text}'],
  ['Nachrichten und Berichte', 'Messages and reports', 'Mesajlar ve raporlar', 'Messages et rapports', 'Wiadomości i raporty', 'Berichten en rapporten', '메시지와 보고서', '消息与报告'],
  ['Zurück zum Chat', 'Back to chat', 'Sohbete dön', 'Retour au chat', 'Wróć do czatu', 'Terug naar de chat', '채팅으로 돌아가기', '返回聊天'],
  ['Zurück zur Nachrichtenliste', 'Back to the message list', 'Mesaj listesine dön', 'Retour à la liste', 'Wróć do listy', 'Terug naar de lijst', '목록으로 돌아가기', '返回消息列表'],
  ['Postfach schließen', 'Close mailbox', 'Posta kutusunu kapat', 'Fermer la messagerie', 'Zamknij skrzynkę', 'Postvak sluiten', '우편함 닫기', '关闭邮箱'],
  ['Schließen', 'Close', 'Kapat', 'Fermer', 'Zamknij', 'Sluiten', '닫기', '关闭'],
  ['Nachrichten-Kategorien', 'Message categories', 'Mesaj kategorileri', 'Catégories de messages', 'Kategorie wiadomości', 'Berichtcategorieën', '메시지 분류', '消息分类'],
  ['Mit Stern markiert', 'Starred', 'Yıldızlı', 'Avec étoile', 'Z gwiazdką', 'Met ster', '별표 표시됨', '已加星标'],
  ['Ungelesen', 'Unread', 'Okunmadı', 'Non lu', 'Nieprzeczytane', 'Ongelezen', '읽지 않음', '未读'],
  ['Vorherige Nachricht', 'Previous message', 'Önceki mesaj', 'Message précédent', 'Poprzednia wiadomość', 'Vorig bericht', '이전 메시지', '上一条'],
  ['Nächste Nachricht', 'Next message', 'Sonraki mesaj', 'Message suivant', 'Następna wiadomość', 'Volgend bericht', '다음 메시지', '下一条'],
  ['Ort auf der Weltkarte', 'Location on the world map', 'Dünya haritasında konum', 'Lieu sur la carte du monde', 'Miejsce na mapie świata', 'Plek op de wereldkaart', '월드맵 위치', '世界地图位置'],
  ['Auf Weltkarte zeigen', 'Show on world map', 'Haritada göster', 'Voir sur la carte', 'Pokaż na mapie', 'Toon op de wereldkaart', '월드맵에서 보기', '在地图上显示'],
  ['Belohnungs-Anhang', 'Reward attachment', 'Ödül eki', 'Récompense jointe', 'Załącznik z nagrodą', 'Beloningsbijlage', '첨부 보상', '奖励附件'],
  ['Bereit zum Einsammeln', 'Ready to collect', 'Toplanmaya hazır', 'Prête à récupérer', 'Gotowe do odebrania', 'Klaar om op te halen', '수령 가능', '可领取'],
  ['Bereits eingesammelt', 'Already collected', 'Zaten alındı', 'Déjà récupérée', 'Już odebrane', 'Al opgehaald', '수령 완료', '已领取'],
  ['Belohnung einsammeln', 'Collect reward', 'Ödülü topla', 'Récupérer', 'Odbierz nagrodę', 'Beloning ophalen', '보상 받기', '领取奖励'],
  ['Belohnung wurde deinem Dorflager gutgeschrieben', 'Reward added to your village storage', 'Ödül köy depona eklendi', 'Récompense ajoutée à l’entrepôt', 'Nagroda trafiła do magazynu', 'Beloning toegevoegd aan je dorpsopslag', '보상이 마을 창고에 지급되었습니다', '奖励已存入村庄仓库'],
  ['Brief nicht gefunden.', 'Message not found.', 'Mesaj bulunamadı.', 'Message introuvable.', 'Nie znaleziono wiadomości.', 'Bericht niet gevonden.', '메시지를 찾을 수 없습니다.', '找不到该消息。'],
  ['Dieser Brief enthält keine Belohnung.', 'This message has no reward.', 'Bu mesajda ödül yok.', 'Ce message ne contient pas de récompense.', 'Ta wiadomość nie ma nagrody.', 'Dit bericht bevat geen beloning.', '이 메시지에는 보상이 없습니다.', '该消息没有奖励。'],
  ['Belohnung wurde bereits eingesammelt.', 'The reward was already collected.', 'Ödül zaten alınmış.', 'La récompense a déjà été récupérée.', 'Nagroda została już odebrana.', 'De beloning is al opgehaald.', '이미 받은 보상입니다.', '奖励已领取过。'],
  ['Bitte sammle zuerst den Belohnungs-Anhang ein.', 'Please collect the attached reward first.', 'Önce ekteki ödülü topla.', 'Récupère d’abord la récompense jointe.', 'Najpierw odbierz załączoną nagrodę.', 'Haal eerst de bijgevoegde beloning op.', '먼저 첨부 보상을 받으세요.', '请先领取附件奖励。'],
  ['Angreifer', 'Attacker', 'Saldıran', 'Attaquant', 'Atakujący', 'Aanvaller', '공격자', '进攻方'],
  ['Verteidiger', 'Defender', 'Savunan', 'Défenseur', 'Obrońca', 'Verdediger', '방어자', '防守方'],
  ['Leicht verletzt', 'Lightly wounded', 'Hafif yaralı', 'Blessés légers', 'Lekko ranni', 'Licht gewond', '경상', '轻伤'],
  ['Schlachtdetails', 'Battle details', 'Savaş ayrıntıları', 'Détails de la bataille', 'Szczegóły bitwy', 'Gevechtsdetails', '전투 상세', '战斗详情'],
  ['Schlachtdetails ausblenden', 'Hide battle details', 'Ayrıntıları gizle', 'Masquer les détails', 'Ukryj szczegóły', 'Details verbergen', '상세 숨기기', '隐藏详情'],
  ['Stat-Boni', 'Stat bonuses', 'Değer bonusları', 'Bonus de statistiques', 'Premie statystyk', 'Waardebonussen', '능력치 보너스', '属性加成'],
  ['Kopiert!', 'Copied!', 'Kopyalandı!', 'Copié !', 'Skopiowano!', 'Gekopieerd!', '복사됨!', '已复制！'],
  ['Barrikade Stufe {l}', 'Barricade level {l}', 'Barikat seviyesi {l}', 'Barricade niveau {l}', 'Barykada poziom {l}', 'Barricade niveau {l}', '바리케이드 {l}레벨', '路障{l}级'],
  ['Tippen, um den vollständigen Spähbericht zu öffnen', 'Tap to open the full scout report', 'Tam keşif raporunu açmak için dokun', 'Toucher pour ouvrir le rapport d’éclaireur', 'Dotknij, aby otworzyć pełny raport zwiadu', 'Tik om het volledige verkennersrapport te openen', '눌러서 전체 정찰 보고서 열기', '点击查看完整侦察报告'],
  ['Tippen, um den vollständigen Kampfbericht zu öffnen', 'Tap to open the full battle report', 'Tam savaş raporunu açmak için dokun', 'Toucher pour ouvrir le rapport de combat', 'Dotknij, aby otworzyć pełny raport bitewny', 'Tik om het volledige gevechtsrapport te openen', '눌러서 전체 전투 보고서 열기', '点击查看完整战斗报告'],
  ['Bericht öffnen', 'Open report', 'Raporu aç', 'Ouvrir le rapport', 'Otwórz raport', 'Rapport openen', '보고서 열기', '打开报告'],
  ['Ziel', 'Target', 'Hedef', 'Cible', 'Cel', 'Doel', '목표', '目标'],
  ['Macht', 'Power', 'Güç', 'Puissance', 'Moc', 'Kracht', '전투력', '战力'],
  ['Barrikade', 'Barricade', 'Barikat', 'Barricade', 'Barykada', 'Barricade', '바리케이드', '路障'],
  ['St. {num}', 'Lv. {num}', 'Sv. {num}', 'Niv. {num}', 'Poz. {num}', 'Nv. {num}', 'Lv.{num}', '{num}级'],
  ['Truppen', 'Troops', 'Birlikler', 'Troupes', 'Wojska', 'Troepen', '병력', '部队'],
  ['Plünderbar', 'Lootable', 'Yağmalanabilir', 'Pillable', 'Do złupienia', 'Te plunderen', '약탈 가능', '可掠夺'],
  ['Schwadron', 'Squad', 'Birlik', 'Escouade', 'Oddział', 'Eskader', '부대', '小队'],
  ['Verluste', 'Losses', 'Kayıplar', 'Pertes', 'Straty', 'Verliezen', '전사', '阵亡'],
  ['Schaden in dieser Rallye', 'Damage in this rally', 'Bu akındaki hasar', 'Dégâts de ce ralliement', 'Obrażenia w tej zbiórce', 'Schade in deze rally', '이번 랠리의 피해', '本次集结的伤害'],
  ['Verletzt', 'Wounded', 'Yaralı', 'Blessés', 'Ranni', 'Gewond', '부상', '受伤'],
  ['Zum Kampfort', 'To the battlefield', 'Savaş yerine git', 'Vers le champ de bataille', 'Na miejsce walki', 'Naar het slagveld', '전투 장소로', '前往战场'],
  ['Barrikade St.{l}', 'Barricade Lv.{l}', 'Barikat Sv.{l}', 'Barricade niv. {l}', 'Barykada poz. {l}', 'Barricade nv. {l}', '바리케이드 Lv.{l}', '路障{l}级'],
  ['SIEG', 'WIN', 'ZAFER', 'VICTOIRE', 'WYGRANA', 'WINST', '승리', '胜利'],
  ['NIEDERLAGE', 'DEFEAT', 'YENİLGİ', 'DÉFAITE', 'PRZEGRANA', 'VERLIES', '패배', '失败'],
  // Hinweiskarten im Dorf
  ['Ausbildung abgeschlossen', 'Training complete', 'Eğitim tamamlandı', 'Entraînement terminé', 'Szkolenie zakończone', 'Training voltooid', '훈련 완료', '训练完成'],
  ['Ausbau abgeschlossen', 'Upgrade complete', 'Yükseltme tamamlandı', 'Amélioration terminée', 'Rozbudowa zakończona', 'Uitbreiding voltooid', '건설 완료', '升级完成'],
  ['Forschung abgeschlossen', 'Research complete', 'Araştırma tamamlandı', 'Recherche terminée', 'Badanie zakończone', 'Onderzoek voltooid', '연구 완료', '研究完成'],
  ['Heilung abgeschlossen', 'Healing complete', 'Tedavi tamamlandı', 'Soins terminés', 'Leczenie zakończone', 'Genezing voltooid', '치료 완료', '治疗完成'],
  ['Beschleuniger eingesetzt', 'Speed-up used', 'Hızlandırıcı kullanıldı', 'Accélérateur utilisé', 'Użyto przyspieszenia', 'Versneller gebruikt', '가속 사용', '已使用加速'],
  ['Ausbildung gestartet', 'Training started', 'Eğitim başladı', 'Entraînement lancé', 'Rozpoczęto szkolenie', 'Training gestart', '훈련 시작', '开始训练'],
  ['Ausbildung ({unit})', 'Training ({unit})', 'Eğitim ({unit})', 'Entraînement ({unit})', 'Szkolenie ({unit})', 'Training ({unit})', '훈련 ({unit})', '训练（{unit}）'],
  ['Ausbildung ({num} Kasernen)', 'Training ({num} barracks)', 'Eğitim ({num} kışla)', 'Entraînement ({num} casernes)', 'Szkolenie (koszary: {num})', 'Training ({num} kazernes)', '훈련 (병영 {num}곳)', '训练（{num}座兵营）'],
  ['Soldaten-Aufwertung (St. {num} → St. {num2})', 'Troop upgrade (Lv. {num} → Lv. {num2})', 'Asker yükseltme (Sv. {num} → Sv. {num2})', 'Promotion (niv. {num} → niv. {num2})', 'Awans wojsk (poz. {num} → poz. {num2})', 'Troepenupgrade (nv. {num} → nv. {num2})', '병사 승급 (Lv.{num} → Lv.{num2})', '士兵晋升（{num}级→{num2}级）'],
  ['+{n} {unit} einsatzbereit!', '+{n} {unit} ready for battle!', '+{n} {unit} göreve hazır!', '+{n} {unit} prêts au combat !', '+{n} {unit} gotowi do walki!', '+{n} {unit} inzetbaar!', '{unit} +{n} 준비 완료!', '{unit} +{n}，可以出战！'],
  ['+{n} {unit} einsatzbereit (−{num} Saphire)', '+{n} {unit} ready (−{num} sapphires)', '+{n} {unit} hazır (−{num} safir)', '+{n} {unit} prêts (−{num} saphirs)', '+{n} {unit} gotowi (−{num} szafirów)', '+{n} {unit} inzetbaar (−{num} saffieren)', '{unit} +{n} 준비 완료 (사파이어 −{num})', '{unit} +{n}，可以出战（−{num}蓝宝石）'],
  ['+{n} {unit} · Rückerstattung: {list}', '+{n} {unit} · Refunded: {list}', '+{n} {unit} · İade: {list}', '+{n} {unit} · Remboursé : {list}', '+{n} {unit} · Zwrot: {list}', '+{n} {unit} · Terugbetaald: {list}', '+{n} {unit} · 환급: {list}', '+{n} {unit} · 返还：{list}'],
  ['{name} erreicht Stufe {num}!', '{name} reached level {num}!', '{name} seviye {num} oldu!', '{name} atteint le niveau {num} !', '{name}: poziom {num}!', '{name} bereikt niveau {num}!', '{name} {num}레벨 달성!', '{name}升到{num}级！'],
  ['{name} erreicht Stufe {num} (−{num2} Saphire)', '{name} reached level {num} (−{num2} sapphires)', '{name} seviye {num} oldu (−{num2} safir)', '{name} atteint le niveau {num} (−{num2} saphirs)', '{name}: poziom {num} (−{num2} szafirów)', '{name} bereikt niveau {num} (−{num2} saffieren)', '{name} {num}레벨 달성 (사파이어 −{num2})', '{name}升到{num}级（−{num2}蓝宝石）'],
  ['{name} sofort beendet (−{num} Saphire)', '{name} finished instantly (−{num} sapphires)', '{name} anında bitirildi (−{num} safir)', '{name} terminé aussitôt (−{num} saphirs)', '{name}: ukończono natychmiast (−{num} szafirów)', '{name} direct voltooid (−{num} saffieren)', '{name} 즉시 완료 (사파이어 −{num})', '{name}立即完成（−{num}蓝宝石）'],
  ['{name} abgeschlossen!', '{name} complete!', '{name} tamamlandı!', '{name} : terminé !', '{name}: ukończono!', '{name} voltooid!', '{name} 완료!', '{name}已完成！'],
  ['{name} · Rückerstattung: {list}', '{name} · Refunded: {list}', '{name} · İade: {list}', '{name} · Remboursé : {list}', '{name} · Zwrot: {list}', '{name} · Terugbetaald: {list}', '{name} · 환급: {list}', '{name} · 返还：{list}'],
  ['{num} Einheiten genesen · Rückerstattung: {list}', '{num} units recovered · Refunded: {list}', '{num} birlik iyileşti · İade: {list}', '{num} unités soignées · Remboursé : {list}', 'Wyleczeni: {num} · Zwrot: {list}', '{num} eenheden genezen · Terugbetaald: {list}', '{num}명 회복 · 환급: {list}', '{num}人康复 · 返还：{list}'],
  ['{num} Einheiten vollständig genesen!', '{num} units fully recovered!', '{num} birlik tamamen iyileşti!', '{num} unités entièrement soignées !', 'Wszyscy wyleczeni: {num}!', '{num} eenheden volledig genezen!', '{num}명 완전 회복!', '{num}人已完全康复！'],
  ['{num} Einheiten genesen (−{num2} Saphire)', '{num} units recovered (−{num2} sapphires)', '{num} birlik iyileşti (−{num2} safir)', '{num} unités soignées (−{num2} saphirs)', 'Wyleczeni: {num} (−{num2} szafirów)', '{num} eenheden genezen (−{num2} saffieren)', '{num}명 회복 (사파이어 −{num2})', '{num}人康复（−{num2}蓝宝石）'],
  ['{name} um {time} verkürzt', '{name} shortened by {time}', '{name} {time} kısaltıldı', '{name} : {time} en moins', '{name}: skrócono o {time}', '{name} {time} ingekort', '{name} {time} 단축', '{name}缩短{time}'],
  ['{num}× {unit} · Dauer {time}', '{num}× {unit} · Time {time}', '{num}× {unit} · Süre {time}', '{num}× {unit} · Durée {time}', '{num}× {unit} · Czas {time}', '{num}× {unit} · Duur {time}', '{num}× {unit} · 소요 {time}', '{num}× {unit} · 耗时{time}'],
  ['{name} → St. {num} · Rückerstattung: {list}', '{name} → Lv. {num} · Refunded: {list}', '{name} → Sv. {num} · İade: {list}', '{name} → niv. {num} · Remboursé : {list}', '{name} → poz. {num} · Zwrot: {list}', '{name} → nv. {num} · Terugbetaald: {list}', '{name} → Lv.{num} · 환급: {list}', '{name} → {num}级 · 返还：{list}'],
  ['{name} → St. {num} · noch {time}', '{name} → Lv. {num} · {time} left', '{name} → Sv. {num} · {time} kaldı', '{name} → niv. {num} · encore {time}', '{name} → poz. {num} · jeszcze {time}', '{name} → nv. {num} · nog {time}', '{name} → Lv.{num} · {time} 남음', '{name} → {num}级 · 剩余{time}'],
  ['{name} → St. {num}', '{name} → Lv. {num}', '{name} → Sv. {num}', '{name} → Niv. {num}', '{name} → Poz. {num}', '{name} → Nv. {num}', '{name} → Lv.{num}', '{name} → {num}级'],
  ['{name} → St. {num} ({time})', '{name} → Lv. {num} ({time})', '{name} → Sv. {num} ({time})', '{name} → Niv. {num} ({time})', '{name} → Poz. {num} ({time})', '{name} → Nv. {num} ({time})', '{name} → Lv.{num} ({time})', '{name} → {num}级（{time}）'],
  ['{unit} ({num}×)', '{unit} ({num}×)', '{unit} ({num}×)', '{unit} ({num}×)', '{unit} ({num}×)', '{unit} ({num}×)', '{unit} ({num}×)', '{unit}（{num}×）'],
  ['Krankenzelt ({num} Verletzte)', 'Infirmary ({num} wounded)', 'Revir ({num} yaralı)', 'Infirmerie ({num} blessés)', 'Lazaret (ranni: {num})', 'Ziekentent ({num} gewonden)', '치료소 (부상 {num}명)', '医疗帐篷（{num}名伤员）'],
  ['{num} Sek.', '{num} sec', '{num} sn', '{num} s', '{num} s', '{num} sec', '{num}초', '{num}秒'],
  ['{num} Min.', '{num} min', '{num} dk', '{num} min', '{num} min', '{num} min', '{num}분', '{num}分'],
  ['{num} Min. {num2} Sek.', '{num} min {num2} sec', '{num} dk {num2} sn', '{num} min {num2} s', '{num} min {num2} s', '{num} min {num2} sec', '{num}분 {num2}초', '{num}分{num2}秒'],
  ['{num} Std.', '{num} h', '{num} sa', '{num} h', '{num} godz.', '{num} u', '{num}시간', '{num}小时'],
  ['{num} Std. {num2} Min.', '{num} h {num2} min', '{num} sa {num2} dk', '{num} h {num2} min', '{num} godz. {num2} min', '{num} u {num2} min', '{num}시간 {num2}분', '{num}小时{num2}分'],
  ['{num} T.', '{num} d', '{num} g', '{num} j', '{num} dn.', '{num} d', '{num}일', '{num}天'],
  ['{num} T. {num2} Std.', '{num} d {num2} h', '{num} g {num2} sa', '{num} j {num2} h', '{num} dn. {num2} godz.', '{num} d {num2} u', '{num}일 {num2}시간', '{num}天{num2}小时'],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const exact = new Map<string, string[]>();
const patterns: { regex: RegExp; names: string[]; row: string[]; weight: number }[] = [];
for (const row of [...SHOP_TEXT_ROWS, ...ACCOUNT_TEXT_ROWS, ...JOIN_TEXT_ROWS, ...BATTLE_REPORT_TEXT_ROWS, ...SQUAD_TEXT_ROWS, ...WORLD_NODE_NAME_ROWS, ...BUILDING_TEXT_ROWS, ...CAVE_TEXT_ROWS, ...RALLY_TEXT_ROWS, ...WORLD_TEXT_ROWS, ...WILD_TEXT_ROWS, ...MISC_TEXT_ROWS, ...ALLIANCE_TEXT_ROWS, ...BATTLE_TEXT_ROWS, ...ONLINE_TEXT_ROWS, ...SERVER_TEXT_ROWS, ...SERVER_ALLIANCE_TEXT_ROWS, ...WORLD_BOSS_TEXT_ROWS, ...STABLE_TEXT_ROWS, ...PROFILE_TEXT_ROWS, ...GAME_TEXT_ROWS, ...GAME_ALLIANCE_TEXT_ROWS, ...DODO_TEXT_ROWS, ...MAIL_TEXT_ROWS]) {
  const parts = row[0].split(/\{(\w+)\}/);
  if (parts.length === 1) {
    exact.set(row[0], row);
    continue;
  }
  const names = parts.filter((_, i) => i % 2);
  const regex = new RegExp(`^${parts.map((p, i) => (i % 2 ? (p === 'n' || p.startsWith('num') ? '((?:[0-9][0-9.,]*)?[0-9][kKmM]?)' : '(.+?)') : escape(p))).join('')}$`);
  patterns.push({ regex, names, row, weight: parts.filter((_, i) => i % 2 === 0).join('').length });
}
// Die genauesten Muster zuerst (z. B. „Sammelstelle … erobert (Trupp sammelt …)“ vor „Sammelstelle … erobert“).
patterns.sort((a, b) => b.weight - a.weight);

function line(text: string, col: number): string {
  const hit = exact.get(text);
  if (hit) return hit[col];
  for (const p of patterns) {
    const m = p.regex.exec(text);
    if (!m) continue;
    let out = p.row[col];
    // Eingesetzte Werte selbst übersetzen (Rohstoffname, Ergebnis …); Namen und Zahlen bleiben.
    p.names.forEach((name, i) => (out = out.split(`{${name}}`).join(line(m[i + 1], col))));
    return out;
  }
  // „🥚 Dinonest Nordwest“: Das Symbol bleibt, der Text dahinter wird übersetzt
  const [, sign, rest] = /^([^\p{L}\p{N}]*\s)(.+)$/u.exec(text) ?? [];
  if (sign) return sign + line(rest, col);
  // „St. 6 · Ruhig“: Jeder Teil einer Beschriftung wird für sich übersetzt
  if (text.includes(' · ')) return text.split(' · ').map((part) => line(part, col)).join(' · ');
  if (text.includes(', ')) return text.split(', ').map((part) => line(part, col)).join(', ');
  return text;
}

/** Übersetzt einen deutschen Systemtext; Unbekanntes bleibt unverändert. */
export function tm(text: string, lang: LanguageCode = getLanguage()): string {
  const col = ORDER.indexOf(lang);
  if (col <= 0 || !text) return text;
  return text.split('\n').map((part) => line(part, col)).join('\n');
}

const TEXT_KEYS = new Set(['title', 'sender', 'summary', 'body', 'ruleSummary', 'label', 'role', 'name', 'roundLogs']);

function walk(value: unknown, key: string, lang: LanguageCode): unknown {
  if (typeof value === 'string') return TEXT_KEYS.has(key) ? tm(value, lang) : value;
  if (Array.isArray(value)) return value.map((v) => walk(v, key, lang));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, k, lang)]));
}

/** Übersetzte Kopie eines Berichts (auch für geteilte Berichte). Das Original bleibt unberührt. */
export function localizeMail<T extends object>(mail: T, lang: LanguageCode = getLanguage()): T {
  return lang === 'de' ? mail : (walk(mail, '', lang) as T);
}
