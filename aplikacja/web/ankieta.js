/*
 * Symulator e-recepty – odpłatność „Automatyczne”: rozpoznanie ICD-10 + ankieta refundacyjna.
 * Dane: symulator_ankiety.json (narzedzia/ankiety_wskazan.py) i symulator_icd10.json (słownik CeZ).
 * Każde wskazanie refundacyjne ma rozpoznanie (kody ICD-10 choroby pacjenta), warunki automatyczne (wiek z PESEL, płeć)
 * i pytania TAK/NIE z dodatkowych wymogów obwieszczenia lub ChPL; pytania z wyliczeń tworzą grupy „co najmniej N”
 * albo „żadne” (wyłączenia). Wynik – najkorzystniejszy dla pacjenta poziom spośród spełnionych wskazań, inaczej 100%.
 */
'use strict';
/* global F, B, stan, $, esc, opakowanie, wiekPacjenta, POZIOMY, zl, peselInfo, dzisISO */

// ------------------------------------------------------------------ słownik ICD-10 i ankiety
function przygotujIcd(dane) {
  var m = {}, dzieci = {};
  ((dane && dane.kody) || []).forEach(function (k) {
    m[k.k] = k;
    if (k.t === 'p') (dzieci[k.r] = dzieci[k.r] || []).push(k.k);
  });
  stan.icd = m;
  stan.icdDzieci = dzieci;
  stan.icdKategorie = Object.keys(m).filter(function (k) { return m[k].t === 'k'; }).sort();
}
function nazwaIcd(k) {
  var x = stan.icd && stan.icd[k];
  if (x) return x.n;
  return k.indexOf('-') > 0 ? 'grupa rozpoznań' : '';
}
/** Ankieta wskazania (po pierwotnej treści z bazy) albo – dla fragmentów ChPL – rozpoznanie z kontekstu produktu. */
function ankietaWskazania(p, w) {
  var A = stan.ankiety;
  if (!A || !w) return null;
  var t = w.t0 || w.t;
  if (A.t && A.t[t]) return A.t[t];
  var pk = A.p && p && A.p[String(p.id)];
  if (pk && pk[t]) return { r: pk[t], c: [], a: [null, null, ''], q: [], g: {}, kontekst: true };
  return null;
}
/** Zakres „E10-E14” → kategorie zakresu; kod pojedynczy bez zmian. */
function rozwinKod(k) {
  if (k.indexOf('-') < 0) return [k];
  var a = k.split('-'), od = a[0].slice(0, 3), dO = a[1].slice(0, 3);
  return (stan.icdKategorie || []).filter(function (x) { return x >= od && x <= dO; });
}
/** Czy kod ze wskazania obejmuje rozpoznanie pacjenta (kategoria obejmuje swoje podkategorie, zakres – swoje kategorie). */
function obejmuje(kodWsk, kod) {
  var k3 = kod.slice(0, 3);
  if (kodWsk.indexOf('-') > 0) { var a = kodWsk.split('-'); return k3 >= a[0].slice(0, 3) && k3 <= a[1].slice(0, 3); }
  if (kodWsk.length === 3) return k3 === kodWsk;
  return kod === kodWsk;
}

