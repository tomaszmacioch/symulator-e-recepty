#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Symulator e-recepty — konwersja danych źródłowych do bazy leków symulatora.

Wejście (te same pliki co dla RefundLek):
  1. załącznik do obwieszczenia MZ o lekach refundowanych (XLSX),
  2. pełny eksport Rejestru Produktów Leczniczych (XML, schemat eksport-danych-v6.0.0).

Wyjście: symulator_leki.json — baza zorganizowana jak w module recept:
  produkt (nazwa, moc, postać, podmiot, substancje, kategoria dostępności…)
    └─ opakowania (GTIN, opis, liczba jednostek, kategoria dostępności)
         └─ refundacja (cena detaliczna, limit, grupa limitowa, wykazy D1/D2/E/G,
              poziomy odpłatności z dopłatą i wskazaniami).

Różnice względem leki.json z RefundLek: zachowane GTIN, kategoria dostępności
(Rp/Rpz/Rpw/OTC/Lz — Rpw = środki odurzające), rozdzielone nazwa/moc/postać,
podmiot odpowiedzialny, substancje z ilościami, drogi podania, ATC, link do ulotki,
grupa limitowa, cena detaliczna i limit jako liczby, wskazania rozbite na pozycje
(z poziomem i dopłatą), wstępnie rozpoznane ograniczenia wieku i kody ICD-10
znalezione w treści wskazań (tryb „kadłubkowy” — do weryfikacji).

Użycie:
    python konwersja_symulator.py obwieszczenie.xlsx --rpl rpl.xml [symulator_leki.json]
        [--chpl-uzupelnienie brakujace_chpl.xlsx] [--data-obwieszczenia "16 września 2026"]

