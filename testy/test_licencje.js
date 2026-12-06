// Testy serwera licencji (serwer/Licencje.gs) na atrapach usług Google:  node testy/test_licencje.js
const assert = require('assert');
const crypto = require('crypto');
const { srodowisko } = require('./atrapa_gas.js');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' }
});
const SEKRET = crypto.randomBytes(32).toString('hex');

/** Sprawdzenie podpisu tak jak w programie: RSA-SHA256 nad częścią z danymi (base64url). */
function zweryfikuj(token) {
  const m = /^SER-LIC-1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(token.trim());
  assert.ok(m, 'format tokenu: ' + token);
  const ok = crypto.verify('sha256', Buffer.from(m[1]), publicKey, Buffer.from(m[2], 'base64url'));
  assert.ok(ok, 'podpis licencji musi być prawidłowy');
  return JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
}
const kluczWydania = (w) => crypto.createHmac('sha256', Buffer.from(SEKRET, 'hex')).update('dane:' + w).digest('base64');
const INST = (n) => crypto.createHash('sha256').update('inst' + n).digest('hex').substr(0, 32).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');

// ---------------------------------------------------------------- bez kluczy
let s = srodowisko();
let token = s.zaloguj();
let r = s.wywolaj('licencja_nowa', { token, typ: 'kody', uczelnia: 'UM', do: '2027-06-30', liczba_kodow: 3 });
assert.strictEqual(r.kod, 'BRAK_KONFIGURACJI');
assert.strictEqual(s.wywolaj('licencje', { token }).klucze.podpis, false);

// ---------------------------------------------------------------- z kluczami
s = srodowisko({ kluczPrywatny: privateKey, sekretDanych: SEKRET });
token = s.zaloguj();
assert.strictEqual(s.wywolaj('licencja_nowa', { token: 'zly', typ: 'kody' }).kod, 'BRAK_SESJI');
assert.strictEqual(s.wywolaj('licencja_nowa', { token, typ: 'x', uczelnia: 'UM', do: '2027-06-30' }).kod, 'BLEDNE_DANE');
assert.strictEqual(s.wywolaj('licencja_nowa', { token, typ: 'kody', uczelnia: '', do: '2027-06-30', liczba_kodow: 3 }).kod, 'BLEDNE_DANE');
assert.strictEqual(s.wywolaj('licencja_nowa', { token, typ: 'kody', uczelnia: 'UM', do: '2020-01-01', liczba_kodow: 3 }).kod, 'BLEDNE_DANE');
assert.strictEqual(s.wywolaj('licencja_nowa', { token, typ: 'kody', uczelnia: 'UM', do: '2027-06-30', liczba_kodow: 0 }).kod, 'BLEDNE_DANE');

r = s.wywolaj('licencja_nowa', { token, typ: 'kody', uczelnia: '=Uniwersytet Medyczny', jednostka: 'Wydział Farmaceutyczny', do: '2027-06-30', liczba_kodow: 5, aktywacji_na_kod: 2 });
assert.ok(r.ok, JSON.stringify(r));
assert.strictEqual(r.licencja.uczelnia, 'Uniwersytet Medyczny', 'znak formuły usunięty');
assert.strictEqual(r.kody.length, 5);
assert.deepStrictEqual(r.kody.map((k) => k.nr), [1, 2, 3, 4, 5]);
r.kody.forEach((k) => assert.ok(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(k.kod), k.kod));
assert.strictEqual(new Set(r.kody.map((k) => k.kod)).size, 5);
const lic = r.licencja, kody = r.kody;
const arkuszKodow = JSON.stringify(s.arkusze.get('Kody').wiersze);
kody.forEach((k) => assert.ok(!arkuszKodow.includes(k.kod.replace(/-/g, '')) && !arkuszKodow.includes(k.kod), 'kody nie mogą leżeć jawnie w arkuszu'));