// ------------------------------------------------------------------ wiersze, opcje ICD, ocena
/** Wskazania opakowania (bez 100%) z ankietami; indeks wiersza jest stały dla danego opakowania. */
function wierszeAutomatyczne(lek) {
  var o = opakowanie(lek), w = [];
  if (!F.refundacja || !o || !o.r) return w;
  o.r.poz.forEach(function (z) {
    if (z.p === '100%' || !POZIOMY[z.p]) return;
    (z.w.length ? z.w : [{ t: '', wiek: '' }]).forEach(function (x) {
      w.push({ klucz: z.p + '|' + x.t, poziom: z.p, cena: z.q, t: x.t, w: x, ank: ankietaWskazania(lek.p, x) });
    });
  });
  return w;
}
/** Lista rozpoznań do wyboru: kody ze wszystkich wskazań opakowania (zakresy rozwinięte do kategorii). */
function opcjeIcd(lek) {
  var mapa = {};
  wierszeAutomatyczne(lek).forEach(function (r) {
    if (!r.ank || !r.ank.r) return;
    r.ank.r.forEach(function (k) {
      rozwinKod(k).forEach(function (c) {
        var x = mapa[c] = mapa[c] || { kod: c, poziomy: [] };
        if (x.poziomy.indexOf(r.poziom) < 0) x.poziomy.push(r.poziom);
      });
    });
  });
  return Object.keys(mapa).sort().map(function (k) { return mapa[k]; });
}
function rozpoznanieEfektywne(lek) { return (lek.odpl && (lek.odpl.icd2 || lek.odpl.icd)) || ''; }
function wierszeDlaRozpoznania(lek) {
  var kod = rozpoznanieEfektywne(lek);
  if (!kod) return [];
  return wierszeAutomatyczne(lek).map(function (r, i) { r.i = i; return r; }).filter(function (r) {
    return r.ank && r.ank.r && r.ank.r.some(function (k) { return obejmuje(k, kod); });
  });
}
/** Warunki automatyczne (wiek, płeć) → lista {tekst, ok}. */
function warunkiAuto(ank, w) {
  var wyn = [], wiek = wiekPacjenta(), plec = stan.wizyta ? stan.wizyta.pacjent.plec : '';
  var a = (ank && ank.a) || [null, null, ''];
  var mn = a[0], mx = a[1];
  if (w && w.wiek === 'dorosli' && (mn === null || mn < 18)) mn = 18;
  if (mn !== null || mx !== null) {
    var opis = mn !== null && mx !== null ? 'od ' + mn + ' do ' + mx + ' lat' : mn !== null ? 'od ' + mn + ' lat' : 'do ' + mx + ' lat';
    wyn.push({ tekst: 'Wiek pacjenta ' + opis + ' (z numeru PESEL' + (wiek !== null ? ': ' + wiek + ' lat' : '') + ')',
      ok: wiek === null ? null : (mn === null || wiek >= mn) && (mx === null || wiek <= mx) });
  }
  if (a[2]) wyn.push({ tekst: 'Płeć pacjenta: ' + (a[2] === 'K' ? 'kobieta' : 'mężczyzna'), ok: plec ? plec === a[2] : null });
  return wyn;
}
// ------------------------------------------------------------------ logika ankiety (P1 ∧ (P2 ∨ ¬P3)) – trójwartościowa
var _drzewaLogiki = {};
function drzewoLogiki(tekst) {
  if (!tekst) return null;
  if (_drzewaLogiki[tekst] !== undefined) return _drzewaLogiki[tekst];
  var t = tekst.match(/P\d+|∧|∨|¬|\(|\)/g) || [], i = 0;
  function wyr() { var n = skl(); while (t[i] === '∨') { i++; n = { op: 'lub', a: n, b: skl() }; } return n; }
  function skl() { var n = czyn(); while (t[i] === '∧') { i++; n = { op: 'i', a: n, b: czyn() }; } return n; }
  function czyn() {
    var x = t[i++];
    if (x === '¬') return { op: 'nie', a: czyn() };
    if (x === '(') { var n = wyr(); i++; return n; }
    return { p: x };
  }
  var d = null;
  try { d = t.length ? wyr() : null; } catch (e) { d = null; }
  _drzewaLogiki[tekst] = d;
  return d;
}
function liczLogike(n, wart) {
  if (!n) return true;
  if (n.p) return wart(n.p);
  if (n.op === 'nie') { var v = liczLogike(n.a, wart); return v === null ? null : !v; }
  var a = liczLogike(n.a, wart), b = liczLogike(n.b, wart);
  if (n.op === 'i') return a === false || b === false ? false : (a === null || b === null ? null : true);
  return a === true || b === true ? true : (a === null || b === null ? null : false);
}
/** Logika czytelna dla lekarza: „P1 i (P2 lub P3)”. */
function logikaSlownie(l) { return String(l || '').replace(/∧/g, 'i').replace(/∨/g, 'lub').replace(/¬/g, 'nie '); }

