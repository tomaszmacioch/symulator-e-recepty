/*
 * Symulator e-recepty — serwer licencji (Google Apps Script, ten sam projekt co Kod.gs).
 *
 * Model (decyzje właściciela, 06.12.2026):
 *   - licencja instytucjonalna (uczelnia / jednostka) z datą ważności; po wygaśnięciu program się blokuje,
 *   - typ „kody”: N jednorazowych kodów aktywacyjnych dla studentów (kod = do K komputerów),
 *   - typ „pracownia”: podpisany plik licencji wgrywany przez dział IT (bez aktywacji, bez limitu komputerów),
 *   - licencja próbna = zwykła licencja z krótką datą i znacznikiem „próba”.
 *
 * Licencja w programie to podpisany token:  SER-LIC-1.<payload base64url>.<podpis base64url>
 * Podpis RSA-SHA256 (klucz prywatny we właściwości KLUCZ_LICENCJI, klucz publiczny wbudowany w program),
 * dzięki czemu program sprawdza licencję bez internetu.
 *
 * Dane programu (baza leków, ankiety…) są publikowane zaszyfrowane (AES-256-GCM). Klucz wydania danych:
 *   HMAC-SHA256(SEKRET_DANYCH, "dane:" + wydanie) — serwer podaje go tylko ważnym licencjom.
 * Ten sam SEKRET_DANYCH ma sekret DANE_SEKRET w GitHub (workflow „Publikacja danych”).
 *
 * Serwer nie przetwarza danych osobowych studentów: kod jest anonimowy, identyfikator instalacji jest losowy.
 */

var LIC_PREFIKS = 'SER-LIC-1';
var ARKUSZ_LICENCJI = 'Licencje';
var ARKUSZ_KODOW = 'Kody';
var ARKUSZ_INSTALACJI = 'Instalacje';
var KOLUMNY_LICENCJI = ['id', 'utworzono', 'typ', 'uczelnia', 'jednostka', 'kontakt', 'od', 'do',
  'liczba_kodow', 'aktywacji_na_kod', 'proba', 'status', 'uwagi'];
var KOLUMNY_KODOW = ['kod_hash', 'licencja', 'nr', 'instalacje', 'pierwsza_aktywacja', 'ostatnia_aktywacja'];
var KOLUMNY_INSTALACJI = ['czas', 'licencja', 'kod_nr', 'instalacja', 'zdarzenie', 'wersja'];
var ALFABET_KODU = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 32 znaki: bez 0/O, 1/I – łatwe do przepisania
var MAKS_KODOW = 2000;

// Akcje licencji – doPost (Kod.gs) szuka w AKCJE, a potem tutaj (kolejność plików w projekcie nie ma znaczenia).
var AKCJE_LICENCJI = {
  aktywuj: akcjaAktywuj_,
  klucz_danych: akcjaKluczDanych_,
  licencje: akcjaLicencje_,
  licencja_nowa: akcjaLicencjaNowa_,
  licencja_zmien: akcjaLicencjaZmien_,
  licencja_plik: akcjaLicencjaPlik_,
  licencja_kod_reset: akcjaLicencjaKodReset_
};

// ------------------------------------------------------------------ akcje programu (bez logowania)

/** Aktywacja kodem studenta: { kod, instalacja, wersja } → { licencja: token }. */
function akcjaAktywuj_(z) {
  var kod = normalizujKod_(z.kod);
  var inst = sprawdzInstalacje_(z.instalacja);
  if (!kod) throw blad_('ZLY_KOD_AKTYWACJI', 'Nieprawidłowy kod aktywacyjny. Kod ma 12 znaków, np. ABCD-EFGH-JK23.');
  return zablokowane_(function () {
    var hash = 'h:' + skrot_('kod:' + kod);
    var kody = wiersze_(ARKUSZ_KODOW, KOLUMNY_KODOW).filter(function (r) { return String(r.rek.kod_hash) === hash; });
    if (!kody.length) throw blad_('ZLY_KOD_AKTYWACJI', 'Nie znaleziono takiego kodu aktywacyjnego. Sprawdź, czy został przepisany bez błędów.');
    var k = kody[0];
    var lic = licencja_(k.rek.licencja);
    sprawdzWaznosc_(lic.rek);
    var lista = listaInstalacji_(k.rek.instalacje);
    if (lista.indexOf(inst) < 0) {
      var limit = Number(lic.rek.aktywacji_na_kod) || 1;
      if (lista.length >= limit)
        throw blad_('KOD_WYKORZYSTANY', 'Ten kod został już użyty na ' + lista.length + (limit === 1 ? ' komputerze' : ' komputerach') +
          ' (limit: ' + limit + '). Zgłoś się do prowadzącego zajęcia.');
      lista.push(inst);
    }
    var teraz = new Date().toISOString();
    ustaw_(ARKUSZ_KODOW, KOLUMNY_KODOW, k.wiersz, {
      instalacje: JSON.stringify(lista), pierwsza_aktywacja: k.rek.pierwsza_aktywacja || teraz, ostatnia_aktywacja: teraz
    });
    zdarzenieInstalacji_(lic.rek.id, k.rek.nr, inst, 'aktywacja', z.wersja);
    return { licencja: podpiszLicencje_(lic.rek, { inst: inst, kod: Number(k.rek.nr) }) };
  });
}

