/*
 * Symulator e-recepty — model fikcyjnego pacjenta: słowniki, PESEL i walidacja.
 *
 * Ten sam plik działa w trzech miejscach, dlatego jest napisany jako zwykły skrypt (bez modułów):
 *   - w programie (panel administratora i wybór pacjenta) — dołączany przez <script>,
 *   - na serwerze Google Apps Script — wklejany jako plik „Pacjent.gs”,
 *   - w testach (Node.js).
 * Po każdej zmianie tego pliku trzeba go ponownie wkleić do projektu Apps Script.
 */

var SCHEMAT_PACJENTOW = 'symulator-pacjenci/1';

// Województwo -> oddział wojewódzki NFZ (kod liczbowy jak na wydruku recepty).
var WOJEWODZTWA = [
  ['dolnośląskie', '01', 'Dolnośląski'],
  ['kujawsko-pomorskie', '02', 'Kujawsko-Pomorski'],
  ['lubelskie', '03', 'Lubelski'],
  ['lubuskie', '04', 'Lubuski'],
  ['łódzkie', '05', 'Łódzki'],
  ['małopolskie', '06', 'Małopolski'],
  ['mazowieckie', '07', 'Mazowiecki'],
  ['opolskie', '08', 'Opolski'],
  ['podkarpackie', '09', 'Podkarpacki'],
  ['podlaskie', '10', 'Podlaski'],
  ['pomorskie', '11', 'Pomorski'],
  ['śląskie', '12', 'Śląski'],
  ['świętokrzyskie', '13', 'Świętokrzyski'],
  ['warmińsko-mazurskie', '14', 'Warmińsko-Mazurski'],
  ['wielkopolskie', '15', 'Wielkopolski'],
  ['zachodniopomorskie', '16', 'Zachodniopomorski']
];

// Uprawnienia dodatkowe. S, DZ i C wynikają z danych pacjenta (wiek, ciąża) i nie są zapisywane ręcznie.
var UPRAWNIENIA = {
  AZ: 'uprawnienia z ustawy o zakazie stosowania azbestu',
  BW: 'prawo do świadczeń na podstawie decyzji gminy',
  C: 'ciężarna',
  CN: 'ciężarna nieubezpieczona',
  DN: 'dziecko nieubezpieczone do 18 r.ż.',
  DZ: 'osoba do ukończenia 18. roku życia',
  IB: 'inwalida wojenny',
  IN: 'inny niż ubezpieczony',
  IW: 'inwalida wojskowy',
  PO: 'uprawniony żołnierz służby zasadniczej lub kandydackiej',
  S: 'osoba, która ukończyła 65 r.ż.',
  UA: 'obywatel Ukrainy objęty ustawą o pomocy (opis do potwierdzenia)',
  WE: 'weteran poszkodowany',
  WP: 'żołnierz zawodowy w trakcie szkoleń i działań wojennych',
  ZK: 'honorowy zasłużony dawca krwi'
};
var UPRAWNIENIA_AUTOMATYCZNE = ['S', 'DZ', 'C'];

var IKP = ['aktywne', 'nieaktywne'];
// Wynik weryfikacji uprawnień do świadczeń (eWUŚ) w symulatorze.
var EWUS = {
  potwierdzone: 'Potwierdzone (ubezpieczony)',
  brak_potwierdzenia: 'Brak potwierdzenia',
  brak_uprawnien: 'Brak uprawnień (nieubezpieczony)'
};

var WAGI_PESEL = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3];

function _dwa(n) { return (n < 10 ? '0' : '') + n; }

function dzisISO() {
  var d = new Date();
  return d.getFullYear() + '-' + _dwa(d.getMonth() + 1) + '-' + _dwa(d.getDate());
}

function cyfraKontrolnaPesel(dziesiec) {
  var s = 0;
  for (var i = 0; i < 10; i++) s += WAGI_PESEL[i] * Number(dziesiec.charAt(i));
  return (10 - (s % 10)) % 10;
}

/** PESEL ćwiczebny: data urodzenia + 00000 (numer, który na pewno nie należy do nikogo; bez cyfry płci i kontrolnej). */
function czyPeselCwiczebny(pesel) { return /^\d{6}00000$/.test(String(pesel || '').replace(/\s/g, '')); }