Wymaga: pandas, openpyxl
"""

import sys, os, re, json, datetime
from collections import defaultdict

SCHEMAT = 'symulator-leki/1'
NS = '{http://rejestry.ezdrowie.gov.pl/rpl/eksport-danych-v6.0.0}'


# ---------------------------------------------------------------- pomocnicze
def gtin(v):
    """Normalizacja kodu GTIN: same cyfry, bez wiodących zer i artefaktu '.0'
    (identycznie jak w konwersja_excel_do_json.py z RefundLek)."""
    s = '' if v is None else str(v).strip()
    if s.endswith('.0'):
        s = s[:-2]
    return re.sub(r'\D', '', s).lstrip('0')


def kwota(s):
    """'1 234,56' -> 1234.56; pusty/nieczytelny -> None."""
    s = (s or '').replace('\xa0', '').replace(' ', '').replace(',', '.').strip()
    try:
        return round(float(s), 2) if s else None
    except ValueError:
        return None


def czysc(s):
    return re.sub(r'\s+', ' ', (s or '').replace('\xa0', ' ')).strip()


def grupa_limitowa(v):
    """'149.1, Opioidowe leki …' -> ('149.1', 'Opioidowe leki …')."""
    s = czysc(v)
    m = re.match(r'^\s*(\d+(?:\.\d+)*)\s*,\s*(.*)$', s)
    return (m.group(1), m.group(2)) if m else ('', s)


# Kody ICD-10 występują w obwieszczeniu tylko czasem (np. „F21; F22 wg ICD-10”).
RE_ICD = re.compile(r'\b([A-TV-Z]\d{2}(?:\.\d{1,2})?)\b')


def kody_icd(tekst):
    if 'ICD' not in tekst.upper():
        return []
    return sorted(set(RE_ICD.findall(tekst)))


def wiek(tekst):
    """Wstępna (heurystyczna) klasyfikacja ograniczenia wieku wskazania:
    'dorosli' (>=18), 'dzieci' (<18) albo '' (brak/niejasne). Do weryfikacji."""
    t = tekst.lower()
    if re.search(r'u doros|powyżej 18|od 18|po ukończeniu 18|dorosłych pacjent', t):
        return 'dorosli'
    if re.search(r'do 18 r|do ukończenia 18|poniżej 18|u dzieci', t):
        return 'dzieci'
    return ''


def rozbij_wskazania(tekst):
    """'<1>A;\\n<2>B' -> ['A', 'B']; tekst bez numeracji -> [tekst]."""
    t = (tekst or '').strip()
    if not t:
        return []
    if re.search(r'<\d+>', t):
        czesci = [czysc(c).rstrip(';').strip() for c in re.split(r'<\d+>', t)]
        return [c for c in czesci if c]
    return scal_fragmenty(podziel_srednikami(czysc(t)))


# Wyliczenie otwarte w poprzedniej pozycji („takim jak”, „z którąkolwiek z poniższych cech”, dwukropek) –
# kolejne pozycje zaczynające się małą literą to jego elementy, nie osobne wskazania (audyt ankiet 06.12.2026:
# czynniki ryzyka w AF, wyłączenia CAD/PAD, „pacjenci leczeni już statynami i ezetymibem”).
OTWARTA_LISTA = re.compile(r'takim jak|takich jak|z którąkolwiek z poniższych|z poniższych cech', re.I)
DALSZA_POPULACJA = re.compile(r'^(pacjenci|chorzy) ')   # „…złożonych: pacjenci A; pacjenci B” – druga populacja tego samego wskazania


def scal_fragmenty(czesci, tekst=lambda x: x, polacz=None):
    wynik, otwarta = [], False
    for c in czesci:
        t = tekst(c)
        if wynik and ((otwarta and t[:1].islower()) or (DALSZA_POPULACJA.match(t) and ':' in tekst(wynik[-1]))):
            wynik[-1] = polacz(wynik[-1], c) if polacz else wynik[-1] + '; ' + c
            continue
        wynik.append(c)
        otwarta = bool(OTWARTA_LISTA.search(t))
    return wynik


def podziel_srednikami(t):
    """'A; B; C' -> ['A', 'B', 'C'], ale listy kodów ICD ('F21; F22 wg ICD-10')
    i krótkie fragmenty zostają doklejone do poprzedniej pozycji."""
    wynik = []
    for c in [x.strip() for x in t.split(';')]:
        if not c:
            continue
        if wynik and (len(c) < 12 or re.fullmatch(r'[A-Z]\d{2}(\.\d{1,2})?.*', c)):
            wynik[-1] += '; ' + c
        else:
            wynik.append(c)
    return wynik


KONIEC_CHPL = re.compile(r'\s*[-–]?\s*w przypadkach innych niż (?:określone |określono |wymienione )?w ChPL\s*$', re.I)


def porzadkuj(t):
    """Jak w gabinecie: bez końcowego '- w przypadkach innych niż określone w ChPL', od wielkiej litery."""
    t = KONIEC_CHPL.sub('', t).strip()
    return t[:1].upper() + t[1:]


def wskazania(n, o):
    wynik = []
    for t in [porzadkuj(x) for x in rozbij_wskazania(n) if x.strip().lower() != 'x']:   # „x” = brak wskazania na tym poziomie
        wynik.append({'t': t, 'poza': False, 'wiek': wiek(t), 'icd': kody_icd(t)})
    for t in [porzadkuj(x) for x in rozbij_wskazania(o) if x.strip().lower() != 'x']:
        wynik.append({'t': t, 'poza': True, 'wiek': wiek(t), 'icd': kody_icd(t)})
    return wynik


# ------------------------------------------------------------- obwieszczenie
def wczytaj_obwieszczenie(src):
    import pandas as pd
    import openpyxl

    a1 = pd.read_excel(src, sheet_name='A1', header=1, dtype=str).fillna('')
    a1 = a1.iloc[:, :17]
    a1.columns = ['lp', 'b', 'c', 'd', 'gtin', 'od', 'okres', 'gl', 'czn', 'ucz', 'chb',
                  'cd', 'lim', 'n', 'o', 'p', 'q']
    a1 = a1[(a1['b'] != '') | (a1['c'] != '')]

    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
    zrodlo = czysc(str(wb['A1'].cell(row=1, column=1).value or ''))

    def gtiny(arkusz, kol_uwag=None):
        if arkusz not in wb.sheetnames:
            print(f'UWAGA: brak arkusza {arkusz} w załączniku.')
            return {}
        df = pd.read_excel(src, sheet_name=arkusz, header=1, dtype=str).fillna('')
        wynik = {}
        for _, r in df.iterrows():
            g = gtin(r.iloc[4])
            if g:
                wynik[g] = czysc(r.iloc[kol_uwag]) if kol_uwag is not None and df.shape[1] > kol_uwag else ''
        return wynik

    d1 = gtiny('D1')          # art. 43a ust. 1 pkt 1 — osoby do 18 r.ż. (uprawnienie DZ)
    d2 = gtiny('D2', 5)       # art. 43a ust. 1 pkt 2 — osoby 65+ (uprawnienie S), z uwagami
    e = gtiny('E')            # art. 43b — kobiety w ciąży (uprawnienie C)
    g1 = gtiny('G1')          # „Polski produkt” (flaga PL)
    g2 = gtiny('G2')

    ref = {}                  # gtin -> dane refundacji (wiele wierszy A1 = wiele poziomów)
    for _, r in a1.iterrows():
        g = gtin(r['gtin'])
        if not g:
            continue
        nr, nazwa_gl = grupa_limitowa(r['gl'])
        if g not in ref:
            ref[g] = {
                'cd': kwota(r['cd']), 'lim': kwota(r['lim']),
                'gl': nr, 'gln': nazwa_gl,
                'od': r['od'].strip(), 'okres': r['okres'].strip(),
                'd1': g in d1, 'd2': g in d2, 'd2u': d2.get(g, ''), 'e': g in e,
                'pl': 'G2' if g in g2 else ('G1' if g in g1 else ''),
                'poz': [],
                '_a1': {'b': r['b'].strip(), 'c': r['c'].strip(), 'd': r['d'].strip()},
            }
        ref[g]['poz'].append({
            'p': r['p'].strip(), 'q': kwota(r['q']),
            'w': wskazania(r['n'], r['o']),
        })
    return ref, zrodlo


# ----------------------------------------------------------------------- RPL
def wczytaj_rpl(src, dzis):
    import xml.etree.ElementTree as ET

    def wazne(w):
        w = (w or '').strip()
        if not w or w.lower() == 'bezterminowe':
            return True
        try:
            return datetime.datetime.strptime(w, '%Y-%m-%d').date() >= dzis
        except Exception:
            return True

    def opis_i_ilosc(jednostki):
        """Opis jak w RefundLek ('60 tabl.', '1 fiol. 5 ml') + liczba jednostek
        dawkowania w opakowaniu, jeśli da się ją ustalić (np. 60 dla '60 tabl.')."""
        opisy, ilosc, jedn = [], None, ''
        for j in jednostki:
            liczba = (j.get('liczbaOpakowan') or '').strip()
            rodzaj = (j.get('rodzajOpakowania') or '').strip()
            poj = (j.get('pojemnosc') or '').strip()
            jp = (j.get('jednostkaPojemnosci') or '').strip()
            dod = (j.get('informacjeDodatkowe') or '').strip()
            baza = ' '.join(x for x in ([liczba, rodzaj, poj, jp] if liczba and rodzaj else [poj, jp]) if x)
            dod = dod[1:-1].strip() if dod.startswith('(') and dod.endswith(')') else dod
            opisy.append(f'{baza} ({dod})' if dod else baza)
            if len(jednostki) == 1:
                try:
                    if liczba and rodzaj and not poj:
                        ilosc, jedn = float(liczba), rodzaj
                    elif poj and not (liczba and rodzaj):
                        ilosc, jedn = float(poj.replace(',', '.')), jp
                    elif liczba and rodzaj and poj:
                        # np. '2 blist. 14 tabl.' -> 28 tabl.; '1 fiol. 5 ml' -> 1 fiol.
                        if jp in ('tabl.', 'kaps.', 'szt.', 'saszetka', 'saszet.', 'amp.', 'czop.'):
                            ilosc, jedn = float(liczba) * float(poj.replace(',', '.')), jp
                        else:
                            ilosc, jedn = float(liczba), rodzaj
                except ValueError:
                    pass
        if ilosc is not None and ilosc == int(ilosc):
            ilosc = int(ilosc)
        return ' + '.join(opisy), ilosc, jedn

    produkty = []
    for _, el in ET.iterparse(src, events=('end',)):
        if el.tag.replace(NS, '') != 'produktLeczniczy':
            continue
        try:
            if (el.get('rodzajPreparatu') or '').strip().lower() != 'ludzki':
                continue
            sc = []
            scel = el.find(f'{NS}substancjeCzynne')
            if scel is not None:
                for s in scel.findall(f'{NS}substancjaCzynna'):
                    sc.append({'n': (s.get('nazwaSubstancji') or '').strip(),
                               'il': (s.get('iloscSubstancji') or '').strip(),
                               'j': (s.get('jednostkaMiaryIlosciSubstancji') or '').strip(),
                               'ilp': (s.get('iloscPreparatu') or '').strip(),
                               'jp': (s.get('jednostkaMiaryIlosciPreparatu') or '').strip(),
                               'inny': (s.get('innyOpisIlosci') or '').strip()})
            atc = [a.text.strip() for a in el.iter(f'{NS}kodATC') if a.text]
            dp = [d.get('drogaPodaniaNazwa', '').strip() for d in el.iter(f'{NS}drogaPodania')]
            op = []
            opel = el.find(f'{NS}opakowania')
            for p in (opel.findall(f'{NS}opakowanie') if opel is not None else []):
                if (p.get('skasowane') or 'NIE').strip().upper() == 'TAK':
                    continue
                g = gtin(p.get('kodGTIN'))
                ju = p.find(f'{NS}jednostkiOpakowania')
                jedn = ju.findall(f'{NS}jednostkaOpakowania') if ju is not None else []
                opis, il, j = opis_i_ilosc(jedn)
                op.append({'g': g, 'k': (p.get('kategoriaDostepnosci') or '').strip(),
                           'o': opis, 'il': il, 'j': j})
            produkty.append({
                'id': el.get('id'),
                'n': (el.get('nazwaProduktu') or '').strip(),
                's': (el.get('nazwaPowszechnieStosowana') or '').strip(),
                'm': (el.get('moc') or '').strip(),
                'f': (el.get('nazwaPostaciFarmaceutycznej') or '').strip(),
                'pod': (el.get('podmiotOdpowiedzialny') or '').strip(),
                'atc': atc, 'dp': [x for x in dp if x], 'sc': sc,
                'chpl': (el.get('charakterystyka') or '').strip(),
                'ul': (el.get('ulotka') or '').strip(),
                'wazne': wazne(el.get('waznoscPozwolenia')),
                'op': op,
            })
        finally:
            el.clear()
    return produkty


def wczytaj_uzupelnienie_chpl(src):
    """Ręczne uzupełnienia linków ChPL (GTIN -> link) — ten sam plik
    narzedzia/brakujace_chpl.xlsx co w RefundLek (wszystkie arkusze, nagłówek w 3. wierszu)."""
    import pandas as pd
    wynik = {}
    for df in pd.read_excel(src, sheet_name=None, header=2, usecols=[0, 4], dtype=str).values():
        if df.shape[1] < 2:
            continue
        df = df.fillna('')
        df.columns = ['gtin', 'link']
        for _, r in df.iterrows():
            g, link = gtin(r['gtin']), str(r['link']).strip()
            if g and link:
                wynik[g] = link
    return wynik


# ----------------------------------------------------------------- składanie
def zbuduj(ref, produkty):
    uzyte = set()
    for pr in produkty:
        for o in pr['op']:
            r = ref.get(o['g'])
            if r:
                o['r'] = {k: v for k, v in r.items() if not k.startswith('_')}
                uzyte.add(o['g'])
        pr['k'] = sorted({o['k'] for o in pr['op'] if o['k']})          # kategorie produktu
        pr['ref'] = any('r' in o for o in pr['op'])

    # Pozycje z obwieszczenia, których GTIN nie ma w RPL (np. import równoległy,
    # niespójność rejestru) — tworzymy produkt z opisu A1, żeby nie zniknęły.
    brak = defaultdict(list)
    for g, r in ref.items():
        if g not in uzyte:
            brak[(r['_a1']['b'], r['_a1']['c'])].append((g, r))
    for (b, c), lista in brak.items():
        czesci = [x.strip() for x in c.split(',')]
        nazwa = czesci[0]
        moc = czesci[-1] if len(czesci) > 2 else ''
        postac = ', '.join(czesci[1:-1]) if len(czesci) > 2 else ', '.join(czesci[1:])
        produkty.append({
            'id': 'A1-' + lista[0][0], 'n': nazwa, 's': b, 'm': moc, 'f': postac, 'pod': '',
            'atc': [], 'dp': [], 'sc': [], 'chpl': '', 'ul': '', 'wazne': True,
            'k': [], 'ref': True, 'tylkoA1': True,
            'op': [{'g': g, 'k': '', 'o': r['_a1']['d'], 'il': None, 'j': '',
                    'r': {k: v for k, v in r.items() if not k.startswith('_')}} for g, r in lista],
        })
    produkty.sort(key=lambda p: (p['n'].lower(), p['m'].lower(), p['f'].lower()))
    return produkty, len(brak)


def main():
    a = sys.argv[1:]
    if not a or '--rpl' not in a:
        print(__doc__)
        sys.exit(1)
    i = a.index('--rpl'); rpl = a[i + 1]; a = a[:i] + a[i + 2:]
    data_obw = ''
    if '--data-obwieszczenia' in a:
        i = a.index('--data-obwieszczenia'); data_obw = a[i + 1]; a = a[:i] + a[i + 2:]
    chpl_src = None
    if '--chpl-uzupelnienie' in a:
        i = a.index('--chpl-uzupelnienie'); chpl_src = a[i + 1]; a = a[:i] + a[i + 2:]
    src = a[0]
    out = a[1] if len(a) > 1 else 'symulator_leki.json'

    ref, zrodlo = wczytaj_obwieszczenie(src)
    produkty = wczytaj_rpl(rpl, datetime.date.today())
    produkty, tylko_a1 = zbuduj(ref, produkty)
    uzup = 0
    if chpl_src:
        mapa = wczytaj_uzupelnienie_chpl(chpl_src)
        for p in produkty:
            if not p['chpl']:
                link = next((mapa[o['g']] for o in p['op'] if o['g'] in mapa), '')
                if link:
                    p['chpl'] = link
                    uzup += 1

    meta = {
        'schemat': SCHEMAT,
        'wygenerowano': datetime.date.today().isoformat(),
        'plik_obwieszczenia': os.path.basename(src),
        'data_obwieszczenia': data_obw,
        'zrodlo': zrodlo,
        'plik_rpl': os.path.basename(rpl),
        'liczba_produktow': len(produkty),
        'liczba_opakowan': sum(len(p['op']) for p in produkty),
        'liczba_opakowan_refundowanych': sum(1 for p in produkty for o in p['op'] if 'r' in o),
    }
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'meta': meta, 'produkty': produkty}, f, ensure_ascii=False, separators=(',', ':'))

    kat = defaultdict(int)
    for p in produkty:
        for o in p['op']:
            kat[o['k'] or '(brak)'] += 1
    print(f"OK — zapisano {out} ({round(os.path.getsize(out) / 1048576, 1)} MB)")
    print(f"   produkty: {meta['liczba_produktow']}, opakowania: {meta['liczba_opakowan']}, "
          f"refundowane opakowania: {meta['liczba_opakowan_refundowanych']} (z {len(ref)} GTIN w A1)")
    print(f"   pozycje A1 bez odpowiednika w RPL (dodane z opisu A1): {tylko_a1}")
    if chpl_src:
        print(f"   linki ChPL uzupełnione z pliku uzupełnień: {uzup} produktów "
              f"(bez ChPL: {sum(1 for p in produkty if not p['chpl'])})")
    print(f"   kategorie dostępności opakowań: {dict(sorted(kat.items()))}")


if __name__ == '__main__':
    main()
