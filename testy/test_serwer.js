// Testy serwera Apps Script na atrapach usług Google i GitHub:  node testy/test_serwer.js
const assert = require('assert');
const { srodowisko, WLASCICIEL } = require('./atrapa_gas.js');

const PACJENT = {
  imie: 'Ewa', nazwisko: 'Testowa', pesel: '', ikp: 'aktywne', ewus: 'potwierdzone',
  adres: { wojewodztwo: 'pomorskie', kod_pocztowy: '80-001', miejscowosc: 'Gdańsk', ulica: 'Kursowa', nr_domu: '2' }
};

// ---------------------------------------------------------------- logowanie
let s = srodowisko();
PACJENT.pesel = s.ctx.generujPesel('1970-02-03', 'K', 5);
let r = s.wywolaj('logowanie_start', { email: 'obcy@example.com' });
assert.ok(r.ok && r.wyslano); assert.strictEqual(s.poczta.length, 0, 'adres spoza listy nie dostaje kodu');
r = s.wywolaj('logowanie_start', { email: 'Tomasz.Macioch@TomMacMed.com' });
assert.ok(r.ok); assert.strictEqual(s.poczta.length, 1); assert.strictEqual(s.poczta[0].to, WLASCICIEL);
const kodLog = s.ostatniKod();
assert.ok(/^\d{8}$/.test(kodLog));
assert.ok(![...s.wlasciwosci.values()].some((v) => v.includes(kodLog)), 'kod nie może być zapisany jawnie');
r = s.wywolaj('logowanie_kod', { email: WLASCICIEL, kod: kodLog === '00000000' ? '11111111' : '00000000' });
assert.strictEqual(r.kod, 'ZLY_KOD'); assert.ok(/Pozostało prób: 4/.test(r.komunikat));
r = s.wywolaj('logowanie_kod', { email: WLASCICIEL, kod: kodLog });
assert.ok(r.ok && r.token && r.wlasciciel, JSON.stringify(r));
const token = r.token;
r = s.wywolaj('logowanie_kod', { email: WLASCICIEL, kod: kodLog });
assert.strictEqual(r.kod, 'BRAK_KODU', 'kod logowania jest jednorazowy');
assert.strictEqual(s.wywolaj('pacjenci', { token: 'zly' }).kod, 'BRAK_SESJI');
assert.strictEqual(s.wywolaj('sesja', { token }).email, WLASCICIEL);

// limit prób
s.wywolaj('logowanie_start', { email: WLASCICIEL });
for (let i = 0; i < 4; i++) assert.strictEqual(s.wywolaj('logowanie_kod', { email: WLASCICIEL, kod: 'abc' }).kod, 'ZLY_KOD');
assert.strictEqual(s.wywolaj('logowanie_kod', { email: WLASCICIEL, kod: 'abc' }).kod, 'ZA_DUZO_PROB');
assert.strictEqual(s.wywolaj('logowanie_kod', { email: WLASCICIEL, kod: s.ostatniKod() }).kod, 'ZA_DUZO_PROB');
// limit wysyłek
for (let i = 0; i < 3; i++) assert.ok(s.wywolaj('logowanie_start', { email: WLASCICIEL }).ok);
assert.strictEqual(s.wywolaj('logowanie_start', { email: WLASCICIEL }).kod, 'LIMIT_KODOW');
s.przesunCzas(16 * 60000);
// wygaśnięcie kodu logowania
assert.ok(s.wywolaj('logowanie_start', { email: WLASCICIEL }).ok);
s.przesunCzas(11 * 60000);
assert.strictEqual(s.wywolaj('logowanie_kod', { email: WLASCICIEL, kod: s.ostatniKod() }).kod, 'KOD_WYGASL');

// ---------------------------------------------------------------- zgłoszenie i zatwierdzenie
r = s.wywolaj('pacjenci', { token });
assert.ok(r.ok); assert.strictEqual(r.baza.pacjenci.length, 0);
r = s.wywolaj('zglos', { token, typ: 'dodaj', pacjent: Object.assign({}, PACJENT, { imie: '' }) });
assert.strictEqual(r.kod, 'BLEDNE_DANE'); assert.strictEqual(r.bledy[0].pole, 'imie');
r = s.wywolaj('zglos', { token, typ: 'dodaj', pacjent: PACJENT });
assert.ok(r.ok, JSON.stringify(r)); assert.ok(r.id.startsWith('Z'));
const id1 = r.id;
const mail = s.poczta[s.poczta.length - 1];
assert.strictEqual(mail.to, WLASCICIEL); assert.ok(mail.subject.includes('dodanie pacjenta: Ewa Testowa'));
assert.ok(mail.body.includes('Oddział NFZ: 11 – Pomorski Oddział NFZ'));
const kodZm = s.ostatniKod();
assert.strictEqual(s.gh.commity.length, 0, 'bez kodu nic nie trafia do GitHub');
assert.strictEqual(s.wywolaj('oczekujace', { token }).zmiany.length, 1);
r = s.wywolaj('zatwierdz', { token, id: id1, kod: kodZm === '12345678' ? '87654321' : '12345678' });
assert.strictEqual(r.kod, 'ZLY_KOD');
r = s.wywolaj('zatwierdz', { token, id: id1, kod: kodZm });
assert.ok(r.ok, JSON.stringify(r));
assert.strictEqual(s.gh.commity.length, 1);
assert.ok(s.gh.commity[0].wiadomosc.startsWith('Pacjenci: dodanie pacjenta: Ewa Testowa'));
assert.strictEqual(s.gh.commity[0].galaz, 'main');
let plik = JSON.parse(s.gh.plik);
assert.strictEqual(plik.meta.wersja, 1); assert.strictEqual(plik.pacjenci[0].id, 'P001'); assert.strictEqual(plik.pacjenci[0].oddzial_nfz, '11');
assert.strictEqual(s.wywolaj('zatwierdz', { token, id: id1, kod: kodZm }).kod, 'ZMIANA_ROZSTRZYGNIETA');
assert.strictEqual(s.wywolaj('oczekujace', { token }).zmiany.length, 0);