/** Rozkodowanie PESEL: {ok, data:'RRRR-MM-DD', plec:'K'|'M', blad}; PESEL ćwiczebny: plec null, cwiczebny true. */
function peselInfo(pesel) {
  var p = String(pesel || '').replace(/\s/g, '');
  if (!/^\d{11}$/.test(p)) return { ok: false, blad: 'PESEL musi mieć 11 cyfr.' };
  var cwiczebny = czyPeselCwiczebny(p);
  if (!cwiczebny && cyfraKontrolnaPesel(p) !== Number(p.charAt(10))) return { ok: false, blad: 'Nieprawidłowa cyfra kontrolna numeru PESEL.' };
  var rr = Number(p.substr(0, 2)), mm = Number(p.substr(2, 2)), dd = Number(p.substr(4, 2));
  var stulecie;
  if (mm >= 81 && mm <= 92) { stulecie = 1800; mm -= 80; }
  else if (mm >= 1 && mm <= 12) { stulecie = 1900; }
  else if (mm >= 21 && mm <= 32) { stulecie = 2000; mm -= 20; }
  else if (mm >= 41 && mm <= 52) { stulecie = 2100; mm -= 40; }
  else if (mm >= 61 && mm <= 72) { stulecie = 2200; mm -= 60; }
  else return { ok: false, blad: 'Nieprawidłowy miesiąc w numerze PESEL.' };
  var rok = stulecie + rr;
  var d = new Date(Date.UTC(rok, mm - 1, dd));
  if (d.getUTCFullYear() !== rok || d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== dd)
    return { ok: false, blad: 'Nieprawidłowa data urodzenia w numerze PESEL.' };
  if (cwiczebny) return { ok: true, data: rok + '-' + _dwa(mm) + '-' + _dwa(dd), plec: null, cwiczebny: true };
  return { ok: true, data: rok + '-' + _dwa(mm) + '-' + _dwa(dd), plec: Number(p.charAt(9)) % 2 ? 'M' : 'K' };
}

/** PESEL ćwiczebny dla daty urodzenia (RRRR-MM-DD): RRMMDD + 00000. */
function generujPeselCwiczebny(dataUr) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataUr || '');
  if (!m) throw new Error('Data urodzenia w formacie RRRR-MM-DD.');
  var rok = Number(m[1]), przes = rok < 1900 ? 80 : rok < 2000 ? 0 : rok < 2100 ? 20 : rok < 2200 ? 40 : 60;
  return String(rok % 100).replace(/^(\d)$/, '0$1') + _dwa(Number(m[2]) + przes) + m[3] + '00000';
}

/** Numer PESEL zgodny z datą urodzenia i płcią; seria (0–999) losowa, jeśli nie podano. */
function generujPesel(dataUr, plec, seria) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataUr || '');
  if (!m) throw new Error('Data urodzenia w formacie RRRR-MM-DD.');
  var rok = Number(m[1]), mies = Number(m[2]);
  var przes = rok < 1900 ? 80 : rok < 2000 ? 0 : rok < 2100 ? 20 : rok < 2200 ? 40 : 60;
  if (seria === undefined || seria === null) seria = Math.floor(Math.random() * 1000);
  var cyfraPlci = Math.floor(Math.random() * 5) * 2 + (plec === 'M' ? 1 : 0);
  var s = String(seria); while (s.length < 3) s = '0' + s;
  var dz = String(rok % 100).replace(/^(\d)$/, '0$1') + _dwa(mies + przes) + m[3] + s + cyfraPlci;
  return dz + cyfraKontrolnaPesel(dz);
}

/** Wiek w pełnych latach na dany dzień (oba w formacie RRRR-MM-DD). */
function wiekNaDzien(dataUr, dzien) {
  var a = dataUr.split('-').map(Number), b = (dzien || dzisISO()).split('-').map(Number);
  var w = b[0] - a[0];
  if (b[1] < a[1] || (b[1] === a[1] && b[2] < a[2])) w--;
  return w;
}

function oddzialNfz(wojewodztwo) {
  for (var i = 0; i < WOJEWODZTWA.length; i++)
    if (WOJEWODZTWA[i][0] === wojewodztwo) return { kod: WOJEWODZTWA[i][1], nazwa: WOJEWODZTWA[i][2] + ' Oddział NFZ' };
  return null;
}

/** Uprawnienia wynikające z danych pacjenta (do podpowiedzi w formularzu recepty). */
function uprawnieniaAutomatyczne(p, dzien) {
  var u = [], info = peselInfo(p.pesel);
  if (!info.ok) return u;
  var wiek = wiekNaDzien(info.data, dzien);
  if (wiek < 18) u.push('DZ');
  if (wiek >= 65) u.push('S');
  if (p.ciaza) u.push('C');
  return u;
}