/**
 * Stan licencji i klucz wydania danych: { licencja: token, instalacja, wydanie?, wersja } →
 * { wazna: true, klucz?: base64, wydanie?, licencja?: odświeżony token (np. po przedłużeniu) }.
 * Unieważniona lub wygasła licencja → błąd (program się blokuje).
 */
function akcjaKluczDanych_(z) {
  var inst = sprawdzInstalacje_(z.instalacja);
  var p = odczytajToken_(z.licencja);
  var lic = licencja_(p.lic);
  sprawdzWaznosc_(lic.rek);
  if (p.typ === 'student') {
    if (p.inst !== inst) throw blad_('LICENCJA_INNEGO_KOMPUTERA', 'Licencja została aktywowana na innym komputerze.');
    var k = wiersze_(ARKUSZ_KODOW, KOLUMNY_KODOW).filter(function (r) {
      return String(r.rek.licencja) === lic.rek.id && Number(r.rek.nr) === Number(p.kod);
    })[0];
    if (!k || listaInstalacji_(k.rek.instalacje).indexOf(inst) < 0)
      throw blad_('LICENCJA_COFNIETA', 'Aktywacja tego komputera została cofnięta. Wpisz kod aktywacyjny ponownie.');
  } else if (p.typ !== 'pracownia') throw blad_('NIEZNANA_LICENCJA', 'Nieznany rodzaj licencji.');

  var wynik = { wazna: true, do: dataTekst_(lic.rek.do) };
  var swiezy = podpiszLicencje_(lic.rek, p.typ === 'student' ? { inst: p.inst, kod: Number(p.kod) } : {});
  if (JSON.stringify(rdzen_(odczytajToken_(swiezy))) !== JSON.stringify(rdzen_(p))) wynik.licencja = swiezy;
  if (z.wydanie) {
    var wyd = String(z.wydanie);
    if (!/^[0-9A-Za-z-]{6,40}$/.test(wyd)) throw blad_('ZLE_WYDANIE', 'Nieprawidłowe oznaczenie wydania danych.');
    wynik.wydanie = wyd;
    wynik.klucz = kluczWydania_(wyd);
    zdarzenieInstalacji_(lic.rek.id, p.kod || '', inst, 'klucz ' + wyd, z.wersja);
  }
  return wynik;
}

// ------------------------------------------------------------------ akcje administratora (tylko właściciel)

function akcjaLicencje_(z) {
  wlasciciel_(z.token);
  var kody = wiersze_(ARKUSZ_KODOW, KOLUMNY_KODOW);
  var zdarzenia = wiersze_(ARKUSZ_INSTALACJI, KOLUMNY_INSTALACJI);
  var lista = wiersze_(ARKUSZ_LICENCJI, KOLUMNY_LICENCJI).map(function (r) {
    var l = opisLicencji_(r.rek);
    var moje = kody.filter(function (k) { return String(k.rek.licencja) === l.id; });
    l.kody_uzyte = moje.filter(function (k) { return listaInstalacji_(k.rek.instalacje).length; }).length;
    l.instalacje = moje.reduce(function (s, k) { return s + listaInstalacji_(k.rek.instalacje).length; }, 0);
    if (l.typ === 'pracownia') {
      var rozne = {};
      zdarzenia.forEach(function (e) { if (String(e.rek.licencja) === l.id) rozne[e.rek.instalacja] = 1; });
      l.instalacje = Object.keys(rozne).length;
    }
    return l;
  });
  lista.reverse();   // najnowsze na górze
  return { licencje: lista, klucze: { podpis: !!konfigLicencji_().kluczPrywatny, dane: !!konfigLicencji_().sekretDanych } };
}