// aktywacja
assert.strictEqual(s.wywolaj('aktywuj', { kod: 'ABCD-EFGH-JK23', instalacja: INST(1) }).kod, 'ZLY_KOD_AKTYWACJI');
assert.strictEqual(s.wywolaj('aktywuj', { kod: 'ABC', instalacja: INST(1) }).kod, 'ZLY_KOD_AKTYWACJI');
assert.strictEqual(s.wywolaj('aktywuj', { kod: kody[0].kod, instalacja: 'x' }).kod, 'ZLA_INSTALACJA');
r = s.wywolaj('aktywuj', { kod: kody[0].kod.toLowerCase().replace(/-/g, ' '), instalacja: INST(1), wersja: '0.9' });
assert.ok(r.ok, JSON.stringify(r));
let p = zweryfikuj(r.licencja);
assert.strictEqual(p.typ, 'student'); assert.strictEqual(p.lic, lic.id); assert.strictEqual(p.inst, INST(1));
assert.strictEqual(p.kod, 1); assert.strictEqual(p.do, '2027-06-30'); assert.strictEqual(p.uczelnia, 'Uniwersytet Medyczny');
assert.strictEqual(p.jednostka, 'Wydział Farmaceutyczny'); assert.strictEqual(p.proba, false);
const tokenA = r.licencja;
assert.ok(s.wywolaj('aktywuj', { kod: kody[0].kod, instalacja: INST(1) }).ok, 'ponowna aktywacja tego samego komputera');
assert.ok(s.wywolaj('aktywuj', { kod: kody[0].kod, instalacja: INST(2) }).ok, 'drugi komputer');
r = s.wywolaj('aktywuj', { kod: kody[0].kod, instalacja: INST(3) });
assert.strictEqual(r.kod, 'KOD_WYKORZYSTANY'); assert.ok(/limit: 2/.test(r.komunikat));

// klucz danych
r = s.wywolaj('klucz_danych', { licencja: tokenA, instalacja: INST(1), wydanie: '20261206-120000-abcd1234' });
assert.ok(r.ok, JSON.stringify(r));
assert.strictEqual(r.klucz, kluczWydania('20261206-120000-abcd1234'), 'klucz = HMAC(sekret, dane:wydanie) – jak w workflow publikacji');
assert.strictEqual(r.licencja, undefined, 'bez zmian licencji nie ma nowego tokenu');
assert.strictEqual(s.wywolaj('klucz_danych', { licencja: tokenA, instalacja: INST(1) }).klucz, undefined, 'bez wydania tylko stan');
assert.strictEqual(s.wywolaj('klucz_danych', { licencja: tokenA, instalacja: INST(1), wydanie: 'x' }).kod, 'ZLE_WYDANIE');
assert.strictEqual(s.wywolaj('klucz_danych', { licencja: tokenA, instalacja: INST(3), wydanie: '20261206-1' }).kod, 'LICENCJA_INNEGO_KOMPUTERA');
assert.strictEqual(s.wywolaj('klucz_danych', { licencja: 'SER-LIC-1.abc.def', instalacja: INST(1) }).kod, 'NIEZNANA_LICENCJA');
// podrobiony token (inna instalacja wpisana ręcznie) – serwer sprawdza w arkuszu
const podrobka = 'SER-LIC-1.' + Buffer.from(JSON.stringify(Object.assign({}, p, { inst: INST(3) }))).toString('base64url') + '.xx';
assert.strictEqual(s.wywolaj('klucz_danych', { licencja: podrobka, instalacja: INST(3), wydanie: '20261206-1' }).kod, 'LICENCJA_COFNIETA');

// zwolnienie kodu (student zmienił komputer)
r = s.wywolaj('licencja_kod_reset', { token, kod: kody[0].kod });
assert.ok(r.ok); assert.strictEqual(r.zwolniono, 2); assert.strictEqual(r.nr, 1);
assert.strictEqual(s.wywolaj('klucz_danych', { licencja: tokenA, instalacja: INST(1) }).kod, 'LICENCJA_COFNIETA');
assert.ok(s.wywolaj('aktywuj', { kod: kody[0].kod, instalacja: INST(3) }).ok);

// lista licencji ze statystyką
r = s.wywolaj('licencje', { token });
assert.ok(r.ok); assert.deepStrictEqual(r.klucze, { podpis: true, dane: true });
assert.strictEqual(r.licencje[0].id, lic.id); assert.strictEqual(r.licencje[0].kody_uzyte, 1); assert.strictEqual(r.licencje[0].instalacje, 1);