function _tekst(v) { return (v === undefined || v === null) ? '' : String(v).replace(/\s+/g, ' ').trim(); }

/**
 * Walidacja i normalizacja pacjenta.
 * Zwraca {ok, bledy:[{pole, komunikat}], pacjent} — „pacjent” to oczyszczona kopia gotowa do zapisu.
 */
function walidujPacjenta(we, dzien) {
  var b = [];
  function blad(pole, k) { b.push({ pole: pole, komunikat: k }); }
  we = we || {};
  var a = we.adres || {}, k = we.kontakt || {}, o = we.opiekun || {};
  var p = {
    id: _tekst(we.id),
    imie: _tekst(we.imie),
    nazwisko: _tekst(we.nazwisko),
    pesel: _tekst(we.pesel).replace(/\s/g, ''),
    data_urodzenia: '',
    plec: '',
    bezdomny: !!we.bezdomny,
    adres: {
      wojewodztwo: _tekst(a.wojewodztwo).toLowerCase(),
      kod_pocztowy: _tekst(a.kod_pocztowy),
      miejscowosc: _tekst(a.miejscowosc),
      ulica: _tekst(a.ulica),
      nr_domu: _tekst(a.nr_domu),
      nr_lokalu: _tekst(a.nr_lokalu)
    },
    oddzial_nfz: '',
    ikp: _tekst(we.ikp) || 'nieaktywne',
    ewus: _tekst(we.ewus) || 'potwierdzone',
    ciaza: !!we.ciaza,
    uprawnienia: [],
    kontakt: { telefon: _tekst(k.telefon), email: _tekst(k.email) },
    opiekun: { imie: _tekst(o.imie), nazwisko: _tekst(o.nazwisko) },
    notatka: _tekst(we.notatka)
  };

  var RE_NAZWA = /^[A-Za-zÀ-ÖØ-öø-žŻżŹźĆćŃńŁłŚśĄąĘęÓó' .-]{1,60}$/;
  if (!p.imie) blad('imie', 'Imię jest wymagane.');
  else if (!RE_NAZWA.test(p.imie)) blad('imie', 'Imię może zawierać tylko litery, spację, myślnik i apostrof (do 60 znaków).');
  if (!p.nazwisko) blad('nazwisko', 'Nazwisko jest wymagane.');
  else if (!RE_NAZWA.test(p.nazwisko)) blad('nazwisko', 'Nazwisko może zawierać tylko litery, spację, myślnik i apostrof (do 60 znaków).');

  var info = peselInfo(p.pesel);
  var wiek = null;
  if (!p.pesel) blad('pesel', 'PESEL jest wymagany.');
  else if (!info.ok) blad('pesel', info.blad);
  else {
    p.data_urodzenia = info.data;
    if (info.cwiczebny) {
      p.plec = _tekst(we.plec);
      if (p.plec !== 'K' && p.plec !== 'M') blad('plec', 'Dla PESEL ćwiczebnego (zakończonego 00000) wybierz płeć.');
    } else p.plec = info.plec;
    if (info.data > (dzien || dzisISO())) blad('pesel', 'Data urodzenia z numeru PESEL jest w przyszłości.');
    else wiek = wiekNaDzien(info.data, dzien);
    if (we.data_urodzenia && _tekst(we.data_urodzenia) !== info.data)
      blad('data_urodzenia', 'Data urodzenia nie zgadza się z numerem PESEL (' + info.data + ').');
    if (!info.cwiczebny && we.plec && _tekst(we.plec) !== info.plec)
      blad('plec', 'Płeć nie zgadza się z numerem PESEL (10. cyfra ' + (info.plec === 'M' ? 'nieparzysta – mężczyzna' : 'parzysta – kobieta') + ').');
  }

  if (!p.bezdomny || p.adres.wojewodztwo) {
    var odd = oddzialNfz(p.adres.wojewodztwo);
    if (!odd) blad('adres.wojewodztwo', 'Wybierz województwo.');
    else p.oddzial_nfz = odd.kod;
  }
  if (!p.bezdomny) {
    if (!/^\d{2}-\d{3}$/.test(p.adres.kod_pocztowy)) blad('adres.kod_pocztowy', 'Kod pocztowy w formacie 00-000.');
    if (!p.adres.miejscowosc) blad('adres.miejscowosc', 'Miejscowość jest wymagana.');
    if (!p.adres.nr_domu) blad('adres.nr_domu', 'Numer budynku jest wymagany.');
  } else if (p.adres.kod_pocztowy && !/^\d{2}-\d{3}$/.test(p.adres.kod_pocztowy)) {
    blad('adres.kod_pocztowy', 'Kod pocztowy w formacie 00-000.');
  }

  if (IKP.indexOf(p.ikp) < 0) blad('ikp', 'Status IKP: aktywne albo nieaktywne.');
  if (!EWUS.hasOwnProperty(p.ewus)) blad('ewus', 'Nieznany status weryfikacji eWUŚ.');
  if (p.ciaza && p.plec === 'M') blad('ciaza', 'Ciąża może dotyczyć tylko kobiety.');
  if (p.ciaza && wiek !== null && (wiek < 10 || wiek > 60)) blad('ciaza', 'Ciąża w wieku ' + wiek + ' lat – sprawdź dane.');

  var lista = Array.isArray(we.uprawnienia) ? we.uprawnienia : [];
  for (var i = 0; i < lista.length; i++) {
    var kod = _tekst(lista[i]).toUpperCase();
    if (!kod || p.uprawnienia.indexOf(kod) >= 0) continue;
    if (!UPRAWNIENIA.hasOwnProperty(kod)) blad('uprawnienia', 'Nieznane uprawnienie: ' + kod + '.');
    else if (UPRAWNIENIA_AUTOMATYCZNE.indexOf(kod) >= 0) blad('uprawnienia', 'Uprawnienie ' + kod + ' wynika z wieku lub ciąży – nie zaznaczaj go ręcznie.');
    else p.uprawnienia.push(kod);
  }
  p.uprawnienia.sort();
  if (p.uprawnienia.indexOf('CN') >= 0 && !p.ciaza) blad('uprawnienia', 'CN (ciężarna nieubezpieczona) wymaga zaznaczenia ciąży.');
  if (p.uprawnienia.indexOf('DN') >= 0 && wiek !== null && wiek >= 18) blad('uprawnienia', 'DN dotyczy tylko osób poniżej 18 lat.');
  if (wiek !== null && wiek >= 65) {
    var kolizja = p.uprawnienia.filter(function (x) { return ['CN', 'DN', 'WP'].indexOf(x) >= 0; });
    if (kolizja.length || p.ciaza) blad('uprawnienia', 'Uprawnienie S (65+) nie może współistnieć z CN, DN, DZ, WP ani C.');
  }

  if (p.kontakt.telefon && !/^\+?\d[\d ]{7,15}$/.test(p.kontakt.telefon)) blad('kontakt.telefon', 'Nieprawidłowy numer telefonu.');
  if (p.kontakt.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.kontakt.email)) blad('kontakt.email', 'Nieprawidłowy adres e-mail.');
  if ((p.opiekun.imie || p.opiekun.nazwisko) && !(p.opiekun.imie && p.opiekun.nazwisko))
    blad('opiekun', 'Podaj imię i nazwisko opiekuna.');
  if (p.notatka.length > 1000) blad('notatka', 'Notatka może mieć najwyżej 1000 znaków.');

  return { ok: b.length === 0, bledy: b, pacjent: p };
}