/** { typ: kody|pracownia, uczelnia, jednostka, kontakt, do, liczba_kodow, aktywacji_na_kod, proba, uwagi } */
function akcjaLicencjaNowa_(z) {
  var s = wlasciciel_(z.token);
  konfigLicencji_(true);
  var typ = z.typ === 'pracownia' ? 'pracownia' : z.typ === 'kody' ? 'kody' : '';
  if (!typ) throw blad_('BLEDNE_DANE', 'Wybierz rodzaj licencji: kody dla studentów albo plik dla pracowni.');
  var uczelnia = tekst_(z.uczelnia, 150);
  if (!uczelnia) throw blad_('BLEDNE_DANE', 'Podaj nazwę uczelni.');
  var dataDo = sprawdzDate_(z.do);
  if (dataDo < dzis_()) throw blad_('BLEDNE_DANE', 'Data ważności nie może być w przeszłości.');
  var liczba = typ === 'kody' ? Math.floor(Number(z.liczba_kodow)) : 0;
  if (typ === 'kody' && !(liczba >= 1 && liczba <= MAKS_KODOW)) throw blad_('BLEDNE_DANE', 'Liczba kodów: od 1 do ' + MAKS_KODOW + '.');
  var naKod = typ === 'kody' ? Math.floor(Number(z.aktywacji_na_kod) || 2) : 0;
  if (typ === 'kody' && !(naKod >= 1 && naKod <= 5)) throw blad_('BLEDNE_DANE', 'Liczba komputerów na kod: od 1 do 5.');
  return zablokowane_(function () {
    var rek = {
      id: 'L' + Utilities.formatDate(new Date(), 'Europe/Warsaw', 'yyyyMMdd') + '-' + losowyHex_(3),
      utworzono: new Date().toISOString(), typ: typ, uczelnia: uczelnia, jednostka: tekst_(z.jednostka, 150),
      kontakt: tekst_(z.kontakt, 150), od: dzis_(), do: dataDo, liczba_kodow: liczba, aktywacji_na_kod: naKod,
      proba: z.proba ? 'TAK' : '', status: 'aktywna', uwagi: tekst_(z.uwagi, 500)
    };
    dopisz_(ARKUSZ_LICENCJI, KOLUMNY_LICENCJI, [rek]);
    var wynik = { licencja: opisLicencji_(rek) };
    if (typ === 'kody') wynik.kody = dodajKody_(rek.id, 1, liczba);
    else wynik.plik = plikPracowni_(rek);
    dziennik_(s.email, 'licencja_nowa', rek.id + ' ' + typ + ' ' + uczelnia + ' do ' + dataDo + (liczba ? ', kodów: ' + liczba : ''));
    return wynik;
  });
}

/** { id, do?, status? (aktywna|uniewazniona), dodaj_kody?, uwagi? } */
function akcjaLicencjaZmien_(z) {
  var s = wlasciciel_(z.token);
  return zablokowane_(function () {
    var lic = licencja_(z.id);
    var pola = {}, opis = [];
    if (z.do) { pola.do = sprawdzDate_(z.do); opis.push('ważna do ' + pola.do); }
    if (z.status) {
      if (['aktywna', 'uniewazniona'].indexOf(z.status) < 0) throw blad_('BLEDNE_DANE', 'Nieznany status.');
      pola.status = z.status; opis.push(z.status);
    }
    if (z.uwagi !== undefined) pola.uwagi = tekst_(z.uwagi, 500);
    var wynik = {};
    var dodaj = Math.floor(Number(z.dodaj_kody) || 0);
    if (dodaj) {
      if (lic.rek.typ !== 'kody') throw blad_('BLEDNE_DANE', 'Kody można dodać tylko do licencji typu „kody”.');
      var obecne = Number(lic.rek.liczba_kodow) || 0;
      if (dodaj < 1 || obecne + dodaj > MAKS_KODOW) throw blad_('BLEDNE_DANE', 'Łącznie najwyżej ' + MAKS_KODOW + ' kodów.');
      wynik.kody = dodajKody_(lic.rek.id, obecne + 1, dodaj);
      pola.liczba_kodow = obecne + dodaj; opis.push('dodano kodów: ' + dodaj);
    }
    ustaw_(ARKUSZ_LICENCJI, KOLUMNY_LICENCJI, lic.wiersz, pola);
    Object.keys(pola).forEach(function (k) { lic.rek[k] = pola[k]; });
    wynik.licencja = opisLicencji_(lic.rek);
    if (lic.rek.typ === 'pracownia' && pola.do) wynik.plik = plikPracowni_(lic.rek);
    dziennik_(s.email, 'licencja_zmien', lic.rek.id + ' ' + opis.join(', '));
    return wynik;
  });
}

