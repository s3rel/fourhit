/* FourHit - oyuncu adi havuzu
 *
 * Yapay rakiplere (ve ad girmeden baglanan gercek oyunculara) buradan ad
 * verilir. Adlar "Ad S." bicimine sokulur: ad + soyadi bas harfi.
 *
 * Yazim: projenin geri kalani gibi ASCII. Bunun iki nedeni var:
 *   1. arayuzun tum metinleri ASCII, karisik yazim goze batiyor
 *   2. HUD adlari buyuk harfe cevirir; JS'in toUpperCase'i Turkce 'i' harfini
 *      'I' yapar ('İ' degil), bu yuzden ASCII tutmak yanlis gorunumu onler
 */
'use strict';

/* ---------------------------------------------------------------- Turkce */

const TR_ERKEK = [
  'Ahmet', 'Mehmet', 'Mustafa', 'Ali', 'Huseyin', 'Hasan', 'Ibrahim', 'Osman',
  'Yusuf', 'Murat', 'Omer', 'Ramazan', 'Kadir', 'Suleyman', 'Abdullah', 'Yasar',
  'Riza', 'Salih', 'Halil', 'Ismail', 'Recep', 'Fatih', 'Emre', 'Burak',
  'Serkan', 'Volkan', 'Tolga', 'Onur', 'Ozan', 'Baris', 'Cem', 'Eren',
  'Furkan', 'Gokhan', 'Hakan', 'Ilker', 'Kaan', 'Levent', 'Mert', 'Nuri',
  'Oguz', 'Polat', 'Sinan', 'Taner', 'Ufuk', 'Veysel', 'Yavuz', 'Zeki',
  'Alper', 'Arda', 'Atilla', 'Aykut', 'Baran', 'Batuhan', 'Berk', 'Berkan',
  'Bora', 'Burhan', 'Can', 'Caner', 'Cagatay', 'Cagri', 'Cihan', 'Davut',
  'Dogan', 'Dogukan', 'Efe', 'Ege', 'Ekrem', 'Emir', 'Enes', 'Engin',
  'Ercan', 'Erdem', 'Erkan', 'Ersin', 'Ertan', 'Ertugrul', 'Evren', 'Fikret',
  'Firat', 'Galip', 'Gurkan', 'Haluk', 'Harun', 'Ihsan', 'Ilhan', 'Irfan',
  'Ismet', 'Kemal', 'Kerem', 'Kerim', 'Koray', 'Korhan', 'Kubilay', 'Kursat',
  'Mahmut', 'Melih', 'Mesut', 'Metin', 'Muhammet', 'Naci', 'Nazim', 'Nedim',
  'Nihat', 'Okan', 'Oktay', 'Olcay', 'Orhan', 'Orkun', 'Ozgur', 'Ozkan',
  'Rasim', 'Resul', 'Sadik', 'Sahin', 'Sami', 'Savas', 'Sedat', 'Selami',
  'Selcuk', 'Semih', 'Serdar', 'Serhat', 'Sertac', 'Sevki', 'Soner', 'Sukru',
  'Tahsin', 'Talha', 'Tamer', 'Tarik', 'Tayfun', 'Tekin', 'Timur', 'Tuncay',
  'Tunahan', 'Turgay', 'Turgut', 'Ugur', 'Umit', 'Umut', 'Vedat', 'Vural',
  'Yalcin', 'Yakup', 'Yasin', 'Yigit', 'Yunus', 'Zafer', 'Zekeriya', 'Ziya',
  'Alperen', 'Anil', 'Ates', 'Aziz', 'Bahadir', 'Bedri', 'Behcet', 'Bekir',
  'Bilal', 'Birkan', 'Bulent', 'Cahit', 'Celal', 'Cetin', 'Cevdet', 'Coskun',
  'Cuneyt', 'Demir', 'Dervis', 'Devrim', 'Dinc', 'Edip', 'Emrah', 'Ender',
  'Erol', 'Esat', 'Ethem', 'Fahri', 'Faruk', 'Ferhat', 'Feyyaz', 'Gokay',
  'Gokmen', 'Gungor', 'Hamza', 'Hayri', 'Hidayet', 'Hikmet', 'Idris', 'Ilyas',
  'Kazim', 'Kenan', 'Kayra', 'Mirac', 'Muhsin', 'Nejat', 'Necati', 'Nurettin',
  'Omercan', 'Onder', 'Rahmi', 'Ridvan', 'Sabri', 'Sefa', 'Seref', 'Sezai',
  'Suat', 'Tanju', 'Tugrul', 'Tolgahan', 'Vahit', 'Yavuzhan', 'Yener', 'Zeynel'
];

