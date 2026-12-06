/*
 * Symulator e-recepty – formularz „Wystaw nową receptę” / „Edytuj receptę” (leki gotowe).
 * Stan formularza w obiekcie F; widok rysowany z F (renderFormularz). Pola tekstowe aktualizują stan
 * na bieżąco (bez przerysowania), pola wyboru przerysowują formularz.
 */
'use strict';
/* global stan, $, esc, pokaz, tost, liczba, zl, fmtLiczba, dataPL, dodajDni, roznicaDni, dzisISO, porownaj, dwa,
   wiekPacjenta, oddzialNfz, UPRAWNIENIA, WOJEWODZTWA, LEKARZ, wystawRecepty, zaktualizujPakiet, pobierzPakiet */

var F = null;
var licznikLekow = 0;

var POZIOMY = {
  '100%': { k: '100%', d: '100% (pełnopłatne)' },
  'ryczałt': { k: 'R', d: 'R (ryczałt)' },
  'bezpłatny do limitu': { k: 'B', d: 'B (bezpłatne)' },
  '30%': { k: '30%', d: '30%' },
  '50%': { k: '50%', d: '50%' }
};
var KOLEJNOSC_POZIOMOW = ['bezpłatny do limitu', 'ryczałt', '30%', '50%'];
var CZEST_DZIENNE = ['Raz dziennie', '2 x dziennie', '3 x dziennie', '4 x dziennie', 'Co x godzin', 'Co x dni'];
var CZEST_UPROSZCZONE = ['Raz dziennie', '2 x dziennie', '3 x dziennie', '4 x dziennie', 'Co x godzin'];
var CZEST_MIESIECZNE = ['X razy miesięcznie', 'Co x miesięcy'];
var PORY = [['rano', 'Rano'], ['poludnie', 'Południe'], ['popoludnie', 'Popołudnie'], ['wieczor', 'Wieczór']];
var USZCZ_PORY = {
  rano: ['Między posiłkami', 'Po posiłku', 'Po śniadaniu', 'Przed posiłkiem', 'Między śniadaniem a obiadem', 'Przed śniadaniem'],
  poludnie: ['Między posiłkami', 'Po posiłku', 'Po obiedzie', 'Przed posiłkiem', 'Przed obiadem'],
  popoludnie: ['Między posiłkami', 'Po posiłku', 'Między obiadem a kolacją', 'Przed posiłkiem'],
  wieczor: ['Między posiłkami', 'Między kolacją a porą snu', 'Po posiłku', 'Po kolacji', 'Przed porą snu', 'Przed posiłkiem']
};
var USZCZEGOLOWIENIE = ['Między kolacją a porą snu', 'Między obiadem a kolacją', 'Między posiłkami', 'Między śniadaniem a obiadem', 'Po kolacji',
  'Po obiedzie', 'Po posiłku', 'Po południu', 'Po śniadaniu', 'Przed kolacją', 'Przed obiadem', 'Przed porą snu', 'Przed posiłkiem', 'Przed śniadaniem',
  'Rano', 'W południe', 'Wieczorem'];
var ULAMKI = [['+1/4', 0.25], ['+1/3', 0.33], ['+1/2', 0.5], ['+2/3', 0.66], ['+3/4', 0.75]];
var JEDN_PSYCH = ['g', 'mg', 'µg', 'j.m.'];
var TOOLTIPY = {
  refundacja: 'Po zaznaczeniu pola „Refundacja” i wyborze numeru umowy refundacyjnej na formularzu dodawania recepty, w aplikacji gabinet zostanie wywołana usługa weryfikacji uprawnienia pacjenta do świadczeń NFZ w systemie eWUŚ.',
  daneRef: 'Dane refundacji składają się z numeru REGON, opisu oraz numeru umowy.',
  oddzial: 'Oddział NFZ będący płatnikiem pacjenta, domyślnie uzupełniany na podstawie województwa wybranego podczas wprowadzania danych pacjenta.',
  wyszukajRecepty: 'Osoby uprawnione do wystawiania recept, zgodnie z art. 43a ust. 1b lub art. 43b ust. 5 ustawy z dnia 27 sierpnia 2004 r. o świadczeniach opieki zdrowotnej finansowanych ze środków publicznych, są obowiązane do weryfikacji ilości oraz rodzaju przepisanych leków, środków spożywczych specjalnego przeznaczenia żywieniowego oraz wyrobów medycznych, pod względem bezpieczeństwa oraz konieczności ich stosowania, biorąc pod uwagę recepty wystawione oraz zrealizowane przez świadczeniobiorcę. (W symulatorze wyszukiwanie recept jest nieaktywne.)',
  przewlekle: 'Zaznaczenie tego pola umożliwi automatyczne utworzenie recept na ten sam lek na przyszłe okresy. Wystawianie recept cyklicznych jest możliwe tylko dla pojedynczych leków.',
  liczbaRecept: 'Należy wpisać, ile łącznie recept powinien otrzymać pacjent.',
  czest: 'Należy wpisać, na ile dni wystarczy pacjentowi lek z pojedynczej recepty.',
  wyprz: 'Należy wpisać z jakim wyprzedzeniem czasowym powinna być dostępna dla pacjenta kolejna recepta. Wartość wyprzedzenia nie może być większa niż częstotliwość wystawiania recepty.',
  substancja: 'Podanie substancji czynnej jest wymagane do wyszukania',
  nazwaOpc: 'Podanie nazwy leku jest opcjonalne',
  opisWsk: 'Podanie wskazania jest wymagane do wyszukania',
  ulotka: 'Aby wyświetlić ulotkę leku, wybierz lek oraz opakowanie',
  liczbaOp: 'Należy wprowadzić liczbę opakowań leku (liczbę naturalną większą od zera lub liczbę dziesiętną)',
  psychDawka: 'Należy podać liczbową wartość całkowitą lub dziesiętną.',
  dawkUpr: 'Jedna z sekcji: "Dawkowanie" lub "Opis słowny dawkowania" jest wymagana. Jeśli wymagane są bardziej szczegółowe wytyczne, można uzupełnić obie sekcje.',
  opisSlowny: 'Wypełnienie tego pola jest obowiązkowe, jeśli sposób dawkowania nie został podany w polach powyżej. Dodatkowo, jeśli pola w sekcji "Dawkowanie" zostały uzupełnione, ale chciałbyś zawrzeć dodatkowe zalecenia dla pacjenta, należy umieścić je w tym polu.',
  automatyczne: 'Tryb automatyczny (ankieta refundacyjna z rozpoznaniem ICD-10) – w przygotowaniu.',
  nieref: 'Sugerowana cena podawana jest tylko dla leków refundowanych',
  inna: 'Realizacja świadczeń poza POZ i NISOZ',
  poz: 'Realizacja świadczeń w ramach kontynuacji leczenia podstawowej opieki zdrowotnej z wyłączeniem NISOZ',
  nisoz: 'Realizacja świadczeń w ramach nocnej i świątecznej opieki zdrowotnej'
};
var TEKST_NARKO = 'W związku z zapisami rozporządzenia z dnia 11 września 2006 r. w sprawie środków odurzających, substancji psychotropowych, prekursorów kategorii 1 i preparatów zawierających te środki lub substancje (z późniejszymi zmianami) podczas wystawienia recepty na preparat zawierający środek odurzający lub substancję psychotropową należy wskazać w ramach jakiego rodzaju wizyty zostanie wystawiona recepta. W szczególnych sytuacjach należy dodatkowo określić, czy zostało przeprowadzone badanie osobiste czy wywiad zdalny. Wybory zostaną przekazane wraz z e-receptą do Systemu Informacji Medycznej - System P1.';

// ------------------------------------------------------------------ stan
function nowyOkres(wzor) {
  return { tryb: wzor ? wzor.tryb : 'dni', dni: '', od: '', do: '', auto: false, przerwa: false, dniPrzerwy: '', cykle: '',
    typ: wzor ? wzor.typ : 'dzienne', dawka: '', czest: '', coIleGodzin: '', coIleDni: '', razyMies: '', coIleMies: '',
    pory: {}, warunki: [] };
}
function nowyDawk() { return { tryb: 'rozszerzone', aktywny: 0, okresy: [nowyOkres()], upr: { dawka: '', czest: '', coIleGodzin: '', opis: '' } }; }
function nowyNumerRecepty() {
  var d = new Date(), n = (pamiecCzytajLicznik() % 1000);
  return LEKARZ.npwz + String(d.getFullYear()).substr(2) + dwa(d.getMonth() + 1) + dwa(d.getDate()) +
    dwa(d.getHours()) + dwa(d.getMinutes()) + dwa(d.getSeconds()) + ('00' + n).slice(-3);
}
function pamiecCzytajLicznik() {
  var n = (window.pamiecCzytaj ? pamiecCzytaj('sym_licznik_recept', 0) : 0) + 1;
  if (window.pamiecZapisz) pamiecZapisz('sym_licznik_recept', n);
  return n;
}
function nowyLek() {
  return { id: ++licznikLekow, numer: nowyNumerRecepty(), dataOd: dzisISO(), rodzaj: 'gotowy', rec: null, sposob: 'nazwa', p: null, g: '',
    subst: { substancja: '', nazwa: '', wyniki: null, strona: 1, naStronie: 5 },
    wsk: { opis: '', nazwa: '', wyniki: null, strona: 1, naStronie: 5 },
    odpl: { tryb: 'podstawowa', klucz: '100%|' }, wskFiltr: '',
    opcje: { d365: false, cito: false, nz: false, psych: false },
    psych: { dawka: '', jedn: '', slownie: '' },
    dawk: nowyDawk(), droga: '', liczbaOp: '', info: '', wybierzZListy: false, uszcz: [], uszczOtw: false, uwagi: '' };
}
function oddzialPacjenta() {
  if (!stan.wizyta) return '';
  var o = oddzialNfz((stan.wizyta.adres || {}).wojewodztwo || (stan.wizyta.pacjent.adres || {}).wojewodztwo);
  return o ? o.kod : '';
}
function nowyFormularz() {
  return { edycja: null, refundacja: true, daneRef: '', oddzial: oddzialPacjenta(), upr: [], uprOtw: false,
    przewlekle: false, cykl: { liczba: '', czest: '', wyprz: '' }, narko: { rodzaj: '', tryb: '' },
    leki: [nowyLek()], pokazBledy: false };
}
function resetFormularza() { F = null; }
function formularzOpuszczony() { if (F && F.edycja) F = null; }

/** Wejście w widok formularza: nowy formularz albo edycja pakietu. */
function otworzFormularz(pakietId) {
  if (pakietId) {
    var pk = pobierzPakiet(pakietId);
    if (!pk || pk.status !== 'Niepodpisany') { tost('Edytować można tylko niepodpisany pakiet recept.', 'blad'); idz('lista'); return; }
    F = JSON.parse(JSON.stringify(pk.formularz));
    F.edycja = pk.id; F.pokazBledy = false; F.uprOtw = false;
    F.leki.forEach(function (l) { l.opOtw = false; l.uszczOtw = false; l.p = znajdzProdukt(l.pid); licznikLekow = Math.max(licznikLekow, l.id); });
  } else if (!F || F.edycja) {
    F = nowyFormularz();
  }
  $('tytulFormularza').textContent = F.edycja ? 'Edytuj receptę' : 'Wystaw nową receptę';
  renderFormularz();
}
function znajdzProdukt(id) { return (stan.leki || []).filter(function (p) { return p.id === id; })[0] || null; }
function lekPoId(id) { return F.leki.filter(function (l) { return String(l.id) === String(id); })[0]; }
function opakowanie(lek) { return lek.p && lek.g ? lek.p.op.filter(function (o) { return o.g === lek.g; })[0] || null : null; }
function czyRpw(lek) { var o = opakowanie(lek); return !!(o && o.k === 'Rpw'); }
function maPsych(lek) { return czyRpw(lek) || lek.opcje.psych; }
/** Blok POZ/NISOZ i reguły symulatora: lek gotowy Rpw albo lek recepturowy ze składnikiem psychotropowym. */
function wymagaNarko(lek) { return czyRpw(lek) || recPsych(lek); }

// ------------------------------------------------------------------ ścieżki stanu (data-k)
function rozwiaz(sciezka) {
  var m = /^L(\d+)\.(.*)$/.exec(sciezka);
  var obj = m ? lekPoId(m[1]) : F, czesci = (m ? m[2] : sciezka).split('.');
  for (var i = 0; i < czesci.length - 1; i++) {
    if (obj[czesci[i]] === undefined || obj[czesci[i]] === null) obj[czesci[i]] = {};
    obj = obj[czesci[i]];
  }
  return { obj: obj, klucz: czesci[czesci.length - 1] };
}
function ustaw(sciezka, wartosc) { var r = rozwiaz(sciezka); r.obj[r.klucz] = wartosc; }
function wez(sciezka) { var r = rozwiaz(sciezka); return r.obj[r.klucz]; }

