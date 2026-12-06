/*
 * Symulator e-recepty – pakiety recept: zapis, lista, podgląd, edycja, usuwanie, podpis (symulacja) i wydruk PDF.
 * Pakiety są trwale zapisywane w programie (pamięć profilu WebView2), osobno dla każdego pacjenta.
 */
'use strict';
/* global stan, F, $, esc, pokaz, tost, liczba, zl, fmtLiczba, dataPL, dodajDni, roznicaDni, dwa, losowyId, pamiecCzytaj, pamiecZapisz, zapytaj,
   idz, wczytywanie, peselInfo, wiekNaDzien, oddzialNfz, POZIOMY, LEKARZ, PLACOWKA, opakowanie, wybranaOdplatnosc, oblicz, maPsych, nowyNumerRecepty,
   jednostkaDawki, PORY, dniOkresu */

var KLUCZ_PAKIETOW = 'sym_pakiety';
var MAKS_RECEPT_W_PAKIECIE = 5;

function pobierzPakiety() { return pamiecCzytaj(KLUCZ_PAKIETOW, []); }
function zapiszPakiety(l) { if (!pamiecZapisz(KLUCZ_PAKIETOW, l)) tost('Nie udało się zapisać pakietów recept w pamięci programu.', 'blad'); }
function pobierzPakiet(id) { return pobierzPakiety().filter(function (p) { return p.id === id; })[0] || null; }
function teraz() { var d = new Date(); return d.getFullYear() + '-' + dwa(d.getMonth() + 1) + '-' + dwa(d.getDate()) + 'T' + dwa(d.getHours()) + ':' + dwa(d.getMinutes()) + ':' + dwa(d.getSeconds()); }
function dataGodz(iso) { return iso.replace('T', ' ').substr(0, 19); }

// ------------------------------------------------------------------ budowa recepty z leku formularza
function czestTekst(czest, x) {
  switch (czest) {
    case 'Raz dziennie': return 'raz dziennie';
    case '2 x dziennie': case '3 x dziennie': case '4 x dziennie': return czest;
    case 'Co x godzin': return 'co ' + fmtLiczba(liczba(x.coIleGodzin)) + ' godz.';
    case 'Co x dni': return 'co ' + fmtLiczba(liczba(x.coIleDni)) + ' dni';
    case 'X razy miesięcznie': return fmtLiczba(liczba(x.razyMies)) + ' razy w miesiącu';
    case 'Co x miesięcy': return 'co ' + fmtLiczba(liczba(x.coIleMies)) + ' mies.';
    default: return '';
  }
}
/** Linie „D.S.” wydruku: [{dni, tekst}] – tekst pogrubiony jak w gabinecie. */
function liniaDS(l) {
  var j = jednostkaDawki(l), d = l.dawk;
  if (d.tryb === 'uproszczone') {
    var u = d.upr, t = [];
    if (liczba(u.dawka) > 0 && u.czest) t.push(czestTekst(u.czest, u) + ' ' + fmtLiczba(liczba(u.dawka)) + ' ' + j + ',');
    if (u.opis) t.push(u.opis);
    return [{ dni: '', tekst: t.join(' ') }];
  }
  return d.okresy.map(function (ok) {
    var dni = dniOkresu(ok), t;
    if (ok.typ === 'pora') {
      t = PORY.filter(function (p) { return ok.pory[p[0]] && ok.pory[p[0]].on; }).map(function (p) {
        var x = ok.pory[p[0]];
        return ({ rano: 'rano', poludnie: 'w południe', popoludnie: 'po południu', wieczor: 'wieczorem' })[p[0]] + ' ' + fmtLiczba(liczba(x.dawka)) + ' ' + j + (x.uszcz ? ' (' + x.uszcz.toLowerCase() + ')' : '');
      }).join(', ') + ',';
    } else {
      t = czestTekst(ok.czest, ok) + ' ' + fmtLiczba(liczba(ok.dawka)) + ' ' + j + ',';
    }
    ok.warunki.forEach(function (w) { t += ' ' + w.opis + ': ' + czestTekst(w.czest, w) + ' ' + fmtLiczba(liczba(w.dawka)) + ' ' + j + ','; });
    if (ok.przerwa) t += ' przerwa ' + fmtLiczba(liczba(ok.dniPrzerwy)) + ' dni, cykle: ' + fmtLiczba(liczba(ok.cykle)) + ',';
    return { dni: dni > 0 ? fmtLiczba(dni) + ' dni' : '', tekst: t };
  });
}
/** Recepta na lek recepturowy – migawka danych receptury. */
function zbudujRecepteRecepturowa(l, dataOd, numer, cykl) {
  var r = l.rec, psych = r.skladniki.filter(function (s) { return s.psych; });
  return {
    rodzaj: 'recepturowy', numer: numer, lekId: l.id, dataOd: dataOd, cykl: cykl || null,
    nazwa: 'Lek recepturowy', moc: 'M.f. ' + r.postac, postac: r.postac, kategoria: r.kat,
    skladniki: r.skladniki.map(function (s) {
      return { nazwa: s.nazwa, lac: s.lac || s.nazwa, skroty: s.skroty.slice(), ilosc: s.ilosc, jedn: s.jedn, psych: s.psych,
        pDawka: s.pDawka, pJedn: s.pJedn, pSlownie: s.pSlownie, przekr: s.przekr, zeSlownika: czyZeSlownika(s) };
    }),
    skrotDawek: r.skrotDawek, iloscDawek: r.iloscDawek, liczbaOp: r.iloscOp === '' ? null : Number(r.iloscOp),
    dawka: r.dawka, czest: r.czest, coIleGodzin: r.coIleGodzin, opis: r.opis,
    odplatnosc: r.odpl, odplatnoscOpis: r.odpl === 'R' ? 'R (Ryczałt)' : '100% (pełnopłatne)',
    cito: r.cito, d365: r.d365, nz: false, uwagi: r.uwagi,
    psych: psych.length ? { dawka: psych[0].pDawka, jedn: psych[0].pJedn, slownie: psych[0].pSlownie } : null,
    ds: [], status: 'Niepodpisana'
  };
}
function zbudujRecepte(l, dataOd, numer, cykl) {
  if (czyRecepturowy(l)) return zbudujRecepteRecepturowa(l, dataOd, numer, cykl);
  var o = opakowanie(l), odpl = wybranaOdplatnosc(l), w = oblicz(l);
  return {
    numer: numer, lekId: l.id, dataOd: dataOd, cykl: cykl || null,
    nazwa: l.p.n, moc: l.p.m, postac: l.p.f, pod: l.p.pod, opakowanie: o.o, gtin: o.g, kategoria: o.k, refundowany: !!o.r,
    odplatnosc: POZIOMY[odpl.poziom].k, odplatnoscOpis: POZIOMY[odpl.poziom].d, cena: odpl.cena, wskazanie: odpl.t && odpl.t !== '—' ? odpl.t : '', trybOdpl: l.odpl.tryb,
    ankieta: l.odpl.tryb === 'automatyczne' ? { nr: l.odpl.nr || nowyNumerAnkiety(), data: dzisISO(), icd: rozpoznanieEfektywne(l) } : null,
    d365: l.opcje.d365, cito: l.opcje.cito, nz: l.opcje.nz,
    rodzaj: 'gotowy', psych: maPsych(l) ? { dawka: l.psych.dawka, jedn: l.psych.jedn, slownie: l.psych.slownie } : null,
    dawkowanie: l.dawk.tryb, ds: liniaDS(l), dniTerapii: l.dawk.tryb === 'rozszerzone' ? w.dni : null,
    liczbaOp: liczba(l.liczbaOp), droga: l.droga, info: l.info, uszcz: l.uszcz.slice(), uwagi: l.uwagi,
    status: 'Niepodpisana'
  };
}
function migawkaFormularza(Fs, lekIds) {
  return JSON.parse(JSON.stringify(Fs, function (k, v) {
    if (k === 'p' || k === '_wyniki' || k === 'wyniki' || k === 'pokazBledy') return undefined;
    return v;
  }), function (k, v) { return v; });
}
function naglowekPakietu(Fs) {
  var w = stan.wizyta, p = w.pacjent;
  return {
    pacjent: { imie: p.imie, nazwisko: p.nazwisko, pesel: p.pesel, data: p.data_urodzenia, plec: p.plec, adres: w.adres, bezdomny: p.bezdomny },
    refundacja: Fs.refundacja, daneRef: Fs.daneRef, oddzial: Fs.oddzial, upr: Fs.upr.slice(), narko: Fs.narko,
    przewlekle: Fs.przewlekle ? { liczba: Fs.cykl.liczba, czest: Fs.cykl.czest, wyprz: Fs.cykl.wyprz } : null
  };
}

