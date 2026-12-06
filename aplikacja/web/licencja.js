// =====================================================================
//  Licencja programu i odszyfrowanie danych.
//
//  Model: licencje instytucjonalne dla uczelni (decyzja właściciela, 06.12.2026)
//   - student: kod aktywacyjny → serwer zwraca podpisaną licencję przypisaną do tej instalacji,
//   - pracownia: podpisany plik licencja.lic (wgrany przez dział IT albo wczytany ręcznie),
//   - po dacie ważności program się blokuje.
//  Licencja: SER-LIC-1.<dane base64url>.<podpis RSA-SHA256 base64url> – sprawdzana bez internetu.
//  Dane (baza leków, ankiety…) są zaszyfrowane; klucz wydania danych daje serwer tylko ważnym licencjom.
// =====================================================================
'use strict';

// Klucz publiczny do sprawdzania podpisu licencji (para do KLUCZ_LICENCJI na serwerze).
// Pusty = licencjonowanie wyłączone (wersje przed konfiguracją kluczy).
var LICENCJA_KLUCZ_PUBLICZNY = '';
var LICENCJA_SERWER = 'https://script.google.com/macros/s/AKfycbx-Jbqum57lnS00Y6iAFZUHp94xJqfMbdQu5sJ5bxZn8_ta_jX0ssxibo1DDjQSKDTgFQ/exec';
var LICENCJA_KONTAKT = 'tomasz.macioch@tommacmed.com';

