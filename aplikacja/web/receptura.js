/*
 * Symulator e-recepty – lek recepturowy (część formularza „Wystaw nową receptę” / „Edytuj receptę”).
 * Odwzorowanie gabinetu: kategoria dostępności, składniki (słownik surowców + gotowe leki, „Wpisz ręcznie”),
 * skróty QS/A/AA/AD, psychotropy per składnik, postać M.f. z ilością dawek, ilość opakowań, dawkowanie uproszczone,
 * poziom odpłatności (bez cen), Cito, 365 dni, uwagi.
 */
'use strict';
/* global F, stan, $, esc, pokaz, liczba, fmtLiczba, pole, wym, info, sel, selCzest, chk, licznikPole, lekPoId, renderFormularz,
   dawkaSlownie, CZEST_UPROSZCZONE, JEDN_PSYCH, formEl */

var KATEGORIE_REC = ['Rp', 'Rpz', 'Rpw'];
var JEDN_SKLADNIKA = ['mg', 'µg', 'j.m.', 'Gtt.', 'g', 'ml'];
var SKROTY = ['QS', 'A', 'AA', 'AD'];
var POSTACIE_MF = ['Guttae rhinologicae', 'Inf.', 'Cremor', 'Pil.', 'Emulsio', 'Sol.', 'Gelatina adhesiva', 'Collyr.', 'Tab.', 'Ext.', 'Styli vag.',
  'Pasta', 'Guttae ophthalmicae', 'Mac.', 'Pulv.', 'Ung.', 'Mixt.', 'Glob.vag.', 'Supp. anal.', 'Gutt.', 'Lin.', 'Dect.', 'Spec.',
  'Guttae otologicae', 'Susp.', 'Caps.', 'Guttae gargarismae'];
var POSTACIE_Z_DAWKAMI = ['Pulv.', 'Pil.', 'Supp. anal.', 'Glob.vag.', 'Styli vag.'];
var SKROTY_DAWEK = ['d.t.d', 'div. in part. aeq.'];
var TIP_REC = {
  skrot: 'Skróty „aa”, „ad” i „a” nie łączą się z q.s.',
  iloscOp: 'Dla poszczególnych postaci leku recepturowego jedno opakowanie (zwane również ryczałtem) przyjmuje następujące wartości:\n' +
    'proszki dzielone – do 20 sztuk\nproszki niedzielone (proste i złożone) – do 80 gramów\nczopki, globulki oraz pręciki – do 12 sztuk\n' +
    'roztwory, mikstury, zawiesiny oraz emulsje do użytku wewnętrznego – do 250 gramów\n' +
    'płynne leki do stosowania zewnętrznego (jeżeli zawierają spirytus, ilość spirytusu w przeliczeniu na spirytus 95% nie może przekroczyć 100 gramów) – do 500 gramów\n' +
    'maści, kremy, mazidła, pasty oraz żele – do 100 gramów\nkrople do użytku wewnętrznego i zewnętrznego – do 40 gramów\nmieszanki ziołowe – do 100 gramów\n' +
    'pigułki – do 30 sztuk\nkleiki – do 500 gramów\nkrople do oczu, uszu i nosa oraz maści do oczu, uszu i nosa sporządzane w warunkach aseptycznych – do 10 gramów',
  psychDawka: 'Należy podać liczbową wartość całkowitą lub dziesiętną.',
  dawkowanie: 'Jedna z sekcji: "Dawkowanie" lub "Opis słowny dawkowania" jest wymagana. Jeśli wymagane są bardziej szczegółowe wytyczne, można uzupełnić obie sekcje.',
  opis: 'Wypełnienie tego pola jest obowiązkowe, jeśli sposób dawkowania nie został podany w polach powyżej. Dodatkowo, jeśli pola w sekcji "Dawkowanie" zostały uzupełnione, ale chciałbyś zawrzeć dodatkowe zalecenia dla pacjenta, należy umieścić je w tym polu.'
};
var licznikSkladnikow = 0;

