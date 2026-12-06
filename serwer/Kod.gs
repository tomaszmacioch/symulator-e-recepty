/*
 * Symulator e-recepty — serwer administracji pacjentów (Google Apps Script).
 * Licencje programu i klucze danych: Licencje.gs (ten sam projekt).
 *
 * Zadania:
 *   1. logowanie administratora: adres e-mail + 8-cyfrowy kod wysłany na ten adres,
 *   2. przyjmowanie zgłoszeń zmian w bazie pacjentów (dodanie, edycja, usunięcie),
 *   3. dla KAŻDEJ zmiany: 8-cyfrowy kod zatwierdzenia wysyłany na adres właściciela,
 *   4. po wpisaniu kodu: zapis nowej wersji pacjenci.json w repozytorium GitHub.
 *
 * Projekt Apps Script jest powiązany z arkuszem Google (kolejka zmian i dziennik).
 * Pliki projektu: Kod.gs (ten plik), Pacjent.gs (kopia wspolne/pacjent.js), appsscript.json.
 * Konfiguracja we „Właściwościach skryptu” — patrz serwer/README.md.
 */

var WERSJA_SERWERA = '1.1.0';
var WAZNOSC_KODU_LOGOWANIA_MIN = 10;
var WAZNOSC_KODU_ZMIANY_MIN = 30;
var WAZNOSC_SESJI_GODZ = 8;
var MAKS_PROB_KODU = 5;
var LIMIT_KODOW_NA_15_MIN = 5;

var ARKUSZ_ZMIAN = 'Zmiany';
var ARKUSZ_DZIENNIKA = 'Dziennik';
var KOLUMNY_ZMIAN = ['id', 'zgloszono', 'autor', 'typ', 'id_pacjenta', 'opis', 'dane', 'status',
  'kod_hash', 'kod_sol', 'kod_wygasa', 'proby', 'rozstrzygnieto', 'commit'];

// ------------------------------------------------------------------ wejście HTTP
function doGet() {
  return odpowiedz_({ ok: true, usluga: 'Symulator e-recepty – administracja i licencje', wersja: WERSJA_SERWERA });
}

function doPost(e) {
  var wynik;
  try {
    var z = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var akcja = AKCJE[z.akcja] || (typeof AKCJE_LICENCJI !== 'undefined' ? AKCJE_LICENCJI[z.akcja] : null);
    if (!akcja) throw blad_('NIEZNANA_AKCJA', 'Nieznana akcja.');
    wynik = akcja(z);
    wynik.ok = true;
  } catch (err) {
    if (!err.kod) console.error(err && err.stack ? err.stack : err);
    wynik = { ok: false, kod: err.kod || 'BLAD_SERWERA', komunikat: err.kod ? err.message : 'Wewnętrzny błąd serwera.' };
    if (err.bledy) wynik.bledy = err.bledy;
  }
  return odpowiedz_(wynik);
}

var AKCJE = {
  logowanie_start: akcjaLogowanieStart_,
  logowanie_kod: akcjaLogowanieKod_,
  sesja: function (z) { var s = sesja_(z.token); return { email: s.email, wlasciciel: s.email === konfig_().wlasciciel, wygasa: s.wygasa }; },
  wyloguj: akcjaWyloguj_,
  pacjenci: function (z) { sesja_(z.token); var f = wczytajPlik_(); return { baza: f.baza }; },
  zglos: akcjaZglos_,
  zatwierdz: akcjaZatwierdz_,
  nowy_kod: akcjaNowyKod_,
  anuluj: akcjaAnuluj_,
  oczekujace: akcjaOczekujace_
};