/** Wystawienie: każdy lek to recepta; pakiety po maks. 5 recept; recepta cykliczna – N osobnych pakietów. */
function wystawRecepty(Fs) {
  var recepty = [];
  Fs.leki.forEach(function (l) {
    if (Fs.przewlekle) {
      var n = liczba(Fs.cykl.liczba), cz = liczba(Fs.cykl.czest), wp = liczba(Fs.cykl.wyprz);
      for (var i = 0; i < n; i++) {
        var data = i === 0 ? l.dataOd : dodajDni(l.dataOd, (cz - wp) + (i - 1) * cz);
        recepty.push(zbudujRecepte(l, data, i === 0 ? l.numer : nowyNumerRecepty(), { nr: i + 1, z: n }));
      }
    } else recepty.push(zbudujRecepte(l, l.dataOd, l.numer));
  });
  var nag = naglowekPakietu(Fs), wszystkie = pobierzPakiety(), czas = teraz();
  // Podział na pakiety jak w gabinecie: leki gotowe po maks. 5 recept; każdy lek recepturowy i każda
  // recepta cykliczna (pacjent przewlekle chory) to osobny pakiet z własnym PIN-em.
  var grupy = [], gotowe = recepty.filter(function (r) { return r.rodzaj !== 'recepturowy'; });
  var naPakiet = Fs.przewlekle ? 1 : MAKS_RECEPT_W_PAKIECIE;
  for (var s = 0; s < gotowe.length; s += naPakiet) grupy.push(gotowe.slice(s, s + naPakiet));
  recepty.filter(function (r) { return r.rodzaj === 'recepturowy'; }).forEach(function (r) { grupy.push([r]); });
  grupy.forEach(function (czesc) {
    var ids = czesc.map(function (r) { return r.lekId; });
    var form = migawkaFormularza(Fs);
    form.leki = form.leki.filter(function (l) { return ids.indexOf(l.id) >= 0; });
    var ostrz = [];
    Fs.leki.filter(function (l) { return ids.indexOf(l.id) >= 0; }).forEach(function (l) {
      ostrzezeniaReceptury(l).forEach(function (t) { czesc.forEach(function (r) { if (r.lekId === l.id) ostrz.push({ numer: r.numer, tekst: t }); }); });
    });
    wszystkie.push({ id: losowyId(), pesel: nag.pacjent.pesel, utworzono: czas, status: 'Niepodpisany', pin: '', naglowek: nag, recepty: czesc, formularz: form, ostrzezenia: ostrz });
  });
  zapiszPakiety(wszystkie);
}

/** Edycja: nowy identyfikator i data wystawienia, te same numery recept (jak w gabinecie). */
function zaktualizujPakiet(Fs) {
  var wszystkie = pobierzPakiety(), stary = wszystkie.filter(function (p) { return p.id === Fs.edycja; })[0];
  if (!stary) { tost('Nie znaleziono pakietu do aktualizacji.', 'blad'); return; }
  var recepty = stary.recepty.map(function (r) {
    var l = Fs.leki.filter(function (x) { return x.id === r.lekId; })[0];
    if (!l) return r;
    var dawny = (stary.formularz.leki.filter(function (x) { return x.id === r.lekId; })[0] || {}).dataOd || r.dataOd;
    var przesun = roznicaDni(dawny, l.dataOd);
    return zbudujRecepte(l, dodajDni(r.dataOd, przesun), r.numer, r.cykl);
  });
  var nag = naglowekPakietu(Fs);
  nag.przewlekle = stary.naglowek.przewlekle;
  var form = migawkaFormularza(Fs);
  form.edycja = null;
  var ostrz = [];
  Fs.leki.forEach(function (l) { ostrzezeniaReceptury(l).forEach(function (t) { recepty.forEach(function (r) { if (r.lekId === l.id) ostrz.push({ numer: r.numer, tekst: t }); }); }); });
  var nowy = { id: losowyId(), pesel: stary.pesel, utworzono: teraz(), status: 'Niepodpisany', pin: '', naglowek: nag, recepty: recepty, formularz: form, ostrzezenia: ostrz };
  zapiszPakiety(wszystkie.filter(function (p) { return p.id !== stary.id; }).concat([nowy]));
}