const TR_KADIN = [
  'Fatma', 'Ayse', 'Emine', 'Hatice', 'Zeynep', 'Elif', 'Meryem', 'Sultan',
  'Zehra', 'Hanife', 'Merve', 'Esra', 'Busra', 'Buse', 'Selin', 'Derya',
  'Melis', 'Irem', 'Bade', 'Defne', 'Ilayda', 'Pinar', 'Nisan', 'Cansu',
  'Gizem', 'Sevgi', 'Yasemin', 'Beril', 'Nehir', 'Ada', 'Sude', 'Ece',
  'Seyma', 'Gulsen', 'Ozlem', 'Nilufer', 'Sibel', 'Tugba', 'Gamze', 'Dilek',
  'Hilal', 'Ebru', 'Burcu', 'Aslihan', 'Cigdem', 'Nurcan', 'Serap', 'Yeliz',
  'Asli', 'Banu', 'Basak', 'Begum', 'Belgin', 'Berna', 'Betul', 'Beyza',
  'Bilge', 'Birgul', 'Canan', 'Ceren', 'Ceyda', 'Ceylan', 'Damla', 'Deniz',
  'Didem', 'Dilara', 'Duygu', 'Ekin', 'Elvan', 'Emel', 'Esin', 'Eylul',
  'Fadime', 'Feride', 'Figen', 'Filiz', 'Funda', 'Gokce', 'Gonca', 'Gul',
  'Gulay', 'Gulcan', 'Gulden', 'Gulnur', 'Gunes', 'Hale', 'Handan', 'Havva',
  'Hayriye', 'Hazal', 'Hulya', 'Ipek', 'Isil', 'Jale', 'Kader', 'Kardelen',
  'Kevser', 'Kubra', 'Lale', 'Leyla', 'Melek', 'Melike', 'Meltem', 'Mine',
  'Muge', 'Nalan', 'Narin', 'Nazan', 'Nazli', 'Neslihan', 'Nevin', 'Nihan',
  'Nil', 'Nilay', 'Nur', 'Nuray', 'Oya', 'Pelin', 'Perihan', 'Rabia',
  'Rana', 'Reyhan', 'Rukiye', 'Sabriye', 'Sanem', 'Saadet', 'Sedef', 'Seda',
  'Selda', 'Selma', 'Sema', 'Semra', 'Senay', 'Sengul', 'Serpil', 'Sevda',
  'Sevil', 'Sevim', 'Sevinc', 'Sezen', 'Simge', 'Sinem', 'Songul', 'Suna',
  'Sura', 'Tuana', 'Tugce', 'Tulay', 'Tulin', 'Ulku', 'Umran', 'Vildan',
  'Yagmur', 'Yildiz', 'Zarife', 'Zeliha', 'Zerrin', 'Zuhal', 'Zumrut',
  'Alara', 'Arzu', 'Asuman', 'Aybike', 'Ayca', 'Aycan', 'Aygul', 'Aylin',
  'Aysel', 'Aysun', 'Azra', 'Bahar', 'Behice', 'Belma', 'Bercis', 'Berrak',
  'Beste', 'Bilgen', 'Binnur', 'Burcin', 'Cansel', 'Cemre', 'Dila', 'Doga',
  'Dudu', 'Ela', 'Elmas', 'Eda', 'Esma', 'Fahriye', 'Ferah', 'Gulsah'
];

/* ---------------------------------------------------------------- yabanci */

const YABANCI = [
  'Alex', 'Alice', 'Andrea', 'Andrei', 'Anna', 'Antonio', 'Ben', 'Bianca',
  'Boris', 'Bruno', 'Carla', 'Carlos', 'Caroline', 'Chloe', 'Clara', 'Daniel',
  'Dante', 'Dario', 'David', 'Dimitri', 'Elena', 'Elias', 'Emma', 'Enzo',
  'Erik', 'Eva', 'Fabio', 'Felix', 'Fiona', 'Franz', 'Gabriel', 'Gina',
  'Giorgio', 'Greta', 'Hana', 'Hanna', 'Hector', 'Helena', 'Henrik', 'Hugo',
  'Igor', 'Ines', 'Irina', 'Isabel', 'Ivan', 'Jack', 'Jacob', 'Jana',
  'Javier', 'Jonas', 'Julia', 'Julian', 'Kai', 'Karl', 'Katja', 'Kira',
  'Klara', 'Lars', 'Laura', 'Leo', 'Leon', 'Lena', 'Lucas', 'Luca',
  'Lucia', 'Luka', 'Maja', 'Marco', 'Maria', 'Mario', 'Mark', 'Marta',
  'Mateo', 'Matteo', 'Maya', 'Mika', 'Milan', 'Mila', 'Nadia', 'Nathan',
  'Nico', 'Nikola', 'Nina', 'Noah', 'Nora', 'Olga', 'Oliver', 'Oscar',
  'Pablo', 'Paolo', 'Pavel', 'Pedro', 'Peter', 'Petra', 'Rafael', 'Rita',
  'Robert', 'Roman', 'Sara', 'Sergei', 'Simon', 'Sofia', 'Stefan', 'Tomas',
  'Valentina', 'Vera', 'Victor', 'Yuki', 'Zara', 'Zoe'
];

function uniq(a) { return Array.from(new Set(a)); }

/* Havuz tam olarak 400 Turkce + 100 yabanci ad olacak sekilde sabitlenir. */
const TR = uniq(TR_ERKEK.concat(TR_KADIN)).slice(0, 400);
const FOREIGN = uniq(YABANCI).slice(0, 100);

if (TR.length !== 400 || FOREIGN.length !== 100) {
  throw new Error('ad havuzu eksik: TR=' + TR.length + ' FOREIGN=' + FOREIGN.length);
}

// soyadi bas harfi (Turkce alfabede olmayan Q, W, X yok)
const INITIAL = 'ABCDEFGHIJKLMNOPRSTUVYZ'.split('');

module.exports = { TR, FOREIGN, INITIAL };
