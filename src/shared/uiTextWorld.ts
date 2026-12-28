/**
 * Texte der Weltkarte. Je Zeile: de|en|tr|fr|pl|nl|ko|zh. {num}, {num2} … stehen für Zahlen,
 * andere Platzhalter für Namen. Übersetzt wird beim Anzeigen (mailI18n.tm / domI18n).
 */
const ROWS = `
Gebiet der Allianz „{name}“ (nur Mitglieder)|Territory of alliance “{name}” (members only)|“{name}” ittifakının bölgesi (yalnız üyeler)|Territoire de l’alliance « {name} » (membres)|Teren sojuszu „{name}” (tylko członkowie)|Gebied van alliantie “{name}” (alleen leden)|“{name}” 연맹 영토 (연맹원만)|联盟“{name}”领地（仅成员）
Außerhalb der Weltkarte|Outside the world map|Harita dışında|Hors de la carte|Poza mapą|Buiten de wereldkaart|지도 밖|超出世界地图
Belegt durch {name}|Occupied by {name}|{name} tarafından dolu|Occupé par {name}|Zajęte przez: {name}|Bezet door {name}|{name} 점유|被{name}占用
Hindernis (Vulkan / Höhle / Klippe)|Obstacle (volcano / cave / cliff)|Engel (yanardağ / mağara / uçurum)|Obstacle (volcan / grotte / falaise)|Przeszkoda (wulkan / jaskinia / klif)|Obstakel (vulkaan / grot / klif)|장애물 (화산 / 동굴 / 절벽)|障碍（火山/洞穴/悬崖）
Belegt (Sammelstelle / Fremdlager)|Occupied (gathering spot / foreign camp)|Dolu (toplama noktası / yabancı kamp)|Occupé (point de récolte / camp)|Zajęte (złoże / obcy obóz)|Bezet (verzamelplek / vreemd kamp)|점유됨 (채집지 / 다른 거점)|已占用（采集点/他人营地）
⏳ Eigener Trupp im Einsatz|⏳ Your squad is busy here|⏳ Ekibin görevde|⏳ Ta troupe est en action|⏳ Twój oddział działa|⏳ Eigen groep bezig|⏳ 내 부대 작전 중|⏳ 己方部队行动中
⚔ Besetzt von {name} (KK {num})|⚔ Held by {name} (power {num})|⚔ {name} tutuyor (güç {num})|⚔ Tenu par {name} (PC {num})|⚔ Zajmuje: {name} (moc {num})|⚔ Bezet door {name} (kracht {num})|⚔ {name} 점령 (전투력 {num})|⚔ {name}占领（战力{num}）
Feind|Enemy|Düşman|Ennemi|Wróg|Vijand|적|敌人
Erschöpft · Regeneriert|Depleted · regrowing|Tükendi · yenileniyor|Épuisé · se régénère|Wyczerpane · odnawia się|Uitgeput · herstelt|고갈 · 재생 중|枯竭 · 恢复中
🌿 Freie Wildnis-Sammelstelle|🌿 Free wild gathering spot|🌿 Boş toplama noktası|🌿 Point de récolte libre|🌿 Wolne złoże w dziczy|🌿 Vrije verzamelplek|🌿 비어 있는 채집지|🌿 空闲野外采集点
Wildnis-Sammelstelle · {name}|Wild gathering spot · {name}|Toplama noktası · {name}|Point de récolte · {name}|Złoże w dziczy · {name}|Verzamelplek · {name}|채집지 · {name}|野外采集点 · {name}
Zu erwartende Ressourcen|Expected resources|Beklenen kaynaklar|Ressources attendues|Spodziewane surowce|Verwachte grondstoffen|예상 자원|预计资源
Vorrat {num} / {num2}|Supply {num} / {num2}|Stok {num} / {num2}|Réserve {num} / {num2}|Zapas {num} / {num2}|Voorraad {num} / {num2}|매장량 {num} / {num2}|储量 {num} / {num2}
Marsch: {time}|March: {time}|Yürüyüş: {time}|Marche : {time}|Marsz: {time}|Mars: {time}|행군: {time}|行军：{time}
Sammelzeit: ~{time}|Gathering time: ~{time}|Toplama süresi: ~{time}|Récolte : ~{time}|Czas zbierania: ~{time}|Verzameltijd: ~{time}|채집 시간: 약 {time}|采集时间：约{time}
Empfohlene Stufe der Einheiten|Recommended unit level|Önerilen birlik seviyesi|Niveau d’unités conseillé|Zalecany poziom jednostek|Aanbevolen eenheidsniveau|권장 병사 등급|建议单位等级
Empf. ab {num} Einheiten · KK {num2}|Rec. {num}+ units · power {num2}|Öneri: {num}+ birlik · güç {num2}|Conseillé : {num}+ unités · PC {num2}|Zalecane: {num}+ jedn. · moc {num2}|Advies: {num}+ eenheden · kracht {num2}|권장 {num}명 이상 · 전투력 {num2}|建议{num}单位以上 · 战力{num2}
Deine Einheiten:|Your units:|Birliklerin:|Tes unités :|Twoje jednostki:|Jouw eenheden:|보유 병사:|你的单位：
bis St. {num} (Kat. {roman})|up to Lv. {num} (cat. {roman})|Sv. {num}’e kadar (kat. {roman})|jusqu’au niv. {num} (cat. {roman})|do poz. {num} (kat. {roman})|tot nv. {num} (cat. {roman})|Lv.{num}까지 (등급 {roman})|至{num}级（{roman}阶）
Infofenster schließen|Close info window|Bilgi penceresini kapat|Fermer la fenêtre|Zamknij okno|Infovenster sluiten|정보 창 닫기|关闭信息窗
+{num} Bonus (+{num2}%)|+{num} bonus (+{num2}%)|+{num} bonus (+%{num2})|+{num} de bonus (+{num2} %)|+{num} premii (+{num2}%)|+{num} bonus (+{num2}%)|+{num} 보너스 (+{num2}%)|+{num}加成（+{num2}%）
Zuschlag durch Soldaten ab Stufe {num} und Helden-Fähigkeiten|Bonus from level {num}+ soldiers and hero skills|Seviye {num}+ askerler ve kahraman yetenekleri bonusu|Bonus : soldats niveau {num}+ et compétences de héros|Premia za żołnierzy od poziomu {num} i umiejętności bohaterów|Bonus door soldaten vanaf niveau {num} en heldenvaardigheden|{num}등급 이상 병사 및 영웅 기술 보너스|{num}级以上士兵与英雄技能加成
Soldaten ab Stufe {num} bringen bis zu +{num2} % mehr heim.|Level {num}+ soldiers bring home up to {num2}% more.|Seviye {num}+ askerler %{num2}’e kadar daha fazla getirir.|Les soldats niveau {num}+ rapportent jusqu’à {num2} % de plus.|Żołnierze od poziomu {num} przynoszą do {num2}% więcej.|Soldaten vanaf niveau {num} brengen tot {num2}% meer mee.|{num}등급 이상 병사는 최대 {num2}% 더 가져옵니다.|{num}级以上士兵最多多带回{num2}%。
Traglast max. {num}|Max carry {num}|Azami yük {num}|Charge max {num}|Maks. udźwig {num}|Max. draaglast {num}|최대 적재 {num}|最大负重{num}
✓ Erfüllt|✓ Met|✓ Tamam|✓ Rempli|✓ Spełnione|✓ Voldaan|✓ 충족|✓ 已满足
Trupp-Status & Rückruf öffnen|Open squad status & recall|Ekip durumu ve geri çağırma|Voir la troupe et rappeler|Stan oddziału i odwołanie|Status & terugroepen|부대 상태·복귀 열기|查看部队状态与召回
⚔ Trupp wählen & Angriff vorbereiten|⚔ Choose squad & prepare attack|⚔ Ekip seç ve saldırı hazırla|⚔ Choisir la troupe et attaquer|⚔ Wybierz oddział i szykuj atak|⚔ Groep kiezen & aanval voorbereiden|⚔ 부대 선택 및 공격 준비|⚔ 选择部队准备进攻
🌿 Sammeln|🌿 Gather|🌿 Topla|🌿 Récolter|🌿 Zbieraj|🌿 Verzamelen|🌿 채집|🌿 采集
Sammeln|Gather|Topla|Récolter|Zbieraj|Verzamelen|채집|采集
⚡ Direkt starten (KK {num})|⚡ Start now (power {num})|⚡ Hemen başlat (güç {num})|⚡ Lancer (PC {num})|⚡ Start od razu (moc {num})|⚡ Direct starten (kracht {num})|⚡ 바로 출발 (전투력 {num})|⚡ 直接出发（战力{num}）
Direkt mit bestem verfügbaren Trupp starten (KK {num})|Start now with the best available squad (power {num})|En iyi ekiple hemen başlat (güç {num})|Lancer avec la meilleure troupe (PC {num})|Start z najlepszym oddziałem (moc {num})|Start met de beste groep (kracht {num})|최강 부대로 바로 출발 (전투력 {num})|用最强部队直接出发（战力{num}）
6×6 Fläche frei · {num}× Teleport-Item verfügbar|6×6 area free · {num}× teleport item available|6×6 alan boş · {num}× ışınlanma eşyası|Zone 6×6 libre · {num}× objet de téléport|Pole 6×6 wolne · przedmiot teleportu: {num}×|6×6-veld vrij · {num}× teleportitem|6×6 구역 비어 있음 · 이동 아이템 {num}개|6×6区域空闲 · 传送道具{num}个
6×6 Prüfung: {name}|6×6 check: {name}|6×6 kontrolü: {name}|Vérification 6×6 : {name}|Kontrola 6×6: {name}|6×6-controle: {name}|6×6 확인: {name}|6×6检查：{name}
Siedlung teleportieren ({num})|Teleport settlement ({num})|Yerleşimi ışınla ({num})|Téléporter le village ({num})|Teleportuj osadę ({num})|Dorp teleporteren ({num})|거점 이동 ({num})|传送据点（{num}）
Aktiv|Active|Etkin|Actif|Aktywne|Actief|활성|进行中
Teleport ({num})|Teleport ({num})|Işınlanma ({num})|Téléport ({num})|Teleport ({num})|Teleport ({num})|이동 ({num})|传送（{num}）
6×6 Ziehen|Drag 6×6|6×6 sürükle|Glisser 6×6|Przeciągnij 6×6|6×6 slepen|6×6 끌기|拖动6×6
✓ Frei [{num}, {num2}]|✓ Free [{num}, {num2}]|✓ Boş [{num}, {num2}]|✓ Libre [{num}, {num2}]|✓ Wolne [{num}, {num2}]|✓ Vrij [{num}, {num2}]|✓ 비어 있음 [{num}, {num2}]|✓ 空闲[{num}, {num2}]
✕ Belegt ({num}/{num2})|✕ Occupied ({num}/{num2})|✕ Dolu ({num}/{num2})|✕ Occupé ({num}/{num2})|✕ Zajęte ({num}/{num2})|✕ Bezet ({num}/{num2})|✕ 점유 ({num}/{num2})|✕ 已占用（{num}/{num2}）
✓ Alle {num} Kacheln frei (6×6 gültig)|✓ All {num} tiles free (6×6 valid)|✓ {num} karonun hepsi boş (6×6 geçerli)|✓ Les {num} cases libres (6×6 valide)|✓ Wszystkie {num} pól wolne (6×6 OK)|✓ Alle {num} tegels vrij (6×6 geldig)|✓ {num}칸 모두 비어 있음 (6×6 가능)|✓ {num}格全部空闲（6×6有效）
✕ Blockiert ({num}/{num2} frei · {name})|✕ Blocked ({num}/{num2} free · {name})|✕ Engelli ({num}/{num2} boş · {name})|✕ Bloqué ({num}/{num2} libres · {name})|✕ Zablokowane (wolne {num}/{num2} · {name})|✕ Geblokkeerd ({num}/{num2} vrij · {name})|✕ 막힘 ({num}/{num2} 비어 있음 · {name})|✕ 受阻（{num}/{num2}空闲 · {name}）
Raster [{num}, {num2}] / 1200×1200|Grid [{num}, {num2}] / 1200×1200|Izgara [{num}, {num2}] / 1200×1200|Grille [{num}, {num2}] / 1200×1200|Siatka [{num}, {num2}] / 1200×1200|Raster [{num}, {num2}] / 1200×1200|좌표 [{num}, {num2}] / 1200×1200|网格[{num}, {num2}] / 1200×1200
Ziehe die 6×6-Vorschau über das Raster oder tippe ein Ziel an · {num}× Teleport-Item verfügbar.|Drag the 6×6 preview over the grid or tap a target · {num}× teleport item available.|6×6 önizlemeyi sürükle veya hedefe dokun · {num}× ışınlanma eşyası.|Glisse l’aperçu 6×6 ou touche une cible · {num}× objet de téléport.|Przeciągnij podgląd 6×6 lub dotknij celu · przedmiot teleportu: {num}×.|Sleep het 6×6-voorbeeld of tik een doel aan · {num}× teleportitem.|6×6 미리보기를 끌거나 목표를 누르세요 · 이동 아이템 {num}개.|拖动6×6预览或点击目标 · 传送道具{num}个。
Kein Siedlungs-Teleport mehr vorhanden — Vorschau nur zur Ansicht.|No settlement teleport left — preview only.|Işınlanma kalmadı — yalnız önizleme.|Plus de téléport — aperçu seulement.|Brak teleportu — tylko podgląd.|Geen teleport meer — alleen voorbeeld.|거점 이동 아이템 없음 — 미리보기만.|没有据点传送道具——仅可预览。
Kein Teleport-Item|No teleport item|Işınlanma eşyası yok|Aucun objet de téléport|Brak przedmiotu teleportu|Geen teleportitem|이동 아이템 없음|没有传送道具
Hierhin teleportieren (-1 Item)|Teleport here (-1 item)|Buraya ışınlan (-1 eşya)|Se téléporter ici (-1 objet)|Teleportuj tutaj (-1 przedmiot)|Hierheen teleporteren (-1 item)|여기로 이동 (아이템 -1)|传送到此（道具-1）
Ungültige Position (Rot)|Invalid position (red)|Geçersiz konum (kırmızı)|Position invalide (rouge)|Złe miejsce (czerwone)|Ongeldige plek (rood)|불가능한 위치 (빨강)|无效位置（红色）
Signalfeuer-Evolutionsstufe: {name}|Signal fire evolution: {name}|İşaret ateşi evrimi: {name}|Évolution du feu : {name}|Ewolucja ogniska: {name}|Evolutie signaalvuur: {name}|봉화 진화: {name}|烽火进化：{name}
Vulkan-Zitadelle Zentrum [600, 600]|Volcano citadel centre [600, 600]|Yanardağ kalesi merkezi [600, 600]|Centre de la citadelle [600, 600]|Środek cytadeli [600, 600]|Midden vulkaancitadel [600, 600]|화산 요새 중심 [600, 600]|火山要塞中心[600, 600]
Endet {time}|Ends {time}|Bitiş {time}|Fin {time}|Koniec {time}|Eindigt {time}|종료 {time}|结束 {time}
Spielerstamm {name} Stufe {num} ({name2})|Player tribe {name} level {num} ({name2})|Oyuncu kabilesi {name} seviye {num} ({name2})|Tribu {name} niveau {num} ({name2})|Plemię gracza {name} poziom {num} ({name2})|Spelersstam {name} niveau {num} ({name2})|플레이어 부족 {name} {num}레벨 ({name2})|玩家部落{name} {num}级（{name2}）
{name} Stufe {num} ({name2})|{name} level {num} ({name2})|{name} seviye {num} ({name2})|{name} niveau {num} ({name2})|{name} poziom {num} ({name2})|{name} niveau {num} ({name2})|{name} {num}레벨 ({name2})|{name} {num}级（{name2}）
{name} Stufe {num}|{name} level {num}|{name} seviye {num}|{name} niveau {num}|{name} poziom {num}|{name} niveau {num}|{name} {num}레벨|{name} {num}级
Hinmarsch|Marching out|Gidiş|Aller|Wymarsz|Heenmars|출정|出征
Gefecht...|Fighting...|Çatışma...|Combat...|Walka...|Gevecht...|전투 중...|战斗中...
Sammelt...|Gathering...|Topluyor...|Récolte...|Zbiera...|Verzamelt...|채집 중...|采集中...
Rückmarsch|Return march|Dönüş|Retour|Powrót|Terugmars|귀환|返程
· Besetzt von {name}|· held by {name}|· {name} tutuyor|· tenu par {name}|· zajmuje {name}|· bezet door {name}|· {name} 점령|· {name}占领
⚔ Angriff|⚔ Attack|⚔ Saldırı|⚔ Attaque|⚔ Atak|⚔ Aanval|⚔ 공격|⚔ 进攻
Respawn {time}|Respawn {time}|Yeniden doğuş {time}|Réapparition {time}|Odrodzenie {time}|Respawn {time}|재등장 {time}|刷新 {time}
Jagd...|Hunting...|Av...|Chasse...|Polowanie...|Jacht...|사냥 중...|狩猎中...
Boss {name}|Boss {name}|Boss {name}|Chef {name}|Boss {name}|Boss {name}|보스 {name}|首领{name}
Allianz|Alliance|İttifak|Alliance|Sojusz|Alliantie|연맹|联盟
25×25 Kern · [{num}, {num2}]|25×25 core · [{num}, {num2}]|25×25 merkez · [{num}, {num2}]|Cœur 25×25 · [{num}, {num2}]|Rdzeń 25×25 · [{num}, {num2}]|25×25-kern · [{num}, {num2}]|25×25 핵심 · [{num}, {num2}]|25×25核心 · [{num}, {num2}]
Allianz-Hauptstützpunkt [{tag}] {name}|Alliance headquarters [{tag}] {name}|İttifak karargâhı [{tag}] {name}|QG d’alliance [{tag}] {name}|Główna baza sojuszu [{tag}] {name}|Alliantiehoofdkwartier [{tag}] {name}|연맹 본거지 [{tag}] {name}|联盟总部[{tag}] {name}
{name} [{tag}] Totem #{num}|{name} [{tag}] totem #{num}|{name} [{tag}] totem #{num}|{name} [{tag}] totem n° {num}|{name} [{tag}] totem #{num}|{name} [{tag}] totem #{num}|{name} [{tag}] 토템 #{num}|{name} [{tag}] 图腾#{num}
Allianz-Totempfahl [{tag}] #{num}|Alliance totem pole [{tag}] #{num}|İttifak totemi [{tag}] #{num}|Totem d’alliance [{tag}] n° {num}|Totem sojuszu [{tag}] #{num}|Alliantietotem [{tag}] #{num}|연맹 토템 기둥 [{tag}] #{num}|联盟图腾柱[{tag}] #{num}
Frei|Free|Boş|Libre|Wolne|Vrij|비어 있음|空闲
+{num} {name}/Min|+{num} {name}/min|+{num} {name}/dk|+{num} {name}/min|+{num} {name}/min|+{num} {name}/min|+{num} {name}/분|+{num}{name}/分
Allianz-Sammelstelle {name}|Alliance gathering spot {name}|İttifak toplama noktası {name}|Point de récolte d’alliance {name}|Złoże sojuszu {name}|Alliantie-verzamelplek {name}|연맹 채집지 {name}|联盟采集点{name}
{name} ({num} Helden · {num2} Soldaten)|{name} ({num} heroes · {num2} soldiers)|{name} ({num} kahraman · {num2} asker)|{name} ({num} héros · {num2} soldats)|{name} (bohaterowie: {num} · żołnierze: {num2})|{name} ({num} helden · {num2} soldaten)|{name} (영웅 {num} · 병사 {num2})|{name}（英雄{num} · 士兵{num2}）
Verstärkung|Reinforcement|Takviye|Renfort|Posiłki|Versterking|지원|增援
Gefecht um die Vulkan-Zitadelle...|Battle for the volcano citadel...|Yanardağ kalesi savaşı...|Bataille pour la citadelle...|Walka o cytadelę...|Strijd om de vulkaancitadel...|화산 요새 전투 중...|火山要塞争夺战...
Rückmarsch ({num} Helden · {num2} Soldaten)|Return march ({num} heroes · {num2} soldiers)|Dönüş ({num} kahraman · {num2} asker)|Retour ({num} héros · {num2} soldats)|Powrót (bohaterowie: {num} · żołnierze: {num2})|Terugmars ({num} helden · {num2} soldaten)|귀환 (영웅 {num} · 병사 {num2})|返程（英雄{num} · 士兵{num2}）
🌋 Vulkan-Zitadelle [600, 600]|🌋 Volcano citadel [600, 600]|🌋 Yanardağ kalesi [600, 600]|🌋 Citadelle du volcan [600, 600]|🌋 Cytadela wulkanu [600, 600]|🌋 Vulkaancitadel [600, 600]|🌋 화산 요새 [600, 600]|🌋 火山要塞[600, 600]
Zurück|Back|Geri|Retour|Wstecz|Terug|뒤로|返回
Kampf|Battle|Savaş|Combat|Walka|Gevecht|전투|战斗
Heimweg|Heading home|Eve dönüş|Retour au camp|Droga do domu|Op weg naar huis|귀가|返家
Jagd-Hinmarsch ({num} Helden · {num2} Soldaten)|Hunt march ({num} heroes · {num2} soldiers)|Av yürüyüşü ({num} kahraman · {num2} asker)|Départ en chasse ({num} héros · {num2} soldats)|Wymarsz na łowy (bohaterowie: {num} · żołnierze: {num2})|Jachtmars ({num} helden · {num2} soldaten)|사냥 출정 (영웅 {num} · 병사 {num2})|狩猎出征（英雄{num} · 士兵{num2}）
Rückmarsch mit Beute (Sieg!)|Returning with loot (victory!)|Ganimetle dönüş (zafer!)|Retour avec butin (victoire !)|Powrót z łupem (zwycięstwo!)|Terug met buit (overwinning!)|전리품과 귀환 (승리!)|携战利品返回（胜利！）
Rückzug zur Siedlung|Retreating to the settlement|Yerleşime çekiliş|Repli vers le village|Odwrót do osady|Terugtrekken naar het dorp|거점으로 후퇴|撤回据点
Jagd: {name} (St. {num})|Hunt: {name} (Lv. {num})|Av: {name} (Sv. {num})|Chasse : {name} (niv. {num})|Łowy: {name} (poz. {num})|Jacht: {name} (nv. {num})|사냥: {name} (Lv.{num})|狩猎：{name}（{num}级）
Kampf-Log|Battle log|Savaş kaydı|Journal de combat|Dziennik walki|Gevechtslog|전투 기록|战斗记录
🔍 Späher|🔍 Scout|🔍 Gözcü|🔍 Éclaireur|🔍 Zwiadowca|🔍 Verkenner|🔍 정찰|🔍 侦察
🛡 Verstärkung|🛡 Reinforcement|🛡 Takviye|🛡 Renfort|🛡 Posiłki|🛡 Versterking|🛡 지원|🛡 增援
Späher auf dem Hinweg|Scout on the way|Gözcü yolda|Éclaireur en route|Zwiadowca w drodze|Verkenner onderweg|정찰병 이동 중|侦察兵前往中
Hinmarsch ({num} Soldaten · KK {num2})|Marching out ({num} soldiers · power {num2})|Gidiş ({num} asker · güç {num2})|Aller ({num} soldats · PC {num2})|Wymarsz (żołnierze: {num} · moc {num2})|Heenmars ({num} soldaten · kracht {num2})|출정 (병사 {num} · 전투력 {num2})|出征（士兵{num} · 战力{num2}）
Rückmarsch zur Siedlung|Returning to the settlement|Yerleşime dönüş|Retour au village|Powrót do osady|Terug naar het dorp|거점으로 귀환|返回据点
Siedlung|Settlement|Yerleşim|Village|Osada|Dorp|거점|据点
{num} Helden · {num2} Soldaten|{num} heroes · {num2} soldiers|{num} kahraman · {num2} asker|{num} héros · {num2} soldats|bohaterowie: {num} · żołnierze: {num2}|{num} helden · {num2} soldaten|영웅 {num} · 병사 {num2}|英雄{num} · 士兵{num2}
{num} Sammler|{num} gatherers|{num} toplayıcı|{num} récolteurs|zbieracze: {num}|{num} verzamelaars|채집꾼 {num}|采集者{num}
Hinmarsch ({num})|Marching out ({num})|Gidiş ({num})|Aller ({num})|Wymarsz ({num})|Heenmars ({num})|출정 ({num})|出征（{num}）
Sammelstelle sichern / PvP...|Securing the spot / PvP...|Nokta ele geçiriliyor / PvP...|Prise du point / PvP...|Zajmowanie złoża / PvP...|Plek veiligstellen / PvP...|채집지 확보 / PvP...|夺取采集点 / PvP...
Sammelt {name} ({num})|Gathering {name} ({num})|{name} topluyor ({num})|Récolte : {name} ({num})|Zbiera: {name} ({num})|Verzamelt {name} ({num})|{name} 채집 중 ({num})|采集{name}中（{num}）
Rückmarsch (+{num} {name})|Return march (+{num} {name})|Dönüş (+{num} {name})|Retour (+{num} {name})|Powrót (+{num} {name})|Terugmars (+{num} {name})|귀환 (+{num} {name})|返程（+{num}{name}）
Rally: {name}|Rally: {name}|Toplu saldırı: {name}|Assaut groupé : {name}|Rajd: {name}|Rally: {name}|집결: {name}|集结：{name}
{name} · Empf. KK {num} · [X: {num2}, Y: {num3}]|{name} · rec. power {num} · [X: {num2}, Y: {num3}]|{name} · öneri güç {num} · [X: {num2}, Y: {num3}]|{name} · PC conseillés {num} · [X: {num2}, Y: {num3}]|{name} · zalecana moc {num} · [X: {num2}, Y: {num3}]|{name} · advieskracht {num} · [X: {num2}, Y: {num3}]|{name} · 권장 전투력 {num} · [X: {num2}, Y: {num3}]|{name} · 建议战力{num} · [X: {num2}, Y: {num3}]
Im Bestiarium · {num}× erjagt|In the bestiary · hunted {num}×|Canavar kitabında · {num}× avlandı|Au bestiaire · chassé {num}×|W bestiariuszu · upolowano {num}×|In het bestiarium · {num}× gejaagd|도감 등록 · {num}회 사냥|已入图鉴 · 猎杀{num}次
Im Bestiarium entdeckt|Discovered in the bestiary|Canavar kitabında keşfedildi|Découvert au bestiaire|Odkryte w bestiariuszu|Ontdekt in het bestiarium|도감에서 발견|图鉴中已发现
Unentdeckte Art — Jagd schaltet Bestiarium frei!|Undiscovered species — hunting unlocks the bestiary!|Keşfedilmemiş tür — avlayınca kitaba eklenir!|Espèce inconnue — la chasse débloque le bestiaire !|Nieznany gatunek — polowanie odblokuje bestiariusz!|Onontdekte soort — jagen ontgrendelt het bestiarium!|미발견 종 — 사냥하면 도감 해제!|未发现物种——狩猎即可解锁图鉴！
Jagdtrupp auf dem Hinmarsch|Hunting squad marching out|Av ekibi yolda|Chasseurs en route|Oddział łowiecki w drodze|Jachtgroep onderweg|사냥대 출정 중|狩猎队出征中
Sieg! Trupp kehrt mit Beute zurück|Victory! Squad returns with loot|Zafer! Ekip ganimetle dönüyor|Victoire ! La troupe rentre avec le butin|Zwycięstwo! Oddział wraca z łupem|Overwinning! Groep keert terug met buit|승리! 전리품을 들고 귀환|胜利！部队携战利品返回
Trupp kehrt zur Siedlung zurück|Squad returning to the settlement|Ekip yerleşime dönüyor|La troupe rentre au village|Oddział wraca do osady|Groep keert terug naar het dorp|부대가 거점으로 귀환|部队返回据点
Jagdtrupp zurückrufen|Recall hunting squad|Av ekibini geri çağır|Rappeler les chasseurs|Odwołaj łowców|Jachtgroep terugroepen|사냥대 복귀|召回狩猎队
Ein anderer Jagdtrupp kämpft gerade gegen diesen Saurier.|Another squad is fighting this dinosaur right now.|Şu anda başka bir ekip bu dinozorla savaşıyor.|Une autre troupe combat ce dinosaure.|Inny oddział walczy teraz z tym dinozaurem.|Een andere groep vecht nu tegen deze dino.|다른 사냥대가 이 공룡과 싸우는 중입니다.|另一支队伍正在与这头恐龙交战。
Saurier wurde erlegt · Neuer Saurier erscheint in|Dinosaur slain · a new one appears in|Dinozor avlandı · yenisi şu süre sonra:|Dinosaure abattu · un nouveau dans|Dinozaur upolowany · nowy za|Dino geveld · nieuwe verschijnt over|공룡 처치 · 새 공룡까지|恐龙已猎杀 · 新恐龙出现倒计时
Leer|Empty|Boş|Vide|Puste|Leeg|비어 있음|空
Helden wählen (Max. {num} · nur {num2} Held pro Art)|Choose heroes (max {num} · only {num2} per type)|Kahraman seç (en çok {num} · tür başı {num2})|Choisir les héros (max {num} · {num2} par type)|Wybierz bohaterów (maks. {num} · {num2} na typ)|Helden kiezen (max. {num} · {num2} per type)|영웅 선택 (최대 {num} · 병종당 {num2}명)|选择英雄（最多{num} · 每类仅{num2}名）
Gewählt: {num} / {num2} frei · {num3} KK|Selected: {num} / {num2} free · {num3} power|Seçilen: {num} / {num2} boş · {num3} güç|Choisis : {num} / {num2} libres · {num3} PC|Wybrano: {num} / {num2} wolnych · {num3} mocy|Gekozen: {num} / {num2} vrij · {num3} kracht|선택: {num} / {num2} · 전투력 {num3}|已选：{num} / {num2}空闲 · 战力{num3}
Soldaten wählen|Choose soldiers|Asker seç|Choisir les soldats|Wybierz żołnierzy|Soldaten kiezen|병사 선택|选择士兵
Sicherer Sieg (0 Verluste)|Certain victory (0 losses)|Kesin zafer (0 kayıp)|Victoire assurée (0 perte)|Pewne zwycięstwo (0 strat)|Zekere zege (0 verliezen)|확실한 승리 (손실 0)|稳胜（0损失）
Hohe Siegchance|High chance to win|Yüksek kazanma şansı|Fortes chances de victoire|Duża szansa na wygraną|Grote winkans|승률 높음|胜率高
Knappes Gefecht|Close fight|Başa baş savaş|Combat serré|Wyrównana walka|Spannend gevecht|접전|势均力敌
Sehr riskant|Very risky|Çok riskli|Très risqué|Bardzo ryzykowne|Zeer riskant|매우 위험|非常危险
Kein Sieg möglich|No chance to win|Zafer mümkün değil|Victoire impossible|Zwycięstwo niemożliwe|Winnen onmogelijk|승리 불가능|无法获胜
PvE-Skills +{num}%|PvE skills +{num}%|PvE yetenekleri +%{num}|Compétences PvE +{num} %|Umiejętności PvE +{num}%|PvE-skills +{num}%|PvE 스킬 +{num}%|PvE技能+{num}%
Klassen-Konter +{num}%|Class counter +{num}%|Sınıf karşıtlığı +%{num}|Contre de classe +{num} %|Kontra klas +{num}%|Klassencounter +{num}%|상성 +{num}%|兵种克制+{num}%
Kampfkraft-Bonus +{num}%|Power bonus +{num}%|Güç bonusu +%{num}|Bonus de puissance +{num} %|Premia do mocy +{num}%|Krachtbonus +{num}%|전투력 보너스 +{num}%|战力加成+{num}%
Dieser Dino ist {num}-mal so stark wie dein Trupp.|This dino is {num} times as strong as your squad.|Bu dinozor ekibinden {num} kat güçlü.|Ce dino est {num} fois plus fort que ta troupe.|Ten dinozaur jest {num} razy silniejszy od twojego oddziału.|Deze dino is {num} keer zo sterk als je groep.|이 공룡은 내 부대보다 {num}배 강합니다.|这只恐龙的战力是你部队的{num}倍。
Dieser Dino ist stärker als dein Trupp.|This dino is stronger than your squad.|Bu dinozor ekibinden daha güçlü.|Ce dino est plus fort que ta troupe.|Ten dinozaur jest silniejszy od twojego oddziału.|Deze dino is sterker dan je groep.|이 공룡은 내 부대보다 강합니다.|这只恐龙比你的部队更强。
Dir fehlen {num} Kampfkraft.|You need {num} more power.|{num} güç daha gerekli.|Il te manque {num} de puissance.|Brakuje ci {num} mocy.|Je komt {num} kracht tekort.|전투력이 {num} 부족합니다.|还差{num}战力。
Bei einer Niederlage verlierst du bis zu ein Viertel deiner Soldaten, mindestens einen.|If you lose, you lose up to a quarter of your soldiers, at least one.|Yenilirsen askerlerinin dörtte birine kadarını, en az birini kaybedersin.|En cas de défaite, tu perds jusqu’à un quart de tes soldats, au moins un.|Przy porażce stracisz do jednej czwartej żołnierzy, co najmniej jednego.|Verlies je, dan raak je tot een kwart van je soldaten kwijt, minstens één.|패배하면 병사를 최대 4분의 1까지, 최소 1명 잃습니다.|战败时最多损失四分之一的士兵，至少一名。
Trupp-Kampfkraft vs. Dino|Squad power vs. dino|Ekip gücü / dino|Puissance de troupe vs dino|Moc oddziału vs dino|Groepskracht vs. dino|부대 전투력 vs 공룡|部队战力对恐龙
Jagd-Ausdauer ({num} / {num2} benötigt)|Hunting stamina ({num} / {num2} needed)|Av dayanıklılığı ({num} / {num2} gerekli)|Endurance de chasse ({num} / {num2} requise)|Wytrzymałość ({num} / {num2} wymagane)|Jachtuithouding ({num} / {num2} nodig)|사냥 행동력 ({num} / {num2} 필요)|狩猎体力（{num} / 需{num2}）
Marschwarteschlange frei ({num}/{num2} · Marsch {time})|March queue free ({num}/{num2} · march {time})|Yürüyüş sırası boş ({num}/{num2} · yürüyüş {time})|File de marche libre ({num}/{num2} · marche {time})|Wolna kolejka ({num}/{num2} · marsz {time})|Marsrij vrij ({num}/{num2} · mars {time})|행군 대기열 여유 ({num}/{num2} · 행군 {time})|行军队列空闲（{num}/{num2} · 行军{time}）
Mindestens {num} ausgebildeter Soldat ausgewählt ({num2} gewählt)|At least {num} trained soldier selected ({num2} chosen)|En az {num} eğitimli asker seçili ({num2} seçildi)|Au moins {num} soldat formé ({num2} choisis)|Wybrany min. {num} żołnierz (wybrano {num2})|Minstens {num} getrainde soldaat ({num2} gekozen)|훈련된 병사 {num}명 이상 선택 ({num2}명 선택)|至少选{num}名受训士兵（已选{num2}）
Bestiarium|Bestiary|Canavar kitabı|Bestiaire|Bestiariusz|Bestiarium|도감|图鉴
Marktplatz →|Market →|Pazar →|Marché →|Rynek →|Markt →|시장 →|市场 →
Marktplatz: {name}|Market: {name}|Pazar: {name}|Marché : {name}|Rynek: {name}|Markt: {name}|시장: {name}|市场：{name}
· VIP +{num}% Tempo|· VIP +{num}% speed|· VIP +%{num} hız|· VIP +{num} % de vitesse|· VIP +{num}% tempa|· VIP +{num}% tempo|· VIP 속도 +{num}%|· VIP速度+{num}%
Ausdauer fehlt|Not enough stamina|Dayanıklılık yetersiz|Endurance insuffisante|Brak wytrzymałości|Te weinig uithouding|행동력 부족|体力不足
Warteschlangen voll|Queues full|Sıralar dolu|Files pleines|Kolejki pełne|Rijen vol|대기열 가득 참|队列已满
Soldaten nötig|Soldiers needed|Asker gerekli|Soldats requis|Potrzebni żołnierze|Soldaten nodig|병사 필요|需要士兵
Jagdtrupp entsenden (-{num} Ausd.)|Send hunting squad (-{num} stamina)|Av ekibi gönder (-{num} day.)|Envoyer les chasseurs (-{num} end.)|Wyślij łowców (-{num} wytrz.)|Jachtgroep sturen (-{num} uith.)|사냥대 파견 (행동력 -{num})|派出狩猎队（体力-{num}）
Signalfeuer Stufe {num} / {num2} · [X: {num3}, Y: {num4}]|Signal fire level {num} / {num2} · [X: {num3}, Y: {num4}]|İşaret ateşi seviye {num} / {num2} · [X: {num3}, Y: {num4}]|Feu de signal niveau {num} / {num2} · [X: {num3}, Y: {num4}]|Ognisko poziom {num} / {num2} · [X: {num3}, Y: {num4}]|Signaalvuur niveau {num} / {num2} · [X: {num3}, Y: {num4}]|봉화 {num} / {num2}레벨 · [X: {num3}, Y: {num4}]|烽火{num} / {num2}级 · [X: {num3}, Y: {num4}]
Dein befestigtes 6×6-Urzeit-Lager auf der Weltkarte. Von hier aus entsendest du Sammeltrupps und Dino-Jagdtrupps über deine Marschwarteschlangen.|Your fortified 6×6 camp on the world map. From here you send gathering and dino hunting squads through your march queues.|Haritadaki tahkimli 6×6 kampın. Toplama ve dino av ekiplerini buradan yürüyüş sıralarıyla gönderirsin.|Ton camp fortifié 6×6 sur la carte. D’ici partent les récolteurs et les chasseurs via tes files de marche.|Twój umocniony obóz 6×6 na mapie. Stąd wysyłasz zbieraczy i łowców przez kolejki marszu.|Je versterkte 6×6-kamp op de wereldkaart. Van hieruit stuur je verzamel- en jachtgroepen.|월드맵의 6×6 요새 거점입니다. 여기서 채집대와 공룡 사냥대를 보냅니다.|你在世界地图上的6×6营地。从这里通过行军队列派出采集队和猎龙队。
Bewohner (Frei / Gesamt)|Residents (free / total)|Sakinler (boş / toplam)|Habitants (libres / total)|Mieszkańcy (wolni / razem)|Bewoners (vrij / totaal)|주민 (여유 / 전체)|居民（空闲/总数）
{num} / {num2} (Max {num3})|{num} / {num2} (max {num3})|{num} / {num2} (en çok {num3})|{num} / {num2} (max {num3})|{num} / {num2} (maks. {num3})|{num} / {num2} (max {num3})|{num} / {num2} (최대 {num3})|{num} / {num2}（上限{num3}）
Marschwarteschlangen|March queues|Yürüyüş sıraları|Files de marche|Kolejki marszu|Marsrijen|행군 대기열|行军队列
Signalfeuer & Modus|Signal fire & mode|İşaret ateşi ve mod|Feu de signal et mode|Ognisko i tryb|Signaalvuur & stand|봉화와 모드|烽火与模式
Siedlungs-Teleports|Settlement teleports|Yerleşim ışınlanmaları|Téléports du village|Teleporty osady|Dorpsteleports|거점 이동|据点传送
Dorf betreten|Enter village|Köye gir|Entrer au village|Wejdź do wioski|Dorp betreden|마을 입장|进入村庄
Tipp: Tippe eine leere Fläche auf der Weltkarte an, um deine Siedlung dorthin zu teleportieren.|Tip: tap an empty area on the world map to teleport your settlement there.|İpucu: yerleşimini ışınlamak için haritada boş bir alana dokun.|Astuce : touche une zone vide pour y téléporter ton village.|Wskazówka: dotknij pustego pola, aby przenieść tam osadę.|Tip: tik op een leeg veld om je dorp daarheen te teleporteren.|팁: 월드맵의 빈 곳을 눌러 거점을 옮기세요.|提示：点击世界地图上的空地即可将据点传送过去。
(nächste St. {num})|(next Lv. {num})|(sonraki Sv. {num})|(prochain niv. {num})|(następny poz. {num})|(volgende nv. {num})|(다음 Lv.{num})|（下一级{num}）
(Max)|(max)|(azami)|(max)|(maks.)|(max)|(최대)|（已满）
Überheizen|Overheat|Aşırı ısıt|Surchauffer|Przegrzej|Oververhitten|과열|过热
Helden/Soldaten nötig|Heroes/soldiers needed|Kahraman/asker gerekli|Héros/soldats requis|Potrzebni bohaterowie/żołnierze|Helden/soldaten nodig|영웅/병사 필요|需要英雄/士兵
Sehr hohe Siegchance|Very high chance to win|Çok yüksek kazanma şansı|Très fortes chances|Bardzo duża szansa|Zeer grote winkans|승률 매우 높음|胜率极高
Vorteil (Glücksfaktor ±{num}%)|Advantage (luck ±{num}%)|Avantaj (şans ±%{num})|Avantage (chance ±{num} %)|Przewaga (szczęście ±{num}%)|Voordeel (geluk ±{num}%)|우세 (운 ±{num}%)|优势（运气±{num}%）
Knappes PvP-Gefecht (±{num}% Glück)|Close PvP fight (±{num}% luck)|Başa baş PvP (±%{num} şans)|Combat PvP serré (±{num} % de chance)|Wyrównane PvP (±{num}% szczęścia)|Spannend PvP-gevecht (±{num}% geluk)|PvP 접전 (운 ±{num}%)|PvP势均力敌（运气±{num}%）
Gegner deutlich stärker|Enemy far stronger|Düşman çok daha güçlü|Ennemi bien plus fort|Wróg dużo silniejszy|Vijand veel sterker|적이 훨씬 강함|敌人明显更强
⚔ Besetzt von {name} (Feuer St. {num})|⚔ Held by {name} (fire Lv. {num})|⚔ {name} tutuyor (ateş Sv. {num})|⚔ Tenu par {name} (feu niv. {num})|⚔ Zajmuje: {name} (ognisko poz. {num})|⚔ Bezet door {name} (vuur nv. {num})|⚔ {name} 점령 (봉화 Lv.{num})|⚔ {name}占领（烽火{num}级）
Trupp vor Ort:|Squad on site:|Sahadaki ekip:|Troupe sur place :|Oddział na miejscu:|Groep ter plaatse:|현장 부대:|现场部队：
· Sammelt noch|· still gathering|· hâlâ topluyor|· récolte encore|· wciąż zbiera|· verzamelt nog|· 채집 중|· 仍在采集
Schicke bis zu {num} Helden + Soldaten hinein, um den Spieler anzugreifen — bist du stärker (mit etwas Kampfglück), vertreibst du ihn und übernimmst die Sammelstelle!|Send up to {num} heroes + soldiers to attack the player — if you are stronger (with some battle luck), you drive them off and take the spot!|Oyuncuya saldırmak için en çok {num} kahraman + asker gönder — daha güçlüysen (biraz şansla) onu kovar ve noktayı alırsın!|Envoie jusqu’à {num} héros + soldats attaquer ce joueur — plus fort (avec un peu de chance), tu le chasses et prends le point !|Wyślij do {num} bohaterów + żołnierzy — jeśli jesteś silniejszy (i masz szczęście), przepędzisz gracza i zajmiesz złoże!|Stuur tot {num} helden + soldaten om de speler aan te vallen — ben je sterker (met wat geluk), dan verjaag je die en neem je de plek over!|영웅 {num}명까지와 병사를 보내 공격하세요 — 더 강하면(약간의 운 포함) 상대를 몰아내고 채집지를 차지합니다!|派出最多{num}名英雄和士兵进攻该玩家——若你更强（加一点战运），即可赶走对方并占领采集点！
Deine PvP-KK:|Your PvP power:|PvP gücün:|Ta puissance PvP :|Twoja moc PvP:|Jouw PvP-kracht:|내 PvP 전투력:|你的PvP战力：
Wildnis-Aufklärung vor Angriff|Wilderness scouting before attack|Saldırı öncesi keşif|Repérage avant l’attaque|Rozpoznanie przed atakiem|Verkenning voor de aanval|공격 전 정찰|进攻前野外侦察
Vorrat: {num} / {num2} {name} · Max. Traglast {num3}|Supply: {num} / {num2} {name} · max carry {num3}|Stok: {num} / {num2} {name} · azami yük {num3}|Réserve : {num} / {num2} {name} · charge max {num3}|Zapas: {num} / {num2} {name} · maks. udźwig {num3}|Voorraad: {num} / {num2} {name} · max. draaglast {num3}|매장량: {num} / {num2} {name} · 최대 적재 {num3}|储量：{num} / {num2} {name} · 最大负重{num3}
Empf.: ab {num} Einheiten (KK {num2}) · Dein Stand: St. {num3} (Kat. {roman}, {num5}× St.{num6}+)|Rec.: {num}+ units (power {num2}) · yours: Lv. {num3} (cat. {roman}, {num5}× Lv.{num6}+)|Öneri: {num}+ birlik (güç {num2}) · sende: Sv. {num3} (kat. {roman}, {num5}× Sv.{num6}+)|Conseillé : {num}+ unités (PC {num2}) · toi : niv. {num3} (cat. {roman}, {num5}× niv.{num6}+)|Zalecane: {num}+ jedn. (moc {num2}) · masz: poz. {num3} (kat. {roman}, {num5}× poz.{num6}+)|Advies: {num}+ eenheden (kracht {num2}) · jij: nv. {num3} (cat. {roman}, {num5}× nv.{num6}+)|권장: {num}명 이상 (전투력 {num2}) · 현재: Lv.{num3} (등급 {roman}, Lv.{num6}+ {num5}명)|建议：{num}单位以上（战力{num2}）· 你：{num3}级（{roman}阶，{num6}级以上{num5}名）
Verbleibender Vorrat|Remaining supply|Kalan stok|Réserve restante|Pozostały zapas|Resterende voorraad|남은 매장량|剩余储量
Traglast / Beute|Carry / loot|Yük / ganimet|Charge / butin|Udźwig / łup|Draaglast / buit|적재 / 전리품|负重/战利品
{num} {name} (Max {num2})|{num} {name} (max {num2})|{num} {name} (en çok {num2})|{num} {name} (max {num2})|{num} {name} (maks. {num2})|{num} {name} (max {num2})|{num} {name} (최대 {num2})|{num}{name}（上限{num2}）
Marschzeit (einfach)|March time (one way)|Yürüyüş süresi (tek yön)|Temps de marche (aller)|Czas marszu (w jedną stronę)|Marstijd (enkele reis)|행군 시간 (편도)|行军时间（单程）
Sammeldauer|Gathering time|Toplama süresi|Durée de récolte|Czas zbierania|Verzamelduur|채집 시간|采集时长
✓ Einheiten-Stufe {num} erfüllt|✓ Unit level {num} met|✓ Birlik seviyesi {num} tamam|✓ Niveau d’unités {num} atteint|✓ Poziom jednostek {num} spełniony|✓ Eenheidsniveau {num} gehaald|✓ 병사 등급 {num} 충족|✓ 已达单位{num}级
Einheiten-Stufe {num} empfohlen|Unit level {num} recommended|Birlik seviyesi {num} önerilir|Niveau d’unités {num} conseillé|Zalecany poziom jednostek {num}|Eenheidsniveau {num} aanbevolen|병사 등급 {num} 권장|建议单位{num}级
(+{num} Bonus)|(+{num} bonus)|(+{num} bonus)|(+{num} de bonus)|(+{num} premii)|(+{num} bonus)|(+{num} 보너스)|（+{num}加成）
Trupp auf dem Hinmarsch|Squad marching out|Ekip yolda|Troupe en route|Oddział w drodze|Groep onderweg|부대 출정 중|部队出征中
Sichert Sammelstelle (PvP)...|Securing the spot (PvP)...|Nokta ele geçiriliyor (PvP)...|Prise du point (PvP)...|Zajmuje złoże (PvP)...|Stelt de plek veilig (PvP)...|채집지 확보 중 (PvP)...|夺取采集点中（PvP）...
Sammelt {name} (wird gegen Angriffe verteidigt)|Gathering {name} (defended against attacks)|{name} topluyor (saldırılara karşı savunuluyor)|Récolte : {name} (défendue)|Zbiera: {name} (broniony przed atakami)|Verzamelt {name} (wordt verdedigd)|{name} 채집 중 (공격 방어)|采集{name}中（防御进攻）
Auf dem Rückweg mit +{num} {name}|Heading back with +{num} {name}|+{num} {name} ile dönüyor|Retour avec +{num} {name}|Wraca z +{num} {name}|Op de terugweg met +{num} {name}|+{num} {name} 들고 귀환 중|携+{num}{name}返回
Trupp: {name} · {num} Soldaten ·|Squad: {name} · {num} soldiers ·|Ekip: {name} · {num} asker ·|Troupe : {name} · {num} soldats ·|Oddział: {name} · żołnierze: {num} ·|Groep: {name} · {num} soldaten ·|부대: {name} · 병사 {num} ·|部队：{name} · 士兵{num} ·
{num} Dorfbewohner|{num} villagers|{num} köylü|{num} villageois|mieszkańcy: {num}|{num} dorpelingen|주민 {num}명|{num}村民
Trupp zurückrufen (bisherige Beute behalten)|Recall squad (keep loot so far)|Ekibi geri çağır (ganimet sende kalır)|Rappeler la troupe (butin conservé)|Odwołaj oddział (łup zostaje)|Groep terugroepen (buit behouden)|부대 복귀 (지금까지 전리품 유지)|召回部队（保留已获战利品）
Trupp zurückrufen|Recall squad|Ekibi geri çağır|Rappeler la troupe|Odwołaj oddział|Groep terugroepen|부대 복귀|召回部队
(bisherige Beute behalten)|(keep loot so far)|(ganimet sende kalır)|(butin conservé)|(łup zostaje)|(buit behouden)|(전리품 유지)|（保留已获战利品）
Helden für Sammelstelle wählen ({num} / {num2})|Choose heroes for the spot ({num} / {num2})|Toplama için kahraman seç ({num} / {num2})|Héros pour la récolte ({num} / {num2})|Bohaterowie na złoże ({num} / {num2})|Helden voor de plek ({num} / {num2})|채집지 영웅 선택 ({num} / {num2})|选择采集英雄（{num} / {num2}）
Soldaten mitschicken ({num} gewählt)|Send soldiers along ({num} chosen)|Asker gönder ({num} seçildi)|Envoyer des soldats ({num} choisis)|Wyślij żołnierzy (wybrano {num})|Soldaten meesturen ({num} gekozen)|병사 동행 ({num}명 선택)|派士兵同行（已选{num}）
Sammeltrupp-Kampfkraft (PvP-Schutz)|Gathering squad power (PvP protection)|Toplama ekibi gücü (PvP koruması)|Puissance des récolteurs (protection PvP)|Moc zbieraczy (ochrona PvP)|Kracht verzamelgroep (PvP-bescherming)|채집대 전투력 (PvP 방어)|采集队战力（PvP防护）
Freier Marschwarteschlangen-Slot ({num}/{num2} aktiv)|Free march queue slot ({num}/{num2} active)|Boş yürüyüş sırası ({num}/{num2} etkin)|File libre ({num}/{num2} actives)|Wolne miejsce w kolejce ({num}/{num2})|Vrije marsplek ({num}/{num2} actief)|행군 대기열 여유 ({num}/{num2} 사용)|行军队列空位（{num}/{num2}进行中）
(PvP-Skills +{num}%)|(PvP skills +{num}%)|(PvP yetenekleri +%{num})|(compétences PvP +{num} %)|(umiejętności PvP +{num}%)|(PvP-skills +{num}%)|(PvP 스킬 +{num}%)|（PvP技能+{num}%）
Kein Trupp gewählt|No squad chosen|Ekip seçilmedi|Aucune troupe choisie|Nie wybrano oddziału|Geen groep gekozen|부대 미선택|未选择部队
Mindestens {num} Held oder Soldat für PvP-Angriff nötig|At least {num} hero or soldier needed for a PvP attack|PvP saldırısı için en az {num} kahraman veya asker|Au moins {num} héros ou soldat pour attaquer|Do ataku PvP min. {num} bohater lub żołnierz|Minstens {num} held of soldaat nodig voor PvP|PvP 공격에는 영웅/병사 {num}명 이상 필요|PvP进攻至少需要{num}名英雄或士兵
Kampf-Sammeltrupp bereit|Combat gathering squad ready|Savaşçı toplama ekibi hazır|Récolteurs armés prêts|Zbrojny oddział gotowy|Gevechtsklare verzamelgroep gereed|전투 채집대 준비 완료|武装采集队就绪
Mindestens {num} Held oder Soldat nötig (Sammeltrupps kämpfen um die Stelle)|At least {num} hero or soldier needed (squads fight for the spot)|En az {num} kahraman veya asker (ekipler nokta için savaşır)|Au moins {num} héros ou soldat (on se bat pour le point)|Min. {num} bohater lub żołnierz (o złoże się walczy)|Minstens {num} held of soldaat nodig (om de plek wordt gevochten)|영웅/병사 {num}명 이상 필요 (채집지는 전투로 차지)|至少{num}名英雄或士兵（采集点需争夺）
Alle Marschwarteschlangen belegt|All march queues busy|Tüm yürüyüş sıraları dolu|Toutes les files sont occupées|Wszystkie kolejki zajęte|Alle marsrijen bezet|행군 대기열이 모두 사용 중|所有行军队列已占用
Helden oder Soldaten zum Angreifen wählen|Choose heroes or soldiers to attack|Saldırı için kahraman veya asker seç|Choisir héros ou soldats pour attaquer|Wybierz bohaterów lub żołnierzy do ataku|Kies helden of soldaten om aan te vallen|공격할 영웅이나 병사 선택|选择进攻的英雄或士兵
Helden oder Soldaten wählen|Choose heroes or soldiers|Kahraman veya asker seç|Choisir héros ou soldats|Wybierz bohaterów lub żołnierzy|Kies helden of soldaten|영웅이나 병사 선택|选择英雄或士兵
⚔ Sammelstelle angreifen & erobern (KK {num})|⚔ Attack & take the spot (power {num})|⚔ Noktaya saldır ve ele geçir (güç {num})|⚔ Attaquer et prendre le point (PC {num})|⚔ Zaatakuj i przejmij złoże (moc {num})|⚔ Plek aanvallen & veroveren (kracht {num})|⚔ 채집지 공격·점령 (전투력 {num})|⚔ 进攻并占领采集点（战力{num}）
Sammeltrupp entsenden ({num} {name})|Send gathering squad ({num} {name})|Toplama ekibi gönder ({num} {name})|Envoyer les récolteurs ({num} {name})|Wyślij zbieraczy ({num} {name})|Verzamelgroep sturen ({num} {name})|채집대 파견 ({num} {name})|派出采集队（{num}{name}）
Stämme|Tribes|Kabileler|Tribus|Plemiona|Stammen|부족|部落
Noch keine Nachrichten im Welt-Chat.|No world chat messages yet.|Dünya sohbetinde henüz mesaj yok.|Aucun message dans le chat mondial.|Brak wiadomości na czacie świata.|Nog geen berichten in de wereldchat.|아직 월드 채팅 메시지가 없습니다.|世界聊天暂无消息。
· Feuer St.{num}|· fire Lv.{num}|· ateş Sv.{num}|· feu niv.{num}|· ognisko poz.{num}|· vuur nv.{num}|· 봉화 Lv.{num}|· 烽火{num}级
Signalfeuer|Signal fire|İşaret ateşi|Feu de signal|Ognisko|Signaalvuur|봉화|烽火
Wildnis|Wilderness|Vahşi doğa|Contrées|Dzicz|Wildernis|야생|荒野
Caldera-Vulkan|Caldera volcano|Kaldera yanardağı|Volcan de la caldeira|Wulkan kaldery|Calderavulkaan|칼데라 화산|火山口火山
Dino-Jagd|Dino hunt|Dino avı|Chasse aux dinos|Łowy na dinozaury|Dinojacht|공룡 사냥|猎龙
Täglicher Login (Tag {num}/{num2})|Daily login (day {num}/{num2})|Günlük giriş (gün {num}/{num2})|Connexion quotidienne (jour {num}/{num2})|Codzienne logowanie (dzień {num}/{num2})|Dagelijkse login (dag {num}/{num2})|매일 접속 ({num}/{num2}일)|每日登录（第{num}/{num2}天）
Belohnung abholbereit!|Reward ready!|Ödül hazır!|Récompense disponible !|Nagroda do odbioru!|Beloning klaar!|보상 수령 가능!|奖励可领取！
Heute bereits abgeholt|Already collected today|Bugün alındı|Déjà récupéré aujourd’hui|Dziś już odebrane|Vandaag al opgehaald|오늘 수령 완료|今日已领取
VIP {num} Tagespunkte|VIP {num} daily points|VIP {num} günlük puan|VIP {num} points du jour|VIP {num} punkty dnia|VIP {num} dagpunten|VIP {num} 일일 포인트|VIP {num} 每日积分
Gratis VIP-Punkte abholbereit!|Free VIP points ready!|Ücretsiz VIP puanı hazır!|Points VIP gratuits disponibles !|Darmowe punkty VIP do odbioru!|Gratis VIP-punten klaar!|무료 VIP 포인트 수령 가능!|免费VIP积分可领取！
Siedlungsausbau|Settlement upgrade|Yerleşim geliştirme|Développement du village|Rozbudowa osady|Dorpsuitbreiding|거점 증축|据点扩建
Errichte oder verbessere {num} Gebäude im Dorf|Build or upgrade {num} buildings in the village|Köyde {num} bina kur veya yükselt|Construis ou améliore {num} bâtiments|Postaw lub rozbuduj {num} budynki|Bouw of verbeter {num} gebouwen|마을 건물 {num}개 건설/증축|在村中建造或升级{num}座建筑
Stammeskrieger ausbilden|Train tribe warriors|Kabile savaşçısı eğit|Former des guerriers|Szkol wojowników|Stamkrijgers trainen|부족 전사 훈련|训练部落战士
Bilde {num} Einheiten in deinen Kasernen aus|Train {num} units in your barracks|Kışlalarında {num} birlik eğit|Forme {num} unités dans tes casernes|Wyszkol {num} jednostek w koszarach|Train {num} eenheden in je kazernes|병영에서 병사 {num}명 훈련|在兵营训练{num}个单位
Schamanen-Forschung|Shaman research|Şaman araştırması|Recherche chamanique|Badania szamana|Sjamaanonderzoek|주술 연구|萨满研究
Starte oder vollende {num} Technologie|Start or finish {num} technology|{num} teknoloji başlat veya bitir|Lance ou termine {num} technologie|Rozpocznij lub ukończ {num} technologię|Start of voltooi {num} technologie|기술 {num}개 시작/완료|开始或完成{num}项科技
Wildnis-Expedition|Wilderness expedition|Vahşi doğa keşfi|Expédition sauvage|Wyprawa w dzicz|Wildernisexpeditie|야생 원정|荒野远征
Entsende {num} Marsch auf die Weltkarte|Send {num} march onto the world map|Haritaya {num} yürüyüş gönder|Lance {num} marche sur la carte|Wyślij {num} marsz na mapę|Stuur {num} mars de wereldkaart op|월드맵으로 행군 {num}회|向世界地图派出{num}次行军
Glutregen|Ember rain|Kor yağmuru|Pluie de braises|Deszcz żaru|Gloedregen|불씨 비|余烬雨
Glutbrocken|Ember rock|Kor kayası|Bloc de braise|Bryła żaru|Gloedblok|불씨 바위|余烬巨石
Vergeben|Taken|Kapıldı|Déjà pris|Zajęta|Bezet|선점됨|已被占
Bergung|Salvage|Çıkarma|Extraction|Wydobycie|Berging|회수|采掘
Bergung: {time}|Salvage: {time}|Çıkarma: {time}|Extraction : {time}|Wydobycie: {time}|Berging: {time}|회수: {time}|采掘：{time}
noch {time}|{time} left|{time} kaldı|encore {time}|jeszcze {time}|nog {time}|{time} 남음|剩余 {time}
Brocken {num} von {num2}|Rocks {num} of {num2}|Kaya {num} / {num2}|Blocs {num} sur {num2}|Bryły {num} z {num2}|Blokken {num} van {num2}|바위 {num}/{num2}|巨石 {num}/{num2}
Zum nächsten Brocken|To the next rock|Sonraki kayaya git|Vers le prochain bloc|Do następnej bryły|Naar het volgende blok|다음 바위로|前往下一块巨石
Mehr gibt es im nächsten Glutregen|More in the next ember rain|Devamı sonraki kor yağmurunda|La suite à la prochaine pluie de braises|Więcej w następnym deszczu żaru|Meer bij de volgende gloedregen|다음 불씨 비에서 더 얻을 수 있습니다|下次余烬雨还有更多
Alle Brocken sind vergeben|All rocks are taken|Tüm kayalar kapıldı|Tous les blocs sont pris|Wszystkie bryły są zajęte|Alle blokken zijn bezet|모든 바위가 선점되었습니다|所有巨石都已被占
Sicher|Guaranteed|Kesin|Garanti|Pewne|Zeker|확정|必得
Mit Glück|With luck|Şansla|Avec de la chance|Przy szczęściu|Met geluk|운이 좋으면|看运气
Du darfst noch {num} holen|You can claim {num} more|{num} tane daha alabilirsin|Tu peux encore en prendre {num}|Możesz zdobyć jeszcze {num}|Je mag er nog {num} halen|{num}개 더 가져올 수 있습니다|还可领取{num}块
Trupp wählen|Choose squad|Ekip seç|Choisir la troupe|Wybierz oddział|Groep kiezen|부대 선택|选择部队
⚡ Direkt starten|⚡ Start now|⚡ Hemen başlat|⚡ Lancer|⚡ Start od razu|⚡ Direct starten|⚡ 바로 출발|⚡ 直接出发
Trupp losschicken|Send squad|Ekibi gönder|Envoyer la troupe|Wyślij oddział|Groep sturen|부대 보내기|派出部队
Die Beute ist für jeden Trupp gleich, ein Soldat genügt. Um Glutbrocken wird nicht gekämpft.|The loot is the same for every squad, one soldier is enough. There is no fighting over ember rocks.|Ganimet her ekip için aynıdır, bir asker yeter. Kor kayaları için savaşılmaz.|Le butin est le même pour chaque troupe, un soldat suffit. On ne se bat pas pour les blocs de braise.|Łup jest taki sam dla każdego oddziału, wystarczy jeden żołnierz. O bryły żaru się nie walczy.|De buit is voor elke groep gelijk, één soldaat is genoeg. Om gloedblokken wordt niet gevochten.|전리품은 어떤 부대든 같으며 병사 한 명이면 충분합니다. 불씨 바위를 두고 싸우지 않습니다.|每支部队的战利品都一样，一名士兵就够。余烬巨石不会引发争夺战。
Kein Held und kein Soldat ist gerade frei.|No hero and no soldier is free right now.|Şu anda boşta kahraman ya da asker yok.|Aucun héros ni soldat n’est libre en ce moment.|Żaden bohater ani żołnierz nie jest teraz wolny.|Er is nu geen held of soldaat vrij.|지금 쉬고 있는 영웅이나 병사가 없습니다.|目前没有空闲的英雄或士兵。
Trupp vom Glutbrocken zurück|Squad back from the ember rock|Ekip kor kayasından döndü|Troupe revenue du bloc de braise|Oddział wrócił z bryły żaru|Groep terug van het gloedblok|불씨 바위에서 부대 귀환|部队已从余烬巨石归来
{name} · St. {num}|{name} · Lv. {num}|{name} · Sv. {num}|{name} · niv. {num}|{name} · poz. {num}|{name} · nv. {num}|{name} · Lv. {num}|{name} · {num}级
(Nahkampf)|(Melee)|(Yakın dövüş)|(Mêlée)|(Walka wręcz)|(Nabij)|(근접)|（近战）
(Fernkampf)|(Ranged)|(Uzak dövüş)|(Distance)|(Dystans)|(Afstand)|(원거리)|（远程）
(Tank)|(Tank)|(Tank)|(Tank)|(Tank)|(Tank)|(탱커)|（坦克）
KAMPF|BATTLE|SAVAŞ|COMBAT|WALKA|STRIJD|전투|交战
SCHILD|SHIELD|KALKAN|BOUCLIER|TARCZA|SCHILD|보호막|护盾
Kampf in {time}|Battle in {time}|Savaşa {time}|Combat dans {time}|Walka za {time}|Gevecht over {time}|{time} 후 전투|{time}后开战
Unbesetzt – keine Boni|Unclaimed – no bonuses|Boş – bonus yok|Inoccupé – aucun bonus|Niezajęte – brak premii|Onbezet – geen bonussen|미점령 – 보너스 없음|无人占领——无加成
Koordinaten|Coordinates|Koordinatlar|Coordonnées|Współrzędne|Coördinaten|좌표|坐标
Status|Status|Durum|État|Stan|Status|상태|状态
St. {num} empfohlen|Lv. {num} recommended|Sv. {num} önerilir|Niv. {num} conseillé|Zalecany poz. {num}|Nv. {num} aanbevolen|Lv.{num} 권장|建议{num}级
{name} (St. {num})|{name} (Lv. {num})|{name} (Sv. {num})|{name} (niv. {num})|{name} (poz. {num})|{name} (nv. {num})|{name} (Lv.{num})|{name}（{num}级）
Sammelt {name} ({squad})|Gathering {name} ({squad})|{name} topluyor ({squad})|Récolte : {name} ({squad})|Zbiera: {name} ({squad})|Verzamelt {name} ({squad})|{name} 채집 중 ({squad})|采集{name}中（{squad}）
Angriff: {name} [{num}, {num2}]|Attack: {name} [{num}, {num2}]|Saldırı: {name} [{num}, {num2}]|Attaque : {name} [{num}, {num2}]|Atak: {name} [{num}, {num2}]|Aanval: {name} [{num}, {num2}]|공격: {name} [{num}, {num2}]|进攻：{name} [{num}, {num2}]
Spähtrupp: {name} [{num}, {num2}]|Scouts: {name} [{num}, {num2}]|Gözcüler: {name} [{num}, {num2}]|Éclaireurs : {name} [{num}, {num2}]|Zwiadowcy: {name} [{num}, {num2}]|Verkenners: {name} [{num}, {num2}]|정찰대: {name} [{num}, {num2}]|侦察队：{name} [{num}, {num2}]
NEST|NEST|YUVA|NID|GNIAZDO|NEST|둥지|巢穴
TOTEM|TOTEM|TOTEM|TOTEM|TOTEM|TOTEM|토템|图腾
Bau fehlgeschlagen.|Building failed.|İnşaat başarısız.|Échec de la construction.|Budowa nieudana.|Bouwen mislukt.|건설에 실패했습니다.|建造失败。
{num}×{num2} Kern|{num}×{num2} core|{num}×{num2} çekirdek|cœur {num}×{num2}|rdzeń {num}×{num2}|kern {num}×{num2}|{num}×{num2} 중심부|{num}×{num2}核心区
Allianz-Bauwerk|Alliance structure|İttifak yapısı|Construction d’alliance|Budowla sojuszu|Alliantiebouwwerk|연맹 건축물|联盟建筑
{num}×{num2} Gebietsfeld|{num}×{num2} territory|{num}×{num2} bölge|territoire {num}×{num2}|teren {num}×{num2}|gebied {num}×{num2}|{num}×{num2} 영토|{num}×{num2}领地
Bauwerk|Structure|Yapı|Construction|Budowla|Bouwwerk|건축물|建筑
Soldaten|Soldiers|Askerler|Soldats|Żołnierze|Soldaten|병사|士兵
Keine Helden freigeschaltet.|No heroes unlocked.|Açılmış kahraman yok.|Aucun héros débloqué.|Brak odblokowanych bohaterów.|Geen helden ontgrendeld.|해금한 영웅이 없습니다.|尚未解锁英雄。
VIP +{num}% Tempo|VIP +{num}% speed|VIP +%{num} hız|VIP +{num} % de vitesse|VIP +{num}% tempa|VIP +{num}% tempo|VIP 속도 +{num}%|VIP速度+{num}%
PvE-Malerei|PvE hunt paint|PvE av boyası|Peinture de chasse JcE|Barwy łowieckie PvE|PvE-jachtverf|PvE 사냥 문양|PvE狩猎彩绘
PvP-Malerei|PvP war paint|PvP savaş boyası|Peinture de guerre JcJ|Barwy wojenne PvP|PvP-oorlogsverf|PvP 전쟁 문양|PvP战争彩绘
+{num} {name} (+{num2} Bonus)|+{num} {name} (+{num2} bonus)|+{num} {name} (+{num2} bonus)|+{num} {name} (+{num2} de bonus)|+{num} {name} (+{num2} premii)|+{num} {name} (+{num2} bonus)|+{num} {name} (보너스 +{num2})|+{num} {name}（加成+{num2}）
Sammelt {name}|Gathering {name}|{name} topluyor|Récolte : {name}|Zbiera: {name}|Verzamelt {name}|{name} 채집 중|采集{name}中
`;

export const WORLD_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