// ------------------------------------------------------------------ odpłatność
/** Wiersze trybu Podstawowa: 100% + unikalne poziomy z obwieszczenia. */
function wierszePodstawowa(lek) {
  var o = opakowanie(lek), w = [{ klucz: '100%|', poziom: '100%', cena: o && o.r ? o.r.cd : null, t: '' }];
  if (!F.refundacja || !o || !o.r) return w;
  KOLEJNOSC_POZIOMOW.forEach(function (p) {
    var z = o.r.poz.filter(function (x) { return x.p === p; })[0];
    if (z) w.push({ klucz: p + '|', poziom: p, cena: z.q, t: '' });
  });
  return w;
}
/** Wiersze trybu Wskazanie: 100% + każde wskazanie (rejestrowe i pozarejestracyjne) z poziomem i ceną. */
function wierszeWskazanie(lek) {
  var o = opakowanie(lek), wiek = wiekPacjenta(), w = [{ klucz: '100%|', poziom: '100%', cena: o && o.r ? o.r.cd : null, t: '—' }];
  if (!F.refundacja || !o || !o.r) return w;
  o.r.poz.forEach(function (z) {
    if (z.p === '100%' || !POZIOMY[z.p]) return;
    (z.w.length ? z.w : [{ t: '', wiek: '' }]).forEach(function (x) {
      var blok = (x.wiek === 'dorosli' && wiek !== null && wiek < 18) ? 'Pozycja możliwa do wybrania tylko dla osób powyżej 18 roku życia' : '';
      w.push({ klucz: z.p + '|' + x.t, poziom: z.p, cena: z.q, t: x.t, blok: blok, w: x });
    });
  });
  return w;
}
function wybranaOdplatnosc(lek) {
  if (lek.odpl.tryb === 'automatyczne') return wynikAutomatyczny(lek);
  var wiersze = lek.odpl.tryb === 'wskazanie' ? wierszeWskazanie(lek) : wierszePodstawowa(lek);
  return wiersze.filter(function (r) { return r.klucz === lek.odpl.klucz && !r.blok; })[0] || wiersze[0];
}

// ------------------------------------------------------------------ dawkowanie – wyliczenia
function dawekNaDzien(czest, coIleGodzin) {
  return { 'Raz dziennie': 1, '2 x dziennie': 2, '3 x dziennie': 3, '4 x dziennie': 4 }[czest] ||
    (czest === 'Co x godzin' && liczba(coIleGodzin) > 0 ? 24 / liczba(coIleGodzin) : NaN);
}
function dniOkresu(ok) {
  if (ok.tryb === 'daty') return ok.od && ok.do && ok.do >= ok.od ? roznicaDni(ok.od, ok.do) + 1 : NaN;
  return liczba(ok.dni);
}
/** Ilość leku w okresie: max(dawka, dawki warunków) × dawki na dzień × dni × cykle. */
function iloscOkresu(ok) {
  var dni = dniOkresu(ok);
  if (!(dni > 0)) return 0;
  var dawka = Math.max.apply(null, [liczba(ok.dawka) || 0].concat(ok.warunki.map(function (w) { return liczba(w.dawka) || 0; })));
  var il = 0;
  if (ok.typ === 'pora') {
    il = PORY.reduce(function (s, p) { var x = ok.pory[p[0]]; return s + (x && x.on ? (liczba(x.dawka) || 0) : 0); }, 0) * dni;
  } else if (ok.typ === 'miesieczne') {
    if (ok.czest === 'X razy miesięcznie') il = dawka * (liczba(ok.razyMies) || 0) * Math.ceil(dni / 30);
    else if (ok.czest === 'Co x miesięcy' && liczba(ok.coIleMies) > 0) il = dawka * Math.floor(dni / (30 * liczba(ok.coIleMies)));
  } else if (ok.czest === 'Co x dni') {
    il = liczba(ok.coIleDni) > 0 ? dawka * Math.ceil(dni / liczba(ok.coIleDni)) : 0;
  } else {
    var dpd = dawekNaDzien(ok.czest, ok.coIleGodzin);
    il = dpd > 0 ? dawka * dpd * dni : 0;
  }
  var cykle = ok.przerwa ? (liczba(ok.cykle) || 0) : 1;
  return il * cykle;
}
function jednostkaDawki(lek) {
  var o = opakowanie(lek);
  return (o && o.j) || 'szt.';
}
function czyPoliczalna(j) { return /^(tabl\.|kaps\.|szt\.|draż\.|czop\.|glob\.|sasz|amp\.|fiol\.|wkł\.|pastyl)/.test(j || ''); }
/** Łączna ilość leku, sugerowana liczba opakowań i okres terapii w dniach. */
function oblicz(lek) {
  var o = opakowanie(lek), d = lek.dawk, wynik = { ilosc: 0, opak: NaN, dni: 0, jedn: jednostkaDawki(lek) };
  if (d.tryb !== 'rozszerzone') return wynik;
  d.okresy.forEach(function (ok) {
    wynik.ilosc += iloscOkresu(ok);
    var dn = dniOkresu(ok) || 0, cykle = ok.przerwa ? (liczba(ok.cykle) || 0) : 1;
    wynik.dni += dn * cykle + (ok.przerwa ? (liczba(ok.dniPrzerwy) || 0) * Math.max(0, cykle - 1) : 0);
  });
  if (o && o.il > 0) wynik.opak = Math.ceil(wynik.ilosc / o.il - 1e-9);
  return wynik;
}
/** Tryb „automatyczne wyliczenie liczby dni”: dni = opakowania × wielkość opakowania ÷ dawka dobowa. */
function dniZOpakowan(lek) {
  var ok = lek.dawk.okresy[0], o = opakowanie(lek), lop = liczba(lek.liczbaOp);
  if (!o || !(o.il > 0) || !(lop > 0)) return 0;
  var dobowa;
  if (ok.typ === 'pora') dobowa = PORY.reduce(function (s, p) { var x = ok.pory[p[0]]; return s + (x && x.on ? (liczba(x.dawka) || 0) : 0); }, 0);
  else dobowa = (liczba(ok.dawka) || 0) * (dawekNaDzien(ok.czest, ok.coIleGodzin) || 0);
  return dobowa > 0 ? Math.floor(lop * o.il / dobowa + 1e-9) : 0;
}
function etykietaOkresu(ok, i) {
  if (ok.tryb === 'daty' && ok.od && ok.do) return dataPL(ok.od) + ' - ' + dataPL(ok.do);
  if (ok.tryb === 'dni' && liczba(ok.dni) > 0) return fmtLiczba(liczba(ok.dni)) + ' dni';
  return 'Okres dawkowania ' + (i + 1);
}
function czyAutoWidoczne(d) {
  var ok = d.okresy[0];
  return d.okresy.length === 1 && ok.tryb === 'dni' && (ok.typ === 'dzienne' || ok.typ === 'pora') && !ok.warunki.length && !ok.przerwa &&
    ok.czest !== 'Co x dni';
}
function czyPrzerwaWidoczna(d) { var ok = d.okresy[0]; return d.okresy.length === 1 && ok.tryb === 'dni' && !ok.auto; }

/** Liczba słownie (do łącznej dawki substancji). */
function slownie(n) {
  var J = ['zero', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem', 'dziewięć', 'dziesięć', 'jedenaście', 'dwanaście',
    'trzynaście', 'czternaście', 'piętnaście', 'szesnaście', 'siedemnaście', 'osiemnaście', 'dziewiętnaście'];
  var D = ['', '', 'dwadzieścia', 'trzydzieści', 'czterdzieści', 'pięćdziesiąt', 'sześćdziesiąt', 'siedemdziesiąt', 'osiemdziesiąt', 'dziewięćdziesiąt'];
  var S = ['', 'sto', 'dwieście', 'trzysta', 'czterysta', 'pięćset', 'sześćset', 'siedemset', 'osiemset', 'dziewięćset'];
  function trzy(x) {
    var w = [];
    if (Math.floor(x / 100)) w.push(S[Math.floor(x / 100)]);
    var r = x % 100;
    if (r >= 20) { w.push(D[Math.floor(r / 10)]); if (r % 10) w.push(J[r % 10]); } else if (r) w.push(J[r]);
    return w.join(' ');
  }
  function forma(x, f1, f2, f5) { if (x === 1) return f1; var d = x % 10, s = x % 100; return d >= 2 && d <= 4 && (s < 12 || s > 14) ? f2 : f5; }
  if (n === 0) return 'zero';
  var w = [], mln = Math.floor(n / 1e6), tys = Math.floor((n % 1e6) / 1000), r = n % 1000;
  if (mln) w.push((mln === 1 ? '' : trzy(mln) + ' ') + forma(mln, 'milion', 'miliony', 'milionów'));
  if (tys) w.push((tys === 1 ? '' : trzy(tys) + ' ') + forma(tys, 'tysiąc', 'tysiące', 'tysięcy'));
  if (r) w.push(trzy(r));
  return w.join(' ').replace(/\s+/g, ' ').trim();
}
function dawkaSlownie(dawka, jedn) {
  var v = liczba(dawka);
  if (isNaN(v) || v < 0) return '';
  var cal = Math.floor(v), ulamek = Math.round((v - cal) * 1000) / 1000;
  var tekst = slownie(cal);
  if (ulamek) {
    var cyfry = String(ulamek).split('.')[1], u = Number(cyfry), dz = u % 10, st = u % 100;
    var MIANO = [['dziesiąta', 'dziesiąte', 'dziesiątych'], ['setna', 'setne', 'setnych'], ['tysięczna', 'tysięczne', 'tysięcznych']][cyfry.length - 1];
    var forma = u === 1 ? 0 : (dz >= 2 && dz <= 4 && (st < 12 || st > 14)) ? 1 : 2;
    var licz = slownie(u).replace(/(^| )dwa$/, '$1dwie').replace(/(^| )jeden$/, '$1jedna');
    tekst = (cal === 0 ? '' : tekst + ' i ') + licz + ' ' + MIANO[forma];
  }
  var JF = { g: ['gram', 'gramy', 'gramów', 'grama'], mg: ['miligram', 'miligramy', 'miligramów', 'miligrama'], 'µg': ['mikrogram', 'mikrogramy', 'mikrogramów', 'mikrograma'],
    'j.m.': ['jednostka międzynarodowa', 'jednostki międzynarodowe', 'jednostek międzynarodowych', 'jednostki międzynarodowej'] }[jedn];
  if (!JF) return tekst;
  var f;
  if (ulamek) f = JF[3];
  else if (cal === 1) f = JF[0];
  else { var d = cal % 10, s = cal % 100; f = d >= 2 && d <= 4 && (s < 12 || s > 14) ? JF[1] : JF[2]; }
  return tekst + ' ' + f;
}

// ------------------------------------------------------------------ walidacja
/** Leki Rpw – reguły symulatora (pokazywane od razu, nie dopiero po „Wystaw”):
 *  rodzaj świadczenia musi być zgodny z umową refundacyjną (umowa szkoleniowa = POZ);
 *  wywiad zdalny wyklucza wystawienie recepty na środek odurzający / substancję psychotropową. */
