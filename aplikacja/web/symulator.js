/*
 * Symulator e-recepty – rdzeń interfejsu: dane, nawigacja, strona główna, dane pacjenta.
 * Pozostałe moduły: formularz.js (wystawianie/edycja recepty), pakiety.js (lista, podgląd, podpis, wydruk).
 * Wspólny dla wszystkich platform; dane z programu (window.SymulatorBridge) albo – w podglądzie – z repozytorium.
 */
'use strict';
/* global WOJEWODZTWA, UPRAWNIENIA, peselInfo, wiekNaDzien, oddzialNfz */

var WERSJA_INTERFEJSU = '0.9';
var DNI = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];

// Fikcyjny wystawca i placówka (bez danych z systemu publicznego).
var LEKARZ = { imie: 'Jan', nazwisko: 'Testowy', tytul: 'lek.', npwz: '1234567' };
var PLACOWKA = {
  nazwa: 'Przychodnia Szkoleniowa POZ', podmiot: 'Podmiot Szkoleniowy POZ', kodJednostki: '01',
  kodResortowy: '000000000000-01', regon: '00000000000000', adres: 'ul. Szkoleniowa 1, 00-001 Warszawa',
  kontakt: 'tel: 000000000/email: rejestracja@przychodnia-szkoleniowa.example (rejestracja)',
  umowa: '123456', oddzialUmowy: '07', regonUmowy: '000000000',
  rodzajSwiadczen: 'POZ'   // rodzaj świadczeń z umowy refundacyjnej (wiąże wybór POZ/NISOZ przy lekach Rpw)
};

var stan = {
  leki: null, metaLeki: null, pacjenci: [], metaPacjenci: null,
  wizyta: null            // {pacjent, rodzaj, umowa, adres, kontakt}
};