function nowySkladnik() {
  return { id: ++licznikSkladnikow, nazwa: '', lac: '', zeSlownika: false, reczny: false, skroty: [], skrOtw: false, ilosc: '', jedn: '',
    psych: false, pDawka: '', pJedn: '', pSlownie: '', przekr: false };
}
function nowaReceptura() {
  return { kat: '', skladniki: [nowySkladnik()], postac: '', skrotDawek: '', iloscDawek: '', iloscOp: '', dawka: '', czest: '', coIleGodzin: '',
    opis: '', odpl: F && F.refundacja ? 'R' : '100%', cito: false, d365: false, uwagi: '' };
}
function czyRecepturowy(l) { return l.rodzaj === 'recepturowy' && !!l.rec; }
function recPsych(l) { return czyRecepturowy(l) && l.rec.skladniki.some(function (s) { return s.psych; }); }
/** Ilość i jednostka składnika są wymagane, chyba że ma QS albo któryś następny składnik ma AA (jak w gabinecie). */
function iloscWymagana(rec, i) {
  var s = rec.skladniki[i];
  if (s.skroty.indexOf('QS') >= 0) return false;
  for (var j = i + 1; j < rec.skladniki.length; j++) if (rec.skladniki[j].skroty.indexOf('AA') >= 0) return false;
  return true;
}

// ------------------------------------------------------------------ słownik składników
/** Surowce (symulator_surowce.json) + gotowe leki jako „substancje (Nazwa handlowa)”, jak w podpowiedziach gabinetu. */
function slownikSkladnikow() {
  if (stan.skladniki) return stan.skladniki;
  var widziane = {}, sur = [], got = [];
  (stan.surowce || []).forEach(function (s) { var k = s.n.toLowerCase(); if (!widziane[k]) { widziane[k] = 1; sur.push({ n: s.n, l: s.l, _s: k }); } });
  (stan.leki || []).forEach(function (p) {
    if (!p.s || !p.n) return;
    var n = p.s + ' (' + p.n + ')', k = n.toLowerCase();
    if (!widziane[k]) { widziane[k] = 1; got.push({ n: n, l: p.s, _s: k }); }
  });
  var por = function (a, b) { return a._s < b._s ? -1 : a._s > b._s ? 1 : 0; };
  stan.skladniki = sur.sort(por).concat(got.sort(por));
  return stan.skladniki;
}
function podpowiedziSkladnika(l, i, tekst) {
  var lista = $('rsp-' + l.id + '-' + i);
  if (!lista) return;
  var q = tekst.trim().toLowerCase();
  if (q.length < 2) { pokaz(lista, false); return; }
  var w = slownikSkladnikow().filter(function (s) { return s._s.indexOf(q) >= 0; }).slice(0, 60);
  lista.innerHTML = w.length ? w.map(function (s) {
    return '<div data-rwyb="' + l.id + '" data-i="' + i + '" data-n="' + esc(s.n) + '" data-lac="' + esc(s.l) + '"><span class="nazwa">' + esc(s.n) + '</span></div>';
  }).join('') : '<div class="pusto">Brak elementów na liście<br><small>Spróbuj zmienić kryteria wyszukiwania</small></div>';
  pokaz(lista, true);
}
function czyZeSlownika(s) {
  if (s.reczny) return false;
  var k = s.nazwa.trim().toLowerCase();
  return slownikSkladnikow().some(function (x) { return x._s === k; });
}

