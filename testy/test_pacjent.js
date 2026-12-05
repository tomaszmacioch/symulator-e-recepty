// Testy modułu wspolne/pacjent.js:  node testy/test_pacjent.js
const assert = require('assert');
const P = require('../wspolne/pacjent.js');
const DZIS = '2026-11-29';

// PESEL – przykłady ze szkoleniowego środowiska CeZ (fikcyjne)
assert.deepStrictEqual(P.peselInfo('15210126888'), { ok: true, data: '2015-01-01', plec: 'K' });
assert.deepStrictEqual(P.peselInfo('00210138155'), { ok: true, data: '2000-01-01', plec: 'M' });
assert.deepStrictEqual(P.peselInfo('66120641419'), { ok: true, data: '1966-12-06', plec: 'M' });
assert.strictEqual(P.peselInfo('15210126889').ok, false);
assert.strictEqual(P.peselInfo('1521012688').ok, false);
for (let i = 0; i < 2000; i++) {
  const r = 1850 + Math.floor(Math.random() * 300), m = 1 + Math.floor(Math.random() * 12), d = 1 + Math.floor(Math.random() * 28);
  const data = `${r}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, plec = i % 2 ? 'M' : 'K';
  assert.deepStrictEqual(P.peselInfo(P.generujPesel(data, plec)), { ok: true, data, plec });
}
assert.strictEqual(P.wiekNaDzien('2015-01-01', DZIS), 11);
assert.strictEqual(P.wiekNaDzien('1961-11-29', DZIS), 65);
assert.strictEqual(P.wiekNaDzien('1961-11-30', DZIS), 64);

const baza = {
  imie: 'Jan', nazwisko: 'Próbny', pesel: P.generujPesel('1980-05-05', 'M', 123), ikp: 'aktywne', ewus: 'potwierdzone',
  adres: { wojewodztwo: 'Mazowieckie', kod_pocztowy: '00-001', miejscowosc: 'Warszawa', ulica: 'Szkoleniowa', nr_domu: '1' }
};
let w = P.walidujPacjenta(baza, DZIS);
assert.ok(w.ok, JSON.stringify(w.bledy));
assert.strictEqual(w.pacjent.oddzial_nfz, '07');
assert.strictEqual(w.pacjent.adres.wojewodztwo, 'mazowieckie');
// błędy
const zly = (zm) => P.walidujPacjenta(Object.assign({}, baza, zm), DZIS).bledy.map(b => b.pole);
assert.deepStrictEqual(zly({ imie: '' }), ['imie']);
assert.deepStrictEqual(zly({ pesel: '80050512345' }), ['pesel']);
assert.deepStrictEqual(zly({ plec: 'K' }), ['plec']);
assert.deepStrictEqual(zly({ ciaza: true }), ['ciaza']);
assert.deepStrictEqual(zly({ uprawnienia: ['S'] }), ['uprawnienia']);
assert.deepStrictEqual(zly({ uprawnienia: ['XX'] }), ['uprawnienia']);
assert.deepStrictEqual(zly({ adres: { wojewodztwo: 'mazowieckie' } }), ['adres.kod_pocztowy', 'adres.miejscowosc', 'adres.nr_domu']);
assert.deepStrictEqual(zly({ bezdomny: true, adres: {} }), []);
assert.deepStrictEqual(zly({ kontakt: { email: 'zly' } }), ['kontakt.email']);
assert.deepStrictEqual(zly({ uprawnienia: ['ib', 'ZK', 'IB'] }), []);
assert.deepStrictEqual(P.walidujPacjenta(Object.assign({}, baza, { uprawnienia: ['ZK', 'IB'] }), DZIS).pacjent.uprawnienia, ['IB', 'ZK']);
// automatyczne uprawnienia
assert.deepStrictEqual(P.uprawnieniaAutomatyczne({ pesel: '15210126888', ciaza: false }, DZIS), ['DZ']);
assert.deepStrictEqual(P.uprawnieniaAutomatyczne({ pesel: P.generujPesel('1950-01-01', 'K'), ciaza: false }, DZIS), ['S']);

// zmiany
let b0 = P.nowaBazaPacjentow();
let z = P.zastosujZmiane(b0, 'dodaj', baza, null, DZIS);
assert.ok(z.ok); assert.strictEqual(z.pacjent.id, 'P001'); assert.strictEqual(b0.pacjenci.length, 0);
let z2 = P.zastosujZmiane(z.baza, 'dodaj', baza, null, DZIS);
assert.deepStrictEqual(z2.bledy.map(b => b.pole), ['pesel']);
let z3 = P.zastosujZmiane(z.baza, 'edytuj', Object.assign({}, baza, { imie: 'Janusz' }), 'P001', DZIS);
assert.ok(z3.ok); assert.strictEqual(z3.baza.pacjenci[0].imie, 'Janusz');
assert.deepStrictEqual(P.roznicePacjenta(z.baza.pacjenci[0], z3.baza.pacjenci[0]), ['imie: „Jan” → „Janusz”']);
assert.strictEqual(P.zastosujZmiane(z.baza, 'edytuj', baza, 'P009', DZIS).ok, false);
let z4 = P.zastosujZmiane(z3.baza, 'usun', null, 'P001', DZIS);
assert.ok(z4.ok); assert.strictEqual(z4.baza.pacjenci.length, 0);
assert.strictEqual(P.zastosujZmiane(z4.baza, 'usun', null, 'P001', DZIS).ok, false);

// startowa baza pacjenci.json
const fs = require('fs');
const start = JSON.parse(fs.readFileSync(__dirname + '/../pacjenci.json', 'utf8'));
assert.strictEqual(start.meta.schemat, P.SCHEMAT_PACJENTOW);
const pesele = new Set();
for (const p of start.pacjenci) {
  const r = P.walidujPacjenta(p, DZIS);
  assert.ok(r.ok, p.id + ' ' + JSON.stringify(r.bledy));
  assert.deepStrictEqual(r.pacjent, Object.assign({}, p), p.id + ' nie jest w postaci znormalizowanej');
  assert.ok(!pesele.has(p.pesel)); pesele.add(p.pesel);
}
console.log('OK – testy modelu pacjenta, pacjentów w bazie startowej:', start.pacjenci.length);

// PESEL ćwiczebny (data + 00000): poprawny, płeć z danych pacjenta
assert.deepStrictEqual(P.peselInfo('48013000000'), { ok: true, data: '1948-01-30', plec: null, cwiczebny: true });
assert.strictEqual(P.generujPeselCwiczebny('2019-03-14'), '19231400000');
assert.strictEqual(P.peselInfo('48013000001').ok, false);
(function () {
  var w = P.walidujPacjenta({ imie: 'Anna', nazwisko: 'Testowa', pesel: '95092100000', plec: 'K', ikp: 'aktywne', ewus: 'potwierdzone',
    adres: { wojewodztwo: 'małopolskie', kod_pocztowy: '30-001', miejscowosc: 'Kraków', ulica: 'Kursowa', nr_domu: '5' } });
  assert.deepStrictEqual(w.bledy, []); assert.strictEqual(w.pacjent.plec, 'K'); assert.strictEqual(w.pacjent.data_urodzenia, '1995-09-21');
  var w2 = P.walidujPacjenta({ imie: 'Anna', nazwisko: 'Testowa', pesel: '95092100000', ikp: 'aktywne', ewus: 'potwierdzone',
    adres: { wojewodztwo: 'małopolskie', kod_pocztowy: '30-001', miejscowosc: 'Kraków', ulica: 'Kursowa', nr_domu: '5' } });
  assert.ok(w2.bledy.some(function (b) { return b.pole === 'plec'; }));
})();
console.log('OK – PESEL ćwiczebny');