// duplikat PESEL
assert.strictEqual(s.wywolaj('zglos', { token, typ: 'dodaj', pacjent: PACJENT }).bledy[0].pole, 'pesel');
// edycja bez zmian
assert.strictEqual(s.wywolaj('zglos', { token, typ: 'edytuj', id_pacjenta: 'P001', pacjent: PACJENT }).kod, 'BRAK_ZMIAN');
// edycja
r = s.wywolaj('zglos', { token, typ: 'edytuj', id_pacjenta: 'P001', pacjent: Object.assign({}, PACJENT, { uprawnienia: ['ZK'] }) });
assert.ok(r.ok, JSON.stringify(r));
assert.ok(s.poczta[s.poczta.length - 1].body.includes('uprawnienia: „” → „ZK”'));
// nowy kod unieważnia stary
const staryKod = s.ostatniKod();
assert.ok(s.wywolaj('nowy_kod', { token, id: r.id }).ok);
const nowyKod = s.ostatniKod();
if (staryKod !== nowyKod) assert.strictEqual(s.wywolaj('zatwierdz', { token, id: r.id, kod: staryKod }).kod, 'ZLY_KOD');
assert.ok(s.wywolaj('zatwierdz', { token, id: r.id, kod: nowyKod }).ok);
plik = JSON.parse(s.gh.plik);
assert.deepStrictEqual(plik.pacjenci[0].uprawnienia, ['ZK']); assert.strictEqual(plik.meta.wersja, 2);

// wygaśnięcie kodu zmiany
r = s.wywolaj('zglos', { token, typ: 'usun', id_pacjenta: 'P001' });
assert.ok(r.ok);
s.przesunCzas(31 * 60000);
assert.strictEqual(s.wywolaj('zatwierdz', { token, id: r.id, kod: s.ostatniKod() }).kod, 'KOD_WYGASL');
assert.strictEqual(s.wywolaj('oczekujace', { token }).zmiany[0].status, 'kod_wygasl');
// anulowanie
assert.ok(s.wywolaj('anuluj', { token, id: r.id }).ok);
assert.strictEqual(s.wywolaj('oczekujace', { token }).zmiany.length, 0);
assert.strictEqual(JSON.parse(s.gh.plik).pacjenci.length, 1);
// usunięcie zatwierdzone
r = s.wywolaj('zglos', { token, typ: 'usun', id_pacjenta: 'P001' });
assert.ok(s.wywolaj('zatwierdz', { token, id: r.id, kod: s.ostatniKod() }).ok);
assert.strictEqual(JSON.parse(s.gh.plik).pacjenci.length, 0);

// konflikt: dwie zgłoszone zmiany dodające tego samego pacjenta
const a = s.wywolaj('zglos', { token, typ: 'dodaj', pacjent: PACJENT }); const kodA = s.ostatniKod();
const b = s.wywolaj('zglos', { token, typ: 'dodaj', pacjent: PACJENT }); const kodB = s.ostatniKod();
assert.ok(s.wywolaj('zatwierdz', { token, id: a.id, kod: kodA }).ok);
assert.strictEqual(s.wywolaj('zatwierdz', { token, id: b.id, kod: kodB }).kod, 'KONFLIKT');

// sesja wygasa
s.przesunCzas(9 * 3600000);
assert.strictEqual(s.wywolaj('pacjenci', { token }).kod, 'BRAK_SESJI');
// sprzątanie
s.ctx.sprzataj();
assert.ok(![...s.wlasciwosci.keys()].some((k) => /^(sesja_|logowanie_|limit_)/.test(k)));
// wyloguj
r = s.wywolaj('logowanie_start', { email: WLASCICIEL });
const t2 = s.wywolaj('logowanie_kod', { email: WLASCICIEL, kod: s.ostatniKod() }).token;
s.wywolaj('wyloguj', { token: t2 });
assert.strictEqual(s.wywolaj('sesja', { token: t2 }).kod, 'BRAK_SESJI');
// nieznana akcja i brak tokenu GitHub
assert.strictEqual(s.wywolaj('cos', {}).kod, 'NIEZNANA_AKCJA');
s.wlasciwosci.delete('GITHUB_TOKEN');
const t3 = (s.wywolaj('logowanie_start', { email: WLASCICIEL }), s.wywolaj('logowanie_kod', { email: WLASCICIEL, kod: s.ostatniKod() }).token);
assert.strictEqual(s.wywolaj('pacjenci', { token: t3 }).kod, 'BRAK_KONFIGURACJI');

// rozkład cyfr kodu
const licz = new Array(10).fill(0);
for (let i = 0; i < 3000; i++) for (const c of s.ctx.nowyKod_()) licz[c]++;
assert.ok(Math.max(...licz) / Math.min(...licz) < 1.15, 'cyfry kodu powinny być równomierne: ' + licz);

console.log('OK – testy serwera (logowanie, limity, zgłoszenia, zatwierdzanie, konflikty, sesje)');
