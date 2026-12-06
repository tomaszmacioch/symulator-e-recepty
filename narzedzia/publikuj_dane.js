#!/usr/bin/env node
/*
 * Szyfrowanie danych programu do publikacji (repozytorium danych, workflow „Publikacja danych”).
 *
 *   DANE_SEKRET=<64 znaki hex> node narzedzia/publikuj_dane.js <katalog_wyjściowy> [--sprawdz]
 *
 * Dla każdego pliku z PLIKI: gzip → AES-256-GCM (dane dodatkowe = nazwa pliku) → <nazwa>.enc
 * Format .enc:  "SER1" (4 B) | IV (12 B) | szyfrogram | znacznik GCM (16 B)
 * Klucz wydania: HMAC-SHA256(DANE_SEKRET, "dane:" + wydanie) – ten sam liczy serwer licencji (Licencje.gs)
 * i podaje go tylko programom z ważną licencją. manifest.json (jawny) podaje wydanie i listę plików.
 *
 * Bez zależności – tylko moduły wbudowane Node.js.
 */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PLIKI = ['symulator_leki.json', 'pacjenci.json', 'symulator_surowce.json', 'symulator_wskazania_chpl.json',
  'symulator_ankiety.json', 'symulator_icd10.json'];
const MAGIA = Buffer.from('SER1', 'ascii');

function kluczWydania(sekretHex, wydanie) {
  return crypto.createHmac('sha256', Buffer.from(sekretHex, 'hex')).update('dane:' + wydanie, 'utf8').digest();
}

function zaszyfruj(dane, klucz, nazwa) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', klucz, iv);
  c.setAAD(Buffer.from(nazwa, 'utf8'));
  const szyfr = Buffer.concat([c.update(zlib.gzipSync(dane, { level: 9 })), c.final()]);
  return Buffer.concat([MAGIA, iv, szyfr, c.getAuthTag()]);
}

function odszyfruj(blob, klucz, nazwa) {
  if (!blob.subarray(0, 4).equals(MAGIA)) throw new Error(nazwa + ': to nie jest plik danych SER1');
  const d = crypto.createDecipheriv('aes-256-gcm', klucz, blob.subarray(4, 16));
  d.setAAD(Buffer.from(nazwa, 'utf8'));
  d.setAuthTag(blob.subarray(blob.length - 16));
  return zlib.gunzipSync(Buffer.concat([d.update(blob.subarray(16, blob.length - 16)), d.final()]));
}

function publikuj(katalogZrodla, katalogWyjscia, sekretHex, opcje) {
  opcje = opcje || {};
  if (!/^[0-9a-fA-F]{64}$/.test(sekretHex || '')) throw new Error('DANE_SEKRET: wymagane 64 znaki szesnastkowe (32 bajty).');
  const tresci = PLIKI.map((n) => {
    const d = fs.readFileSync(path.join(katalogZrodla, n));
    JSON.parse(d.toString('utf8'));   // tylko poprawny JSON trafia do publikacji
    return d;
  });
  const skrot = crypto.createHash('sha256');
  tresci.forEach((d, i) => skrot.update(PLIKI[i]).update(d));
  const teraz = opcje.teraz || new Date();
  const wydanie = teraz.toISOString().replace(/[-:]/g, '').replace('T', '-').substr(0, 15) + '-' + skrot.digest('hex').substr(0, 8);
  const klucz = kluczWydania(sekretHex, wydanie);
  fs.mkdirSync(katalogWyjscia, { recursive: true });
  const manifest = { schemat: 'symulator-dane/1', wydanie, utworzono: teraz.toISOString(), pliki: {} };
  PLIKI.forEach((n, i) => {
    const blob = zaszyfruj(tresci[i], klucz, n);
    fs.writeFileSync(path.join(katalogWyjscia, n + '.enc'), blob);
    manifest.pliki[n] = { plik: n + '.enc', rozmiar: blob.length, jawny: tresci[i].length };
    if (opcje.sprawdz && !odszyfruj(blob, klucz, n).equals(tresci[i])) throw new Error('Kontrola odszyfrowania nie powiodła się: ' + n);
  });
  fs.writeFileSync(path.join(katalogWyjscia, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  return manifest;
}

module.exports = { PLIKI, kluczWydania, zaszyfruj, odszyfruj, publikuj };

if (require.main === module) {
  const arg = process.argv.slice(2);
  const wyjscie = arg.find((a) => !a.startsWith('--'));
  if (!wyjscie) { console.error('Użycie: DANE_SEKRET=… node narzedzia/publikuj_dane.js <katalog_wyjściowy> [--sprawdz]'); process.exit(2); }
  try {
    const m = publikuj(path.join(__dirname, '..'), wyjscie, (process.env.DANE_SEKRET || '').trim(), { sprawdz: arg.includes('--sprawdz') });
    const razem = Object.values(m.pliki).reduce((s, p) => s + p.rozmiar, 0);
    console.log('Wydanie ' + m.wydanie + ': ' + PLIKI.length + ' plików, ' + (razem / 1048576).toFixed(1) + ' MB po kompresji i szyfrowaniu.');
  } catch (e) {
    console.error('Błąd: ' + e.message);
    process.exit(1);
  }
}
