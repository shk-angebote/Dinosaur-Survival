/** Texte der Trupps auf der Weltkarte und des Rückrufs: de|en|tr|fr|pl|nl|ko|zh */
const ROWS = `
Rückruf-Horn|Recall Horn|Geri Çağırma Borusu|Cor de rappel|Róg odwrotu|Terugroephoorn|귀환 뿔피리|召回号角
Kein Rückruf-Horn im Rucksack.|No recall horn in your backpack.|Çantanda geri çağırma borusu yok.|Aucun cor de rappel dans ton sac.|Brak rogu odwrotu w plecaku.|Geen terugroephoorn in je rugzak.|가방에 귀환 뿔피리가 없습니다.|背包里没有召回号角。
Du hast noch ein Rückruf-Horn.|You still have a recall horn.|Hâlâ bir geri çağırma borun var.|Il te reste un cor de rappel.|Masz jeszcze róg odwrotu.|Je hebt nog een terugroephoorn.|아직 귀환 뿔피리가 있습니다.|你还有召回号角。
Verbraucht ein Rückruf-Horn.|Uses one recall horn.|Bir geri çağırma borusu harcar.|Utilise un cor de rappel.|Zużywa jeden róg odwrotu.|Verbruikt één terugroephoorn.|귀환 뿔피리 1개를 사용합니다.|消耗一个召回号角。
Du hast kein Rückruf-Horn, deshalb kostet es Saphire.|You have no recall horn, so this costs sapphires.|Geri çağırma borun yok, bu yüzden safir harcanır.|Tu n’as pas de cor de rappel, cela coûte donc des saphirs.|Nie masz rogu odwrotu, więc kosztuje to szafiry.|Je hebt geen terugroephoorn, dus dit kost saffieren.|귀환 뿔피리가 없어 사파이어가 듭니다.|你没有召回号角，因此需要消耗蓝宝石。
Angriff für {num} Saphire zurückrufen?|Recall the attack for {num} sapphires?|Saldırı {num} safire geri çağrılsın mı?|Rappeler l’attaque pour {num} saphirs ?|Odwołać atak za {num} szafirów?|Aanval terugroepen voor {num} saffieren?|사파이어 {num}개로 공격을 불러들일까요?|花费{num}蓝宝石召回进攻？
Tippe auf der Weltkarte auf deinen Angriffstrupp und dann auf „Zurückrufen“.|Tap your attacking squad on the world map, then tap “Recall”.|Dünya haritasında saldıran birliğine, sonra “Geri çağır”a dokun.|Touche ton escouade d’attaque sur la carte du monde, puis « Rappeler ».|Dotknij swojego atakującego oddziału na mapie świata, a potem „Zawróć”.|Tik op de wereldkaart op je aanvalseskader en dan op “Terugroepen”.|월드맵에서 공격 부대를 누른 뒤 “불러들이기”를 누르세요.|在世界地图上点击你的进攻部队，然后点击“召回”。
Emote für alle zeigen|Show everyone an emote|Herkese bir ifade göster|Montrer une émote à tous|Pokaż wszystkim emotkę|Toon iedereen een emote|모두에게 감정 표현 보이기|向所有人展示表情
Unbekanntes Emote.|Unknown emote.|Bilinmeyen ifade.|Émote inconnue.|Nieznana emotka.|Onbekende emote.|알 수 없는 감정 표현입니다.|未知表情。
Bitte warte kurz bis zum nächsten Emote.|Please wait a moment before the next emote.|Bir sonraki ifade için biraz bekle.|Patiente un instant avant la prochaine émote.|Poczekaj chwilę przed następną emotką.|Wacht even tot de volgende emote.|다음 감정 표현까지 잠시 기다려 주세요.|请稍等片刻再发送下一个表情。
Winken|Wave|El salla|Saluer|Machanie|Zwaaien|손 흔들기|挥手
Lachen|Laugh|Gülme|Rire|Śmiech|Lachen|웃음|大笑
Wütend|Angry|Kızgın|En colère|Złość|Boos|화남|生气
Weinen|Cry|Ağlama|Pleurer|Płacz|Huilen|울음|哭泣
Herz|Heart|Kalp|Cœur|Serce|Hart|하트|爱心
Daumen hoch|Thumbs up|Beğeni|Pouce levé|Kciuk w górę|Duim omhoog|최고|点赞
Totenkopf|Skull|Kurukafa|Crâne|Czaszka|Doodshoofd|해골|骷髅
Zurückrufen|Recall|Geri çağır|Rappeler|Zawróć|Terugroepen|불러들이기|召回
Im Rucksack:|In backpack:|Çantada:|Dans le sac :|W plecaku:|In rugzak:|가방:|背包中：
Trupp verfolgen|Follow squad|Birliği takip et|Suivre l’escouade|Śledź oddział|Eskader volgen|부대 따라가기|跟随部队
Umkehrpunkt|Turning point|Dönüş noktası|Point de demi-tour|Miejsce zawrócenia|Keerpunt|회군 지점|折返点
Ankunft in|Arrives in|Varışa|Arrivée dans|Dotrze za|Aankomst over|도착까지|抵达还需
Ursprung|Origin|Çıkış|Départ|Start|Vertrek|출발지|出发地
Ziel|Target|Hedef|Cible|Cel|Doel|목표|目标
Deine Siedlung|Your settlement|Yerleşimin|Ta colonie|Twoja osada|Jouw nederzetting|내 정착지|你的定居点
Jagdtrupp|Hunting squad|Av birliği|Escouade de chasse|Oddział łowiecki|Jachteskader|사냥 부대|狩猎部队
Sammeltrupp|Gathering squad|Toplama birliği|Escouade de récolte|Oddział zbieraczy|Verzameleskader|채집 부대|采集部队
Bautrupp|Building squad|İnşaat birliği|Escouade de construction|Oddział budowlany|Bouweskader|건설 부대|建造部队
Spähtrupp|Scout squad|Keşif birliği|Éclaireurs|Zwiadowcy|Verkenners|정찰 부대|侦察部队
Vulkantrupp|Volcano squad|Volkan birliği|Escouade du volcan|Oddział wulkaniczny|Vulkaaneskader|화산 부대|火山部队
Nesttrupp|Nest squad|Yuva birliği|Escouade du nid|Oddział do gniazda|Nesteskader|둥지 부대|巢穴部队
Höhlentrupp|Cave squad|Mağara birliği|Escouade de grotte|Oddział jaskiniowy|Groteskader|동굴 부대|洞穴部队
Dinoschwarm|Dino swarm|Dino sürüsü|Nuée de dinos|Stado dinozaurów|Dinozwerm|공룡 떼|恐龙群
`;
export const SQUAD_TEXT_ROWS = ROWS.trim().split('\n').map((l) => l.split('|'));