// ------------------------------------------------------------------ ikony rodzaju recept (jak na liście w gabinecie)
var IKONY = {
  gotowy: ['Lek gotowy', '<svg viewBox="0 0 26 16" width="22" height="14" aria-hidden="true"><rect x="1.5" y="1.5" width="8" height="13" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M1.5 8h8v2.5a4 4 0 0 1-8 0z" fill="currentColor"/><circle cx="18.5" cy="9" r="6" fill="currentColor"/><path d="M14.5 13L22.5 5" stroke="#fff" stroke-width="1.8"/></svg>'],
  narkotyczny: ['Lek narkotyczny', '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><g fill="currentColor">' +
    [[0, 8.5, 2.4], [38, 7, 2], [-38, 7, 2], [78, 5.4, 1.7], [-78, 5.4, 1.7]].map(function (x) {
      return '<ellipse cx="12" cy="' + (16 - x[1]) + '" rx="' + x[2] + '" ry="' + x[1] + '" transform="rotate(' + x[0] + ' 12 16)"/>';
    }).join('') + '<rect x="11.3" y="15" width="1.4" height="7"/></g></svg>'],
  recepturowy: ['Lek recepturowy', '<svg viewBox="0 0 16 18" width="13" height="15" aria-hidden="true"><rect x="1" y="1" width="14" height="3" fill="currentColor"/>' +
    '<rect x="2" y="5" width="12" height="12" rx="1" fill="currentColor"/><path d="M8 7.5v7M4.5 11h7" stroke="#fff" stroke-width="2"/></svg>']
};
function ikonaRodzaju(k) { return '<span class="ikona-rodzaju" data-tip="' + IKONY[k][0] + '">' + IKONY[k][1] + '</span>'; }
function ikonyPakietu(p) {
  var k = [];
  if (p.recepty.some(function (r) { return r.rodzaj !== 'recepturowy'; })) k.push('gotowy');
  if (p.recepty.some(function (r) { return r.rodzaj === 'recepturowy'; })) k.push('recepturowy');
  if (p.recepty.some(function (r) { return !!r.psych; })) k.push('narkotyczny');
  return k.map(ikonaRodzaju).join('');
}

