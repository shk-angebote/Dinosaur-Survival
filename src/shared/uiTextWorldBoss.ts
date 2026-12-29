/**
 * Texte zum Weltboss: Meldungen des Servers, Belohnungspost und Fenster.
 * Je Zeile: de|en|tr|fr|pl|nl|ko|zh. {num} steht für Zahlen, andere Platzhalter für Namen.
 */
const ROWS = `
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
Weltboss: Belohnung|World boss: reward|Dünya patronu: ödül|Boss mondial : récompense|Boss świata: nagroda|Wereldbaas: beloning|월드 보스: 보상|世界首领：奖励
`;

export const WORLD_BOSS_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