/** Pusta baza pacjentów. */
function nowaBazaPacjentow() {
  return { meta: { schemat: SCHEMAT_PACJENTOW, wersja: 0, zmieniono: '' }, pacjenci: [] };
}

/** Kolejny identyfikator: P001, P002, … */
function nastepneIdPacjenta(baza) {
  var max = 0;
  (baza.pacjenci || []).forEach(function (p) {
    var m = /^P(\d+)$/.exec(p.id || '');
    if (m) max = Math.max(max, Number(m[1]));
  });
  var n = String(max + 1); while (n.length < 3) n = '0' + n;
  return 'P' + n;
}

/**
 * Zastosowanie zmiany do bazy (bez zapisu). typ: 'dodaj' | 'edytuj' | 'usun'.
 * Zwraca {ok, baza, pacjent, bledy}. Nie modyfikuje przekazanej bazy.
 */
function zastosujZmiane(baza, typ, pacjent, idPacjenta, dzien) {
  var kopia = JSON.parse(JSON.stringify(baza || nowaBazaPacjentow()));
  kopia.pacjenci = kopia.pacjenci || [];
  var bledy = [], wynik = null;
  if (typ === 'usun') {
    var przed = kopia.pacjenci.length;
    kopia.pacjenci = kopia.pacjenci.filter(function (p) { return p.id !== idPacjenta; });
    if (kopia.pacjenci.length === przed) bledy.push({ pole: 'id', komunikat: 'Nie ma pacjenta ' + idPacjenta + '.' });
  } else if (typ === 'dodaj' || typ === 'edytuj') {
    var w = walidujPacjenta(pacjent, dzien);
    bledy = w.bledy;
    wynik = w.pacjent;
    if (typ === 'edytuj') {
      wynik.id = idPacjenta;
      if (!kopia.pacjenci.some(function (p) { return p.id === idPacjenta; }))
        bledy.push({ pole: 'id', komunikat: 'Nie ma pacjenta ' + idPacjenta + '.' });
    } else {
      wynik.id = nastepneIdPacjenta(kopia);
    }
    if (kopia.pacjenci.some(function (p) { return p.pesel === wynik.pesel && p.id !== wynik.id; }))
      bledy.push({ pole: 'pesel', komunikat: 'W bazie jest już pacjent z tym numerem PESEL.' });
    if (!bledy.length) {
      if (typ === 'dodaj') kopia.pacjenci.push(wynik);
      else kopia.pacjenci = kopia.pacjenci.map(function (p) { return p.id === wynik.id ? wynik : p; });
    }
  } else {
    bledy.push({ pole: 'typ', komunikat: 'Nieznany rodzaj zmiany.' });
  }
  kopia.pacjenci.sort(function (x, y) { return x.id < y.id ? -1 : x.id > y.id ? 1 : 0; });
  return { ok: bledy.length === 0, baza: kopia, pacjent: wynik, bledy: bledy };
}