// ------------------------------------------------------------------ lista pakietów
var listaStan = { zaznaczone: {}, rozwiniete: {}, menu: null };
function pakietyPacjenta() {
  var pesel = stan.wizyta ? stan.wizyta.pacjent.pesel : null;
  return pobierzPakiety().filter(function (p) { return p.pesel === pesel; }).sort(function (a, b) { return a.utworzono < b.utworzono ? -1 : a.utworzono > b.utworzono ? 1 : 0; });   // jak w gabinecie: od najstarszego
}
function badge(status) { return '<span class="badge' + (status === 'Wystawiony' ? ' wyst' : /nulowany/.test(status) ? ' anul' : '') + '">' + esc(status) + '</span>'; }
/** Status recepty w pakiecie (pole r.status: Niepodpisana / Wystawiona / Anulowana). */
function statusRecepty(p, r) { return r.status === 'Anulowana' ? 'Anulowana' : (p.status === 'Niepodpisany' ? 'Niepodpisana' : 'Wystawiona'); }
function czyMoznaAnulowac(p) { return p.status === 'Wystawiony' || p.status === 'Częściowo anulowany'; }
function rysujListePakietow() {
  var lista = pakietyPacjenta();
  var niepodp = lista.filter(function (p) { return p.status === 'Niepodpisany'; });
  var zazn = niepodp.filter(function (p) { return listaStan.zaznaczone[p.id]; });
  var h = '<div class="przyciski" style="justify-content:space-between;margin-top:0"><button class="btn obrys" data-idz="nowa">Nowa recepta</button>' +
    '<span style="display:flex;gap:12px;flex-wrap:wrap"><button class="btn pelny" data-la="podpiszWybrane"' + (zazn.length ? '' : ' disabled') + '>Podpisz i wyślij wybrane</button>' +
    '<button class="btn pelny" data-la="podpiszWszystkie"' + (niepodp.length ? '' : ' disabled') + '>Podpisz i wyślij wszystkie</button></span></div>' +
    '<p style="text-align:right;color:var(--szary);font-size:14px">Wszystkich pozycji <b>' + lista.length + '</b></p>' +
    '<div class="tabela-pakietow"><table><thead><tr><th></th><th></th><th>Data wystawienia</th><th>Liczba recept</th><th>Rodzaj</th><th>Status</th><th>PIN</th><th>Akcje</th></tr></thead><tbody>';
  if (!lista.length) h += '<tr><td colspan="8" class="pusta">Brak elementów na liście</td></tr>';
  lista.forEach(function (p) {
    var np = p.status === 'Niepodpisany';
    h += '<tr><td><input type="checkbox" data-la="zaznacz" data-id="' + p.id + '"' + (listaStan.zaznaczone[p.id] && np ? ' checked' : '') + (np ? '' : ' disabled') + '></td>' +
      '<td><span class="info-ikona" data-la="rozwin" data-id="' + p.id + '" title="Szczegóły pakietu">i</span></td>' +
      '<td>' + esc(dataGodz(p.utworzono)) + '</td><td>' + p.recepty.length + '</td><td class="rodzaj">' + ikonyPakietu(p) + '</td><td>' + badge(p.status) + '</td><td><b>' + esc(p.pin || '') + '</b></td>' +
      '<td class="akcje"><a href="#" data-la="zobacz" data-id="' + p.id + '">Zobacz</a>' + (np ? '<a href="#" data-la="edytuj" data-id="' + p.id + '">Edytuj</a><a href="#" data-la="podpisz" data-id="' + p.id + '">Podpisz</a>' :
        (czyMoznaAnulowac(p) ? '<a href="#" data-la="anuluj" data-id="' + p.id + '">Anuluj</a>' : '') + '<a href="#" data-la="wydruk" data-id="' + p.id + '">Wydruk</a>') +
      '<span class="menu-akcji"><a href="#" data-la="menu" data-id="' + p.id + '" title="Więcej akcji">•••</a>' +
      (listaStan.menu === p.id ? '<div class="lista"><button data-la="usun" data-id="' + p.id + '"' + (np ? '' : ' disabled') + '>Usuń pakiet recept</button><button data-la="weryfikacja" data-id="' + p.id + '">Wyniki weryfikacji pakietu</button></div>' : '') + '</span></td></tr>';
    if (listaStan.rozwiniete[p.id]) {
      h += '<tr class="szczegoly-pakietu"><td></td><td colspan="7">' + p.recepty.map(function (r, i) {
        if (r.rodzaj === 'recepturowy') return 'Recepta ' + (i + 1) + ': <b>Lek recepturowy</b> (' + esc(r.kategoria + ', M.f. ' + r.postac) + ')' +
          (r.liczbaOp ? ' × ' + r.liczbaOp + ' op.' : '') + ' – odpłatność ' + esc(r.odplatnosc) + ', realizacja od ' + dataPL(r.dataOd) + ' · nr ' + esc(r.numer);
        return 'Recepta ' + (i + 1) + ': <b>' + esc(r.nazwa + ' ' + r.moc) + '</b>, ' + esc(r.opakowanie) + ' × ' + fmtLiczba(r.liczbaOp) + ' – odpłatność ' + esc(r.odplatnosc) +
          ', realizacja od ' + dataPL(r.dataOd) + ' · nr ' + esc(r.numer);
      }).join('<br>') + '</td></tr>';
    }
  });
  $('listaPakietow').innerHTML = h + '</tbody></table></div>';
}
$('listaPakietow').addEventListener('click', function (e) {
  var a = e.target.closest('[data-la]');
  if (!a) { if (listaStan.menu) { listaStan.menu = null; rysujListePakietow(); } return; }
  var akcja = a.getAttribute('data-la'), id = a.getAttribute('data-id');
  if (a.tagName === 'A') e.preventDefault();
  switch (akcja) {
    case 'zaznacz': listaStan.zaznaczone[id] = a.checked; break;
    case 'rozwin': listaStan.rozwiniete[id] = !listaStan.rozwiniete[id]; break;
    case 'zobacz': idz('podglad', id); return;
    case 'edytuj': idz('nowa', id); return;
    case 'anuluj': idz('anuluj', id); return;
    case 'wydruk': pokazWydruk(pobierzPakiet(id)); return;
    case 'podpisz': otworzPodpis([id]); return;
    case 'podpiszWybrane': otworzPodpis(pakietyPacjenta().filter(function (p) { return p.status === 'Niepodpisany' && listaStan.zaznaczone[p.id]; }).map(function (p) { return p.id; })); return;
    case 'podpiszWszystkie': otworzPodpis(pakietyPacjenta().filter(function (p) { return p.status === 'Niepodpisany'; }).map(function (p) { return p.id; })); return;
    case 'menu': listaStan.menu = listaStan.menu === id ? null : id; break;
    case 'weryfikacja':
      listaStan.menu = null;
      var pw = pobierzPakiet(id), oz = (pw && pw.ostrzezenia) || [];
      zapytaj('Wyniki weryfikacji pakietu recept', oz.length ? '<p>Ostrzeżenia:</p>' + oz.map(function (o) { return '<p>' + esc(o.numer) + ':</p><ul><li>' + esc(o.tekst) + '</li></ul>'; }).join('')
        : '<p>Brak ostrzeżeń i błędów</p>', 'Zamknij', 'Wróć');
      break;
    case 'usun':
      listaStan.menu = null;
      zapytaj('Usuwanie pakietu recept', '<p>Czy na pewno usunąć wybrany pakiet recept?</p>', 'Tak, usuń', 'Nie').then(function (tak) {
        if (!tak) return;
        zapiszPakiety(pobierzPakiety().filter(function (p) { return p.id !== id; }));
        delete listaStan.zaznaczone[id];
        tost('Pakiet recept został usunięty.', 'sukces');
        rysujListePakietow();
      });
      break;
    default: return;
  }
  rysujListePakietow();
});

