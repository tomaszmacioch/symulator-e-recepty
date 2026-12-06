// Atrapa usług Google Apps Script i API GitHub do testów serwera.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const WLASCICIEL = 'tomasz.macioch@tommacmed.com';

function srodowisko(opcje) {
  opcje = opcje || {};
  const wlasciwosci = new Map([['GITHUB_TOKEN', 'test-token'], ['WLASCICIEL', WLASCICIEL]]);
  if (opcje.kluczPrywatny) wlasciwosci.set('KLUCZ_LICENCJI', opcje.kluczPrywatny);
  if (opcje.sekretDanych) wlasciwosci.set('SEKRET_DANYCH', opcje.sekretDanych);
  const poczta = [];
  const arkusze = new Map();
  const gh = { plik: null, sha: null, commity: [] };
  let czas = Date.UTC(2026, 10, 29, 10, 0, 0);

  const doBajtow = (buf) => Array.from(buf).map((b) => (b > 127 ? b - 256 : b));
  // tekst → UTF-8; tablica bajtów GAS (ze znakiem) → Buffer
  const doBufora = (t) => (typeof t === 'string' ? Buffer.from(t, 'utf8') : Buffer.from(Array.from(t).map((b) => b & 255)));
  const sheet = (nazwa) => {
    const wiersze = [];
    return {
      nazwa, wiersze,
      appendRow: (r) => wiersze.push(r.slice()),
      setFrozenRows: () => {},
      getDataRange: () => ({ getValues: () => wiersze.map((r) => r.slice()) }),
      getLastRow: () => wiersze.length,
      getRange: (w, k, ileW, ileK) => ({
        setValue: (v) => { wiersze[w - 1][k - 1] = v; },
        setValues: (dane) => {
          assert.strictEqual(dane.length, ileW); assert.ok(dane.every((r) => r.length === ileK));
          dane.forEach((r, i) => { wiersze[w - 1 + i] = r.slice(); });
        }
      })
    };
  };
  const ctx = {
    console,
    Date: class extends Date { constructor(...a) { if (a.length) super(...a); else super(czas); } static now() { return czas; } },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (wlasciwosci.has(k) ? wlasciwosci.get(k) : null),
      setProperty: (k, v) => wlasciwosci.set(k, String(v)),
      deleteProperty: (k) => wlasciwosci.delete(k),
      getProperties: () => Object.fromEntries(wlasciwosci)
    }) },
    MailApp: { sendEmail: (m) => poczta.push(m), getRemainingDailyQuota: () => 100 },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({
      getSheetByName: (n) => arkusze.get(n) || null,
      insertSheet: (n) => { const s = sheet(n); arkusze.set(n, s); return s; }
    }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType() { return this; }, tekst: t }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, t) => doBajtow(crypto.createHash('sha256').update(String(t), 'utf8').digest()),
      getUuid: () => crypto.randomUUID(),
      base64Encode: (t) => doBufora(t).toString('base64'),
      base64Decode: (t) => Buffer.from(t, 'base64'),
      base64EncodeWebSafe: (t) => doBufora(t).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: (t) => doBajtow(Buffer.from(String(t).replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
      newBlob: (b) => ({ getDataAsString: () => doBufora(b).toString('utf8'), getBytes: () => doBajtow(doBufora(b)) }),
      computeRsaSha256Signature: (tekst, klucz) => doBajtow(crypto.sign('sha256', Buffer.from(String(tekst), 'utf8'), klucz)),
      computeHmacSha256Signature: (wartosc, klucz) => doBajtow(crypto.createHmac('sha256', doBufora(klucz)).update(doBufora(wartosc)).digest()),
      formatDate: (d, strefa, wzor) => {
        const iso = new Date(d && d.getTime ? d.getTime() : czas).toISOString();
        if (wzor === 'yyyy-MM-dd') return iso.substr(0, 10);
        if (wzor === 'yyyyMMdd') return iso.substr(0, 10).replace(/-/g, '');
        return iso.replace(/[-:]/g, '').replace('T', '-').substr(0, 15);
      }
    },
    UrlFetchApp: { fetch: (url, o) => {
      assert.ok(url.startsWith('https://api.github.com/repos/tomaszmacioch/symulator-e-recepty'));
      assert.strictEqual(o.headers.Authorization, 'Bearer test-token');
      const odp = (kod, dane) => ({ getResponseCode: () => kod, getContentText: () => (dane ? JSON.stringify(dane) : '') });
      if (o.method === 'get') {
        if (!gh.plik) return odp(404, { message: 'Not Found' });
        return odp(200, { sha: gh.sha, content: Buffer.from(gh.plik, 'utf8').toString('base64').replace(/(.{60})/g, '$1\n') });
      }
      if (o.method === 'put') {
        const c = JSON.parse(o.payload);
        if ((c.sha || null) !== gh.sha) return odp(409, { message: 'conflict' });
        gh.plik = Buffer.from(c.content, 'base64').toString('utf8');
        gh.sha = crypto.createHash('sha1').update(gh.plik).digest('hex');
        const commit = crypto.randomBytes(20).toString('hex');
        gh.commity.push({ wiadomosc: c.message, galaz: c.branch, commit });
        return odp(200, { content: { sha: gh.sha }, commit: { sha: commit } });
      }
      throw new Error('nieobsługiwane ' + o.method);
    } }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../wspolne/pacjent.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../serwer/Kod.gs'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../serwer/Licencje.gs'), 'utf8'), ctx);
  const wywolaj = (akcja, dane) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ akcja }, dane)) } }).tekst);
  const ostatniKod = () => /\b(\d{8})\b/.exec(poczta[poczta.length - 1].body)[1];
  const zaloguj = () => {
    wywolaj('logowanie_start', { email: WLASCICIEL });
    return wywolaj('logowanie_kod', { email: WLASCICIEL, kod: ostatniKod() }).token;
  };
  return { ctx, wywolaj, poczta, arkusze, gh, wlasciwosci, ostatniKod, zaloguj, przesunCzas: (ms) => { czas += ms; }, teraz: () => czas };
}

module.exports = { srodowisko, WLASCICIEL };
