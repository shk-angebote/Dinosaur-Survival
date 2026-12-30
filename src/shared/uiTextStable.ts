/**
 * Texte zu Stall und Begleitern: Fenster, Auswahlzeile, Gegenstände und Meldungen des Servers.
 * Je Zeile: de|en|tr|fr|pl|nl|ko|zh. {num} steht für Zahlen.
 */
const ROWS = `
Der Stall|The Stable|Ahır|L’Étable|Stajnia|De Stal|축사|兽栏
Stufe {num} von {num2}|Level {num} of {num2}|Seviye {num} / {num2}|Niveau {num} sur {num2}|Poziom {num} z {num2}|Niveau {num} van {num2}|{num}레벨 / 최대 {num2}레벨|等级 {num} / {num2}
Begleiter|Companions|Yoldaşlar|Compagnons|Towarzysze|Metgezellen|동료|伙伴
leer|empty|boş|vide|puste|leeg|비어 있음|空
Rekrutieren|Recruit|Topla|Recruter|Rekrutuj|Werven|모집|招募
Wildschwein|Wild boar|Yaban domuzu|Sanglier|Dzik|Wild zwijn|멧돼지|野猪
Wolf|Wolf|Kurt|Loup|Wilk|Wolf|늑대|狼
Raptor|Raptor|Raptor|Raptor|Raptor|Raptor|랩터|迅猛龙
Bär|Bear|Ayı|Ours|Niedźwiedź|Beer|곰|熊
Mammut|Mammoth|Mamut|Mammouth|Mamut|Mammoet|매머드|猛犸象
Säbelzahntiger|Sabertooth|Kılıç dişli kaplan|Tigre à dents de sabre|Tygrys szablozębny|Sabeltandtijger|검치호|剑齿虎
Spürnase|Keen nose|Keskin burun|Fin limier|Czuły nos|Speurneus|예리한 코|灵鼻
Rudelführer|Pack leader|Sürü lideri|Chef de meute|Przywódca stada|Roedelleider|무리의 우두머리|狼群首领
Schneller Jäger|Swift hunter|Hızlı avcı|Chasseur rapide|Szybki łowca|Snelle jager|날쌘 사냥꾼|迅捷猎手
Unerschütterlicher Wächter|Steadfast guardian|Sarsılmaz muhafız|Gardien inébranlable|Niezłomny strażnik|Onwrikbare wachter|굳건한 수호자|坚毅守卫
Koloss|Colossus|Dev|Colosse|Kolos|Kolos|거상|巨兽
Tödlicher Jäger|Deadly hunter|Ölümcül avcı|Chasseur mortel|Zabójczy łowca|Dodelijke jager|치명적인 사냥꾼|致命猎手
Wühlrausch|Digging frenzy|Kazı çılgınlığı|Frénésie fouisseuse|Szał rycia|Graafroes|파헤치기 광란|狂掘
Heulen des Rudels|Howl of the pack|Sürünün uluması|Hurlement de la meute|Wycie stada|Gehuil van de roedel|무리의 울음|狼群之嚎
Blitzsprint|Lightning sprint|Yıldırım koşusu|Sprint éclair|Błyskawiczny sprint|Bliksemsprint|번개 질주|闪电冲刺
Dickes Fell|Thick hide|Kalın post|Peau épaisse|Gruba skóra|Dikke huid|두꺼운 가죽|厚皮
Ruf der Herde|Call of the herd|Sürünün çağrısı|Appel du troupeau|Zew stada|Roep van de kudde|무리의 부름|兽群召唤
Todesbiss|Death bite|Ölüm ısırığı|Morsure mortelle|Śmiertelne ugryzienie|Doodsbeet|죽음의 이빨|致命撕咬
Wirkt dauerhaft und ist oben schon mitgezählt.|Always active and already counted above.|Sürekli etkindir ve yukarıda zaten hesaba katılmıştır.|Toujours active et déjà comptée ci-dessus.|Działa stale i jest już wliczona powyżej.|Werkt altijd en is hierboven al meegeteld.|항상 적용되며 위 수치에 이미 포함되어 있습니다.|永久生效，已计入上方数值。
Angriff|Attack|Saldırı|Attaque|Atak|Aanval|공격력|攻击
Letalität|Lethality|Öldürücülük|Létalité|Zabójczość|Dodelijkheid|치명도|杀伤
Verteidigung|Defence|Savunma|Défense|Obrona|Verdediging|방어력|防御
Gesundheit|Health|Sağlık|Santé|Zdrowie|Gezondheid|체력|生命
Marschgröße|March size|Yürüyüş kapasitesi|Taille de marche|Wielkość marszu|Marsgrootte|행군 규모|行军规模
Marschtempo|March speed|Yürüyüş hızı|Vitesse de marche|Tempo marszu|Marssnelheid|행군 속도|行军速度
Sammelertrag|Gathering yield|Toplama verimi|Rendement de collecte|Plon zbierania|Verzamelopbrengst|채집량|采集产量
Jagdbeute|Hunting loot|Av ganimeti|Butin de chasse|Łupy z polowań|Jachtbuit|사냥 전리품|狩猎战利品
Gewöhnlich|Common|Sıradan|Commun|Zwykły|Gewoon|일반|普通
Selten|Rare|Nadir|Rare|Rzadki|Zeldzaam|희귀|稀有
Episch|Epic|Destansı|Épique|Epicki|Episch|영웅|史诗
Legendär|Legendary|Efsanevi|Légendaire|Legendarny|Legendarisch|전설|传说
Grün|Green|Yeşil|Vert|Zielony|Groen|초록|绿色
Blau|Blue|Mavi|Bleu|Niebieski|Blauw|파랑|蓝色
Violett|Purple|Mor|Violet|Fioletowy|Paars|보라|紫色
Orange|Orange|Turuncu|Orange|Pomarańczowy|Oranje|주황|橙色
Rot|Red|Kırmızı|Rouge|Czerwony|Rood|빨강|红色
Halsband|Collar|Tasma|Collier|Obroża|Halsband|목걸이|项圈
Brustschutz|Chest guard|Göğüslük|Plastron|Napierśnik|Borstbescherming|가슴 보호대|护胸
Beinschutz|Leg guard|Bacaklık|Jambières|Nagolenniki|Beenbescherming|다리 보호대|护腿
Kopfpanzer|Head armour|Baş zırhı|Casque|Pancerz głowy|Hoofdpantser|머리 갑옷|头甲
Armschutz|Foreleg guard|Kolluk|Brassards|Naramienniki|Voorpootbescherming|앞다리 보호대|护臂
Relikt|Relic|Kalıntı|Relique|Relikt|Relikwie|유물|遗物
Naturfell|Natural coat|Doğal post|Pelage naturel|Naturalne futro|Natuurlijke vacht|자연 털|自然毛色
Aschefell|Ash coat|Kül postu|Pelage de cendre|Popielate futro|Asvacht|잿빛 털|灰烬毛色
Glutfell|Ember coat|Kor postu|Pelage de braise|Żarowe futro|Gloedvacht|불씨 털|余烬毛色
Rekrutierungsschein|Recruiting ticket|Toplama bileti|Ticket de recrutement|Bilet rekrutacyjny|Wervingsbiljet|모집권|招募券
Begleiterfutter|Companion food|Yoldaş yemi|Nourriture de compagnon|Karma dla towarzyszy|Metgezellenvoer|동료 먹이|伙伴饲料
Trainingsmaterial|Training gear|Eğitim malzemesi|Matériel d’entraînement|Sprzęt treningowy|Trainingsmateriaal|훈련 재료|训练材料
Begleiterfragment|Companion fragment|Yoldaş parçası|Fragment de compagnon|Fragment towarzysza|Metgezelfragment|동료 조각|伙伴碎片
Leder|Leather|Deri|Cuir|Skóra|Leer|가죽|皮革
Geschliffener Stein|Polished stone|Cilalı taş|Pierre polie|Szlifowany kamień|Geslepen steen|다듬은 돌|磨制石
Begleiteressenz|Companion essence|Yoldaş özü|Essence de compagnon|Esencja towarzysza|Metgezelessentie|동료 정수|伙伴精华
Damit rekrutierst du im Stall einen zufälligen Begleiter. Fundort: Tagesration, Wochenziele, Dodo-Jagd und Weltboss.|Recruits a random companion at the stable. Found in: daily ration, weekly goals, dodo hunt and world boss.|Ahırda rastgele bir yoldaş toplar. Kaynak: günlük tayın, haftalık hedefler, dodo avı ve dünya patronu.|Recrute un compagnon au hasard à l’étable. Source : ration du jour, objectifs hebdomadaires, chasse au dodo et boss mondial.|Rekrutuje losowego towarzysza w stajni. Źródło: racja dzienna, cele tygodniowe, polowanie na dodo i boss świata.|Werft een willekeurige metgezel in de stal. Bron: dagrantsoen, weekdoelen, dodojacht en wereldbaas.|축사에서 무작위 동료를 모집합니다. 획득처: 일일 배급, 주간 목표, 도도 사냥, 월드 보스.|在兽栏随机招募一只伙伴。来源：每日口粮、每周目标、渡渡鸟狩猎和世界首领。
Bringt Begleiter auf höhere Stufen. Fundort: Tagesration, Wochenziele und gewonnene Jagden.|Raises companion levels. Found in: daily ration, weekly goals and won hunts.|Yoldaşların seviyesini yükseltir. Kaynak: günlük tayın, haftalık hedefler ve kazanılan avlar.|Fait monter les compagnons de niveau. Source : ration du jour, objectifs hebdomadaires et chasses gagnées.|Podnosi poziom towarzyszy. Źródło: racja dzienna, cele tygodniowe i wygrane polowania.|Brengt metgezellen naar een hoger niveau. Bron: dagrantsoen, weekdoelen en gewonnen jachten.|동료의 레벨을 올립니다. 획득처: 일일 배급, 주간 목표, 승리한 사냥.|提升伙伴等级。来源：每日口粮、每周目标和狩猎胜利。
Ab Begleiter-Stufe {num} fürs Training nötig. Fundort: Tagesration und Wochenziele.|Needed for training from companion level {num}. Found in: daily ration and weekly goals.|{num}. yoldaş seviyesinden itibaren eğitim için gerekir. Kaynak: günlük tayın ve haftalık hedefler.|Nécessaire à l’entraînement dès le niveau {num}. Source : ration du jour et objectifs hebdomadaires.|Potrzebny do treningu od poziomu {num}. Źródło: racja dzienna i cele tygodniowe.|Nodig voor training vanaf niveau {num}. Bron: dagrantsoen en weekdoelen.|동료 {num}레벨부터 훈련에 필요합니다. 획득처: 일일 배급, 주간 목표.|伙伴 {num} 级起训练所需。来源：每日口粮和每周目标。
Zählt für jeden Begleiter: zum Freischalten oder für den nächsten Stern. Fundort: Wochenziele, Dodo-Jagd und Weltboss.|Counts for any companion: to unlock it or for its next star. Found in: weekly goals, dodo hunt and world boss.|Her yoldaş için geçerli: kilit açmak veya sonraki yıldız için. Kaynak: haftalık hedefler, dodo avı ve dünya patronu.|Vaut pour tous les compagnons : débloquer ou gagner une étoile. Source : objectifs hebdomadaires, chasse au dodo et boss mondial.|Działa dla każdego towarzysza: odblokowanie lub kolejna gwiazdka. Źródło: cele tygodniowe, polowanie na dodo i boss świata.|Telt voor elke metgezel: om te ontgrendelen of voor de volgende ster. Bron: weekdoelen, dodojacht en wereldbaas.|모든 동료에게 사용할 수 있습니다: 해제 또는 다음 별. 획득처: 주간 목표, 도도 사냥, 월드 보스.|适用于任意伙伴：解锁或提升下一颗星。来源：每周目标、渡渡鸟狩猎和世界首领。
Material für Begleiter-Ausrüstung. Fundort: gewonnene Jagden, Boss-Rallyes und Tagesration.|Material for companion gear. Found in: won hunts, boss rallies and daily ration.|Yoldaş ekipmanı malzemesi. Kaynak: kazanılan avlar, patron rallileri ve günlük tayın.|Matériau pour l’équipement des compagnons. Source : chasses gagnées, ralliements contre les boss et ration du jour.|Materiał na ekwipunek towarzyszy. Źródło: wygrane polowania, rajdy na bossów i racja dzienna.|Materiaal voor metgezeluitrusting. Bron: gewonnen jachten, baasrally’s en dagrantsoen.|동료 장비 재료입니다. 획득처: 승리한 사냥, 보스 집결, 일일 배급.|伙伴装备材料。来源：狩猎胜利、首领集结和每日口粮。
Material für Begleiter-Ausrüstung. Fundort: Sammelstellen, Boss-Rallyes und Tagesration.|Material for companion gear. Found in: gathering sites, boss rallies and daily ration.|Yoldaş ekipmanı malzemesi. Kaynak: toplama noktaları, patron rallileri ve günlük tayın.|Matériau pour l’équipement des compagnons. Source : sites de collecte, ralliements contre les boss et ration du jour.|Materiał na ekwipunek towarzyszy. Źródło: miejsca zbioru, rajdy na bossów i racja dzienna.|Materiaal voor metgezeluitrusting. Bron: verzamelplekken, baasrally’s en dagrantsoen.|동료 장비 재료입니다. 획득처: 채집지, 보스 집결, 일일 배급.|伙伴装备材料。来源：采集点、首领集结和每日口粮。
Seltenes Material für violette, orange und rote Ausrüstung. Fundort: Glutregen, Weltboss, Boss-Rallyes und Wochenziele.|Rare material for purple, orange and red gear. Found in: ember rain, world boss, boss rallies and weekly goals.|Mor, turuncu ve kırmızı ekipman için nadir malzeme. Kaynak: kor yağmuru, dünya patronu, patron rallileri ve haftalık hedefler.|Matériau rare pour l’équipement violet, orange et rouge. Source : pluie de braises, boss mondial, ralliements contre les boss et objectifs hebdomadaires.|Rzadki materiał na fioletowy, pomarańczowy i czerwony ekwipunek. Źródło: deszcz żaru, boss świata, rajdy na bossów i cele tygodniowe.|Zeldzaam materiaal voor paarse, oranje en rode uitrusting. Bron: gloedregen, wereldbaas, baasrally’s en weekdoelen.|보라, 주황, 빨강 장비용 희귀 재료입니다. 획득처: 불씨 비, 월드 보스, 보스 집결, 주간 목표.|紫色、橙色和红色装备的稀有材料。来源：余烬雨、世界首领、首领集结和每周目标。
niemand|nobody|kimse|personne|nikt|niemand|없음|无
St.|Lv.|Sv.|Niv.|Poz.|Nv.|레벨|等级
{num} Sterne|{num} stars|{num} yıldız|{num} étoiles|Gwiazdki: {num}|{num} sterren|별 {num}개|{num} 星
ab {num} Sternen|from {num} stars|{num} yıldızdan itibaren|dès {num} étoiles|od {num} gwiazdek|vanaf {num} sterren|별 {num}개부터|{num} 星起
Vorläufiges Aussehen|Provisional look|Geçici görünüm|Apparence provisoire|Wygląd tymczasowy|Voorlopig uiterlijk|임시 외형|临时外观
Diesen Begleiter hast du noch nicht. Rekrutiere ihn, oder schalte ihn mit Fragmenten frei.|You do not have this companion yet. Recruit it, or unlock it with fragments.|Bu yoldaş henüz sende yok. Topla ya da parçalarla kilidini aç.|Tu n’as pas encore ce compagnon. Recrute-le ou débloque-le avec des fragments.|Nie masz jeszcze tego towarzysza. Zrekrutuj go lub odblokuj fragmentami.|Je hebt deze metgezel nog niet. Werf hem of ontgrendel hem met fragmenten.|아직 없는 동료입니다. 모집하거나 조각으로 해제하세요.|你还没有这只伙伴。可招募，或用碎片解锁。
Fragmente|Fragments|Parçalar|Fragments|Fragmenty|Fragmenten|조각|碎片
Schein|Ticket|Bilet|Ticket|Bilet|Ticket|모집권|招募券
Futter|Feed|Yem|Nourriture|Karma|Voer|먹이|饲料
Fragment|Fragment|Parça|Fragment|Fragment|Fragment|조각|碎片
Schliffstein|Stone|Taş|Pierre|Kamień|Steen|석재|磨石
Essenz|Essence|Öz|Essence|Esencja|Essentie|정수|精华
Freischalten|Unlock|Kilidi aç|Débloquer|Odblokuj|Ontgrendelen|해제|解锁
Neuer Begleiter!|New companion!|Yeni yoldaş!|Nouveau compagnon !|Nowy towarzysz!|Nieuwe metgezel!|새로운 동료!|新伙伴！
Wirkung|Effect|Etki|Effet|Działanie|Effect|효과|效果
Spezialfähigkeit: wirkt {num} Stunde für die Verteidigung und alle Trupps, die du in dieser Zeit losschickst. {num2} Stunden nach dem Einsetzen ist sie wieder bereit.|Special skill: works for {num} hour for your defence and every squad you send during that time. It is ready again {num2} hours after use.|Özel yetenek: {num} saat boyunca savunmana ve bu sürede gönderdiğin tüm birliklere etki eder. Kullanımdan {num2} saat sonra yeniden hazırdır.|Compétence spéciale : agit pendant {num} heure sur ta défense et toutes les escouades envoyées durant ce temps. De nouveau prête {num2} heures après l’utilisation.|Umiejętność specjalna: przez {num} godz. działa na obronę i wszystkie oddziały wysłane w tym czasie. Gotowa ponownie {num2} godz. po użyciu.|Speciale vaardigheid: werkt {num} uur voor je verdediging en alle groepen die je dan wegstuurt. {num2} uur na inzet is ze weer klaar.|특수 능력: {num}시간 동안 방어와 그 사이 보낸 모든 부대에 적용됩니다. 사용 후 {num2}시간이 지나면 다시 쓸 수 있습니다.|特殊技能：持续 {num} 小时，作用于防御以及期间派出的所有队伍。使用后 {num2} 小时可再次使用。
Dieser Begleiter wirkt auf alle deine Märsche und auf die Verteidigung deines Dorfs.|This companion helps all your marches and the defence of your village.|Bu yoldaş tüm yürüyüşlerine ve köyünün savunmasına etki eder.|Ce compagnon aide toutes tes marches et la défense de ton village.|Ten towarzysz działa na wszystkie marsze i obronę wioski.|Deze metgezel helpt bij al je marsen en de verdediging van je dorp.|이 동료는 모든 행군과 마을 방어에 효과를 줍니다.|这只伙伴会加成你的所有行军和村庄防御。
Nur der gewählte Begleiter wirkt: auf alle deine Märsche und auf die Verteidigung deines Dorfs.|Only the chosen companion counts: for all your marches and the defence of your village.|Yalnızca seçilen yoldaş etki eder: tüm yürüyüşlerine ve köyünün savunmasına.|Seul le compagnon choisi agit : sur toutes tes marches et la défense de ton village.|Działa tylko wybrany towarzysz: na wszystkie marsze i obronę wioski.|Alleen de gekozen metgezel telt: voor al je marsen en de verdediging van je dorp.|선택한 동료만 효과가 있습니다. 모든 행군과 마을 방어에 적용됩니다.|只有选定的伙伴生效：加成所有行军和村庄防御。
Als Begleiter wählen|Choose as companion|Yoldaş olarak seç|Choisir comme compagnon|Wybierz jako towarzysza|Kies als metgezel|동료로 선택|选为伙伴
Spezialfähigkeit einsetzen|Use special skill|Özel yeteneği kullan|Utiliser la compétence spéciale|Użyj umiejętności specjalnej|Speciale vaardigheid inzetten|특수 능력 사용|使用特殊技能
wirkt noch|active for|etkin:|active encore|działa jeszcze|werkt nog|남은 효과:|剩余生效
Gewählt|Chosen|Seçili|Choisi|Wybrany|Gekozen|선택됨|已选
Kein Begleiter gewählt|No companion chosen|Yoldaş seçilmedi|Aucun compagnon choisi|Nie wybrano towarzysza|Geen metgezel gekozen|선택한 동료 없음|未选择伙伴
Wähle im Stall einen aus.|Choose one in the stable.|Ahırda birini seç.|Choisis-en un à l’étable.|Wybierz go w stajni.|Kies er een in de stal.|축사에서 한 마리를 고르세요.|请在兽栏中选择一只。
Zum Stall|To the stable|Ahıra git|Vers l’étable|Do stajni|Naar de stal|축사로|前往兽栏
Wähle diesen Begleiter zuerst aus.|Choose this companion first.|Önce bu yoldaşı seç.|Choisis d’abord ce compagnon.|Najpierw wybierz tego towarzysza.|Kies eerst deze metgezel.|먼저 이 동료를 선택하세요.|请先选择这只伙伴。
ruht noch|resting for|dinleniyor:|repos encore|odpoczywa jeszcze|rust nog|휴식 중:|休息中：
ab Stufe {num}|from level {num}|{num}. seviyeden itibaren|dès le niveau {num}|od poziomu {num}|vanaf niveau {num}|{num}레벨부터|{num} 级起
doppelt ab Stufe {num}|doubled from level {num}|{num}. seviyede iki kat|doublé dès le niveau {num}|podwójnie od poziomu {num}|dubbel vanaf niveau {num}|{num}레벨부터 두 배|{num} 级起翻倍
voll ausgebaut|fully upgraded|tam geliştirildi|au maximum|w pełni ulepszone|volledig uitgebouwd|최대 강화|已满级
Training|Training|Eğitim|Entraînement|Trening|Training|훈련|训练
Mit dieser Stall-Stufe geht es bis Stufe {num}. Baue den Stall aus.|This stable level allows up to level {num}. Upgrade the stable.|Bu ahır seviyesi {num}. seviyeye kadar izin verir. Ahırı geliştir.|Ce niveau d’étable permet d’aller au niveau {num}. Améliore l’étable.|Ten poziom stajni pozwala dojść do poziomu {num}. Rozbuduj stajnię.|Met dit stalniveau kom je tot niveau {num}. Breid de stal uit.|현재 축사 레벨에서는 {num}레벨까지 가능합니다. 축사를 강화하세요.|当前兽栏等级最高可到 {num} 级。请升级兽栏。
Nächste Stufe:|Next level:|Sonraki seviye:|Niveau suivant :|Następny poziom:|Volgend niveau:|다음 레벨:|下一级：
kleine Verbesserung|small improvement|küçük gelişme|petite amélioration|małe ulepszenie|kleine verbetering|소폭 향상|小幅提升
Trainieren|Train|Eğit|Entraîner|Trenuj|Trainen|훈련하기|训练
Bis zu {num} Stufen|Up to {num} levels|En fazla {num} seviye|Jusqu’à {num} niveaux|Do {num} poziomów|Tot {num} niveaus|최대 {num}레벨|最多 {num} 级
Höhere Entwicklung|Advancement|Üst gelişim|Évolution supérieure|Wyższy rozwój|Verdere ontwikkeling|상위 성장|进阶
Dieser Begleiter hat schon alle Sterne.|This companion already has all stars.|Bu yoldaşın tüm yıldızları var.|Ce compagnon a déjà toutes ses étoiles.|Ten towarzysz ma już wszystkie gwiazdki.|Deze metgezel heeft al alle sterren.|이 동료는 이미 모든 별을 가지고 있습니다.|这只伙伴已满星。
Nächstes Teil:|Next part:|Sonraki parça:|Partie suivante :|Następna część:|Volgend deel:|다음 부분:|下一部分：
Stern-Teil vergeben|Award star part|Yıldız parçası ver|Attribuer une partie d’étoile|Przyznaj część gwiazdki|Sterdeel toekennen|별 조각 부여|授予星级部分
Stern {num} und {num2} gibt es ab Stall-Stufe {num3}.|Stars {num} and {num2} need stable level {num3}.|{num}. ve {num2}. yıldız için ahır seviyesi {num3} gerekir.|Les étoiles {num} et {num2} demandent le niveau {num3} de l’étable.|Gwiazdki {num} i {num2} wymagają poziomu {num3} stajni.|Ster {num} en {num2} zijn er vanaf stalniveau {num3}.|별 {num}, {num2}은 축사 {num3}레벨이 필요합니다.|第 {num}、{num2} 颗星需要兽栏 {num3} 级。
Stern vergeben|Award star|Yıldız ver|Attribuer l’étoile|Przyznaj gwiazdkę|Ster toekennen|별 부여|授予星级
Fell|Coat|Post|Pelage|Futro|Vacht|털|毛色
Stärkt:|Improves:|Güçlendirir:|Renforce :|Wzmacnia:|Versterkt:|강화:|强化：
Bei Verbesserung {num} und {num2} kommt ein Bonuswert dazu:|Improvement {num} and {num2} add a bonus value:|{num}. ve {num2}. geliştirmede bonus değer eklenir:|Les améliorations {num} et {num2} ajoutent un bonus :|Ulepszenia {num} i {num2} dodają premię:|Verbetering {num} en {num2} geven een bonuswaarde:|강화 {num}, {num2}에서 추가 능력치:|强化至 {num} 和 {num2} 时附加属性：
Ab Violett gibt es einen zufälligen Zusatzwert.|From purple on there is a random extra value.|Mordan itibaren rastgele ek değer gelir.|Dès le violet, une valeur supplémentaire aléatoire s’ajoute.|Od fioletowego dochodzi losowa dodatkowa wartość.|Vanaf paars is er een willekeurige extra waarde.|보라색부터 무작위 추가 능력치가 붙습니다.|紫色起附带随机额外属性。
Besser geht es nicht: Dieses Teil ist schon rot.|It does not get better: this piece is already red.|Daha iyisi yok: bu parça zaten kırmızı.|Impossible de faire mieux : cette pièce est déjà rouge.|Lepiej się nie da: ta część jest już czerwona.|Beter kan niet: dit stuk is al rood.|더 이상 올릴 수 없습니다: 이미 빨강입니다.|已是最高：此部件已为红色。
Ausrüstung gibt es ab Stall-Stufe {num}.|Gear is available from stable level {num}.|Ekipman {num}. ahır seviyesinden itibaren var.|L’équipement est disponible dès le niveau {num} de l’étable.|Ekwipunek jest dostępny od poziomu {num} stajni.|Uitrusting is er vanaf stalniveau {num}.|장비는 축사 {num}레벨부터 가능합니다.|兽栏 {num} 级起可用装备。
Die nächste Farbe braucht eine höhere Stall-Stufe.|The next colour needs a higher stable level.|Sonraki renk için daha yüksek ahır seviyesi gerekir.|La couleur suivante demande un niveau d’étable plus élevé.|Następny kolor wymaga wyższego poziomu stajni.|De volgende kleur vraagt een hoger stalniveau.|다음 색상은 더 높은 축사 레벨이 필요합니다.|下一个颜色需要更高的兽栏等级。
Aufwerten|Upgrade|Yükselt|Améliorer|Podnieś|Opwaarderen|승급|升阶
Herstellen|Craft|Üret|Fabriquer|Wytwórz|Maken|제작|制作
Verbessern|Improve|Geliştir|Perfectionner|Ulepsz|Verbeteren|강화|强化
Verbessern geht ab Stall-Stufe {num}.|Improving is possible from stable level {num}.|Geliştirme {num}. ahır seviyesinden itibaren mümkün.|Le perfectionnement est possible dès le niveau {num} de l’étable.|Ulepszanie jest możliwe od poziomu {num} stajni.|Verbeteren kan vanaf stalniveau {num}.|강화는 축사 {num}레벨부터 가능합니다.|兽栏 {num} 级起可强化。
Werte dieses Teil zuerst zur nächsten Farbe auf.|First upgrade this piece to the next colour.|Önce bu parçayı sonraki renge yükselt.|Améliore d’abord cette pièce à la couleur suivante.|Najpierw podnieś tę część do następnego koloru.|Waardeer dit stuk eerst op naar de volgende kleur.|먼저 다음 색상으로 승급하세요.|请先将此部件升到下一个颜色。
Zusatzwert:|Extra value:|Ek değer:|Valeur supplémentaire :|Dodatkowa wartość:|Extra waarde:|추가 능력치:|额外属性：
Zusatzwert neu würfeln|Reroll extra value|Ek değeri yenile|Relancer la valeur|Losuj wartość ponownie|Extra waarde opnieuw rollen|추가 능력치 다시 뽑기|重置额外属性
„Zeig mir einen Schein, und ich sehe, wer dir folgen will.“|“Show me a ticket and I will see who wants to follow you.”|“Bana bir bilet göster, seni kim izlemek istiyor bakayım.”|« Montre-moi un ticket, et je verrai qui veut te suivre. »|„Pokaż mi bilet, a zobaczę, kto chce iść za tobą.”|“Laat me een biljet zien, dan kijk ik wie je wil volgen.”|“모집권을 보여 주면 누가 널 따를지 알아보마.”|“给我一张招募券，我看看谁愿意跟随你。”
+{num} Fragmente|+{num} fragments|+{num} parça|+{num} fragments|Fragmenty: +{num}|+{num} fragmenten|조각 +{num}|碎片 +{num}
Neu!|New!|Yeni!|Nouveau !|Nowość!|Nieuw!|신규!|新！
{num} × rekrutieren|Recruit {num} ×|{num} × topla|Recruter {num} ×|Rekrutuj {num} ×|{num} × werven|{num}회 모집|招募 {num} 次
Spätestens in {num} Versuchen kommt ein legendärer Begleiter.|A legendary companion comes within {num} tries at the latest.|En geç {num} denemede efsanevi bir yoldaş gelir.|Un compagnon légendaire arrive au plus tard dans {num} essais.|Legendarny towarzysz pojawi się najpóźniej po {num} próbach.|Uiterlijk na {num} pogingen komt er een legendarische metgezel.|늦어도 {num}회 안에 전설 동료가 나옵니다.|最多再招募 {num} 次必得传说伙伴。
Chancen je Versuch|Odds per try|Deneme başına olasılık|Chances par essai|Szanse na próbę|Kansen per poging|회당 확률|每次概率
Hast du einen Begleiter schon, bekommst du Fragmente für ihn. Hat er alle Sterne, sind es allgemeine Fragmente.|If you already have a companion, you get fragments for it. If it has all stars, you get universal fragments.|Yoldaş zaten sendeyse onun parçalarını alırsın. Tüm yıldızları varsa genel parçalar gelir.|Si tu as déjà un compagnon, tu reçois ses fragments. S’il a toutes ses étoiles, ce sont des fragments universels.|Jeśli masz już towarzysza, dostajesz jego fragmenty. Gdy ma wszystkie gwiazdki, są to fragmenty uniwersalne.|Heb je een metgezel al, dan krijg je fragmenten voor hem. Heeft hij alle sterren, dan zijn het algemene fragmenten.|이미 있는 동료라면 그 동료의 조각을 받습니다. 별이 모두 찼다면 공용 조각을 받습니다.|已拥有的伙伴会转为其碎片。若已满星，则获得通用碎片。
+{num} allgemeine Fragmente|+{num} universal fragments|+{num} genel parça|+{num} fragments universels|Fragmenty uniwersalne: +{num}|+{num} algemene fragmenten|공용 조각 +{num}|通用碎片 +{num}
Fragmente tauschen|Exchange fragments|Parça takası|Échanger des fragments|Wymiana fragmentów|Fragmenten ruilen|조각 교환|兑换碎片
Tauschen|Exchange|Takas et|Échanger|Wymień|Ruilen|교환|兑换
{num} allgemeine Fragmente gegen {num2} Trainingsmaterial.|{num} universal fragments for {num2} training gear.|{num} genel parça karşılığında {num2} eğitim malzemesi.|{num} fragments universels contre {num2} × matériel d’entraînement.|{num} fragmentów uniwersalnych za {num2} szt. sprzętu treningowego.|{num} algemene fragmenten voor {num2} trainingsmateriaal.|공용 조각 {num}개를 훈련 재료 {num2}개로 교환합니다.|{num} 个通用碎片兑换 {num2} 个训练材料。
Boss-Rallyes zählen {num}-mal am Tag, wenn du mindestens {num2} Soldaten mitschickst.|Boss rallies count {num} times a day if you send at least {num2} soldiers.|Boss rallileri, en az {num2} asker gönderirsen günde {num} kez sayılır.|Les rallyes de boss comptent {num} fois par jour si tu envoies au moins {num2} soldats.|Rajdy na bossów liczą się {num} razy dziennie, jeśli wyślesz co najmniej {num2} żołnierzy.|Boss-rally’s tellen {num} keer per dag als je minstens {num2} soldaten meestuurt.|병사를 {num2}명 이상 보내면 보스 랠리는 하루 {num}회까지 인정됩니다.|派出至少 {num2} 名士兵时，首领集结每天计 {num} 次。
Tagesration|Daily ration|Günlük tayın|Ration du jour|Racja dzienna|Dagrantsoen|일일 배급|每日口粮
Heute schon geholt|Already claimed today|Bugün alındı|Déjà prise aujourd’hui|Dziś już odebrano|Vandaag al opgehaald|오늘 수령 완료|今日已领取
Erhalten:|Received:|Alınan:|Reçu :|Otrzymano:|Ontvangen:|획득:|获得：
Beute aus Boss-Rallyes|Loot from boss rallies|Patron rallisi ganimeti|Butin des ralliements contre les boss|Łupy z rajdów na bossów|Buit van baasrally’s|보스 집결 전리품|首领集结战利品
Woher kommt der Nachschub?|Where do supplies come from?|Malzemeler nereden gelir?|D’où vient le ravitaillement ?|Skąd brać zapasy?|Waar komt de voorraad vandaan?|보급은 어디서 얻나요?|补给从哪里来？
Scheine: Tagesration, Wochenziele, Dodo-Jagd, Weltboss. Futter und Leder: gewonnene Jagden. Steine: Sammelstellen. Essenz: Glutregen, Weltboss, Boss-Rallyes. Fragmente: Wochenziele, Dodo-Jagd, Weltboss.|Tickets: daily ration, weekly goals, dodo hunt, world boss. Food and leather: won hunts. Stones: gathering sites. Essence: ember rain, world boss, boss rallies. Fragments: weekly goals, dodo hunt, world boss.|Biletler: günlük tayın, haftalık hedefler, dodo avı, dünya patronu. Yem ve deri: kazanılan avlar. Taşlar: toplama noktaları. Öz: kor yağmuru, dünya patronu, patron rallileri. Parçalar: haftalık hedefler, dodo avı, dünya patronu.|Tickets : ration du jour, objectifs hebdomadaires, chasse au dodo, boss mondial. Nourriture et cuir : chasses gagnées. Pierres : sites de collecte. Essence : pluie de braises, boss mondial, ralliements contre les boss. Fragments : objectifs hebdomadaires, chasse au dodo, boss mondial.|Bilety: racja dzienna, cele tygodniowe, polowanie na dodo, boss świata. Karma i skóra: wygrane polowania. Kamienie: miejsca zbioru. Esencja: deszcz żaru, boss świata, rajdy na bossów. Fragmenty: cele tygodniowe, polowanie na dodo, boss świata.|Biljetten: dagrantsoen, weekdoelen, dodojacht, wereldbaas. Voer en leer: gewonnen jachten. Stenen: verzamelplekken. Essentie: gloedregen, wereldbaas, baasrally’s. Fragmenten: weekdoelen, dodojacht, wereldbaas.|모집권: 일일 배급, 주간 목표, 도도 사냥, 월드 보스. 먹이와 가죽: 승리한 사냥. 돌: 채집지. 정수: 불씨 비, 월드 보스, 보스 집결. 조각: 주간 목표, 도도 사냥, 월드 보스.|招募券：每日口粮、每周目标、渡渡鸟狩猎、世界首领。饲料和皮革：狩猎胜利。石头：采集点。精华：余烬雨、世界首领、首领集结。碎片：每周目标、渡渡鸟狩猎、世界首领。
Der Stallmeister wirbt hier Begleiter an, trainiert sie und rüstet sie aus. Der gewählte Begleiter wirkt auf alle deine Märsche und verteidigt dein Dorf mit.|The stable master recruits, trains and equips your companions here. The chosen companion helps all your marches and defends your village.|Ahır ustası burada yoldaşları toplar, eğitir ve donatır. Seçilen yoldaş tüm yürüyüşlerine etki eder ve köyünü savunur.|Le maître d’étable recrute, entraîne et équipe ici tes compagnons. Le compagnon choisi aide toutes tes marches et défend ton village.|Stajenny rekrutuje tu towarzyszy, trenuje ich i wyposaża. Wybrany towarzysz działa na wszystkie marsze i broni twojej wioski.|De stalmeester werft, traint en rust hier je metgezellen uit. De gekozen metgezel helpt bij al je marsen en verdedigt je dorp.|축사지기가 동료를 모집하고 훈련하고 장비를 갖춰 줍니다. 선택한 동료는 모든 행군에 효과를 주고 마을을 함께 지킵니다.|兽栏管理员在此招募、训练并装备伙伴。选定的伙伴会加成所有行军，并协助守卫村庄。
Bitte einen Moment warten.|Please wait a moment.|Lütfen biraz bekle.|Patiente un instant.|Poczekaj chwilę.|Even geduld.|잠시만 기다려 주세요.|请稍候。
Baue zuerst den Stall.|Build the stable first.|Önce ahırı inşa et.|Construis d’abord l’étable.|Najpierw zbuduj stajnię.|Bouw eerst de stal.|먼저 축사를 지으세요.|请先建造兽栏。
Beim Stallmeister wartet gerade nichts.|Nothing is waiting at the stable master.|Ahır ustasında bekleyen bir şey yok.|Rien ne t’attend chez le maître d’étable.|U stajennego nic nie czeka.|Er ligt niets klaar bij de stalmeester.|축사지기에게 받을 것이 없습니다.|兽栏管理员那里没有可领取的物品。
Diesen Begleiter hast du nicht.|You do not have this companion.|Bu yoldaş sende yok.|Tu n’as pas ce compagnon.|Nie masz tego towarzysza.|Je hebt deze metgezel niet.|보유하지 않은 동료입니다.|你没有这只伙伴。
Diesen Begleiter hast du schon.|You already have this companion.|Bu yoldaş zaten sende.|Tu as déjà ce compagnon.|Masz już tego towarzysza.|Je hebt deze metgezel al.|이미 보유한 동료입니다.|你已拥有这只伙伴。
Diesen Begleiter gibt es nicht.|This companion does not exist.|Böyle bir yoldaş yok.|Ce compagnon n’existe pas.|Taki towarzysz nie istnieje.|Deze metgezel bestaat niet.|존재하지 않는 동료입니다.|不存在这只伙伴。
Die Spezialfähigkeit ruht noch.|The special skill is still resting.|Özel yetenek hâlâ dinleniyor.|La compétence spéciale est encore au repos.|Umiejętność specjalna jeszcze odpoczywa.|De speciale vaardigheid rust nog.|특수 능력이 아직 휴식 중입니다.|特殊技能仍在休息。
Die Tagesration hast du heute schon geholt.|You already claimed today’s ration.|Bugünün tayınını zaten aldın.|Tu as déjà pris la ration du jour.|Dzisiejszą rację już odebrano.|Je hebt het dagrantsoen vandaag al opgehaald.|오늘의 배급을 이미 받았습니다.|你今天已领取口粮。
Nicht genug Rekrutierungsscheine.|Not enough recruiting tickets.|Yeterli toplama bileti yok.|Pas assez de tickets de recrutement.|Za mało biletów rekrutacyjnych.|Niet genoeg wervingsbiljetten.|모집권이 부족합니다.|招募券不足。
Nicht genug Begleiterfragmente.|Not enough companion fragments.|Yeterli yoldaş parçası yok.|Pas assez de fragments de compagnon.|Za mało fragmentów towarzysza.|Niet genoeg metgezelfragmenten.|동료 조각이 부족합니다.|伙伴碎片不足。
Nicht genug Futter oder Trainingsmaterial.|Not enough food or training gear.|Yeterli yem veya eğitim malzemesi yok.|Pas assez de nourriture ou de matériel d’entraînement.|Za mało karmy lub sprzętu treningowego.|Niet genoeg voer of trainingsmateriaal.|먹이 또는 훈련 재료가 부족합니다.|饲料或训练材料不足。
Nicht genug Material.|Not enough material.|Yeterli malzeme yok.|Pas assez de matériaux.|Za mało materiałów.|Niet genoeg materiaal.|재료가 부족합니다.|材料不足。
Dafür muss der Stall eine höhere Stufe haben.|The stable needs a higher level for that.|Bunun için ahır daha yüksek seviyede olmalı.|L’étable doit être d’un niveau plus élevé.|Do tego stajnia musi mieć wyższy poziom.|Daarvoor moet de stal een hoger niveau hebben.|축사 레벨이 더 높아야 합니다.|需要更高的兽栏等级。
Dieses Fell ist noch nicht freigeschaltet.|This coat is not unlocked yet.|Bu postun kilidi henüz açılmadı.|Ce pelage n’est pas encore débloqué.|To futro nie jest jeszcze odblokowane.|Deze vacht is nog niet ontgrendeld.|아직 해제되지 않은 털입니다.|此毛色尚未解锁。
Diesen Ausrüstungsplatz gibt es nicht.|This gear slot does not exist.|Böyle bir ekipman yuvası yok.|Cet emplacement n’existe pas.|Takie miejsce na ekwipunek nie istnieje.|Deze uitrustingsplek bestaat niet.|존재하지 않는 장비 칸입니다.|不存在这个装备栏位。
Einen Zusatzwert gibt es erst ab Violett.|An extra value exists only from purple on.|Ek değer ancak mordan itibaren var.|La valeur supplémentaire n’existe qu’à partir du violet.|Dodatkowa wartość jest dopiero od fioletowego.|Een extra waarde is er pas vanaf paars.|추가 능력치는 보라색부터 있습니다.|紫色起才有额外属性。
Stelle dieses Teil zuerst her.|Craft this piece first.|Önce bu parçayı üret.|Fabrique d’abord cette pièce.|Najpierw wytwórz tę część.|Maak dit stuk eerst.|먼저 이 부위를 제작하세요.|请先制作此部件。
`;

export const STABLE_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