function bledyNarko() {
  var b = {};
  if (!F || !F.leki.some(wymagaNarko)) return b;
  var r = F.narko.rodzaj, wymagany = PLACOWKA.rodzajSwiadczen;
  if (r && F.refundacja && F.daneRef && r !== wymagany)
    b['h:narkoRodzaj'] = 'Wybrany rodzaj świadczenia jest niezgodny z umową refundacyjną ' + F.daneRef + ', zawartą na świadczenia ' + wymagany + '. Wybierz „' + wymagany + '”.';
  if ((r === 'Inna' || r === 'NISOZ') && F.narko.tryb === 'Wywiad zdalny')
    b['h:narkoTryb'] = 'Nie można wystawić recepty na środek odurzający lub substancję psychotropową na podstawie wywiadu zdalnego. Wymagane jest badanie osobiste.';
  return b;
}
function walidacja() {
  var b = {};
  function blad(k, t) { if (!b[k]) b[k] = t; }
  var WYM = 'To pole jest wymagane';
  if (F.refundacja) {
    if (!F.daneRef) blad('h:daneRef', WYM);
    if (!F.oddzial) blad('h:oddzial', WYM);
  }
  if (F.upr.length > 3) blad('h:upr', 'Nie można dodać więcej niż 3 uprawnienia dodatkowe');
  if (F.przewlekle && !F.edycja) {
    var lr = liczba(F.cykl.liczba), cz = liczba(F.cykl.czest), wp = liczba(F.cykl.wyprz);
    if (!(lr > 0)) blad('h:cyklLiczba', WYM);
    if (!(cz > 0)) blad('h:cyklCzest', WYM);
    if (!(wp > 0)) blad('h:cyklWyprz', WYM);
    var LIMIT = 'Dla leku gotowego może zostać wystawionych maksymalnie do 12 recept na okres nie dłuższy niż 360 dni, dla leku recepturowego do 16 recept na okres nie dłuższy niż 120 dni.';
    var rec = F.leki.length === 1 && czyRecepturowy(F.leki[0]), maxR = rec ? 16 : 12, maxD = rec ? 120 : 360;
    if (lr > 0 && cz > 0 && (lr > maxR || lr * cz > maxD)) { blad('h:cyklLiczba', LIMIT); blad('h:cyklCzest', LIMIT); }
    if (wp > 0 && cz > 0 && wp >= cz) blad('h:cyklWyprz', 'Wyprzedzenie musi być mniejsze niż częstotliwość wystawiania');
    if (F.leki.length > 1) blad('h:cyklLiczba', 'Wystawianie recept cyklicznych jest możliwe tylko dla pojedynczych leków.');
  }
  if (F.leki.some(wymagaNarko)) {
    if (!F.narko.rodzaj) blad('h:narkoRodzaj', WYM);
    else if ((F.narko.rodzaj === 'Inna' || F.narko.rodzaj === 'NISOZ') && !F.narko.tryb) blad('h:narkoTryb', WYM);
  }
  var bn = bledyNarko();
  Object.keys(bn).forEach(function (k) { blad(k, bn[k]); });
  F.leki.forEach(function (l) {
    var p = 'L' + l.id + ':';
    if (!l.dataOd) blad(p + 'dataOd', WYM);
    else if (l.dataOd < dzisISO()) blad(p + 'dataOd', 'Data realizacji nie może być wcześniejsza niż data wystawienia recepty.');
    if (czyRecepturowy(l)) { walidujRecepture(l, blad); return; }
    if (!l.p) { blad(p + 'lek', WYM); return; }
    if (!l.g) { blad(p + 'opakowanie', WYM); return; }
    if (l.odpl.tryb === 'automatyczne' && F.refundacja && opakowanie(l) && opakowanie(l).r) {
      if (!opcjeIcd(l).length) blad(p + 'autoIcd', 'Brak definicji ankiety refundacyjnej – wybierz odpłatność „Podstawowa” lub „Wskazanie”.');
      else if (!l.odpl.icd) blad(p + 'autoIcd', WYM);
    }
    if (maPsych(l)) {
      if (!(liczba(l.psych.dawka) >= 0) || l.psych.dawka === '') blad(p + 'psychDawka', WYM);
      if (!l.psych.jedn) blad(p + 'psychJedn', WYM);
      if (!String(l.psych.slownie || '').trim()) blad(p + 'psychSlownie', WYM);
    }
    var d = l.dawk;
    if (d.tryb === 'uproszczone') {
      var u = d.upr, maDawk = liczba(u.dawka) > 0 && u.czest && (u.czest !== 'Co x godzin' || liczba(u.coIleGodzin) > 0);
      if (!maDawk && !String(u.opis || '').trim()) { blad(p + 'uprCzest', 'Jedna z sekcji: dawkowanie lub opis słowny dawkowania jest wymagana'); blad(p + 'uprOpis', 'Jedna z sekcji: dawkowanie lub opis słowny dawkowania jest wymagana'); }
    } else {
      d.okresy.forEach(function (ok, i) {
        var q = p + 'o' + i + ':';
        if (ok.tryb === 'daty') { if (!ok.od) blad(q + 'od', WYM); if (!ok.do) blad(q + 'do', WYM); if (ok.od && ok.do && ok.do < ok.od) blad(q + 'do', 'Data końca okresu nie może być wcześniejsza niż data początku.'); }
        else if (!ok.auto && !(liczba(ok.dni) > 0)) blad(q + 'dni', WYM);
        if (ok.typ === 'pora') {
          var jakas = PORY.some(function (x) { return ok.pory[x[0]] && ok.pory[x[0]].on; });
          if (!jakas) blad(q + 'pory', 'Wybierz co najmniej jedną porę dnia');
          PORY.forEach(function (x) { var po = ok.pory[x[0]]; if (po && po.on && !(liczba(po.dawka) > 0)) blad(q + 'pora_' + x[0], WYM); });
        } else {
          if (!(liczba(ok.dawka) > 0)) blad(q + 'dawka', WYM);
          if (!ok.czest) blad(q + 'czest', WYM);
          if (ok.czest === 'Co x godzin' && !(liczba(ok.coIleGodzin) > 0)) blad(q + 'coIleGodzin', WYM);
          if (ok.czest === 'Co x dni' && !(liczba(ok.coIleDni) > 0)) blad(q + 'coIleDni', WYM);
          if (ok.czest === 'X razy miesięcznie' && !(liczba(ok.razyMies) > 0)) blad(q + 'razyMies', WYM);
          if (ok.czest === 'Co x miesięcy' && !(liczba(ok.coIleMies) > 0)) blad(q + 'coIleMies', WYM);
        }
        if (ok.przerwa) { if (!(liczba(ok.dniPrzerwy) > 0)) blad(q + 'dniPrzerwy', WYM); if (!(liczba(ok.cykle) > 0)) blad(q + 'cykle', WYM); }
        ok.warunki.forEach(function (w, j) {
          if (!String(w.opis || '').trim()) blad(q + 'w' + j + 'opis', WYM);
          if (!(liczba(w.dawka) > 0)) blad(q + 'w' + j + 'dawka', WYM);
          if (!w.czest) blad(q + 'w' + j + 'czest', WYM);
        });
      });
      var dni = oblicz(l).dni;
      var limit = maPsych(l) ? 90 : (l.opcje.d365 ? 360 : 120);
      if (dni > limit) blad(p + 'limitDni', maPsych(l)
        ? 'Dla środków odurzających i substancji psychotropowych okres terapii nie może przekraczać 90 dni (wpisano ' + dni + ' dni).'
        : (l.opcje.d365 ? 'Okres terapii nie może przekraczać 360 dni (wpisano ' + dni + ' dni).'
          : 'Okres terapii nie może przekraczać 120 dni bez zaznaczenia „e-recepta do realizacji na 365 dni” (wpisano ' + dni + ' dni).'));
    }
    if (!(liczba(l.liczbaOp) > 0)) blad(p + 'liczbaOp', WYM);
    if (l.wybierzZListy && !l.uszcz.length) blad(p + 'uszcz', WYM);
  });
  return b;
}

