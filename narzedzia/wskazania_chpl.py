#!/usr/bin/env python3
"""Wskazania z ChPL (punkt 4.1) dla leków refundowanych „we wszystkich zarejestrowanych wskazaniach”.

Uruchamiany na GitHubie (workflow „Wskazania z ChPL”), bo wymaga internetu:
  1. z symulator_leki.json wybiera produkty, których refundowane opakowania mają w obwieszczeniu
     wskazanie „We wszystkich zarejestrowanych wskazaniach na dzień wydania decyzji”;
  2. pobiera ich ChPL (PDF z Rejestru Produktów Leczniczych lub EMA) – każdy adres raz;
  3. wycina punkt 4.1 „Wskazania do stosowania” (pdftotext z poppler-utils) i dzieli go na wskazania;
  4. zapisuje wskazania_chpl.json (schemat symulator-wskazania-chpl/1):

  {"meta": {...},
   "chpl": {"<adres ChPL>": {"status": "ok"|"brak_4_1"|"blad_pobierania"|..., "tekst": "<pkt 4.1>",
                             "wskazania": [{"t": "...", "wiek": "dorosli"|"dzieci"|""}]}},
   "produkty": {"<id produktu>": "<adres ChPL>"}}

Użycie: python narzedzia/wskazania_chpl.py [symulator_leki.json] [wskazania_chpl.json] [--limit N]
Wznawianie: wpisy „ok” z istniejącego pliku wynikowego nie są pobierane ponownie (chyba że --od-nowa).
"""
import concurrent.futures as cf
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request

FRAZA = re.compile(r'wszystkich\s+zarejestrowanych\s+wskazaniach', re.I)
UA = 'Mozilla/5.0 (symulator-e-recepty; training tool; https://github.com/tomaszmacioch/symulator-e-recepty)'


def wybierz(leki):
    produkty = {}
    for p in leki['produkty']:
        if not p.get('chpl'):
            continue
        for o in p.get('op', []):
            r = o.get('r')
            if r and any(FRAZA.search(w.get('t', '')) for z in r.get('poz', []) for w in z.get('w', [])):
                produkty[str(p['id'])] = p['chpl']
                break
    return produkty