/** Krótki opis pacjenta do e-maili i dziennika. */
function opisPacjenta(p) {
  if (!p) return '';
  var info = peselInfo(p.pesel);
  var wiek = info.ok ? wiekNaDzien(info.data) + ' l.' : '';
  return [p.imie + ' ' + p.nazwisko, 'PESEL ' + p.pesel, wiek, p.plec === 'K' ? 'kobieta' : p.plec === 'M' ? 'mężczyzna' : '']
    .filter(Boolean).join(', ');
}

/** Lista różnic między dwiema wersjami pacjenta (do e-maila z prośbą o zatwierdzenie edycji). */
function roznicePacjenta(stary, nowy) {
  var wynik = [];
  function porownaj(sciezka, a, b) {
    if (a && typeof a === 'object' && !Array.isArray(a)) {
      var klucze = {};
      Object.keys(a || {}).concat(Object.keys(b || {})).forEach(function (k) { klucze[k] = 1; });
      Object.keys(klucze).forEach(function (k) { porownaj(sciezka ? sciezka + '.' + k : k, a[k], (b || {})[k]); });
      return;
    }
    var sa = Array.isArray(a) ? a.join(', ') : (a === undefined ? '' : String(a));
    var sb = Array.isArray(b) ? b.join(', ') : (b === undefined ? '' : String(b));
    if (sa !== sb) wynik.push(sciezka + ': „' + sa + '” → „' + sb + '”');
  }
  porownaj('', stary || {}, nowy || {});
  return wynik;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SCHEMAT_PACJENTOW: SCHEMAT_PACJENTOW, WOJEWODZTWA: WOJEWODZTWA, UPRAWNIENIA: UPRAWNIENIA,
    UPRAWNIENIA_AUTOMATYCZNE: UPRAWNIENIA_AUTOMATYCZNE, IKP: IKP, EWUS: EWUS,
    peselInfo: peselInfo, generujPesel: generujPesel, generujPeselCwiczebny: generujPeselCwiczebny, czyPeselCwiczebny: czyPeselCwiczebny, wiekNaDzien: wiekNaDzien, oddzialNfz: oddzialNfz,
    uprawnieniaAutomatyczne: uprawnieniaAutomatyczne, walidujPacjenta: walidujPacjenta,
    nowaBazaPacjentow: nowaBazaPacjentow, nastepneIdPacjenta: nastepneIdPacjenta,
    zastosujZmiane: zastosujZmiane, opisPacjenta: opisPacjenta, roznicePacjenta: roznicePacjenta, dzisISO: dzisISO
  };
}
