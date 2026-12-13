/**
 * Vulkan, Allianz-Rallye und Kampf-/Spähberichte.
 * Je Zeile: de|en|tr|fr|pl|nl|ko|zh. {num} steht für Zahlen, andere Platzhalter für Namen.
 */
const ROWS = `
Server-Weltwunder · Zyklus #{num} (alle 4 Wochen) · [X: {num2}, Y: {num3}]|Server world wonder · cycle #{num} (every 4 weeks) · [X: {num2}, Y: {num3}]|Sunucu harikası · döngü #{num} (4 haftada bir) · [X: {num2}, Y: {num3}]|Merveille du serveur · cycle n°{num} (toutes les 4 sem.) · [X: {num2}, Y: {num3}]|Cud serwera · cykl #{num} (co 4 tyg.) · [X: {num2}, Y: {num3}]|Serverwonder · cyclus #{num} (elke 4 weken) · [X: {num2}, Y: {num3}]|서버 불가사의 · {num}주기 (4주마다) · [X: {num2}, Y: {num3}]|服务器奇观 · 第{num}周期（每4周）· [X: {num2}, Y: {num3}]
Vulkan-Wächter (Neutral)|Volcano guardians (neutral)|Volkan muhafızları (tarafsız)|Gardiens du volcan (neutres)|Strażnicy wulkanu (neutralni)|Vulkaanwachters (neutraal)|화산 수호자 (중립)|火山守卫（中立）
Vulkan-Wächter|Volcano guardians|Volkan muhafızları|Gardiens du volcan|Strażnicy wulkanu|Vulkaanwachters|화산 수호자|火山守卫
Kaldera-Wache|Caldera watch|Kaldera nöbeti|Garde de la caldeira|Straż kaldery|Calderawacht|칼데라 경비대|火山口卫队
Verstärkt eigene Garnison|Reinforces your garrison|Kendi garnizonunu güçlendirir|Renforce ta garnison|Wzmacnia własny garnizon|Versterkt je garnizoen|아군 주둔군 지원|增援己方驻军
Trupp auswählen|Choose a squad|Ekip seç|Choisis une troupe|Wybierz oddział|Kies een groep|부대를 고르세요|请选择队伍
Hohe Eroberungschance|Good chance to capture|Fetih şansı yüksek|Forte chance de conquête|Duża szansa na zdobycie|Grote kans op verovering|점령 가능성 높음|占领机会高
Offener Großkampf (±10%)|Even battle (±10%)|Başa baş savaş (±%10)|Combat indécis (±10 %)|Wyrównana bitwa (±10%)|Open strijd (±10%)|접전 (±10%)|势均力敌（±10%）
Garnison aktuell stärker|Garrison is stronger right now|Garnizon şu an daha güçlü|La garnison est plus forte|Garnizon jest teraz silniejszy|Garnizoen is nu sterker|현재 주둔군이 우세|当前驻军更强
Zyklus #{num}|Cycle #{num}|Döngü #{num}|Cycle n°{num}|Cykl #{num}|Cyclus #{num}|{num}주기|第{num}周期
Herrscher der Kaldera|Ruler of the caldera|Kaldera hükümdarı|Maître de la caldeira|Władca kaldery|Heerser van de caldera|칼데라의 지배자|火山口统治者
Garnison-Kampfkraft|Garrison power|Garnizon gücü|Puissance de garnison|Moc garnizonu|Garnizoenskracht|주둔군 전투력|驻军战力
Verteidiger:|Defenders:|Savunanlar:|Défenseurs :|Obrońcy:|Verdedigers:|수비대:|守军：
· Marschzeit:|· March time:|· Yürüyüş süresi:|· Durée de marche :|· Czas marszu:|· Marstijd:|· 행군 시간:|· 行军时间：
⚔ Server-Kampf Aktiv|⚔ Server battle active|⚔ Sunucu savaşı aktif|⚔ Bataille du serveur en cours|⚔ Trwa bitwa serwera|⚔ Serverstrijd actief|⚔ 서버 전투 진행 중|⚔ 服务器大战进行中
🛡 4-Wochen Kaldera-Schild|🛡 4-week caldera shield|🛡 4 haftalık kaldera kalkanı|🛡 Bouclier de caldeira (4 sem.)|🛡 4-tygodniowa tarcza kaldery|🛡 Calderaschild van 4 weken|🛡 4주 칼데라 보호막|🛡 4周火山口护盾
Kampf-Fenster schließt in|Battle window closes in|Savaş süresi şu kadar sonra kapanır:|Fin de la bataille dans|Okno bitwy zamknie się za|Strijdvenster sluit over|전투 종료까지|战斗窗口关闭倒计时
Nächster 4-Wochen-Kampf in|Next battle in|Sıradaki savaş:|Prochaine bataille dans|Następna bitwa za|Volgende strijd over|다음 전투까지|下一场大战倒计时
Alle Stämme können die Zitadelle jetzt angreifen & erobern!|All tribes can now attack and capture the citadel!|Tüm kabileler hisara saldırıp ele geçirebilir!|Toutes les tribus peuvent attaquer et conquérir la citadelle !|Wszystkie plemiona mogą teraz atakować i zdobyć cytadelę!|Alle stammen kunnen de citadel nu aanvallen en veroveren!|이제 모든 부족이 성채를 공격·점령할 수 있습니다!|现在所有部落都可以进攻并占领要塞！
Der Herrscher regiert unter dem Schutzschild bis zum nächsten Zyklus.|The ruler reigns under the shield until the next cycle.|Hükümdar sonraki döngüye dek kalkan altında yönetir.|Le maître règne sous le bouclier jusqu’au prochain cycle.|Władca rządzi pod tarczą do następnego cyklu.|De heerser regeert onder het schild tot de volgende cyclus.|지배자는 다음 주기까지 보호막 아래 통치합니다.|统治者在护盾下执政至下一周期。
Allianz-Vulkan-Buffs {name}|Alliance volcano buffs {name}|İttifak volkan güçleri {name}|Bonus du volcan pour l’alliance {name}|Premie wulkanu dla sojuszu {name}|Vulkaanbonussen alliantie {name}|연맹 화산 버프 {name}|联盟火山增益{name}
Ressourcen-Prod.|Resource output|Kaynak üretimi|Production|Produkcja surowców|Grondstofproductie|자원 생산|资源产量
Truppentempo|Troop speed|Birlik hızı|Vitesse des troupes|Szybkość wojsk|Troepensnelheid|부대 속도|部队速度
Temporärer Allianz-Segen aus stationierten Helden & {num} Einheiten im Vulkan{name}.|Temporary alliance blessing from stationed heroes and {num} units in the volcano{name}.|Volkandaki kahramanlar ve {num} birlikten geçici ittifak gücü{name}.|Bénédiction temporaire grâce aux héros et {num} unités dans le volcan{name}.|Czasowe błogosławieństwo sojuszu od bohaterów i {num} jednostek w wulkanie{name}.|Tijdelijke alliantiezegen van helden en {num} eenheden in de vulkaan{name}.|화산에 주둔한 영웅과 병사 {num}명의 일시적 연맹 축복{name}.|来自火山中驻守的英雄与{num}单位的临时联盟祝福{name}。
(AKTIV FÜR DEINE ALLIANZ!)|(ACTIVE FOR YOUR ALLIANCE!)|(İTTİFAKIN İÇİN AKTİF!)|(ACTIF POUR TON ALLIANCE !)|(AKTYWNE DLA TWOJEGO SOJUSZU!)|(ACTIEF VOOR JOUW ALLIANTIE!)|(당신의 연맹에 적용 중!)|（你的联盟生效中！）
(Aktiv für {name})|(Active for {name})|({name} için aktif)|(Actif pour {name})|(Aktywne dla {name})|(Actief voor {name})|({name} 적용 중)|（{name}生效中）
(Je nach Helden & Einheiten)|(depends on heroes and units)|(kahraman ve birliklere göre)|(selon héros et unités)|(zależnie od bohaterów i jednostek)|(afhankelijk van helden en eenheden)|(영웅·병사에 따라)|（取决于英雄和单位）
Garnison|Garrison|Garnizon|Garnison|Garnizon|Garnizoen|주둔군|驻军
(nächste Stufe ab {num} Einheiten)|(next tier from {num} units)|(sonraki kademe {num} birlikte)|(palier suivant à {num} unités)|(następny próg od {num} jednostek)|(volgende trap vanaf {num} eenheden)|(다음 단계: 병사 {num}명부터)|（下一档需{num}单位）
(Max-Stufe erreicht)|(top tier reached)|(en üst kademe)|(palier maximal atteint)|(osiągnięto maksimum)|(hoogste trap bereikt)|(최고 단계)|（已达最高档）
Eigene Besatzung im Vulkan|Your garrison in the volcano|Volkandaki garnizonun|Ta garnison dans le volcan|Twoja załoga w wulkanie|Jouw bezetting in de vulkaan|화산 속 아군 주둔군|你在火山中的驻军
{num} Soldaten · {num2}/{num3} Helden|{num} soldiers · {num2}/{num3} heroes|{num} asker · {num2}/{num3} kahraman|{num} soldats · {num2}/{num3} héros|{num} żołnierzy · {num2}/{num3} bohaterów|{num} soldaten · {num2}/{num3} helden|병사 {num}명 · 영웅 {num2}/{num3}|士兵{num}名 · 英雄{num2}/{num3}
{num} Steinschleuderer · {num2} Keulenkämpfer · {num3} Dino-Reiter|{num} slingers · {num2} clubmen · {num3} dino riders|{num} sapancı · {num2} topuzcu · {num3} dino binicisi|{num} frondeurs · {num2} massiers · {num3} cavaliers dino|{num} procarzy · {num2} maczugników · {num3} jeźdźców|{num} slingeraars · {num2} knotsvechters · {num3} dinoruiters|투석병 {num} · 곤봉병 {num2} · 공룡 기수 {num3}|投石兵{num} · 棍棒兵{num2} · 恐龙骑兵{num3}
Alle Helden und Soldaten bleiben im Vulkan stationiert, bis ein anderer Stamm sie vertreibt. Verletzte aus abgewehrten Angriffen landen direkt im Krankenzelt.|All heroes and soldiers stay in the volcano until another tribe drives them out. Wounded from repelled attacks go straight to the infirmary.|Kahramanlar ve askerler başka bir kabile kovana dek volkanda kalır. Püskürtülen saldırılardaki yaralılar doğrudan revire gider.|Héros et soldats restent au volcan jusqu’à ce qu’une autre tribu les chasse. Les blessés des attaques repoussées vont à l’infirmerie.|Bohaterowie i żołnierze zostają w wulkanie, aż inne plemię ich wyprze. Ranni z odpartych ataków trafiają do lazaretu.|Helden en soldaten blijven in de vulkaan tot een andere stam ze verdrijft. Gewonden van afgeslagen aanvallen gaan naar de ziekentent.|영웅과 병사는 다른 부족이 몰아낼 때까지 화산에 머뭅니다. 방어 중 부상자는 바로 치료소로 갑니다.|英雄和士兵驻守火山，直到被其他部落赶走。击退进攻时的伤员直接送往医疗帐篷。
Verstärkung marschiert zur Vulkan-Zitadelle|Reinforcements are marching to the volcano citadel|Takviye volkan hisarına yürüyor|Les renforts marchent vers la citadelle|Wsparcie maszeruje do cytadeli|Versterking marcheert naar de citadel|지원군이 화산 성채로 행군 중|增援正在前往火山要塞
Sturmtrupp marschiert zur Vulkan-Zitadelle|Assault squad is marching to the volcano citadel|Hücum ekibi volkan hisarına yürüyor|La troupe d’assaut marche vers la citadelle|Oddział szturmowy maszeruje do cytadeli|Stormtroep marcheert naar de citadel|돌격대가 화산 성채로 행군 중|突击队正在前往火山要塞
Entscheidungsschlacht an der Kaldera...|Decisive battle at the caldera...|Kalderada belirleyici savaş...|Bataille décisive à la caldeira...|Decydująca bitwa o kalderę...|Beslissende slag bij de caldera...|칼데라 결전 중...|火山口决战中...
Sturmtrupp auf dem Rückweg|Assault squad heading home|Hücum ekibi dönüyor|La troupe d’assaut rentre|Oddział szturmowy wraca|Stormtroep op de terugweg|돌격대 귀환 중|突击队返程中
Kampfkraft:|Power:|Savaş gücü:|Puissance :|Moc:|Gevechtskracht:|전투력:|战力：
Sturmtrupp zurückrufen|Recall assault squad|Hücum ekibini geri çağır|Rappeler la troupe d’assaut|Zawróć oddział szturmowy|Stormtroep terugroepen|돌격대 소환|召回突击队
Helden für den Vulkan-Kampf wählen ({num} / {num2})|Choose heroes for the volcano battle ({num} / {num2})|Volkan savaşı için kahraman seç ({num} / {num2})|Choisir les héros du volcan ({num} / {num2})|Wybierz bohaterów na bitwę ({num} / {num2})|Kies helden voor de vulkaanstrijd ({num} / {num2})|화산 전투 영웅 선택 ({num} / {num2})|选择火山战斗英雄（{num} / {num2}）
Soldaten für den Sturmangriff|Soldiers for the assault|Hücum için askerler|Soldats pour l’assaut|Żołnierze do szturmu|Soldaten voor de bestorming|돌격 병사|突击士兵
+{num}% Prod|+{num}% output|+%{num} üretim|+{num} % prod.|+{num}% prod.|+{num}% productie|생산 +{num}%|产量+{num}%
+{num}% Tempo|+{num}% speed|+%{num} hız|+{num} % vitesse|+{num}% tempa|+{num}% snelheid|속도 +{num}%|速度+{num}%
+{num}% Prod · +{num2}% Tempo|+{num}% output · +{num2}% speed|+%{num} üretim · +%{num2} hız|+{num} % prod. · +{num2} % vitesse|+{num}% prod. · +{num2}% tempa|+{num}% productie · +{num2}% snelheid|생산 +{num}% · 속도 +{num2}%|产量+{num}% · 速度+{num2}%
Im Vulkan|In the volcano|Volkanda|Au volcan|W wulkanie|In de vulkaan|화산 주둔|在火山中
Im Einsatz|On duty|Görevde|En mission|W akcji|Ingezet|출동 중|执行任务中
Tempo-Fokus|Speed focus|Hız odaklı|Priorité vitesse|Nacisk na tempo|Snelheidsfocus|속도 중심|速度侧重
Prod.-Fokus|Output focus|Üretim odaklı|Priorité production|Nacisk na produkcję|Productiefocus|생산 중심|产量侧重
Mix-Buff|Mixed buff|Karma güç|Bonus mixte|Premia mieszana|Gemengde bonus|혼합 버프|混合增益
Gewählt: {num} / {num2} frei|Selected: {num} / {num2} free|Seçilen: {num} / {num2} boş|Choisis : {num} / {num2} libres|Wybrano: {num} / {num2} wolnych|Gekozen: {num} / {num2} vrij|선택: {num} / 여유 {num2}|已选：{num} / 空闲{num2}
Sturmtrupp-KK:|Squad power:|Ekip gücü:|Puissance de troupe :|Moc oddziału:|Groepskracht:|돌격대 전투력:|突击队战力：
Allianz-Buff-Vorschau ({num}):|Alliance buff preview ({num}):|İttifak gücü önizleme ({num}):|Aperçu du bonus d’alliance ({num}) :|Podgląd premii sojuszu ({num}):|Voorbeeld alliantiebonus ({num}):|연맹 버프 미리보기 ({num}):|联盟增益预览（{num}）：
Alle {num} Marschwarteschlangen belegt|All {num} march slots are busy|{num} yürüyüş yuvasının hepsi dolu|Les {num} files de marche sont occupées|Wszystkie kolejki marszu zajęte ({num})|Alle {num} marsplaatsen bezet|행군 슬롯 {num}개가 모두 사용 중|{num}个行军队列已全部占用
🛡 Vulkan-Garnison verstärken|🛡 Reinforce volcano garrison|🛡 Volkan garnizonunu güçlendir|🛡 Renforcer la garnison du volcan|🛡 Wzmocnij garnizon wulkanu|🛡 Vulkaangarnizoen versterken|🛡 화산 주둔군 지원|🛡 增援火山驻军
🛡 Vulkan-Garnison verstärken (KK {num})|🛡 Reinforce volcano garrison (power {num})|🛡 Volkan garnizonunu güçlendir (güç {num})|🛡 Renforcer la garnison (puiss. {num})|🛡 Wzmocnij garnizon (moc {num})|🛡 Garnizoen versterken (kracht {num})|🛡 주둔군 지원 (전투력 {num})|🛡 增援驻军（战力{num}）
🌋 Vulkan-Zitadelle angreifen (KK {num})|🌋 Attack volcano citadel (power {num})|🌋 Volkan hisarına saldır (güç {num})|🌋 Attaquer la citadelle (puiss. {num})|🌋 Atakuj cytadelę (moc {num})|🌋 Citadel aanvallen (kracht {num})|🌋 화산 성채 공격 (전투력 {num})|🌋 进攻火山要塞（战力{num}）
🌋 Sturm auf Vulkan-Zitadelle|🌋 Assault on the volcano citadel|🌋 Volkan hisarına hücum|🌋 Assaut sur la citadelle du volcan|🌋 Szturm na cytadelę wulkanu|🌋 Bestorming van de citadel|🌋 화산 성채 돌격|🌋 突击火山要塞
Vulkan-Zitadelle|Volcano citadel|Volkan hisarı|Citadelle du volcan|Cytadela wulkanu|Vulkaancitadel|화산 성채|火山要塞
🛡 Kaldera-Schild aktiv|🛡 Caldera shield active|🛡 Kaldera kalkanı aktif|🛡 Bouclier de caldeira actif|🛡 Tarcza kaldery aktywna|🛡 Calderaschild actief|🛡 칼데라 보호막 작동 중|🛡 火山口护盾生效中
Die Vulkan-Zitadelle wird alle|The volcano citadel is fought over every|Volkan hisarı için her|La citadelle du volcan est disputée toutes les|O cytadelę wulkanu walczy cały serwer co|Om de vulkaancitadel wordt elke|화산 성채는|火山要塞每
4 Wochen|4 weeks|4 haftada bir|4 semaines|4 tygodnie|4 weken|4주마다|4周
für 6 Stunden vom gesamten Server umkämpft. Rüste deine Helden & Kasernen aus, bis der Schild in|, for 6 hours, by the whole server. Prepare your heroes and barracks before the shield|tüm sunucu 6 saat savaşır. Kalkan düşmeden kahramanlarını ve kışlalarını hazırla:|, pendant 6 heures, par tout le serveur. Prépare héros et casernes avant que le bouclier|przez 6 godzin. Przygotuj bohaterów i koszary, zanim tarcza za|6 uur lang door de hele server gestreden. Bereid helden en kazernes voor voordat het schild over|6시간 동안 서버 전체가 쟁탈합니다. 보호막이 사라지기 전에 준비하세요:|由全服争夺6小时。请在护盾消失前备好英雄和兵营：
fällt!|falls!|sonra düşer!|ne tombe !|opadnie!|valt!|후 해제!|后解除！
Kaldera-Chronik (Letzte Kämpfe)|Caldera chronicle (recent battles)|Kaldera günlüğü (son savaşlar)|Chronique de la caldeira (derniers combats)|Kronika kaldery (ostatnie bitwy)|Calderakroniek (laatste gevechten)|칼데라 연대기 (최근 전투)|火山口编年史（近期战斗）
Noch keine Kämpfe in diesem Server-Zyklus aufgezeichnet. Sei der erste Stamm, der die Zitadelle stürmt!|No battles recorded in this cycle yet. Be the first tribe to storm the citadel!|Bu döngüde henüz savaş yok. Hisara saldıran ilk kabile ol!|Aucun combat dans ce cycle. Sois la première tribu à prendre d’assaut la citadelle !|W tym cyklu nie było jeszcze bitew. Zaatakuj cytadelę jako pierwszy!|Nog geen gevechten in deze cyclus. Bestorm als eerste de citadel!|이번 주기에는 아직 전투가 없습니다. 가장 먼저 성채를 공격하세요!|本周期尚无战斗记录。成为第一个强攻要塞的部落吧！
🛡 Verstärkt: {name}|🛡 Reinforced: {name}|🛡 Takviye: {name}|🛡 Renforcé : {name}|🛡 Wsparto: {name}|🛡 Versterkt: {name}|🛡 지원: {name}|🛡 增援：{name}
👑 Eroberung: {name} besiegt {name2}|👑 Captured: {name} beat {name2}|👑 Fetih: {name}, {name2} kabilesini yendi|👑 Conquête : {name} bat {name2}|👑 Zdobycie: {name} pokonuje {name2}|👑 Veroverd: {name} verslaat {name2}|👑 점령: {name}이(가) {name2} 격파|👑 占领：{name}击败{name2}
🛡 Abgewehrt: {name} vs. {name2}|🛡 Repelled: {name} vs. {name2}|🛡 Püskürtüldü: {name} - {name2}|🛡 Repoussé : {name} contre {name2}|🛡 Odparto: {name} vs. {name2}|🛡 Afgeslagen: {name} vs. {name2}|🛡 방어: {name} 대 {name2}|🛡 击退：{name} 对 {name2}
Angriff KK {num} · Verteidigung KK {num2} · Zyklus #{num3}|Attack {num} · defence {num2} · cycle #{num3}|Saldırı {num} · savunma {num2} · döngü #{num3}|Attaque {num} · défense {num2} · cycle n°{num3}|Atak {num} · obrona {num2} · cykl #{num3}|Aanval {num} · verdediging {num2} · cyclus #{num3}|공격 {num} · 방어 {num2} · {num3}주기|进攻{num} · 防守{num2} · 第{num3}周期
Unbesetzt|Unclaimed|Boş|Inoccupé|Niezajęte|Onbezet|미점령|无人占领
{num}T {num2}Std {num3}Min|{num}d {num2}h {num3}m|{num}g {num2}sa {num3}dk|{num} j {num2} h {num3} min|{num} d {num2} godz {num3} min|{num}d {num2}u {num3}m|{num}일 {num2}시간 {num3}분|{num}天{num2}小时{num3}分
Bitte wähle mindestens 1 Einheit für die Rally aus.|Please choose at least 1 unit for the rally.|Toplu saldırı için en az 1 birim seç.|Choisis au moins 1 unité pour le rassemblement.|Wybierz co najmniej 1 jednostkę na rajd.|Kies minstens 1 eenheid voor de rally.|집결에 병사를 1명 이상 고르세요.|请至少选择1个单位参加集结。
Maximale Rally-Kapazität überschritten.|Maximum rally capacity exceeded.|Toplu saldırı kapasitesi aşıldı.|Capacité maximale du rassemblement dépassée.|Przekroczono pojemność rajdu.|Maximale rallycapaciteit overschreden.|집결 최대 인원을 초과했습니다.|超出集结最大容量。
Sammelzeit festlegen|Set gathering time|Toplanma süresini seç|Définir le temps de rassemblement|Ustaw czas zbiórki|Verzameltijd instellen|집결 시간 설정|设定集结时间
Marsch 60s · Rückkehr 60s|March 60s · return 60s|Yürüyüş 60 sn · dönüş 60 sn|Marche 60 s · retour 60 s|Marsz 60 s · powrót 60 s|Mars 60s · terug 60s|행군 60초 · 귀환 60초|行军60秒 · 返回60秒
Priorisiert Einheiten mit dem höchsten Konter-Bonus gegen dieses Ziel|Picks the units with the best counter bonus against this target first|Bu hedefe en yüksek karşı bonusu olan birimleri öne alır|Privilégie les unités avec le meilleur bonus contre cette cible|Najpierw jednostki z najlepszą premią kontry przeciw celowi|Kiest eerst eenheden met de beste counterbonus tegen dit doel|이 목표에 상성 보너스가 가장 높은 병사를 우선합니다|优先选择对该目标克制加成最高的单位
⚔ Konter-Fokus|⚔ Counter focus|⚔ Karşı odaklı|⚔ Priorité contre|⚔ Kontra|⚔ Counterfocus|⚔ 상성 우선|⚔ 克制优先
% Bonus ·|% bonus ·|% bonus ·|% de bonus ·|% premii ·|% bonus ·|% 보너스 ·|%加成 ·
KK/Einh.|power/unit|güç/birim|puiss./unité|mocy/jedn.|kracht/eenheid|전투력/명|战力/单位
verfügbar|available|mevcut|disponibles|dostępne|beschikbaar|보유|可用
⚔ Kampfboni-Vergleich gegen Ziel-Typ|⚔ Battle bonuses against this target type|⚔ Hedef türüne karşı savaş bonusları|⚔ Bonus de combat contre ce type|⚔ Premie bojowe przeciw temu typowi|⚔ Gevechtsbonussen tegen dit type|⚔ 목표 유형별 전투 보너스|⚔ 针对目标类型的战斗加成
Empfohlener Hauptkonter|Recommended counter|Önerilen ana karşı birlik|Contre principal conseillé|Zalecana kontra|Aanbevolen counter|추천 상성 병종|推荐主力克制兵种
Kombinierte-Waffen-Synergie (alle 3 Truppentypen im Einsatz)|Combined arms synergy (all 3 troop types in use)|Birleşik silah sinerjisi (3 birlik türü de sahada)|Synergie interarmes (les 3 types engagés)|Synergia broni (wszystkie 3 typy w akcji)|Gecombineerde-wapens-synergie (alle 3 typen)|병종 조합 시너지 (3종 모두 투입)|兵种协同（三种部队齐上）
Inaktiv (+{num}% ab 3 Typen)|Inactive (+{num}% with 3 types)|Pasif (3 türle +%{num})|Inactif (+{num} % avec 3 types)|Nieaktywna (+{num}% przy 3 typach)|Inactief (+{num}% bij 3 typen)|비활성 (3종이면 +{num}%)|未激活（三种兵种时+{num}%）
Basis|Base|Temel|Base|Baza|Basis|기본|基础
Bonus-KK|Bonus power|Bonus güç|Puissance bonus|Moc z premii|Bonuskracht|보너스 전투력|加成战力
Ziel-Typ +|Target type +|Hedef türü +|Type de cible +|Typ celu +|Doeltype +|목표 유형 +|目标类型 +
Spezies-Konter +|Species counter +|Tür karşıtlığı +|Contre d’espèce +|Kontra gatunku +|Soortcounter +|종 상성 +|物种克制 +
Synergie +|Synergy +|Sinerji +|Synergie +|Synergia +|Synergie +|시너지 +|协同 +
Anteil:|Share:|Pay:|Part :|Udział:|Aandeel:|비율:|占比：
Deine Entsendungs-Kampfkraft (inkl. +|Your dispatch power (incl. +|Gönderdiğin güç (dahil +|Ta puissance envoyée (dont +|Twoja wysyłana moc (w tym +|Jouw uitgezonden kracht (incl. +|파견 전투력 (포함 +|你的出征战力（含+
Bonus-KK / +|bonus power / +|bonus güç / +|puissance bonus / +|mocy z premii / +|bonuskracht / +|보너스 전투력 / +|加成战力 / +
Gesamte Rally-KK vs. Ziel|Total rally power vs. target|Toplam güç - hedef|Puissance totale contre la cible|Łączna moc rajdu a cel|Totale rallykracht vs. doel|집결 총 전투력 대 목표|集结总战力对目标
Verluste im Gefecht teilen sich auf: 70% Verwundete ins Krankenzelt, 30% endgültig in den Friedhof.|Battle losses split up: 70% wounded to the infirmary, 30% fallen to the graveyard.|Savaş kayıpları: %70 yaralı revire, %30 kalıcı olarak mezarlığa.|Pertes : 70 % de blessés à l’infirmerie, 30 % de morts au cimetière.|Straty: 70% rannych do lazaretu, 30% poległych na cmentarz.|Verliezen: 70% gewonden naar de ziekentent, 30% gesneuvelden naar de begraafplaats.|전투 손실: 70%는 부상으로 치료소, 30%는 사망으로 묘지.|战斗损失：70%伤员送医疗帐篷，30%阵亡入墓地。
Allianz-Rally starten|Start alliance rally|İttifak saldırısı başlat|Lancer un rassemblement|Rozpocznij rajd sojuszu|Alliantierally starten|연맹 집결 시작|发起联盟集结
Allianz-Rally beitreten|Join alliance rally|İttifak saldırısına katıl|Rejoindre le rassemblement|Dołącz do rajdu|Meedoen aan de rally|연맹 집결 참가|加入联盟集结
Neue Allianz-Rally|New alliance rally|Yeni ittifak saldırısı|Nouveau rassemblement|Nowy rajd sojuszu|Nieuwe alliantierally|새 연맹 집결|新联盟集结
Freie Plätze: {num}|Free slots: {num}|Boş yer: {num}|Places libres : {num}|Wolne miejsca: {num}|Vrije plekken: {num}|남은 자리: {num}|空位：{num}
Truppenauswahl|Choose troops|Birlik seçimi|Choix des troupes|Wybór wojsk|Troepenkeuze|병력 선택|部队选择
Truppen entsenden|Send troops|Birlik gönder|Envoyer les troupes|Wyślij wojska|Troepen sturen|병력 파견|派出部队
Rally-Kampfbericht|Rally battle report|Toplu saldırı raporu|Rapport du rassemblement|Raport z rajdu|Rally-gevechtsverslag|집결 전투 보고|集结战报
Rally-KK:|Rally power:|Saldırı gücü:|Puissance du rassemblement :|Moc rajdu:|Rallykracht:|집결 전투력:|集结战力：
Ziel-KK:|Target power:|Hedef gücü:|Puissance de la cible :|Moc celu:|Doelkracht:|목표 전투력:|目标战力：
Loss:|Loss:|Kayıp:|Perte :|Strata:|Verlies:|손실:|损失：
Dein persönliches Gefechtsergebnis|Your personal battle result|Kişisel savaş sonucun|Ton résultat personnel|Twój osobisty wynik|Jouw persoonlijke resultaat|나의 전투 결과|你的个人战果
Truppen & Beute abgeholt|Troops and loot collected|Birlikler ve ganimet alındı|Troupes et butin récupérés|Odebrano wojska i łupy|Troepen en buit opgehaald|병력·전리품 수령 완료|部队与战利品已领取
Truppen abgeholt|Troops collected|Birlikler alındı|Troupes récupérées|Odebrano wojska|Troepen opgehaald|병력 수령 완료|部队已领取
Rückmarsch:|March home:|Dönüş yürüyüşü:|Retour :|Powrót:|Terugmars:|귀환:|返程：
Bereit zur Abholung|Ready to collect|Alınmaya hazır|Prêt à récupérer|Gotowe do odbioru|Klaar om op te halen|수령 가능|可领取
Du warst an dieser Allianz-Rally nicht mit eigenen Truppen beteiligt.|You had no troops in this alliance rally.|Bu ittifak saldırısında birliğin yoktu.|Tu n’avais pas de troupes dans ce rassemblement.|Nie miałeś wojsk w tym rajdzie.|Je had geen troepen in deze rally.|이 연맹 집결에 참여한 병력이 없습니다.|你没有派部队参加本次联盟集结。
Truppen & Beute jetzt abholen|Collect troops and loot now|Birlik ve ganimeti şimdi al|Récupérer troupes et butin|Odbierz wojska i łupy|Troepen en buit nu ophalen|병력·전리품 받기|立即领取部队与战利品
Truppen jetzt abholen|Collect troops now|Birlikleri şimdi al|Récupérer les troupes|Odbierz wojska|Troepen nu ophalen|병력 받기|立即领取部队
Allianz-Sieg errungen|Alliance victory|İttifak zaferi|Victoire de l’alliance|Zwycięstwo sojuszu|Alliantiezege behaald|연맹 승리|联盟获胜
Angriff abgewehrt|Attack repelled|Saldırı püskürtüldü|Attaque repoussée|Atak odparty|Aanval afgeslagen|공격 저지됨|进攻被击退
Überlebend|Survived|Sağ kalan|Survivants|Ocaleni|Overlevend|생존|幸存
Krankenzelt|Infirmary|Revir|Infirmerie|Lazaret|Ziekentent|치료소|医疗帐篷
Eigene Beute|Your loot|Senin ganimetin|Ton butin|Twój łup|Jouw buit|내 전리품|你的战利品
Entsendet|Sent|Gönderilen|Envoyés|Wysłani|Gestuurd|파견|派出
Beteiligte Allianz-Stämme|Alliance tribes involved|Katılan ittifak kabileleri|Tribus de l’alliance engagées|Plemiona sojuszu w rajdzie|Deelnemende stammen|참여한 연맹 부족|参战联盟部落
SIEG!|VICTORY!|ZAFER!|VICTOIRE !|ZWYCIĘSTWO!|OVERWINNING!|승리!|胜利！
BESIEGT!|DEFEATED!|YENİLDİN!|VAINCU !|PORAŻKA!|VERSLAGEN!|패배!|战败！
Schlachtübersicht|Battle overview|Savaş özeti|Aperçu de la bataille|Przegląd bitwy|Slagoverzicht|전투 요약|战斗总览
Überlebende|Survivors|Sağ kalanlar|Survivants|Ocaleni|Overlevenden|생존자|幸存者
Beute|Loot|Ganimet|Butin|Łupy|Buit|전리품|战利品
Heldenvergleich|Hero comparison|Kahraman karşılaştırma|Comparaison des héros|Porównanie bohaterów|Heldenvergelijking|영웅 비교|英雄对比
Truppenkraft Vergleich|Troop power comparison|Birlik gücü karşılaştırma|Comparaison des troupes|Porównanie mocy wojsk|Vergelijking troepenkracht|병력 전투력 비교|兵力对比
Späh-Aufklärung|Scout report|Keşif raporu|Rapport d’espionnage|Raport zwiadu|Verkenningsrapport|정찰 보고|侦察报告
Signalfeuer St. {num}|Signal fire Lv. {num}|İşaret ateşi Sv. {num}|Feu de signal niv. {num}|Ognisko poz. {num}|Signaalvuur nv. {num}|봉화 Lv.{num}|烽火{num}级
Schwadron insgesamt|Total squadron|Toplam birlik|Effectif total|Cały oddział|Totale groep|총 부대|部队总数
Stationierte Verteidigungstruppen & Helden in der Siedlung|Defenders and heroes stationed in the settlement|Yerleşimdeki savunma birlikleri ve kahramanlar|Défenseurs et héros postés au village|Obrońcy i bohaterowie w osadzie|Gestationeerde verdedigers en helden in het dorp|거점에 주둔한 수비대와 영웅|据点内驻守的防御部队与英雄
Temporärer Allianz-Segen aus stationierten Helden & {num} Einheiten im Vulkan (nächste Stufe ab {num2} Einheiten).|Temporary alliance blessing from stationed heroes and {num} units in the volcano (next tier from {num2} units).|Volkandaki kahramanlar ve {num} birlikten geçici ittifak gücü (sonraki kademe {num2} birlikte).|Bénédiction temporaire grâce aux héros et {num} unités dans le volcan (palier suivant à {num2} unités).|Czasowe błogosławieństwo od bohaterów i {num} jednostek w wulkanie (następny próg od {num2}).|Tijdelijke alliantiezegen van helden en {num} eenheden in de vulkaan (volgende trap vanaf {num2}).|화산에 주둔한 영웅과 병사 {num}명의 일시적 연맹 축복 (다음 단계: {num2}명부터).|来自火山驻守英雄与{num}单位的临时联盟祝福（下一档需{num2}单位）。
Temporärer Allianz-Segen aus stationierten Helden & {num} Einheiten im Vulkan (Max-Stufe erreicht).|Temporary alliance blessing from stationed heroes and {num} units in the volcano (top tier reached).|Volkandaki kahramanlar ve {num} birlikten geçici ittifak gücü (en üst kademe).|Bénédiction temporaire grâce aux héros et {num} unités dans le volcan (palier maximal).|Czasowe błogosławieństwo od bohaterów i {num} jednostek w wulkanie (maksimum).|Tijdelijke alliantiezegen van helden en {num} eenheden in de vulkaan (hoogste trap).|화산에 주둔한 영웅과 병사 {num}명의 일시적 연맹 축복 (최고 단계).|来自火山驻守英雄与{num}单位的临时联盟祝福（已达最高档）。
Allianz-Buff-Vorschau ({name}):|Alliance buff preview ({name}):|İttifak gücü önizleme ({name}):|Aperçu du bonus d’alliance ({name}) :|Podgląd premii sojuszu ({name}):|Voorbeeld alliantiebonus ({name}):|연맹 버프 미리보기 ({name}):|联盟增益预览（{name}）：
(Mix-Buff)|(mixed buff)|(karma güç)|(bonus mixte)|(premia mieszana)|(gemengde bonus)|(혼합 버프)|（混合增益）
(Prod.-Fokus)|(output focus)|(üretim odaklı)|(priorité production)|(nacisk na produkcję)|(productiefocus)|(생산 중심)|（产量侧重）
(Tempo-Fokus)|(speed focus)|(hız odaklı)|(priorité vitesse)|(nacisk na tempo)|(snelheidsfocus)|(속도 중심)|（速度侧重）
KK {num}|CP {num}|SG {num}|PC {num}|SB {num}|GK {num}|전투력 {num}|战力 {num}
Allianz-Urwald-Sägewerk|Alliance jungle sawmill|İttifak orman hızarı|Scierie de jungle de l’alliance|Tartak sojuszu w dżungli|Alliantie-oerwoudzagerij|연맹 밀림 제재소|联盟丛林锯木场
Allianz-Basaltbruch|Alliance basalt quarry|İttifak bazalt ocağı|Carrière de basalte de l’alliance|Kamieniołom bazaltu sojuszu|Alliantie-basaltgroeve|연맹 현무암 채석장|联盟玄武岩采石场
Allianz-Jagdrevier|Alliance hunting ground|İttifak av sahası|Terrain de chasse de l’alliance|Łowisko sojuszu|Alliantie-jachtgebied|연맹 사냥터|联盟猎场
Allianz-Mammutpfad|Alliance mammoth trail|İttifak mamut yolu|Piste des mammouths de l’alliance|Szlak mamutów sojuszu|Alliantie-mammoetpad|연맹 매머드 길|联盟猛犸小径
Allianz-Zedernhain|Alliance cedar grove|İttifak sedir korusu|Cédraie de l’alliance|Gaj cedrowy sojuszu|Alliantie-cederbos|연맹 삼나무 숲|联盟雪松林
Allianz-Obsidianader|Alliance obsidian vein|İttifak obsidyen damarı|Filon d’obsidienne de l’alliance|Żyła obsydianu sojuszu|Alliantie-obsidiaanader|연맹 흑요석 광맥|联盟黑曜石矿脉
Allianz-Herdenweide|Alliance grazing land|İttifak sürü otlağı|Pâture des troupeaux de l’alliance|Pastwisko stad sojuszu|Alliantie-kuddeweide|연맹 목초지|联盟牧场
Allianz-Nebelgrat|Alliance mist ridge|İttifak sisli sırt|Crête brumeuse de l’alliance|Mglista grań sojuszu|Alliantie-mistkam|연맹 안개 능선|联盟雾脊
Allianz-Mammutwald Nord|Alliance mammoth forest north|İttifak kuzey mamut ormanı|Forêt des mammouths nord (alliance)|Północny las mamutów sojuszu|Alliantie-mammoetbos noord|연맹 북부 매머드 숲|联盟北部猛犸林
Allianz-Schieferklippe|Alliance slate cliff|İttifak arduvaz kayalığı|Falaise d’ardoise de l’alliance|Łupkowe urwisko sojuszu|Alliantie-leisteenklif|연맹 점판암 절벽|联盟页岩崖
Allianz-Saurier-Senke|Alliance dino basin|İttifak dinozor çukuru|Cuvette aux dinosaures (alliance)|Kotlina dinozaurów sojuszu|Alliantie-dinokom|연맹 공룡 분지|联盟恐龙洼地
Allianz-Gletscherkamm|Alliance glacier ridge|İttifak buzul sırtı|Arête du glacier de l’alliance|Grzbiet lodowca sojuszu|Alliantie-gletsjerkam|연맹 빙하 능선|联盟冰川山脊
Allianz-Farnwald Ost|Alliance fern forest east|İttifak doğu eğreltiotu ormanı|Forêt de fougères est (alliance)|Wschodni las paproci sojuszu|Alliantie-varenbos oost|연맹 동부 고사리 숲|联盟东部蕨林
Allianz-Granitspalte|Alliance granite cleft|İttifak granit yarığı|Faille de granit de l’alliance|Granitowa szczelina sojuszu|Alliantie-granietkloof|연맹 화강암 틈|联盟花岗岩裂谷
Allianz-Steppental|Alliance steppe valley|İttifak bozkır vadisi|Vallée de steppe de l’alliance|Stepowa dolina sojuszu|Alliantie-steppedal|연맹 초원 계곡|联盟草原谷
Allianz-Frostpelz-Höhle|Alliance frost fur cave|İttifak buz postu mağarası|Grotte aux fourrures givrées (alliance)|Jaskinia mroźnych futer sojuszu|Alliantie-vorstvachtgrot|연맹 서리가죽 동굴|联盟霜皮洞穴
Allianz-Aschenhain|Alliance ash grove|İttifak kül korusu|Bosquet de cendres de l’alliance|Popielny gaj sojuszu|Alliantie-asbosje|연맹 잿빛 숲|联盟灰烬林
Allianz-Vulkansteinbruch|Alliance volcanic quarry|İttifak volkan ocağı|Carrière volcanique de l’alliance|Wulkaniczny kamieniołom sojuszu|Alliantie-vulkaangroeve|연맹 화산 채석장|联盟火山采石场
Allianz-Küstengrund|Alliance coastal grounds|İttifak kıyı arazisi|Rivage de l’alliance|Nadbrzeże sojuszu|Alliantie-kustgrond|연맹 해안 지대|联盟海岸地
Allianz-Säbelzahnpfad|Alliance sabretooth trail|İttifak kılıç diş yolu|Piste du tigre à dents de sabre (alliance)|Szlak szablozębnych sojuszu|Alliantie-sabeltandpad|연맹 검치호 길|联盟剑齿小径
Kaldera-Basaltmine|Caldera basalt mine|Kaldera bazalt madeni|Mine de basalte de la caldeira|Kopalnia bazaltu w kalderze|Caldera-basaltmijn|칼데라 현무암 광산|火山口玄武岩矿
Kaldera-Urzeit-Horst|Caldera primal eyrie|Kaldera ilkel yuvası|Aire primitive de la caldeira|Pradawne gniazdo w kalderze|Caldera-oernest|칼데라 원시 둥지|火山口远古巢穴
Kaldera-Weidegrund|Caldera pasture|Kaldera otlağı|Pâturage de la caldeira|Pastwisko w kalderze|Caldera-weidegrond|칼데라 목초지|火山口牧地
Kaldera-Glutwald|Caldera ember forest|Kaldera kor ormanı|Forêt de braises de la caldeira|Żarzący las kaldery|Caldera-gloedbos|칼데라 불씨 숲|火山口余烬林
`;

export const BATTLE_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
