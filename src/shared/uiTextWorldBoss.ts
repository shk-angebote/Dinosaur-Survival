/**
 * Texte zum Weltboss: Meldungen des Servers, Belohnungspost und Fenster.
 * Je Zeile: de|en|tr|fr|pl|nl|ko|zh. {num} steht für Zahlen, andere Platzhalter für Namen.
 */
const ROWS = `
Vulkan-Kampf|Volcano battle|Volkan savaşı|Combat du volcan|Bitwa o wulkan|Vulkaanstrijd|화산 전투|火山之战
Höhlenkampf|Cave battle|Mağara savaşı|Combat des cavernes|Bitwa o jaskinie|Grottenstrijd|동굴 전투|洞穴之战
Weltboss beginnt|World boss starts|Dünya patronu başlıyor|Début du boss mondial|Start bossa świata|Wereldbaas begint|월드 보스 시작|世界首领开始
Weltboss endet|World boss ends|Dünya patronu bitiyor|Fin du boss mondial|Koniec bossa świata|Wereldbaas eindigt|월드 보스 종료|世界首领结束
Jeden Tag: Glutregen und Marktplatz-Reset|Every day: ember rain and market reset|Her gün: kor yağmuru ve pazar sıfırlaması|Chaque jour : pluie de braises et remise à zéro du marché|Codziennie: deszcz żaru i reset targu|Elke dag: gloedregen en marktreset|매일: 불씨 비와 시장 초기화|每天：余烬雨和市场重置
An diesem Tag ist nichts geplant.|Nothing is planned for this day.|Bu gün için planlanan bir şey yok.|Rien n’est prévu ce jour-là.|Na ten dzień nic nie zaplanowano.|Op deze dag staat niets gepland.|이 날에는 예정된 일이 없습니다.|这一天没有安排。
Demnächst|Coming up|Yakında|Bientôt|Wkrótce|Binnenkort|곧 시작|即将开始
Woche|Week|Hafta|Semaine|Tydzień|Week|주간|本周
Voriger Monat|Previous month|Önceki ay|Mois précédent|Poprzedni miesiąc|Vorige maand|이전 달|上个月
Nächster Monat|Next month|Sonraki ay|Mois suivant|Następny miesiąc|Volgende maand|다음 달|下个月
Der Weltboss ist gerade nicht da.|The world boss is not here right now.|Dünya patronu şu an burada değil.|Le boss mondial n’est pas là pour le moment.|Boss świata jest teraz nieobecny.|De wereldbaas is er nu niet.|지금은 월드 보스가 없습니다.|世界首领现在不在。
Dein Signalfeuer muss mindestens Stufe {num} sein.|Your signal fire must be at least level {num}.|İşaret ateşin en az {num}. seviye olmalı.|Ton feu de signal doit être au moins au niveau {num}.|Twoje ognisko musi mieć co najmniej poziom {num}.|Je signaalvuur moet minstens niveau {num} zijn.|봉화대가 최소 {num}레벨이어야 합니다.|你的烽火台至少需要 {num} 级。
Du hast alle deine Angriffe auf den Weltboss genutzt.|You have used all your attacks on the world boss.|Dünya patronuna tüm saldırı hakkını kullandın.|Tu as utilisé toutes tes attaques contre le boss mondial.|Wykorzystałeś wszystkie ataki na bossa świata.|Je hebt al je aanvallen op de wereldbaas gebruikt.|월드 보스 공격 횟수를 모두 사용했습니다.|你对世界首领的进攻次数已用完。
Zu spät: Dein Trupp käme erst nach dem Ende an.|Too late: your squad would only arrive after the end.|Çok geç: birliğin ancak bittikten sonra varır.|Trop tard : ton escouade arriverait après la fin.|Za późno: oddział dotarłby dopiero po zakończeniu.|Te laat: je troep zou pas na het einde aankomen.|너무 늦었습니다. 부대가 종료 후에 도착합니다.|太迟了：你的队伍要在结束后才能到达。
Der Weltboss ist besiegt! Der Kampf um die Schadensliste läuft weiter.|The world boss is defeated! The race for the damage list goes on.|Dünya patronu yenildi! Hasar listesi yarışı sürüyor.|Le boss mondial est vaincu ! La course au classement des dégâts continue.|Boss świata pokonany! Walka o listę obrażeń trwa dalej.|De wereldbaas is verslagen! De strijd om de schadelijst gaat door.|월드 보스를 쓰러뜨렸습니다! 피해량 순위 경쟁은 계속됩니다.|世界首领已被击败！伤害排行之争仍在继续。
Du hast {num} Schaden gemacht.|You dealt {num} damage.|{num} hasar verdin.|Tu as infligé {num} dégâts.|Zadałeś {num} obrażeń.|Je deed {num} schade.|{num} 피해를 입혔습니다.|你造成了 {num} 伤害。
Du hast {num} Schaden gemacht und Platz {num2} erreicht.|You dealt {num} damage and placed {num2}.|{num} hasar verdin ve {num2}. oldun.|Tu as infligé {num} dégâts et fini à la place {num2}.|Zadałeś {num} obrażeń i zająłeś miejsce {num2}.|Je deed {num} schade en werd nummer {num2}.|{num} 피해를 입혀 {num2}위를 차지했습니다.|你造成了 {num} 伤害，排名第 {num2}。
Der Weltboss ist fort. Die Besten: {name}|The world boss is gone. The best: {name}|Dünya patronu gitti. En iyiler: {name}|Le boss mondial est parti. Les meilleurs : {name}|Boss świata odszedł. Najlepsi: {name}|De wereldbaas is weg. De besten: {name}|월드 보스가 떠났습니다. 최고 기록: {name}|世界首领已离去。最佳：{name}
Der Weltboss ist fort. Niemand hat ihn angegriffen.|The world boss is gone. Nobody attacked it.|Dünya patronu gitti. Kimse saldırmadı.|Le boss mondial est parti. Personne ne l’a attaqué.|Boss świata odszedł. Nikt go nie zaatakował.|De wereldbaas is weg. Niemand heeft hem aangevallen.|월드 보스가 떠났습니다. 아무도 공격하지 않았습니다.|世界首领已离去。无人发起进攻。
Der Weltboss ist erschienen! Greift ihn an, solange er da ist.|The world boss has appeared! Attack it while it is here.|Dünya patronu ortaya çıktı! Buradayken saldırın.|Le boss mondial est apparu ! Attaquez-le tant qu’il est là.|Pojawił się boss świata! Atakujcie, póki tu jest.|De wereldbaas is verschenen! Val aan zolang hij er is.|월드 보스가 나타났습니다! 있는 동안 공격하세요.|世界首领出现了！趁它还在快进攻。
Weltboss|World boss|Dünya patronu|Boss mondial|Boss świata|Wereldbaas|월드 보스|世界首领
Weltboss ist da|The world boss is here|Dünya patronu burada|Le boss mondial est là|Boss świata jest tutaj|De wereldbaas is er|월드 보스 등장 중|世界首领现身中
Nächster Weltboss|Next world boss|Sonraki dünya patronu|Prochain boss mondial|Następny boss świata|Volgende wereldbaas|다음 월드 보스|下一次世界首领
Öffnen|Open|Aç|Ouvrir|Otwórz|Openen|열기|打开
Schließen|Close|Kapat|Fermer|Zamknij|Sluiten|닫기|关闭
Der Weltboss ist gerade abgeschaltet.|The world boss is currently switched off.|Dünya patronu şu an kapalı.|Le boss mondial est désactivé pour le moment.|Boss świata jest obecnie wyłączony.|De wereldbaas staat nu uit.|월드 보스는 현재 꺼져 있습니다.|世界首领当前已关闭。
Jedes Wochenende kämpfen alle gemeinsam gegen denselben T-Rex. Niemand fällt, ein Teil des Trupps kommt verwundet heim. Belohnungen kommen nach dem Ende per Post.|Every weekend everyone fights the same T-Rex together. Nobody dies, part of the squad comes home wounded. Rewards arrive by mail after the end.|Her hafta sonu herkes aynı T-Rex’e karşı birlikte savaşır. Kimse ölmez, birliğin bir kısmı yaralı döner. Ödüller bitince postayla gelir.|Chaque week-end, tout le monde affronte le même T-Rex. Personne ne meurt, une partie de l’escouade rentre blessée. Les récompenses arrivent par courrier à la fin.|W każdy weekend wszyscy walczą z tym samym T-Rexem. Nikt nie ginie, część oddziału wraca ranna. Nagrody przychodzą pocztą po zakończeniu.|Elk weekend vecht iedereen samen tegen dezelfde T-Rex. Niemand sneuvelt, een deel van de troep komt gewond thuis. Beloningen komen na afloop per post.|매 주말 모두가 같은 티렉스와 함께 싸웁니다. 아무도 죽지 않고 부대 일부만 부상을 입고 돌아옵니다. 보상은 종료 후 우편으로 옵니다.|每个周末所有人一起对抗同一头霸王龙。无人阵亡，部分队员受伤归来。奖励在结束后通过邮件发放。
Lebenspunkte|Health|Can puanı|Points de vie|Punkty życia|Levenspunten|체력|生命值
Besiegt!|Defeated!|Yenildi!|Vaincu !|Pokonany!|Verslagen!|처치!|已击败！
Noch {num} Angriffe|{num} attacks left|{num} saldırı kaldı|Encore {num} attaques|Pozostałe ataki: {num}|Nog {num} aanvallen|남은 공격 {num}회|剩余进攻 {num} 次
Dein Schaden: {num}|Your damage: {num}|Hasarın: {num}|Tes dégâts : {num}|Twoje obrażenia: {num}|Jouw schade: {num}|내 피해량: {num}|你的伤害：{num}
Dein Trupp:|Your squad:|Birliğin:|Ton escouade :|Twój oddział:|Jouw troep:|내 부대:|你的队伍：
niemand frei|nobody free|boşta kimse yok|personne de libre|brak wolnych|niemand vrij|대기 인원 없음|无人可派
Dein Trupp ist unterwegs:|Your squad is on the way:|Birliğin yolda:|Ton escouade est en route :|Twój oddział jest w drodze:|Je troep is onderweg:|부대 이동 중:|队伍正在途中：
Angreifen|Attack|Saldır|Attaquer|Atakuj|Aanvallen|공격|进攻
Angriff nicht möglich.|Attack not possible.|Saldırı mümkün değil.|Attaque impossible.|Atak niemożliwy.|Aanval niet mogelijk.|공격할 수 없습니다.|无法进攻。
Schadensliste|Damage list|Hasar listesi|Classement des dégâts|Lista obrażeń|Schadelijst|피해량 순위|伤害排行
Noch hat niemand angegriffen.|Nobody has attacked yet.|Henüz kimse saldırmadı.|Personne n’a encore attaqué.|Nikt jeszcze nie atakował.|Nog niemand heeft aangevallen.|아직 아무도 공격하지 않았습니다.|尚无人进攻。
Weltboss: Belohnung|World boss: reward|Dünya patronu: ödül|Boss mondial : récompense|Boss świata: nagroda|Wereldbaas: beloning|월드 보스: 보상|世界首领：奖励
`;

export const WORLD_BOSS_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