// ------------------------------------------------------------------ podgląd pakietu i anulowanie recept
/** Podgląd pakietu; przy trybie anulowania (jak „Anuluj receptę” w gabinecie) każda wystawiona recepta ma przycisk „Anuluj receptę”. */
function htmlPodgladu(p, anuluj) {
  var o = oddzialNfz((WOJEWODZTWA.filter(function (w) { return w[1] === p.naglowek.oddzial; })[0] || [])[0]);
  var h = '<button class="btn obrys" data-idz="lista" style="margin-bottom:16px">↶ Przejdź do listy pakietów recept</button>' +
    '<div class="karta"><div class="karta-tresc"><div class="siatka4">' +
    '<div><div class="etk">Data wystawienia</div>' + esc(dataGodz(p.utworzono)) + '</div>' +
    '<div><div class="etk">Oddział NFZ pacjenta</div>' + esc(o ? o.nazwa : (p.naglowek.oddzial || '—')) + '</div>' +
    '<div><div class="etk">Rodzaj recept w pakiecie</div>' + (p.recepty.every(function (r) { return r.rodzaj === 'recepturowy'; }) ? 'Recepturowy' : 'Gotowy') + '</div>' +
    '<div><div class="etk">Status pakietu recept</div>' + badge(p.status) + '</div>' +
    '<div><div class="etk">Uprawnienia dodatkowe</div>' + esc(p.naglowek.upr.join(', ') || '—') + '</div>' +
    (p.pin ? '<div><div class="etk">PIN</div><b>' + esc(p.pin) + '</b></div>' : '') + '</div></div></div>';
  p.recepty.forEach(function (r, i) {
    var st = statusRecepty(p, r), kolor = st === 'Wystawiona' ? '#e8a51a' : st === 'Anulowana' ? '#8a939c' : '';
    var rec = r.rodzaj === 'recepturowy';
    var okres = rec ? [r.dawka ? ['Jednorazowa dawka leku', r.dawka + ' szt.'] : null, r.czest ? ['Jak często', r.czest === 'Co x godzin' ? 'co ' + r.coIleGodzin + ' godz.' : r.czest] : null,
      r.opis ? ['Opis słowny dawkowania', r.opis] : null].filter(Boolean).map(function (x) { return '<div><div class="etk">' + x[0] + '</div>' + esc(x[1]) + '</div>'; }).join('')
      : r.ds.map(function (x, j) { return '<div><div class="etk">Dawkowanie – Okres ' + (j + 1) + '</div>' + esc(x.tekst) + '</div><div><div class="etk">Liczba dni</div>' + esc(x.dni || '—') + '</div>'; }).join('');
    h += '<div class="karta-recepty"><h3>Recepta ' + (i + 1) + ' <span class="ikonka" data-pa="kopiuj" data-arg="' + esc(r.numer) + '" title="Kopiuj numer recepty" style="cursor:pointer;color:var(--przycisk)">⧉</span>' +
      '<span style="font-size:14px;font-weight:normal"><span class="kropka-stat"' + (kolor ? ' style="background:' + kolor + '"' : '') + '></span>' + st + '</span></h3>' +
      '<div class="siatka4"><div>' + (rec ? '' : '<b>' + esc(r.nazwa + ' ' + r.moc) + '</b><br><span class="etk">' + esc(r.postac) + '</span>') + '</div>' +
      '<div><div class="etk">Data realizacji od</div>' + dataPL(r.dataOd) + '</div>' +
      '<div><div class="etk">e-recepta do realizacji na 365 dni</div>' + (r.d365 ? 'Tak' : 'Nie') + '</div>' +
      '<div><div class="etk">Liczba opakowań</div>' + (r.liczbaOp === null || r.liczbaOp === undefined ? '—' : fmtLiczba(r.liczbaOp)) + '</div>' +
      '<div><div class="etk">Odpłatność</div>' + esc(r.odplatnoscOpis) + '</div>' +
      '<div><div class="etk">Cito</div>' + (r.cito ? 'Tak' : 'Nie') + '</div>' +
      '<div><div class="etk">Nie zamieniać</div>' + (r.nz ? 'Tak' : 'Nie') + '</div>' +
      '<div><div class="etk">Substancje odurzające i psychotropowe</div>' + (r.psych ? 'Tak' : 'Nie') + '</div></div>' +
      '<div class="siatka4" style="border-top:1px solid var(--linia);margin-top:14px;padding-top:12px">' + okres + '</div>' +
      (r.anulowanie ? '<div class="ramka-info" style="margin-top:12px">Recepta anulowana ' + esc(dataGodz(r.anulowanie.data)) + '. Powód: ' + esc(r.anulowanie.powod) + '</div>' : '') +
      '<div class="przyciski" style="justify-content:space-between"><button class="btn pelny" data-pa="zobacz" data-arg="' + i + '">Zobacz</button>' +
      (anuluj && st === 'Wystawiona' ? '<button class="btn obrys" data-pa="anulujRecepte" data-arg="' + i + '">Anuluj receptę</button>' : '') + '</div></div>';
  });
  return h;
}
function rysujPodgladPakietu(id) { rysujPakietW($('podgladPakietu'), id, false); }
function rysujAnulowaniePakietu(id) { rysujPakietW($('anulujPakiet'), id, true); }
function rysujPakietW(el, id, anuluj) {
  var p = pobierzPakiet(id);
  el.setAttribute('data-id', id);
  el.innerHTML = p ? htmlPodgladu(p, anuluj) : '<p>Nie znaleziono pakietu.</p>';
}
function obsluzPodglad(e) {
  var a = e.target.closest('[data-pa]');
  if (!a) return;
  var el = e.currentTarget, p = pobierzPakiet(el.getAttribute('data-id'));
  var akcja = a.getAttribute('data-pa');
  if (akcja === 'kopiuj') {
    var nr = a.getAttribute('data-arg');
    try { navigator.clipboard.writeText(nr).then(function () { tost('Skopiowano numer recepty ' + nr, 'sukces'); }, function () { tost('Wystąpił błąd podczas kopiowania numeru recepty ' + nr, 'blad'); }); }
    catch (er) { tost('Wystąpił błąd podczas kopiowania numeru recepty ' + nr, 'blad'); }
    return;
  }
  var i = Number(a.getAttribute('data-arg'));
  if (akcja === 'anulujRecepte') { anulujRecepte(p.id, i); return; }
  $('ramkaWydruku').srcdoc = wydrukHtml(p, [p.recepty[i]]);
  pokaz('oknoWydruk', true);
  dopasujRamke($('ramkaWydruku'));
}
$('podgladPakietu').addEventListener('click', obsluzPodglad);
$('anulujPakiet').addEventListener('click', obsluzPodglad);

/** Wydruk pakietu (lista: akcja „Wydruk”) – podgląd wydruku wszystkich recept pakietu. */
function pokazWydruk(p) {
  if (!p) return;
  $('ramkaWydruku').srcdoc = wydrukHtml(p);
  pokaz('oknoWydruk', true);
  dopasujRamke($('ramkaWydruku'));
}