/** Warunek wieku z PESEL: „gt:2:l” (powyżej 2 lat), „ge:6:m” (ukończone 6 miesięcy), „lt:18:l” (poniżej 18 lat), jednostki l/m/t. */
function warunekWieku(spec) {
  if (spec === null || spec === undefined) return null;
  if (typeof spec === 'number') spec = 'ge:' + spec + ':l';
  var c = String(spec).split(':'), op = c[0], n = Number(c[1]), j = c[2] || 'l';
  var info = stan.wizyta ? peselInfo(stan.wizyta.pacjent.pesel) : null;
  if (!info || !info.ok) return null;
  var u = info.data.split('-').map(Number), d;
  if (j === 't') d = new Date(Date.UTC(u[0], u[1] - 1, u[2] + 7 * n));
  else if (j === 'm') d = new Date(Date.UTC(u[0], u[1] - 1 + n, u[2]));
  else d = new Date(Date.UTC(u[0] + n, u[1] - 1, u[2]));
  var granica = d.toISOString().slice(0, 10), dzis = dzisISO();
  return op === 'gt' ? dzis > granica : op === 'ge' ? dzis >= granica : dzis < granica;
}
function opisWarunkuWieku(spec) {
  if (typeof spec === 'number') spec = 'ge:' + spec + ':l';
  var c = String(spec).split(':'), j = { l: 'lat', m: 'mies.', t: 'tyg.' }[c[2] || 'l'];
  return { gt: 'powyżej ', ge: 'co najmniej ', lt: 'poniżej ' }[c[0]] + c[1] + ' ' + j;
}

/** Ocena ankiety: true – warunki spełnione, false – niespełnione, null – brak odpowiedzi rozstrzygających.
 *  Pn = odpowiedź „Tak” na pytanie n (pytania o wiek – z PESEL); logika z pola „l”, a bez niej – grupy jak dawniej. */
function ocenAnkiete(ank, odp, w) {
  if (!ank) return null;
  var auto = warunkiAuto(ank, w);
  if (auto.some(function (x) { return x.ok === false; })) return false;
  odp = odp || {};
  var q = ank.q || [], poId = {};
  q.forEach(function (p) { poId[p[0]] = p; });
  function wart(id) {
    var p = poId[id];
    if (!p) return null;
    if (p.length > 4 && p[4] !== null && p[4] !== undefined) return warunekWieku(p[4]);
    return odp[id] ? odp[id] === 'TAK' : null;
  }
  var wynik;
  if (ank.l !== undefined) {
    wynik = liczLogike(drzewoLogiki(ank.l), wart);
  } else {   // zgodność wsteczna: grupy „co najmniej” / „żadne”
    wynik = true;
    var spel = function (p) { var v = wart(p[0]); return v === null ? null : (v === (p[2] === 'TAK')); };
    q.forEach(function (p) { if (p[3]) return; var s = spel(p); if (s === false) wynik = false; else if (s === null && wynik !== false) wynik = null; });
    Object.keys(ank.g || {}).forEach(function (g) {
      var el = q.filter(function (p) { return p[3] === g; }).map(spel), typ = ank.g[g][0], min = ank.g[g][1] || 1;
      var tak = el.filter(function (s) { return s === true; }).length, brak = el.filter(function (s) { return s === null; }).length;
      var s = typ === 'zadne' ? (el.some(function (x) { return x === false; }) ? false : (brak ? null : true)) : (tak >= min ? true : (tak + brak >= min ? null : false));
      if (s === false) wynik = false; else if (s === null && wynik !== false) wynik = null;
    });
  }
  if (wynik === true && auto.some(function (x) { return x.ok === null; })) wynik = null;
  return wynik;
}
/** Wynik trybu Automatyczne: najkorzystniejszy spełniony poziom albo 100% (pełnopłatne). */
function wynikAutomatyczny(lek) {
  var o = opakowanie(lek), sto = { klucz: '100%|', poziom: '100%', cena: o && o.r ? o.r.cd : null, t: '' };
  var odp = (lek.odpl && lek.odpl.odp) || {}, najlepszy = null;
  wierszeDlaRozpoznania(lek).forEach(function (r) {
    if (ocenAnkiete(r.ank, odp[r.klucz], r.w) !== true) return;
    if (!najlepszy || (r.cena !== null && (najlepszy.cena === null || r.cena < najlepszy.cena))) najlepszy = r;
  });
  return najlepszy ? { klucz: najlepszy.klucz, poziom: najlepszy.poziom, cena: najlepszy.cena, t: najlepszy.t } : sto;
}
function nowyNumerAnkiety() { return String(10000 + Math.floor(Math.random() * 90000)); }