def pobierz(url, proby=4):
    ostatni = None
    for i in range(proby):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/pdf,*/*'})
            with urllib.request.urlopen(req, timeout=90) as odp:
                dane = odp.read()
            if not (b'%PDF' in dane[:4096] or dane.startswith(b'PK') or dane.startswith(b'\xd0\xcf\x11\xe0')):
                raise ValueError('nieznany format pliku: ' + repr(dane[:40]))
            return dane
        except Exception as e:  # noqa: BLE001 – każdy błąd sieci ponawiamy
            ostatni = e
            time.sleep(2 * (i + 1))
    raise RuntimeError(f'{type(ostatni).__name__}: {ostatni}')


def tekst_dokumentu(dane):
    """Tekst ChPL: PDF (pdftotext), DOCX (word/document.xml) albo DOC (antiword)."""
    if dane.startswith(b'PK'):
        import io
        import zipfile
        import xml.etree.ElementTree as ET
        W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
        with zipfile.ZipFile(io.BytesIO(dane)) as z:
            root = ET.fromstring(z.read('word/document.xml'))
        linie = []
        for par in root.iter(W + 'p'):
            t = ''.join(x.text or '' for x in par.iter(W + 't'))
            num = par.find('.//' + W + 'numPr') is not None
            linie.append(('• ' if num and t.strip() else '') + t)
        return '\n'.join(linie)
    if dane.startswith(b'\xd0\xcf\x11\xe0'):
        with tempfile.NamedTemporaryFile(suffix='.doc', delete=False) as f:
            f.write(dane)
            sciezka = f.name
        try:
            wynik = subprocess.run(['antiword', '-w', '0', sciezka], capture_output=True, timeout=120)
            return wynik.stdout.decode('utf-8', 'replace')
        finally:
            os.unlink(sciezka)
    return tekst_pdf(dane)


def tekst_pdf(dane):
    with tempfile.NamedTemporaryFile(suffix='.pdf', delete=False) as f:
        f.write(dane)
        sciezka = f.name
    try:
        # bez -layout: tekst w kolejności czytania; ChPL ma 4.1 na pierwszych stronach
        wynik = subprocess.run(['pdftotext', '-enc', 'UTF-8', '-l', '12', sciezka, '-'], capture_output=True, timeout=120)
        return wynik.stdout.decode('utf-8', 'replace')
    finally:
        os.unlink(sciezka)


POCZATEK = re.compile(r'^\s*4\.1\.?\s*(Wskazania\s+do\s+stosowania|Wskazania)\b.*$', re.I | re.M)
KONIEC = re.compile(r'^\s*4\.2\.?\s*(Dawkowanie|Dawkowanie\s+i\s+spos[oó]b\s+podawania)\b', re.I | re.M)
# zapasowe: nagłówek rozbity na kilka linii („4.1” / „Wskazania do stosowania”) albo wielkimi literami
POCZATEK2 = re.compile(r'(?<![\w.])4\s?\.\s?1\.?\s*W\s*S?\s*kazania(?:\s+do\s+stosowania)?', re.I)
KONIEC2 = re.compile(r'(?<![\w.])4\s?\.\s?2\.?\s*Dawkowanie', re.I)


# początek punktu 4.2, gdy jego nagłówek nie został rozpoznany (dawkowanie „wpada” do wskazań)
STOP = re.compile(r'^\s*(?:4\.2\.?\s+Dawkowanie\b|Dawkowanie\b|Dawka\s+(?:początkowa|zalecana|dobowa)|Sposób\s+podawania|Dawki\s+\w+\s+należy\s+ustalać)', re.M)


def wytnij_41(tekst):
    m = POCZATEK.search(tekst)
    k = KONIEC.search(tekst, m.end()) if m else None
    if not m:
        m = POCZATEK2.search(tekst)
        k = KONIEC2.search(tekst, m.end()) if m else None
    if not m:
        # układ „4. 4.1 SZCZEGÓŁOWE DANE KLINICZNE Wskazania do stosowania …” – numery oddzielone od tytułów
        m = re.search(r'Wskazania\s+do\s+stosowania', tekst, re.I)
        if not m:
            return None
        k = re.search(r'Dawkowanie\s+i\s+spos[oó]b\s+podawania|(?<![\w.])4\.\s?2\.?\s', tekst[m.end():], re.I)
        if k:
            k = re.compile(r'(?s).').search(tekst, m.end() + k.start())
    fragment = tekst[m.end(): k.start() if k else m.end() + 6000]
    fragment = re.sub(r'\f', '\n', fragment)
    stop = STOP.search(fragment)
    if stop:
        fragment = fragment[:stop.start()]
    fragment = re.sub(r'^\s*\d+\s*$', '', fragment, flags=re.M)              # numery stron
    fragment = re.sub(r'[ \t]+', ' ', fragment)
    fragment = re.sub(r'\n{3,}', '\n\n', fragment)
    return fragment.strip()


ZNAKI_PUNKTOW = '•●▪◦■□➢►\uf0b7\uf0a7\uf02d\uf0d8\uf076\uf0fc'
PUNKT = re.compile(r'^\s*(?:[' + ZNAKI_PUNKTOW + r'\-–—]|\d+[.)]|[a-z][.)]|\(\w\))\s*')
NIE_WSKAZANIE = re.compile(r'^(?:Należy|Decyzj|Patrz|Zob\.|Informacje|Przed\s+rozpoczęciem|Podczas|Leczenie\s+powinno\s+być\s+rozpoczynane|Stosowanie\s+produktu)', re.I)
DOROSLI = re.compile(r'doros[łl]', re.I)
DZIECI = re.compile(r'dziec|dzieci|młodzież|pediatr|noworod|niemowl', re.I)
WSTEP_PRODUKTU = re.compile(r'^(?:Produkt(?:\s+leczniczy)?\s+)?(?:[\w\-®/]+\s+){0,5}?(?:jest|są)\s+wskazan[yae]\s+(?:do\s+stosowania\s+)?', re.I)


ODNOSNIK = re.compile(r'\s*\((?=[^()]*\b(?:patrz|zob\.?|zobacz)\b)[^()]*\bpunkt\w*[^()]*\)'
                      r'|[,;]?\s*\b(?:patrz|zob\.?|zobacz)\s+(?:także\s+|również\s+)?punkt\w*\s+[\d.,\s]*(?:(?:i|oraz)\s+(?:punkt\w*\s+)?[\d.]+)?', re.I)


def bez_odnosnikow(t):
    """Usuwa odsyłacze do innych punktów ChPL, np. „(patrz punkt 5.1)”, „(patrz punkty 4.2, 4.4 i 5.1)”."""
    t = ODNOSNIK.sub('', t)
    t = re.sub(r'\s*\((?:patrz|zob\.?|zobacz)\b[^()]*$', '', t, flags=re.I)        # urwany odsyłacz na końcu
    return re.sub(r'\s+([,.;:])', r'\1', re.sub(r'\s{2,}', ' ', t)).strip()


def wiek(t):
    """dorosli / dzieci – gdy tekst wspomina tylko jedną grupę wiekową; '' gdy obie albo żadną."""
    d, k = bool(DOROSLI.search(t)), bool(DZIECI.search(t))
    return 'dorosli' if d and not k else 'dzieci' if k and not d else ''


def _koniec_zdania(t):
    return t.rstrip().endswith(('.', ':', ';'))


def srednik_poza_nawiasem(t):
    """Podział po średniku tylko poza nawiasami: „(w okresach zaostrzenia; długotrwałe leczenie…)” zostaje razem."""
    czesci, glebokosc, start = [], 0, 0
    for i, z in enumerate(t):
        if z in '([':
            glebokosc += 1
        elif z in ')]':
            glebokosc = max(0, glebokosc - 1)
        elif z == ';' and glebokosc == 0:
            czesci.append(t[start:i]); start = i + 1
    czesci.append(t[start:])
    return czesci


WSTEP_Z_PACJENTOW = re.compile(r'(?:sercowo-naczyniow.*|w skojarzeniu)\s+z$')


def scal_zawieszone(wynik):
    """Audyt ankiet 06.12.2026: punkty listy „…u pacjentów z: – jawną chorobą miażdżycową … lub – cukrzycą …”
    tracą wstęp i rozpadają się na dwie „choroby” w narzędniku. Pozycja kończąca się na „lub” łączy się z następną,
    a wstęp zakończony na „z” (zapobieganie sercowo-naczyniowe) wraca do treści."""
    out = []
    for w in wynik:
        if out and re.search(r'\b(lub|oraz)$', out[-1]['t']) and w.get('wstep') == out[-1].get('wstep'):
            dalej = re.sub(r'^[ivxIVX]+\)\s*', '', w['t'])
            out[-1]['t'] += ' ' + dalej[:1].lower() + dalej[1:]
            continue
        out.append(dict(w))
    for w in out:
        if w.get('wstep') and WSTEP_Z_PACJENTOW.search(w['wstep']):
            pre = re.split(r'(?<=[.:])\s+', w['wstep'].strip())[-1]                # tylko ostatnie zdanie wstępu
            t = pre + ' ' + w['t'][:1].lower() + w['t'][1:]
            w['t'] = t[:1].upper() + t[1:]
            w['wiek'] = wiek(w['t'])
    return out


def podziel(fragment):
    """Dzieli tekst 4.1 na wskazania.
    Linie łączone w bloki (zdania/punkty); nowy blok zaczyna punktor, pusta linia albo wielka litera po końcu zdania.
    Krótkie nagłówki bez kropki (np. „Nadciśnienie tętnicze”) są pomijane; zdanie zakończone dwukropkiem jest
    wstępem do kolejnych punktów. Początek „Produkt X jest wskazany …” jest obcinany (jak w gabinecie)."""
    fragment = re.sub(r'\s+([' + ZNAKI_PUNKTOW + r'])\s*', r'\n\1 ', fragment)
    fragment = re.sub(r':\s+-\s+', ':\n- ', fragment)
    bloki, biezacy, pusta = [], [], False
    for surowa in fragment.split('\n'):
        l = surowa.strip()
        if not l:
            pusta = True
            continue
        naglowek = (len(biezacy) == 1 and len(biezacy[0]) < 70 and not _koniec_zdania(biezacy[0]) and biezacy[0][:1].isupper())
        nowy = (not biezacy or PUNKT.match(l) or pusta or (_koniec_zdania(biezacy[-1]) and l[:1].isupper()) or (naglowek and l[:1].isupper()) or bool(NIE_WSKAZANIE.match(l)))
        if nowy and biezacy:
            bloki.append(biezacy)
            biezacy = []
        biezacy.append(l)
        pusta = False
    if biezacy:
        bloki.append(biezacy)
    teksty = [re.sub(r'(\w)- (\w)', r'\1\2', re.sub(r'\s+', ' ', ' '.join(b)).strip()) for b in bloki]
    wynik, wstep = [], ''
    for i, t in enumerate(teksty):
        punkt = bool(PUNKT.match(t))
        czysty = PUNKT.sub('', t).strip()
        if len(czysty) < 4:
            continue
        nast = PUNKT.sub('', teksty[i + 1]).strip() if i + 1 < len(teksty) else ''
        if (not punkt and len(czysty) < 80 and not _koniec_zdania(czysty) and nast and (_koniec_zdania(nast) or len(nast) >= 80)
                and not NIE_WSKAZANIE.match(nast)):
            continue                                                            # nagłówek sekcji przed zdaniem
        if czysty.endswith(':'):
            wstep = bez_odnosnikow(czysty).rstrip(':').strip()
            continue
        if len(czysty) < 15 and t.strip()[:1].islower():
            continue                                                            # urwany fragment zdania
        if not punkt:
            wstep = ''
        czysty = bez_odnosnikow(czysty).rstrip(' ;,.')
        if (not re.search(r'[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]{3}', czysty) or NIE_WSKAZANIE.match(czysty)
                or re.match(r'^(Dorośli|Dzieci|Młodzież|Dzieci i młodzież|Pacjenci w podeszłym wieku|Populacja dziecięca|Wszystkie wskazania)$', czysty, re.I)):
            continue
        bez = WSTEP_PRODUKTU.sub('', czysty, count=1) if WSTEP_PRODUKTU.match(czysty[:120]) else czysty
        if len(bez) >= 10:
            czysty = bez
        czysty = czysty[:1].upper() + czysty[1:]
        czesci = [c.strip(' ;,.') for c in srednik_poza_nawiasem(czysty)] if ';' in czysty else [czysty]
        if len(czesci) > 1 and any(len(c) < 4 for c in czesci):
            czesci = [czysty]
        for c in czesci:
            c = c[:1].upper() + c[1:]
            poz = {'t': c, 'wiek': wiek(c + ' ' + wstep)}
            if punkt and wstep:
                poz['wstep'] = wstep
            wynik.append(poz)
    wynik = scal_zawieszone(wynik)
    if not wynik:                                                               # nic nie przeszło filtrów – pierwszy blok tekstu
        pierwszy = next((PUNKT.sub('', t).strip(' ;,.:') for t in teksty if re.search(r'[A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż]{3}', t)), '')
        if pierwszy:
            wynik.append({'t': pierwszy[:1].upper() + pierwszy[1:], 'wiek': wiek(pierwszy)})
    return wynik


# ------------------------------------------------------------- korekty ręczne (audyt ankiet 06.12.2026)
KOREKTY = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wskazania_chpl_korekty.json')


def idw(t):
    return 'W' + hashlib.sha1(t.encode('utf-8')).hexdigest()[:10]


# Zdania z pkt 4.1, które nie są wskazaniem, lecz zaleceniem/ostrzeżeniem – trafiają do uwag produktu (decyzja 06.12.2026)
UWAGA_AUTO = re.compile(
    r'^(?:Uwaga\b|UWAGA\b|Podejmując decyzję|Przy podejmowaniu decyzji|Leczenie można (?:rozpocząć|wdrożyć)|Jednak(?:że)?,? po ich otrzymaniu'
    r'|Po uzyskaniu wyniku|Planując zastosowanie|Doświadczeni[ae] (?:dotyczące|w) |Brak jest szerszych doświadczeń'
    r'|Leczenie (?:dzieci )?(?:powinni|należy prowadzić|powinno być prowadzone)'
    r'|.{0,80}\bnie (?:jest|są) (?:lekiem odpowiednim|odpowiedni(?:e|m)? do|skuteczn[ya]? w|przeznaczon[ey] do)'
    r'|.{0,80}należy (?:stosować|podawać) zgodnie z (?:oficjaln|lokaln)'
    r'|.{0,60}\bnależy stosować wyłącznie w leczeniu ciężkich'
    r'|U chorych (?:na zapalenie wsierdzia lub posocznicę|z posocznicą) zaleca się'
    r'|Zastosowanie (?:produktu|klindamycyny) w postaci dożylnej)')


def zastosuj_korekty(url, wskazania, korekty):
    """Korekty podziału pkt 4.1 z pliku wskazania_chpl_korekty.json.
    dokumenty[nr ChPL] – pełna lista wskazań i uwag (zastępuje podział automatyczny);
    wskazania[id] – akcja dla jednego wskazania (wszędzie, gdzie występuje):
      uwaga   – zdanie nie jest wskazaniem (ostrzeżenie, zalecenie) → uwagi produktu,
      usun    – pominięcie (śmieć, duplikat),
      zastap  – lista tekstów; tekst zaczynający się od „UWAGA: ” trafia do uwag,
      dolacz  – dopisanie do poprzedniego wskazania (pole „lacznik”, domyślnie spacja),
      prefiks – dopisanie początku zdania (np. „W dwuskładnikowej terapii doustnej w skojarzeniu z ”),
      kontekst – nagłówek populacji („u dzieci w wieku powyżej 1 roku…”) dopisywany do kolejnych wskazań dokumentu;
                 w „zastap” pozycja „KONTEKST: …” ustawia go w środku listy, „@” = tekst oryginalny,
      zostaw  – bez zmian (uwaga audytu rozstrzygnięta w ankiecie).
    Zwraca (wskazania, uwagi)."""
    nr = url.rstrip('/').split('/')[-2] if url.rstrip('/').endswith('characteristic') else url
    dok = korekty.get('dokumenty', {}).get(nr)
    if dok:
        return [{'t': t, 'wiek': wiek(t)} for t in dok['wskazania']], list(dok.get('uwagi', []))
    out, uwagi, kontekst = [], [], ''

    def dodaj(t):
        t = re.sub(r'^[−–\-\u00ad]\s+', '', t.strip())                         # punktor „− ” na początku
        t = t[:1].upper() + t[1:]
        if kontekst:
            t += ' – ' + kontekst
        out.append({'t': t, 'wiek': wiek(t)})

    for w in wskazania:
        k = korekty.get('wskazania', {}).get(idw(w['t']))
        akcja = k['akcja'] if k else ('uwaga' if UWAGA_AUTO.match(w['t']) else '')
        k = k or {}
        if akcja == 'uwaga':
            uwagi.append(k.get('tekst') or w['t'])
        elif akcja == 'usun':
            continue
        elif akcja == 'kontekst':                        # nagłówek populacji: dopisywany do kolejnych wskazań
            kontekst = k.get('tekst', '')
        elif akcja == 'zastap':
            for t in k['tekst']:
                if t.startswith('UWAGA: '):
                    uwagi.append(t[7:])
                elif t.startswith('KONTEKST:'):
                    kontekst = t[9:].strip()
                else:
                    dodaj(w['t'] if t == '@' else t)
        elif akcja == 'prefiks':
            dodaj(k['tekst'] + w['t'][:1].lower() + w['t'][1:])
        elif akcja == 'dolacz' and out:
            t = w['t']
            out[-1]['t'] += k.get('lacznik', ' ') + t[:1].lower() + t[1:]
            out[-1]['wiek'] = wiek(out[-1]['t'])
        else:
            dodaj(w['t'])
    return out, uwagi


def przetworz(url):
    try:
        dane = pobierz(url)
    except Exception as e:  # noqa: BLE001
        return url, {'status': 'blad_pobierania', 'blad': str(e)[:300]}
    try:
        tekst = tekst_dokumentu(dane)
    except Exception as e:  # noqa: BLE001
        return url, {'status': 'blad_pdf', 'blad': str(e)[:300]}
    if len(tekst.strip()) < 200:
        return url, {'status': 'brak_tekstu', 'blad': 'PDF bez warstwy tekstowej (skan?)'}
    fr = wytnij_41(tekst)
    if not fr:
        i = re.search(r'wskaz', tekst, re.I)
        j = re.search(r'4\s*[.,]\s*1', tekst)
        return url, {'status': 'brak_4_1', 'poczatek': tekst[:600], 'okolica_wskaz': tekst[max(0, i.start() - 200): i.start() + 400] if i else '',
                     'okolica_41': tekst[max(0, j.start() - 100): j.start() + 300] if j else '', 'dlugosc': len(tekst)}
    return url, {'status': 'ok', 'tekst': fr[:8000], 'wskazania': podziel(fr)}


def plik_symulatora(dane, cel):
    """Wersja dla programu (bez surowego tekstu): {id produktu: [[wskazanie, wiek], ...]} – tylko udane ekstrakcje."""
    w, u = {}, {}
    for pid, url in dane['produkty'].items():
        c = dane['chpl'].get(url, {})
        if c.get('status') == 'ok' and c.get('wskazania'):
            w[pid] = [[x['t'], x.get('wiek', '')] for x in c['wskazania']]
            if c.get('uwagi'):
                u[pid] = c['uwagi']
    wynik = {'meta': {'schemat': 'symulator-wskazania-chpl-min/1', 'utworzono': dane['meta'].get('utworzono', ''),
                      'produkty': len(w), 'zrodlo': 'ChPL pkt 4.1 (RPL/EMA)'}, 'w': w, 'u': u}
    with open(cel, 'w', encoding='utf-8') as f:
        json.dump(wynik, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print(f'{cel}: {len(w)} produktów')


def main():
    if '--przelicz' in sys.argv:                 # bez pobierania: ponowny podział zapisanych tekstów pkt 4.1
        with open('wskazania_chpl.json', encoding='utf-8') as f:
            dane = json.load(f)
        korekty = json.load(open(KOREKTY, encoding='utf-8')) if os.path.exists(KOREKTY) else {}
        for url, c in dane['chpl'].items():
            if c.get('status') == 'ok':
                st = STOP.search(c['tekst'])
                c['wskazania'], c['uwagi'] = zastosuj_korekty(url, podziel(c['tekst'][:st.start()] if st else c['tekst']), korekty)
                if not c['uwagi']:
                    del c['uwagi']
        with open('wskazania_chpl.json', 'w', encoding='utf-8') as f:
            json.dump(dane, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
        plik_symulatora(dane, 'symulator_wskazania_chpl.json')
        return
    if '--tylko-symulator' in sys.argv:          # bez pobierania: wskazania_chpl.json → symulator_wskazania_chpl.json
        with open('wskazania_chpl.json', encoding='utf-8') as f:
            plik_symulatora(json.load(f), 'symulator_wskazania_chpl.json')
        return
    arg = [a for a in sys.argv[1:] if not a.startswith('--')]
    zrodlo = arg[0] if arg else 'symulator_leki.json'
    cel = arg[1] if len(arg) > 1 else 'wskazania_chpl.json'
    limit = None
    if '--limit' in sys.argv:
        limit = int(sys.argv[sys.argv.index('--limit') + 1])
    with open(zrodlo, encoding='utf-8') as f:
        leki = json.load(f)
    produkty = wybierz(leki)
    adresy = sorted(set(produkty.values()))
    stary = {}
    if os.path.exists(cel) and '--od-nowa' not in sys.argv:
        with open(cel, encoding='utf-8') as f:
            stary = json.load(f).get('chpl', {})
    do_pobrania = [u for u in adresy if stary.get(u, {}).get('status') != 'ok']
    if limit:
        do_pobrania = do_pobrania[:limit]
    print(f'Produkty: {len(produkty)}, ChPL: {len(adresy)}, do pobrania: {len(do_pobrania)}', flush=True)
    wynik = {u: stary[u] for u in adresy if u in stary}
    with cf.ThreadPoolExecutor(max_workers=4) as pula:
        for i, (url, w) in enumerate(pula.map(przetworz, do_pobrania), 1):
            wynik[url] = w
            if i % 50 == 0 or w['status'] != 'ok':
                print(f'[{i}/{len(do_pobrania)}] {w["status"]} {url} {w.get("blad", "")}', flush=True)
    korekty = json.load(open(KOREKTY, encoding='utf-8')) if os.path.exists(KOREKTY) else {}
    for url, c in wynik.items():                 # korekty ręczne także po pobraniu (nowe ChPL zostają bez zmian)
        if c.get('status') == 'ok':
            st = STOP.search(c['tekst'])
            c['wskazania'], uw = zastosuj_korekty(url, podziel(c['tekst'][:st.start()] if st else c['tekst']), korekty)
            c.pop('uwagi', None)
            if uw:
                c['uwagi'] = uw
    statusy = {}
    for w in wynik.values():
        statusy[w['status']] = statusy.get(w['status'], 0) + 1
    dane = {
        'meta': {'schemat': 'symulator-wskazania-chpl/1', 'utworzono': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                 'zrodlo_leki': leki.get('meta', {}), 'produkty': len(produkty), 'chpl': len(adresy), 'statusy': statusy},
        'chpl': {u: wynik[u] for u in sorted(wynik)},
        'produkty': dict(sorted(produkty.items())),
    }
    with open(cel, 'w', encoding='utf-8') as f:
        json.dump(dane, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print('Statusy:', statusy)
    plik_symulatora(dane, os.path.join(os.path.dirname(os.path.abspath(cel)), 'symulator_wskazania_chpl.json'))


if __name__ == '__main__':
    main()