// ------------------------------------------------------------------ rysowanie
function renderReceptura(l, B) {
  var r = l.rec, L = 'L' + l.id + '.rec.', P = 'L' + l.id + ':r:';
  var h = '<div class="sekcja"><h3 class="podtytul">Lek recepturowy</h3>' +
    pole(P + 'kat', wym('Kategoria dostępności'), sel(L + 'kat', r.kat, KATEGORIE_REC), 'max-width:380px');
  r.skladniki.forEach(function (s, i) {
    var K = L + 'skladniki.' + i + '.', Q = P + 's' + i + ':', wymIl = iloscWymagana(r, i);
    var niekompletny = F.pokazBledy && Object.keys(B).some(function (k) { return k.indexOf(Q) === 0; });
    h += '<div class="skladnik"><div class="lek-naglowek" style="font-size:18px"><span class="strz">⌃</span> Składnik ' + (i + 1) +
      (niekompletny ? ' <span class="wykrzyknik" title="Składnik niekompletny">!</span>' : '') +
      (r.skladniki.length > 1 ? '<button class="usun" type="button" data-ra="usunSkladnik" data-l="' + l.id + '" data-i="' + i + '" title="Usuń składnik">🗑</button>' : '') + '</div>';
    h += '<div class="wiersz-pol" style="align-items:flex-start">' +
      pole(Q + 'nazwa', wym('Składnik'), s.reczny
        ? '<input type="text" data-k="' + K + 'nazwa" value="' + esc(s.nazwa) + '">'
        : '<div class="z-podpowiedziami"><input type="text" id="rsk-' + l.id + '-' + i + '" data-k="' + K + 'nazwa" data-rpodp="' + l.id + '" data-i="' + i + '" value="' + esc(s.nazwa) + '" placeholder="Wpisz min. 2 znaki" autocomplete="off">' +
          '<div class="lista-podpowiedzi ukryte" id="rsp-' + l.id + '-' + i + '"></div></div>', 'flex:1 1 520px') +
      '<div style="padding-top:30px">' + chk(K + 'reczny', s.reczny, 'Wpisz ręcznie', ' data-po="rec"') + '</div></div>';
    h += '<div class="wiersz-pol">' +
      pole(Q + 'skroty', 'Skrót dotyczący ilości ' + info(TIP_REC.skrot), renderSkroty(l, i)) +
      pole(Q + 'ilosc', wymIl ? wym('Ilość') : 'Ilość', licznikPole(K + 'ilosc', s.ilosc)) +
      pole(Q + 'jedn', wymIl ? wym('Jednostka') : 'Jednostka', sel(K + 'jedn', s.jedn, JEDN_SKLADNIKA)) + '</div>';
    if (s.psych) {
      h += '<div class="wiersz-pol">' +
        pole(Q + 'pDawka', wym('Łączna dawka substancji czynnej (liczbowo)') + ' ' + info(TIP_REC.psychDawka), licznikPole(K + 'pDawka', s.pDawka, ' data-live="psychRec"')) +
        pole(Q + 'pJedn', wym('Jednostka'), sel(K + 'pJedn', s.pJedn, JEDN_PSYCH, null, ' data-po="rec"'), 'flex:0 1 160px') +
        pole(Q + 'pSlownie', wym('Łączna dawka substancji czynnej (słownie)'), '<input type="text" id="rps-' + l.id + '-' + i + '" data-k="' + K + 'pSlownie" value="' + esc(s.pSlownie) + '">', 'flex:2 1 320px') + '</div>';
    }
    h += chk(K + 'psych', s.psych, 'Substancje odurzające i psychotropowe', ' data-po="rec"') + chk(K + 'przekr', s.przekr, '(!) przekroczona dawka substancji') + '</div>';
  });
  h += '<div style="margin:12px 0 18px"><button class="btn pelny" type="button" data-ra="dodajSkladnik" data-l="' + l.id + '">Dodaj kolejny składnik</button></div>';
  var zDawkami = POSTACIE_Z_DAWKAMI.indexOf(r.postac) >= 0;
  h += '<div class="wiersz-pol">' + pole(P + 'postac', wym('Postać leku. M.f.'), sel(L + 'postac', r.postac, POSTACIE_MF, null, ' data-po="rec"')) +
    pole(P + 'iloscOp', 'Ilość opakowań ' + info(TIP_REC.iloscOp), '<input type="text" inputmode="numeric" data-k="' + L + 'iloscOp" data-calkowita="1" value="' + esc(r.iloscOp) + '">') +
    (zDawkami ? pole(P + 'skrotDawek', wym('Skrót dotyczący ilości dawek'), sel(L + 'skrotDawek', r.skrotDawek, SKROTY_DAWEK)) : '') + '</div>';
  if (zDawkami) h += pole(P + 'iloscDawek', wym('Ilość dawek'), '<input type="text" data-k="' + L + 'iloscDawek" value="' + esc(r.iloscDawek) + '">', 'max-width:380px');
  var godz = r.czest === 'Co x godzin';
  h += '<div class="etykieta-pola" style="margin-top:10px;font-size:17px">Dawkowanie ' + info(TIP_REC.dawkowanie) + '</div><div class="wiersz-pol">' +
    pole(P + 'dawka', godz ? wym('Jednorazowa dawka leku') : 'Jednorazowa dawka leku', '<div class="dawka-wiersz"><div class="spin">' + licznikPole(L + 'dawka', r.dawka, ' data-krok="1"') +
      '<span class="strzalki"><button type="button" tabindex="-1" data-a="krok" data-k="' + L + 'dawka" data-arg="1" title="Zwiększ">▲</button>' +
      '<button type="button" tabindex="-1" data-a="krok" data-k="' + L + 'dawka" data-arg="-1" title="Zmniejsz">▼</button></span></div></div>') +
    pole(P + 'czest', 'Częstotliwość<span style="color:var(--blad)">**</span>', selCzest(L + 'czest', r.czest, CZEST_UPROSZCZONE, ' data-po="rec"')) + '</div>';
  if (godz) h += pole(P + 'coIleGodzin', wym('Co ile godzin'), licznikPole(L + 'coIleGodzin', r.coIleGodzin), 'max-width:380px');
  h += pole(P + 'opis', 'Opis słowny dawkowania<span style="color:var(--blad)">**</span> ' + info(TIP_REC.opis), '<textarea data-k="' + L + 'opis">' + esc(r.opis) + '</textarea>');
  h += pole(P + 'odpl', wym('Poziom odpłatności'), sel(L + 'odpl', r.odpl, F.refundacja ? [['100%', '100% (pełnopłatne)'], ['R', 'R (ryczałt)']] : [['100%', '100% (pełnopłatne)']]), 'max-width:380px');
  h += chk(L + 'cito', r.cito, 'Cito') + chk(L + 'd365', r.d365, 'e-recepta do realizacji na 365 dni');
  h += '<div class="pole"><label class="etykieta-pola">Informacje dodatkowe/uwagi dla osoby wydającej lek</label><textarea data-k="' + L + 'uwagi" placeholder="Informacje dodatkowe/uwagi dla osoby wydającej lek">' + esc(r.uwagi) + '</textarea></div>';
  return h + '</div>';
}
function renderSkroty(l, i) {
  var s = l.rec.skladniki[i];
  var chipy = s.skroty.map(function (k) { return '<span class="chip">' + k + '<button type="button" data-ra="usunSkrot" data-l="' + l.id + '" data-i="' + i + '" data-arg="' + k + '">×</button></span>'; }).join('');
  var h = '<div class="multi"><div class="multi-pole" data-ra="przelaczSkroty" data-l="' + l.id + '" data-i="' + i + '">' + (chipy || '<span class="placeholder">Wybierz z listy</span>') +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 9l6 6 6-6"/></svg></div>';
  if (s.skrOtw) h += '<div class="multi-lista">' + SKROTY.map(function (k) {
    return '<label class="check"><input type="checkbox" data-ra="skrot" data-l="' + l.id + '" data-i="' + i + '" data-arg="' + k + '"' + (s.skroty.indexOf(k) >= 0 ? ' checked' : '') + '> ' + k + '</label>';
  }).join('') + '</div>';
  return h + '</div>';
}
/** Zasady skrótów jak w gabinecie: QS i A wykluczają pozostałe; jedyne połączenie to AA + AD. */
function przelaczSkrot(s, k, wlacz) {
  if (!wlacz) { s.skroty = s.skroty.filter(function (x) { return x !== k; }); return; }
  var para = (k === 'AA' && s.skroty.join() === 'AD') || (k === 'AD' && s.skroty.join() === 'AA');
  s.skroty = para ? ['AA', 'AD'] : [k];
}