/** Plik licencji pracowni (ponowne pobranie, np. po przedłużeniu). */
function akcjaLicencjaPlik_(z) {
  wlasciciel_(z.token);
  konfigLicencji_(true);
  var lic = licencja_(z.id);
  if (lic.rek.typ !== 'pracownia') throw blad_('BLEDNE_DANE', 'Plik licencji mają tylko licencje dla pracowni.');
  return { plik: plikPracowni_(lic.rek), licencja: opisLicencji_(lic.rek) };
}

/** Zwolnienie komputerów przypisanych do kodu (student zmienił komputer): { kod } */
function akcjaLicencjaKodReset_(z) {
  var s = wlasciciel_(z.token);
  var kod = normalizujKod_(z.kod);
  if (!kod) throw blad_('ZLY_KOD_AKTYWACJI', 'Nieprawidłowy kod aktywacyjny.');
  return zablokowane_(function () {
    var hash = 'h:' + skrot_('kod:' + kod);
    var k = wiersze_(ARKUSZ_KODOW, KOLUMNY_KODOW).filter(function (r) { return String(r.rek.kod_hash) === hash; })[0];
    if (!k) throw blad_('ZLY_KOD_AKTYWACJI', 'Nie znaleziono takiego kodu.');
    var bylo = listaInstalacji_(k.rek.instalacje).length;
    ustaw_(ARKUSZ_KODOW, KOLUMNY_KODOW, k.wiersz, { instalacje: '[]' });
    dziennik_(s.email, 'kod_reset', k.rek.licencja + ' nr ' + k.rek.nr + ' (komputerów: ' + bylo + ')');
    return { licencja: String(k.rek.licencja), nr: Number(k.rek.nr), zwolniono: bylo };
  });
}

// ------------------------------------------------------------------ licencje i tokeny

function konfigLicencji_(wymagane) {
  var p = PropertiesService.getScriptProperties();
  var klucz = pem_(p.getProperty('KLUCZ_LICENCJI'));
  var sekret = String(p.getProperty('SEKRET_DANYCH') || '').replace(/[^0-9a-fA-F]/g, '');
  if (wymagane && (!/BEGIN PRIVATE KEY/.test(klucz) || sekret.length !== 64))
    throw blad_('BRAK_KONFIGURACJI', 'Serwer nie ma kluczy licencji (właściwości KLUCZ_LICENCJI i SEKRET_DANYCH) – patrz serwer/README.md.');
  return { kluczPrywatny: klucz, sekretDanych: sekret };
}

/** Klucz prywatny PEM odbudowany z treści base64 – działa, gdy pole właściwości zjadło końce wierszy albo wklejono „\\n”. */
function pem_(v) {
  var t = String(v || '');
  if (!/BEGIN PRIVATE KEY/.test(t)) return '';
  var b64 = t.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\\n|\s/g, '');
  return '-----BEGIN PRIVATE KEY-----\n' + b64.replace(/(.{64})/g, '$1\n').replace(/\n$/, '') + '\n-----END PRIVATE KEY-----\n';
}

function podpiszLicencje_(rek, extra) {
  var k = konfigLicencji_(true);
  var p = {
    v: 1, lic: rek.id, typ: rek.typ === 'pracownia' ? 'pracownia' : 'student',
    uczelnia: String(rek.uczelnia || ''), jednostka: String(rek.jednostka || ''),
    do: dataTekst_(rek.do), proba: rek.proba === 'TAK' || rek.proba === true, wyd: new Date().toISOString()
  };
  if (extra && extra.inst) { p.inst = extra.inst; p.kod = extra.kod; }
  var tresc = b64url_(Utilities.base64EncodeWebSafe(JSON.stringify(p), Utilities.Charset.UTF_8));
  var podpis = b64url_(Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(tresc, k.kluczPrywatny)));
  return LIC_PREFIKS + '.' + tresc + '.' + podpis;
}

