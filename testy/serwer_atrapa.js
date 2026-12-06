// Lokalny serwer testowy: atrapa Apps Script (POST/GET /exec) + pliki repozytorium + podgląd poczty (/poczta).
// node testy/serwer_atrapa.js [port]
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { srodowisko } = require('./atrapa_gas.js');
// Klucze licencji (testowe, nowe przy każdym starcie) – panel może wydawać licencje.
const klucze = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const s = srodowisko({ kluczPrywatny: klucze.privateKey, sekretDanych: crypto.randomBytes(32).toString('hex') });
s.gh.plik = fs.readFileSync(path.join(__dirname, '../pacjenci.json'), 'utf8');
s.gh.sha = 'start';
const KORZEN = path.join(__dirname, '..');
const port = Number(process.argv[2] || 8765);
http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*' };
  if (req.url.startsWith('/exec')) {
    let cialo = '';
    req.on('data', (c) => (cialo += c));
    req.on('end', () => {
      const wynik = req.method === 'POST' ? s.ctx.doPost({ postData: { contents: cialo } }) : s.ctx.doGet();
      res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, cors));
      res.end(wynik.tekst);
    });
    return;
  }
  if (req.url === '/klucz-publiczny') { res.writeHead(200, Object.assign({ 'Content-Type': 'text/plain' }, cors)); return res.end(klucze.publicKey); }
  if (req.url === '/poczta') { res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, cors)); return res.end(JSON.stringify(s.poczta)); }
  if (req.url === '/github') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ plik: JSON.parse(s.gh.plik), commity: s.gh.commity })); }
  const p = path.join(KORZEN, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(KORZEN) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html; charset=utf-8' : p.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(port, () => console.log('atrapa na porcie ' + port));