// ------------------------------------------------------------------ konfiguracja
function konfig_() {
  var p = PropertiesService.getScriptProperties();
  var admini = [];
  try { admini = JSON.parse(p.getProperty('ADMINI') || '[]'); } catch (e) { admini = []; }
  var wl = (p.getProperty('WLASCICIEL') || 'tomasz.macioch@tommacmed.com').trim().toLowerCase();
  return {
    githubToken: (p.getProperty('GITHUB_TOKEN') || '').replace(/[\s"']/g, ''),
    repo: p.getProperty('GITHUB_REPO') || 'tomaszmacioch/symulator-e-recepty',
    galaz: p.getProperty('GITHUB_GALAZ') || 'main',
    plik: p.getProperty('PLIK_PACJENTOW') || 'pacjenci.json',
    wlasciciel: wl,
    // Na razie loguje się tylko właściciel; lista ADMINI pozwoli w przyszłości dopisać kolejne adresy.
    admini: [wl].concat(admini.map(function (a) { return String(a).trim().toLowerCase(); }))
  };
}

// ------------------------------------------------------------------ akcje
function akcjaLogowanieStart_(z) {
  var email = String(z.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw blad_('ZLY_EMAIL', 'Podaj prawidłowy adres e-mail.');
  // Odpowiedź jest taka sama dla adresu spoza listy — nie zdradzamy, kto jest administratorem.
  if (konfig_().admini.indexOf(email) < 0) {
    dziennik_(email, 'logowanie_odrzucone', 'adres spoza listy administratorów');
    return { wyslano: true, waznoscMin: WAZNOSC_KODU_LOGOWANIA_MIN };
  }
  return zablokowane_(function () {
    sprawdzLimitKodow_(email);
    var kod = nowyKod_();
    var sol = losowyHex_(16);
    zapiszWlasciwosc_('logowanie_' + skrot_(email), {
      hash: skrot_(sol + kod), sol: sol, wygasa: Date.now() + WAZNOSC_KODU_LOGOWANIA_MIN * 60000, proby: 0
    });
    MailApp.sendEmail({
      to: email,
      subject: 'Symulator e-recepty – kod logowania: ' + kod,
      body: 'Kod logowania do panelu administratora Symulatora e-recepty:\n\n    ' + kod + '\n\n' +
        'Kod jest ważny ' + WAZNOSC_KODU_LOGOWANIA_MIN + ' minut. Jeśli to nie Ty próbujesz się zalogować, zignoruj tę wiadomość.',
      name: 'Symulator e-recepty'
    });
    dziennik_(email, 'logowanie_kod_wyslany', '');
    return { wyslano: true, waznoscMin: WAZNOSC_KODU_LOGOWANIA_MIN };
  });
}

function akcjaLogowanieKod_(z) {
  var email = String(z.email || '').trim().toLowerCase();
  return zablokowane_(function () {
    var klucz = 'logowanie_' + skrot_(email);
    sprawdzKod_(klucz, z.kod, czytajWlasciwosc_(klucz));
    usunWlasciwosc_(klucz);
    var token = losowyHex_(32);
    var wygasa = Date.now() + WAZNOSC_SESJI_GODZ * 3600000;
    zapiszWlasciwosc_('sesja_' + skrot_(token), { email: email, wygasa: wygasa });
    dziennik_(email, 'zalogowano', '');
    return { token: token, email: email, wlasciciel: email === konfig_().wlasciciel, wygasa: wygasa };
  });
}

function akcjaWyloguj_(z) {
  if (z.token) usunWlasciwosc_('sesja_' + skrot_(String(z.token)));
  return {};
}

function akcjaZglos_(z) {
  var s = sesja_(z.token);
  var k = konfig_();
  var typ = String(z.typ || '');
  var plik = wczytajPlik_();
  var w = zastosujZmiane(plik.baza, typ, z.pacjent, z.id_pacjenta, dzisISO());
  if (!w.ok) { var e = blad_('BLEDNE_DANE', 'Popraw dane pacjenta.'); e.bledy = w.bledy; throw e; }

  var stary = typ === 'dodaj' ? null : znajdzPacjenta_(plik.baza, z.id_pacjenta);
  var nazwaTypu = { dodaj: 'dodanie pacjenta', edytuj: 'edycja pacjenta', usun: 'usunięcie pacjenta' }[typ];
  var szczegoly;
  if (typ === 'dodaj') szczegoly = opisPelny_(w.pacjent);
  else if (typ === 'edytuj') {
    var roz = roznicePacjenta(stary, w.pacjent);
    if (!roz.length) throw blad_('BRAK_ZMIAN', 'Dane pacjenta nie zostały zmienione.');
    szczegoly = roz.join('\n');
  } else szczegoly = opisPelny_(stary);
  var opis = nazwaTypu + ': ' + opisPacjenta(typ === 'usun' ? stary : w.pacjent);

  return zablokowane_(function () {
    sprawdzLimitKodow_(k.wlasciciel);
    // Litera na początku i „h:” przy skrótach — żeby arkusz nie zamienił wartości na daty ani liczby.
    var id = 'Z' + Utilities.formatDate(new Date(), 'Europe/Warsaw', 'yyyyMMdd-HHmmss') + '-' + losowyHex_(2);
    var kod = nowyKod_();
    var sol = losowyHex_(16);
    var wygasa = Date.now() + WAZNOSC_KODU_ZMIANY_MIN * 60000;
    dopiszZmiane_({
      id: id, zgloszono: new Date().toISOString(), autor: s.email, typ: typ,
      id_pacjenta: typ === 'dodaj' ? '' : String(z.id_pacjenta || ''), opis: opis,
      dane: JSON.stringify(typ === 'usun' ? null : w.pacjent), status: 'oczekuje',
      kod_hash: 'h:' + skrot_(sol + kod), kod_sol: 'h:' + sol, kod_wygasa: wygasa, proby: 0, rozstrzygnieto: '', commit: ''
    });
    wyslijKodZmiany_(k.wlasciciel, s.email, opis, szczegoly, kod);
    dziennik_(s.email, 'zgloszono', id + ' ' + opis);
    return { id: id, opis: opis, wyslanoDo: maskujEmail_(k.wlasciciel), waznoscMin: WAZNOSC_KODU_ZMIANY_MIN };
  });
}

function akcjaZatwierdz_(z) {
  var s = sesja_(z.token);
  var k = konfig_();
  if (s.email !== k.wlasciciel) throw blad_('BRAK_UPRAWNIEN', 'Zmiany zatwierdza tylko właściciel aplikacji.');
  return zablokowane_(function () {
    var r = znajdzZmiane_(z.id);
    if (r.zmiana.status !== 'oczekuje') throw blad_('ZMIANA_ROZSTRZYGNIETA', 'Ta zmiana ma już status: ' + r.zmiana.status + '.');
    try {
      sprawdzKod_(null, z.kod, { hash: String(r.zmiana.kod_hash).replace(/^h:/, ''), sol: String(r.zmiana.kod_sol).replace(/^h:/, ''), wygasa: Number(r.zmiana.kod_wygasa), proby: Number(r.zmiana.proby) },
        function (proby) { ustawPola_(r.wiersz, { proby: proby }); });
    } catch (e) {
      if (e.kod === 'KOD_WYGASL' || e.kod === 'ZA_DUZO_PROB') ustawPola_(r.wiersz, { status: e.kod === 'KOD_WYGASL' ? 'kod_wygasl' : 'zablokowana' });
      throw e;
    }
    // Zmianę stosujemy do aktualnej wersji pliku (mogła się zmienić od zgłoszenia).
    var plik = wczytajPlik_();
    var dane = r.zmiana.dane ? JSON.parse(r.zmiana.dane) : null;
    var w = zastosujZmiane(plik.baza, r.zmiana.typ, dane, r.zmiana.id_pacjenta || null, dzisISO());
    if (!w.ok) {
      ustawPola_(r.wiersz, { status: 'konflikt', rozstrzygnieto: new Date().toISOString() });
      var e2 = blad_('KONFLIKT', 'Zmiany nie da się zastosować do aktualnej bazy (zmieniła się od zgłoszenia).');
      e2.bledy = w.bledy; throw e2;
    }
    w.baza.meta = w.baza.meta || {};
    w.baza.meta.schemat = SCHEMAT_PACJENTOW;
    w.baza.meta.wersja = (Number(plik.baza.meta && plik.baza.meta.wersja) || 0) + 1;
    w.baza.meta.zmieniono = new Date().toISOString();
    var komunikat = 'Pacjenci: ' + r.zmiana.opis + ' (zatwierdzone kodem e-mail, zgłoszenie ' + r.zmiana.id + ')';
    var commit = zapiszPlik_(w.baza, plik.sha, komunikat);
    ustawPola_(r.wiersz, { status: 'zatwierdzona', rozstrzygnieto: new Date().toISOString(), commit: commit, kod_hash: '' });
    dziennik_(s.email, 'zatwierdzono', r.zmiana.id + ' ' + commit);
    return { baza: w.baza, commit: commit, pacjent: w.pacjent };
  });
}

function akcjaNowyKod_(z) {
  var s = sesja_(z.token);
  var k = konfig_();
  return zablokowane_(function () {
    var r = znajdzZmiane_(z.id);
    if (r.zmiana.status !== 'oczekuje' && r.zmiana.status !== 'kod_wygasl' && r.zmiana.status !== 'zablokowana')
      throw blad_('ZMIANA_ROZSTRZYGNIETA', 'Ta zmiana ma już status: ' + r.zmiana.status + '.');
    if (r.zmiana.autor !== s.email && s.email !== k.wlasciciel) throw blad_('BRAK_UPRAWNIEN', 'To nie Twoje zgłoszenie.');
    sprawdzLimitKodow_(k.wlasciciel);
    var kod = nowyKod_(), sol = losowyHex_(16);
    ustawPola_(r.wiersz, { status: 'oczekuje', kod_hash: 'h:' + skrot_(sol + kod), kod_sol: 'h:' + sol,
      kod_wygasa: Date.now() + WAZNOSC_KODU_ZMIANY_MIN * 60000, proby: 0 });
    var dane = r.zmiana.dane ? JSON.parse(r.zmiana.dane) : null;
    wyslijKodZmiany_(k.wlasciciel, r.zmiana.autor, r.zmiana.opis, dane ? opisPelny_(dane) : '', kod);
    dziennik_(s.email, 'nowy_kod', r.zmiana.id);
    return { id: r.zmiana.id, wyslanoDo: maskujEmail_(k.wlasciciel), waznoscMin: WAZNOSC_KODU_ZMIANY_MIN };
  });
}

function akcjaAnuluj_(z) {
  var s = sesja_(z.token);
  return zablokowane_(function () {
    var r = znajdzZmiane_(z.id);
    if (r.zmiana.autor !== s.email && s.email !== konfig_().wlasciciel) throw blad_('BRAK_UPRAWNIEN', 'To nie Twoje zgłoszenie.');
    if (r.zmiana.status === 'zatwierdzona') throw blad_('ZMIANA_ROZSTRZYGNIETA', 'Zmiana została już zatwierdzona.');
    ustawPola_(r.wiersz, { status: 'anulowana', rozstrzygnieto: new Date().toISOString(), kod_hash: '' });
    dziennik_(s.email, 'anulowano', r.zmiana.id);
    return { id: r.zmiana.id };
  });
}

function akcjaOczekujace_(z) {
  var s = sesja_(z.token);
  var wl = s.email === konfig_().wlasciciel;
  var lista = wszystkieZmiany_().filter(function (r) {
    return ['oczekuje', 'kod_wygasl', 'zablokowana'].indexOf(r.zmiana.status) >= 0 && (wl || r.zmiana.autor === s.email);
  }).map(function (r) {
    var z2 = r.zmiana;
    var status = z2.status === 'oczekuje' && Number(z2.kod_wygasa) < Date.now() ? 'kod_wygasl' : z2.status;
    return { id: z2.id, zgloszono: z2.zgloszono, autor: z2.autor, typ: z2.typ, id_pacjenta: z2.id_pacjenta,
      opis: z2.opis, status: status, kodWygasa: Number(z2.kod_wygasa) };
  });
  return { zmiany: lista };
}

// ------------------------------------------------------------------ sesje i kody
function sesja_(token) {
  if (!token) throw blad_('BRAK_SESJI', 'Zaloguj się.');
  var klucz = 'sesja_' + skrot_(String(token));
  var s = czytajWlasciwosc_(klucz);
  if (!s || s.wygasa < Date.now()) { if (s) usunWlasciwosc_(klucz); throw blad_('BRAK_SESJI', 'Sesja wygasła – zaloguj się ponownie.'); }
  if (konfig_().admini.indexOf(s.email) < 0) { usunWlasciwosc_(klucz); throw blad_('BRAK_SESJI', 'Brak uprawnień administratora.'); }
  return s;
}

/** Sprawdza kod; przy błędnym zwiększa licznik prób (w właściwości `klucz` albo przez `zapiszProby`). */
function sprawdzKod_(klucz, kod, wpis, zapiszProby) {
  if (!wpis || !wpis.hash) throw blad_('BRAK_KODU', 'Brak aktywnego kodu – poproś o nowy.');
  if (wpis.wygasa < Date.now()) { if (klucz) usunWlasciwosc_(klucz); throw blad_('KOD_WYGASL', 'Kod wygasł – poproś o nowy.'); }
  if (wpis.proby >= MAKS_PROB_KODU) throw blad_('ZA_DUZO_PROB', 'Wykorzystano limit prób – poproś o nowy kod.');
  var ok = /^\d{8}$/.test(String(kod || '')) && porownajStale_(skrot_(wpis.sol + String(kod)), wpis.hash);
  if (!ok) {
    wpis.proby = (wpis.proby || 0) + 1;
    if (klucz) zapiszWlasciwosc_(klucz, wpis); else if (zapiszProby) zapiszProby(wpis.proby);
    if (wpis.proby >= MAKS_PROB_KODU) throw blad_('ZA_DUZO_PROB', 'Wykorzystano limit prób – poproś o nowy kod.');
    throw blad_('ZLY_KOD', 'Nieprawidłowy kod. Pozostało prób: ' + (MAKS_PROB_KODU - wpis.proby) + '.');
  }
}

function sprawdzLimitKodow_(email) {
  var klucz = 'limit_' + skrot_(email);
  var teraz = Date.now();
  var lista = (czytajWlasciwosc_(klucz) || []).filter(function (t) { return t > teraz - 15 * 60000; });
  if (lista.length >= LIMIT_KODOW_NA_15_MIN) throw blad_('LIMIT_KODOW', 'Wysłano zbyt wiele kodów. Spróbuj ponownie za kilka minut.');
  lista.push(teraz);
  zapiszWlasciwosc_(klucz, lista);
}

function wyslijKodZmiany_(do_, autor, opis, szczegoly, kod) {
  MailApp.sendEmail({
    to: do_,
    subject: 'Symulator e-recepty – zatwierdź zmianę: ' + opis,
    body: 'Zgłoszono zmianę w bazie fikcyjnych pacjentów Symulatora e-recepty.\n\n' +
      'Zgłaszający: ' + autor + '\n' +
      'Zmiana: ' + opis + '\n\n' + (szczegoly ? szczegoly + '\n\n' : '') +
      'Kod zatwierdzenia (ważny ' + WAZNOSC_KODU_ZMIANY_MIN + ' minut):\n\n    ' + kod + '\n\n' +
      'Wpisz go w panelu administratora programu. Jeśli nie zgłaszałeś tej zmiany, nie wpisuj kodu – zmiana nie zostanie zapisana.',
    name: 'Symulator e-recepty'
  });
}

function opisPelny_(p) {
  if (!p) return '';
  var a = p.adres || {};
  var odd = oddzialNfz(a.wojewodztwo);
  var wiersze = [
    'Imię i nazwisko: ' + p.imie + ' ' + p.nazwisko,
    'PESEL: ' + p.pesel + ' (ur. ' + p.data_urodzenia + ', ' + (p.plec === 'K' ? 'kobieta' : 'mężczyzna') + ')',
    'Adres: ' + (p.bezdomny ? 'osoba bezdomna' : [a.ulica, a.nr_domu + (a.nr_lokalu ? '/' + a.nr_lokalu : ''), a.kod_pocztowy, a.miejscowosc].filter(Boolean).join(' ')) +
      (a.wojewodztwo ? ', woj. ' + a.wojewodztwo : ''),
    'Oddział NFZ: ' + (odd ? odd.kod + ' – ' + odd.nazwa : '—'),
    'IKP: ' + p.ikp + '; eWUŚ: ' + (EWUS[p.ewus] || p.ewus) + (p.ciaza ? '; ciąża' : ''),
    'Uprawnienia: ' + (uprawnieniaAutomatyczne(p).concat(p.uprawnienia || []).join(', ') || 'brak')
  ];
  if (p.opiekun && p.opiekun.imie) wiersze.push('Opiekun: ' + p.opiekun.imie + ' ' + p.opiekun.nazwisko);
  if (p.notatka) wiersze.push('Notatka: ' + p.notatka);
  return wiersze.join('\n');
}

// ------------------------------------------------------------------ GitHub
function gh_(metoda, sciezka, cialo) {
  var k = konfig_();
  if (!k.githubToken) throw blad_('BRAK_KONFIGURACJI', 'Serwer nie ma skonfigurowanego tokenu GitHub.');
  var opcje = {
    method: metoda, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + k.githubToken, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
  };
  if (cialo) { opcje.contentType = 'application/json'; opcje.payload = JSON.stringify(cialo); }
  var r = UrlFetchApp.fetch('https://api.github.com/repos/' + k.repo + sciezka, opcje);
  return { kod: r.getResponseCode(), dane: r.getContentText() ? JSON.parse(r.getContentText()) : null };
}

function wczytajPlik_() {
  var k = konfig_();
  var r = gh_('get', '/contents/' + encodeURI(k.plik) + '?ref=' + encodeURIComponent(k.galaz));
  if (r.kod === 404) return { baza: nowaBazaPacjentow(), sha: null };
  if (r.kod !== 200) throw blad_('GITHUB', 'Nie udało się odczytać bazy pacjentów z GitHub (HTTP ' + r.kod + ').');
  var tekst = Utilities.newBlob(Utilities.base64Decode(String(r.dane.content).replace(/\s/g, ''))).getDataAsString('UTF-8');
  return { baza: JSON.parse(tekst), sha: r.dane.sha };
}

function zapiszPlik_(baza, sha, komunikat) {
  var k = konfig_();
  var cialo = {
    message: komunikat,
    content: Utilities.base64Encode(JSON.stringify(baza, null, 1) + '\n', Utilities.Charset.UTF_8),
    branch: k.galaz
  };
  if (sha) cialo.sha = sha;
  var r = gh_('put', '/contents/' + encodeURI(k.plik), cialo);
  if (r.kod === 409 || r.kod === 422) throw blad_('KONFLIKT', 'Baza pacjentów zmieniła się w trakcie zapisu – spróbuj zatwierdzić ponownie.');
  if (r.kod !== 200 && r.kod !== 201) throw blad_('GITHUB', 'Nie udało się zapisać bazy pacjentów w GitHub (HTTP ' + r.kod + ').');
  return r.dane.commit && r.dane.commit.sha ? r.dane.commit.sha : '';
}

function znajdzPacjenta_(baza, id) {
  var l = (baza.pacjenci || []).filter(function (p) { return p.id === id; });
  return l.length ? l[0] : null;
}

// ------------------------------------------------------------------ arkusz: kolejka zmian i dziennik
function arkusz_(nazwa, naglowki) {
  var id = PropertiesService.getScriptProperties().getProperty('ARKUSZ_ID');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(nazwa);
  if (!sh) {
    sh = ss.insertSheet(nazwa);
    sh.appendRow(naglowki);
    sh.setFrozenRows(1);
  }
  return sh;
}

function dopiszZmiane_(z) {
  arkusz_(ARKUSZ_ZMIAN, KOLUMNY_ZMIAN).appendRow(KOLUMNY_ZMIAN.map(function (k) { return z[k] === undefined ? '' : z[k]; }));
}

function wszystkieZmiany_() {
  var sh = arkusz_(ARKUSZ_ZMIAN, KOLUMNY_ZMIAN);
  var w = sh.getDataRange().getValues();
  var wynik = [];
  for (var i = 1; i < w.length; i++) {
    var z = {};
    KOLUMNY_ZMIAN.forEach(function (k, j) { z[k] = w[i][j]; });
    z.id = String(z.id);
    wynik.push({ wiersz: i + 1, zmiana: z });
  }
  return wynik;
}

function znajdzZmiane_(id) {
  var l = wszystkieZmiany_().filter(function (r) { return r.zmiana.id === String(id || ''); });
  if (!l.length) throw blad_('BRAK_ZMIANY', 'Nie znaleziono zgłoszenia.');
  return l[0];
}

function ustawPola_(wiersz, pola) {
  var sh = arkusz_(ARKUSZ_ZMIAN, KOLUMNY_ZMIAN);
  Object.keys(pola).forEach(function (k) {
    var j = KOLUMNY_ZMIAN.indexOf(k);
    if (j >= 0) sh.getRange(wiersz, j + 1).setValue(pola[k]);
  });
}

function dziennik_(kto, zdarzenie, szczegoly) {
  try {
    arkusz_(ARKUSZ_DZIENNIKA, ['czas', 'kto', 'zdarzenie', 'szczegoly']).appendRow([new Date().toISOString(), kto, zdarzenie, szczegoly]);
  } catch (e) { console.error(e); }
}

// ------------------------------------------------------------------ narzędzia
function blad_(kod, komunikat) { var e = new Error(komunikat); e.kod = kod; return e; }

function odpowiedz_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function zablokowane_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw blad_('ZAJETY', 'Serwer jest zajęty – spróbuj za chwilę.');
  try { return fn(); } finally { lock.releaseLock(); }
}

function czytajWlasciwosc_(k) {
  var v = PropertiesService.getScriptProperties().getProperty(k);
  return v ? JSON.parse(v) : null;
}
function zapiszWlasciwosc_(k, v) { PropertiesService.getScriptProperties().setProperty(k, JSON.stringify(v)); }
function usunWlasciwosc_(k) { PropertiesService.getScriptProperties().deleteProperty(k); }

function bajtyNaHex_(b) {
  return b.map(function (x) { var h = (x & 0xff).toString(16); return h.length < 2 ? '0' + h : h; }).join('');
}
function skrot_(tekst) {
  return bajtyNaHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(tekst), Utilities.Charset.UTF_8));
}
/** Losowe bajty: SHA-256 z dwóch identyfikatorów UUID v4 (generowanych przez bezpieczny generator). */
function losoweBajty_() {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now(), Utilities.Charset.UTF_8);
}
function losowyHex_(ileBajtow) {
  var wynik = '';
  while (wynik.length < ileBajtow * 2) wynik += bajtyNaHex_(losoweBajty_());
  return wynik.substr(0, ileBajtow * 2);
}
/** 8-cyfrowy kod; bajty ≥ 250 odrzucane, żeby każda cyfra była jednakowo prawdopodobna. */
function nowyKod_() {
  var kod = '';
  while (kod.length < 8) {
    var b = losoweBajty_();
    for (var i = 0; i < b.length && kod.length < 8; i++) { var x = b[i] & 0xff; if (x < 250) kod += String(x % 10); }
  }
  return kod;
}
function porownajStale_(a, b) {
  if (a.length !== b.length) return false;
  var r = 0;
  for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function maskujEmail_(e) {
  var m = /^(.)(.*)(@.*)$/.exec(e);
  return m ? m[1] + m[2].replace(/./g, '•').substr(0, 6) + m[3] : e;
}

/** Uruchom raz ręcznie z edytora: tworzy arkusze i prosi o uprawnienia (poczta, arkusz, sieć). */
function przygotuj() {
  arkusz_(ARKUSZ_ZMIAN, KOLUMNY_ZMIAN);
  arkusz_(ARKUSZ_DZIENNIKA, ['czas', 'kto', 'zdarzenie', 'szczegoly']);
  var k = konfig_();
  var r = gh_('get', '');
  var podpowiedz = {
    200: 'OK, uprawnienia: ' + JSON.stringify((r.dane && r.dane.permissions) || {}),
    401: 'token GitHub nieprawidłowy, niepełny albo wygasły – wklej go ponownie we właściwości GITHUB_TOKEN',
    403: 'token nie ma dostępu – sprawdź uprawnienie Contents: Read and write',
    404: 'token nie obejmuje repozytorium ' + k.repo + ' – wybierz je w „Only select repositories”'
  }[r.kod] || 'nieoczekiwana odpowiedź';
  console.log('Repozytorium: ' + k.repo + ' – HTTP ' + r.kod + ' (' + podpowiedz + '); token: ' +
    (k.githubToken ? k.githubToken.substr(0, 11) + '… (' + k.githubToken.length + ' znaków)' : 'BRAK'));
  console.log('Właściciel (kody zatwierdzeń): ' + k.wlasciciel + '; pozostały limit e-maili na dziś: ' + MailApp.getRemainingDailyQuota());
}

/** Uruchamiany co dzień (wyzwalacz czasowy): usuwa wygasłe sesje, kody i liczniki. */
function sprzataj() {
  var p = PropertiesService.getScriptProperties(), wszystkie = p.getProperties(), teraz = Date.now();
  Object.keys(wszystkie).forEach(function (k) {
    if (!/^(sesja_|logowanie_|limit_)/.test(k)) return;
    try {
      var v = JSON.parse(wszystkie[k]);
      var wygasle = Array.isArray(v) ? v.every(function (t) { return t < teraz - 15 * 60000; }) : v.wygasa < teraz;
      if (wygasle) p.deleteProperty(k);
    } catch (e) { p.deleteProperty(k); }
  });
}