/** Odczyt tokenu bez sprawdzania podpisu (podpis sprawdza program; serwer porównuje z arkuszem). */
function odczytajToken_(token) {
  var m = /^SER-LIC-1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(token || '').replace(/\s/g, ''));
  if (!m) throw blad_('NIEZNANA_LICENCJA', 'Nieprawidłowy plik licencji.');
  try {
    var tekst = Utilities.newBlob(Utilities.base64DecodeWebSafe(m[1] + '==='.slice((m[1].length + 3) % 4))).getDataAsString('UTF-8');
    var p = JSON.parse(tekst);
    if (p.v !== 1 || !p.lic) throw new Error();
    return p;
  } catch (e) { throw blad_('NIEZNANA_LICENCJA', 'Nieprawidłowy plik licencji.'); }
}

/** Pola licencji bez daty wystawienia – do sprawdzenia, czy token trzeba odświeżyć. */
function rdzen_(p) { return { lic: p.lic, typ: p.typ, uczelnia: p.uczelnia, jednostka: p.jednostka, do: p.do, proba: !!p.proba, inst: p.inst || '', kod: p.kod || '' }; }

function plikPracowni_(rek) {
  return { nazwa: 'licencja.lic', tresc: podpiszLicencje_(rek, {}) + '\n' };
}

function kluczWydania_(wydanie) {
  var k = konfigLicencji_(true);
  var bajty = Utilities.computeHmacSha256Signature(Utilities.newBlob('dane:' + wydanie).getBytes(), hexNaBajty_(k.sekretDanych));
  return Utilities.base64Encode(bajty);
}

function licencja_(id) {
  var r = wiersze_(ARKUSZ_LICENCJI, KOLUMNY_LICENCJI).filter(function (x) { return String(x.rek.id) === String(id || ''); })[0];
  if (!r) throw blad_('NIEZNANA_LICENCJA', 'Nie znaleziono licencji.');
  return r;
}

function sprawdzWaznosc_(rek) {
  if (rek.status === 'uniewazniona') throw blad_('LICENCJA_UNIEWAZNIONA', 'Licencja została unieważniona. Skontaktuj się z uczelnią.');
  if (dataTekst_(rek.do) < dzis_()) throw blad_('LICENCJA_WYGASLA', 'Licencja wygasła ' + dataPL_(dataTekst_(rek.do)) + '.');
}

function opisLicencji_(rek) {
  return {
    id: String(rek.id), typ: rek.typ, uczelnia: rek.uczelnia, jednostka: rek.jednostka, kontakt: rek.kontakt,
    od: dataTekst_(rek.od), do: dataTekst_(rek.do), liczba_kodow: Number(rek.liczba_kodow) || 0,
    aktywacji_na_kod: Number(rek.aktywacji_na_kod) || 0, proba: rek.proba === 'TAK', status: rek.status, uwagi: rek.uwagi || ''
  };
}

function wlasciciel_(token) {
  var s = sesja_(token);
  if (s.email !== konfig_().wlasciciel) throw blad_('BRAK_UPRAWNIEN', 'Licencjami zarządza tylko właściciel programu.');
  return s;
}

// ------------------------------------------------------------------ kody aktywacyjne

function dodajKody_(licId, odNr, ile) {
  var kody = [], wiersze = [], uzyte = {};
  while (kody.length < ile) {
    var kod = losowyKodAktywacji_();
    if (uzyte[kod]) continue;
    uzyte[kod] = 1;
    var nr = odNr + kody.length;
    kody.push({ nr: nr, kod: kod.substr(0, 4) + '-' + kod.substr(4, 4) + '-' + kod.substr(8, 4) });
    wiersze.push({ kod_hash: 'h:' + skrot_('kod:' + kod), licencja: licId, nr: nr, instalacje: '[]', pierwsza_aktywacja: '', ostatnia_aktywacja: '' });
  }
  dopisz_(ARKUSZ_KODOW, KOLUMNY_KODOW, wiersze);
  return kody;   // jawne kody zwracane tylko raz – w arkuszu zostaje skrót
}

function losowyKodAktywacji_() {
  var kod = '';
  while (kod.length < 12) {
    var b = losoweBajty_();
    for (var i = 0; i < b.length && kod.length < 12; i++) kod += ALFABET_KODU.charAt(b[i] & 31);
  }
  return kod;
}

function normalizujKod_(kod) {
  var k = String(kod || '').toUpperCase().replace(/[\s-]/g, '');
  if (k.length !== 12) return '';
  for (var i = 0; i < k.length; i++) if (ALFABET_KODU.indexOf(k.charAt(i)) < 0) return '';
  return k;
}