/** Anulowanie recepty (symulacja): powód → potwierdzenie podpisu dokumentu anulującego → status „Anulowana”. */
function anulujRecepte(pakietId, i) {
  var formularzPowodu = '<p>Podaj powód anulowania recepty.</p><div class="pole"><label class="etykieta-pola">Powód anulowania<span class="wym"></span></label>' +
    '<textarea id="powodAnulowania" maxlength="500"></textarea></div>';
  zapytaj('Anulowanie recepty', formularzPowodu, 'Potwierdź', 'Anuluj').then(function (ok) {
    if (!ok) return;
    var powod = ($('powodAnulowania').value || '').trim();
    if (!powod) { tost('Podaj powód anulowania recepty.', 'blad'); anulujRecepte(pakietId, i); return; }
    zapytaj('Podpis dokumentu anulującego', '<p>Czy podpisać i wysłać dokument anulujący receptę?</p>', 'Tak', 'Anuluj').then(function (tak) {
      if (!tak) return;
      var wszystkie = pobierzPakiety(), p = wszystkie.filter(function (x) { return x.id === pakietId; })[0];
      if (!p) return;
      p.recepty[i].status = 'Anulowana';
      p.recepty[i].anulowanie = { powod: powod, data: teraz() };
      var anul = p.recepty.filter(function (r) { return r.status === 'Anulowana'; }).length;
      p.status = anul === p.recepty.length ? 'Anulowany' : 'Częściowo anulowany';
      zapiszPakiety(wszystkie);
      tost('Recepta została anulowana.', 'sukces');
      if (p.status === 'Anulowany') idz('lista'); else rysujAnulowaniePakietu(pakietId);
    });
  });
}
$('btnXml').onclick = function () { tost('Dokument XML nie jest dostępny w symulatorze.', 'info'); };
function dopasujRamke(ramka) {
  var szer = ramka.parentElement.clientWidth - 28, skala = Math.min(1, szer / 794);
  ramka.style.transform = 'scale(' + skala + ')';
  ramka.style.marginBottom = (-(1 - skala) * 1123) + 'px';
}

// ------------------------------------------------------------------ podpis (symulacja)
var podpisStan = { ids: [], akt: 0 };
function otworzPodpis(ids) {
  if (!ids.length) return;
  podpisStan = { ids: ids, akt: 0 };
  rysujPodpis();
  pokaz('oknoPodpis', true);
}
function rysujPodpis() {
  $('podpisPakiety').innerHTML = podpisStan.ids.map(function (id, i) {
    var p = pobierzPakiet(id), r = p.recepty[0];
    return '<button class="chip-pakiet' + (i === podpisStan.akt ? ' akt' : '') + '" data-pp="' + i + '">Pakiet ' + (i + 1) + ' - ' + esc(r.rodzaj === 'recepturowy' ? 'Lek recepturowy' : r.nazwa + ', ' + r.moc) + '</button>';
  }).join('');
  var pk = pobierzPakiet(podpisStan.ids[podpisStan.akt]);
  $('ramkaPodpis').srcdoc = wydrukHtml(pk);
  setTimeout(function () { dopasujRamke($('ramkaPodpis')); }, 0);
}
$('podpisPakiety').addEventListener('click', function (e) {
  var b = e.target.closest('[data-pp]');
  if (!b) return;
  podpisStan.akt = Number(b.getAttribute('data-pp'));
  rysujPodpis();
});
Array.prototype.forEach.call(document.querySelectorAll('[data-podpisz]'), function (b) {
  b.onclick = function () {
    zapytaj('Podpis recept', '<p>Czy podpisać i wysłać recepty?</p>', 'Tak', 'Anuluj').then(function (tak) {
      if (!tak) { pokaz('oknoPodpis', false); idz('lista'); return; }
      podpiszPakiety(podpisStan.ids.slice());
    });
  };
});

