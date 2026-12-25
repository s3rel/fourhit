/* FourHit - diller
 *
 * ANA DIL INGILIZCEDIR. Oyun dort dilde konusur: en, tr, de, es.
 * Ingilizce hem varsayilan hem de YEDEK: baska bir dilde eksik kalan
 * anahtar sessizce Ingilizcesiyle doldurulur, ekranda bos yazi cikmaz.
 *
 * ILK ACILISTA DIL NASIL SECILIR
 *   1. oyuncu daha once sectiyse o                 (localStorage)
 *   2. cihazin dili  (navigator.languages)         "tr-TR" -> tr
 *   3. cihazin saat dilimi  (Europe/Istanbul -> tr) - magazadan Turkiye'de
 *      indirilen cihazlarda dil Ingilizce birakilmis olsa bile ulkeyi yakalar
 *   4. hicbiri tutmazsa Ingilizce
 *
 * BUYUK HARF TUZAGI: CSS'te text-transform: uppercase var. Turkcede 'i'
 * harfinin buyugu 'İ'dir, 'I' degil. Tarayici bunu ancak <html lang="tr">
 * yazarsa dogru yapar - bu yuzden dil degisince lang da degisir (bkz. uygula).
 *
 * KULLANIM
 *   HTML : <b data-i18n="menu.career">KARIYER</b>
 *          <input data-i18n-ph="name.placeholder">
 *   JS   : T('tour.waiting', { kisi: 3, hedef: 8 })
 */