function sprawdzInstalacje_(inst) {
  var s = String(inst || '');
  if (!/^[0-9a-f-]{16,64}$/i.test(s)) throw blad_('ZLA_INSTALACJA', 'Brak identyfikatora instalacji programu.');
  return s.toLowerCase();
}

function listaInstalacji_(v) {
  try { var l = JSON.parse(String(v || '[]')); return Array.isArray(l) ? l : []; } catch (e) { return []; }
}

function zdarzenieInstalacji_(lic, nr, inst, zdarzenie, wersja) {
  try { dopisz_(ARKUSZ_INSTALACJI, KOLUMNY_INSTALACJI, [{ czas: new Date().toISOString(), licencja: lic, kod_nr: nr, instalacja: inst, zdarzenie: zdarzenie, wersja: tekst_(wersja, 20) }]); }
  catch (e) { console.error(e); }
}

// ------------------------------------------------------------------ arkusze (ogólne)

function wiersze_(nazwa, kolumny) {
  var w = arkusz_(nazwa, kolumny).getDataRange().getValues();
  var wynik = [];
  for (var i = 1; i < w.length; i++) {
    var rek = {};
    kolumny.forEach(function (k, j) { rek[k] = w[i][j]; });
    wynik.push({ wiersz: i + 1, rek: rek });
  }
  return wynik;
}

function dopisz_(nazwa, kolumny, rekordy) {
  if (!rekordy.length) return;
  var sh = arkusz_(nazwa, kolumny);
  var dane = rekordy.map(function (r) { return kolumny.map(function (k) { return r[k] === undefined ? '' : r[k]; }); });
  sh.getRange(sh.getLastRow() + 1, 1, dane.length, kolumny.length).setValues(dane);
}

function ustaw_(nazwa, kolumny, wiersz, pola) {
  var sh = arkusz_(nazwa, kolumny);
  Object.keys(pola).forEach(function (k) {
    var j = kolumny.indexOf(k);
    if (j >= 0) sh.getRange(wiersz, j + 1).setValue(pola[k]);
  });
}

// ------------------------------------------------------------------ drobne

/** Arkusz zamienia „2027-09-30” na datę – przy odczycie wracamy do tekstu RRRR-MM-DD. */
function dataTekst_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Warsaw', 'yyyy-MM-dd');
  return String(v || '').substr(0, 10);
}
function dzis_() { return Utilities.formatDate(new Date(), 'Europe/Warsaw', 'yyyy-MM-dd'); }
function dataPL_(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? m[3] + '.' + m[2] + '.' + m[1] : d; }
function sprawdzDate_(d) {
  var t = dataTekst_(d);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw blad_('BLEDNE_DANE', 'Data w formacie RRRR-MM-DD.');
  return t;
}
/** Tekst z panelu: bez znaków, które arkusz potraktowałby jak formułę. */
function tekst_(v, maks) { return String(v === undefined || v === null ? '' : v).replace(/^[=+\-@\s]+/, '').trim().substr(0, maks); }
function b64url_(s) { return String(s).replace(/=+$/, ''); }
function hexNaBajty_(hex) {
  var b = [];
  for (var i = 0; i < hex.length; i += 2) { var x = parseInt(hex.substr(i, 2), 16); b.push(x > 127 ? x - 256 : x); }
  return b;
}

/** Uruchom ręcznie po wpisaniu kluczy: tworzy arkusze licencji i sprawdza konfigurację. */
function przygotujLicencje() {
  arkusz_(ARKUSZ_LICENCJI, KOLUMNY_LICENCJI);
  arkusz_(ARKUSZ_KODOW, KOLUMNY_KODOW);
  arkusz_(ARKUSZ_INSTALACJI, KOLUMNY_INSTALACJI);
  var k = konfigLicencji_(false);
  var podpis = 'BRAK', dane = 'BRAK';
  if (k.kluczPrywatny) {
    try { Utilities.computeRsaSha256Signature('test', k.kluczPrywatny); podpis = 'OK'; } catch (e) { podpis = 'BŁĄD – klucz nieprawidłowy: ' + e; }
  }
  if (k.sekretDanych) dane = k.sekretDanych.length === 64 ? 'OK' : 'BŁĄD – sekret powinien mieć 64 znaki szesnastkowe';
  console.log('Klucz podpisu licencji (KLUCZ_LICENCJI): ' + podpis + '; sekret danych (SEKRET_DANYCH): ' + dane);
  if (dane === 'OK') console.log('Kontrola zgodności z GitHub – klucz wydania „test”: ' + kluczWydania_('test-000'));
}