var oczekujacePdf = {};
/** Zapis PDF: w programie przez powłokę (pulpit), w przeglądarce – pobranie pliku HTML do wydruku. */
function zapiszPdf(nazwa, html) {
  return new Promise(function (res) {
    if (window.SymulatorBridge && window.SymulatorBridge.zapiszPdf) {
      var id = losowyId();
      oczekujacePdf[id] = res;
      window.SymulatorBridge.zapiszPdf(id, nazwa, html);
      setTimeout(function () { if (oczekujacePdf[id]) { delete oczekujacePdf[id]; res({ ok: false, info: 'Przekroczono czas zapisu pliku PDF.' }); } }, 60000);
      return;
    }
    try {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      a.download = nazwa.replace(/\.pdf$/, '.html');
      document.body.appendChild(a); a.click(); a.remove();
      res({ ok: true, info: a.download + ' (podgląd w przeglądarce – plik HTML do wydruku)' });
    } catch (e) { res({ ok: false, info: e.message }); }
  });
}
window.appPdfZapisany = function (id, ok, info) {
  var res = oczekujacePdf[id];
  if (res) { delete oczekujacePdf[id]; res({ ok: !!ok, info: info }); }
};
function nazwaPliku(p, pin) {
  var n = p.naglowek.pacjent;
  return ('Recepta_' + n.nazwisko + '_' + n.imie + '_' + p.utworzono.substr(0, 10) + '_' + pin + '.pdf').replace(/[\\/:*?"<>|\s]+/g, '_');
}
function podpiszPakiety(ids) {
  wczytywanie('Podpisywanie i wysyłanie recept…');
  var pliki = [], bledy = [];
  var kolejka = ids.reduce(function (pr, id) {
    return pr.then(function () {
      var p = pobierzPakiet(id);
      if (!p || p.status !== 'Niepodpisany') return;
      var pin = ('000' + Math.floor(Math.random() * 10000)).slice(-4);
      var podpisany = JSON.parse(JSON.stringify(p));
      podpisany.status = 'Wystawiony'; podpisany.pin = pin; podpisany.podpisano = teraz();
      podpisany.recepty.forEach(function (r) { r.status = 'Wystawiona'; });
      return zapiszPdf(nazwaPliku(p, pin), wydrukHtml(podpisany)).then(function (w) {
        if (!w.ok) { bledy.push(w.info || 'błąd zapisu'); return; }
        pliki.push(w.info);
        zapiszPakiety(pobierzPakiety().map(function (x) { return x.id === id ? podpisany : x; }));
      });
    });
  }, Promise.resolve());
  kolejka.then(function () {
    wczytywanie('');
    pokaz('oknoPodpis', false);
    listaStan.zaznaczone = {};
    idz('lista');
    if (pliki.length) tost('Recepty zostały podpisane i wysłane. ' + (pliki.length > 2 ? 'Zapisano ' + pliki.length + ' pliki PDF na pulpicie.' : 'Zapisano: ' + pliki.join('; ')), 'sukces', 12000);
    if (bledy.length) tost('Nie udało się zapisać pliku PDF – pakiet pozostaje niepodpisany. ' + bledy.join('; '), 'blad', 15000);
  });
}

// ------------------------------------------------------------------ wydruk (układ jak wydruk gabinetu, A4)
var MIESIACE_D = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
function dataSlownie(iso) { var p = iso.substr(0, 10).split('-'); return Number(p[2]) + ' ' + MIESIACE_D[Number(p[1]) - 1] + ' ' + p[0] + ' r.'; }
function adresTekst(a, bezdomny) {
  if (bezdomny && (!a || !a.miejscowosc)) return 'osoba bezdomna';
  a = a || {};
  var ul = a.ulica ? 'ul. ' + a.ulica + ' ' : '';
  return ul + (a.nr_domu || '') + (a.nr_lokalu ? '/' + a.nr_lokalu : '') + (a.kod_pocztowy || a.miejscowosc ? ', ' + (a.kod_pocztowy || '') + ' ' + (a.miejscowosc || '') : '');
}
/** Liczba na wydruku jak w gabinecie: kropka dziesiętna (0.04). */
function liczbaWydruk(v) { var n = liczba(v); return isNaN(n) ? String(v || '') : String(n); }
/** „Data realizacji do” dla e-recepty 365 dni: ten sam dzień za rok (jak w gabinecie). */
function dataZaRok(iso) {
  var a = iso.split('-').map(Number), d = new Date(Date.UTC(a[0] + 1, a[1] - 1, a[2]));
  if (d.getUTCMonth() !== a[1] - 1) d = new Date(Date.UTC(a[0] + 1, a[1], 0));
  return d.getUTCFullYear() + '-' + dwa(d.getUTCMonth() + 1) + '-' + dwa(d.getUTCDate());
}
function linieKoncowe(p, r) {
  return '<div>Odpłatność <b>' + esc(r.odplatnosc) + '</b></div>' +
    (r.dataOd !== p.utworzono.substr(0, 10) ? '<div>Data realizacji od ' + dataPL(r.dataOd) + '</div>' : '') +
    (r.d365 ? '<div>Data realizacji do <span class="czerw">' + dataSlownie(dataZaRok(r.dataOd)) + '</span></div>' : '') +
    (r.uwagi ? '<div>Informacja dla osoby wydającej lek: ' + esc(r.uwagi) + '</div>' : '');
}
/** Blok „Rp.” leku recepturowego – układ wydruku gabinetu. */
function rpRecepturowy(p, r) {
  var skl = r.skladniki.map(function (s) {
    var skroty = s.skroty.filter(function (k) { return k !== 'QS'; }).map(function (k) { return k.toLowerCase(); }).join(', ');
    var ilosc = s.skroty.indexOf('QS') >= 0 ? 'q.s.' : (s.ilosc !== '' && s.ilosc !== undefined ? liczbaWydruk(s.ilosc) + (s.jedn ? ' ' + s.jedn : '') : '');
    return '<li>' + esc([s.lac || s.nazwa, skroty, ilosc].filter(Boolean).join(' ')) + '</li>';
  }).join('');
  var psych = r.skladniki.filter(function (s) { return s.psych; }).map(function (s) {
    return '<div>Potwierdzono ilość substancji czynnej <b>' + esc(liczbaWydruk(s.pDawka) + ' ' + s.pJedn) + '</b></div>';
  }).join('');
  var czest = r.czest ? (r.czest === 'Co x godzin' ? 'co ' + r.coIleGodzin + ' godz.' : r.czest.charAt(0).toLowerCase() + r.czest.slice(1)) : '';
  var ds = [czest && r.dawka ? czest + ' po ' + liczbaWydruk(r.dawka) + ' szt.' : czest, r.opis].filter(Boolean).join(' ');
  return '<div class="rp"><div class="tyt">' + esc(r.kategoria) + '.' + (r.cito ? ' (Cito)' : '') + '</div><ul class="skladniki">' + skl + '</ul>' + psych +
    '<div>M.f. ' + esc(r.postac) + (r.skrotDawek ? ' ' + esc(r.skrotDawek) + ' No ' + esc(r.iloscDawek) : '') + '</div>' +
    (r.liczbaOp ? '<div>Wykonaj w liczbie: ' + r.liczbaOp + ' op.</div>' : '') +
    (ds ? '<div>D.S. <b>' + esc(ds) + '</b></div>' : '') + linieKoncowe(p, r) + '</div>';
}
function wydrukHtml(p, tylko) {
  var n = p.naglowek.pacjent, info = peselInfo(n.pesel), recepty = tylko || p.recepty;
  var wiek = info.ok ? wiekNaDzien(info.data, p.utworzono.substr(0, 10)) : '';
  var strony = recepty.map(function (r) {
    var rp = r.rodzaj === 'recepturowy' ? rpRecepturowy(p, r) : '<div class="rp"><div class="tyt">Rp.' + (r.cito ? ' (Cito)' : '') + '</div>' +
      '<div class="lek">' + esc(r.nazwa + ' ' + r.moc + ' ' + r.postac) + (r.nz ? ' <b>NZ</b>' : '') + '</div>' +
      '<div>' + fmtLiczba(r.liczbaOp) + ' op. po ' + esc(r.opakowanie) + '</div>' +
      (r.dniTerapii ? '<div>Okres dawkowania: ' + r.dniTerapii + ' dni</div>' : '') +
      r.ds.map(function (x) { return '<div>D.S. ' + esc(x.dni) + ' <b>' + esc(x.tekst) + '</b></div>'; }).join('') +
      (r.psych ? '<div>Potwierdzono ilość substancji czynnej <b>' + esc(liczbaWydruk(r.psych.dawka) + ' ' + r.psych.jedn) + '</b></div>' : '') +
      (r.info ? '<div>' + esc(r.info) + '</div>' : '') +
      (r.uszcz && r.uszcz.length ? '<div>' + esc(r.uszcz.join(', ')) + '</div>' : '') +
      linieKoncowe(p, r) + '</div>';
    return '<div class="strona"><div class="k">' +
      '<h1>Recepta</h1><div class="gruba"></div>' +
      '<div class="w-data"><span><b>Data wystawienia</b>&nbsp; ' + dataSlownie(p.utworzono) + ' godz. ' + p.utworzono.substr(11, 8) + '</span>' +
      '<span class="id"><b>ID</b>&nbsp; <small>' + esc('1.2.616.999.1.1.1 ' + r.numer) + '</small></span></div><div class="gruba"></div>' +
      '<div class="kol"><div class="lewa"><div class="et">Pacjent</div><div class="duze">' + esc(n.imie + ' ' + n.nazwisko) + '</div>' +
      '<div class="male">PESEL ' + esc(n.pesel) + '</div>' +
      '<div class="w"><b>Data urodzenia</b>&nbsp; ' + (info.ok ? dataSlownie(info.data) : '') + '</div>' +
      '<div class="w"><b>Wiek w dniu wystawienia</b>&nbsp; ' + (wiek !== '' ? lat(wiek) : '') + '</div>' +
      '<div class="w"><b>Płeć</b>&nbsp; ' + (n.plec === 'K' ? 'kobieta' : 'mężczyzna') + '</div>' +
      '<div class="w"><b>Adres</b>&nbsp; ' + esc(adresTekst(n.adres, n.bezdomny)) + '</div></div>' +
      '<div class="prawa"><div class="et">Wystawca dokumentu <small class="opis">wydruk dokumentu elektronicznego</small></div>' +
      '<div class="duze">lekarz ' + esc(LEKARZ.imie + ' ' + LEKARZ.nazwisko) + '</div><div class="male">Lekarz NPWZ ' + esc(LEKARZ.npwz) + '</div>' +
      '<div class="male w2"><b>Umowa z ' + esc(PLACOWKA.oddzialUmowy) + ' Oddziałem NFZ</b>&nbsp; ' + (p.naglowek.refundacja ? esc(PLACOWKA.umowa) : '(nie dotyczy)') + '</div><div class="cienka"></div>' +
      '<div class="et">Miejsce wystawienia</div><div class="w3">' + esc(PLACOWKA.nazwa) + '</div><div class="w3">' + esc(PLACOWKA.podmiot) + '</div>' +
      '<div class="w3 male">cz. I-V sys. kod. res. ' + esc(PLACOWKA.kodResortowy) + '</div><div class="w3 male">REGON ' + esc(PLACOWKA.regon) + '</div>' +
      '<div class="w2"><b>Adres</b>&nbsp; ' + esc(PLACOWKA.adres) + '</div><div class="w2"><b>Kontakt</b> ' + esc(PLACOWKA.kontakt) + '</div></div></div>' +
      '<div class="gruba"></div>' + rp + '<div class="cienka"></div>' +
      (r.ankieta ? '<div class="ub"><div class="tyt">Podstawa wyliczenia refundacji recepty</div><div>Ankieta refundacyjna: <b>' + esc(r.ankieta.nr) +
        '</b> z dnia ' + dataSlownie(r.ankieta.data) + '</div></div><div class="cienka"></div>' : '') +
      '<div class="ub"><div class="tyt">Dane o ubezpieczeniu i uprawnieniach</div><div>Oddział NFZ <b>' + esc(p.naglowek.oddzial || '') + '</b></div>' +
      (p.naglowek.upr.length ? '<div>Uprawnienia dodatkowe <b>' + esc(p.naglowek.upr.join(', ')) + '</b></div>' : '') + '</div>' +
      '<div class="stopka">Symulator e-recepty – wydruk szkoleniowy, nie jest receptą</div>' +
      '</div></div>';
  }).join('');
  return '<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><title>Recepta</title><style>' +
    '@page{size:A4;margin:0}html,body{margin:0;padding:0;background:#fff}' +
    'body{font-family:"Open Sans","Noto Sans","Segoe UI",Arial,sans-serif;color:#000;font-size:10pt;-webkit-print-color-adjust:exact}' +
    '.strona{width:595pt;height:841pt;position:relative;overflow:hidden;page-break-after:always;box-sizing:border-box}.strona:last-child{page-break-after:auto}' +
    '.k{position:absolute;left:37pt;width:521pt;top:36pt}' +
    'h1{font-size:14pt;font-weight:700;text-align:center;margin:0 0 3pt}' +
    '.gruba{border-top:1.6pt solid #000}.cienka{border-top:.8pt solid #555}' +
    '.w-data{display:flex;justify-content:space-between;font-size:9pt;padding:3pt 4pt 3pt 10pt}.w-data small{font-size:7.2pt}' +
    '.kol{display:flex}.lewa{width:250pt;border-right:1pt solid #000;padding:4pt 6pt 8pt 10pt}.prawa{flex:1;padding:4pt 4pt 8pt 12pt}' +
    '.et{font-size:10pt;font-weight:700;margin-bottom:4pt}.et .opis{font-weight:400;font-size:7pt;float:right;margin-top:2pt}' +
    '.duze{font-size:12pt;padding-left:9pt;margin-bottom:2pt}.male{font-size:9pt;padding-left:9pt}' +
    '.w{font-size:10pt;padding-left:6pt;margin-top:4pt}.w2{font-size:10pt;padding-left:6pt;margin-top:4pt}.w2.male{font-size:9pt}.w3{font-size:10pt;padding-left:9pt;margin-top:3pt}.w3.male{font-size:9pt}' +
    '.prawa .cienka{margin:4pt 0 6pt}' +
    '.rp{padding:10pt 4pt 6pt 4pt;font-size:11pt;line-height:1.55}.rp .tyt{font-size:12pt;font-weight:700;margin-bottom:4pt}.rp .lek{font-size:13pt;padding-left:6pt}.rp div{padding-left:6pt}.rp .tyt{padding-left:0}' +
    '.czerw{color:#c00;font-weight:700}' + '.rp ul.skladniki{margin:2pt 0 2pt 0;padding-left:30pt;line-height:1.1}.rp ul.skladniki li{padding-left:0}' +
    '.ub{padding:8pt 4pt;font-size:11pt}.ub .tyt{font-size:12pt;font-weight:700;margin-bottom:4pt}.ub div{padding-left:6pt}.ub .tyt{padding-left:0}' +
    '.stopka{position:absolute;top:765pt;left:0;width:521pt;text-align:center;font-size:7pt;color:#777}' +
    '</style></head><body>' + strony + '</body></html>';
}