// ------------------------------------------------------------------ widok
function plakietkiPoziomow(poziomy) {
  return poziomy.map(function (p) { return '<span class="plakietka-poziom">' + esc(POZIOMY[p] ? POZIOMY[p].k : p) + '</span>'; }).join(' ');
}
function znakStanu(s) { return s === true ? '<span class="st-ok" title="Warunki spełnione">✓</span>' : s === false ? '<span class="st-nie" title="Warunki niespełnione">✗</span>' : '<span class="st-brak" title="Ankieta nieuzupełniona">…</span>'; }

function ank_l(r) { return r && r.ank && r.ank.l; }
function renderPytanie(l, r, p, odp) {
  var auto = p.length > 4 && p[4] !== null && p[4] !== undefined;
  if (auto) {
    var ok = warunekWieku(p[4]);
    return '<div class="pyt pyt-auto"><span class="pyt-t"><b class="pyt-id">' + esc(p[0]) + '</b> ' + esc(p[1]) + '</span><span class="pyt-o" title="Wiek ' + esc(opisWarunkuWieku(p[4])) + ' – z numeru PESEL">' +
      (ok === null ? '–' : ok ? 'TAK – z numeru PESEL' : 'NIE – z numeru PESEL') + '</span></div>';
  }
  var v = odp[p[0]] || '', nazwa = 'aq' + l.id + '_' + r.i + '_' + p[0];
  function opcja(x) {
    return '<label class="radio"><input type="radio" name="' + nazwa + '" data-a="autoOdp" data-l="' + l.id + '" data-i="' + r.i +
      '" data-q="' + p[0] + '" data-v="' + x + '"' + (v === x ? ' checked' : '') + '> ' + (x === 'TAK' ? 'Tak' : 'Nie') + '</label>';
  }
  return '<div class="pyt"><span class="pyt-t"><b class="pyt-id">' + esc(p[0]) + '</b> ' + esc(p[1]) + (p[2] === 'NIE' && !ank_l(r) ? ' <small class="szary">(warunek wyłączający)</small>' : '') +
    '</span><span class="pyt-o">' + opcja('TAK') + opcja('NIE') + '</span></div>';
}
function renderAnkietaWskazania(l, r, otwarta) {
  var ank = r.ank, odp = (l.odpl.odp && l.odpl.odp[r.klucz]) || {}, s = ocenAnkiete(ank, odp, r.w);
  var otw = l.odpl.otw && l.odpl.otw[r.klucz] !== undefined ? l.odpl.otw[r.klucz] : otwarta;
  var h = '<details class="ankieta-wsk" data-otw-l="' + l.id + '" data-otw-k="' + esc(r.klucz) + '"' + (otw ? ' open' : '') + '><summary>' +
    znakStanu(s) + ' <b>' + esc(r.t || 'Wskazanie') + '</b> ' + plakietkiPoziomow([r.poziom]) + '</summary><div class="ankieta-tresc">';
  var auto = warunkiAuto(ank, r.w);
  if (auto.length) h += '<div class="ank-auto">' + auto.map(function (x) {
    return '<div>' + (x.ok === true ? '✓ ' : x.ok === false ? '✗ ' : '') + esc(x.tekst) + '</div>';
  }).join('') + '</div>';
  if (ank.u && ank.u.length) h += '<div class="ank-uwaga" title="' + esc(ank.u.join('\n')) + '">⚠ ' + (ank.u[0].indexOf('P0') === 0 ? 'Ankieta niezweryfikowana – wynik automatyczny traktuj orientacyjnie (najedź, aby zobaczyć uwagi audytu).' : 'Definicja tej ankiety wymaga jeszcze weryfikacji merytorycznej (najedź, aby zobaczyć uwagi).') + '</div>';
  if (ank.l && (ank.q || []).length > 1) h += '<div class="ank-logika">Warunek kwalifikacji: <b>' + esc(logikaSlownie(ank.l)) + '</b></div>';
  h += renderUwagiChpl(r.w);
  if (ank.c && ank.c.length) h += '<div class="ank-cel">Cel leczenia (zapobieganie): ' + ank.c.map(function (k) { return esc(k + ' ' + nazwaIcd(k)); }).join('; ') + '</div>';
  var q = ank.q || [];
  if (!q.length) h += '<div class="ank-bez">Brak dodatkowych warunków – wskazanie przysługuje po wyborze rozpoznania' + (auto.length ? ' i spełnieniu warunków powyżej' : '') + '.</div>';
  q.filter(function (p) { return !p[3]; }).forEach(function (p) { h += renderPytanie(l, r, p, odp); });
  Object.keys(ank.g || {}).forEach(function (g) {
    var gr = ank.g[g];
    var tyt = ank.l ? esc(gr[2] || 'Grupa ' + g) : (gr[0] === 'zadne' ? 'Żaden z poniższych warunków nie może występować' : 'Co najmniej ' + (gr[1] || 1) + ' z poniższych warunków') + (gr[2] ? ' – ' + esc(gr[2]) : '');
    h += '<div class="ank-grupa"><div class="ank-grupa-tyt">' + tyt + '</div>';
    q.filter(function (p) { return p[3] === g; }).forEach(function (p) { h += renderPytanie(l, r, p, odp); });
    h += '</div>';
  });
  return h + '</div></details>';
}
function renderAutomatyczne(l) {
  var L = 'L' + l.id + '.', P = 'L' + l.id + ':', o = opakowanie(l), opcje = opcjeIcd(l);
  if (!opcje.length) {
    return '<div class="ramka-blad">Brak definicji ankiety refundacyjnej dla wybranego leku. Wybierz odpłatność „Podstawowa” lub „Wskazanie”.</div>';
  }
  var icd = l.odpl.icd || '', blad = B[P + 'autoIcd'];
  var h = '<div class="ramka-ankiety"><div class="ankieta-tyt">Wyznaczanie refundacji na podstawie ankiety</div>' +
    '<div class="ankieta-podtyt">Rozpoznania medyczne' + (blad ? ' <span class="wykrzyknik">!</span>' : '') + '</div>' +
    '<div class="pole' + (blad ? ' blad' : '') + '" style="max-width:690px"><label class="etykieta-pola wym">Rozpoznanie refundacyjne lub grupy rozpoznań (ICD-10)</label>' +
    '<select data-k="' + L + 'odpl.icd" data-po="autoIcd"><option value="" disabled hidden' + (icd ? '' : ' selected') + '>Wybierz z listy</option>' +
    opcje.map(function (x) {
      return '<option value="' + esc(x.kod) + '"' + (x.kod === icd ? ' selected' : '') + '>' + esc(x.kod + ' - ' + nazwaIcd(x.kod)) + '   [' +
        x.poziomy.map(function (p) { return POZIOMY[p] ? POZIOMY[p].k : p; }).join(', ') + ']</option>';
    }).join('') + '</select>' + (blad ? '<div class="blad-tekst">' + esc(blad) + '</div>' : '') + '</div>';
  if (icd) {
    var dzieci = (stan.icdDzieci && stan.icdDzieci[icd]) || [];
    if (dzieci.length) {
      h += '<div class="pole" style="max-width:690px"><label class="etykieta-pola">Rozpoznanie pacjenta - doszczegółowienie (ICD-10)</label>' +
        '<select data-k="' + L + 'odpl.icd2"><option value=""' + (l.odpl.icd2 ? '' : ' selected') + '>Wybierz z listy</option>' +
        dzieci.map(function (k) { return '<option value="' + esc(k) + '"' + (k === l.odpl.icd2 ? ' selected' : '') + '>' + esc(k + ' - ' + nazwaIcd(k)) + '</option>'; }).join('') +
        '</select></div>';
    }
    var wiersze = wierszeDlaRozpoznania(l);
    if (wiersze.length > 1) h += '<div class="ank-info">Rozpoznaniu odpowiada ' + wiersze.length + ' wskazań refundacyjnych. Rozwiń wskazanie, aby odpowiedzieć na pytania – system wybierze najkorzystniejszy spełniony poziom odpłatności.</div>';
    wiersze.forEach(function (r) { h += renderAnkietaWskazania(l, r, wiersze.length <= 2); });
  }
  h += '</div>';
  if (icd) {
    var wyn = wynikAutomatyczny(l), ok = wyn.poziom !== '100%';
    h += '<div class="wynik-ankiety ' + (ok ? 'ok' : 'uwaga') + '"><span class="ikona">' + (ok ? '✓' : '!') + '</span><div><b>Wskazanie refundacyjne: ' +
      esc(POZIOMY[wyn.poziom].d) + ', cena: ' + (o && o.r ? zl(wyn.cena) : '—') + '</b>' + (ok && wyn.t ? '<div>' + esc(wyn.t) + '</div>' : '') + '</div></div>';
  }
  return h;
}
/** Tryb Wskazanie: rozwijana lista warunków wskazania (tylko do wglądu). */
function renderUwagiChpl(w) {
  if (!w || !w.uw || !w.uw.length) return '';
  return '<details class="uwagi-chpl"><summary>Uwagi z ChPL (' + w.uw.length + ')</summary><ul>' +
    w.uw.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></details>';
}
function renderWarunkiWskazania(p, w) {
  var ank = ankietaWskazania(p, w);
  if (!ank) return renderUwagiChpl(w);
  var auto = warunkiAuto(ank, w), q = ank.q || [];
  if (!q.length && !auto.length && !(ank.r && ank.r.length)) return renderUwagiChpl(w);
  var h = '<details class="warunki-wsk"><summary>Rozpoznanie i warunki' + (q.length ? ' (' + q.length + ')' : '') + '</summary><ul>';
  if (ank.r && ank.r.length) h += '<li><b>ICD-10:</b> ' + ank.r.map(function (k) { return esc(k + ' ' + nazwaIcd(k)); }).join('; ') + '</li>';
  auto.forEach(function (x) { h += '<li>' + esc(x.tekst) + '</li>'; });
  if (ank.l && q.length > 1) h += '<li>Warunek: <b>' + esc(logikaSlownie(ank.l)) + '</b></li>';
  q.filter(function (x) { return !x[3]; }).forEach(function (x) { h += '<li>' + esc(x[0] + ': ' + x[1]) + (x.length > 4 && x[4] ? ' <i>(z PESEL)</i>' : '') + '</li>'; });
  Object.keys(ank.g || {}).forEach(function (g) {
    var gr = ank.g[g];
    h += '<li>' + (gr[0] === 'zadne' ? 'Żaden z warunków:' : 'Co najmniej ' + (gr[1] || 1) + ' z warunków:') + '<ul>' +
      q.filter(function (x) { return x[3] === g; }).map(function (x) { return '<li>' + esc(x[0] + ': ' + x[1]) + '</li>'; }).join('') + '</ul></li>';
  });
  return h + '</ul></details>' + renderUwagiChpl(w);
}
