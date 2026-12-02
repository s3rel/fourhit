/* FourHit - hesap deposu testleri
 *
 *   node --test test/
 *
 * Burada sinanan sey "kod calisiyor mu" degil, OYUNCUNUN KAYBETMEMESI
 * gereken seyler: hesabin diskte kalmasi, sifrenin dogrulanmasi, gunluk
 * turnuva hakkinin ikinci bir sekmeyle yenilenememesi.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const Accounts = require('../server/accounts.js');
const Career = require('../client/js/career.js');

function gecici() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fourhit-test-'));
  return path.join(d, 'accounts.json');
}

test('konuk hesap acilir ve anahtariyla geri bulunur', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc, key } = db.create('AYSE', 'altin');
  assert.equal(acc.name, 'AYSE');
  assert.equal(acc.xp, 0);
  assert.ok(key.length >= 32);

  assert.equal(db.auth(acc.id, key).id, acc.id);
  assert.equal(db.auth(acc.id, 'yanlis'), null, 'yanlis anahtar kabul edilmemeli');
  assert.equal(db.auth('h000000', key), null, 'anahtar baska hesaba baglanmamali');
});

test('hesap diske yazilir ve yeniden acilista geri gelir', () => {
  const file = gecici();
  const db = Accounts.open({ file });
  const { acc, key } = db.create('MERT');
  db.addXp(acc, 'onlineKazan');
  db.awardCup(acc, 'k07');
  assert.equal(db.flush(), true);

  const db2 = Accounts.open({ file });          // sunucu yeniden baslatildi
  const geri = db2.auth(acc.id, key);
  assert.ok(geri, 'hesap yeniden aciliste bulunmali');
  assert.equal(geri.name, 'MERT');
  assert.equal(geri.xp, Career.XP.onlineKazan);
  assert.equal(geri.cups.k07, 1);
});

test('yarim kalmis yazma dosyayi bozmaz', () => {
  const file = gecici();
  const db = Accounts.open({ file });
  const { acc } = db.create('ZEYNEP');
  db.addXp(acc, 'onlineKazan');
  db.flush();
  // yazma sirasinda kesinti olsaydi .tmp kalirdi; asil dosya saglam olmali
  assert.equal(fs.existsSync(file + '.tmp'), false, 'gecici dosya temizlenmeli');
  const o = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(o.accounts.length, 1);
});

test('bozuk dosya yedeklenir, sunucu yine de acilir', () => {
  const file = gecici();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{bu json degil');
  const db = Accounts.open({ file });
  assert.equal(db.size, 0, 'bozuk dosya bos depo ile acilmali');
  const { acc } = db.create('YENI');
  assert.ok(acc.id);
});

test('hesabi koruma: kullanici adi + sifre baglanir, ilerleme korunur', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc } = db.create('KAAN');
  db.addXp(acc, 'onlineKazan');
  const xpOnce = acc.xp;

  assert.deepEqual(db.claim(acc, 'ka', '1234'), { err: 'kullanici' }, 'kisa ad reddedilmeli');
  assert.deepEqual(db.claim(acc, 'kaan', '12'), { err: 'sifre' }, 'kisa sifre reddedilmeli');

  assert.equal(db.claim(acc, 'Kaan', 'gizli123').ok, true);
  assert.equal(acc.user, 'kaan', 'kullanici adi kucuk harfe sabitlenmeli');
  assert.equal(acc.xp, xpOnce, 'koruma ilerlemeyi silmemeli');
  assert.equal(db.claim(acc, 'kaan2', 'gizli123').err, 'zaten');

  const { acc: b } = db.create('BASKASI');
  assert.equal(db.claim(b, 'KAAN', 'baska').err, 'dolu', 'ayni ad ikinci kez alinamaz');
});

test('baska cihazdan giris: dogru sifre yeni anahtar verir, yanlis vermez', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc, key } = db.create('ELIF');
  db.claim(acc, 'elif', 'parola1');

  assert.equal(db.login('elif', 'yanlis').err, 'hatali');
  assert.equal(db.login('yokboyle', 'parola1').err, 'hatali');

  const r = db.login('ELIF', 'parola1');
  assert.equal(r.ok, true);
  assert.notEqual(r.key, key, 'her cihaza ayri anahtar');
  assert.equal(db.auth(acc.id, r.key).id, acc.id, 'yeni cihaz girebilmeli');
  assert.equal(db.auth(acc.id, key).id, acc.id, 'eski cihaz da calismaya devam etmeli');
});

test('cikis yalnizca o cihazin anahtarini dusurur', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc, key } = db.create('OKAN');
  db.claim(acc, 'okan', 'parola1');
  const ikinci = db.login('okan', 'parola1').key;

  assert.equal(db.revoke(acc, key), true);
  assert.equal(db.auth(acc.id, key), null, 'cikis yapan cihaz dusmeli');
  assert.equal(db.auth(acc.id, ikinci).id, acc.id, 'diger cihaz etkilenmemeli');
});

test('sifre degistirme eskisini bilmeyi gerektirir', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc } = db.create('SEDA');
  assert.equal(db.changePass(acc, 'x', 'y').err, 'korumasiz');
  db.claim(acc, 'seda', 'eski1234');
  assert.equal(db.changePass(acc, 'yanlis', 'yeni1234').err, 'hatali');
  assert.equal(db.changePass(acc, 'eski1234', 'yeni1234').ok, true);
  assert.equal(db.login('seda', 'yeni1234').ok, true);
  assert.equal(db.login('seda', 'eski1234').err, 'hatali');
});

test('gunluk turnuva hakki hesaba baglidir, ikinci kez girilemez', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc } = db.create('BURAK');
  const gun = '2026-12-02';

  assert.equal(db.canEnter(acc, gun), true);
  db.markEntered(acc, gun);
  assert.equal(db.canEnter(acc, gun), false, 'ayni gun ikinci hak verilmemeli');
  assert.equal(db.canEnter(acc, '2026-12-03'), true, 'ertesi gun yeniden acilmali');
  assert.equal(acc.stats.turnuva, 1);

  db.markEntered(acc, gun);                      // tekrar cagrilirsa sayac sismemeli
  assert.equal(acc.stats.turnuva, 1);
});

test('sampiyonluk kupayi verir ve gunu kapatir', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc } = db.create('IREM');
  const gun = '2026-12-02';
  db.markEntered(acc, gun);
  assert.equal(db.markWon(acc, gun, 'k02'), 1);
  assert.equal(acc.days[gun].kupa, 'k02');
  assert.equal(acc.stats.turnuvaGalip, 1);
  assert.equal(db.markWon(acc, gun, 'k02'), 2, 'ayni kupa tekrar kazanilabilir (gelecek ay)');
});

test('puani sunucu belirler: istemci miktar soyleyemez', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc } = db.create('CAN');

  const r = db.addXp(acc, 'onlineKazan');
  assert.equal(r.gain, Career.XP.onlineKazan);
  assert.equal(acc.xp, Career.XP.onlineKazan);

  assert.equal(db.addXp(acc, 'uydurma-sebep'), null, 'bilinmeyen sebep puan vermemeli');
  assert.equal(db.addXp(acc, 'cpu', 'hard').gain, Career.XP.cpuKazan.hard);
  assert.equal(acc.xp, Career.XP.onlineKazan + Career.XP.cpuKazan.hard);
});

test('sampiyonluk her seviyede tam iki seviye atlatir', () => {
  const db = Accounts.open({ file: gecici() });
  for (const baslangic of [0, 2500, 48000]) {
    const { acc } = db.create('TEST');
    acc.xp = baslangic;
    const once = Career.levelFromXp(acc.xp).level;
    db.addXp(acc, 'turnuvaSampiyon');
    assert.equal(Career.levelFromXp(acc.xp).level, once + 2,
      baslangic + ' puanda sampiyonluk tam iki seviye atlatmali');
  }
});

test('eski cihaz verisi bir kez aktarilir, sonra sunucu ezilemez', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc } = db.create('ESKI');
  assert.equal(db.migrate(acc, { xp: 12000, cups: { k01: 2 }, stats: { mac: 40, galip: 25 } }), true);
  assert.equal(acc.xp, 12000);
  assert.equal(acc.cups.k01, 2);
  assert.equal(acc.stats.mac, 40);

  // ikinci aktarma denemesi (hile girisimi) yok sayilmali
  assert.equal(db.migrate(acc, { xp: 9999999 }), false);
  assert.equal(acc.xp, 12000);
});

test('aktarmada sinir disi degerler kirpilir', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc } = db.create('ABARTI');
  db.migrate(acc, { xp: 1e12, cups: { k01: 1e9 }, stats: { mac: -5 } });
  assert.equal(acc.xp, 5000000);
  assert.equal(acc.cups.k01, 999);
  assert.equal(acc.stats.mac, 0);
});

test('siralama puana gore dizilir ve hic oynamayani gostermez', () => {
  const db = Accounts.open({ file: gecici() });
  const a = db.create('BIR').acc, b = db.create('IKI').acc;
  db.create('UC');                                   // hic puan almadi
  a.xp = 5000; b.xp = 9000;

  const liste = db.top(10);
  assert.equal(liste.length, 2, 'puansiz hesap listede olmamali');
  assert.equal(liste[0].name, 'IKI');
  assert.equal(liste[0].sira, 1);
  assert.equal(liste[1].name, 'BIR');
  assert.equal(db.rankOf(b), 1);
  assert.equal(db.rankOf(a), 2);
});

test('gun kayitlari sinirsiz birikmez', () => {
  const db = Accounts.open({ file: gecici() });
  const { acc } = db.create('UZUN');
  for (let i = 0; i < 450; i++) {
    const d = new Date(2024, 0, 1 + i);
    db.markEntered(acc, d.toISOString().slice(0, 10));
  }
  assert.ok(Object.keys(acc.days).length <= 400, 'eski gunler budanmali');
});