// dodanie kodów i przedłużenie
r = s.wywolaj('licencja_zmien', { token, id: lic.id, dodaj_kody: 3, do: '2027-09-30' });
assert.ok(r.ok, JSON.stringify(r));
assert.deepStrictEqual(r.kody.map((k) => k.nr), [6, 7, 8]); assert.strictEqual(r.licencja.liczba_kodow, 8); assert.strictEqual(r.licencja.do, '2027-09-30');
const aktB = s.wywolaj('aktywuj', { kod: kody[1].kod, instalacja: INST(5) });
assert.strictEqual(zweryfikuj(aktB.licencja).do, '2027-09-30', 'nowe aktywacje dostają aktualną datę');
// token wydany przed przedłużeniem → serwer zwraca odświeżony
const przed = s.wywolaj('aktywuj', { kod: kody[2].kod, instalacja: INST(6) }).licencja;
s.wywolaj('licencja_zmien', { token, id: lic.id, do: '2028-06-30' });
r = s.wywolaj('klucz_danych', { licencja: przed, instalacja: INST(6) });
assert.ok(r.ok && r.licencja, 'po przedłużeniu program dostaje nowy token');
assert.strictEqual(zweryfikuj(r.licencja).do, '2028-06-30'); assert.strictEqual(r.do, '2028-06-30');

// unieważnienie i przywrócenie
s.wywolaj('licencja_zmien', { token, id: lic.id, status: 'uniewazniona' });
assert.strictEqual(s.wywolaj('klucz_danych', { licencja: przed, instalacja: INST(6) }).kod, 'LICENCJA_UNIEWAZNIONA');
assert.strictEqual(s.wywolaj('aktywuj', { kod: kody[3].kod, instalacja: INST(7) }).kod, 'LICENCJA_UNIEWAZNIONA');
s.wywolaj('licencja_zmien', { token, id: lic.id, status: 'aktywna' });
assert.ok(s.wywolaj('klucz_danych', { licencja: przed, instalacja: INST(6) }).ok);

// pracownia
r = s.wywolaj('licencja_nowa', { token, typ: 'pracownia', uczelnia: 'Uniwersytet Medyczny', jednostka: 'Pracownia 2.14', do: '2027-03-31', proba: true });
assert.ok(r.ok, JSON.stringify(r));
assert.strictEqual(r.plik.nazwa, 'licencja.lic');
const pp = zweryfikuj(r.plik.tresc);
assert.strictEqual(pp.typ, 'pracownia'); assert.strictEqual(pp.inst, undefined); assert.strictEqual(pp.proba, true);
assert.ok(s.wywolaj('klucz_danych', { licencja: r.plik.tresc, instalacja: INST(10), wydanie: 'w-000001' }).ok);
assert.ok(s.wywolaj('klucz_danych', { licencja: r.plik.tresc, instalacja: INST(11), wydanie: 'w-000001' }).ok);
const pracownia = r.licencja;
assert.strictEqual(s.wywolaj('licencje', { token }).licencje[0].instalacje, 2, 'liczba komputerów w pracowni');
assert.strictEqual(zweryfikuj(s.wywolaj('licencja_plik', { token, id: pracownia.id }).plik.tresc).lic, pracownia.id);
assert.strictEqual(s.wywolaj('licencja_plik', { token, id: lic.id }).kod, 'BLEDNE_DANE');
assert.strictEqual(s.wywolaj('licencja_zmien', { token, id: pracownia.id, dodaj_kody: 2 }).kod, 'BLEDNE_DANE');

// wygaśnięcie: 1 kwietnia 2027 pracownia już nieważna
const doKwietnia = Date.UTC(2027, 3, 1, 10) - s.teraz();
s.przesunCzas(doKwietnia);
r = s.wywolaj('klucz_danych', { licencja: pracownia ? s.wywolaj('licencja_plik', { token: s.zaloguj(), id: pracownia.id }).plik.tresc : '', instalacja: INST(10) });
assert.strictEqual(r.kod, 'LICENCJA_WYGASLA'); assert.ok(/31\.03\.2027/.test(r.komunikat));

// dziennik zdarzeń instalacji (bez danych osobowych)
const inst = s.arkusze.get('Instalacje').wiersze;
assert.strictEqual(JSON.stringify(inst[0]), JSON.stringify(['czas', 'licencja', 'kod_nr', 'instalacja', 'zdarzenie', 'wersja']));
assert.ok(inst.some((w) => w[4] === 'aktywacja' && w[5] === '0.9'));

console.log('OK – testy serwera licencji (kody, aktywacja, klucze danych, przedłużenie, unieważnienie, pracownia, wygaśnięcie)');
