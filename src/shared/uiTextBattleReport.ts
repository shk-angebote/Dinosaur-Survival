/** Texte des ausführlichen Kampfberichts und der Berichte vom Vulkan und Dinonest: de|en|tr|fr|pl|nl|ko|zh */
const ROWS = `
Schlachtübersicht|Battle overview|Savaş özeti|Aperçu de la bataille|Przegląd bitwy|Overzicht van de slag|전투 개요|战斗概览
Schwadron|Squad|Birlik|Escouade|Oddział|Eskader|부대|部队
Verluste|Losses|Kayıplar|Pertes|Straty|Verliezen|전사|阵亡
Verletzt|Wounded|Yaralı|Blessés|Ranni|Gewond|부상|受伤
Überlebende|Survivors|Hayatta kalanlar|Survivants|Ocaleni|Overlevenden|생존|幸存
Bonusquelle|Bonus source|Bonus kaynağı|Source des bonus|Źródło premii|Bron van de bonussen|보너스 제공자|加成来源
Begleitervergleich|Companion comparison|Yoldaş karşılaştırması|Comparaison des compagnons|Porównanie towarzyszy|Vergelijking van metgezellen|동료 비교|伙伴对比
Kein Begleiter|No companion|Yoldaş yok|Aucun compagnon|Brak towarzysza|Geen metgezel|동료 없음|没有伙伴
Heldenvergleich|Hero comparison|Kahraman karşılaştırması|Comparaison des héros|Porównanie bohaterów|Vergelijking van helden|영웅 비교|英雄对比
Truppenkraft-Vergleich|Troop comparison|Asker karşılaştırması|Comparaison des troupes|Porównanie wojsk|Vergelijking van troepen|병력 비교|部队对比
und {num} weitere|and {num} more|ve {num} kişi daha|et {num} de plus|i jeszcze {num}|en nog {num}|외 {num}명|还有{num}人
Stärke der Keulenschwinger|Clubman strength|Sopacı gücü|Force des massiers|Siła maczugowników|Kracht van knuppelaars|곤봉병 전력|棍棒手强度
Stärke der Dinoreiter|Dino rider strength|Dino binicisi gücü|Force des cavaliers dino|Siła jeźdźców dinozaurów|Kracht van dinorijders|공룡 기수 전력|恐龙骑手强度
Stärke der Steinschleuderer|Slinger strength|Sapancı gücü|Force des frondeurs|Siła procarzy|Kracht van slingeraars|투석병 전력|投石手强度
Heldenstärke|Hero strength|Kahraman gücü|Force des héros|Siła bohaterów|Heldenkracht|영웅 전력|英雄强度
Helden-Fähigkeiten|Hero skills|Kahraman yetenekleri|Compétences des héros|Umiejętności bohaterów|Heldenvaardigheden|영웅 기술|英雄技能
VIP, Skin und Allianz|VIP, skin and alliance|VIP, görünüm ve ittifak|VIP, apparence et alliance|VIP, skórka i sojusz|VIP, skin en alliantie|VIP, 스킨, 동맹|VIP、皮肤和联盟
Kraft des Begleiters|Companion strength|Yoldaş gücü|Force du compagnon|Siła towarzysza|Kracht van de metgezel|동료의 힘|伙伴之力
Schutz des Bauwerks|Structure protection|Yapı koruması|Protection du bâtiment|Ochrona budowli|Bescherming van het bouwwerk|건물 보호|建筑防护
Zusätzliche Gegnerverluste|Extra enemy losses|Ek düşman kaybı|Pertes ennemies en plus|Dodatkowe straty wroga|Extra verliezen vijand|적 추가 손실|敌方额外损失
Weniger eigene Verluste|Fewer own losses|Daha az kendi kaybı|Moins de pertes propres|Mniej własnych strat|Minder eigen verliezen|아군 손실 감소|减少己方损失
Vulkan-Zitadelle erobert|Volcano citadel captured|Yanardağ hisarı ele geçirildi|Citadelle du volcan conquise|Cytadela wulkanu zdobyta|Vulkaancitadel veroverd|화산 성채 점령|已攻占火山要塞
Angriff auf die Vulkan-Zitadelle gescheitert|Attack on the volcano citadel failed|Yanardağ hisarına saldırı başarısız|L’attaque de la citadelle du volcan a échoué|Atak na cytadelę wulkanu nieudany|Aanval op de vulkaancitadel mislukt|화산 성채 공격 실패|进攻火山要塞失败
Dinonest erobert|Dino nest captured|Dino yuvası ele geçirildi|Nid de dinos conquis|Gniazdo dinozaurów zdobyte|Dinonest veroverd|공룡 둥지 점령|已占领恐龙巢
Angriff auf das Dinonest gescheitert|Attack on the dino nest failed|Dino yuvasına saldırı başarısız|L’attaque du nid de dinos a échoué|Atak na gniazdo dinozaurów nieudany|Aanval op het dinonest mislukt|공룡 둥지 공격 실패|进攻恐龙巢失败
Dein Trupp hält jetzt das Nest.|Your squad now holds the nest.|Birliğin artık yuvayı tutuyor.|Ton escouade tient maintenant le nid.|Twój oddział trzyma teraz gniazdo.|Je eskader houdt nu het nest.|당신의 부대가 이제 둥지를 지킵니다.|你的部队现在驻守巢穴。
Dein Trupp hält jetzt die Zitadelle.|Your squad now holds the citadel.|Birliğin artık hisarı tutuyor.|Ton escouade tient maintenant la citadelle.|Twój oddział trzyma teraz cytadelę.|Je eskader houdt nu de citadel.|당신의 부대가 이제 성채를 지킵니다.|你的部队现在驻守要塞。
`;

export const BATTLE_REPORT_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