// ------------------------------------------------------------------ walidacja
function walidujRecepture(l, blad) {
  var r = l.rec, P = 'L' + l.id + ':r:', WYM = 'To pole jest wymagane';
  if (!r.kat) blad(P + 'kat', WYM);
  r.skladniki.forEach(function (s, i) {
    var Q = P + 's' + i + ':';
    if (!String(s.nazwa || '').trim()) blad(Q + 'nazwa', WYM);
    if (iloscWymagana(r, i)) {
      if (!(liczba(s.ilosc) > 0)) blad(Q + 'ilosc', WYM);
      if (!s.jedn) blad(Q + 'jedn', WYM);
    }
    if (s.psych) {
      if (s.pDawka === '' || !(liczba(s.pDawka) >= 0)) blad(Q + 'pDawka', WYM);
      if (!s.pJedn) blad(Q + 'pJedn', WYM);
      if (!String(s.pSlownie || '').trim()) blad(Q + 'pSlownie', WYM);
    }
  });
  if (!r.postac) blad(P + 'postac', WYM);
  if (POSTACIE_Z_DAWKAMI.indexOf(r.postac) >= 0) {
    if (!r.skrotDawek) blad(P + 'skrotDawek', WYM);
    if (!String(r.iloscDawek || '').trim()) blad(P + 'iloscDawek', WYM);
  }
  if (r.iloscOp !== '' && Number(r.iloscOp) > 10) blad(P + 'iloscOp', 'Wartość nie powinna przekraczać 10');
  var godz = r.czest === 'Co x godzin';
  if (godz && !(liczba(r.coIleGodzin) > 0)) blad(P + 'coIleGodzin', WYM);
  if (godz && !(liczba(r.dawka) > 0)) blad(P + 'dawka', WYM);
  var maDawk = liczba(r.dawka) > 0 && r.czest && (!godz || liczba(r.coIleGodzin) > 0);
  if (!maDawk && !String(r.opis || '').trim()) {
    blad(P + 'czest', 'Należy uzupełnić dawkę wraz z częstotliwością lub opis słowny');
    blad(P + 'opis', 'Należy uzupełnić dawkę wraz z częstotliwością lub opis słowny');
  }
  if (!r.odpl) blad(P + 'odpl', WYM);
}
/** Ostrzeżenia weryfikacji (nie blokują): składnik spoza słownika surowców. */
function ostrzezeniaReceptury(l) {
  if (!czyRecepturowy(l)) return [];
  return l.rec.skladniki.some(function (s) { return !czyZeSlownika(s); }) ? ['Podany surowiec nie istnieje w rejestrze surowców farmaceutycznych.'] : [];
}