// ------------------------------------------------------------------ rysowanie – drobne elementy
var B = {};   // bieżące błędy (do rysowania)
function info(t) { return '<span class="info-ikona" title="' + esc(t) + '">i</span>'; }
function wym(t) { return '<span class="wym">' + t + '</span>'; }
function pole(klucz, etykieta, kontrolka, styl) {
  var e = B[klucz];
  return '<div class="pole' + (e ? ' blad' : '') + '" data-pole="' + esc(klucz) + '"' + (styl ? ' style="' + styl + '"' : '') + '>' +
    (etykieta ? '<label class="etykieta-pola">' + etykieta + '</label>' : '') + kontrolka + (e ? '<div class="blad-tekst">' + esc(e) + '</div>' : '') + '</div>';
}
function inp(k, v, extra) { return '<input type="text" data-k="' + k + '" value="' + esc(v === undefined || v === null ? '' : v) + '"' + (extra || '') + '>'; }
function sel(k, v, opcje, pusta, extra) {
  return '<select data-k="' + k + '"' + (extra || '') + '>' + (pusta !== false ? '<option value="" disabled hidden' + (v === '' || v === null || v === undefined ? ' selected' : '') + '>' + (pusta || 'Wybierz z listy') + '</option>' : '') +
    opcje.map(function (o) { var w = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(w) + '"' + (String(v) === String(w) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>';
}
/** Częstotliwość jak w gabinecie: „Wybierz z listy” tylko jako podpowiedź w pustym polu, nie jako pozycja listy. */
function selCzest(k, v, opcje, extra) {
  return '<select data-k="' + k + '"' + (extra || '') + '><option value="" disabled hidden' + (v ? '' : ' selected') + '>Wybierz z listy</option>' +
    opcje.map(function (o) { return '<option value="' + esc(o) + '"' + (v === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
}
function chk(k, v, tekst, extra) { return '<label class="check"><input type="checkbox" data-k="' + k + '"' + (v ? ' checked' : '') + (extra || '') + '> ' + tekst + '</label>'; }
function rad(k, v, wart, tekst, extra) { return '<label class="radio' + (extra && /disabled/.test(extra) ? ' wyl' : '') + '"><input type="radio" name="' + k + '" data-k="' + k + '" value="' + esc(wart) + '"' + (String(v) === String(wart) ? ' checked' : '') + (extra || '') + '> ' + tekst + '</label>'; }
function szybkie(k, wartosci, akt, akcja) {
  return '<div class="szybkie">' + wartosci.map(function (w) {
    var t = Array.isArray(w) ? w[0] : w, v = Array.isArray(w) ? w[1] : w;
    return '<button type="button" data-a="' + (akcja || 'ustaw') + '" data-k="' + k + '" data-arg="' + v + '"' + (String(akt) === String(v) ? ' class="akt"' : '') + '>' + t + '</button>';
  }).join('') + '</div>';
}
function licznikPole(k, v, extra) { return '<input type="text" inputmode="decimal" data-k="' + k + '" value="' + esc(v) + '"' + (extra || '') + '>'; }

// ------------------------------------------------------------------ rysowanie – formularz
function renderFormularz() {
  if (!F) return;
  B = F.pokazBledy ? walidacja() : bledyNarko();
  var akt = document.activeElement, aktK = akt && akt.getAttribute && akt.getAttribute('data-k'), poz = null;
  try { poz = akt && akt.selectionStart; } catch (e) { poz = null; }
  var psychGdziekolwiek = F.leki.some(maPsych);
  var h = renderNaglowek() + F.leki.map(renderLek).join('') + renderNarko();
  if (!F.przewlekle && !psychGdziekolwiek && !F.edycja) h += '<div style="margin-top:20px"><button class="btn pelny" data-a="dodajLek">Dodaj kolejny lek</button></div>';
  h += '<div class="legenda">* - pole wymagane<br>** - jedna z sekcji: dawkowanie lub opis słowny dawkowania jest wymagana</div>' +
    '<div class="przyciski"><button class="btn obrys" data-a="doListy">Przejdź do listy pakietów recept</button>' +
    '<button class="btn pelny" data-a="wystaw">' + (F.edycja ? 'Zaktualizuj receptę' : 'Wystaw receptę') + '</button></div>';
  $('formularz').innerHTML = h;
  if (aktK) {
    var el = $('formularz').querySelector('[data-k="' + aktK + '"]:not([type=radio]):not([type=checkbox])');
    if (el) { el.focus(); try { if (poz !== null) el.setSelectionRange(poz, poz); } catch (e) { /* select */ } }
  }
}

function renderNaglowek() {
  var p = stan.wizyta.pacjent, h = '';
  h += chk('refundacja', F.refundacja, 'Refundacja ' + info(TOOLTIPY.refundacja));
  if (F.refundacja) {
    var napis = p.ewus === 'potwierdzone' ? ['ok', 'Potwierdzono uprawnienia do świadczeń NFZ'] : p.ewus === 'brak_uprawnien' ? ['zle', 'Brak uprawnień do świadczeń NFZ'] : ['', 'Nie określono uprawnień do świadczeń NFZ'];
    h += '<div class="naglowek-2kol" style="margin-top:12px">' +
      pole('h:daneRef', wym('Dane refundacji') + ' ' + info(TOOLTIPY.daneRef), sel('daneRef', F.daneRef, [[PLACOWKA.umowa, PLACOWKA.regonUmowy + ' – ' + PLACOWKA.nazwa + ' – ' + PLACOWKA.umowa]])) +
      '<div class="uwaga-szara ' + napis[0] + '" style="margin-top:34px">👤 ' + napis[1] + '</div>' +
      pole('h:oddzial', wym('Oddział NFZ pacjenta') + ' ' + info(TOOLTIPY.oddzial), sel('oddzial', F.oddzial, WOJEWODZTWA.map(function (w) { return [w[1], w[2] + ' Oddział NFZ']; }))) +
      pole('h:upr', 'Uprawnienia dodatkowe ' + info(tooltipUprawnien()), renderUprawnienia()) + '</div>';
  }
  h += '<div class="sekcja"><button class="btn obrys" disabled title="Niedostępne w symulatorze">Wyszukaj recepty pacjenta</button> ' + info(TOOLTIPY.wyszukajRecepty);
  if (!F.edycja) h += '<div style="margin-top:12px">' + chk('przewlekle', F.przewlekle, 'Pacjent przewlekle chory ' + info(TOOLTIPY.przewlekle)) + '</div>';
  if (F.przewlekle && !F.edycja) {
    h += pole('h:cyklLiczba', wym('Liczba recept') + ' ' + info(TOOLTIPY.liczbaRecept), '<div class="licznik">' + licznikPole('cykl.liczba', F.cykl.liczba) + szybkie('cykl.liczba', [3, 6, 9, 12, 15], F.cykl.liczba) + '</div>') +
      pole('h:cyklCzest', wym('Częstotliwość wystawiania') + ' ' + info(TOOLTIPY.czest), '<div class="licznik">' + licznikPole('cykl.czest', F.cykl.czest) + szybkie('cykl.czest', [10, 20, 30, 60, 90], F.cykl.czest) + '</div>') +
      pole('h:cyklWyprz', wym('Wyprzedzenie dla kolejnej recepty') + ' ' + info(TOOLTIPY.wyprz), '<div class="licznik">' + licznikPole('cykl.wyprz', F.cykl.wyprz) + szybkie('cykl.wyprz', [1, 2, 7, 14, 20], F.cykl.wyprz) + '</div>');
  }
  return h + '</div>';
}
/** Kody uprawnień dodatkowych wg NFZ (nfz.gov.pl → Recepty i leki → Uprawnienia dodatkowe), w kolejności z tej strony. */
var KODY_NFZ = ['IB', 'IW', 'ZK', 'PO', 'AZ', 'CN', 'DN', 'IN', 'BW', 'WP', 'S', 'WE'];
var OPISY_NFZ = {
  IB: 'inwalidzi wojenni i represjonowani, ich małżonkowie pozostający na ich utrzymaniu, wdowy i wdowcy uprawnieni do renty rodzinnej oraz cywilne niewidome ofiary działań wojennych',
  IW: 'inwalidzi wojskowi',
  ZK: 'Honorowi Dawcy Krwi i Zasłużeni Dawcy Przeszczepu',
  PO: 'osoby wykonujące obowiązek obrony Ojczyzny',
  AZ: 'pracownicy i byli pracownicy zakładów produkujących wyroby zawierające azbest',
  CN: 'nieubezpieczone kobiety w okresie ciąży, porodu i połogu',
  DN: 'nieubezpieczone osoby poniżej 18 roku życia, posiadające obywatelstwo polskie i zamieszkujące w Polsce',
  IN: 'osoby nieubezpieczone, uprawnione do świadczeń na podstawie odrębnych przepisów',
  BW: 'osoby uprawnione do świadczeń na podstawie decyzji wójta, burmistrza lub prezydenta miasta właściwego ze względu na miejsce zamieszkania',
  WP: 'żołnierze w czynnej służbie wojskowej w czasie mobilizacji i wojny oraz żołnierze zawodowi',
  S: 'osoby, które ukończyły 65 rok życia',
  WE: 'weteran poszkodowany, którego ustalony procentowy uszczerbek na zdrowiu wynosi co najmniej 30%'
};
function tooltipUprawnien() {
  return KODY_NFZ.map(function (k) { return k + ' – ' + OPISY_NFZ[k]; }).join('\n');
}
/** Kody dostępne dla pacjenta: 12 kodów NFZ; S od 65 lat, DN poniżej 18 lat, CN tylko kobiety. */
function dostepneUprawnienia() {
  var wiek = wiekPacjenta(), pl = stan.wizyta.pacjent.plec;
  return KODY_NFZ.filter(function (k) {
    if (k === 'S') return wiek !== null && wiek >= 65;
    if (k === 'DN') return wiek !== null && wiek < 18;
    if (k === 'CN') return pl === 'K';
    return true;
  });
}
function renderUprawnienia() {
  var kody = dostepneUprawnienia();
  var chipy = F.upr.map(function (k) { return '<span class="chip">' + k + '<button type="button" data-a="usunUpr" data-arg="' + k + '" title="Usuń">×</button></span>'; }).join('');
  var h = '<div class="multi"><div class="multi-pole" data-a="przelaczUpr">' + (F.upr.length > 3 ? '<span>Wybrano pozycji <b>' + F.upr.length + '</b></span>' : (chipy || '<span class="placeholder">Wybierz z listy</span>')) +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 9l6 6 6-6"/></svg></div>';
  if (F.uprOtw) {
    h += '<div class="multi-lista">' +
      kody.map(function (k) { return '<label class="check" title="' + esc(OPISY_NFZ[k] || '') + '"><input type="checkbox" data-a="uprKod" data-arg="' + k + '"' + (F.upr.indexOf(k) >= 0 ? ' checked' : '') + '> ' + k + '</label>'; }).join('') + '</div>';
  }
  return h + '</div>';
}

function renderNarko() {
  if (!F.leki.some(wymagaNarko)) return '';
  var h = '<div class="sekcja"><div class="ramka-info"><b>Informacja</b><br>' + esc(TEKST_NARKO) + '</div>';
  h += pole('h:narkoRodzaj', wym('Określ, czy świadczenie jest realizowane w ramach świadczenia usług POZ lub NISOZ'),
    '<div class="wiersz-radio">' + rad('narko.rodzaj', F.narko.rodzaj, 'Inna', 'Inna ' + info(TOOLTIPY.inna)) + rad('narko.rodzaj', F.narko.rodzaj, 'POZ', 'POZ ' + info(TOOLTIPY.poz)) +
    rad('narko.rodzaj', F.narko.rodzaj, 'NISOZ', 'NISOZ ' + info(TOOLTIPY.nisoz)) + '</div>');
  if (F.narko.rodzaj === 'Inna' || F.narko.rodzaj === 'NISOZ') {
    h += pole('h:narkoTryb', wym('Określ tryb badania pacjenta'), '<div class="wiersz-radio">' + rad('narko.tryb', F.narko.tryb, 'Badanie osobiste', 'Badanie osobiste') + rad('narko.tryb', F.narko.tryb, 'Wywiad zdalny', 'Wywiad zdalny') + '</div>');
  }
  return h + '</div>';
}

// ------------------------------------------------------------------ rysowanie – lek
function renderLek(l, idx) {
  var L = 'L' + l.id + '.', P = 'L' + l.id + ':';
  var h = '<div class="lek" id="lek-' + l.id + '"><div class="lek-naglowek"><span class="strz">⌃</span> Lek ' + (idx + 1) +
    ' <span class="ikonka" data-a="kopiuj" data-l="' + l.id + '" title="Kopiuj numer recepty">⧉</span>' +
    (F.leki.length > 1 ? '<button class="usun" type="button" data-a="usunLek" data-l="' + l.id + '" title="Usuń lek">🗑</button>' : '') + '</div>';
  h += pole(P + 'dataOd', wym('Data realizacji od'), '<input type="date" data-k="' + L + 'dataOd" value="' + esc(l.dataOd) + '" min="' + dzisISO() + '">', 'max-width:300px');
  h += '<div class="etykieta-pola wym">Rodzaj leku</div><div class="wiersz-radio">' + rad(L + 'rodzaj', l.rodzaj, 'gotowy', 'Gotowy', ' data-po="rodzaj"') +
    rad(L + 'rodzaj', l.rodzaj, 'recepturowy', 'Recepturowy', ' data-po="rodzaj"') + '</div>';
  if (czyRecepturowy(l)) return h + renderReceptura(l, B) + '</div>';
  h += '<div class="sekcja"><h3 class="podtytul">Szukaj leku</h3><div class="etykieta-pola wym">Sposób wyszukiwania leku</div><div class="wiersz-radio">' +
    rad(L + 'sposob', l.sposob, 'nazwa', 'Nazwa leku') + rad(L + 'sposob', l.sposob, 'substancja', 'Substancja czynna') +
    (F.refundacja ? rad(L + 'sposob', l.sposob, 'wskazanie', 'Wskazanie') : '') + '</div>';
  if (l.sposob === 'substancja') h += renderSzukajSubstancja(l);
  if (l.sposob === 'wskazanie') h += renderSzukajWskazanie(l);
  if (l.sposob === 'nazwa' || l.p) {
    h += '<div class="wiersz-pol" style="margin-top:12px">';
    if (l.sposob === 'nazwa') h += pole(P + 'lek', wym('Nazwa leku'), renderComboLek(l), 'flex:1 1 380px');
    else h += pole(P + 'lek', 'Nazwa leku', '<div style="padding:9px 0"><b>' + esc(l.p._nazwa) + '</b> ' + (l.p._pl ? '<span class="flaga" title="Produkt polski"></span> ' : '') + (l.p.ref ? '<span class="ref">REF</span>' : '') + '</div>', 'flex:1 1 380px');
    if (l.p) h += pole(P + 'opakowanie', wym('Opakowanie'), renderComboOpakowanie(l), 'flex:1 1 300px');
    h += '</div>';
  }
  h += '</div>';
  var o = opakowanie(l);
  if (o) {
    h += '<div class="wiersz-pol info-leku" style="align-items:center"><div><button class="btn obrys" type="button" data-a="ulotka" data-l="' + l.id + '"' + (l.p.chpl ? '' : ' disabled') + '>Informacje o leku</button> ' + info(TOOLTIPY.ulotka) + '</div>' +
      '<div><span class="etk">Producent</span><br><b>' + esc(l.p.pod || '—') + '</b></div>' +
      '<div><span class="etk">Legenda</span><br><span class="ref">REF</span> - refundacja, <span class="flaga"></span> - produkt polski</div></div>';
    h += '<div id="odpl-' + l.id + '">' + renderOdplatnosc(l) + '</div>';
    h += renderOpcje(l) + renderDawkowanie(l) + renderKoncowe(l);
  }
  return h + '</div>';
}

function renderComboLek(l) {
  var h = '<div class="combo" id="combo-' + l.id + '">';
  if (l.p) {
    h += '<div class="wybrany">' + esc(l.p._nazwa) + (l.p._pl ? ' <span class="flaga" title="Produkt polski"></span>' : '') + (l.p.ref ? ' <span class="ref">REF</span>' : '') + '</div>' +
      '<button class="x" type="button" data-a="wyczyscLek" data-l="' + l.id + '" title="Wyczyść">✕</button>';
  } else {
    h += '<input type="text" id="naz-' + l.id + '" data-szukaj="' + l.id + '" placeholder="Wpisz min. 2 znaki" autocomplete="off">';
  }
  return h + '<button class="strzalka" type="button" tabindex="-1">⌄</button><div class="lista-podpowiedzi ukryte" id="pod-' + l.id + '"></div></div>';
}

/** Opakowanie jak w gabinecie: lista rozwijana z zieloną plakietką REF i flagą produktu polskiego. */
function oznaczeniaOp(o) { return (o.r && o.r.pl ? ' <span class="flaga" title="Produkt polski"></span>' : '') + (o.r ? ' <span class="ref">REF</span>' : ''); }
function renderComboOpakowanie(l) {
  var o = opakowanie(l);
  var lista = l.p.op.slice().sort(function (a, b) { return (b.r ? 1 : 0) - (a.r ? 1 : 0); });
  var h = '<div class="combo combo-op" id="op-' + l.id + '" data-a="przelaczOp" data-l="' + l.id + '">' +
    '<div class="wybrany">' + (o ? '<span class="nazwa">' + esc(o.o) + '</span>' + oznaczeniaOp(o) : '<span class="ph">Wybierz z listy</span>') + '</div>' +
    '<button class="strzalka" type="button" tabindex="-1">' + (l.opOtw ? '⌃' : '⌄') + '</button>';
  if (l.opOtw) {
    h += '<div class="lista-podpowiedzi">' + lista.map(function (x) {
      return '<div data-a="wybierzOp" data-l="' + l.id + '" data-arg="' + esc(x.g) + '"' + (o && o.g === x.g ? ' class="akt"' : '') + '><span class="nazwa">' + esc(x.o) + '</span>' + oznaczeniaOp(x) + '</div>';
    }).join('') + '</div>';
  }
  return h + '</div>';
}

function renderSzukajSubstancja(l) {
  var L = 'L' + l.id + '.', s = l.subst;
  var h = '<div class="panel"><div class="wiersz-pol">' +
    pole('L' + l.id + ':subst', wym('Substancja czynna') + ' ' + info(TOOLTIPY.substancja),
      '<div class="z-podpowiedziami"><input type="text" id="sub-' + l.id + '" data-k="' + L + 'subst.substancja" data-podp="subst" data-l="' + l.id + '" value="' + esc(s.substancja) + '" placeholder="Wpisz min. 3 znaki" autocomplete="off">' +
      '<div class="lista-podpowiedzi ukryte" id="subp-' + l.id + '"></div></div>', 'flex:2 1 300px') +
    pole('', 'Nazwa leku ' + info(TOOLTIPY.nazwaOpc), inp(L + 'subst.nazwa', s.nazwa, ' placeholder="Wpisz min. 3 znaki"'), 'flex:1 1 220px') + '</div>' +
    '<div class="przyciski"><button class="btn obrys" type="button" data-a="substWyczysc" data-l="' + l.id + '">Wyczyść 🗑</button><button class="btn pelny" type="button" data-a="substSzukaj" data-l="' + l.id + '">Wyszukaj 🔍</button></div></div>';
  if (s.wyniki) {
    var strona = stronicuj(s.wyniki, s.strona, s.naStronie);
    h += '<div class="stronicowanie"><span></span><span>Wszystkich pozycji <b>' + s.wyniki.length + '</b></span></div><div class="tabela-wynikow"><table><thead><tr><th>Wybierz</th><th>Lek</th><th>Substancje czynne</th><th>Moc</th><th>Podmiot odpowiedzialny</th></tr></thead><tbody>' +
      (strona.length ? strona.map(function (p) {
        return '<tr class="' + (p.ref ? 'wiersz-ref' : '') + '" data-a="substWybierz" data-l="' + l.id + '" data-arg="' + esc(p.id) + '"><td><input type="radio" name="sw' + l.id + '"' + (l.p && l.p.id === p.id ? ' checked' : '') + '></td><td>' + esc(p.n) + '</td><td>' + esc(p.s) + '</td><td>' + esc(p.m) + '</td><td>' + esc(p.pod) + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="pusta">Brak elementów na liście</td></tr>') + '</tbody></table></div>' + renderStronicowanie(l, 'subst', s);
  }
  return h;
}

function renderSzukajWskazanie(l) {
  var L = 'L' + l.id + '.', s = l.wsk;
  var h = '<div class="ramka-info">ⓘ Wyszukiwanie według kryterium wskazania obejmuje wyłącznie listę leków refundowanych.</div><div class="panel"><div class="wiersz-pol">' +
    pole('L' + l.id + ':wsk', wym('Opis wskazania') + ' ' + info(TOOLTIPY.opisWsk), inp(L + 'wsk.opis', s.opis, ' placeholder="Wpisz min. 3 znaki"'), 'flex:2 1 300px') +
    pole('', 'Nazwa leku ' + info(TOOLTIPY.nazwaOpc), inp(L + 'wsk.nazwa', s.nazwa, ' placeholder="Wpisz min. 3 znaki"'), 'flex:1 1 220px') + '</div>' +
    '<div class="przyciski"><button class="btn obrys" type="button" data-a="wskWyczysc" data-l="' + l.id + '">Wyczyść 🗑</button><button class="btn pelny" type="button" data-a="wskSzukaj" data-l="' + l.id + '">Wyszukaj 🔍</button></div></div>';
  if (s.wyniki) {
    var wiek = wiekPacjenta(), strona = stronicuj(s.wyniki, s.strona, s.naStronie), start = (s.strona - 1) * s.naStronie;
    h += '<div class="stronicowanie"><span></span><span>Wszystkich pozycji <b>' + s.wyniki.length + '</b></span></div><div class="tabela-wynikow"><table><thead><tr><th>Wybierz</th><th>Refundacja</th><th>Wskazanie</th><th>Nazwa leku</th><th>Cena dla pacjenta</th></tr></thead><tbody>' +
      (strona.length ? strona.map(function (r, i) {
        var blok = r.w.wiek === 'dorosli' && wiek !== null && wiek < 18;
        var wyb = l.p && l.p.id === r.p.id && l.g === r.o.g && l.odpl.klucz === r.poz.p + '|' + r.w.t;
        return '<tr class="' + (blok ? 'wyl' : '') + '" ' + (blok ? 'title="Pozycja możliwa do wybrania tylko dla osób powyżej 18 roku życia"' : 'data-a="wskWybierz" data-l="' + l.id + '" data-arg="' + (start + i) + '"') + '><td><input type="radio" name="ww' + l.id + '"' + (wyb ? ' checked' : '') + (blok ? ' disabled' : '') + '></td><td>' + esc(POZIOMY[r.poz.p].k) + '</td><td>' + esc(r.w.t) + '</td><td>' +
          esc(r.p.n + ', ' + r.p.m + ', ' + r.o.o + (r.p.pod ? ' (' + r.p.pod + ')' : '')) + '</td><td>' + zl(r.poz.q) + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="pusta">Brak elementów na liście</td></tr>') + '</tbody></table></div>' + renderStronicowanie(l, 'wsk', s);
  }
  return h;
}
function stronicuj(lista, strona, ile) { return lista.slice((strona - 1) * ile, strona * ile); }
function renderStronicowanie(l, rodzaj, s) {
  var stron = Math.max(1, Math.ceil(s.wyniki.length / s.naStronie)), b = [];
  function przycisk(n, t) { b.push('<button type="button" data-a="strona" data-l="' + l.id + '" data-k="' + rodzaj + '" data-arg="' + n + '"' + (n === s.strona ? ' class="akt"' : '') + '>' + (t || n) + '</button>'); }
  if (s.strona > 1) przycisk(s.strona - 1, '‹');
  przycisk(1);
  if (s.strona > 3) b.push('…');
  for (var i = Math.max(2, s.strona - 1); i <= Math.min(stron - 1, s.strona + 1); i++) przycisk(i);
  if (s.strona < stron - 2) b.push('…');
  if (stron > 1) przycisk(stron);
  if (s.strona < stron) przycisk(s.strona + 1, '›');
  return '<div class="stronicowanie"><span>' + b.join(' ') + '</span><span>Pokaż na stronie ' +
    sel('L' + l.id + '.' + rodzaj + '.naStronie', s.naStronie, [5, 10, 20], false, ' data-po="naStronie"') + '</span></div>';
}

function renderOdplatnosc(l) {
  var L = 'L' + l.id + '.', o = opakowanie(l), ref = !!(o && o.r) && F.refundacja;
  var h = '<div class="sekcja"><div class="etykieta-pola wym">Odpłatność</div><div class="wiersz-radio">' +
    rad(L + 'odpl.tryb', l.odpl.tryb, 'podstawowa', 'Podstawowa', ' data-po="trybOdpl"') +
    rad(L + 'odpl.tryb', l.odpl.tryb, 'wskazanie', 'Wskazanie', ref ? ' data-po="trybOdpl"' : ' disabled title="Tylko dla leków refundowanych"') +
    rad(L + 'odpl.tryb', l.odpl.tryb, 'automatyczne', 'Automatyczne', ref ? ' data-po="trybOdpl"' : ' disabled title="Tylko dla leków refundowanych"') + '</div>';
  if (l.odpl.tryb === 'automatyczne' && ref) {
    h += renderAutomatyczne(l);
  } else if (l.odpl.tryb === 'wskazanie' && ref) {
    h += '<div class="ramka-info">ⓘ Proszę wybrać odpowiedni poziom refundacji zgodny ze wskazaniami. Wyszukiwarka pozwoli zawęzić listę.</div>' +
      '<div class="pole" style="max-width:900px"><label class="etykieta-pola">Wyszukaj</label><input type="text" data-k="' + L + 'wskFiltr" data-filtr="' + l.id + '" value="' + esc(l.wskFiltr) + '" placeholder="Wpisz, aby wyszukać wskazanie"></div>' +
      '<div class="tab-odpl" id="odpltab-' + l.id + '">' + renderTabelaOdpl(l) + '</div>';
  } else {
    h += '<div class="ramka-info">ⓘ Proszę wybrać odpowiedni poziom refundacji. Dla leków refundowanych w przypadku wątpliwości poziom refundacji można wybrać po wskazaniach refundacyjnych w zakładce "Wskazanie".</div>' +
      '<div class="tab-odpl">' + renderTabelaOdpl(l) + '</div>';
  }
  return h + '</div>';
}
function renderTabelaOdpl(l) {
  var wsk = l.odpl.tryb === 'wskazanie', o = opakowanie(l), ref = !!(o && o.r);
  var wiersze = wsk ? wierszeWskazanie(l) : wierszePodstawowa(l), f = (l.wskFiltr || '').trim().toLowerCase();
  if (wsk && f) wiersze = wiersze.filter(function (r, i) { return i === 0 || r.t.toLowerCase().indexOf(f) >= 0; });
  var wybrany = wybranaOdplatnosc(l).klucz;
  return '<table><thead><tr><th style="width:70px">Wybierz</th><th>Refundacja</th>' + (wsk ? '<th>Wskazanie</th>' : '') + '<th style="width:130px">Cena dla pacjenta</th></tr></thead><tbody>' +
    wiersze.map(function (r) {
      var cena = ref ? zl(r.cena) : info(TOOLTIPY.nieref);
      return '<tr class="' + (r.klucz === wybrany ? 'wybrany ' : '') + (r.blok ? 'blok' : '') + '"' + (r.blok ? ' title="' + esc(r.blok) + '"' : '') + '><td>' +
        (r.blok ? '<span class="wykrzyknik" title="' + esc(r.blok) + '">!</span>' : '<input type="radio" name="odpl' + l.id + '" data-a="wybierzOdpl" data-l="' + l.id + '" data-arg="' + esc(r.klucz) + '"' + (r.klucz === wybrany ? ' checked' : '') + '>') +
        '</td><td><b>' + esc(POZIOMY[r.poziom].d) + '</b></td>' + (wsk ? '<td>' + esc(r.t) + (r.w ? renderWarunkiWskazania(l.p, r.w) : '') + '</td>' : '') + '<td>' + cena + '</td></tr>';
    }).join('') + '</tbody></table>';
}

function renderOpcje(l) {
  var L = 'L' + l.id + '.', P = 'L' + l.id + ':', rpw = czyRpw(l);
  var h = '<div class="sekcja opcje-recepty">' + chk(L + 'opcje.d365', l.opcje.d365, 'e-recepta do realizacji na 365 dni') + chk(L + 'opcje.cito', l.opcje.cito, 'Cito') +
    chk(L + 'opcje.nz', l.opcje.nz, 'Nie zamieniać') + (rpw ? '' : chk(L + 'opcje.psych', l.opcje.psych, 'Substancje odurzające i psychotropowe', ' data-po="psych"'));
  if (B[P + 'limitDni']) h += '<div class="blad-tekst">' + esc(B[P + 'limitDni']) + '</div>';
  return h + '</div>';
}

function renderDawkowanie(l) {
  var L = 'L' + l.id + '.', d = l.dawk;
  var h = '<div class="sekcja"><div class="etykieta-pola wym">Sposób dawkowania</div><div class="wiersz-radio">' +
    rad(L + 'dawk.tryb', d.tryb, 'uproszczone', 'dawkowanie uproszczone', ' data-po="trybDawk"') + rad(L + 'dawk.tryb', d.tryb, 'rozszerzone', 'dawkowanie rozszerzone', ' data-po="trybDawk"') + '</div>';
  if (d.tryb === 'uproszczone') h += renderUproszczone(l);
  else {
    h += '<div class="zakladki">' + d.okresy.map(function (ok, i) {
      return '<div class="zakladka' + (i === d.aktywny ? ' akt' : '') + '" data-a="zakladka" data-l="' + l.id + '" data-arg="' + i + '"><span id="zak-' + l.id + '-' + i + '">' + esc(etykietaOkresu(ok, i)) + '</span>' +
        (i > 0 ? '<button class="x" type="button" data-a="usunOkres" data-l="' + l.id + '" data-arg="' + i + '" title="Usuń okres">×</button>' : '') + '</div>';
    }).join('') + '</div><div class="okres">' + renderOkres(l, d.aktywny) + '</div>';
    var ok0 = d.okresy[0];
    if (!ok0.auto && !ok0.przerwa) h += '<div style="margin-top:12px"><button class="btn obrys" type="button" data-a="dodajOkres" data-l="' + l.id + '">Dodaj nowy okres dawkowania</button></div>';
    h += '<div class="box-ilosc" id="wyl-' + l.id + '">' + renderBoxIlosc(l) + '</div>';
  }
  if (maPsych(l)) h += renderPsych(l);
  return h + '</div>';
}
function renderBoxIlosc(l) {
  var w = oblicz(l), o = opakowanie(l);
  return 'ⓘ <span class="etk">Łączna ilość leku</span><br><b>' + fmtLiczba(w.ilosc) + ' ' + esc(w.jedn) + '</b>' +
    (!l.dawk.okresy[0].auto && o && o.il > 0 ? '<br>Sugerowana liczba opakowań: <b>' + (isNaN(w.opak) ? 0 : w.opak) + '</b>' : '');
}
function renderOkres(l, i) {
  var L = 'L' + l.id + '.dawk.okresy.' + i + '.', P = 'L' + l.id + ':o' + i + ':', d = l.dawk, ok = d.okresy[i], pierwszy = i === 0;
  var h = '';
  if (pierwszy) h += '<div class="etykieta-pola wym">Okres</div><div class="wiersz-radio">' + rad(L + 'tryb', ok.tryb, 'dni', 'Liczba dni', ' data-po="trybOkresu"') + rad(L + 'tryb', ok.tryb, 'daty', 'Daty', ' data-po="trybOkresu"') + '</div>';
  else h += '<div class="etykieta-pola">Okres</div><div style="margin-bottom:10px">' + (ok.tryb === 'daty' ? 'Daty' : 'Liczba dni') + '</div>';
  if (ok.tryb === 'daty') {
    var min = i > 0 && d.okresy[i - 1].do ? dodajDni(d.okresy[i - 1].do, 1) : (l.dataOd || dzisISO());
    h += '<div class="wiersz-pol">' + pole(P + 'od', wym('Od'), '<input type="date" data-k="' + L + 'od" data-po="licz" value="' + esc(ok.od) + '" min="' + min + '">', 'max-width:260px') +
      pole(P + 'do', wym('Do'), '<input type="date" data-k="' + L + 'do" data-po="licz" value="' + esc(ok.do) + '" min="' + (ok.od || min) + '">', 'max-width:260px') + '</div>';
  } else if (ok.auto) {
    h += '<div class="pole"><label class="etykieta-pola">Liczba dni aktywnego brania leku</label><div id="dniTxt-' + l.id + '" style="padding:6px 0">' + fmtLiczba(liczba(ok.dni) || 0) + '</div></div>';
  } else {
    h += pole(P + 'dni', wym('Liczba dni aktywnego brania leku'), '<div class="licznik">' + licznikPole(L + 'dni', ok.dni, ' data-live="licz"') + szybkie(L + 'dni', [7, 14, 21, 30, 180, 360], ok.dni) + '</div>');
  }
  if (pierwszy && czyAutoWidoczne(d)) h += chk(L + 'auto', ok.auto, 'Automatyczne wyliczenie liczby dni aktywnego brania leku na podstawie podanej liczby opakowań', ' data-po="auto"');
  if (pierwszy && czyPrzerwaWidoczna(d)) {
    h += chk(L + 'przerwa', ok.przerwa, 'Przerwa w terapii', ' data-po="licz"');
    if (ok.przerwa) h += '<div class="wiersz-pol">' + pole(P + 'dniPrzerwy', wym('Liczba dni przerwy'), '<div class="licznik">' + licznikPole(L + 'dniPrzerwy', ok.dniPrzerwy, ' data-live="licz"') + szybkie(L + 'dniPrzerwy', [7, 14, 30, 60, 90], ok.dniPrzerwy) + '</div>') +
      pole(P + 'cykle', wym('Liczba cykli'), '<div class="licznik">' + licznikPole(L + 'cykle', ok.cykle, ' data-live="licz"') + szybkie(L + 'cykle', [1, 2, 3], ok.cykle) + '</div>') + '</div>';
  }
  if (pierwszy) h += '<div class="etykieta-pola wym" style="margin-top:10px">Dawkowanie</div><div class="wiersz-radio">' + rad(L + 'typ', ok.typ, 'dzienne', 'Dzienne', ' data-po="typDawk"') +
    rad(L + 'typ', ok.typ, 'pora', 'Pora dnia', ' data-po="typDawk"') + rad(L + 'typ', ok.typ, 'miesieczne', 'Miesięczne', ' data-po="typDawk"') + '</div>';
  else h += '<div class="etykieta-pola" style="margin-top:10px">Dawkowanie</div><div style="margin-bottom:10px">' + ({ dzienne: 'Dzienne', pora: 'Pora dnia', miesieczne: 'Miesięczne' })[ok.typ] + '</div>';
  h += '<div style="border-top:1px solid var(--linia);margin-top:10px;padding-top:12px">';
  if (ok.typ === 'pora') {
    h += pole(P + 'pory', '<span class="wym">Pora dnia</span>*', '') + PORY.map(function (pr) {
      var x = ok.pory[pr[0]] || {}, k = L + 'pory.' + pr[0] + '.';
      var r = chk(k + 'on', x.on, '<b>' + pr[1] + '</b>**', ' data-po="licz"');
      if (x.on) r += '<div class="pora wiersz-pol">' + pole(P + 'pora_' + pr[0], wym('Dawka i jednostka leku'), renderDawka(l, k + 'dawka', x.dawka)) +
        pole('', 'Uszczegółowienie', sel(k + 'uszcz', x.uszcz, USZCZ_PORY[pr[0]])) + '</div>';
      return r;
    }).join('');
  } else {
    h += '<div class="wiersz-pol">' + pole(P + 'dawka', wym('Dawka i jednostka leku'), renderDawka(l, L + 'dawka', ok.dawka)) +
      pole(P + 'czest', wym('Częstotliwość'), selCzest(L + 'czest', ok.czest, ok.typ === 'miesieczne' ? CZEST_MIESIECZNE : CZEST_DZIENNE, ' data-po="licz"')) + '</div>';
    if (ok.czest === 'Co x godzin') h += pole(P + 'coIleGodzin', wym('Co ile godzin'), licznikPole(L + 'coIleGodzin', ok.coIleGodzin, ' data-live="licz"'), 'max-width:320px');
    if (ok.czest === 'Co x dni') h += pole(P + 'coIleDni', wym('Co ile dni'), licznikPole(L + 'coIleDni', ok.coIleDni, ' data-live="licz"'), 'max-width:320px');
    if (ok.czest === 'X razy miesięcznie') h += pole(P + 'razyMies', wym('Ile razy miesięcznie'), licznikPole(L + 'razyMies', ok.razyMies, ' data-live="licz"'), 'max-width:320px');
    if (ok.czest === 'Co x miesięcy') h += pole(P + 'coIleMies', wym('Co ile miesięcy'), licznikPole(L + 'coIleMies', ok.coIleMies, ' data-live="licz"'), 'max-width:320px');
  }
  h += '<div class="ramka-info">ⓘ Opcjonalne doprecyzowanie sposobu użycia leku możliwe jest w polu <a href="#info-' + l.id + '">Informacje dla pacjenta</a></div>';
  ok.warunki.forEach(function (w, j) {
    var k = L + 'warunki.' + j + '.', q = P + 'w' + j;
    h += '<div class="warunek"><div class="wiersz-pol" style="align-items:flex-end">' + pole(q + 'opis', wym('Opis warunku zmiany dawkowania'), inp(k + 'opis', w.opis), 'flex:3 1 300px') +
      '<button class="btn obrys" type="button" data-a="usunWarunek" data-l="' + l.id + '" data-arg="' + j + '" title="Usuń warunek" style="margin-bottom:16px">🗑</button></div><div class="wiersz-pol">' +
      pole(q + 'dawka', wym('Dawka i jednostka leku'), renderDawka(l, k + 'dawka', w.dawka)) +
      pole(q + 'czest', wym('Częstotliwość'), selCzest(k + 'czest', w.czest, ok.typ === 'miesieczne' ? CZEST_MIESIECZNE : CZEST_DZIENNE, ' data-po="licz"')) + '</div></div>';
  });
  if (!ok.auto) h += '<button class="btn obrys" type="button" data-a="dodajWarunek" data-l="' + l.id + '" data-arg="' + i + '">Dodaj warunek zmiany dawkowania</button>';
  return h + '</div>';
}
function renderDawka(l, k, v) {
  var j = jednostkaDawki(l);
  return '<div class="dawka-wiersz"><div class="spin">' + licznikPole(k, v, ' data-live="licz" data-krok="1"') +
    '<span class="strzalki"><button type="button" tabindex="-1" data-a="krok" data-k="' + k + '" data-arg="1" title="Zwiększ">▲</button>' +
    '<button type="button" tabindex="-1" data-a="krok" data-k="' + k + '" data-arg="-1" title="Zmniejsz">▼</button></span></div><select disabled><option>' + esc(j) + '</option></select></div>' +
    (czyPoliczalna(j) ? szybkie(k, ULAMKI, null, 'ulamek') : '');
}
function renderUproszczone(l) {
  var L = 'L' + l.id + '.dawk.upr.', P = 'L' + l.id + ':', u = l.dawk.upr;
  var h = '<div class="etykieta-pola" style="margin-top:10px">Dawkowanie ' + info(TOOLTIPY.dawkUpr) + '</div><div class="wiersz-pol">' +
    pole('', 'Dawka i jednostka leku', renderDawka(l, L + 'dawka', u.dawka)) +
    pole(P + 'uprCzest', 'Częstotliwość<span class="wym"></span><span style="color:var(--blad)">*</span>', selCzest(L + 'czest', u.czest, CZEST_UPROSZCZONE, ' data-po="render"')) + '</div>';
  if (u.czest === 'Co x godzin') h += pole('', 'Co ile godzin', licznikPole(L + 'coIleGodzin', u.coIleGodzin), 'max-width:320px');
  h += pole(P + 'uprOpis', 'Opis słowny dawkowania<span style="color:var(--blad)">**</span> ' + info(TOOLTIPY.opisSlowny), '<textarea data-k="' + L + 'opis">' + esc(u.opis) + '</textarea>');
  h += '<div class="ramka-info">ⓘ Opcjonalne doprecyzowanie sposobu użycia leku możliwe jest w polu Informacje dla pacjenta</div>';
  return h;
}
function renderPsych(l) {
  var L = 'L' + l.id + '.psych.', P = 'L' + l.id + ':';
  return '<div class="wiersz-pol" style="margin-top:12px">' +
    pole(P + 'psychDawka', wym('Łączna dawka substancji czynnej (liczbowo)') + ' ' + info(TOOLTIPY.psychDawka), licznikPole(L + 'dawka', l.psych.dawka, ' data-live="psych"')) +
    pole(P + 'psychJedn', wym('Jednostka'), sel(L + 'jedn', l.psych.jedn, JEDN_PSYCH, null, ' data-po="psychSlownie"'), 'flex:0 1 160px') +
    pole(P + 'psychSlownie', wym('Łączna dawka substancji czynnej (słownie)'), inp(L + 'slownie', l.psych.slownie, ' id="psl-' + l.id + '"'), 'flex:2 1 320px') + '</div>';
}
function renderKoncowe(l) {
  var L = 'L' + l.id + '.', P = 'L' + l.id + ':';
  var h = '<div class="sekcja"><div class="wiersz-pol">' +
    pole('', 'Droga podania/rodzaj leku', '<div class="z-podpowiedziami"><input type="text" id="drg-' + l.id + '" data-k="' + L + 'droga" data-podp="droga" data-l="' + l.id + '" value="' + esc(l.droga) + '" placeholder="Wpisz min. 2 znaki" autocomplete="off"><div class="lista-podpowiedzi ukryte" id="drgp-' + l.id + '"></div></div>') +
    pole(P + 'liczbaOp', wym('Liczba opakowań') + ' ' + info(TOOLTIPY.liczbaOp), licznikPole(L + 'liczbaOp', l.liczbaOp, ' id="lop-' + l.id + '" data-live="lop"') +
      szybkie(L + 'liczbaOp', [1, 2, 3, 4, 5, ['1/2', 0.5], ['1/3', 0.33], ['1/4', 0.25], ['1/5', 0.2]], l.liczbaOp, 'ustawLop')) + '</div>';
  h += '<div class="pole" id="info-' + l.id + '"><label class="etykieta-pola">Informacje dla pacjenta</label><textarea data-k="' + L + 'info" placeholder="Doprecyzowanie sposobu użycia leku">' + esc(l.info) + '</textarea></div>';
  h += chk(L + 'wybierzZListy', l.wybierzZListy, 'Wybierz z listy', ' data-po="render"');
  if (l.wybierzZListy) {
    var chipy = l.uszcz.map(function (u) { return '<span class="chip">' + esc(u) + '<button type="button" data-a="usunUszcz" data-l="' + l.id + '" data-arg="' + esc(u) + '">×</button></span>'; }).join('');
    var m = '<div class="multi"><div class="multi-pole" data-a="przelaczUszcz" data-l="' + l.id + '">' + (chipy || '<span class="placeholder">Wybierz z listy</span>') + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 9l6 6 6-6"/></svg></div>';
    if (l.uszczOtw) m += '<div class="multi-lista">' + USZCZEGOLOWIENIE.map(function (u) { return '<label class="check"><input type="checkbox" data-a="uszczKod" data-l="' + l.id + '" data-arg="' + esc(u) + '"' + (l.uszcz.indexOf(u) >= 0 ? ' checked' : '') + '> ' + esc(u) + '</label>'; }).join('') + '</div>';
    h += pole(P + 'uszcz', wym('Uszczegółowienie'), m + '</div>');
  }
  h += '<div class="pole"><label class="etykieta-pola">Informacje dodatkowe / uwagi dla osoby wydającej lek</label><textarea data-k="' + L + 'uwagi">' + esc(l.uwagi) + '</textarea></div>';
  return h + '</div>';
}

// ------------------------------------------------------------------ wyliczenia na żywo (bez przerysowania)
/** Podświetlenie przycisku szybkiego wyboru zgodnego z wartością pola. */
function zaznaczSzybkie(k, v) {
  Array.prototype.forEach.call(document.querySelectorAll('#formularz .szybkie button[data-k="' + k + '"]'), function (b) {
    b.classList.toggle('akt', v !== '' && liczba(b.getAttribute('data-arg')) === liczba(v));
  });
}
function odswiezWyliczenia(l) {
  var d = l.dawk;
  if (d.tryb !== 'rozszerzone') return;
  var ok0 = d.okresy[0];
  if (ok0.auto) {
    ok0.dni = String(dniZOpakowan(l));
    var t = $('dniTxt-' + l.id); if (t) t.textContent = ok0.dni;
  } else {
    var w = oblicz(l);
    var o = opakowanie(l);
    if (o && o.il > 0) {
      l.liczbaOp = String(isNaN(w.opak) ? 0 : w.opak);
      var lop = $('lop-' + l.id); if (lop && document.activeElement !== lop) lop.value = l.liczbaOp;
      zaznaczSzybkie('L' + l.id + '.liczbaOp', l.liczbaOp);
    }
  }
  d.okresy.forEach(function (ok, i) { var z = $('zak-' + l.id + '-' + i); if (z) z.textContent = etykietaOkresu(ok, i); });
  var box = $('wyl-' + l.id); if (box) box.innerHTML = renderBoxIlosc(l);
}

// ------------------------------------------------------------------ wyszukiwanie
function szukajNazwa(l, tekst) {
  var q = tekst.trim().toLowerCase(), lista = $('pod-' + l.id);
  if (!lista) return;
  if (q.length < 2 || !stan.leki) { pokaz(lista, false); return; }
  var poczatek = [], zawiera = [];
  for (var i = 0; i < stan.leki.length && poczatek.length < 200; i++) {
    var p = stan.leki[i];
    if (p._n.indexOf(q) === 0 || p._szukaj.indexOf(q) === 0) poczatek.push(p);
    else if (poczatek.length < 20 && zawiera.length < 50 && p._szukaj.indexOf(q) > 0) zawiera.push(p);
  }
  var sortuj = function (a, b) { return (F.refundacja ? (b.ref ? 1 : 0) - (a.ref ? 1 : 0) : 0) || porownaj(a._nazwa, b._nazwa); };
  l._wyniki = poczatek.sort(sortuj).concat(poczatek.length < 20 ? zawiera.sort(sortuj) : []).slice(0, 60);
  l._akt = -1;
  lista.innerHTML = l._wyniki.length ? l._wyniki.map(function (p, j) {
    return '<div data-wybierz="' + l.id + '" data-i="' + j + '"><span class="nazwa">' + esc(p._nazwa) + (p._dubel ? ' <span class="postac">' + esc(p.f) + '</span>' : '') + '</span>' +
      (p._pl ? '<span class="flaga" title="Produkt polski"></span>' : '') + (p.ref ? '<span class="ref">REF</span>' : '') + '</div>';
  }).join('') : '<div class="pusto">Brak elementów na liście</div>';
  pokaz(lista, true);
}
function wybierzProdukt(l, p, gtin) {
  l.p = p; l.pid = p.id; l.g = gtin || '';
  if (!gtin) {
    var refOp = p.op.filter(function (o) { return o.r; });
    if (p.op.length === 1) l.g = p.op[0].g;
    else if (refOp.length === 1 && F.refundacja) l.g = '';
  }
  l.odpl = { tryb: 'podstawowa', klucz: '100%|' }; l.wskFiltr = '';
  if (l.g) poWyborzeOpakowania(l);
}
/** Domyślna odpłatność jak w gabinecie: opakowanie refundowane przy recepcie refundowanej → Automatyczne, inaczej Podstawowa. */
function domyslnaOdpl(l) {
  var o = opakowanie(l);
  return o && o.r && F.refundacja
    ? { tryb: 'automatyczne', klucz: '100%|', icd: '', icd2: '', odp: {}, otw: {}, nr: nowyNumerAnkiety() }
    : { tryb: 'podstawowa', klucz: '100%|' };
}
function poWyborzeOpakowania(l) {
  l.odpl = l.odpl.tryb === 'wskazanie' ? { tryb: 'wskazanie', klucz: l.odpl.klucz || '100%|' } : domyslnaOdpl(l);
  if (czyRpw(l)) { l.opcje.psych = false; }
  var j = jednostkaDawki(l);
  if (!czyPoliczalna(j)) { /* ułamki niedostępne */ }
  odswiezWyliczenia(l);
}
function podpowiedziSubstancji(l, tekst) {
  var q = tekst.trim().toLowerCase(), lista = $('subp-' + l.id);
  if (!lista) return;
  if (q.length < 3) { pokaz(lista, false); return; }
  var a = [], b = [];
  stan.substancje.forEach(function (s) { var x = s.toLowerCase(), i = x.indexOf(q); if (i === 0) a.push(s); else if (i > 0) b.push(s); });
  var w = a.concat(b).slice(0, 40);
  lista.innerHTML = w.length ? w.map(function (s) { return '<div data-podpwyb="subst" data-l="' + l.id + '" data-arg="' + esc(s) + '"><span class="nazwa">' + esc(s) + '</span></div>'; }).join('') : '<div class="pusto">Brak elementów na liście</div>';
  pokaz(lista, true);
}
function podpowiedziDrogi(l, tekst) {
  var q = tekst.trim().toLowerCase(), lista = $('drgp-' + l.id);
  if (!lista) return;
  if (q.length < 2) { pokaz(lista, false); return; }
  var w = stan.drogi.filter(function (d) { return d.toLowerCase().indexOf(q) >= 0; }).slice(0, 30);
  lista.innerHTML = w.length ? w.map(function (s) { return '<div data-podpwyb="droga" data-l="' + l.id + '" data-arg="' + esc(s) + '"><span class="nazwa">' + esc(s) + '</span></div>'; }).join('') : '<div class="pusto">Brak elementów na liście</div>';
  pokaz(lista, true);
}
function szukajSubstancja(l) {
  var s = l.subst, q = s.substancja.trim().toLowerCase(), n = s.nazwa.trim().toLowerCase();
  if (q.length < 3) { F.pokazBledy = true; B['L' + l.id + ':subst'] = 'Podanie substancji czynnej jest wymagane do wyszukania'; tost('Podaj co najmniej 3 znaki nazwy substancji czynnej.', 'blad'); return; }
  s.wyniki = stan.leki.filter(function (p) {
    return p._subst.some(function (x) { return x.toLowerCase().indexOf(q) >= 0; }) && (!n || p._szukaj.indexOf(n) >= 0);
  }).sort(function (a, b) { return (F.refundacja ? (b.ref ? 1 : 0) - (a.ref ? 1 : 0) : 0) || porownaj(a._nazwa, b._nazwa); });
  s.strona = 1;
}
function indeksWskazan() {
  if (stan.indeksWskazan) return stan.indeksWskazan;
  var w = [];
  stan.leki.forEach(function (p) {
    if (!p.ref) return;
    p.op.forEach(function (o) {
      if (!o.r) return;
      o.r.poz.forEach(function (z) {
        if (!POZIOMY[z.p] || z.p === '100%') return;
        z.w.forEach(function (x) { w.push({ p: p, o: o, poz: z, w: x, tl: x.t.toLowerCase() }); });
      });
    });
  });
  stan.indeksWskazan = w;
  return w;
}
function szukajWskazanie(l) {
  var s = l.wsk, q = s.opis.trim().toLowerCase(), n = s.nazwa.trim().toLowerCase();
  if (q.length < 3) { tost('Podaj co najmniej 3 znaki opisu wskazania.', 'blad'); return; }
  s.wyniki = indeksWskazan().filter(function (r) { return r.tl.indexOf(q) >= 0 && (!n || r.p._szukaj.indexOf(n) >= 0); })
    .sort(function (a, b) { return porownaj(a.w.t, b.w.t) || porownaj(a.p._nazwa, b.p._nazwa) || porownaj(a.o.o, b.o.o); });
  s.strona = 1;
}

// ------------------------------------------------------------------ zdarzenia
var formEl = $('formularz');
formEl.addEventListener('input', function (e) {
  var t = e.target, k = t.getAttribute('data-k');
  var szukaj = t.getAttribute('data-szukaj');
  if (szukaj) { szukajNazwa(lekPoId(szukaj), t.value); return; }
  if (!k) return;
  if (t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT') return;
  ustaw(k, t.value);
  zaznaczSzybkie(k, t.value);
  var l = /^L(\d+)\./.test(k) ? lekPoId(/^L(\d+)\./.exec(k)[1]) : null;
  var live = t.getAttribute('data-live');
  if (live === 'licz' && l) odswiezWyliczenia(l);
  if (live === 'lop' && l && l.dawk.okresy[0].auto) odswiezWyliczenia(l);
  if (live === 'psych' && l) { l.psych.slownie = dawkaSlownie(l.psych.dawka, l.psych.jedn); var ps = $('psl-' + l.id); if (ps) ps.value = l.psych.slownie; }
  var podp = t.getAttribute('data-podp');
  if (podp === 'subst') podpowiedziSubstancji(l, t.value);
  if (podp === 'droga') podpowiedziDrogi(l, t.value);
  var filtr = t.getAttribute('data-filtr');
  if (filtr) { var tab = $('odpltab-' + filtr); if (tab) tab.innerHTML = renderTabelaOdpl(l); }
});
formEl.addEventListener('change', function (e) {
  var t = e.target, k = t.getAttribute('data-k');
  if (!k || t.getAttribute('data-a')) return;
  if (t.type === 'text' || t.tagName === 'TEXTAREA') return;   // tekst – już zapisany w „input”
  var v = t.type === 'checkbox' ? t.checked : t.value;
  ustaw(k, v);
  var l = /^L(\d+)\./.test(k) ? lekPoId(/^L(\d+)\./.exec(k)[1]) : null;
  var po = t.getAttribute('data-po');
  if (k === 'refundacja') { F.leki.forEach(function (x) { x.odpl = x.g ? domyslnaOdpl(x) : { tryb: 'podstawowa', klucz: '100%|' }; if (!F.refundacja && x.sposob === 'wskazanie') x.sposob = 'nazwa'; }); }
  if (k === 'przewlekle' && !v) F.cykl = { liczba: '', czest: '', wyprz: '' };
  if (k === 'narko.rodzaj' && v === 'POZ') F.narko.tryb = '';
  if (l && po === 'rodzaj') {
    var nowy = nowyLek(); nowy.id = l.id; nowy.numer = l.numer; nowy.dataOd = l.dataOd; nowy.rodzaj = v;
    if (v === 'recepturowy') nowy.rec = nowaReceptura();
    F.leki[F.leki.indexOf(l)] = nowy;
    renderFormularz(); return;
  }
  if (l && czyRecepturowy(l)) poZmianieReceptury(l, k, v);
  if (l && /\.sposob$/.test(k)) { /* zmiana sposobu wyszukiwania czyści wybór (jak w gabinecie) */ l.p = null; l.pid = null; l.g = ''; }
  if (l && po === 'opakowanie') { l.odpl = { tryb: 'podstawowa', klucz: '100%|' }; poWyborzeOpakowania(l); }
  if (l && po === 'trybOdpl') {
    l.odpl.klucz = '100%|';
    if (l.odpl.tryb === 'automatyczne') l.odpl = { tryb: 'automatyczne', klucz: '100%|', icd: '', icd2: '', odp: {}, otw: {}, nr: nowyNumerAnkiety() };
  }
  if (l && po === 'autoIcd') l.odpl.icd2 = '';
  if (l && po === 'psych' && v) { l.dawk = nowyDawk(); l.psych = { dawka: '', jedn: '', slownie: '' }; }
  if (l && po === 'trybDawk') { var tr = l.dawk.tryb; l.dawk = nowyDawk(); l.dawk.tryb = tr; l.liczbaOp = ''; }
  if (l && po === 'trybOkresu') { var ok = l.dawk.okresy[0]; ok.dni = ''; ok.od = ''; ok.do = ''; ok.auto = false; ok.przerwa = false; l.dawk.okresy.forEach(function (x) { x.tryb = ok.tryb; x.dni = ''; x.od = ''; x.do = ''; }); }
  if (l && po === 'typDawk') { var t0 = l.dawk.okresy[0].typ; l.dawk.okresy.forEach(function (x) { x.typ = t0; x.dawka = ''; x.czest = ''; x.coIleGodzin = ''; x.coIleDni = ''; x.razyMies = ''; x.coIleMies = ''; x.pory = {}; x.warunki = []; }); l.dawk.okresy[0].auto = false; }
  if (l && po === 'auto') { if (!v) { /* pole dni wraca z ostatnią wartością */ } }
  if (l && po === 'psychSlownie') l.psych.slownie = dawkaSlownie(l.psych.dawka, l.psych.jedn);
  if (l && po === 'naStronie') { var r = /\.(subst|wsk)\.naStronie$/.exec(k); if (r) { l[r[1]].naStronie = Number(v); l[r[1]].strona = 1; } }
  if (l) odswiezWyliczenia(l);
  renderFormularz();
});
formEl.addEventListener('toggle', function (e) {
  var d = e.target;
  if (!d.getAttribute || !d.getAttribute('data-otw-l')) return;
  var l = lekPoId(d.getAttribute('data-otw-l'));
  if (l && l.odpl) { if (!l.odpl.otw) l.odpl.otw = {}; l.odpl.otw[d.getAttribute('data-otw-k')] = d.open; }
}, true);
formEl.addEventListener('mousedown', function (e) {
  var d = e.target.closest('[data-wybierz]');
  if (d) {
    e.preventDefault();
    var l = lekPoId(d.getAttribute('data-wybierz'));
    wybierzProdukt(l, l._wyniki[Number(d.getAttribute('data-i'))]);
    renderFormularz();
    return;
  }
  var pw = e.target.closest('[data-podpwyb]');
  if (pw) {
    e.preventDefault();
    var l2 = lekPoId(pw.getAttribute('data-l'));
    if (pw.getAttribute('data-podpwyb') === 'subst') l2.subst.substancja = pw.getAttribute('data-arg');
    else l2.droga = pw.getAttribute('data-arg');
    renderFormularz();
  }
});
/** Strzałka w górę/w dół: dawka ±1 (nie mniej niż 0), część ułamkowa zostaje. */
function zmienOKrok(v, d) {
  var n = liczba(v);
  if (isNaN(n)) n = 0;
  return fmtLiczba(Math.max(0, Math.round((n + d) * 100) / 100));
}
formEl.addEventListener('keydown', function (e) {
  var t = e.target;
  if (t.getAttribute && t.getAttribute('data-krok') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    var kk = t.getAttribute('data-k');
    t.value = zmienOKrok(t.value, e.key === 'ArrowUp' ? 1 : -1);
    ustaw(kk, t.value);
    odswiezWyliczenia(lekPoId(/^L(\d+)\./.exec(kk)[1]));
    return;
  }
  var id = t.getAttribute && t.getAttribute('data-szukaj');
  if (!id) return;
  var l = lekPoId(id), lista = $('pod-' + id);
  if (!lista || lista.classList.contains('ukryte') || !l._wyniki) return;
  if (e.key === 'ArrowDown') { l._akt = Math.min(l._akt + 1, l._wyniki.length - 1); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { l._akt = Math.max(l._akt - 1, 0); e.preventDefault(); }
  else if (e.key === 'Enter' && l._akt >= 0) { e.preventDefault(); wybierzProdukt(l, l._wyniki[l._akt]); renderFormularz(); return; }
  else if (e.key === 'Escape') { pokaz(lista, false); return; }
  else return;
  Array.prototype.forEach.call(lista.children, function (d, i) { d.classList.toggle('akt', i === l._akt); if (i === l._akt) d.scrollIntoView({ block: 'nearest' }); });
});
document.addEventListener('click', function (e) {
  if (biezacy !== 'nowa' || !F) return;
  var sciezka = e.composedPath ? e.composedPath() : [];
  var w = function (cls) { return sciezka.some(function (n) { return n.classList && n.classList.contains(cls); }); };
  if (!w('combo') && !w('z-podpowiedziami')) Array.prototype.forEach.call(document.querySelectorAll('#formularz .lista-podpowiedzi'), function (x) { x.classList.add('ukryte'); });
  if (!w('combo-op') && F.leki.some(function (l) { return l.opOtw; })) { F.leki.forEach(function (l) { l.opOtw = false; }); renderFormularz(); }
  if (!w('multi')) {
    var zmiana = F.uprOtw || F.leki.some(function (l) { return l.uszczOtw; });
    if (zmiana) { F.uprOtw = false; F.leki.forEach(function (l) { l.uszczOtw = false; }); renderFormularz(); }
  }
});
formEl.addEventListener('click', function (e) {
  var a = e.target.closest('[data-a]');
  if (!a) return;
  var akcja = a.getAttribute('data-a'), l = a.getAttribute('data-l') ? lekPoId(a.getAttribute('data-l')) : null, arg = a.getAttribute('data-arg'), k = a.getAttribute('data-k');
  if (a.tagName === 'A') e.preventDefault();
  var przerysuj = true;
  switch (akcja) {
    case 'ustaw':
      ustaw(k, String(arg));
      var lk = /^L(\d+)\./.test(k) ? lekPoId(/^L(\d+)\./.exec(k)[1]) : null;
      if (lk) odswiezWyliczenia(lk);
      break;
    case 'ustawLop': { var ll = lekPoId(/^L(\d+)\./.exec(k)[1]); ll.liczbaOp = String(arg).replace('.', ','); if (ll.dawk.okresy[0].auto) odswiezWyliczenia(ll); break; }
    case 'krok': { var lkr = lekPoId(/^L(\d+)\./.exec(k)[1]); ustaw(k, zmienOKrok(wez(k), Number(arg))); odswiezWyliczenia(lkr); break; }
    case 'ulamek': { var lu = lekPoId(/^L(\d+)\./.exec(k)[1]); var nv = Math.round(((liczba(wez(k)) || 0) + Number(arg)) * 100) / 100; ustaw(k, fmtLiczba(nv)); odswiezWyliczenia(lu); break; }
    case 'przelaczUpr': if (e.target.closest('button')) return; F.uprOtw = !F.uprOtw; break;
    case 'usunUpr': F.upr = F.upr.filter(function (x) { return x !== arg; }); poZmianieUprawnien(); break;
    case 'uprKod': F.upr = a.checked ? F.upr.concat([arg]) : F.upr.filter(function (x) { return x !== arg; }); poZmianieUprawnien(); break;
    case 'dodajLek': F.leki.push(nowyLek()); break;
    case 'usunLek': F.leki = F.leki.filter(function (x) { return x !== l; }); break;
    case 'kopiuj':
      przerysuj = false;
      try { navigator.clipboard.writeText(l.numer).then(function () { tost('Skopiowano numer recepty ' + l.numer, 'sukces'); }, function () { tost('Wystąpił błąd podczas kopiowania numeru recepty ' + l.numer, 'blad'); }); }
      catch (er) { tost('Wystąpił błąd podczas kopiowania numeru recepty ' + l.numer, 'blad'); }
      break;
    case 'wyczyscLek': l.p = null; l.pid = null; l.g = ''; l.dawk = nowyDawk(); l.liczbaOp = ''; l.opcje.psych = false; break;
    case 'ulotka':
      przerysuj = false;
      if (window.SymulatorBridge) window.SymulatorBridge.openChplViewer(l.p.chpl); else window.open(l.p.chpl, '_blank', 'noopener');
      break;
    case 'substWyczysc': l.subst = { substancja: '', nazwa: '', wyniki: null, strona: 1, naStronie: 5 }; l.p = null; l.g = ''; break;
    case 'substSzukaj': szukajSubstancja(l); break;
    case 'substWybierz': wybierzProdukt(l, znajdzProdukt(arg)); break;
    case 'wskWyczysc': l.wsk = { opis: '', nazwa: '', wyniki: null, strona: 1, naStronie: 5 }; l.p = null; l.g = ''; break;
    case 'wskSzukaj': szukajWskazanie(l); break;
    case 'wskWybierz': {
      var r = l.wsk.wyniki[Number(arg)];
      wybierzProdukt(l, r.p, r.o.g);
      l.odpl = { tryb: 'wskazanie', klucz: r.poz.p + '|' + r.w.t };
      break;
    }
    case 'strona': l[k].strona = Number(arg); break;
    case 'autoOdp': {
      var ra = wierszeAutomatyczne(l)[Number(a.getAttribute('data-i'))];
      if (!l.odpl.odp) l.odpl.odp = {};
      (l.odpl.odp[ra.klucz] = l.odpl.odp[ra.klucz] || {})[a.getAttribute('data-q')] = a.getAttribute('data-v');
      przerysuj = false;
      var ca = $('odpl-' + l.id); if (ca) ca.innerHTML = renderOdplatnosc(l);
      break;
    }
    case 'wybierzOdpl':
      l.odpl.klucz = arg;
      przerysuj = false;
      var cel = $('odpl-' + l.id); if (cel) cel.innerHTML = renderOdplatnosc(l);
      break;
    case 'zakladka': if (e.target.closest('button')) return; l.dawk.aktywny = Number(arg); break;
    case 'dodajOkres': {
      var d = l.dawk; d.okresy.push(nowyOkres(d.okresy[0])); d.aktywny = d.okresy.length - 1; d.okresy[0].auto = false; break;
    }
    case 'usunOkres': l.dawk.okresy.splice(Number(arg), 1); l.dawk.aktywny = Math.max(0, Number(arg) - 1); odswiezWyliczenia(l); break;
    case 'dodajWarunek': l.dawk.okresy[Number(arg)].warunki.push({ opis: '', dawka: '', czest: 'Raz dziennie' }); l.dawk.okresy[0].auto = false; break;
    case 'usunWarunek': l.dawk.okresy[l.dawk.aktywny].warunki.splice(Number(arg), 1); odswiezWyliczenia(l); break;
    case 'przelaczOp': if (e.target.closest('[data-a=wybierzOp]')) return; F.leki.forEach(function (x) { if (x !== l) x.opOtw = false; }); l.opOtw = !l.opOtw; break;
    case 'wybierzOp': l.opOtw = false; if (l.g !== arg) { l.g = arg; l.odpl = { tryb: 'podstawowa', klucz: '100%|' }; poWyborzeOpakowania(l); } break;
    case 'przelaczUszcz': if (e.target.closest('button')) return; l.uszczOtw = !l.uszczOtw; break;
    case 'usunUszcz': l.uszcz = l.uszcz.filter(function (x) { return x !== arg; }); break;
    case 'uszczKod': l.uszcz = a.checked ? l.uszcz.concat([arg]) : l.uszcz.filter(function (x) { return x !== arg; }); break;
    case 'doListy': przerysuj = false; idz('lista'); return;
    case 'wystaw': przerysuj = false; wyslijFormularz(); return;
    default: return;
  }
  if (l) odswiezWyliczenia(l);
  if (przerysuj) renderFormularz();
});

/** Zmiana uprawnień dodatkowych: zaznaczenie odpłatności wraca na 100% (jak w gabinecie); S/DZ/C na razie nie zmieniają cen. */
function poZmianieUprawnien() {
  F.leki.forEach(function (l) { l.odpl.klucz = '100%|'; });
  if (F.upr.length > 3) F.pokazBledyUpr = true;
}

// ------------------------------------------------------------------ wystawienie
function wyslijFormularz() {
  F.pokazBledy = true;
  var b = walidacja();
  renderFormularz();
  var klucze = Object.keys(b);
  if (klucze.length) {
    tost('Nie udało się wystawić recepty – uzupełnij lub popraw zaznaczone pola.', 'blad');
    var pierwsze = $('formularz').querySelector('.pole.blad, .blad-tekst');
    if (pierwsze) pierwsze.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  var ostrz = F.leki.map(function (l) { return { l: l, o: ostrzezeniaReceptury(l) }; }).filter(function (x) { return x.o.length; });
  if (ostrz.length) {
    zapytaj('Ostrzeżenie:', '<p>Zarejestrowano ostrzeżenia weryfikacji recept: ' + ostrz.map(function (x) { return esc(x.l.numer); }).join(', ') + ':</p><ul>' +
      ostrz[0].o.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul><p>Czy zignorować i utworzyć?</p>', 'Tak', 'Nie').then(function (tak) { if (tak) utworz(); });
  } else utworz();
}
function utworz() {
  wczytywanie('Weryfikacja pakietu recept…');
  setTimeout(function () {
    wczytywanie('');
    if (F.edycja) zaktualizujPakiet(F); else wystawRecepty(F);
    F = null;
    idz('lista');
    tost('Weryfikacja pakietu recept zakończona sukcesem.', 'sukces');
  }, 700);
}