// ------------------------------------------------------------------ narzędzia
function $(id) { return document.getElementById(id); }
function pokaz(el, tak) { (typeof el === 'string' ? $(el) : el).classList.toggle('ukryte', !tak); }
function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function dwa(n) { return (n < 10 ? '0' : '') + n; }
function dzisISO() { var d = new Date(); return d.getFullYear() + '-' + dwa(d.getMonth() + 1) + '-' + dwa(d.getDate()); }
function lat(n) { var d = n % 10, s = n % 100; return n + (n === 1 ? ' rok' : (d >= 2 && d <= 4 && (s < 12 || s > 14)) ? ' lata' : ' lat'); }
function porownaj(a, b) { return String(a).localeCompare(String(b), 'pl', { numeric: true, sensitivity: 'base' }); }
function liczba(v) { if (v === null || v === undefined || v === '') return NaN; return Number(String(v).replace(/\s/g, '').replace(',', '.')); }
function zl(v) { return v === null || v === undefined || isNaN(v) ? '—' : v.toFixed(2).replace('.', ',') + ' zł'; }
function fmtLiczba(v) { if (isNaN(v)) return ''; var r = Math.round(v * 100) / 100; return String(r).replace('.', ','); }
function dataPL(iso) { if (!iso) return ''; var p = iso.substr(0, 10).split('-'); return p[2] + '-' + p[1] + '-' + p[0]; }
function dodajDni(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + dwa(d.getMonth() + 1) + '-' + dwa(d.getDate()); }
function roznicaDni(od, doo) { return Math.round((new Date(doo + 'T12:00:00') - new Date(od + 'T12:00:00')) / 86400000); }
function losowyId() { return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

function tost(tekst, rodzaj, czas) {
  var d = document.createElement('div');
  czas = czas || (rodzaj === 'blad' ? 9000 : 5000);
  d.className = 'tost ' + (rodzaj || 'info');
  d.innerHTML = '<span>' + (rodzaj === 'blad' ? '⚠' : rodzaj === 'sukces' ? '✓' : 'ⓘ') + '</span><div class="tresc"></div><button aria-label="Zamknij">×</button><div class="pasek" style="animation-duration:' + czas + 'ms"></div>';
  d.querySelector('.tresc').textContent = tekst;
  d.querySelector('button').onclick = function () { d.remove(); };
  $('tosty').appendChild(d);
  setTimeout(function () { d.remove(); }, czas);
}
function wczytywanie(tekst) { pokaz('wczytywanie', !!tekst); $('wczytywanieTekst').textContent = tekst || ''; }

/** Okno pytania z dwoma przyciskami; zwraca Promise<boolean>. */
function zapytaj(tytul, tresc, tak, nie) {
  return new Promise(function (res) {
    $('pytanieTytul').textContent = tytul;
    $('pytanieTresc').innerHTML = tresc;
    $('btnPytanieTak').textContent = tak || 'Tak';
    $('btnPytanieNie').textContent = nie || 'Anuluj';
    pokaz('oknoPytanie', true);
    function koniec(w) { pokaz('oknoPytanie', false); $('btnPytanieTak').onclick = $('btnPytanieNie').onclick = $('btnPytanieX').onclick = null; res(w); }
    $('btnPytanieTak').onclick = function () { koniec(true); };
    $('btnPytanieNie').onclick = function () { koniec(false); };
    $('btnPytanieX').onclick = function () { koniec(false); };
  });
}

// Pamięć przeglądarki (w programie trwała – profil WebView2).
function pamiecCzytaj(k, dom) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : dom; } catch (e) { return dom; } }
function pamiecZapisz(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

// ------------------------------------------------------------------ dane
function adresyDanych(plik) {
  if (window.SymulatorBridge) return [window.SymulatorBridge.adresDanych(plik)];
  if (typeof Licencja !== 'undefined' && Licencja.adresDanych()) return [Licencja.adresDanych() + plik];   // testy
  return /^https?:$/.test(location.protocol) ? ['../../' + plik] : [];   // podgląd z repozytorium (dane jawne)
}
function pobierzOdpowiedz(plik) {
  var adresy = adresyDanych(plik);
  function proba(i) {
    if (i >= adresy.length) return Promise.reject(new Error('Brak danych: ' + plik));
    return fetch(adresy[i], { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r;
    }).catch(function () { return proba(i + 1); });
  }
  return proba(0);
}
/** Plik danych jako JSON; w wersji licencjonowanej odszyfrowany kluczem bieżącego wydania (Licencja.kluczDanych). */
function pobierzJson(plik) {
  if (stan.kluczDanych) {
    return pobierzOdpowiedz(plik + '.enc').then(function (r) { return r.arrayBuffer(); })
      .then(function (b) { return Licencja.odszyfruj(b, stan.kluczDanych, plik); });
  }
  return pobierzOdpowiedz(plik).then(function (r) { return r.json(); });
}
/** manifest.json → klucz wydania danych (tylko wersja licencjonowana; dane jawne – bez manifestu). */
function przygotujKlucz() {
  stan.kluczDanych = null;
  if (typeof Licencja === 'undefined' || !Licencja.wymagana()) return Promise.resolve();
  return pobierzOdpowiedz('manifest.json').then(function (r) { return r.json(); }, function () { return null; }).then(function (m) {
    if (!m || !m.wydanie) return;
    stan.wydanieDanych = m.wydanie;
    return Licencja.kluczDanych(m.wydanie).then(function (k) { stan.kluczDanych = k; });
  });
}

function zaladujDane(komunikat) {
  wczytywanie(komunikat || 'Wczytywanie bazy leków i pacjentów…');
  return przygotujKlucz().then(function () { return wczytajPliki(); }, function (e) {
    wczytywanie('');
    if (e && e.komunikat) { $('stanDanych').textContent = e.komunikat; tost(e.komunikat, 'blad', 15000); }
    return false;
  });
}
function wczytajPliki() {
  var surowce = pobierzJson('symulator_surowce.json').catch(function () { return { surowce: [] }; });   // brak słownika nie blokuje programu
  var chpl = pobierzJson('symulator_wskazania_chpl.json').catch(function () { return { w: {} }; });
  var ankiety = pobierzJson('symulator_ankiety.json').catch(function () { return null; });   // tryb Automatyczne
  var icd = pobierzJson('symulator_icd10.json').catch(function () { return null; });
  return Promise.all([pobierzJson('symulator_leki.json'), pobierzJson('pacjenci.json'), surowce, chpl, ankiety, icd]).then(function (w) {
    przygotujLeki(w[0]);
    rozwinWskazaniaChpl(w[3] && w[3].w, w[3] && w[3].u);
    stan.ankiety = w[4] || null;
    przygotujIcd(w[5]);
    stan.surowce = (w[2] && w[2].surowce) || [];
    stan.skladniki = null;   // słownik składników leku recepturowego budowany przy pierwszym użyciu
    stan.pacjenci = (w[1].pacjenci || []).slice();
    stan.metaPacjenci = w[1].meta || {};
    if (stan.wizyta) {   // odśwież dane bieżącego pacjenta po aktualizacji bazy
      var p = znajdzPacjenta(stan.wizyta.pacjent.pesel);
      if (p) stan.wizyta.pacjent = p;
    }
    pokazStanDanych();
    wczytywanie('');
    return true;
  }).catch(function () {
    if (window.SymulatorBridge && !stan.leki) {
      // Pierwsze uruchomienie: danych jeszcze nie ma – program je pobiera i zawoła appReloadFromBridge.
      stan.czekamNaDane = true;
      wczytywanie('Pobieranie bazy leków i pacjentów (pierwsze uruchomienie, ok. 2 MB)…');
      return false;
    }
    wczytywanie('');
    $('stanDanych').textContent = 'Brak danych – połącz się z internetem, program pobierze bazę leków i pacjentów.';
    tost('Nie udało się wczytać bazy leków i pacjentów. Połącz się z internetem – program pobierze dane automatycznie.', 'blad', 12000);
    return false;
  });
}

/** Treść wskazania jak w gabinecie: bez końcowego „- w przypadkach innych niż określone w ChPL”, od wielkiej litery. */
var KONIEC_CHPL = /\s*[-–]?\s*w przypadkach innych niż (?:określone |określono |wymienione )?w ChPL\s*$/i;
var ODNOSNIK_CHPL = /\s*\((?=[^()]*\b(?:patrz|zob\.?|zobacz)\b)[^()]*\bpunkt\w*[^()]*\)/gi;
function porzadkujWskazanie(t) {
  t = String(t || '').replace(KONIEC_CHPL, '').replace(ODNOSNIK_CHPL, '').replace(/\s+([,.;:])/g, '$1').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/** „We wszystkich zarejestrowanych wskazaniach…” → wskazania z ChPL (pkt 4.1), każde z tym samym poziomem i ceną
 *  (jak w gabinecie). Gdy ChPL nie udało się odczytać, zostaje zdanie z obwieszczenia. */
var WSZYSTKIE_ZAREJESTROWANE = /wszystkich\s+zarejestrowanych\s+wskazaniach/i;
/** Uwagi z pkt 4.1 ChPL (ostrzeżenia, zalecenia, populacja produktu) trafiają do każdego wskazania produktu jako „uw”. */
function rozwinWskazaniaChpl(mapa, uwagi) {
  if (!mapa || !stan.leki) return;
  var n = 0;
  stan.leki.forEach(function (p) {
    var lista = mapa[String(p.id)];
    if (!lista || !lista.length) return;
    p.op.forEach(function (o) {
      if (!o.r || !o.r.poz) return;
      o.r.poz.forEach(function (z) {
        if (!z.w || !z.w.some(function (x) { return WSZYSTKIE_ZAREJESTROWANE.test(x.t); })) return;
        var nowe = [];
        z.w.forEach(function (x) {
          if (!WSZYSTKIE_ZAREJESTROWANE.test(x.t)) { nowe.push(x); return; }
          var uw = (uwagi && uwagi[String(p.id)]) || [];
          lista.forEach(function (c) { nowe.push({ t: c[0], t0: c[0], wiek: c[1] || '', poza: false, chpl: true, uw: uw }); });
          n++;
        });
        z.w = nowe;
      });
    });
  });
  stan.indeksWskazan = null;
  stan.wskazaniaChpl = n;
}

function przygotujLeki(dane) {
  stan.metaLeki = dane.meta || {};
  var produkty = (dane.produkty || []).filter(function (p) { return p.wazne !== false && p.op && p.op.length; });
  var licznik = {}, substancje = {}, drogi = {};
  produkty.forEach(function (p) {
    p._nazwa = p.n + (p.m ? ', ' + p.m : '');
    p._szukaj = p._nazwa.toLowerCase();
    p._n = p.n.toLowerCase();
    p._pl = p.op.some(function (o) { return o.r && o.r.pl; });
    p._subst = (p.s || '').split(/\s*\+\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
    p._subst.forEach(function (s) { substancje[s] = 1; });
    p.op.forEach(function (o) {
      if (o.r && o.r.poz) o.r.poz.forEach(function (z) { (z.w || []).forEach(function (w) { w.t0 = w.t; w.t = porzadkujWskazanie(w.t); }); });
    });
    (p.dp || []).forEach(function (d) { drogi[d] = 1; });
    licznik[p._szukaj] = (licznik[p._szukaj] || 0) + 1;
  });
  produkty.forEach(function (p) { p._dubel = licznik[p._szukaj] > 1; });
  produkty.sort(function (a, b) { return porownaj(a._nazwa, b._nazwa) || porownaj(a.f || '', b.f || ''); });
  stan.leki = produkty;
  stan.substancje = Object.keys(substancje).sort(porownaj);
  stan.drogi = Object.keys(drogi).sort(porownaj);
  stan.indeksWskazan = null;   // budowany przy pierwszym wyszukiwaniu po wskazaniu
}

function pokazStanDanych() {
  var m = stan.metaLeki || {}, mp = stan.metaPacjenci || {};
  $('stanDanych').textContent = 'Baza leków: obwieszczenie MZ ' + (m.data_obwieszczenia || '—') + ', RPL ' + (m.plik_rpl || '—') +
    ' · pacjenci szkoleniowi: ' + stan.pacjenci.length + ' (wersja ' + (mp.wersja || 0) + ')';
}

// Wołane przez program (mostek), gdy sprawdzi aktualizację danych.
window.appSetStatus = function (tekst) {
  if (stan.czekamNaDane) {
    stan.czekamNaDane = false;
    wczytywanie('');
    $('stanDanych').textContent = 'Brak danych – połącz się z internetem i wybierz z menu „Aktualizuj dane”.';
    tost(tekst, 'blad', 15000);
    return;
  }
  if (!stan.leki && /aktualne|Brak połączenia — używam/.test(tekst)) return;
  if (/Brak połączenia i brak|Nie udało/.test(tekst)) tost(tekst, 'blad', 10000);
  else if (!/aktualne/.test(tekst)) tost(tekst, 'info');
};
window.appReloadFromBridge = function (tekst) {
  stan.czekamNaDane = false;
  zaladujDane('Wczytywanie nowej wersji danych…').then(function (ok) { if (ok) { tost(tekst, 'sukces'); odswiezWidok(); } });
};

// ------------------------------------------------------------------ nawigacja
var WIDOKI = { glowna: 'widokGlowna', pacjent: 'widokPacjent', nowa: 'widokNowa', lista: 'widokLista', podglad: 'widokPodglad', anuluj: 'widokAnuluj' };
var biezacy = 'glowna';

/** Przejście do widoku; arg – parametr widoku (np. identyfikator pakietu). */
function idz(widok, arg) {
  if ((widok === 'nowa' || widok === 'lista' || widok === 'podglad' || widok === 'anuluj') && !stan.wizyta) {
    tost(widok === 'nowa' ? 'Aby wystawić receptę, najpierw wprowadź dane pacjenta.' : 'Najpierw wprowadź dane pacjenta.', 'info');
    widok = 'pacjent';
  }
  if (biezacy === 'nowa' && widok !== 'nowa' && typeof formularzOpuszczony === 'function') formularzOpuszczony();
  biezacy = widok;
  Object.keys(WIDOKI).forEach(function (k) { pokaz(WIDOKI[k], k === widok); });
  Array.prototype.forEach.call(document.querySelectorAll('.menu-pozycja[data-widok]'), function (a) { a.classList.toggle('aktywna', a.getAttribute('data-widok') === widok); });
  zamknijMenu();
  if (widok === 'glowna') rysujGlowna();
  if (widok === 'pacjent') przygotujFormularzPacjenta();
  if (widok === 'nowa') otworzFormularz(arg || null);
  if (widok === 'lista') rysujListePakietow();
  if (widok === 'podglad') rysujPodgladPakietu(arg);
  if (widok === 'anuluj') rysujAnulowaniePakietu(arg);
  window.scrollTo(0, 0);
}
function odswiezWidok() { if (biezacy === 'glowna') rysujGlowna(); }

document.addEventListener('click', function (e) {
  var a = e.target.closest('[data-idz]');
  if (a) { e.preventDefault(); idz(a.getAttribute('data-idz')); return; }
  var m = e.target.closest('.menu-pozycja[data-widok]');
  if (m) { e.preventDefault(); idz(m.getAttribute('data-widok')); return; }
  var z = e.target.closest('[data-zamknij]');
  if (z) pokaz(z.getAttribute('data-zamknij'), false);
});

function zamknijMenu() { pokaz('menu', false); pokaz('zaslonaMenu', false); }
$('btnMenu').onclick = function () { var otw = $('menu').classList.contains('ukryte'); pokaz('menu', otw); pokaz('zaslonaMenu', otw); };
$('zaslonaMenu').onclick = zamknijMenu;
$('menuAktualizuj').onclick = function (e) {
  e.preventDefault(); zamknijMenu();
  if (window.SymulatorBridge) { tost('Sprawdzam, czy są nowe dane…', 'info', 3000); window.SymulatorBridge.refresh(); }
  else zaladujDane().then(function (ok) { if (ok) tost('Dane wczytane ponownie.', 'sukces'); });
};
$('menuOProgramie').onclick = function (e) {
  e.preventDefault(); zamknijMenu();
  var m = stan.metaLeki || {}, mp = stan.metaPacjenci || {};
  $('oProgramieTresc').innerHTML =
    '<p>Program szkoleniowy do nauki wystawiania recept elektronicznych. Odwzorowuje formularz recepty systemu gabinetowego, ' +
    'ale nie łączy się z żadnym systemem publicznym i działa na fikcyjnych danych.</p>' +
    '<table><tbody>' +
    '<tr><th>Wersja</th><td>' + esc(WERSJA_INTERFEJSU) + (window.SymulatorBridge ? ' (' + esc(window.SymulatorBridge.platforma) + ')' : ' (podgląd w przeglądarce)') + '</td></tr>' +
    '<tr><th>Obwieszczenie MZ</th><td>' + esc(m.data_obwieszczenia || '—') + '</td></tr>' +
    '<tr><th>Rejestr Produktów Leczniczych</th><td>' + esc(m.plik_rpl || '—') + '</td></tr>' +
    '<tr><th>Baza leków wygenerowana</th><td>' + esc(m.wygenerowano || '—') + ' · produktów: ' + esc(m.liczba_produktow || '—') + '</td></tr>' +
    '<tr><th>Pacjenci szkoleniowi</th><td>' + stan.pacjenci.length + ' (wersja ' + esc(mp.wersja || 0) + ')</td></tr>' +
    (stan.wydanieDanych ? '<tr><th>Wydanie danych</th><td>' + esc(stan.wydanieDanych) + '</td></tr>' : '') +
    Licencja.opisDoOkna() +
    '</tbody></table>';
  pokaz('oknoOProgramie', true);
};
// Ukryty dostęp do administracji pacjentów (Ctrl+Shift+A).
document.addEventListener('keydown', function (e) {
  if (e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) { e.preventDefault(); location.href = 'administracja.html'; }
  if (e.key === 'Escape') { zamknijMenu(); pokaz('oknoPacjenci', false); pokaz('oknoOProgramie', false); }
});

// ------------------------------------------------------------------ strona główna
function rysujGlowna() {
  var w = stan.wizyta;
  pokaz('glownaBezPacjenta', !w);
  pokaz('glownaPacjent', !!w);
  if (!w) return;
  var p = w.pacjent, info = peselInfo(p.pesel), d = info.data.split('-');
  var aktywne = p.ikp === 'aktywne';
  $('glownaPacjent').innerHTML =
    '<div class="nazwisko">' + esc(p.imie + ' ' + p.nazwisko) + '</div>' +
    '<div class="opis">' + lat(wiekNaDzien(info.data)) + ', ' + (p.plec === 'K' ? 'kobieta' : 'mężczyzna') + '</div>' +
    '<div class="pole-etykieta">Konto w IKP ⟳</div><div>' + (aktywne ? 'Aktywne' : 'Nieaktywne') +
      '<span class="kropka" style="background:' + (aktywne ? '#1f8a3b' : '#d14b12') + '"></span></div>' +
    '<div class="pole-etykieta">PESEL</div><div>' + esc(p.pesel) + '</div>' +
    '<div class="pole-etykieta">Data urodzenia</div><div>' + d[0] + '.' + d[1] + '.' + d[2] + '</div>' +
    '<div class="stopka-karty"><a href="#" data-idz="pacjent">Edytuj dane pacjenta</a>' +
    '<button class="btn obrys" id="btnZakoncz">Zakończ obsługę pacjenta</button></div>';
  $('btnZakoncz').onclick = function () { stan.wizyta = null; tost('Zakończono obsługę pacjenta.', 'info'); rysujGlowna(); };
}

// ------------------------------------------------------------------ dane pacjenta
WOJEWODZTWA.forEach(function (w) { $('woj').insertAdjacentHTML('beforeend', '<option value="' + w[0] + '">' + w[0].toUpperCase() + '</option>'); });
$('woj').insertAdjacentHTML('afterbegin', '<option value="" disabled hidden selected>Wybierz z listy</option>');

function znajdzPacjenta(pesel) { return stan.pacjenci.filter(function (p) { return p.pesel === pesel; })[0] || null; }
function wiekPacjenta() { if (!stan.wizyta) return null; var i = peselInfo(stan.wizyta.pacjent.pesel); return i.ok ? wiekNaDzien(i.data) : null; }

function przygotujFormularzPacjenta() {
  var w = stan.wizyta;
  $('pesel').value = w ? w.pacjent.pesel : '';
  sprawdzPesel(!!w);
}

function radio(nazwa) { var r = document.querySelector('input[name=' + nazwa + ']:checked'); return r ? r.value : ''; }
Array.prototype.forEach.call(document.querySelectorAll('input[name=wizyta]'), function (r) {
  r.onchange = function () { pokaz('poleUmowa', radio('wizyta') === 'refundowana'); };
});
$('bezdomny').onchange = function () { $('adresTytul').classList.toggle('wym', !this.checked); };

$('pesel').addEventListener('input', function () {
  this.value = this.value.replace(/\D/g, '');
  sprawdzPesel(false);
});
$('kod').addEventListener('input', function () {
  var c = this.value.replace(/\D/g, '').substr(0, 5); this.value = c.length > 2 ? c.substr(0, 2) + '-' + c.substr(2) : c;
});

function ustawBlad(poleId, tekst) {
  var pole = $(poleId), stary = pole.querySelector('.blad-tekst');
  if (stary) stary.remove();
  pole.classList.toggle('blad', !!tekst);
  if (tekst) pole.insertAdjacentHTML('beforeend', '<div class="blad-tekst">' + esc(tekst) + '</div>');
}

/** Po 11 cyfrach: odszukanie pacjenta w bazie fikcyjnych pacjentów i wypełnienie adresu (jak dane z rejestru). */
function sprawdzPesel(zachowajKontakt) {
  var v = $('pesel').value, karta = $('kartaPesel');
  ustawBlad('polePesel', '');
  pokaz(karta, false);
  if (v.length < 11) return null;
  var info = peselInfo(v);
  if (!info.ok) { ustawBlad('polePesel', info.blad); return null; }
  var p = znajdzPacjenta(v);
  if (!p) { ustawBlad('polePesel', 'Nie znaleziono pacjenta o tym numerze PESEL wśród pacjentów szkoleniowych symulatora.'); return null; }
  var wiek = wiekNaDzien(info.data);
  var d = info.data.split('-');
  karta.innerHTML = '<b>' + esc(p.imie + ' ' + p.nazwisko) + '</b><br><span style="color:var(--szary)">ur. ' + d[2] + '.' + d[1] + '.' + d[0] + '<br>' +
    lat(wiek) + ', ' + (p.plec === 'K' ? 'kobieta' : 'mężczyzna') + '</span>';
  pokaz(karta, true);
  var a = p.adres || {};
  $('bezdomny').checked = !!p.bezdomny; $('adresTytul').classList.toggle('wym', !p.bezdomny);
  $('woj').value = a.wojewodztwo || ''; $('kod').value = a.kod_pocztowy || ''; $('miejsc').value = a.miejscowosc || '';
  $('ulica').value = a.ulica || ''; $('nrdomu').value = a.nr_domu || ''; $('nrlok').value = a.nr_lokalu || '';
  var dziecko = wiek < 18;
  var lbl = $('lblKontaktPacjent');
  lbl.classList.toggle('wyl', dziecko); lbl.querySelector('input').disabled = dziecko;
  document.querySelector('input[name=kontakt][value=' + (dziecko ? 'opiekun' : 'pacjent') + ']').checked = true;
  if (!zachowajKontakt) { $('tel').value = (p.kontakt || {}).telefon || ''; $('email').value = (p.kontakt || {}).email || ''; }
  return p;
}

$('lnkListaPacjentow').onclick = function (e) {
  e.preventDefault();
  $('tabPacjenci').innerHTML = stan.pacjenci.map(function (p) {
    var info = peselInfo(p.pesel);
    return '<tr style="cursor:pointer" data-pesel="' + esc(p.pesel) + '"><td><b>' + esc(p.imie + ' ' + p.nazwisko) + '</b></td><td>' + esc(p.pesel) + '</td><td>' +
      (info.ok ? lat(wiekNaDzien(info.data)) : '?') + ', ' + (p.plec === 'K' ? 'K' : 'M') + '</td><td style="color:var(--szary);font-size:14px">' + esc(p.notatka || '') + '</td></tr>';
  }).join('') || '<tr><td colspan="4" class="pusta">Brak pacjentów szkoleniowych</td></tr>';
  pokaz('oknoPacjenci', true);
};
$('tabPacjenci').onclick = function (e) {
  var tr = e.target.closest('tr[data-pesel]');
  if (!tr) return;
  $('pesel').value = tr.getAttribute('data-pesel');
  pokaz('oknoPacjenci', false);
  sprawdzPesel(false);
};

$('btnZapiszPacjenta').onclick = function () {
  var p = sprawdzPesel(true);
  if (!p) { if (!$('pesel').value) ustawBlad('polePesel', 'To pole jest wymagane'); $('polePesel').scrollIntoView({ block: 'center' }); return; }
  wczytywanie('Zapisywanie danych pacjenta…');
  setTimeout(function () {
    wczytywanie('');
    var zmianaPacjenta = !stan.wizyta || stan.wizyta.pacjent.pesel !== p.pesel;
    stan.wizyta = {
      pacjent: p, rodzaj: radio('wizyta'), umowa: $('umowa').value,
      adres: { wojewodztwo: $('woj').value, kod_pocztowy: $('kod').value, miejscowosc: $('miejsc').value, ulica: $('ulica').value, nr_domu: $('nrdomu').value, nr_lokalu: $('nrlok').value },
      kontakt: { rodzaj: radio('kontakt'), telefon: $('tel').value, email: $('email').value }
    };
    if (zmianaPacjenta && typeof resetFormularza === 'function') resetFormularza();
    idz('glowna');
    if (p.ewus === 'brak_potwierdzenia')
      tost('Dla pacjenta ' + p.imie + ' ' + p.nazwisko + ' nie było możliwości sprawdzenia uprawnienia do świadczeń NFZ.', 'blad', 10000);
    else if (p.ewus === 'brak_uprawnien')
      tost('Pacjent ' + p.imie + ' ' + p.nazwisko + ' nie posiada uprawnień do świadczeń NFZ (eWUŚ).', 'blad', 10000);
  }, 900);
};

// ------------------------------------------------------------------ start (po wczytaniu wszystkich modułów)
window.addEventListener('DOMContentLoaded', function () {
  Array.prototype.forEach.call(document.querySelectorAll('[data-dzis]'), function (el) {
    var d = new Date(); el.textContent = DNI[d.getDay()] + ', ' + dwa(d.getDate()) + '.' + dwa(d.getMonth() + 1) + '.' + d.getFullYear();
  });
  idz('glowna');
  Licencja.start().then(function (ok) { if (ok) zaladujDane(); });
});