// ------------------------------------------------------------------ zdarzenia (tylko elementy receptury)
/** Wywoływane z obsługi „change” formularza po zapisaniu wartości. */
function poZmianieReceptury(l, k, v) {
  var m = /\.skladniki\.(\d+)\.(\w+)$/.exec(k), s = m ? l.rec.skladniki[Number(m[1])] : null;
  if (s && m[2] === 'reczny') { s.nazwa = ''; s.lac = ''; s.zeSlownika = false; }
  if (s && m[2] === 'psych' && !v) { s.pDawka = ''; s.pJedn = ''; s.pSlownie = ''; }
  if (s && m[2] === 'pJedn') s.pSlownie = dawkaSlownie(s.pDawka, s.pJedn);
  if (/\.rec\.postac$/.test(k) && POSTACIE_Z_DAWKAMI.indexOf(v) < 0) { l.rec.skrotDawek = ''; l.rec.iloscDawek = ''; }
  if (/\.rec\.czest$/.test(k) && v !== 'Co x godzin') l.rec.coIleGodzin = '';
}
formEl.addEventListener('input', function (e) {
  var t = e.target;
  if (t.getAttribute('data-calkowita')) {      // ilość opakowań: tylko cyfry (jak w gabinecie przecinek jest pomijany)
    var c = t.value.replace(/\D/g, ''); if (c !== t.value) t.value = c;
    var lc = lekPoId(/^L(\d+)\./.exec(t.getAttribute('data-k'))[1]); lc.rec.iloscOp = c;
    return;
  }
  var id = t.getAttribute('data-rpodp');
  if (id) {
    var l = lekPoId(id), i = Number(t.getAttribute('data-i')), s = l.rec.skladniki[i];
    s.lac = ''; s.zeSlownika = false;
    podpowiedziSkladnika(l, i, t.value);
    return;
  }
  if (t.getAttribute('data-live') === 'psychRec') {
    var m = /^L(\d+)\.rec\.skladniki\.(\d+)\./.exec(t.getAttribute('data-k'));
    var l2 = lekPoId(m[1]), s2 = l2.rec.skladniki[Number(m[2])];
    s2.pSlownie = dawkaSlownie(s2.pDawka, s2.pJedn);
    var ps = $('rps-' + m[1] + '-' + m[2]); if (ps) ps.value = s2.pSlownie;
  }
});
formEl.addEventListener('mousedown', function (e) {
  var d = e.target.closest('[data-rwyb]');
  if (!d) return;
  e.preventDefault();
  var l = lekPoId(d.getAttribute('data-rwyb')), s = l.rec.skladniki[Number(d.getAttribute('data-i'))];
  s.nazwa = d.getAttribute('data-n'); s.lac = d.getAttribute('data-lac'); s.zeSlownika = true;
  renderFormularz();
});
formEl.addEventListener('click', function (e) {
  var a = e.target.closest('[data-ra]');
  if (!a) return;
  var l = lekPoId(a.getAttribute('data-l')), i = Number(a.getAttribute('data-i')), arg = a.getAttribute('data-arg');
  switch (a.getAttribute('data-ra')) {
    case 'dodajSkladnik': l.rec.skladniki.push(nowySkladnik()); break;
    case 'usunSkladnik': l.rec.skladniki.splice(i, 1); break;
    case 'przelaczSkroty':
      if (e.target.closest('button')) return;
      l.rec.skladniki.forEach(function (s, j) { s.skrOtw = j === i ? !s.skrOtw : false; });
      break;
    case 'skrot': przelaczSkrot(l.rec.skladniki[i], arg, a.checked); break;
    case 'usunSkrot': przelaczSkrot(l.rec.skladniki[i], arg, false); break;
    default: return;
  }
  renderFormularz();
});
document.addEventListener('click', function (e) {
  if (!F || typeof biezacy === 'undefined' || biezacy !== 'nowa') return;
  var sciezka = e.composedPath ? e.composedPath() : [];
  if (sciezka.some(function (n) { return n.classList && n.classList.contains('multi'); })) return;
  var otwarte = F.leki.some(function (l) { return czyRecepturowy(l) && l.rec.skladniki.some(function (s) { return s.skrOtw; }); });
  if (otwarte) { F.leki.forEach(function (l) { if (czyRecepturowy(l)) l.rec.skladniki.forEach(function (s) { s.skrOtw = false; }); }); renderFormularz(); }
});
