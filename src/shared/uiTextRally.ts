/**
 * Berichte zur Rückkehr aus einer Rallye und die Namen der Bosse.
 * Je Zeile: de|en|tr|fr|pl|nl|ko|zh. {num} steht für Zahlen, {name} für das Ziel.
 */
const ROWS = `
Rallye gegen „{name}“ gewonnen|Rally against “{name}” won|“{name}” akını kazanıldı|Ralliement contre « {name} » gagné|Rajd na „{name}” wygrany|Rally tegen ‘{name}’ gewonnen|‘{name}’ 집결 승리|对“{name}”的集结获胜
Rallye gegen „{name}“ verloren|Rally against “{name}” lost|“{name}” akını kaybedildi|Ralliement contre « {name} » perdu|Rajd na „{name}” przegrany|Rally tegen ‘{name}’ verloren|‘{name}’ 집결 패배|对“{name}”的集结失败
Rallye gegen „{name}“: kein Kampf|Rally against “{name}”: no battle|“{name}” akını: savaş olmadı|Ralliement contre « {name} » : pas de combat|Rajd na „{name}”: bez walki|Rally tegen ‘{name}’: geen gevecht|‘{name}’ 집결: 전투 없음|对“{name}”的集结：没有交战
Verstärkung für „{name}“ ist da|Reinforcements for “{name}” have arrived|“{name}” için takviye ulaştı|Renforts arrivés : « {name} »|Wsparcie dotarło: „{name}”|Versterking voor ‘{name}’ is er|‘{name}’ 지원군 도착|“{name}”的增援已抵达
Dodo-Rallye beendet|Dodo rally finished|Dodo akını bitti|Ralliement de dodo terminé|Rajd na dodo zakończony|Dodorally afgelopen|도도 집결 종료|渡渡鸟集结已结束
Deine Truppen sind wieder zu Hause.|Your troops are back home.|Birliklerin eve döndü.|Tes troupes sont rentrées.|Twoje wojska wróciły do domu.|Je troepen zijn weer thuis.|부대가 귀환했습니다.|你的部队已经回家。
Deine Truppen sind mit der Beute wieder zu Hause.|Your troops are back home with the loot.|Birliklerin ganimetle eve döndü.|Tes troupes sont rentrées avec le butin.|Twoje wojska wróciły do domu z łupem.|Je troepen zijn weer thuis met de buit.|부대가 전리품을 가지고 귀환했습니다.|你的部队带着战利品回家了。
Dein Trupp bleibt als Besatzung dort.|Your squad stays there as the garrison.|Ekibin orada garnizon olarak kalıyor.|Ta troupe y reste en garnison.|Twój oddział zostaje tam jako załoga.|Je groep blijft daar als bezetting.|부대가 그곳에 주둔합니다.|你的部队留在那里驻守。
Eure Rallye hat „{name}“ verstärkt. Wer in der Besatzung keinen Platz mehr hatte, ist wieder zu Hause.|Your rally has reinforced “{name}”. Anyone who no longer fit into the garrison is back home.|Akınınız “{name}” garnizonunu güçlendirdi. Garnizona sığmayanlar eve döndü.|Votre ralliement a renforcé « {name} ». Ceux qui n’avaient plus de place dans la garnison sont rentrés.|Wasz rajd wzmocnił „{name}”. Kto nie zmieścił się w załodze, wrócił do domu.|Jullie rally heeft ‘{name}’ versterkt. Wie niet meer in de bezetting paste, is weer thuis.|집결 부대가 ‘{name}’ 주둔군을 보강했습니다. 자리가 없던 병력은 귀환했습니다.|你们的集结增援了“{name}”。驻军容纳不下的部队已经回家。
Dein Trupp kam erst nach der Sammelzeit beim Starter an und ist wieder zu Hause.|Your squad only reached the rally leader after the gathering time and is back home.|Ekibin akını başlatana toplanma süresinden sonra ulaştı ve eve döndü.|Ta troupe est arrivée chez le chef du ralliement après le temps de rassemblement et est rentrée.|Twój oddział dotarł do przywódcy po czasie zbiórki i wrócił do domu.|Je groep kwam pas na de verzameltijd bij de starter aan en is weer thuis.|부대가 집결 시간이 지난 뒤 집결 시작자에게 도착하여 귀환했습니다.|你的部队在集结时间结束后才到达发起者处，现已回家。
Außer dem Starter war niemand rechtzeitig da, deshalb ist die Rallye abgesagt.|Nobody except the leader was there in time, so the rally was cancelled.|Başlatan dışında kimse zamanında gelmedi, bu yüzden akın iptal edildi.|Personne d’autre que le chef n’était là à temps, le ralliement a donc été annulé.|Poza przywódcą nikt nie dotarł na czas, dlatego rajd odwołano.|Behalve de starter was er niemand op tijd, daarom is de rally afgelast.|시작자 외에는 제시간에 도착한 사람이 없어 집결가 취소되었습니다.|除发起者外无人及时到达，因此集结已取消。
Der Boss war bei eurer Ankunft schon besiegt.|The boss had already been defeated when you arrived.|Siz vardığınızda boss çoktan yenilmişti.|Le boss était déjà vaincu à votre arrivée.|Boss był już pokonany, gdy dotarliście.|De boss was al verslagen toen jullie aankwamen.|도착했을 때 보스는 이미 처치된 상태였습니다.|你们到达时首领已被击败。
Der Kampf war schon vorbei, als eure Rallye ankam.|The battle was already over when your rally arrived.|Akınınız vardığında savaş çoktan bitmişti.|Le combat était déjà terminé à l’arrivée de votre ralliement.|Walka już się skończyła, gdy dotarł wasz rajd.|Het gevecht was al voorbij toen jullie rally aankwam.|집결 부대가 도착했을 때 전투는 이미 끝났습니다.|你们的集结到达时战斗已经结束。
Dein Trupp hat {num} Schaden gemacht. Die Belohnung kommt, sobald die Dodo-Jagd vorbei ist.|Your squad dealt {num} damage. The reward comes once the dodo hunt is over.|Ekibin {num} hasar verdi. Ödül, dodo avı bitince gelir.|Ta troupe a infligé {num} dégâts. La récompense arrivera dès la fin de la chasse aux dodos.|Twój oddział zadał {num} obrażeń. Nagroda przyjdzie po zakończeniu polowania na dodo.|Je groep deed {num} schade. De beloning komt zodra de dodojacht voorbij is.|부대가 {num}의 피해를 입혔습니다. 보상은 도도 사냥이 끝나면 지급됩니다.|你的部队造成了{num}点伤害。渡渡鸟狩猎结束后发放奖励。
Dein Anteil an der Kampfkraft|Your share of the power|Güçteki payın|Ta part de la puissance|Twój udział w mocy|Jouw aandeel in de kracht|내 전투력 비중|你的战力占比
Entsandte Soldaten|Soldiers sent|Gönderilen askerler|Soldats envoyés|Wysłani żołnierze|Gestuurde soldaten|파견한 병사|派出的士兵
Verletzt im Krankenzelt|Wounded in the infirmary|Revirdeki yaralılar|Blessés à l’infirmerie|Ranni w lazarecie|Gewond in de ziekentent|치료소의 부상자|医疗帐篷中的伤员
Gefallen|Fallen|Ölenler|Tombés|Polegli|Gesneuveld|전사|阵亡
Verluste:|Losses:|Kayıp:|Pertes :|Straty:|Verliezen:|손실:|损失：
Einheit|Unit|Birlik|Unité|Jednostka|Eenheid|부대|部队
Besatzung verstärkt|Garrison reinforced|Garnizon güçlendirildi|Garnison renforcée|Załoga wzmocniona|Bezetting versterkt|주둔군 보강|驻军已增援
Helden-Erfahrung|Hero experience|Kahraman deneyimi|Expérience des héros|Doświadczenie bohaterów|Heldenervaring|영웅 경험치|英雄经验
Alpha-Raptor-Rudel|Alpha raptor pack|Alfa raptor sürüsü|Meute de raptors alpha|Wataha alfa raptorów|Alfaraptorroedel|알파 랩터 무리|阿尔法迅猛龙群
Obsidian-Stegosaurus|Obsidian stegosaurus|Obsidyen stegosaurus|Stégosaure d’obsidienne|Obsydianowy stegozaur|Obsidiaan-stegosaurus|흑요석 스테고사우루스|黑曜石剑龙
Magma-Ankylosaurus|Magma ankylosaurus|Magma ankylosaurusu|Ankylosaure de magma|Magmowy ankylozaur|Magma-ankylosaurus|마그마 안킬로사우루스|熔岩甲龙
Caldera-Spinosaurus|Caldera spinosaurus|Kaldera spinosaurusu|Spinosaure de la caldeira|Spinozaur z kaldery|Caldera-spinosaurus|칼데라 스피노사우루스|火山口棘龙
Urzeit-Titan Tyrannosaurus|Primeval titan tyrannosaurus|İlkel titan tyrannosaurus|Titan primitif tyrannosaure|Pradawny tytan tyranozaur|Oertitaan tyrannosaurus|태고의 타이탄 티라노사우루스|远古泰坦霸王龙
Dino-Boss (Einzelkoloss)|Dino boss (lone giant)|Dino patronu (tek dev)|Boss dinosaure (colosse solitaire)|Boss dinozaur (samotny kolos)|Dinobaas (enkele kolos)|공룡 보스 (단독 거수)|恐龙首领（单体巨兽）
Urzeit-Titan (Endgame-Apex)|Primeval titan (apex predator)|İlkel titan (zirve avcısı)|Titan primitif (superprédateur)|Pradawny tytan (drapieżnik szczytowy)|Oertitaan (toproofdier)|태고의 타이탄 (최상위 포식자)|远古泰坦（顶级掠食者）
Saurier-Brutnest (Schwarmziel)|Dinosaur brood nest (swarm target)|Dinozor kuluçka yuvası (sürü hedefi)|Nid de dinosaures (cible en meute)|Lęgowisko dinozaurów (cel: stado)|Dinobroednest (zwermdoel)|공룡 둥지 (무리 목표)|恐龙孵化巢（群体目标）
Optimaler Konter|Best counter|En iyi karşılık|Contre idéal|Najlepsza kontra|Beste counter|최적 상성|最佳克制
Stark geeignet|Well suited|Çok uygun|Très adapté|Bardzo dobre|Zeer geschikt|매우 적합|非常合适
Unterstützung|Support|Destek|Soutien|Wsparcie|Ondersteuning|지원|支援
Solider Kampfeinsatz|Solid in battle|Savaşta sağlam|Solide au combat|Solidne w walce|Degelijk in het gevecht|무난한 전투력|作战稳健
Spezifischer Klassen-Konter gegen dieses Weltkarten-Ziel (+{num}% Konter)|Class counter against this map target (+{num}% counter)|Bu harita hedefine karşı sınıf avantajı (+%{num} karşı)|Contre de classe face à cette cible de la carte (+{num} % contre)|Kontra klasowa przeciw temu celowi na mapie (+{num}% kontry)|Klassencounter tegen dit doel op de kaart (+{num}% counter)|이 월드맵 목표에 맞는 병종 상성 (상성 +{num}%)|针对此地图目标的兵种克制（克制+{num}%）
Steinschleuderer durchschlagen Magma-Gelenke statt am Panzer abzuprallen (+{num}% Konter)|Slingers smash the magma joints instead of bouncing off the armour (+{num}% counter)|Sapancılar zırhtan sekmek yerine magma eklemlerini deler (+%{num} karşı)|Les frondeurs percent les jointures de magma au lieu de ricocher sur la carapace (+{num} % contre)|Procarze przebijają magmowe stawy, zamiast odbijać się od pancerza (+{num}% kontry)|Slingeraars doorboren de magmagewrichten in plaats van af te ketsen op het pantser (+{num}% counter)|투석병은 갑옷에 튕기지 않고 마그마 관절을 꿰뚫습니다 (상성 +{num}%)|投石兵直击岩浆关节，不会被甲壳弹开（克制+{num}%）
Unverzichtbarer Schildwall gegen Zermalmungs-Angriffe|Vital shield wall against crushing attacks|Ezici saldırılara karşı vazgeçilmez kalkan duvarı|Mur de boucliers indispensable contre les attaques écrasantes|Niezbędny mur tarcz przeciw miażdżącym atakom|Onmisbare schildmuur tegen verpletterende aanvallen|짓밟는 공격을 막는 필수 방패벽|抵御碾压攻击不可或缺的盾墙
KK|power|güç|PC|moc|kracht|전투력|战力
KK: {num}|Power: {num}|Güç: {num}|PC : {num}|Moc: {num}|Kracht: {num}|전투력: {num}|战力：{num}
Allianz-Rally gegen {name} gestartet ({num} Truppen).|Alliance rally against {name} started ({num} troops).|{name} için ittifak seferi başladı ({num} asker).|Ralliement contre {name} lancé ({num} soldats).|Rozpoczęto rajd na {name} (żołnierze: {num}).|Alliantierally tegen {name} gestart ({num} troepen).|{name} 집결 공격을 시작했습니다 (병력 {num}).|对{name}的集结已发起（{num}名士兵）。
Truppen & Beute aus „{name}“ sind eingebucht.|Troops & loot from “{name}” have been added.|“{name}” seferindeki askerler ve ganimet eklendi.|Troupes et butin de « {name} » enregistrés.|Wojska i łup z „{name}” zostały doliczone.|Troepen & buit uit “{name}” zijn bijgeschreven.|“{name}”의 병력과 전리품이 반영되었습니다.|“{name}”的部队与战利品已入账。
Truppenbindung fehlgeschlagen.|The troops could not be assigned.|Askerler atanamadı.|Impossible d’engager les troupes.|Nie udało się przydzielić wojsk.|Troepen konden niet worden ingezet.|병력을 배정하지 못했습니다.|部队派遣失败。
Rallyes der Allianz|Alliance rallies|İttifak akınları|Ralliements de l’alliance|Rajdy sojuszu|Alliantierally’s|동맹 집결|联盟集结
Gerade sammelt keine Rallye.|No rally is gathering right now.|Şu anda toplanan akın yok.|Aucun ralliement n’est en cours de rassemblement.|Żaden rajd się teraz nie zbiera.|Er verzamelt nu geen rally.|지금 모집 중인 집결이 없습니다.|目前没有正在集合的集结。
Starter:|Leader:|Başlatan:|Chef :|Przywódca:|Leider:|집결장:|发起者：
Teilnehmer|Participants|Katılımcılar|Participants|Uczestnicy|Deelnemers|참가자|参与者
Dein Weg zum Starter|Your way to the leader|Başlatana yolun|Ton trajet jusqu’au chef|Twoja droga do przywódcy|Jouw weg naar de leider|집결장까지 이동 시간|你前往发起者的路程
Du würdest erst nach der Sammelzeit ankommen.|You would only arrive after the gathering time.|Ancak toplanma süresinden sonra varırsın.|Tu arriverais après le temps de rassemblement.|Dotrzesz dopiero po czasie zbiórki.|Je zou pas na de verzameltijd aankomen.|모집 시간이 끝난 뒤에야 도착합니다.|你会在集合时间结束后才到达。
Kommt zu spät|Too late|Geç kalıyor|En retard|Spóźni się|Te laat|늦음|迟到
Unterwegs|On the way|Yolda|En route|W drodze|Onderweg|이동 중|途中
Angekommen|Arrived|Ulaştı|Arrivé|Na miejscu|Aangekomen|도착|已到达
Einklappen|Collapse|Kapat|Replier|Zwiń|Inklappen|접기|收起
Du bist dabei|You’re in|Katıldın|Tu participes|Bierzesz udział|Je doet mee|참가 중|你已加入
Rallye ist voll|Rally is full|Akın dolu|Ralliement complet|Rajd jest pełny|Rally is vol|집결 정원 초과|集结已满
Beitreten|Join|Katıl|Rejoindre|Dołącz|Meedoen|참가|加入
Autobeitritt|Auto-join|Otomatik katılım|Participation automatique|Automatyczne dołączanie|Automatisch meedoen|자동 참가|自动加入
Automatisch dabei|Joined automatically|Otomatik katıldın|Inscrit automatiquement|Dołączono automatycznie|Automatisch erbij|자동 참가됨|已自动加入
Läuft noch|Active for|Kalan süre|Actif encore|Aktywne jeszcze|Actief nog|남은 시간|剩余时间
Ausgeschaltet|Off|Kapalı|Désactivé|Wyłączone|Uitgeschakeld|꺼짐|已关闭
Ausschalten|Turn off|Kapat|Désactiver|Wyłącz|Uitschakelen|끄기|关闭
Für 8 Stunden einschalten|Turn on for 8 hours|8 saatliğine aç|Activer pour 8 heures|Włącz na 8 godzin|8 uur inschakelen|8시간 동안 켜기|开启 8 小时
Neu für 8 Stunden|Renew for 8 hours|8 saat yenile|Relancer 8 heures|Odnów na 8 godzin|Opnieuw 8 uur|8시간 다시 시작|重新开启 8 小时
Deine Trupps gehen von allein zu Rallyes deiner Allianz, auch wenn das Spiel geschlossen ist. Wer selbst beitreten will, hat 20 Sekunden Vorsprung.|Your squads join your alliance’s rallies on their own, even when the game is closed. Members who join by hand get a 20-second head start.|Birliklerin, oyun kapalıyken bile ittifakının akınlarına kendiliğinden katılır. Kendisi katılmak isteyenler 20 saniye önceliklidir.|Tes troupes rejoignent seules les ralliements de ton alliance, même quand le jeu est fermé. Ceux qui veulent rejoindre eux-mêmes ont 20 secondes d’avance.|Twoje oddziały same dołączają do rajdów sojuszu, nawet gdy gra jest zamknięta. Kto chce dołączyć ręcznie, ma 20 sekund przewagi.|Je troepen doen vanzelf mee met rally’s van je alliantie, ook als het spel dicht is. Wie zelf wil meedoen, krijgt 20 seconden voorsprong.|게임을 꺼도 부대가 동맹 집결에 자동으로 참가합니다. 직접 참가하려는 동맹원에게는 20초의 우선 시간이 있습니다.|即使关闭游戏，你的部队也会自动加入联盟的集结。想手动加入的成员有 20 秒的优先时间。
Welche Rallyes?|Which rallies?|Hangi akınlar?|Quels ralliements ?|Które rajdy?|Welke rally’s?|어떤 집결에 참가할까요?|加入哪些集结？
Boss-Dinos|Boss dinos|Patron dinolar|Dinos boss|Dinozaury-bossowie|Baasdino’s|보스 공룡|首领恐龙
Nur wenn die Rallye stark genug ist. Auch bei einem Sieg gibt es Verwundete und Gefallene.|Only if the rally is strong enough. Even a victory costs wounded and fallen soldiers.|Yalnızca akın yeterince güçlüyse. Zaferde bile yaralı ve ölü olur.|Seulement si le ralliement est assez fort. Même une victoire fait des blessés et des morts.|Tylko gdy rajd jest dość silny. Nawet zwycięstwo oznacza rannych i poległych.|Alleen als de rally sterk genoeg is. Ook bij een zege zijn er gewonden en gesneuvelden.|집결이 충분히 강할 때만 참가합니다. 승리해도 부상자와 전사자가 생깁니다.|仅在集结足够强时加入。即使获胜也会有伤兵和阵亡。
Hier wird höchstens jemand verwundet.|Soldiers can only be wounded here.|Burada askerler en fazla yaralanır.|Ici, les soldats sont tout au plus blessés.|Tutaj żołnierze mogą co najwyżej zostać ranni.|Hier raken soldaten hooguit gewond.|이곳에서는 부상만 입습니다.|这里士兵最多只会受伤。
Nie automatisch: Vulkan, Dinonester und Dino-Höhlen.|Never automatic: volcano, dino nests and dino caves.|Asla otomatik değil: yanardağ, dino yuvaları ve dino mağaraları.|Jamais automatique : volcan, nids de dinos et grottes de dinos.|Nigdy automatycznie: wulkan, gniazda i jaskinie dinozaurów.|Nooit automatisch: vulkaan, dinonesten en dinogrotten.|자동 참가 제외: 화산, 공룡 둥지, 공룡 동굴.|绝不自动加入：火山、恐龙巢穴和恐龙洞穴。
Trupps gleichzeitig|Squads at the same time|Aynı anda birlik|Troupes en même temps|Oddziały jednocześnie|Troepen tegelijk|동시 부대 수|同时出征部队
Jeder Trupp belegt einen Marschplatz. Mehr Plätze gibt es mit dem Signalfeuer.|Each squad takes up a march slot. A higher signal fire gives you more slots.|Her birlik bir sefer yeri kaplar. İşaret ateşi daha fazla yer açar.|Chaque troupe occupe un emplacement de marche. Le feu de signal en débloque davantage.|Każdy oddział zajmuje miejsce marszu. Więcej miejsc daje ognisko.|Elke troep bezet een marsplek. Met het signaalvuur krijg je er meer.|부대마다 행군 자리를 하나 차지합니다. 봉화대를 올리면 자리가 늘어납니다.|每支部队占用一个行军位。升级烽火台可获得更多行军位。
Soldaten, die zu Hause bleiben|Soldiers who stay home|Evde kalan askerler|Soldats qui restent au village|Żołnierze, którzy zostają w domu|Soldaten die thuisblijven|마을에 남는 병사|留守士兵
Helden mitschicken|Send heroes along|Kahramanları da gönder|Envoyer des héros|Wyślij bohaterów|Helden meesturen|영웅 함께 보내기|派出英雄
Die stärksten freien Helden gehen mit. Ohne Helden ist der Trupp viel kleiner.|Your strongest free heroes go along. Without heroes the squad is much smaller.|En güçlü boş kahramanların katılır. Kahramansız birlik çok daha küçüktür.|Tes héros libres les plus forts partent aussi. Sans héros, la troupe est bien plus petite.|Idą najsilniejsi wolni bohaterowie. Bez bohaterów oddział jest dużo mniejszy.|Je sterkste vrije helden gaan mee. Zonder helden is de troep veel kleiner.|가장 강한 대기 영웅이 함께 갑니다. 영웅이 없으면 부대가 훨씬 작아집니다.|最强的空闲英雄会同行。没有英雄时部队会小得多。
Wähle mindestens eine Art von Rallye.|Choose at least one type of rally.|En az bir akın türü seç.|Choisis au moins un type de ralliement.|Wybierz co najmniej jeden rodzaj rajdu.|Kies minstens één soort rally.|집결 종류를 하나 이상 선택하세요.|请至少选择一种集结。
`;

export const RALLY_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
