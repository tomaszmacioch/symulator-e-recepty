// Serwer testowy licencji: Kod.gs + Licencje.gs na atrapach Google, zaszyfrowane dane (jak w repozytorium danych).
//   node testy/serwer_licencji_atrapa.js [port]      (domyślnie 8766)
// Trasy: POST /exec (jak Apps Script), GET /dane/<plik>, GET /test/klucz (klucz publiczny),
//        POST /test/admin (akcja administratora z gotową sesją), POST /test/czas?ms=… (przesunięcie zegara serwera),
//        GET /test/licznik (liczba zapytań o klucz danych).
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { srodowisko } = require('./atrapa_gas.js');
const { publikuj } = require('../narzedzia/publikuj_dane.js');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' }
});
const SEKRET = crypto.randomBytes(32).toString('hex');
// Klucz zapisany jednowierszowo z „\n” – tak jak wkleja się go we właściwości skryptu.
const s = srodowisko({ kluczPrywatny: privateKey.replace(/\n/g, '\\n'), sekretDanych: SEKRET });
const KATALOG = fs.mkdtempSync(path.join(os.tmpdir(), 'dane-lic-'));
const manifest = publikuj(path.join(__dirname, '..'), KATALOG, SEKRET, { teraz: new Date(Date.UTC(2026, 11, 6, 12)) });
const token = s.zaloguj();
let licznikKluczy = 0;

const port = Number(process.argv[2] || 8766);
http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*' };
  const json = (obj) => { res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, cors)); res.end(JSON.stringify(obj)); };
  let cialo = '';
  req.on('data', (c) => (cialo += c));
  req.on('end', () => {
    const url = req.url.split('?')[0];
    if (url === '/exec' && req.method === 'POST') {
      if (/"akcja":"klucz_danych"/.test(cialo) && /"wydanie"/.test(cialo)) licznikKluczy++;
      res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, cors));
      return res.end(s.ctx.doPost({ postData: { contents: cialo } }).tekst);
    }
    if (url === '/test/klucz') return json({ klucz: publicKey, wydanie: manifest.wydanie });
    if (url === '/test/licznik') return json({ klucze: licznikKluczy });
    if (url === '/test/admin') return json(s.wywolaj(JSON.parse(cialo).akcja, Object.assign(JSON.parse(cialo), { token })));
    if (url === '/test/czas') { s.przesunCzas(Number(new URL(req.url, 'http://x').searchParams.get('ms'))); return json({ ok: true }); }
    if (url.startsWith('/dane/')) {
      const p = path.join(KATALOG, path.basename(url));
      if (!fs.existsSync(p)) { res.writeHead(404, cors); return res.end(); }
      res.writeHead(200, Object.assign({ 'Content-Type': 'application/octet-stream' }, cors));
      return fs.createReadStream(p).pipe(res);
    }
    res.writeHead(404, cors); res.end();
  });
}).listen(port, () => console.log('serwer licencji (atrapa) na porcie ' + port + ', wydanie ' + manifest.wydanie));