(function (root) {
  'use strict';

  const ANAHTAR = 'fourhit.dil';
  const VARSAYILAN = 'en';

  const DILLER = [
    { kod: 'en', ad: 'English',  bayrak: 'EN' },
    { kod: 'tr', ad: 'Türkçe',   bayrak: 'TR' },
    { kod: 'de', ad: 'Deutsch',  bayrak: 'DE' },
    { kod: 'es', ad: 'Español',  bayrak: 'ES' }
  ];

  /* Saat dilimi -> dil. Yalnizca ULKE ipucu olarak kullanilir; cihaz dili
   * varsa o kazanir. Listede olmayan her yer Ingilizceye duser. */
  /* ULKE -> DIL.
   *
   * Yalnizca oyunun konustugu dort dilin ulkeleri yazilir; listede olmayan
   * her ulke cihazin diline, o da tutmazsa Ingilizceye duser. */
  const ULKE = {
    TR: 'tr', CY: 'tr',
    DE: 'de', AT: 'de', CH: 'de', LI: 'de', LU: 'de',
    ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', VE: 'es',
    EC: 'es', GT: 'es', CU: 'es', BO: 'es', DO: 'es', HN: 'es', PY: 'es',
    SV: 'es', NI: 'es', CR: 'es', PA: 'es', UY: 'es', PR: 'es', GQ: 'es'
  };

  /* SAAT DILIMI -> ULKE.
   *
   * Cihazin dili ulkeyi her zaman soylemez (Turkiye'de Ingilizce telefon
   * siradan bir sey), ama saat dilimi soyler. Tam bir dunya tablosu
   * tasimak yerine yalnizca YUKARIDAKI ulkelerin dilimleri tutulur -
   * geri kalan her yer zaten Ingilizceye dusecek. */
  const DILIM = {
    'Europe/Istanbul': 'TR', 'Asia/Istanbul': 'TR', 'Asia/Nicosia': 'CY',
    'Europe/Berlin': 'DE', 'Europe/Busingen': 'DE', 'Europe/Vienna': 'AT',
    'Europe/Zurich': 'CH', 'Europe/Vaduz': 'LI', 'Europe/Luxembourg': 'LU',
    'Europe/Madrid': 'ES', 'Africa/Ceuta': 'ES', 'Atlantic/Canary': 'ES',
    'America/Mexico_City': 'MX', 'America/Monterrey': 'MX', 'America/Tijuana': 'MX',
    'America/Cancun': 'MX', 'America/Merida': 'MX', 'America/Chihuahua': 'MX',
    'America/Bogota': 'CO', 'America/Lima': 'PE', 'America/Santiago': 'CL',
    'America/Argentina/Buenos_Aires': 'AR', 'America/Argentina/Cordoba': 'AR',
    'America/Argentina/Mendoza': 'AR', 'America/Caracas': 'VE',
    'America/Guayaquil': 'EC', 'America/Guatemala': 'GT', 'America/Havana': 'CU',
    'America/La_Paz': 'BO', 'America/Santo_Domingo': 'DO',
    'America/Tegucigalpa': 'HN', 'America/Asuncion': 'PY',
    'America/El_Salvador': 'SV', 'America/Managua': 'NI',
    'America/Costa_Rica': 'CR', 'America/Panama': 'PA',
    'America/Montevideo': 'UY', 'America/Puerto_Rico': 'PR',
    'Africa/Malabo': 'GQ'
  };

  /* Cihazin bulundugu ulke.
   *
   * ONCE SAAT DILIMI bakilir, sonra dilin bolge eki. Sirasi onemli:
   * telefonun saat dilimini sebeke kendiliginden kurar ve gercekten
   * NEREDE olundugunu soyler. Dilin bolge eki ise cogu zaman fabrika
   * ayaridir - Turkiye'deki bir telefonda "en-US" gormek siradan bir sey
   * ve ona bakarsak oyun Ingilizce acilirdi.
   *
   * Dilim tablosunda olmayan yerlerde bolge eki yine de ise yarar:
   * saat dilimi bilinmeyen bir masaustu tarayicisinda "es-MX" ispanyolca
   * demektir. */
  function ulkeBul() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (DILIM[tz]) return DILIM[tz];
    } catch (e) { /* Intl kisitli olabilir */ }

    const adaylar = (root.navigator && (navigator.languages || [navigator.language])) || [];
    for (const a of adaylar) {
      /* Bolge eki: "tr-TR", "en_US", "zh-Hant-TW". Iki harften SONRA da
       * sinir aranir, yoksa "zh-Hant-TW" icinde "Ha" bolge sanilirdi. */
      const m = /[-_]([A-Za-z]{2})(?:[-_]|$)/.exec(String(a || ''));
      if (m) return m[1].toUpperCase();
    }
    return null;
  }

  const M = {
    /* ================= ORTAK ================= */
    'ortak.geri':      { en: 'BACK',     tr: 'GERİ',     de: 'ZURÜCK',   es: 'ATRÁS' },
    'ortak.devam':     { en: 'CONTINUE', tr: 'DEVAM',    de: 'WEITER',   es: 'CONTINUAR' },
    'ortak.basla':     { en: 'START',    tr: 'BAŞLA',    de: 'STARTEN',  es: 'EMPEZAR' },
    'ortak.vazgec':    { en: 'CANCEL',   tr: 'VAZGEÇ',   de: 'ABBRECHEN',es: 'CANCELAR' },
    'ortak.kapat':     { en: 'CLOSE',    tr: 'KAPAT',    de: 'SCHLIESSEN', es: 'CERRAR' },
    'ortak.anamenu':   { en: 'MAIN MENU',tr: 'ANA MENÜ', de: 'HAUPTMENÜ',es: 'MENÚ PRINCIPAL' },
    'ortak.acik':      { en: 'ON',       tr: 'AÇIK',     de: 'AN',       es: 'SÍ' },
    'ortak.kapali':    { en: 'OFF',      tr: 'KAPALI',   de: 'AUS',      es: 'NO' },
    'ortak.seviye':    { en: 'LEVEL',    tr: 'SEVİYE',   de: 'STUFE',    es: 'NIVEL' },
    'ortak.puan':      { en: 'points',   tr: 'puan',     de: 'Punkte',   es: 'puntos' },
    'ortak.kupa':      { en: 'cup',      tr: 'kupa',     de: 'Pokal',    es: 'copa' },

    /* ================= AD EKRANI ================= */
    'ad.baslik':       { en: 'WHAT IS YOUR NAME?', tr: 'ADINIZ NE?',
                         de: 'WIE HEISST DU?',     es: '¿CÓMO TE LLAMAS?' },
    'ad.aciklama':     { en: 'Opponents will see you by this name. Asked once, then saved.',
                         tr: 'Rakipleriniz sizi bu adla görür. Bir kez sorulur, sonra kaydedilir.',
                         de: 'Gegner sehen dich unter diesem Namen. Wird einmal gefragt und gespeichert.',
                         es: 'Tus rivales te verán con este nombre. Se pregunta una vez y se guarda.' },
    'ad.placeholder':  { en: 'Your name', tr: 'Adınız', de: 'Dein Name', es: 'Tu nombre' },
    'ad.uyari':        { en: 'Write at least 2 letters.', tr: 'En az 2 harf yazın.',
                         de: 'Mindestens 2 Buchstaben.',  es: 'Escribe al menos 2 letras.' },
    'ad.dil':          { en: 'Language', tr: 'Dil', de: 'Sprache', es: 'Idioma' },

    /* ================= MENU ================= */
    'menu.slogan':     { en: 'Line up four pieces. Horizontal, vertical, diagonal — any way counts.',
                         tr: 'Dört taşı yan yana dizin. Yatay, dikey, çapraz — fark etmez.',
                         de: 'Bringe vier Steine in eine Reihe. Waagerecht, senkrecht, diagonal.',
                         es: 'Alinea cuatro fichas. Horizontal, vertical o diagonal.' },
    'menu.turnuva':    { en: "TODAY'S TOURNAMENT", tr: 'GÜNÜN TURNUVASI',
                         de: 'TURNIER DES TAGES',  es: 'TORNEO DEL DÍA' },
    'menu.turnuvaNot': { en: 'One entry per day', tr: 'Günde tek hak',
                         de: 'Ein Versuch pro Tag', es: 'Una entrada al día' },
    'menu.tek':        { en: 'SINGLE PLAYER', tr: 'TEK KİŞİ', de: 'EINZELSPIELER', es: 'UN JUGADOR' },
    'menu.iki':        { en: 'TWO PLAYERS',   tr: 'İKİ KİŞİ', de: 'ZWEI SPIELER',  es: 'DOS JUGADORES' },
    'menu.online':     { en: 'ONLINE',        tr: 'ONLINE',   de: 'ONLINE',        es: 'EN LÍNEA' },
    'menu.kariyer':    { en: 'CAREER',        tr: 'KARİYER',  de: 'KARRIERE',      es: 'CARRERA' },
    'menu.gecmis':     { en: 'HISTORY',       tr: 'GEÇMİŞ',   de: 'VERLAUF',       es: 'HISTORIAL' },
    'menu.ayarlar':    { en: 'SETTINGS',      tr: 'AYARLAR',  de: 'EINSTELLUNGEN', es: 'AJUSTES' },
    'menu.alt':        { en: 'Three arenas, three boards. First to two takes the match.',
                         tr: 'Üç arena, üç ayrı tabla. İkisini alan maçı alır.',
                         de: 'Drei Arenen, drei Bretter. Wer zwei gewinnt, gewinnt das Match.',
                         es: 'Tres arenas, tres tableros. Quien gane dos gana el partido.' },

    /* ---- tabla ve kalip ayarlari ---- */
    'ayar.ad':         { en: 'Your name', tr: 'Adınız', de: 'Dein Name', es: 'Tu nombre' },
    'ayar.tas':        { en: 'How many in a row?', tr: 'Kaç taş yan yana gelsin?',
                         de: 'Wie viele in einer Reihe?', es: '¿Cuántas fichas en línea?' },
    /* Uc parca tek bir cumle kurar; ortadaki parca kalin yazilir, bu yuzden
     * ayri anahtarlar. Parcalar birlestiginde her dilde dogru okunmali. */
    'ayar.kalipOnce':  { en: 'In 6-mode, besides straight lines, ',
                         tr: '6\'lı modda düz dizilimin yanı sıra ',
                         de: 'Im 6er-Modus gewinnen neben geraden Reihen auch ',
                         es: 'En el modo de 6, además de las líneas rectas, las formas ' },
    'ayar.kalip':      { en: 'BLOCK, L and T', tr: 'BLOK, L ve T',
                         de: 'BLOCK, L und T',  es: 'BLOQUE, L y T' },
    'ayar.kalipSonra': { en: ' shapes win as well — six in a straight row alone is far too hard. The boards grow too: 7x7 → 7x9 → 11x11.',
                         tr: ' şekilleri de kazandırır — 6 taşı düz dizmek tek başına çok zor olduğu için. Tablalar da büyür: 7x7 → 7x9 → 11x11.',
                         de: '-Formen — sechs Steine gerade zu legen ist allein viel zu schwer. Auch die Bretter wachsen: 7x7 → 7x9 → 11x11.',
                         es: ' también ganan: alinear seis fichas en línea recta es demasiado difícil. Los tableros también crecen: 7x7 → 7x9 → 11x11.' },
    'ayar.sonrakiKalip': { en: 'NEXT SHAPE', tr: 'SONRAKİ KALIP',
                         de: 'NÄCHSTE FORM',   es: 'SIGUIENTE FORMA' },
    'oyun.turBitti':   { en: 'GAME OVER', tr: 'TUR BİTTİ', de: 'SPIEL VORBEI', es: 'JUEGO TERMINADO' },

    'menu.oynadin':    { en: 'Played today — new cup tomorrow', tr: 'Bugün oynadınız — yarın yeni kupa',
                         de: 'Heute gespielt — morgen neuer Pokal', es: 'Ya jugaste hoy — mañana, nueva copa' },
    'menu.bekliyor':   { en: '{ad} is waiting for you', tr: '{ad} sizi bekliyor',
                         de: '{ad} wartet auf dich',    es: '{ad} te espera' },
    'kol.adet':        { en: 'x{n} {ad}', tr: 'x{n} {ad} KUPASI', de: 'x{n} {ad}', es: 'x{n} {ad}' },
    'tour.sampiyonu':  { en: '{ad} champion', tr: '{ad} şampiyonu',
                         de: '{ad}-Sieger',   es: 'campeón de {ad}' },
    'odul.seviyeleri': { en: '{ad}  ·  2 levels', tr: '{ad}  ·  2 seviye',
                         de: '{ad}  ·  2 Stufen', es: '{ad}  ·  2 niveles' },
    'hesap.derece':    { en: 'RANK', tr: 'DERECE', de: 'RANG', es: 'RANGO' },
    'hesap.kupa':      { en: 'CUPS', tr: 'KUPA', de: 'POKALE', es: 'COPAS' },

    /* ---- main.js'in urettigi bildirimler ---- */
    'oyun.sutunDolu':  { en: 'That column is full', tr: 'Bu sütun dolu',
                         de: 'Diese Spalte ist voll', es: 'Esa columna está llena' },
    /* Sutun secici ipucu: uygulama acilisinda BIR KEZ gosterilir. Tek
     * dokunusla tas dusmedigini ogretmezsek oyuncu "tabla tepki vermiyor"
     * sanar. */
    'oyun.sutunSecildi': { en: 'Column selected — tap it again to drop',
                         tr: 'Sütun seçildi — bırakmak için tekrar dokun',
                         de: 'Spalte gewählt — zum Einwerfen erneut tippen',
                         es: 'Columna elegida: toca otra vez para soltar' },
    'oyun.tepkiGeldi': { en: 'Reaction from your opponent', tr: 'Rakipten tepki',
                         de: 'Reaktion des Gegners',   es: 'Reacción del rival' },
    'rovans.basliyor': { en: 'Rematch starting…', tr: 'Rövanş başlıyor…',
                         de: 'Revanche beginnt…',  es: 'Empieza la revancha…' },
    'rovans.bekliyor': { en: 'Waiting for your opponent to accept', tr: 'Rakibin kabul etmesi bekleniyor',
                         de: 'Warte auf die Zusage des Gegners', es: 'Esperando que el rival acepte' },
    'rovans.red':      { en: 'The rematch was declined', tr: 'Rövanş kabul edilmedi',
                         de: 'Die Revanche wurde abgelehnt',  es: 'Rechazaron la revancha' },
    'rovans.dustu':    { en: 'The rematch request expired', tr: 'Rövanş isteği düştü',
                         de: 'Die Revanche-Anfrage ist abgelaufen', es: 'La petición de revancha caducó' },
    'online.rakipKoptu': { en: "Opponent lost connection — {n} s to come back",
                         tr: 'Rakibin bağlantısı koptu — dönmesi için {n} sn',
                         de: 'Gegner hat die Verbindung verloren — {n} s zum Zurückkommen',
                         es: 'El rival perdió la conexión — {n} s para volver' },
    'online.rakipDondu': { en: 'Opponent is back', tr: 'Rakip geri geldi',
                         de: 'Gegner ist zurück',  es: 'El rival ha vuelto' },
    'online.rakipAyrildi': { en: 'Opponent left the game', tr: 'Rakip oyundan ayrıldı',
                         de: 'Gegner hat das Spiel verlassen', es: 'El rival abandonó la partida' },
    'online.donuldu':  { en: 'Back in the game', tr: 'Oyuna geri dönüldü',
                         de: 'Zurück im Spiel',    es: 'De vuelta en la partida' },
    'online.kodGir':   { en: 'Enter the room code', tr: 'Oda kodunu girin',
                         de: 'Raumcode eingeben',  es: 'Introduce el código de sala' },
    'online.kodKopyalandi': { en: 'Code copied', tr: 'Kod kopyalandı',
                         de: 'Code kopiert',       es: 'Código copiado' },
    'online.limit':    { en: 'Too many rooms open — try again shortly',
                         tr: 'Çok fazla oda açık — birazdan tekrar deneyin',
                         de: 'Zu viele offene Räume — gleich nochmal versuchen',
                         es: 'Demasiadas salas abiertas — inténtalo en un momento' },
    'tour.macAciliyor': { en: 'Opening the match…', tr: 'Maç açılıyor…',
                         de: 'Match wird geöffnet…', es: 'Abriendo la partida…' },
    'tour.canliIzliyorsun': { en: 'Watching live — {kim}', tr: 'Canlı izliyorsunuz — {kim}',
                         de: 'Live-Zuschauen — {kim}', es: 'Viendo en vivo — {kim}' },
    'tour.tabloyaDonuldu': { en: 'Back to the bracket', tr: 'Tabloya dönüldü',
                         de: 'Zurück zum Turnierbaum', es: 'De vuelta al cuadro' },
    'tour.turnuvaBasladi': { en: '{ad} tournament — 8 players, single elimination',
                         tr: '{ad} turnuvası — 8 kişi, tek eleme',
                         de: '{ad}-Turnier — 8 Spieler, K.-o.-System',
                         es: 'Torneo {ad} — 8 jugadores, eliminación directa' },
    'tour.elendinKisa': { en: 'Knocked out — {asama}. You stay in the bracket: you can watch the rest live.',
                         tr: 'Turnuvadan elendiniz — {asama}. Tabloda kaldınız: kalan maçları canlı izleyebilirsiniz.',
                         de: 'Ausgeschieden — {asama}. Du bleibst im Turnierbaum und kannst live zusehen.',
                         es: 'Eliminado — {asama}. Sigues en el cuadro: puedes ver el resto en vivo.' },
    'tour.kapandi':    { en: 'The tournament bracket is closed.', tr: 'Turnuva tablosu kapandı.',
                         de: 'Der Turnierbaum ist geschlossen.', es: 'El cuadro del torneo está cerrado.' },
    'tour.macBitti':   { en: 'That match is over — pick another live one in the bracket.',
                         tr: 'O maç bitti — tabloda başka bir canlı maç seçin.',
                         de: 'Dieses Match ist vorbei — wähle ein anderes Live-Match.',
                         es: 'Esa partida terminó — elige otra en vivo en el cuadro.' },
    'oyun.gold':       { en: 'GOLD ROUND', tr: 'GOLD TUR', de: 'GOLD-RUNDE', es: 'RONDA DORADA' },
    'oyun.goldNot':    { en: 'DECIDES THE WINNER', tr: 'KAZANANI BELİRLER',
                         de: 'ENTSCHEIDET DEN SIEGER', es: 'DECIDE AL GANADOR' },
    'oyun.goldKural':  { en: 'The gold round cannot end in a draw: the longest line wins, and if that is equal too, the side that moved second takes it.',
                         tr: 'GOLD TUR berabere bitemez: en uzun dizi kazanır, o da eşitse turu ikinci oynayan taraf alır.',
                         de: 'Die Gold-Runde kann nicht unentschieden enden: Es gewinnt die längste Reihe, bei Gleichstand die Seite, die als Zweite gesetzt hat.',
                         es: 'La ronda dorada no puede acabar en empate: gana la línea más larga y, si también hay igualdad, se la lleva quien jugó segundo.' },
    'oyun.sonOyun':    { en: 'Last game —', tr: 'Son oyun —',
                         de: 'Letztes Spiel —', es: 'Último juego —' },
    'oyun.oyuncu':     { en: 'PLAYER {n}', tr: 'OYUNCU {n}', de: 'SPIELER {n}', es: 'JUGADOR {n}' },
    'ayar.tekKisi':    { en: 'Single player', tr: 'Tek kişi', de: 'Einzelspieler', es: 'Un jugador' },
    'ayar.ikiKisi':    { en: 'Two players',   tr: 'İki kişi', de: 'Zwei Spieler', es: 'Dos jugadores' },

    'rovans.mesgul':   { en: '{ad} is in a game. Your request will arrive when it ends.',
                         tr: '{ad} şu an oyunda. Oyunu bitince isteğiniz iletilecek.',
                         de: '{ad} spielt gerade. Deine Anfrage kommt danach an.',
                         es: '{ad} está jugando. Tu petición llegará al terminar.' },
    'rovans.rakip':    { en: 'Opponent', tr: 'Rakip', de: 'Gegner', es: 'Rival' },
    'oyun.rakipSureDoldu': { en: "Opponent's time ran out — automatic move",
                         tr: 'Rakibin süresi doldu — otomatik hamle',
                         de: 'Zeit des Gegners abgelaufen — automatischer Zug',
                         es: 'Al rival se le acabó el tiempo — jugada automática' },
    'oyun.cpuDusunuyorKisa': { en: 'FourHit AI is thinking…', tr: 'FourHit AI düşünüyor…',
                         de: 'FourHit AI denkt nach…',  es: 'FourHit AI está pensando…' },
    'son.siradakiHazir': { en: 'Preparing the next game…', tr: 'Sıradaki oyun hazırlanıyor…',
                         de: 'Nächstes Spiel wird vorbereitet…', es: 'Preparando el siguiente juego…' },
    'son.beraberlikSira': { en: 'Nobody could make {n} in a row and the longest lines were equal. The score stays; the next board comes from the arenas where no lock-up was ever measured…',
                         tr: 'Kimse {n} taşı yan yana dizemedi, en uzun diziler de eşitti. Skor değişmiyor; sıradaki tabla hiç kilitlendiği ölçülmemiş arenalardan geliyor…',
                         de: 'Niemand konnte {n} in eine Reihe bringen, und die längsten Reihen waren gleich. Der Stand bleibt; das nächste Brett stammt aus den Arenen, in denen nie eine Blockade gemessen wurde…',
                         es: 'Nadie pudo alinear {n} y las líneas más largas quedaron iguales. El marcador no cambia; el siguiente tablero sale de las arenas donde nunca se midió un bloqueo…' },
    'son.maciAldi':    { en: '{ad} took the match', tr: 'Maçı {ad} aldı',
                         de: '{ad} hat das Match', es: '{ad} ganó el partido' },
    'kilit.uzun':      { en: 'Locked — longest line: {a1} {m1} / {a2} {m2}',
                         tr: 'Kilitlendi — en uzun dizi: {a1} {m1} / {a2} {m2}',
                         de: 'Blockiert — längste Reihe: {a1} {m1} / {a2} {m2}',
                         es: 'Bloqueado — línea más larga: {a1} {m1} / {a2} {m2}' },
    'kilit.esit':      { en: 'Locked — both reached {m}; number of {m}-lines: {a1} {c1} / {a2} {c2}',
                         tr: 'Kilitlendi — ikisinde de en uzun dizi {m}; {m}’lu sayısı: {a1} {c1} / {a2} {c2}',
                         de: 'Blockiert — beide erreichten {m}; Anzahl {m}-Reihen: {a1} {c1} / {a2} {c2}',
                         es: 'Bloqueado — ambos llegaron a {m}; líneas de {m}: {a1} {c1} / {a2} {c2}' },
    'kilit.sira':      { en: 'Locked and dead even — the side that moved second takes it: {a}',
                         tr: 'Kilitlendi ve tam eşit — turu ikinci oynayan taraf aldı: {a}',
                         de: 'Blockiert und völlig gleich — es gewinnt, wer als Zweiter gesetzt hat: {a}',
                         es: 'Bloqueado y totalmente igual — se la lleva quien jugó segundo: {a}' },
    'tour.rakipBelirleyen': { en: 'The match that decides your opponent',
                         tr: 'Rakibinizi belirleyecek maç',
                         de: 'Das Match, das deinen Gegner bestimmt',
                         es: 'La partida que decide tu rival' },

    'tour.kazandinSen':{ en: 'You won the tournament — the cup is in your collection.',
                         tr: 'Turnuvayı kazandınız — kupa koleksiyonunuzda.',
                         de: 'Du hast das Turnier gewonnen — der Pokal ist in deiner Sammlung.',
                         es: 'Ganaste el torneo — la copa está en tu colección.' },
    'tour.elendinIzle':{ en: 'Knocked out, but the bracket is yours to watch: {n} match(es) running live.',
                         tr: 'Elendiniz ama tablo sizin: devam eden {n} maçı canlı izleyebilirsiniz.',
                         de: 'Ausgeschieden, aber der Turnierbaum bleibt: {n} laufende(s) Match(es) live.',
                         es: 'Eliminado, pero el cuadro es tuyo: {n} partida(s) en vivo.' },
    'tour.elendinBekle': { en: 'Knocked out. The next matches are opening — you can watch them all live.',
                         tr: 'Elendiniz. Sıradaki maçlar açılıyor — hepsini canlı izleyebilirsiniz.',
                         de: 'Ausgeschieden. Die nächsten Matches starten — du kannst live zusehen.',
                         es: 'Eliminado. Se abren las siguientes partidas — puedes verlas en vivo.' },
    'tour.siradakiTur':{ en: 'Preparing the next round…', tr: 'Sıradaki tur hazırlanıyor…',
                         de: 'Nächste Runde wird vorbereitet…', es: 'Preparando la siguiente ronda…' },
    /* stageInfo.id ile ayni anahtarlar: stageName('ceyrek'|'yari'|'final') */
    'tour.ceyrek':     { en: 'QUARTER-FINAL', tr: 'ÇEYREK FİNAL', de: 'VIERTELFINALE', es: 'CUARTOS DE FINAL' },
    'tour.yari':       { en: 'SEMI-FINAL',    tr: 'YARI FİNAL',   de: 'HALBFINALE',    es: 'SEMIFINAL' },

    'gecmis.galibiyet':{ en: 'Win',  tr: 'Galibiyet', de: 'Sieg',          es: 'Victoria' },
    'gecmis.maglubiyet': { en: 'Loss', tr: 'Mağlubiyet', de: 'Niederlage',   es: 'Derrota' },
    'gecmis.berabere': { en: 'Draw',  tr: 'Berabere',  de: 'Unentschieden', es: 'Empate' },
    'gecmis.kazandi':  { en: 'Player {n} won', tr: 'Oyuncu {n} kazandı',
                         de: 'Spieler {n} gewinnt', es: 'Ganó el jugador {n}' },
    'gecmis.hukmen':   { en: 'forfeit', tr: 'hükmen', de: 'kampflos', es: 'por abandono' },
    'menu.ozet':       { en: 'Online and two-player: first to {n} wins; single player runs as a streak. ' +
                             '{dizi} in a row, boards {tablalar}. If the board locks up the longest line wins; if that is dead even the round is replayed on a safer arena, and the GOLD ROUND can never end in a draw.',
                         tr: 'Online ve iki kişilikte ilk {n} galibiyet kazanır, tek kişilikte seri sürer. ' +
                             '{dizi} dizilim, tablalar {tablalar}. Tabla kilitlenirse en uzun dizi kazanır; tam eşitlikte tur daha güvenli bir arenada tekrarlanır, GOLD TUR ise berabere bitemez.',
                         de: 'Online und zu zweit: erster mit {n} Siegen; Einzelspieler läuft als Serie. ' +
                             '{dizi} in einer Reihe, Bretter {tablalar}. Bei Blockade gewinnt die längste Reihe; bei völligem Gleichstand wird die Runde auf einer sichereren Arena wiederholt, und die GOLD-RUNDE kann nie unentschieden enden.',
                         es: 'En línea y a dos: el primero en ganar {n}; un jugador corre como racha. ' +
                             '{dizi} en línea, tableros {tablalar}. Si el tablero se bloquea gana la línea más larga; en igualdad total la ronda se repite en una arena más segura y la RONDA DORADA nunca puede acabar en empate.' },
    'ayar.seninRengin':{ en: ' — your colour', tr: ' — sizin renginiz',
                         de: ' — deine Farbe',  es: ' — tu color' },
    'ortak.tur':       { en: 'ROUND', tr: 'TUR', de: 'RUNDE', es: 'RONDA' },

    /* ================= TURNUVA ================= */
    'tour.baslik':     { en: "TODAY'S TOURNAMENT", tr: 'GÜNÜN TURNUVASI',
                         de: 'TURNIER DES TAGES',  es: 'TORNEO DEL DÍA' },
    'tour.katil':      { en: 'JOIN TOURNAMENT', tr: 'TURNUVAYA KATIL',
                         de: 'AM TURNIER TEILNEHMEN', es: 'UNIRSE AL TORNEO' },
    'tour.yarin':      { en: 'COME BACK TOMORROW', tr: 'YARIN TEKRAR GELİN',
                         de: 'KOMM MORGEN WIEDER',   es: 'VUELVE MAÑANA' },
    'tour.kural':      { en: 'Eight players, single elimination: QUARTER-FINAL → SEMI-FINAL → FINAL. ' +
                             'The winner takes the cup of the day. One entry per day; if you lose, ' +
                             'you can try this cup again on the same day next month.',
                         tr: 'Sekiz kişi, tek eleme: ÇEYREK FİNAL → YARI FİNAL → FİNAL. ' +
                             'Kazanan günün kupasını alır. Günde tek hak; kaybederseniz bu kupayı ' +
                             'gelecek ayın aynı gününde yeniden deneyebilirsiniz.',
                         de: 'Acht Spieler, K.-o.-System: VIERTELFINALE → HALBFINALE → FINALE. ' +
                             'Der Sieger erhält den Pokal des Tages. Ein Versuch pro Tag; bei einer ' +
                             'Niederlage gibt es diesen Pokal erst am gleichen Tag im nächsten Monat.',
                         es: 'Ocho jugadores, eliminación directa: CUARTOS → SEMIFINAL → FINAL. ' +
                             'El ganador se lleva la copa del día. Una entrada al día; si pierdes, ' +
                             'podrás intentar esta copa el mismo día del próximo mes.' },
    'tour.toplaniyor': { en: 'Gathering opponents… {kisi} / {hedef} players',
                         tr: 'Rakipler toplanıyor… {kisi} / {hedef} oyuncu',
                         de: 'Gegner werden gesucht… {kisi} / {hedef} Spieler',
                         es: 'Buscando rivales… {kisi} / {hedef} jugadores' },
    'tour.toplaniyorNot': { en: 'When the time runs out, the strongest opponents fill the empty seats and the tournament begins.',
                         tr: 'Süre dolunca boş koltuklara en güçlü rakipler oturur ve turnuva başlar.',
                         de: 'Nach Ablauf der Zeit füllen die stärksten Gegner die freien Plätze und das Turnier startet.',
                         es: 'Cuando acabe el tiempo, los rivales más fuertes ocuparán los asientos libres y empezará el torneo.' },
    'tour.kuruluyor':  { en: 'Building the bracket…', tr: 'Tablo kuruluyor…',
                         de: 'Turnierbaum wird erstellt…', es: 'Creando el cuadro…' },
    'tour.eslesmeler': { en: 'Making the pairings.', tr: 'Eşleşmeler yapılıyor.',
                         de: 'Paarungen werden gebildet.', es: 'Formando los emparejamientos.' },
    'tour.final':      { en: 'FINAL',         tr: 'FİNAL',        de: 'FINALE',        es: 'FINAL' },
    'tour.ceyrekKisa': { en: 'QF',   tr: 'ÇEYREK', de: 'VF',    es: 'CF' },
    'tour.yariKisa':   { en: 'SF',   tr: 'YARI',   de: 'HF',    es: 'SF' },
    'tour.finalKisa':  { en: 'F',    tr: 'FİNAL',  de: 'F',     es: 'F' },
    'tour.ilkGalibiyet': { en: 'first to {n} wins', tr: 'ilk {n} galibiyet',
                         de: 'erster mit {n} Siegen', es: 'primero en ganar {n}' },
    'tour.canli':      { en: 'LIVE',     tr: 'CANLI',    de: 'LIVE',      es: 'EN VIVO' },
    'tour.izle':       { en: 'WATCH LIVE', tr: 'CANLI İZLE', de: 'LIVE ANSEHEN', es: 'VER EN VIVO' },
    'tour.tabloyaDon': { en: 'BACK TO BRACKET', tr: 'TABLOYA DÖN',
                         de: 'ZURÜCK ZUM BAUM',  es: 'VOLVER AL CUADRO' },
    'tour.baslamadi':  { en: 'NOT STARTED', tr: 'BAŞLAMADI', de: 'NICHT GESTARTET', es: 'SIN EMPEZAR' },
    'tour.rakipBekleniyor': { en: 'WAITING FOR OPPONENT', tr: 'RAKİP BEKLENİYOR',
                         de: 'WARTET AUF GEGNER', es: 'ESPERANDO RIVAL' },
    'tour.kazandi':    { en: '{ad} WON', tr: '{ad} KAZANDI', de: '{ad} GEWINNT', es: '{ad} GANÓ' },
    /* Tablodaki kazanan kurdelesi ve insan rakip rozeti (turnuva ekrani). */
    'tour.rozetKazandi': { en: 'WON', tr: 'KAZANDI', de: 'SIEG', es: 'GANÓ' },
    'tour.insan':      { en: 'player', tr: 'oyuncu', de: 'Spieler', es: 'jugador' },
    'tour.gunu':       { en: 'day {n} of the month', tr: 'ayın {n}. günü',
                         de: '{n}. Tag des Monats',  es: 'día {n} del mes' },
    'tour.yokKoleksiyon': { en: 'Not in your collection — today is your only chance to win it',
                         tr: 'Koleksiyonunuzda yok — kazanmak için tek şansınız bugün',
                         de: 'Nicht in deiner Sammlung — heute ist deine einzige Chance',
                         es: 'No está en tu colección — hoy es tu única oportunidad' },
    'tour.varKoleksiyon': { en: 'You have {n} of this cup — win and it becomes x{sonra}',
                         tr: 'Bu kupadan {n} tane var — kazanırsanız x{sonra} olur',
                         de: 'Du hast {n} davon — gewinne und es wird x{sonra}',
                         es: 'Tienes {n} de esta copa — gana y será x{sonra}' },
    'tour.hakBitti':   { en: 'No entries left today — next tournament in {sure}',
                         tr: 'Bugünlük hakkınız bitti — yeni turnuva {sure} sonra',
                         de: 'Heute keine Versuche mehr — nächstes Turnier in {sure}',
                         es: 'No te quedan entradas hoy — próximo torneo en {sure}' },
    'tour.bugunGirdin': { en: 'You already entered today. New cup, new chance tomorrow.',
                         tr: 'Bugün turnuvaya zaten girdiniz. Yarın yeni kupa, yeni şans.',
                         de: 'Du hast heute schon teilgenommen. Morgen neuer Pokal, neue Chance.',
                         es: 'Ya participaste hoy. Mañana, nueva copa y nueva oportunidad.' },
    'tour.elendin':    { en: 'You were knocked out — {asama}. The bracket continues.',
                         tr: 'Turnuvadan elendiniz — {asama}. Tablo oynanmaya devam ediyor.',
                         de: 'Du bist ausgeschieden — {asama}. Das Turnier läuft weiter.',
                         es: 'Has sido eliminado — {asama}. El cuadro continúa.' },
    'tour.bitti':      { en: 'Tournament over — champion {ad}', tr: 'Turnuva bitti — şampiyon {ad}',
                         de: 'Turnier beendet — Sieger {ad}',   es: 'Torneo terminado — campeón {ad}' },
    'tour.odul':       { en: 'Winner of the final takes it  ·  +2 levels',
                         tr: 'Finali kazanan alır  ·  +2 seviye',
                         de: 'Der Finalsieger erhält ihn  ·  +2 Stufen',
                         es: 'Se la lleva quien gane la final  ·  +2 niveles' },

    /* ---- turnuvada bekleme ve izleme ---- */
    'tour.macinHazir': { en: 'Your match is being prepared.', tr: 'Maçınız hazırlanıyor.',
                         de: 'Dein Match wird vorbereitet.',  es: 'Tu partida se está preparando.' },
    'tour.macinBasladi': { en: 'Your match has started.', tr: 'Maçınız başladı.',
                         de: 'Dein Match hat begonnen.',  es: 'Tu partida ha empezado.' },
    'tour.rakipBelliDegil': { en: 'You passed the {tur}. Your opponent will come out of {n} ongoing match(es) — watch them live if you like.',
                         tr: '{tur} turunu geçtiniz. Rakibiniz, devam eden {n} maçın sonucundan belli olacak — isterseniz canlı izleyin.',
                         de: 'Du hast das {tur} überstanden. Dein Gegner ergibt sich aus {n} laufenden Match(es) — sieh live zu.',
                         es: 'Pasaste {tur}. Tu rival saldrá de {n} partida(s) en curso — puedes verlas en vivo.' },
    'tour.turTamam':   { en: 'Round complete, next pairing opening…',
                         tr: 'Tur tamamlandı, sıradaki eşleşme açılıyor…',
                         de: 'Runde beendet, nächste Paarung wird geöffnet…',
                         es: 'Ronda completa, abriendo el siguiente emparejamiento…' },
    'tour.izlemeBitti': { en: 'The match you were watching ended', tr: 'İzlediğiniz maç bitti',
                         de: 'Das Match, das du gesehen hast, ist beendet', es: 'La partida que veías ha terminado' },
    'tour.onceKendi':  { en: 'Finish your own match first — then you can watch the others.',
                         tr: 'Önce kendi maçınızı bitirin — sonra diğer maçları izleyebilirsiniz.',
                         de: 'Beende zuerst dein eigenes Match — danach kannst du zuschauen.',
                         es: 'Termina tu partida primero — después podrás ver las demás.' },
    'tour.izliyorsun': { en: 'WATCHING — {ad} to move', tr: 'İZLİYORSUNUZ — {ad} oynuyor',
                         de: 'ZUSCHAUEN — {ad} ist am Zug', es: 'VIENDO — juega {ad}' },

    /* ================= KARIYER ================= */
    'kariyer.baslik':  { en: 'CAREER', tr: 'KARİYER', de: 'KARRIERE', es: 'CARRERA' },
    'kariyer.koleksiyon': { en: 'CUP COLLECTION', tr: 'KUPA KOLEKSİYONU',
                         de: 'POKALSAMMLUNG', es: 'COLECCIÓN DE COPAS' },
    'kariyer.tumunuGor': { en: 'SEE ALL →', tr: 'TÜMÜNÜ GÖR →', de: 'ALLE ANSEHEN →', es: 'VER TODO →' },
    'kariyer.siralama': { en: 'LEADERBOARD', tr: 'SIRALAMA', de: 'RANGLISTE', es: 'CLASIFICACIÓN' },
    'kariyer.hesabim': { en: 'MY ACCOUNT', tr: 'HESABIM', de: 'MEIN KONTO', es: 'MI CUENTA' },
    'kariyer.alt':     { en: 'Every match earns levels. Every 5 levels you gain a rank. Cups come only from winning the tournament of the day.',
                         tr: 'Her maç seviye kazandırır. Her 5 seviyede bir derece atlarsınız. Kupalar yalnızca günün turnuvasını kazanarak gelir.',
                         de: 'Jedes Match bringt Stufen. Alle 5 Stufen steigst du einen Rang auf. Pokale gibt es nur durch den Turniersieg des Tages.',
                         es: 'Cada partida da niveles. Cada 5 niveles subes de rango. Las copas solo se ganan en el torneo del día.' },
    'kariyer.mac':     { en: 'MATCHES',  tr: 'MAÇ',       de: 'MATCHES',  es: 'PARTIDAS' },
    'kariyer.galip':   { en: 'WINS',     tr: 'GALİBİYET', de: 'SIEGE',    es: 'VICTORIAS' },
    'kariyer.oran':    { en: 'WIN RATE', tr: 'KAZANMA',   de: 'SIEGQUOTE',es: 'RATIO' },
    'kariyer.turnuva': { en: 'TOURNAMENTS', tr: 'TURNUVA', de: 'TURNIERE', es: 'TORNEOS' },
    'kariyer.sampiyon':{ en: 'TITLES',   tr: 'ŞAMPİYONLUK', de: 'TITEL',  es: 'TÍTULOS' },
    'kariyer.seri':    { en: 'BEST STREAK', tr: 'EN İYİ SERİ', de: 'BESTE SERIE', es: 'MEJOR RACHA' },
    'kariyer.sonraki': { en: '{puan} points to level {seviye}  ·  {n} levels to {derece}',
                         tr: '{puan} puan sonra seviye {seviye}  ·  {n} seviye sonra {derece}',
                         de: 'Noch {puan} Punkte bis Stufe {seviye}  ·  {n} Stufen bis {derece}',
                         es: '{puan} puntos para el nivel {seviye}  ·  {n} niveles para {derece}' },
    'kariyer.enUst':   { en: '{puan} points to level {seviye}  ·  highest rank',
                         tr: '{puan} puan sonra seviye {seviye}  ·  en üst derece',
                         de: 'Noch {puan} Punkte bis Stufe {seviye}  ·  höchster Rang',
                         es: '{puan} puntos para el nivel {seviye}  ·  rango máximo' },

    /* ================= KOLEKSIYON ================= */
    'kol.baslik':      { en: 'COLLECTION', tr: 'KOLEKSİYON', de: 'SAMMLUNG', es: 'COLECCIÓN' },
    'kol.ozet':        { en: '{farkli} / {toplam} cups  ·  a different cup every day, again every month',
                         tr: '{farkli} / {toplam} kupa  ·  her gün ayrı bir kupa, her ay yeniden',
                         de: '{farkli} / {toplam} Pokale  ·  jeden Tag ein anderer, jeden Monat erneut',
                         es: '{farkli} / {toplam} copas  ·  una copa distinta cada día, cada mes de nuevo' },
    'kol.fazladan':    { en: '{n} extra', tr: '{n} fazladan', de: '{n} zusätzlich', es: '{n} extra' },
    'kol.bos':         { en: 'No cups yet — win the tournament of the day',
                         tr: 'Henüz kupanız yok — günün turnuvasını kazanın',
                         de: 'Noch keine Pokale — gewinne das Turnier des Tages',
                         es: 'Aún no tienes copas — gana el torneo del día' },
    'kol.sende':       { en: '{ad} — you have {n} of these', tr: '{ad} — koleksiyonunuzda {n} tane',
                         de: '{ad} — du hast {n} davon',     es: '{ad} — tienes {n} de estas' },
    'kol.bugun':       { en: "{ad} — today's tournament cup, win it and it's yours",
                         tr: '{ad} — bugünkü turnuvanın kupası, kazanırsanız sizin',
                         de: '{ad} — der Pokal des heutigen Turniers, gewinne ihn',
                         es: '{ad} — la copa del torneo de hoy, gánala y es tuya' },
    'kol.siradaki':    { en: '{ad} — next chance {tarih}', tr: '{ad} — sıradaki şans {tarih}',
                         de: '{ad} — nächste Chance {tarih}', es: '{ad} — próxima oportunidad {tarih}' },

    /* ================= AYARLAR ================= */
    'ayar.baslik':     { en: 'SETTINGS', tr: 'AYARLAR', de: 'EINSTELLUNGEN', es: 'AJUSTES' },
    'ayar.dil':        { en: 'Language', tr: 'Dil', de: 'Sprache', es: 'Idioma' },
    'ayar.dilNot':     { en: 'The whole game switches to the language you pick.',
                         tr: 'Seçtiğiniz dile göre oyunun tamamı değişir.',
                         de: 'Das ganze Spiel wechselt in die gewählte Sprache.',
                         es: 'Todo el juego cambia al idioma que elijas.' },
    'ayar.renk':       { en: 'Your piece colour', tr: 'Taş renginiz',
                         de: 'Deine Steinfarbe',  es: 'Tu color de ficha' },
    'ayar.renkNot':    { en: 'Your opponent always gets the opposite colour.',
                         tr: 'Rakip her zaman bunun tam karşıtını alır.',
                         de: 'Der Gegner erhält immer die Gegenfarbe.',
                         es: 'El rival siempre recibe el color opuesto.' },
    'ayar.ses':        { en: 'Sound', tr: 'Ses', de: 'Ton', es: 'Sonido' },
    'ayar.hatirlatma': { en: 'Daily tournament reminder', tr: 'Günlük turnuva hatırlatması',
                         de: 'Tägliche Turnier-Erinnerung', es: 'Recordatorio diario del torneo' },
    'ayar.hatirlatmaNot': { en: 'The tournament gives one entry a day and resets at midnight. We can remind you at the same time every day.',
                         tr: 'Turnuva günde tek hak verir ve gece yarısı yenilenir. İsterseniz her gün aynı saatte hatırlatalım.',
                         de: 'Das Turnier erlaubt einen Versuch pro Tag und wird um Mitternacht zurückgesetzt. Wir erinnern dich täglich zur selben Zeit.',
                         es: 'El torneo da una entrada al día y se reinicia a medianoche. Podemos recordártelo cada día a la misma hora.' },
    'ayar.hatirlatmaAcildi': { en: 'You will be reminded daily at {saat}:00',
                         tr: 'Her gün saat {saat}:00 hatırlatılacak',
                         de: 'Tägliche Erinnerung um {saat}:00 Uhr',
                         es: 'Te avisaremos cada día a las {saat}:00' },
    'ayar.izinYok':    { en: 'Notification permission denied', tr: 'Bildirim izni verilmedi',
                         de: 'Benachrichtigungen nicht erlaubt', es: 'Permiso de notificaciones denegado' },
    'ayar.gizlilik':   { en: 'Account and privacy', tr: 'Hesap ve gizlilik',
                         de: 'Konto und Datenschutz', es: 'Cuenta y privacidad' },
    'ayar.gizlilikNot':{ en: 'Your progress lives in your account on the server. The privacy notice lists exactly what is stored.',
                         tr: 'İlerlemeniz sunucudaki hesabınızda durur. Hangi verilerin tutulduğunu gizlilik metninde görebilirsiniz.',
                         de: 'Dein Fortschritt liegt in deinem Konto auf dem Server. Die Datenschutzerklärung listet alles auf.',
                         es: 'Tu progreso vive en tu cuenta del servidor. El aviso de privacidad detalla qué se guarda.' },
    'ayar.gizlilikBtn':{ en: 'PRIVACY POLICY', tr: 'GİZLİLİK POLİTİKASI',
                         de: 'DATENSCHUTZ',    es: 'POLÍTICA DE PRIVACIDAD' },
    'ayar.adKaydedildi': { en: 'Your name is saved', tr: 'Adınız kaydedildi',
                         de: 'Name gespeichert', es: 'Nombre guardado' },

    /* ================= CPU / SEVIYE ================= */
    'cpu.baslik':      { en: 'FourHit AI DIFFICULTY', tr: 'FourHit AI ZORLUĞU', de: 'FourHit AI-SCHWIERIGKEIT', es: 'DIFICULTAD FourHit AI' },
    'cpu.kolay':       { en: 'EASY',   tr: 'KOLAY',  de: 'LEICHT', es: 'FÁCIL' },
    'cpu.kolayNot':    { en: 'For beginners', tr: 'Yeni başlayanlar için',
                         de: 'Für Anfänger',  es: 'Para principiantes' },
    'cpu.orta':        { en: 'MEDIUM', tr: 'ORTA',   de: 'MITTEL', es: 'MEDIO' },
    'cpu.ortaNot':     { en: 'You need to pay attention', tr: 'Dikkatli oynamak gerek',
                         de: 'Hier musst du aufpassen',   es: 'Hay que prestar atención' },
    'cpu.zor':         { en: 'HARD',   tr: 'ZOR',    de: 'SCHWER', es: 'DIFÍCIL' },
    'cpu.zorNot':      { en: 'Full-strength search — forgives nothing',
                         tr: 'Tam güç arama — hata affetmez',
                         de: 'Suche mit voller Stärke — verzeiht nichts',
                         es: 'Búsqueda a máxima potencia — no perdona' },
    /* ULTRA marka gibi kisa bir ad; dort dilde de ULTRA kalir, alt aciklama
     * ise her dilin kendisinde: en uzun dusunme suresi, pratikte kazanilmaz. */
    'cpu.ultra':       { en: 'ULTRA', tr: 'ULTRA', de: 'ULTRA', es: 'ULTRA' },
    'cpu.ultraNot':    { en: 'Longest thinking time — nearly unbeatable',
                         tr: 'En uzun düşünme süresi — neredeyse yenilmez',
                         de: 'Längste Denkzeit — praktisch unbesiegbar',
                         es: 'Mayor tiempo de pensamiento — casi invencible' },
    /* Arama derinligi oyuncuya gosterilir: "FourHit AI: 14 hamle ileri". */
    'cpu.derinlik':    { en: 'FourHit AI: {n} moves ahead', tr: 'FourHit AI: {n} hamle ileri',
                         de: 'FourHit AI: {n} Züge voraus', es: 'FourHit AI: {n} jugadas por delante' },

    /* ================= TABLA (ARENA) ADLARI =================
     * boards.js icindeki SHAPES listesinin adlari. id'ler (klasik, piramit…)
     * kayitli ayarlarda ve ag mesajlarinda gectigi icin DEGISMEZ; yalnizca
     * ekrandaki ad buradan gelir. */
    'arena.klasik':    { en: 'CLASSIC', tr: 'KLASİK',   de: 'KLASSISCH', es: 'CLÁSICO' },
    'arena.piramit':   { en: 'PYRAMID', tr: 'PİRAMİT',  de: 'PYRAMIDE', es: 'PIRÁMIDE' },
    'arena.vadi':      { en: 'VALLEY',  tr: 'VADİ',     de: 'TAL',      es: 'VALLE' },
    'arena.merdiven':  { en: 'STAIRS',  tr: 'MERDİVEN', de: 'TREPPE',   es: 'ESCALERA' },
    'arena.kule':      { en: 'TOWERS',  tr: 'KULELER',  de: 'TÜRME',    es: 'TORRES' },
    'arena.kalkan':    { en: 'SHIELD',  tr: 'KALKAN',   de: 'SCHILD',   es: 'ESCUDO' },
    'arena.elmas':     { en: 'DIAMOND', tr: 'ELMAS',    de: 'DIAMANT',  es: 'DIAMANTE' },
    'arena.kadeh':     { en: 'GOBLET',  tr: 'KADEH',    de: 'KELCH',    es: 'COPA' },
    'arena.yelken':    { en: 'SAIL',    tr: 'YELKEN',   de: 'SEGEL',    es: 'VELA' },
    'arena.dalga':     { en: 'WAVE',    tr: 'DALGA',    de: 'WELLE',    es: 'OLA' },

    /* ================= KAZANMA SEKILLERI =================
     * "Nasil kazanilir" gosteriminde her kalibin altinda yazan ad. */
    'kazan.yatay':     { en: 'HORIZONTAL', tr: 'YATAY', de: 'WAAGERECHT', es: 'HORIZONTAL' },
    'kazan.dikey':     { en: 'VERTICAL',   tr: 'DİKEY', de: 'SENKRECHT',  es: 'VERTICAL' },
    'kazan.caprazSag': { en: 'DIAGONAL /', tr: 'ÇAPRAZ /', de: 'DIAGONAL /', es: 'DIAGONAL /' },
    'kazan.caprazSol': { en: 'DIAGONAL \\', tr: 'ÇAPRAZ \\', de: 'DIAGONAL \\', es: 'DIAGONAL \\' },
    'kazan.blok23':    { en: 'BLOCK 2x3', tr: 'BLOK 2x3', de: 'BLOCK 2x3', es: 'BLOQUE 2x3' },
    'kazan.blok32':    { en: 'BLOCK 3x2', tr: 'BLOK 3x2', de: 'BLOCK 3x2', es: 'BLOQUE 3x2' },
    'kazan.lSekli':    { en: 'L SHAPE',   tr: 'L ŞEKLİ', de: 'L-FORM',  es: 'FORMA L' },
    'kazan.lDonmus':   { en: 'L (ROTATED)', tr: 'L (DÖNMÜŞ)', de: 'L (GEDREHT)', es: 'L (GIRADA)' },
    'kazan.tSekli':    { en: 'T SHAPE',   tr: 'T ŞEKLİ', de: 'T-FORM',  es: 'FORMA T' },
    'kazan.tDonmus':   { en: 'T (ROTATED)', tr: 'T (DÖNMÜŞ)', de: 'T (GEDREHT)', es: 'T (GIRADA)' },

    /* ================= ONLINE ================= */
    'online.baglaniyor': { en: 'Connecting…', tr: 'Bağlanıyor…', de: 'Verbinden…', es: 'Conectando…' },
    'online.bagli':    { en: 'Connected to server', tr: 'Sunucuya bağlandınız',
                         de: 'Mit Server verbunden', es: 'Conectado al servidor' },
    'online.koptu':    { en: 'Connection lost, retrying…', tr: 'Bağlantı koptu, yeniden deneniyor…',
                         de: 'Verbindung verloren, neuer Versuch…', es: 'Conexión perdida, reintentando…' },
    'online.yok':      { en: 'No connection', tr: 'Bağlantı yok', de: 'Keine Verbindung', es: 'Sin conexión' },
    'online.ulasilamadi': { en: 'Could not reach the server', tr: 'Sunucuya ulaşılamadı',
                         de: 'Server nicht erreichbar', es: 'No se pudo conectar al servidor' },
    'online.hizli':    { en: 'QUICK MATCH', tr: 'HIZLI EŞLEŞME', de: 'SCHNELLES SPIEL', es: 'PARTIDA RÁPIDA' },
    'online.odaKur':   { en: 'CREATE ROOM', tr: 'ODA KUR', de: 'RAUM ERSTELLEN', es: 'CREAR SALA' },
    'online.katil':    { en: 'JOIN', tr: 'KATIL', de: 'BEITRETEN', es: 'ENTRAR' },
    'online.odaKodu':  { en: 'ROOM CODE', tr: 'ODA KODU', de: 'RAUMCODE', es: 'CÓDIGO DE SALA' },
    'online.kopyala':  { en: 'COPY', tr: 'KOPYALA', de: 'KOPIEREN', es: 'COPIAR' },
    'online.rakipAraniyor': { en: 'Looking for an opponent…', tr: 'Rakip aranıyor…',
                         de: 'Suche nach Gegner…', es: 'Buscando rival…' },
    'online.odaKuruluyor': { en: 'Creating room…', tr: 'Oda kuruluyor…',
                         de: 'Raum wird erstellt…', es: 'Creando sala…' },

    /* ================= OYUN ================= */
    'oyun.tur':        { en: 'GAME {n}', tr: 'OYUN {n}', de: 'SPIEL {n}', es: 'JUEGO {n}' },
    'oyun.sen':        { en: 'YOU', tr: 'SİZ', de: 'DU', es: 'TÚ' },
    'oyun.cpu':        { en: 'FourHit AI', tr: 'FourHit AI', de: 'FourHit AI', es: 'FourHit AI' },
    'oyun.siraSende':  { en: 'YOUR TURN', tr: 'SIRA SİZDE', de: 'DU BIST DRAN', es: 'TU TURNO' },
    'oyun.cpuDusunuyor': { en: 'FourHit AI IS THINKING…', tr: 'FourHit AI DÜŞÜNÜYOR…',
                         de: 'FourHit AI DENKT NACH…', es: 'FourHit AI ESTÁ PENSANDO…' },
    'oyun.rakipOynuyor': { en: 'OPPONENT IS PLAYING…', tr: 'RAKİP OYNUYOR…',
                         de: 'GEGNER IST AM ZUG…', es: 'EL RIVAL ESTÁ JUGANDO…' },
    'oyun.sira':       { en: 'TURN: {ad}', tr: 'SIRA: {ad}', de: 'ZUG: {ad}', es: 'TURNO: {ad}' },
    'oyun.nasil':      { en: 'HOW TO WIN', tr: 'NASIL KAZANILIR', de: 'SO GEWINNST DU', es: 'CÓMO GANAR' },
    'oyun.anladim':    { en: 'GOT IT, START', tr: 'ANLADIM, BAŞLA', de: 'VERSTANDEN, LOS', es: 'ENTENDIDO, EMPEZAR' },
    'oyun.tepki':      { en: 'SEND A REACTION', tr: 'TEPKİ GÖNDER', de: 'REAKTION SENDEN', es: 'ENVIAR REACCIÓN' },
    'oyun.sureDoldu':  { en: 'Time is up — an automatic move was played',
                         tr: 'Süre doldu — otomatik hamle oynandı',
                         de: 'Zeit abgelaufen — automatischer Zug',
                         es: 'Se acabó el tiempo — jugada automática' },

    /* ---- oyun sonu ---- */
    'son.oyunSenAldin':{ en: 'YOU TOOK THE GAME', tr: 'OYUNU SİZ ALDINIZ',
                         de: 'DU HAST DAS SPIEL', es: 'GANASTE EL JUEGO' },
    'son.oyunCpuAldi': { en: 'FourHit AI TOOK THE GAME', tr: 'OYUNU FourHit AI ALDI',
                         de: 'FourHit AI HAT DAS SPIEL', es: 'FourHit AI GANÓ EL JUEGO' },
    'son.oyunRakipAldi': { en: 'OPPONENT TOOK THE GAME', tr: 'OYUNU RAKİP ALDI',
                         de: 'GEGNER HAT DAS SPIEL', es: 'EL RIVAL GANÓ EL JUEGO' },
    'son.oyunAldi':    { en: '{ad} TOOK THE GAME', tr: 'OYUNU {ad} ALDI',
                         de: '{ad} HAT DAS SPIEL', es: '{ad} GANÓ EL JUEGO' },
    'son.macKazandin': { en: 'YOU WON THE MATCH', tr: 'MAÇI KAZANDINIZ',
                         de: 'DU HAST DAS MATCH GEWONNEN', es: 'GANASTE EL PARTIDO' },
    'son.macKaybettin':{ en: 'YOU LOST THE MATCH', tr: 'MAÇI KAYBETTİNİZ',
                         de: 'DU HAST DAS MATCH VERLOREN', es: 'PERDISTE EL PARTIDO' },
    'son.kazandi':     { en: '{ad} WON', tr: '{ad} KAZANDI', de: '{ad} GEWINNT', es: '{ad} GANÓ' },
    'son.berabere':    { en: 'DRAW', tr: 'BERABERE', de: 'UNENTSCHIEDEN', es: 'EMPATE' },
    'son.siradaki':    { en: 'Next game: new board, new arena.',
                         tr: 'Sıradaki oyun: yeni tabla, yeni arena.',
                         de: 'Nächstes Spiel: neues Brett, neue Arena.',
                         es: 'Siguiente juego: nuevo tablero, nueva arena.' },
    'son.gold':        { en: '{skor}. The next game is the GOLD ROUND — it decides the winner.',
                         tr: '{skor}. Sıradaki oyun GOLD TUR — kazananı belirler.',
                         de: '{skor}. Das nächste Spiel ist die GOLD-RUNDE — sie entscheidet.',
                         es: '{skor}. El siguiente juego es la RONDA DORADA — decide al ganador.' },
    'son.ilkGalibiyet':{ en: 'First to {n} wins takes the match.',
                         tr: 'İlk {n} galibiyete ulaşan kazandı.',
                         de: 'Wer zuerst {n} Siege hat, gewinnt.',
                         es: 'El primero en ganar {n} se lleva el partido.' },
    'son.rakipAyrildi':{ en: 'The opponent left the game.', tr: 'Rakip oyundan ayrıldı.',
                         de: 'Der Gegner hat das Spiel verlassen.', es: 'El rival abandonó la partida.' },
    'son.beraberlikAciklama': { en: 'Nobody could make {n} in a row and the longest lines were equal. The score stays; the next board comes from the arenas where no lock-up was ever measured.',
                         tr: 'Kimse {n} taşı yan yana dizemedi, en uzun diziler de eşitti. Skor değişmiyor; sıradaki tabla hiç kilitlendiği ölçülmemiş arenalardan geliyor.',
                         de: 'Niemand konnte {n} in eine Reihe bringen, und die längsten Reihen waren gleich. Der Stand bleibt; das nächste Brett stammt aus den Arenen, in denen nie eine Blockade gemessen wurde.',
                         es: 'Nadie pudo alinear {n} y las líneas más largas quedaron iguales. El marcador no cambia; el siguiente tablero sale de las arenas donde nunca se midió un bloqueo.' },
    'son.devam':       { en: 'CONTINUE', tr: 'DEVAM', de: 'WEITER', es: 'CONTINUAR' },
    'son.devamReklam': { en: 'CONTINUE (WATCH AD)', tr: 'DEVAM (REKLAM İZLE)',
                         de: 'WEITER (WERBUNG ANSEHEN)', es: 'CONTINUAR (VER ANUNCIO)' },
    'son.seriyiBitir': { en: 'END THE RUN', tr: 'SERİYİ BİTİR', de: 'LAUF BEENDEN', es: 'TERMINAR LA RACHA' },
    'son.tekrarOyna':  { en: 'PLAY AGAIN', tr: 'TEKRAR OYNA', de: 'NOCHMAL SPIELEN', es: 'JUGAR OTRA VEZ' },
    'son.rovans':      { en: 'REMATCH (WATCH AD)', tr: 'ROVANŞ (REKLAM İZLE)',
                         de: 'REVANCHE (WERBUNG)', es: 'REVANCHA (VER ANUNCIO)' },
    'son.yeniRakip':   { en: 'FIND A NEW OPPONENT', tr: 'YENİ RAKİP ARA',
                         de: 'NEUEN GEGNER SUCHEN', es: 'BUSCAR NUEVO RIVAL' },
    'son.tabloyaDon':  { en: 'Returning to the bracket — you can watch the match that decides your opponent.',
                         tr: 'Tabloya dönülüyor — rakibinizi belirleyecek maçı izleyebilirsiniz.',
                         de: 'Zurück zum Turnierbaum — sieh dir das Match an, das deinen Gegner bestimmt.',
                         es: 'Volviendo al cuadro — puedes ver la partida que decide tu rival.' },
    'son.asamaSenin':  { en: '{asama} IS YOURS', tr: '{asama} SİZİN', de: '{asama} GEHÖRT DIR', es: '{asama} ES TUYO' },
    'son.elendin':     { en: 'KNOCKED OUT', tr: 'ELENDİNİZ', de: 'AUSGESCHIEDEN', es: 'ELIMINADO' },
    'son.tabloDevam':  { en: 'The bracket keeps playing.', tr: 'Tablo oynanmaya devam ediyor.',
                         de: 'Das Turnier läuft weiter.',  es: 'El cuadro sigue jugándose.' },

    /* ================= ODULLER ================= */
    'odul.sampiyon':   { en: "TODAY'S CHAMPION", tr: 'GÜNÜN ŞAMPİYONU',
                         de: 'CHAMPION DES TAGES', es: 'CAMPEÓN DEL DÍA' },
    'odul.koleksiyonaEkle': { en: 'ADD TO COLLECTION', tr: 'KOLEKSİYONA EKLE',
                         de: 'ZUR SAMMLUNG HINZUFÜGEN', es: 'AÑADIR A LA COLECCIÓN' },
    'odul.paylas':     { en: 'SHARE', tr: 'PAYLAŞ', de: 'TEILEN', es: 'COMPARTIR' },
    'odul.kupaAlindi': { en: 'The cup for day {gun} of the month has been added to your collection.',
                         tr: 'Ayın {gun}. gününün kupası koleksiyonunuza eklendi.',
                         de: 'Der Pokal für Tag {gun} des Monats wurde deiner Sammlung hinzugefügt.',
                         es: 'La copa del día {gun} del mes se añadió a tu colección.' },
    'odul.kupaTekrar': { en: 'You now have {n} of this cup. It shows as "x{n}" in the collection.',
                         tr: 'Bu kupadan artık {n} tane var. Koleksiyonda "x{n}" olarak görünür.',
                         de: 'Du hast jetzt {n} davon. In der Sammlung steht "x{n}".',
                         es: 'Ahora tienes {n} de esta copa. Aparece como "x{n}" en la colección.' },
    'odul.seviyeAtladin': { en: 'LEVEL UP', tr: 'SEVİYE ATLADINIZ', de: 'STUFENAUFSTIEG', es: 'SUBISTE DE NIVEL' },
    'odul.dereceAtladin': { en: 'RANK UP', tr: 'DERECE ATLADINIZ', de: 'RANGAUFSTIEG', es: 'SUBISTE DE RANGO' },
    'odul.dereceOldun':{ en: 'You are now {derece} — level {seviye}.',
                         tr: 'Artık {derece} derecesindesiniz — seviye {seviye}.',
                         de: 'Du bist jetzt {derece} — Stufe {seviye}.',
                         es: 'Ahora eres {derece} — nivel {seviye}.' },
    'odul.sonrakiDerece': { en: 'Next rank in {n} levels.', tr: 'Sıradaki derece {n} seviye sonra.',
                         de: 'Nächster Rang in {n} Stufen.', es: 'Siguiente rango en {n} niveles.' },
    'odul.puanKazandin': { en: '+{n} points — {sebep}', tr: '+{n} puan — {sebep}',
                         de: '+{n} Punkte — {sebep}', es: '+{n} puntos — {sebep}' },

    /* puan sebepleri */
    'sebep.oyun':      { en: 'game won',        tr: 'oyun kazandınız',   de: 'Spiel gewonnen',   es: 'juego ganado' },
    'sebep.cpu':       { en: 'FourHit AI win',  tr: 'FourHit AI galibiyeti', de: 'Sieg gegen FourHit AI', es: 'victoria contra FourHit AI' },
    'sebep.onlineKazan': { en: 'online win',    tr: 'online galibiyet',  de: 'Online-Sieg',      es: 'victoria en línea' },
    'sebep.onlineKayip': { en: 'online match',  tr: 'online maç',        de: 'Online-Match',     es: 'partida en línea' },
    'sebep.turnuvaKatil': { en: 'tournament entry', tr: 'turnuvaya katılım', de: 'Turnierteilnahme', es: 'entrada al torneo' },
    'sebep.turnuvaCeyrek': { en: 'quarter-final', tr: 'çeyrek final',    de: 'Viertelfinale',    es: 'cuartos de final' },
    'sebep.turnuvaYari': { en: 'semi-final',    tr: 'yarı final',        de: 'Halbfinale',       es: 'semifinal' },
    'sebep.turnuvaSampiyon': { en: 'THE TITLE', tr: 'ŞAMPİYONLUK',       de: 'DER TITEL',        es: 'EL TÍTULO' },

    /* ================= ARENA (MEKAN) =================
     *
     * Her tur baska bir mekanda gecer; adi tur basinda arena kartinda
     * yazilir. boards.js'teki 'arena.*' anahtarlari TABLA SEKILLERINE
     * aittir, burasi MEKANLAR icin ayri tutuldu.
     * GOLD TUR'un adi 'oyun.gold' anahtarindan gelir, ikinci bir karsilik
     * tutulmaz. */
    'mekan.derin':     { en: 'THE DEEP', tr: 'DERİN', de: 'TIEFE', es: 'ABISMO' },
    'mekan.lav':       { en: 'LAVA',     tr: 'LAV',   de: 'LAVA',  es: 'LAVA' },
    'mekan.zirve':     { en: 'SUMMIT',   tr: 'ZİRVE', de: 'GIPFEL', es: 'CUMBRE' },
    'mekan.lobi':      { en: 'LOBBY',    tr: 'LOBİ',  de: 'LOBBY', es: 'VESTÍBULO' },

    /* ================= KARIYER DERECELERI =================
     *
     * Sekiz basamak (bkz. js/career.js). Ana menudeki serit, kariyer
     * ekrani, hesap ekrani ve siralama bu adlari gosterir. */
    'derece.cirak':    { en: 'APPRENTICE',  tr: 'ÇIRAK',        de: 'LEHRLING',      es: 'APRENDIZ' },
    'derece.acemi':    { en: 'ROOKIE',      tr: 'ACEMİ',        de: 'NEULING',       es: 'NOVATO' },
    'derece.oyuncu':   { en: 'PLAYER',      tr: 'OYUNCU',       de: 'SPIELER',       es: 'JUGADOR' },
    'derece.aday':     { en: 'CHALLENGER',  tr: 'USTA ADAYI',   de: 'ANWÄRTER',      es: 'ASPIRANTE' },
    'derece.usta':     { en: 'MASTER',      tr: 'USTA',         de: 'MEISTER',       es: 'MAESTRO' },
    'derece.kidemli':  { en: 'GRANDMASTER', tr: 'KIDEMLİ USTA', de: 'GROSSMEISTER',  es: 'GRAN MAESTRO' },
    'derece.sampiyon': { en: 'CHAMPION',    tr: 'ŞAMPİYON',     de: 'CHAMPION',      es: 'CAMPEÓN' },
    'derece.efsane':   { en: 'LEGEND',      tr: 'EFSANE',       de: 'LEGENDE',       es: 'LEYENDA' },

    /* ================= TEPKILER =================
     *
     * Oyunda sohbet yok; oyuncu kapali bir kitten secer (bkz. js/reactions.js).
     * Bunlar SOZLUK cevirisi degil, DUYGU cevirisidir: her dilde o anda
     * gercekten soylenecek sey yazilir. Yazili tepkiler balonun icinde
     * BUYUK harfle gorunur ve 1/3 genislikte bir dugmeye sigmak zorunda,
     * bu yuzden kisa tutulur. */
    'tepki.sasir':     { en: 'Whoa!',      tr: 'Şaşırdım!',   de: 'Krass!',       es: '¡Vaya!' },
    'tepki.guldum':    { en: 'Close one',  tr: 'Zor atlattım', de: 'Knapp!',      es: 'Por poco' },
    'tepki.sinir':     { en: 'Annoyed',    tr: 'Sinir',       de: 'Genervt',      es: 'Qué rabia' },
    'tepki.rahat':     { en: 'Too easy',   tr: 'Rahatım',     de: 'Ganz locker',  es: 'Qué fácil' },
    'tepki.patla':     { en: 'Mind blown', tr: 'İnanılmaz',   de: 'Unglaublich',  es: 'Alucinante' },
    'tepki.alkis':     { en: 'Nice one',   tr: 'Bravo',       de: 'Bravo',        es: 'Bravo' },
    'tepki.iyiHamle':  { en: 'NICE MOVE',  tr: 'İYİ HAMLE',   de: 'GUTER ZUG',    es: 'BIEN JUGADO' },
    'tepki.oh':        { en: 'PHEW!',      tr: 'OH!',         de: 'PUH!',         es: '¡UF!' },
    'tepki.hayir':     { en: 'NO WAY!',    tr: 'HAYIR!',      de: 'NEIN!',        es: '¡NO!' },
    'tepki.siraSende': { en: 'YOUR TURN',  tr: 'SIRA SENDE',  de: 'DEIN ZUG',     es: 'TE TOCA' },
    'tepki.birDaha':   { en: 'AGAIN!',     tr: 'BİR DAHA',    de: 'NOCHMAL!',     es: '¡OTRA VEZ!' },
    'tepki.helal':     { en: 'RESPECT',    tr: 'HELAL',       de: 'RESPEKT',      es: 'RESPETO' },
    'tepki.kalan':     { en: '{n} reactions left ({max} per game)',
                         tr: '{n} tepki hakkınız kaldı (oyun başına {max})',
                         de: 'Noch {n} Reaktionen ({max} pro Spiel)',
                         es: 'Te quedan {n} reacciones ({max} por partida)' },
    'tepki.doldu':     { en: 'No reactions left in this game',
                         tr: 'Bu oyunda tepki hakkınız doldu',
                         de: 'In diesem Spiel keine Reaktionen mehr',
                         es: 'No te quedan reacciones en esta partida' },
    'tepki.bekle':     { en: 'Hold on — {sn} s between reactions',
                         tr: 'Biraz bekleyin — tepkiler arasında {sn} sn var',
                         de: 'Moment — {sn} s zwischen den Reaktionen',
                         es: 'Espera — {sn} s entre reacciones' },

    /* ---- online bekleme ekrani ---- */
    'online.rakipAraniyorSn': { en: 'Looking for an opponent… {sn} s',
                         tr: 'Rakip aranıyor… {sn} sn',
                         de: 'Suche nach einem Gegner… {sn} s',
                         es: 'Buscando rival… {sn} s' },
    'online.rakipBulundu': { en: 'Opponent found: {kim}', tr: 'Rakip bulundu: {kim}',
                         de: 'Gegner gefunden: {kim}',   es: 'Rival encontrado: {kim}' },
    'online.arkadasBekleniyor': { en: 'Waiting for your friend', tr: 'Arkadaşınızı bekliyorsunuz',
                         de: 'Warten auf deinen Freund', es: 'Esperando a tu amigo' },
    'online.odayaKatiliniyor': { en: 'Joining the room…', tr: 'Odaya katılınıyor…',
                         de: 'Raum wird betreten…',     es: 'Entrando en la sala…' },

    /* ---- mac gecmisi ---- */
    'gecmis.bos':      { en: 'No finished matches yet. Play one and it will land here.',
                         tr: 'Henüz bitmiş bir maç yok. Bir maç oynayın, buraya düşsün.',
                         de: 'Noch keine beendeten Spiele. Spiel eins, dann steht es hier.',
                         es: 'Aún no hay partidas terminadas. Juega una y aparecerá aquí.' },
    'gecmis.oran':     { en: 'Win rate', tr: 'Kazanma', de: 'Siegquote', es: 'Victorias' },
    /* Yuzde isaretinin yeri dile gore degisir: Turkcede onde, Ingilizcede
     * arkada, Almanca ve Ispanyolcada arada bosluk vardir. */
    'gecmis.oranDeger': { en: '{n}%', tr: '%{n}', de: '{n} %', es: '{n} %' },
    /* Rozetteki tek harf: galibiyet / maglubiyet bas harfi, dile gore. */
    'gecmis.rozetG':   { en: 'W', tr: 'G', de: 'S', es: 'V' },
    'gecmis.rozetM':   { en: 'L', tr: 'M', de: 'N', es: 'D' },
    'gecmis.bugun':    { en: 'today {saat}', tr: 'bugün {saat}',
                         de: 'heute {saat}',  es: 'hoy {saat}' },
    'gecmis.dun':      { en: 'yesterday {saat}', tr: 'dün {saat}',
                         de: 'gestern {saat}',   es: 'ayer {saat}' },

    /* ---- nasil kazanilir ---- */
    'oyun.nasilDort':  { en: 'Line up 4 pieces side by side — horizontal, vertical or diagonal — and the game is yours.',
                         tr: '4 taşı yatay, dikey ya da çapraz yan yana dizerseniz turu alırsınız.',
                         de: 'Bring 4 Steine waagerecht, senkrecht oder diagonal in eine Reihe, und das Spiel gehört dir.',
                         es: 'Alinea 4 fichas en horizontal, vertical o diagonal y la partida es tuya.' },
    'oyun.nasilAlti':  { en: 'Line up 6 pieces in a STRAIGHT line (horizontal, vertical or diagonal), or build one of the BLOCK, L or T shapes, and the game is yours.',
                         tr: '6 taşı DÜZ dizerseniz (yatay, dikey ya da çapraz) veya BLOK, L, T şekillerinden birini kurarsanız turu alırsınız.',
                         de: 'Bring 6 Steine in eine GERADE Reihe (waagerecht, senkrecht oder diagonal) oder baue eine der Formen BLOCK, L oder T, und das Spiel gehört dir.',
                         es: 'Alinea 6 fichas en LÍNEA RECTA (horizontal, vertical o diagonal) o forma una de las figuras BLOQUE, L o T y la partida es tuya.' },
    /* 'oyun.oyuncu' BUYUK harfli HUD icindir; bu kucuk hali renk seridi gibi
     * cumle icinde gecen yerlerde kullanilir. */
    'oyun.oyuncuKucuk': { en: 'player {n}', tr: 'oyuncu {n}', de: 'Spieler {n}', es: 'jugador {n}' },

    /* ---- rovans daveti ---- */
    'rovans.istiyor':  { en: '{ad} wants a rematch with you.',
                         tr: '{ad} sizinle rövanş oynamak istiyor.',
                         de: '{ad} möchte eine Revanche gegen dich.',
                         es: '{ad} quiere la revancha contigo.' },

    /* ---- kupa paylasimi ---- */
    'paylas.kupa':     { en: 'I won the {ad} cup in FourHit! One entry a day — today was mine.',
                         tr: 'FourHit oyununda {ad} kupasını kazandım! Günde tek hak, bugün benimdi.',
                         de: 'Ich habe bei FourHit den {ad}-Pokal gewonnen! Ein Versuch pro Tag — heute war meiner.',
                         es: '¡He ganado la copa {ad} en FourHit! Un intento al día: hoy fue el mío.' },
    'paylas.kupaKez':  { en: 'I won the {ad} cup in FourHit ({n} times now)! One entry a day — today was mine.',
                         tr: 'FourHit oyununda {ad} kupasını kazandım ({n}. kez)! Günde tek hak, bugün benimdi.',
                         de: 'Ich habe bei FourHit den {ad}-Pokal gewonnen (schon zum {n}. Mal)! Ein Versuch pro Tag — heute war meiner.',
                         es: '¡He ganado la copa {ad} en FourHit (ya {n} veces)! Un intento al día: hoy fue el mío.' },

    /* ---- renk secici ---- */
    'ayar.renkAlindi': { en: '{ad} (taken)', tr: '{ad} (alındı)',
                         de: '{ad} (vergeben)', es: '{ad} (ocupado)' },

    /* ---- gunluk hatirlatma bildirimi (bkz. js/native.js) ---- */
    'bildirim.baslik': { en: "Today's tournament is open", tr: 'Günün turnuvası açıldı',
                         de: 'Das Turnier des Tages ist offen', es: 'El torneo del día está abierto' },
    'bildirim.govde':  { en: "Today's cup is waiting for you. One entry a day.",
                         tr: 'Bugünün kupası sizi bekliyor. Günde tek hak.',
                         de: 'Der Pokal von heute wartet auf dich. Ein Versuch pro Tag.',
                         es: 'La copa de hoy te espera. Un intento al día.' },

    /* ================= HESAP ================= */
    'hesap.baslik':    { en: 'MY ACCOUNT', tr: 'HESABIM', de: 'MEIN KONTO', es: 'MI CUENTA' },
    'hesap.konuk':     { en: 'GUEST ACCOUNT', tr: 'KONUK HESAP', de: 'GASTKONTO', es: 'CUENTA DE INVITADO' },
    'hesap.korumali':  { en: 'PROTECTED', tr: 'KORUMALI', de: 'GESCHÜTZT', es: 'PROTEGIDA' },
    'hesap.korumasiz': { en: 'UNPROTECTED', tr: 'KORUMASIZ', de: 'UNGESCHÜTZT', es: 'SIN PROTEGER' },
    'hesap.korumaliHesap': { en: 'PROTECTED ACCOUNT', tr: 'KORUMALI HESAP',
                         de: 'GESCHÜTZTES KONTO', es: 'CUENTA PROTEGIDA' },
    'hesap.konukNot':  { en: 'Your progress is on the server but tied to this device only. Set a username and password and it survives a new phone.',
                         tr: 'İlerlemeniz sunucuda duruyor ama yalnızca bu cihaza bağlı. Bir kullanıcı adı ve şifre belirlerseniz telefonunuzu değiştirseniz de kaybolmaz.',
                         de: 'Dein Fortschritt liegt auf dem Server, ist aber nur an dieses Gerät gebunden. Mit Benutzername und Passwort übersteht er einen Gerätewechsel.',
                         es: 'Tu progreso está en el servidor pero ligado solo a este dispositivo. Con usuario y contraseña sobrevive a un cambio de teléfono.' },
    'hesap.korumaliNot': { en: 'Your progress is tied to this username. Sign in on another device and your career and collection come with you.',
                         tr: 'İlerlemeniz bu kullanıcı adına bağlı. Başka bir cihazda kullanıcı adınız ve şifrenizle girerseniz kariyeriniz ve koleksiyonunuz sizinle gelir.',
                         de: 'Dein Fortschritt hängt an diesem Benutzernamen. Melde dich auf einem anderen Gerät an und alles kommt mit.',
                         es: 'Tu progreso está ligado a este usuario. Inicia sesión en otro dispositivo y tu carrera y colección te acompañan.' },
    'hesap.koru':      { en: 'PROTECT YOUR ACCOUNT', tr: 'HESABINIZI KORUYUN',
                         de: 'KONTO SCHÜTZEN', es: 'PROTEGE TU CUENTA' },
    'hesap.koruNot':   { en: 'So your career and collection come with you even if you change phones.',
                         tr: 'Telefonunuzu değiştirseniz bile kariyeriniz ve koleksiyonunuz sizinle gelsin.',
                         de: 'Damit Karriere und Sammlung auch nach einem Gerätewechsel erhalten bleiben.',
                         es: 'Para que tu carrera y colección te acompañen aunque cambies de teléfono.' },
    'hesap.kullanici': { en: 'Username', tr: 'Kullanıcı adı', de: 'Benutzername', es: 'Usuario' },
    'hesap.sifre':     { en: 'Password (at least 4)', tr: 'Şifre (en az 4)',
                         de: 'Passwort (mind. 4)', es: 'Contraseña (mínimo 4)' },
    'hesap.sifreKisa': { en: 'Password', tr: 'Şifre', de: 'Passwort', es: 'Contraseña' },
    'hesap.eskiSifre': { en: 'Old password', tr: 'Eski şifre', de: 'Altes Passwort', es: 'Contraseña actual' },
    'hesap.yeniSifre': { en: 'New password', tr: 'Yeni şifre', de: 'Neues Passwort', es: 'Nueva contraseña' },
    'hesap.kaydet':    { en: 'SAVE', tr: 'KAYDET', de: 'SPEICHERN', es: 'GUARDAR' },
    'hesap.sifreDegistir': { en: 'CHANGE YOUR PASSWORD', tr: 'ŞİFRENİZİ DEĞİŞTİRİN',
                         de: 'PASSWORT ÄNDERN', es: 'CAMBIA TU CONTRASEÑA' },
    'hesap.degistir':  { en: 'CHANGE', tr: 'DEĞİŞTİR', de: 'ÄNDERN', es: 'CAMBIAR' },
    'hesap.cikis':     { en: 'SIGN OUT ON THIS DEVICE', tr: 'BU CİHAZDAN ÇIK',
                         de: 'AUF DIESEM GERÄT ABMELDEN', es: 'CERRAR SESIÓN EN ESTE DISPOSITIVO' },
    'hesap.baskaCihaz':{ en: 'MY ACCOUNT ON ANOTHER DEVICE', tr: 'BAŞKA CİHAZDAKİ HESABIM',
                         de: 'MEIN KONTO AUF EINEM ANDEREN GERÄT', es: 'MI CUENTA EN OTRO DISPOSITIVO' },
    'hesap.baskaCihazNot': { en: 'If you created an account before, sign in here. The guest progress on this device stays separate.',
                         tr: 'Daha önce bir hesap açtıysanız buradan girin. Bu cihazdaki konuk ilerleme ayrı kalır, hesaba karışmaz.',
                         de: 'Wenn du schon ein Konto hast, melde dich hier an. Der Gastfortschritt bleibt getrennt.',
                         es: 'Si ya creaste una cuenta, inicia sesión aquí. El progreso de invitado queda aparte.' },
    'hesap.giris':     { en: 'SIGN IN', tr: 'GİRİŞ YAP', de: 'ANMELDEN', es: 'INICIAR SESIÓN' },
    'hesap.gizlilikNot': { en: 'Your password is never stored as plain text. The account only keeps your game progress; no e-mail or phone number is asked.',
                         tr: 'Şifreniz sunucuda düz metin olarak tutulmaz. Hesap yalnızca oyun ilerlemenizi saklar; e-posta ya da telefon istenmez.',
                         de: 'Dein Passwort wird nie im Klartext gespeichert. Das Konto speichert nur deinen Spielfortschritt.',
                         es: 'Tu contraseña nunca se guarda en texto plano. La cuenta solo guarda tu progreso; no se pide correo ni teléfono.' },
    'hesap.korundu':   { en: 'Your account is protected. You can now sign in from another device.',
                         tr: 'Hesabınız korundu. Artık başka cihazdan da girebilirsiniz.',
                         de: 'Dein Konto ist geschützt. Du kannst dich jetzt auch anderswo anmelden.',
                         es: 'Tu cuenta está protegida. Ya puedes entrar desde otro dispositivo.' },
    'hesap.girildi':   { en: 'Signed in — welcome {ad}.', tr: 'Hesabınıza girildi — hoş geldiniz {ad}.',
                         de: 'Angemeldet — willkommen {ad}.', es: 'Sesión iniciada — bienvenido {ad}.' },
    'hesap.sifreDegisti': { en: 'Your password was changed.', tr: 'Şifreniz değiştirildi.',
                         de: 'Dein Passwort wurde geändert.', es: 'Tu contraseña ha cambiado.' },
    'hesap.cikildi':   { en: 'Signed out. A new guest account was created on this device.',
                         tr: 'Çıkış yapıldı. Bu cihazda yeni bir konuk hesap açıldı.',
                         de: 'Abgemeldet. Auf diesem Gerät wurde ein neues Gastkonto erstellt.',
                         es: 'Sesión cerrada. Se creó una cuenta de invitado en este dispositivo.' },
    'hesap.cikisOnay': { en: 'Sign out on this device? Your progress stays in the account; you will need your username and password to return.',
                         tr: 'Bu cihazdan çıkılsın mı? İlerlemeniz hesapta kalır, geri girmek için kullanıcı adınız ve şifreniz gerekir.',
                         de: 'Auf diesem Gerät abmelden? Dein Fortschritt bleibt im Konto; zum Zurückkehren brauchst du Benutzername und Passwort.',
                         es: '¿Cerrar sesión en este dispositivo? Tu progreso queda en la cuenta; necesitarás usuario y contraseña para volver.' },
    'hesap.konukCikis':{ en: 'A guest account cannot be signed out of', tr: 'Konuk hesaptan çıkış yapılmaz',
                         de: 'Von einem Gastkonto kann man sich nicht abmelden', es: 'No se puede cerrar sesión en una cuenta de invitado' },
    'hesap.adGerek':   { en: 'Username must be at least 3 characters', tr: 'Kullanıcı adı en az 3 karakter olmalı',
                         de: 'Benutzername braucht mindestens 3 Zeichen', es: 'El usuario debe tener al menos 3 caracteres' },
    'hesap.sifreGerek':{ en: 'Password must be at least 4 characters', tr: 'Şifre en az 4 karakter olmalı',
                         de: 'Passwort braucht mindestens 4 Zeichen', es: 'La contraseña debe tener al menos 4 caracteres' },
    'hesap.ikisiGerek':{ en: 'Username and password are required', tr: 'Kullanıcı adı ve şifre gerekli',
                         de: 'Benutzername und Passwort erforderlich', es: 'Se requieren usuario y contraseña' },
    'hesap.sifreIkisi':{ en: 'Old password and a new one of at least 4 characters are required',
                         tr: 'Eski şifre ve en az 4 karakterlik yeni şifre gerekli',
                         de: 'Altes Passwort und ein neues mit mindestens 4 Zeichen erforderlich',
                         es: 'Se requiere la contraseña actual y una nueva de al menos 4 caracteres' },
    'hesap.yukleniyor':{ en: 'CONNECTING TO SERVER', tr: 'SUNUCUYA BAĞLANILIYOR',
                         de: 'VERBINDUNG ZUM SERVER', es: 'CONECTANDO AL SERVIDOR' },
    'hesap.yukleniyorNot': { en: 'Your account will appear here once it loads.',
                         tr: 'Hesabınız yüklenince burada görünecek.',
                         de: 'Dein Konto erscheint hier, sobald es geladen ist.',
                         es: 'Tu cuenta aparecerá aquí cuando cargue.' },
    'hesap.siralamaYok': { en: 'SEEDING', tr: 'SIRALAMA', de: 'RANG', es: 'PUESTO' },

    /* hesap hatalari */
    'hata.kullanici':  { en: 'Username must be 3-16 characters: letters, digits, dot and underscore.',
                         tr: 'Kullanıcı adı 3-16 karakter olmalı; harf, rakam, nokta ve alt çizgi.',
                         de: 'Benutzername 3-16 Zeichen: Buchstaben, Ziffern, Punkt und Unterstrich.',
                         es: 'El usuario debe tener 3-16 caracteres: letras, números, punto y guion bajo.' },
    'hata.sifre':      { en: 'Password must be at least 4 characters.', tr: 'Şifre en az 4 karakter olmalı.',
                         de: 'Passwort braucht mindestens 4 Zeichen.', es: 'La contraseña debe tener al menos 4 caracteres.' },
    'hata.dolu':       { en: 'That username is taken. Try another one.', tr: 'Bu kullanıcı adı alınmış. Başka bir tane deneyin.',
                         de: 'Dieser Benutzername ist vergeben. Versuche einen anderen.', es: 'Ese usuario ya existe. Prueba con otro.' },
    'hata.zaten':      { en: 'This account is already protected.', tr: 'Bu hesap zaten korumalı.',
                         de: 'Dieses Konto ist bereits geschützt.', es: 'Esta cuenta ya está protegida.' },
    'hata.hatali':     { en: 'Wrong username or password.', tr: 'Kullanıcı adı ya da şifre hatalı.',
                         de: 'Benutzername oder Passwort falsch.', es: 'Usuario o contraseña incorrectos.' },
    'hata.korumasiz':  { en: 'Protect your account first, then you can change the password.',
                         tr: 'Önce hesabınızı koruyun, sonra şifrenizi değiştirebilirsiniz.',
                         de: 'Schütze zuerst dein Konto, dann kannst du das Passwort ändern.',
                         es: 'Protege primero tu cuenta y luego podrás cambiar la contraseña.' },
    'hata.macta':      { en: 'Leave the match or tournament first.', tr: 'Önce maçtan ya da turnuvadan çıkın.',
                         de: 'Verlasse zuerst das Match oder Turnier.', es: 'Sal primero de la partida o del torneo.' },
    'hata.cokHizli':   { en: 'Too many attempts. Wait a moment.', tr: 'Çok fazla deneme. Biraz bekleyin.',
                         de: 'Zu viele Versuche. Warte kurz.', es: 'Demasiados intentos. Espera un momento.' },
    'hata.genel':      { en: 'The action could not be completed.', tr: 'İşlem tamamlanamadı.',
                         de: 'Die Aktion konnte nicht ausgeführt werden.', es: 'No se pudo completar la acción.' },

    /* ================= SIRALAMA ================= */
    'sira.baslik':     { en: 'LEADERBOARD', tr: 'SIRALAMA', de: 'RANGLISTE', es: 'CLASIFICACIÓN' },
    'sira.benim':      { en: 'Your position: #{n}', tr: 'Sıralamanız: #{n}',
                         de: 'Deine Position: #{n}', es: 'Tu posición: #{n}' },
    'sira.yok':        { en: 'You are not ranked yet — one win is enough.',
                         tr: 'Henüz sıralamada değilsiniz — bir maç kazanmak yeter.',
                         de: 'Noch nicht platziert — ein Sieg genügt.',
                         es: 'Aún no estás en la clasificación — basta una victoria.' },
    'sira.bos':        { en: 'Nobody has scored yet. Be the first.',
                         tr: 'Henüz kimse puan toplamamış. İlk siz olun.',
                         de: 'Noch keine Punkte. Sei der Erste.',
                         es: 'Todavía nadie tiene puntos. Sé el primero.' },
    'sira.alt':        { en: 'Top 50 players. Points rise with every match; the tournament pays the most.',
                         tr: 'En yüksek puanlı 50 oyuncu. Puan her maçta artar, turnuva en çok kazandırır.',
                         de: 'Die besten 50 Spieler. Punkte steigen mit jedem Match; das Turnier bringt am meisten.',
                         es: 'Los 50 mejores. Los puntos suben en cada partida; el torneo da más.' },
    'sira.kupaSayi':   { en: '{n} cups', tr: '{n} kupa', de: '{n} Pokale', es: '{n} copas' },
    'sira.turnuvaSayi':{ en: '{n} tournaments', tr: '{n} turnuva', de: '{n} Turniere', es: '{n} torneos' },

    /* ================= GECMIS ================= */
    'gecmis.baslik':   { en: 'MATCH HISTORY', tr: 'MAÇ GEÇMİŞİ', de: 'SPIELVERLAUF', es: 'HISTORIAL' },
    'gecmis.sil':      { en: 'CLEAR HISTORY', tr: 'GEÇMİŞİ SİL', de: 'VERLAUF LÖSCHEN', es: 'BORRAR HISTORIAL' },
    'gecmis.silindi':  { en: 'History cleared', tr: 'Geçmiş silindi', de: 'Verlauf gelöscht', es: 'Historial borrado' },

    /* ================= RENK SECIMI ================= */
    'renk.baslik':     { en: 'PICK YOUR COLOURS', tr: 'RENKLERİ SEÇİN',
                         de: 'FARBEN WÄHLEN', es: 'ELIGE LOS COLORES' },
    'renk.not':        { en: 'Whoever picks a colour takes it; the other player cannot choose the same one.',
                         tr: 'Bir rengi seçen oyuncu onu alır; öbür oyuncu aynı rengi seçemez.',
                         de: 'Wer eine Farbe wählt, bekommt sie; der andere Spieler kann sie nicht nehmen.',
                         es: 'Quien elige un color se lo queda; el otro jugador no puede elegir el mismo.' },
    'renk.oyuncu1':    { en: 'Player 1', tr: 'Oyuncu 1', de: 'Spieler 1', es: 'Jugador 1' },
    'renk.oyuncu2':    { en: 'Player 2', tr: 'Oyuncu 2', de: 'Spieler 2', es: 'Jugador 2' },

    /* ================= ROVANS / REKLAM ================= */
    'rovans.baslik':   { en: 'REMATCH REQUEST', tr: 'ROVANŞ İSTEĞİ', de: 'REVANCHE-ANFRAGE', es: 'PETICIÓN DE REVANCHA' },
    'rovans.kabul':    { en: 'ACCEPT', tr: 'KABUL ET', de: 'ANNEHMEN', es: 'ACEPTAR' },
    'rovans.simdiDegil': { en: 'NOT NOW', tr: 'ŞİMDİ DEĞİL', de: 'JETZT NICHT', es: 'AHORA NO' },
    'rovans.gonderildi': { en: 'Rematch request sent', tr: 'Rovanş isteği gönderildi',
                         de: 'Revanche-Anfrage gesendet', es: 'Petición de revancha enviada' },
    'reklam.baslik':   { en: 'AD', tr: 'REKLAM', de: 'WERBUNG', es: 'ANUNCIO' },
    'reklam.not':      { en: 'You can continue when the ad finishes.',
                         tr: 'Reklam bitince devam edebilirsiniz.',
                         de: 'Nach der Werbung geht es weiter.',
                         es: 'Podrás continuar cuando termine el anuncio.' },

    /* ================= SURE ================= */
    'sure.saatDk':     { en: '{s} h {d} min', tr: '{s} saat {d} dk', de: '{s} Std {d} Min', es: '{s} h {d} min' },
    'sure.dk':         { en: '{d} min', tr: '{d} dk', de: '{d} Min', es: '{d} min' },

    /* ================= GIZLILIK (client/gizlilik.html) =================
     *
     * Google Play'in sart kostugu gizlilik politikasi sayfasi. Turkcesi
     * daha once gizlilik.html icinde ASCII'ye DUZLENMEMIS dogru harflerle
     * duruyordu (ayri bir duzeltme adiminda onarilmisti); bu adimda o metin
     * AYNEN (tek sozcuk degismeden) buraya tasindi ve Ingilizce karsiligi
     * eklendi. gizlilik.html'deki yedek (JS'siz) icerik artik Ingilizce
     * (K2) - Turkce METIN KAYBOLMADI, sadece HTML'den sozluge tasindi.
     *
     * de/es BILEREK YOK - anahtarlarda de/es alani YAZILMADI (bos dize
     * olarak da birakilmadi). Gerekce: bu HUKUKI bir metin ve Almanca/
     * Ispanyolca kalite kontrolu (bugun magaza metinlerinde cikan akkusativ
     * hatasi, sarkan elips, ceviri kokusu gibi sorunlar) kendi inceleme
     * turunu hak ediyor; tek gecise sikistirilmayacak. T() yedek mekanizmasi
     * (satir[dil] || satir[VARSAYILAN]) eksik dili zaten Ingilizceyle
     * dolduruyor, yani Almanca/Ispanyolca secen oyuncu BOS degil Ingilizce
     * sayfa gorur - ekranda sonuc guvenli, sozlukte de/es icin "doldu"
     * YALANI yok. test/i18n.test.js icindeki BEKLEYEN_CEVIRI listesi bu
     * anahtarlari tek tek (desen degil) sayar ve ceviri gelince kendiliginden
     * bosalacak sekilde kurulu - bkz. o dosya. */
    'gizlilik.title':         { en: 'FourHit — Privacy Policy', tr: 'FourHit — Gizlilik Politikası',
                                de: 'FourHit — Datenschutzerklärung',
                                es: 'FourHit — Política de privacidad' },
    'gizlilik.metaAciklama':  { en: 'What data the FourHit game collects, why it collects it, and how to delete it.',
                                tr: 'FourHit oyununun hangi verileri topladığı, neden topladığı ve nasıl silineceği.',
                                de: 'Welche Daten das Spiel FourHit erhebt, warum es sie erhebt und wie man sie löscht.',
                                es: 'Qué datos recopila el juego FourHit, por qué los recopila y cómo eliminarlos.' },
    'gizlilik.geriDon':       { en: '← BACK TO GAME', tr: '← OYUNA DÖN',
                                de: '← ZURÜCK ZUM SPIEL',
                                es: '← VOLVER AL JUEGO' },
    'gizlilik.baslik':        { en: 'PRIVACY POLICY', tr: 'GİZLİLİK POLİTİKASI',
                                de: 'DATENSCHUTZERKLÄRUNG',
                                es: 'POLÍTICA DE PRIVACIDAD' },
    'gizlilik.tarih':         { en: 'FourHit — last updated: December 2, 2026',
                                tr: 'FourHit — son güncelleme: 2 Aralık 2026',
                                de: 'FourHit — zuletzt aktualisiert: 2. Dezember 2026',
                                es: 'FourHit — última actualización: 2 de diciembre de 2026' },

    'gizlilik.girisIntro':    { en: 'FourHit is a board game. It collects the minimum data needed for the game to work.',
                                tr: 'FourHit bir tahta oyunudur. Oyunun çalışması için gereken en az veriyi toplar.',
                                de: 'FourHit ist ein Brettspiel. Es erhebt die Mindestmenge an Daten, die nötig ist, damit das Spiel funktioniert.',
                                es: 'FourHit es un juego de mesa. Recopila los datos mínimos necesarios para que el juego funcione.' },
    'gizlilik.girisYok':      { en: 'There is no ad network, analytics tracker, or third-party data sharing.',
                                tr: 'Reklam ağı, analitik izleyici ve üçüncü taraf veri paylaşımı yoktur.',
                                de: 'Es gibt kein Werbenetzwerk, keinen Analyse-Tracker und keine Weitergabe von Daten an Dritte.',
                                es: 'No hay redes publicitarias, ni rastreadores de análisis, ni datos compartidos con terceros.' },
    'gizlilik.girisIstenmez': { en: 'E-mail address, phone number, location, contacts, or device identifiers (advertising ID, IMEI, etc.) are not requested.',
                                tr: 'E-posta adresi, telefon numarası, konum, rehber ya da cihaz tanımlayıcıları (reklam kimliği, IMEI vb.) istenmez.',
                                de: 'E-Mail-Adresse, Telefonnummer, Standort, Kontakte oder Gerätekennungen (Werbe-ID, IMEI usw.) werden nicht abgefragt.',
                                es: 'No se solicitan dirección de correo electrónico, número de teléfono, ubicación, contactos ni identificadores del dispositivo (ID de publicidad, IMEI, etc.).' },

    'gizlilik.topBaslik':     { en: 'DATA WE COLLECT', tr: 'TOPLANAN VERİLER',
                                de: 'WELCHE DATEN WIR ERHEBEN',
                                es: 'DATOS QUE RECOPILAMOS' },

    'gizlilik.adTerim':       { en: 'Player name.', tr: 'Oyuncu adı.',
                                de: 'Spielername.',
                                es: 'Nombre del jugador.' },
    'gizlilik.adMetin':       { en: 'The name your opponents see in the game. It does not have to be your real name and you can change it at any time.',
                                tr: 'Oyun içinde rakiplerinizin gördüğü addır. Gerçek adınız olmak zorunda değildir ve istediğiniz zaman değiştirilebilir.',
                                de: 'Der Name, den deine Gegner im Spiel sehen. Er muss nicht dein echter Name sein, und du kannst ihn jederzeit ändern.',
                                es: 'El nombre que ven tus rivales en el juego. No tiene que ser tu nombre real y puedes cambiarlo cuando quieras.' },

    'gizlilik.ilerlemeTerim': { en: 'Game progress.', tr: 'Oyun ilerlemesi.',
                                de: 'Spielfortschritt.',
                                es: 'Progreso del juego.' },
    'gizlilik.ilerlemeMetin': { en: 'Level, points, cups won, tournament entries, and match statistics. It is kept in your account so it is not lost when you change devices.',
                                tr: 'Seviye, puan, kazanılan kupalar, turnuva katılımları ve maç istatistikleri. Hesabınızda saklanır ki cihaz değiştirdiğinizde kaybolmasın.',
                                de: 'Stufe, Punkte, gewonnene Pokale, Turnierteilnahmen und Match-Statistiken. Diese Daten werden in deinem Konto gespeichert, damit sie bei einem Gerätewechsel nicht verloren gehen.',
                                es: 'Nivel, puntos, copas ganadas, entradas a torneos y estadísticas de partidas. Se guardan en tu cuenta para que no se pierdan al cambiar de dispositivo.' },

    'gizlilik.hesapTerim':    { en: 'Account information.', tr: 'Hesap bilgisi.',
                                de: 'Kontoinformationen.',
                                es: 'Información de la cuenta.' },
    'gizlilik.hesapMetin1':   { en: 'If you choose to protect your account, you set a username and password.',
                                tr: 'Hesabınızı korumayı seçerseniz bir kullanıcı adı ve şifre belirlersiniz.',
                                de: 'Wenn du dein Konto schützen möchtest, legst du einen Benutzernamen und ein Passwort fest.',
                                es: 'Si decides proteger tu cuenta, estableces un nombre de usuario y una contraseña.' },
    'gizlilik.hesapSifreVurgu': { en: 'Your password is never stored as plain text',
                                tr: 'Şifre düz metin olarak saklanmaz',
                                de: 'Dein Passwort wird nie im Klartext gespeichert',
                                es: 'Tu contraseña nunca se guarda en texto plano' },
    'gizlilik.hesapMetin2':   { en: '; only an irreversible digest of it (scrypt) is kept. If you do not protect your account, only a random key kept on your device is used.',
                                tr: '; yalnızca geri çevrilemez bir özeti (scrypt) tutulur. Hesap korumasını seçmezseniz yalnızca cihazınızda tutulan rastgele bir anahtar kullanılır.',
                                de: '; stattdessen wird nur ein nicht umkehrbarer Hashwert (scrypt) aufbewahrt. Wenn du dein Konto nicht schützt, wird nur ein zufälliger Schlüssel verwendet, der auf deinem Gerät liegt.',
                                es: '; solo se conserva un resumen irreversible de ella (scrypt). Si no proteges tu cuenta, únicamente se utiliza una clave aleatoria guardada en tu dispositivo.' },

    'gizlilik.anahtarTerim':  { en: 'Device key.', tr: 'Cihaz anahtarı.',
                                de: 'Geräteschlüssel.',
                                es: 'Clave del dispositivo.' },
    'gizlilik.anahtarMetin':  { en: 'A random number stored in your browser. It is used to recognize your account and to enforce the "one tournament entry per day" rule. It is not an advertising ID, it is not derived from your device\'s hardware, and it is not shared with other apps.',
                                tr: 'Tarayıcınızda saklanan rastgele bir sayıdır. Hesabınızı tanımak ve "günde tek turnuva hakkı" kuralını uygulamak için kullanılır. Reklam kimliği değildir, cihazın donanımından türetilmez ve başka uygulamalarla paylaşılmaz.',
                                de: 'Eine zufällige Zahl, die in deinem Browser gespeichert wird. Sie dient dazu, dein Konto wiederzuerkennen und die Regel "eine Turnierteilnahme pro Tag" durchzusetzen. Sie ist keine Werbe-ID, sie wird nicht aus der Hardware deines Geräts abgeleitet und sie wird nicht mit anderen Apps geteilt.',
                                es: 'Un número aleatorio guardado en tu navegador. Sirve para reconocer tu cuenta y para aplicar la regla de "una entrada al torneo por día". No es un ID de publicidad, no se deriva del hardware de tu dispositivo y no se comparte con otras aplicaciones.' },

    'gizlilik.gunlukTerim':   { en: 'Server logs.', tr: 'Sunucu günlükleri.',
                                de: 'Serverprotokolle.',
                                es: 'Registros del servidor.' },
    'gizlilik.gunlukMetin':   { en: "Technical records created when a connection is made (time, error messages, IP address) are kept for a short period to monitor the server's operation and prevent abuse.",
                                tr: 'Bağlantı kurulurken oluşan teknik kayıtlar (zaman, hata mesajları, IP adresi) sunucunun çalışmasını izlemek ve kötüye kullanımı engellemek için kısa süre tutulur.',
                                de: 'Technische Aufzeichnungen, die beim Verbindungsaufbau entstehen (Zeitpunkt, Fehlermeldungen, IP-Adresse), werden kurze Zeit aufbewahrt, um den Betrieb des Servers zu überwachen und Missbrauch zu verhindern.',
                                es: 'Los registros técnicos que se generan al establecer una conexión (hora, mensajes de error, dirección IP) se conservan durante poco tiempo para supervisar el funcionamiento del servidor y evitar abusos.' },

    'gizlilik.depoBaslik':    { en: 'WHERE DATA IS KEPT', tr: 'VERİLER NEREDE TUTULUR',
                                de: 'WO DIE DATEN GESPEICHERT WERDEN',
                                es: 'DÓNDE SE GUARDAN LOS DATOS' },
    'gizlilik.depoMetin':     { en: 'Game data is kept on the server that runs the game. Data is not sold, rented, or shared with vendors, advertisers, or data brokers. It is not transferred to third parties unless legally required.',
                                tr: 'Oyun verileri, oyunu işleten sunucuda tutulur. Veriler satıcılara, reklamcılara ya da veri simsarlarına satılmaz, kiralanmaz ve paylaşılmaz. Yasal bir zorunluluk olmadıkça üçüncü taraflara aktarılmaz.',
                                de: 'Die Spieldaten werden auf dem Server gespeichert, auf dem das Spiel läuft. Die Daten werden nicht an Dienstleister, Werbetreibende oder Datenhändler verkauft, vermietet oder weitergegeben. An Dritte werden sie nicht übermittelt, es sei denn, dies ist gesetzlich vorgeschrieben.',
                                es: 'Los datos del juego se guardan en el servidor que lo hace funcionar. No se venden, no se alquilan ni se comparten con proveedores, anunciantes o intermediarios de datos. No se transfieren a terceros salvo que la ley lo exija.' },

    'gizlilik.sohbetBaslik':  { en: 'CHAT AND CONTENT', tr: 'SOHBET VE İÇERİK',
                                de: 'CHAT UND INHALTE',
                                es: 'CHAT Y CONTENIDO' },
    'gizlilik.sohbetYok':     { en: 'There is no free-text chat in the game.', tr: 'Oyunda serbest metin sohbeti yoktur.',
                                de: 'Einen Freitext-Chat gibt es im Spiel nicht.',
                                es: 'En el juego no hay chat de texto libre.' },
    'gizlilik.sohbetMetin':   { en: 'Players can only choose from a predefined set of emoji and short reactions. This removes the risk of inappropriate content and harassment by design.',
                                tr: 'Oyuncular yalnızca önceden tanımlanmış emoji ve kısa tepkilerden seçebilir. Bu, uygunsuz içerik ve taciz riskini tasarım yoluyla ortadan kaldırır.',
                                de: 'Spieler können nur aus einer vorgegebenen Auswahl an Emojis und kurzen Reaktionen wählen. Das schließt das Risiko unangemessener Inhalte und Belästigung schon durch die Gestaltung aus.',
                                es: 'Los jugadores solo pueden elegir entre un conjunto predefinido de emojis y reacciones breves. Así se elimina por diseño el riesgo de contenido inapropiado y de acoso.' },

    'gizlilik.cocukBaslik':   { en: 'CHILDREN', tr: 'ÇOCUKLAR',
                                de: 'KINDER',
                                es: 'NIÑOS' },
    'gizlilik.cocukMetin':    { en: 'The game is suitable for all ages. No personal data is knowingly collected from children. The only free-text field collected is the player name; children are advised not to use their real names.',
                                tr: 'Oyun her yaş için uygundur. Çocuklardan bilerek kişisel veri toplanmaz. Toplanan tek serbest metin alanı oyuncu adıdır; çocukların gerçek adlarını yazmamaları önerilir.',
                                de: 'Das Spiel ist für jedes Alter geeignet. Von Kindern werden wissentlich keine personenbezogenen Daten erhoben. Das einzige Freitextfeld, das erfasst wird, ist der Spielername; Kindern wird empfohlen, nicht ihren echten Namen zu verwenden.',
                                es: 'El juego es apto para todas las edades. No se recopilan a sabiendas datos personales de niños. El único campo de texto libre que se recoge es el nombre del jugador; se recomienda que los niños no usen su nombre real.' },

    'gizlilik.haklarBaslik':  { en: 'YOUR RIGHTS AND DATA DELETION', tr: 'HAKLARINIZ VE VERİ SİLME',
                                de: 'DEINE RECHTE UND DATENLÖSCHUNG',
                                es: 'TUS DERECHOS Y ELIMINACIÓN DE DATOS' },

    'gizlilik.cihazSilTerim': { en: 'Deleting data on your device:', tr: 'Cihazdaki veriyi silmek:',
                                de: 'Daten auf deinem Gerät löschen:',
                                es: 'Eliminar los datos de tu dispositivo:' },
    'gizlilik.cihazSilMetin': { en: 'clearing the site data from your browser settings, or uninstalling the app, is enough.',
                                tr: 'tarayıcı ayarlarından site verilerini temizlemek ya da uygulamayı kaldırmak yeterlidir.',
                                de: 'es genügt, die Websitedaten in den Browsereinstellungen zu löschen oder die App zu deinstallieren.',
                                es: 'basta con borrar los datos del sitio desde la configuración del navegador o desinstalar la aplicación.' },

    'gizlilik.hesapSilTerim': { en: 'Deleting your account:', tr: 'Hesabı silmek:',
                                de: 'Dein Konto löschen:',
                                es: 'Eliminar tu cuenta:' },
    'gizlilik.hesapSilMetin': { en: 'you can ask for your account and all your game progress to be deleted from the server. On your request, the account record is removed entirely.',
                                tr: 'hesabınızın ve tüm oyun ilerlemenizin sunucudan silinmesini isteyebilirsiniz. Talebiniz üzerine hesap kaydı bütünüyle kaldırılır.',
                                de: 'du kannst verlangen, dass dein Konto und dein gesamter Spielfortschritt vom Server gelöscht werden. Auf deine Anfrage hin wird der Kontodatensatz vollständig entfernt.',
                                es: 'puedes solicitar que tu cuenta y todo tu progreso de juego se eliminen del servidor. A petición tuya, el registro de la cuenta se borra por completo.' },

    'gizlilik.kopyaTerim':    { en: 'Requesting a copy of your data:', tr: 'Verinizin bir kopyasını istemek:',
                                de: 'Eine Kopie deiner Daten anfordern:',
                                es: 'Solicitar una copia de tus datos:' },
    'gizlilik.kopyaMetin':    { en: 'you will be given a readable copy of the data kept in your account.',
                                tr: 'hesabınızda tutulan verilerin okunabilir bir kopyası size verilir.',
                                de: 'du erhältst eine lesbare Kopie der in deinem Konto gespeicherten Daten.',
                                es: 'recibirás una copia legible de los datos guardados en tu cuenta.' },

    'gizlilik.talepMetin':    { en: 'You can reach us at the address below for these requests. Please state your username so we can verify your account.',
                                tr: 'Bu talepler için aşağıdaki adresten ulaşabilirsiniz. Hesabınızı doğrulayabilmemiz için kullanıcı adınızı belirtin.',
                                de: 'Für diese Anliegen erreichst du uns unter der unten stehenden Adresse. Bitte gib deinen Benutzernamen an, damit wir dein Konto überprüfen können.',
                                es: 'Para estas solicitudes puedes escribirnos a la dirección que aparece abajo. Por favor, indica tu nombre de usuario para que podamos verificar tu cuenta.' },

    'gizlilik.iletisimBaslik': { en: 'CONTACT', tr: 'İLETİŞİM',
                                de: 'KONTAKT',
                                es: 'CONTACTO' },
    'gizlilik.iletisimMetin': { en: 'FourHit is developed by ASMI Software. For any privacy-related request:',
                                tr: 'FourHit, ASMI Software tarafından geliştirilir. Gizlilikle ilgili her istek için:',
                                de: 'FourHit wird von ASMI Software entwickelt. Für alle Anliegen zum Datenschutz:',
                                es: 'FourHit está desarrollado por ASMI Software. Para cualquier solicitud relacionada con la privacidad:' },
    'gizlilik.epostaEtiket':  { en: 'Email:', tr: 'E-posta:',
                                de: 'E-Mail:',
                                es: 'Correo electrónico:' },
    'gizlilik.epostaAdres':   { en: 'info@asmipos.com', tr: 'info@asmipos.com',
                                de: 'info@asmipos.com',
                                es: 'info@asmipos.com' },

    'gizlilik.degisiklikBaslik': { en: 'CHANGES', tr: 'DEĞİŞİKLİKLER',
                                de: 'ÄNDERUNGEN',
                                es: 'CAMBIOS' },
    'gizlilik.degisiklikMetin': { en: 'If this policy changes, the date above will be updated. Significant changes will be announced in the game.',
                                tr: 'Bu politika değişirse yukarıdaki tarih güncellenir. Önemli bir değişiklik olursa oyun içinde bildirilir.',
                                de: 'Wenn sich diese Erklärung ändert, wird das oben genannte Datum aktualisiert. Wesentliche Änderungen werden im Spiel bekannt gegeben.',
                                es: 'Si esta política cambia, se actualizará la fecha que aparece arriba. Los cambios importantes se anunciarán en el juego.' }
  };

  /* --------------------------------------------------------------- durum */

  let dil = VARSAYILAN;
  const dinleyiciler = [];

  function destekli(kod) {
    return DILLER.some(d => d.kod === kod) ? kod : null;
  }

  /* Cihazin dilinden ve bolgesinden en uygun dili secer. */
  function algila() {
    // 1. Oyuncu bir kez sectiyse baska hicbir seye bakilmaz.
    try {
      const kayitli = destekli(localStorage.getItem(ANAHTAR));
      if (kayitli) return kayitli;
    } catch (e) { /* depolama kapali olabilir */ }

    /* 2. ULKE. Oyun magazadan hangi ulkede indirildiyse o ulkenin diliyle
     * acilir - istenen davranis bu. Cihaz dilini once bakmak bu kurali
     * bozuyordu: Turkiye'de Ingilizce telefon siradan bir sey ve oyun
     * Ingilizce aciliyordu. */
    const ulke = ulkeBul();
    if (ulke && ULKE[ulke]) return ULKE[ulke];

    // 3. Ulke bilinmiyorsa ya da bizim dillerimizden biri degilse cihaz dili.
    const adaylar = (root.navigator && (navigator.languages || [navigator.language])) || [];
    for (const a of adaylar) {
      const k = destekli(String(a || '').slice(0, 2).toLowerCase());
      if (k) return k;
    }

    // 4. Hicbiri tutmadi: oyunun ana dili.
    return VARSAYILAN;
  }

  /* Metni getirir. Eksik anahtar Ingilizceye duser; o da yoksa anahtarin
   * kendisi doner - ekranda bos bir alan kalmaz, eksik de gorunur olur. */
  function T(anahtar, degerler) {
    const satir = M[anahtar];
    let metin = satir ? (satir[dil] || satir[VARSAYILAN]) : null;
    if (metin === null || metin === undefined) return anahtar;
    if (degerler) {
      metin = metin.replace(/\{(\w+)\}/g, (tam, ad) =>
        (degerler[ad] === undefined ? tam : degerler[ad]));
    }
    return metin;
  }

  /* Sayfadaki isaretli ogeleri doldurur. */
  function uygula(kok) {
    /* Belge yoksa (test kosusu, isci parcacigi) yapilacak bir sey yok:
     * sozluk yine kurulur, yalnizca DOM'a dokunulmaz. */
    const alan = kok || (typeof document !== 'undefined' ? document : null);
    if (!alan) return;
    alan.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = T(el.getAttribute('data-i18n'));
    });
    alan.querySelectorAll('[data-i18n-ph]').forEach(el => {
      el.setAttribute('placeholder', T(el.getAttribute('data-i18n-ph')));
    });
    alan.querySelectorAll('[data-i18n-title]').forEach(el => {
      const m = T(el.getAttribute('data-i18n-title'));
      el.setAttribute('title', m);
      el.setAttribute('aria-label', m);
    });
    /* BUYUK HARF TUZAGI: CSS text-transform: uppercase kullaniyor ve
     * Turkcede 'i' -> 'İ' olmali. Tarayici bunu ancak dogru lang ile yapar. */
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = dil;
    }
  }

  function sec(kod, kaydet) {
    const k = destekli(kod);
    if (!k) return dil;
    dil = k;
    if (kaydet !== false) { try { localStorage.setItem(ANAHTAR, k); } catch (e) {} }
    uygula();
    for (const f of dinleyiciler) { try { f(dil); } catch (e) {} }
    return dil;
  }

  function kur() { dil = algila(); uygula(); return dil; }
  function degisince(fn) { if (typeof fn === 'function') dinleyiciler.push(fn); }

  root.I18N = {
    DILLER, VARSAYILAN,
    T, sec, kur, uygula, algila, degisince,
    get dil() { return dil; },
    /* bir anahtarin tanimli olup olmadigi (gelistirme kolayligi) */
    var: (a) => !!M[a]
  };
  root.T = T;
})(typeof self !== 'undefined' ? self : this);