var Licencja = (function () {
  var konf = { klucz: LICENCJA_KLUCZ_PUBLICZNY, serwer: LICENCJA_SERWER, dane: null };
  // Testy w przeglądarce (bez programu Windows) mogą podać własne klucze i serwer.
  if (!window.SymulatorBridge && window.TEST_LICENCJA) {
    Object.keys(window.TEST_LICENCJA).forEach(function (k) { konf[k] = window.TEST_LICENCJA[k]; });
  }
  // Wymagana w programie (mostek Windows/Android/iOS) i w testach licencji; mostek testowy interfejsu ('test') – bez licencji.
  // Ominięcie sprawdzenia nie daje danych: program serwuje tylko pliki zaszyfrowane, a klucz wydania daje serwer.
  var mostek = window.SymulatorBridge && window.SymulatorBridge.platforma !== 'test';
  var wymagana = !!konf.klucz && (!!mostek || !!window.TEST_LICENCJA);
  var biezaca = null;          // dane licencji (payload)
  var kluczPodpisu = null;     // CryptoKey (cache)
  var poAktywacji = null;      // resolve z start(), gdy licencję trzeba było dopiero wpisać

  var K = { token: 'lic_token', inst: 'lic_instalacja', klucze: 'lic_klucze', sprawdzono: 'lic_sprawdzono', data: 'lic_ostatnia_data' };
  function czytaj(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function zapisz(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* brak pamięci */ } }

  // ---------------------------------------------------------------- instalacja i data
  function instalacja() {
    var z = window.SymulatorBridge && window.SymulatorBridge.instalacja;   // stały identyfikator komputera (program Windows)
    if (z && /^[0-9a-f-]{16,64}$/.test(z)) { if (czytaj(K.inst) !== z) zapisz(K.inst, z); return z; }
    var i = czytaj(K.inst);
    if (!i || !/^[0-9a-f-]{16,64}$/.test(i)) {
      var b = new Uint8Array(16); crypto.getRandomValues(b);
      i = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('')
        .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
      zapisz(K.inst, i);
    }
    return i;
  }
  function dataLokalna(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /** Dzisiejsza data; cofnięcie zegara komputera nie przedłuża licencji (pamiętamy najpóźniejszą widzianą datę). */
  function dzis() {
    var d = dataLokalna(new Date()), ost = czytaj(K.data) || '';
    if (d > ost) { zapisz(K.data, d); return d; }
    return ost;
  }
  function dataPL(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? m[3] + '.' + m[2] + '.' + m[1] : (d || '—'); }

  // ---------------------------------------------------------------- podpis
  function b64uNaBajty(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '==='.slice((s.length + 3) % 4);
    var t = atob(s), b = new Uint8Array(t.length);
    for (var i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
    return b;
  }
  function pemNaBajty(pem) { return b64uNaBajty(String(pem).replace(/-----[^-]+-----/g, '').replace(/\\n|\s/g, '')); }
  function klucz() {
    if (kluczPodpisu) return Promise.resolve(kluczPodpisu);
    return crypto.subtle.importKey('spki', pemNaBajty(konf.klucz), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
      .then(function (k) { kluczPodpisu = k; return k; });
  }
  /** Token → Promise<payload> albo odrzucenie, gdy podpis lub format są złe. */
  function weryfikuj(token) {
    var m = /^SER-LIC-1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(token || '').replace(/\s/g, ''));
    if (!m) return Promise.reject(new Error('To nie jest plik licencji Symulatora e-recepty.'));
    return klucz().then(function (k) {
      return crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, b64uNaBajty(m[2]), new TextEncoder().encode(m[1]));
    }).then(function (ok) {
      if (!ok) throw new Error('Licencja ma nieprawidłowy podpis.');
      var p = JSON.parse(new TextDecoder().decode(b64uNaBajty(m[1])));
      if (p.v !== 1 || !p.lic || !p.do) throw new Error('Nieprawidłowy plik licencji.');
      p._token = m[0];
      return p;
    });
  }
  /** Czy licencja obowiązuje na tym komputerze dziś: '' = tak, inaczej powód. */
  function powodNiewaznej(p) {
    if (p.typ === 'student' && p.inst !== instalacja()) return 'Licencja została aktywowana na innym komputerze. Wpisz kod aktywacyjny.';
    if (p.typ !== 'student' && p.typ !== 'pracownia') return 'Nieznany rodzaj licencji.';
    if (p.do < dzis()) return 'Licencja ' + opis(p) + ' wygasła ' + dataPL(p.do) + '. Aby dalej korzystać z programu, potrzebna jest nowa licencja – skontaktuj się z uczelnią.';
    return '';
  }
  function opis(p) { return [p.uczelnia, p.jednostka].filter(Boolean).join(' – '); }

  // ---------------------------------------------------------------- źródła licencji
  /** Plik licencji pracowni podany przez program (C:\ProgramData\SymulatorERecepty\licencja.lic lub folder programu). */
  function plikPracowni() {
    if (!window.SymulatorBridge) return Promise.resolve(null);
    return fetch('/licencja-pracowni', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : null; }).catch(function () { return null; });
  }
  function sprobuj(token) {
    if (!token) return Promise.resolve(null);
    return weryfikuj(token).then(function (p) { return { p: p, powod: powodNiewaznej(p) }; }, function () { return null; });
  }

  // ---------------------------------------------------------------- serwer
  function serwer(cialo) {
    return fetch(konf.serwer, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cialo), redirect: 'follow' })
      .then(function (r) { return r.json(); }, function () { throw { kod: 'SIEC', komunikat: 'Brak połączenia z serwerem licencji. Sprawdź dostęp do internetu.' }; })
      .then(function (w) { if (!w || !w.ok) throw { kod: (w && w.kod) || 'BLAD', komunikat: (w && w.komunikat) || 'Błąd serwera licencji.' }; return w; });
  }
  var BLEDY_BLOKUJACE = ['LICENCJA_UNIEWAZNIONA', 'LICENCJA_WYGASLA', 'LICENCJA_COFNIETA', 'LICENCJA_INNEGO_KOMPUTERA', 'NIEZNANA_LICENCJA'];
  /** Odpowiedź serwera o licencji: odświeżony token (np. przedłużenie) albo blokada. */
  function obsluzStan(w) {
    if (w.licencja) return weryfikuj(w.licencja).then(function (p) { if (!powodNiewaznej(p)) { zapisz(K.token, p._token); ustaw(p); } });
    return Promise.resolve();
  }
  function zablokujPoBledzie(e) {
    if (e && BLEDY_BLOKUJACE.indexOf(e.kod) >= 0) {
      if (biezaca && czytaj(K.token) === biezaca._token) zapisz(K.token, null);
      biezaca = null;
      pokazEkran(e.komunikat, false);
      return true;
    }
    return false;
  }

  /** Raz na dobę (gdy jest internet): czy licencja nie została unieważniona albo przedłużona. */
  function sprawdzOnline(wymus) {
    if (!wymagana || !biezaca) return;
    var teraz = Date.now(), ost = Number(czytaj(K.sprawdzono) || 0);
    if (!wymus && teraz - ost < 20 * 3600 * 1000) return;
    serwer({ akcja: 'klucz_danych', licencja: biezaca._token, instalacja: instalacja(), wersja: wersja() })
      .then(function (w) { zapisz(K.sprawdzono, String(teraz)); return obsluzStan(w); })
      .catch(function (e) { zablokujPoBledzie(e); });
  }
  function wersja() { return typeof WERSJA_INTERFEJSU !== 'undefined' ? WERSJA_INTERFEJSU : ''; }

  // ---------------------------------------------------------------- klucze i odszyfrowanie danych
  function klucze() { try { return JSON.parse(czytaj(K.klucze) || '{}'); } catch (e) { return {}; } }
  /** Klucz wydania danych: z pamięci albo z serwera (tylko z ważną licencją). */
  function kluczDanych(wydanie) {
    var zapisane = klucze();
    if (zapisane[wydanie]) return Promise.resolve(zapisane[wydanie]);
    if (!biezaca) return Promise.reject({ kod: 'BRAK_LICENCJI', komunikat: 'Brak licencji programu.' });
    return serwer({ akcja: 'klucz_danych', licencja: biezaca._token, instalacja: instalacja(), wydanie: wydanie, wersja: wersja() })
      .then(function (w) {
        var nowe = {}; nowe[wydanie] = w.klucz;
        Object.keys(zapisane).slice(-2).forEach(function (k) { nowe[k] = zapisane[k]; });   // ostatnie wydania
        zapisz(K.klucze, JSON.stringify(nowe));
        zapisz(K.sprawdzono, String(Date.now()));
        return obsluzStan(w).then(function () { return w.klucz; });
      }, function (e) {
        if (!zablokujPoBledzie(e) && e.kod === 'SIEC')
          e.komunikat = 'Pobrano nową wersję danych, ale do jej odblokowania potrzebne jest połączenie z internetem. Połącz się i uruchom program ponownie.';
        throw e;
      });
  }
  /** Plik .enc (SER1 | IV 12 B | szyfrogram + znacznik GCM) → obiekt JSON. */
  function odszyfruj(bufor, kluczB64, nazwa) {
    var b = new Uint8Array(bufor);
    if (b.length < 32 || String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'SER1') return Promise.reject(new Error('Uszkodzony plik danych: ' + nazwa));
    var surowy = Uint8Array.from(atob(kluczB64), function (c) { return c.charCodeAt(0); });
    return crypto.subtle.importKey('raw', surowy, 'AES-GCM', false, ['decrypt']).then(function (k) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(4, 16), additionalData: new TextEncoder().encode(nazwa) }, k, b.subarray(16));
    }).then(function (gz) {
      var strumien = new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(strumien).text();
    }).then(function (t) { return JSON.parse(t); });
  }

  // ---------------------------------------------------------------- start i ekran
  function ustaw(p) {
    biezaca = p;
    var el = document.getElementById('licencjaEtykieta');
    if (el) {
      el.textContent = (p.proba ? 'wersja próbna · ' : '') + 'licencja: ' + (p.uczelnia || '') + ' · do ' + dataPL(p.do);
      el.title = opis(p);
      el.classList.remove('ukryte');
    }
  }

  /** Promise<true>, gdy można wczytać dane (licencja ważna albo licencjonowanie wyłączone). */
  function start() {
    if (!wymagana) return Promise.resolve(true);
    instalacja(); dzis();
    return Promise.all([sprobuj(czytaj(K.token)), plikPracowni().then(sprobuj)]).then(function (w) {
      var wlasna = w[0], pracownia = w[1];
      var dobra = (wlasna && !wlasna.powod) ? wlasna : (pracownia && !pracownia.powod) ? pracownia : null;
      if (dobra) {
        ustaw(dobra.p);
        setTimeout(function () { sprawdzOnline(false); }, 3000);
        return true;
      }
      var powod = (wlasna && wlasna.powod) || (pracownia && pracownia.powod) || '';
      pokazEkran(powod, false);
      return new Promise(function (res) { poAktywacji = res; });
    });
  }

  function $(id) { return document.getElementById(id); }
  function pokazEkran(powod, moznaZamknac) {
    var e = $('ekranLicencji'); if (!e) return;
    $('licPowod').textContent = powod || 'Ten program wymaga licencji uczelni. Wpisz kod aktywacyjny otrzymany od prowadzącego zajęcia albo wczytaj plik licencji.';
    $('licPowod').className = powod ? 'ramka-blad' : 'ramka-info';
    $('licInstalacja').textContent = instalacja();
    $('licKontakt').textContent = LICENCJA_KONTAKT;
    $('licBlad').textContent = '';
    pokazEl('licZamknij', !!moznaZamknac);
    pokazEl('ekranLicencji', true);
    setTimeout(function () { $('licKod').focus(); }, 50);
  }
  function pokazEl(id, tak) { var e = $(id); if (e) e.classList.toggle('ukryte', !tak); }
  function zakoncz(p, komunikat) {
    ustaw(p);
    pokazEl('ekranLicencji', false);
    if (typeof tost === 'function') tost(komunikat, 'sukces');
    if (poAktywacji) { var r = poAktywacji; poAktywacji = null; r(true); }
    else if (typeof zaladujDane === 'function' && !stan.leki) zaladujDane();
  }
  function blad(t) { $('licBlad').textContent = t; }

  function aktywujKodem() {
    var kod = $('licKod').value.trim();
    if (!kod) return blad('Wpisz kod aktywacyjny.');
    $('licAktywuj').disabled = true; blad('');
    serwer({ akcja: 'aktywuj', kod: kod, instalacja: instalacja(), wersja: wersja() })
      .then(function (w) { return weryfikuj(w.licencja); })
      .then(function (p) {
        var pw = powodNiewaznej(p); if (pw) throw { komunikat: pw };
        zapisz(K.token, p._token);
        zakoncz(p, 'Program aktywowany: ' + opis(p) + ', licencja ważna do ' + dataPL(p.do) + '.');
      })
      .catch(function (e) { blad((e && (e.komunikat || e.message)) || 'Nie udało się aktywować programu.'); })
      .then(function () { $('licAktywuj').disabled = false; });
  }
  function wczytajPlik(plik) {
    if (!plik) return;
    blad('');
    plik.text().then(weryfikuj).then(function (p) {
      var pw = powodNiewaznej(p); if (pw) throw new Error(pw);
      zapisz(K.token, p._token);
      zakoncz(p, 'Wczytano licencję: ' + opis(p) + ', ważna do ' + dataPL(p.do) + '.');
    }).catch(function (e) { blad(e.message || 'Nie udało się wczytać pliku licencji.'); })
      .then(function () { $('licPlik').value = ''; });
  }

  function podlacz() {
    if (!$('ekranLicencji')) return;
    $('licAktywuj').onclick = aktywujKodem;
    $('licKod').onkeydown = function (e) { if (e.key === 'Enter') aktywujKodem(); };
    $('licPlik').onchange = function () { wczytajPlik(this.files && this.files[0]); };
    $('licZamknij').onclick = function () { pokazEl('ekranLicencji', false); };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', podlacz); else podlacz();

  /** Wiersze do okna „O programie”. */
  function opisDoOkna() {
    if (!wymagana) return '';
    if (!biezaca) return '<tr><th>Licencja</th><td>brak</td></tr>';
    var p = biezaca;
    return '<tr><th>Licencja</th><td>' + esc(opis(p)) + (p.proba ? ' <b>(wersja próbna)</b>' : '') + '<br>' +
      (p.typ === 'pracownia' ? 'licencja pracowni' : 'licencja studenta') + ', ważna do ' + esc(dataPL(p.do)) +
      ' · <a href="#" id="licZmien">zmień licencję</a></td></tr>' +
      '<tr><th>Identyfikator instalacji</th><td>' + esc(instalacja()) + '</td></tr>';
  }
  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'licZmien') { e.preventDefault(); pokazEl('oknoOProgramie', false); pokazEkran('', true); }
  });

  return {
    wymagana: function () { return wymagana; },
    start: start, kluczDanych: kluczDanych, odszyfruj: odszyfruj, sprawdzOnline: sprawdzOnline,
    biezaca: function () { return biezaca; }, opisDoOkna: opisDoOkna, adresDanych: function () { return konf.dane; }
  };
})();
