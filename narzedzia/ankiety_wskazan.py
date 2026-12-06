#!/usr/bin/env python3
"""Ankiety refundacyjne generowane automatycznie z treści wskazań (obwieszczenie, pozarejestracyjne, ChPL).

Dla każdego wskazania:
  rozpoznanie – kody ICD-10 choroby pacjenta (to, co lekarz wybiera w trybie Automatyczne). Przy wskazaniach
                profilaktycznych („Zapobieganie udarom … u pacjentów z migotaniem przedsionków”) rozpoznaniem jest
                choroba pacjenta (I48), a choroba, której się zapobiega (I63/I64/I74), trafia do pola „cel”.
  auto        – warunki sprawdzane bez pytania, z danych pacjenta: wiek (z PESEL) i płeć.
  pytania     – dodatkowe warunki z treści wskazania, każde TAK/NIE; „oczekiwana” = odpowiedź spełniająca warunek.
  grupy       – pytania z wyliczeń („takim jak …”, „rozumianym jako: 1. … 2. …”) tworzą grupę „co najmniej N”;
                wyliczenia wyłączeń („z wyłączeniem … z którąkolwiek z poniższych cech”) – grupę „żadne”.
  logika      – wszystkie pytania i grupy łączone „i”; w grupie „co najmniej N” – „lub”.

Wejście:  wskazania_icd10.json, symulator_icd10.json (z narzedzia/dopasuj_icd10.py)
Wyjście:  ankiety_wskazan.csv  – wiersz = pytanie (lub samo wskazanie bez pytań); do weryfikacji (UTF-8 z BOM, ;)
          ankiety_wskazan.json – pełna struktura ankiet
          symulator_ankiety.json – skrót dla programu
Użycie:   python narzedzia/ankiety_wskazan.py [--katalog .]
"""
import collections
import csv
import json
import os
import re
import sys

KAT = sys.argv[sys.argv.index('--katalog') + 1] if '--katalog' in sys.argv else '.'
P = lambda n: os.path.join(KAT, n)

dane = json.load(open(P('wskazania_icd10.json'), encoding='utf-8'))
icd = {k['k']: k for k in json.load(open(P('symulator_icd10.json'), encoding='utf-8'))['kody']}

# ---------------------------------------------------------------- pomocnicze
ZBEDNE = re.compile(r'\s*[-–]?\s*w przypadkach innych niż określone w ChPL\.?', re.I)
PREWENCJA = re.compile(r'^\W*(zapobiega|profilakty|prewencj|zmniejszeni\w* ryzyka|redukcj\w* ryzyka|przedzabiegowe zapobiega)', re.I)
PACJENCI_Z = re.compile(r'(pacjent\w*|chorych|osób|kobiet|mężczyzn|dzieci|dorosłych|niemowląt)[^;.]{0,45}?\b(?:ze?|po(?:\s+przebyt\w*)?)\s+(\S+\s+){0,4}\(?$', re.I)

# znaczniki rozpoczynające nowy warunek (podział przed nimi)
ZNACZNIKI = [r'u których', r'którzy', r'które(?= )', r'pomimo', r'mimo(?= )', r'gdy(?= )', r'gdzie(?= )', r'jeżeli', r'jeśli',
             r'w przypadku', r'w skojarzeniu', r'w połączeniu z', r'po nieskuteczności', r'po niepowodzeniu',
             r'po udokumentowaniu', r'po zastosowaniu', r'z wyłączeniem', r'z co najmniej', r'ze współistniejącymi',
             r'z jednym lub kilkoma', r'rozumianym jako', r'tak\w* jak', r'refundacja do', r'wyłącznie jako',
             r'u (?:dorosłych|pacjent\w*|chorych|osób|kobiet|mężczyzn|dzieci|młodzieży|niemowląt|noworodków)']
RE_ZNACZNIK = re.compile(r'(?:' + '|'.join(ZNACZNIKI) + r')\b', re.I)
RE_SEP = re.compile(r';|,\s|\s+oraz\s+|\s+[-–]\s+|:\s*')

LISTA = re.compile(r'(tak\w* jak:?|rozumianym jako:?|co najmniej jedn\w* z (?:poniższych|następujących|wymienionych)[^:]*:?|'
                   r'z którąkolwiek z poniższych cech:?|z jednym lub kilkoma czynnikami ryzyka,?\s*tak\w* jak:?|'
                   r'ze współistniejącymi chorobami,?\s*tak\w* jak:?)', re.I)

PACJENT = re.compile(r'^(?:u|dla|wyłącznie u|tylko u)?\s*((?:dorosłych|dorosłego|dzieci|młodzieży|niemowląt|noworodków|osób|'
                     r'chorych|pacjentów|pacjentek|pacjenta|kobiet|mężczyzn|chorujących|i|oraz|lub)\b,?\s*)+', re.I)
CZASOWNIK = re.compile(r'^(?:w\s+)?(?:leczeni\w*|terapi\w*|podtrzymując\w* leczeni\w*|zapobiegani\w*|profilaktyk\w*|prewencj\w*'
                       r'|indukcj\w* remisji|przerywani\w*|kontrolowan\w*|stosowani\w*|doustnej terapii|miejscowe\w* leczeni\w*'
                       r'|leczeniu|wspomagając\w* leczeni\w*|uzupełniając\w* leczeni\w*|zastępcz\w* leczeni\w*|objawow\w* leczeni\w*)'
                       r'(?:\s+(?:objawow\w*|wspomagając\w*|uzupełniając\w*|zastępcz\w*|podtrzymując\w*|dodan\w*|długotrwał\w*|'
                       r'skojarzon\w*|i|oraz|lub|nawrotów|pierwotna|wtórna))*\s*$', re.I)
CEL = re.compile(r'^(?:w celu|w zapobieganiu|prewencja|profilaktyka)\b', re.I)
POSTAC = re.compile(r'\b(niezastawkow\w*|niezwiązan\w* z wadą zastawkową|(?:łagodn\w*|umiarkowan\w*|ciężk\w*|średnio\w*|silnie)'
                    r'(?:\s+(?:do|lub|albo|i)\s+(?:umiarkowan\w*|ciężk\w*|silnych|ciężkiej|bardzo ciężk\w*))?(?:\s+postac\w*)?'
                    r'|zaawansowan\w*|aktywn\w* postac\w*|oporn\w* na leczenie|lekooporn\w*|nawracając\w*|o przebiegu \w+(?: do \w+)?)', re.I)


SILNY = re.compile(r'(?:u których|którzy|które|gdy|gdzie|jeżeli|jeśli|pomimo|mimo|w przypadku|po nieskuteczności|'
                   r'po niepowodzeniu|z wyłączeniem)\b', re.I)
TRYWIALNE = set('leczenie leczeniu w terapia u dla dorosłych dorosłego chorych pacjentów pacjentek osób dzieci młodzieży i oraz lub '
                'kobiet mężczyzn objawowe objawowym podtrzymujące zapobieganie profilaktyka'.split())
START_WARUNKU = re.compile(r'(?:ze?|u|gdy|gdzie|jeżeli|jeśli|kiedy|w przypadku|pomimo|mimo|po|bez|w skojarzeniu|w połączeniu|'
                           r'w leczeniu \w*\s*skojarzonym|z wyłączeniem|refundacja|wyłącznie|tylko|którzy|które|u których|'
                           r'(?:dorosłych|dzieci|młodzieży|pacjent\w*|chorych|osób|kobiet|mężczyzn))\b', re.I)
KRYTERIUM = re.compile(r'[≥≤<>%]|\d\s*(?:mg|ml|mmol|mmhg|lat|dni|tygodni|miesięcy)|badani|potwierdzon|udokumentowan|klas[aiy]\b|'
                       r'stopni|skal|wynik|stężeni|wskaźnik|leczon|stosowan|nieskuteczn|nietoleranc|przeciwwskaz|'
                       r'niewystarczając|kontrol|dawk|cykl|ośrod|program|w ciągu|niepowodz|oporn|nawrot|zaostrze|'
                       r'kwalifik|ryzyk|stabiln|pierwszego rzutu|drugiego rzutu|monoterapi', re.I)
NIEWARUNEK = re.compile(r'(?<![a-ząćęłńóśźż])wskazan\w* (?:jest )?(?:do|w)\b|jest wskazany|^np\.|^(?:produkt|lek)\b|^wskazania do stosowania|'
                        r'można rozpocząć|należy|powinn\w', re.I)


def wiek_i_plec(t):
    """Warunki wieku/płci z całego tekstu → (min, max, płeć)."""
    s = t.lower()
    mn = mx = None
    for a, b in re.findall(r'w wieku (?:od )?(\d+)\s*(?:do|[-–])\s*(\d+)\s*(?:lat|roku)', s):
        mn, mx = int(a), int(b)
    for a, b, j in re.findall(r'\bod (\d+)\.?\s*(?:lat\s+)?do\s*<?\s*(\d+)\.?\s*(roku życia|r\.\s?ż|lat)', s):
        mn, mx = int(a), int(b) - (0 if j == 'lat' and '<' not in s else 1)
    for a in re.findall(r'od ukończonego (\d+)\.? roku życia', s):
        mn = int(a)
    for a in re.findall(r'do ukończeni[ae] (\d+)\.? (?:roku życia|r\.\s?ż)', s):
        mx = int(a) - 1
    for a in re.findall(r'do ukończonego (\d+)\.? roku życia', s):
        mx = int(a) - 1
    for a in re.findall(r'(?:powyżej|od|po)\s+(\d+)(?:[-.]?go|\.)?\s+(?:roku życia|r\.\s?ż\.?|lat\b|rż)', s):
        mn = mn if mn is not None else int(a)
    for a in re.findall(r'w wieku (?:od\s+)?(?:≥|>=)?\s*(\d+)\s*(?:lat|roku)', s):
        mn = mn if mn is not None else int(a)
    for a in re.findall(r'(?:poniżej|do)\s+(\d+)(?:\.)?\s+(?:roku życia|r\.\s?ż\.?|lat\b)', s):
        mx = mx if mx is not None else int(a) - 1
    if mn is None and re.search(r'\bdorosł', s) and not re.search(r'młodzież|dzieci|niemowl', s):
        mn = 18
    if mx is None and mn is None and re.search(r'\bu dzieci\b', s) and not re.search(r'dorosł|młodzież', s):
        mx = 17
    plec = ''
    k = re.search(r'\b(kobiet|pacjentek|ciężarn|w ciąży|po menopauzie)', s)
    m = re.search(r'\b(mężczyzn|chłopc|męsk)', s)
    if k and not m:
        plec = 'K'
    elif m and not k:
        plec = 'M'
    return mn, mx, plec


def podziel(t, poczatki=()):
    """Dzieli tekst na odcinki na poziomie zerowym nawiasów: separatory (;, „, ”, „ oraz ”, „ – ”, „:”)
    i początki znaczników (ZNACZNIKI). Zwraca listę (początek, tekst)."""
    gr = []
    glebokosc, start, i = 0, 0, 0
    while i < len(t):
        c = t[i]
        if c in '([':
            glebokosc += 1
        elif c in ')]':
            glebokosc = max(0, glebokosc - 1)
        elif glebokosc == 0:
            m = RE_SEP.match(t, i)
            if m and m.end() > i:
                gr.append((start, t[start:i]))
                start = i = m.end()
                continue
            if i > start and t[i - 1] == ' ' and RE_ZNACZNIK.match(t, i):
                gr.append((start, t[start:i]))
                start = i
        i += 1
    gr.append((start, t[start:]))
    return [(a, s.strip(' ,.')) for a, s in gr if s.strip(' ,.')]


def elementy_listy(t):
    """Elementy wyliczenia: numerowane (1. / 1) / a)) albo rozdzielone ;  ,  lub."""
    if re.search(r'(?:^|\s)1[.)]\s', t):
        cz = re.split(r'(?:^|[\s,;])(?:lub\s+|oraz\s+)?\d{1,2}[.)]\s+', t)
        return [c.strip(' ,;.') for c in cz if c.strip(' ,;.')]
    cz, glebokosc, akt = [], 0, ''
    i = 0
    while i < len(t):
        c = t[i]
        if c in '([':
            glebokosc += 1
        elif c in ')]':
            glebokosc = max(0, glebokosc - 1)
        if glebokosc == 0:
            m = re.match(r';|,\s|\s+lub\s+|\s+-\s+|\s+albo\s+|\s+bądź\s+', t[i:])
            if m:
                cz.append(akt)
                akt = ''
                i += m.end()
                continue
        akt += c
        i += 1
    cz.append(akt)
    wynik = []
    for c in [re.sub(r'^(?:-|lub|oraz|i)\s+', '', c.strip(' ,;.')) for c in cz if c.strip(' ,;.-')]:
        if wynik and re.match(r'(?:utrzymując|niekontrolowan|spowodowan|wywołan|związan|z towarzysz|leczon|oporn|pomimo|mimo|'
                              r'u których|w tym|przy czym|potwierdzon|udokumentowan)', c, re.I):
            wynik[-1] += ', ' + c
        else:
            wynik.append(c)
    return wynik


def pytanie(seg, poprzednie=''):
    """Treść pytania TAK/NIE z odcinka tekstu; zwraca (treść, oczekiwana, wzorzec)."""
    s = seg.strip()
    m = re.match(r'^(?:gdy|gdzie|jeżeli|jeśli|kiedy|w przypadku,? gdy|w przypadku,? kiedy)\s+(.+)', s, re.I)
    if m:
        return 'Czy ' + m.group(1) + '?', 'TAK', 'gdy'
    m = re.match(r'^w przypadku\s+(.+)', s, re.I)
    if m:
        return 'Czy dotyczy przypadku: ' + m.group(1) + '?', 'TAK', 'przypadek'
    m = re.match(r'^u których\s+(.+)', s, re.I)
    if m:
        return 'Czy ' + m.group(1) + '?', 'TAK', 'u_ktorych'
    m = re.match(r'^(?:pomimo|mimo)\s+(.+)', s, re.I)
    if m:
        return 'Czy choroba utrzymuje się lub nie jest kontrolowana pomimo ' + m.group(1) + '?', 'TAK', 'pomimo'
    m = re.match(r'^w leczeniu (\w+\s+)?skojarzonym z\s+(.+)', s, re.I)
    if m:
        return 'Czy lek będzie stosowany w leczeniu ' + (m.group(1) or '') + 'skojarzonym z ' + m.group(2) + '?', 'TAK', 'skojarzenie'
    m = re.match(r'^(w skojarzeniu z|w połączeniu z)\s+(.+)', s, re.I)
    if m:
        return 'Czy lek będzie stosowany ' + m.group(1).lower() + ' ' + m.group(2) + '?', 'TAK', 'skojarzenie'
    m = re.match(r'^z wyłączeniem\s+(.+)', s, re.I)
    if m:
        return 'Czy dotyczy ' + m.group(1) + '?', 'NIE', 'wylaczenie'
    m = re.match(r'^refundacja do (\d+) cykli', s, re.I)
    if m:
        return 'Czy to co najwyżej ' + m.group(1) + '. cykl leczenia?', 'TAK', 'cykle'
    m = re.match(r'^wyłącznie jako (.+)', s, re.I)
    if m:
        return 'Czy lek jest stosowany jako ' + m.group(1) + '?', 'TAK', 'wylacznie'
    m = re.match(r'^(ze?)\s+(.+)', s, re.I)
    if m:
        return 'Czy dotyczy pacjenta ' + m.group(1).lower() + ' ' + m.group(2) + '?', 'TAK', 'z'
    m = PACJENT.match(s)
    if m and m.end() < len(s) and m.group(0).strip(' ,'):
        reszta = s[m.end():].strip()
        if re.match(r'(ze?)\s', reszta, re.I):
            return 'Czy dotyczy pacjenta ' + reszta + '?', 'TAK', 'z'
        return 'Czy dotyczy ' + s[:m.end()].strip().removeprefix('u ').removeprefix('dla ') + ' ' + reszta + '?', 'TAK', 'pacjent'
    if poprzednie == 'z' and re.match(r'^[a-ząćęłńóśźż]+(ą|ym|im|em|ami|ymi|imi)\b', s):
        return 'Czy dotyczy pacjenta z ' + s + '?', 'TAK', 'z'
    return 'Czy spełniony jest warunek: ' + s + '?', 'TAK', 'warunek'


def pytanie_elementu(el):
    if re.match(r'^ze?\s', el, re.I):
        return pytanie(el)[0]
    return 'Czy u pacjenta występuje: ' + el + '?'


def wiek_elementu(el):
    m = re.match(r'^wiek\s*(?:≥|>=|>|powyżej|co najmniej)\s*(\d+)\s*(?:lat|r\.?\s?ż\.?)?(.*)$', el.strip(), re.I)
    if not m:
        return None
    reszta = m.group(2).strip(' ,')
    if reszta and not re.match(r'^(dla|u) (mężczyzn|kobiet)', reszta, re.I):
        return None
    if reszta:  # „wiek ≥55 lat dla mężczyzn i ≥60 lat dla kobiet” – zostaw jako pytanie
        return None
    return int(m.group(1))


def wielka(s):
    return s[:1].upper() + s[1:] if s else s


# ---------------------------------------------------------------- budowa ankiety
def ankieta(w):
    tekst = ZBEDNE.sub('', w['tekst']).strip()
    if w['zrodla'] == ['chpl']:
        tekst = re.split(r'\.\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ])', tekst)[0]     # ChPL: tylko pierwsze zdanie
    dop = [d for d in w['dopasowania'] if d.get('kod')]
    glowne = [d for d in dop if d.get('glowne')]
    # rozpoznanie (rola „rozpoznanie”) vs cel profilaktyki (rola „cel_profilaktyki”) – z dopasuj_icd10.py
    rozp = [d['kod'] for d in glowne]
    cel = [d['kod'] for d in dop if d.get('rola') == 'cel_profilaktyki']
    if not rozp and cel:      # sama profilaktyka bez choroby pacjenta – wybór po kodzie celu
        rozp = cel[:]
    rozp = list(dict.fromkeys(rozp))
    cel = [k for k in dict.fromkeys(cel) if k not in rozp]

    # odcinki zajęte przez rozpoznanie (i cel): pozycje dopasowań głównych
    zajete = [(d['poz'], d['poz'] + len(d.get('fragment') or '')) for d in dop
              if d.get('poz') is not None and (d.get('glowne') or d.get('rola') == 'cel_profilaktyki')]
    mn, mx, plec = wiek_i_plec(tekst)
    pytania, grupy, ostatni = [], {}, ''

    def dodaj(tresc, ocz, frag, grupa=''):
        tresc = re.sub(r'\s+', ' ', tresc).replace(' ?', '?')
        if any(p['tresc'] == tresc for p in pytania):
            return
        pytania.append({'id': 'P%d' % (len(pytania) + 1), 'tresc': tresc, 'oczekiwana': ocz,
                        'fragment': frag, 'grupa': grupa})

    # wyliczenie (lista) – od pierwszego znacznika listy do końca tekstu
    lm = LISTA.search(tekst)
    glowna_czesc = tekst[:lm.start()] if lm else tekst
    odcinki = podziel(glowna_czesc)
    naglowek_listy = ''
    if lm and odcinki and odcinki[-1][0] + len(odcinki[-1][1]) >= len(glowna_czesc.rstrip(' ,:')) - 1:
        a0, s0 = odcinki[-1]
        if not any(x < a0 + len(s0) and y > a0 for x, y in zajete):
            naglowek_listy = s0
            odcinki = odcinki[:-1]
        else:
            naglowek_listy = s0
    # „u których … mimo …” – jedno pytanie
    scalone = []
    for a, seg in odcinki:
        if scalone and re.match(r'(pomimo|mimo)\s', seg, re.I) and re.match(r'(u których|którzy|gdy|gdzie)\s', scalone[-1][1], re.I):
            scalone[-1] = (scalone[-1][0], scalone[-1][1] + ' ' + seg)
        elif scalone and re.match(r'(stosowan|leczon|podawan|spowodowan|wywołan|związan|utrzymując|w tym)\w*\s', seg, re.I) \
                and not any(x < a + len(seg) and y > a for x, y in zajete):
            scalone[-1] = (scalone[-1][0], scalone[-1][1] + ', ' + seg)
        else:
            scalone.append((a, seg))
    for a, seg in scalone:
        b = a + len(seg)
        w_rozp = [(x, y) for x, y in zajete if x < b and y > a]
        if w_rozp and not SILNY.match(seg):
            # cechy postaci choroby w odcinku z rozpoznaniem
            for m in POSTAC.finditer(seg):
                frag = m.group(0)
                if re.match(r'niezastawk|niezwiązan', frag, re.I):
                    dodaj('Czy choroba nie jest związana z wadą zastawkową (postać niezastawkowa)?', 'TAK', frag)
                else:
                    dodaj('Czy postać choroby odpowiada określeniu: „' + frag.lower() + '”?', 'TAK', frag)
            # ogon odcinka po rozpoznaniu („… POChP z udokumentowanym badaniem …”)
            koniec = max(y for x, y in w_rozp) - a
            ogon = seg[koniec:].strip(' ,')
            if len(ogon.split()) >= 3 and re.match(r'(ze?|u|w|po|bez|potwierdzon|udokumentowan|spowodowan|wywołan|związan|leczon|wymagając)\w*\s', ogon, re.I):
                tr, ocz, wz = pytanie(ogon)
                if wz != 'pacjent' or len(ogon.split()) > 3:
                    dodaj(tr, ocz, ogon)
                    ostatni = wz
            continue
        s = seg.strip()
        if len(s.split()) < 2 or CZASOWNIK.match(s) or CEL.match(s) or re.match(r'^\(?.*\bICD', s) or NIEWARUNEK.search(s):
            continue
        poczatek_warunku = bool(START_WARUNKU.match(s))
        if not poczatek_warunku and any(a <= d['poz'] < b for d in dop if d.get('poz') is not None):
            continue        # inna choroba z wyliczenia rozpoznań („…: bakteryjne zapalenie płuc, …”), nie warunek
        if not poczatek_warunku and not KRYTERIUM.search(s):
            continue        # fragment zdania bez treści klinicznej
        # sam wiek / płeć / „u pacjentów” – warunek automatyczny, bez pytania
        bez = re.sub(r'\(?w wieku[^)]*\)?|\bod \d+\.?\s*(?:lat\s+)?do\s*<?\s*\d+\.?\s*(?:roku życia|r\.\s?ż\.?|lat)|od ukończonego \d+\.? roku życia|do ukończonego \d+\.? roku życia|do ukończeni[ae] \d+\.? (?:roku życia|r\.\s?ż\.?)|'
                     r'(?:powyżej|poniżej|od|do|po)\s+\d+(?:[-.]?go|\.)?\s+(?:roku życia|r\.\s?ż\.?|lat)|\(\s*\)', '', s, flags=re.I)
        m = PACJENT.match(bez.strip())
        if m and not bez.strip()[m.end():].strip(' ,.()'):
            continue
        if all(x.lower() in TRYWIALNE for x in re.findall(r'\w+', bez)):
            continue
        if not bez.strip(' ,.()'):
            continue
        tr, ocz, wz = pytanie(bez.strip(' ,'), ostatni)
        dodaj(tr, ocz, s)
        ostatni = wz

    if lm:
        naglowek = (naglowek_listy + ' ' + lm.group(0)).strip()
        if naglowek_listy and any(x < len(glowna_czesc) and y > len(glowna_czesc) - len(naglowek_listy) for x, y in zajete):
            naglowek = lm.group(0)
        el = elementy_listy(tekst[lm.end():])
        wylacz = bool(re.search(r'wyłączeniem|którąkolwiek', tekst[max(0, lm.start() - 40):lm.end()], re.I))
        gid = 'G1'
        wiek_min_lista = []
        for e in el:
            if len(e.split()) < 1:
                continue
            wm = wiek_elementu(e)
            if wm is not None:
                wiek_min_lista.append(wm)
                pytania.append({'id': 'P%d' % (len(pytania) + 1), 'tresc': 'Wiek pacjenta ≥ %d lat (z numeru PESEL)' % wm,
                                'oczekiwana': 'TAK', 'fragment': e, 'grupa': gid, 'auto_wiek': 'ge:%d:l' % wm})
                continue
            dodaj(pytanie_elementu(e), 'NIE' if wylacz else 'TAK', e, gid)
        n = sum(1 for p in pytania if p['grupa'] == gid)
        if n >= 2:
            grupy[gid] = {'typ': 'zadne' if wylacz else 'co_najmniej', 'min': 0 if wylacz else 1,
                          'naglowek': wielka(naglowek.strip(' ,:'))}
        elif n == 1:
            for p in pytania:
                if p['grupa'] == gid:
                    p['grupa'] = ''

    # logika czytelna dla człowieka
    czesci = [p['id'] if p['oczekiwana'] == 'TAK' else '¬' + p['id'] for p in pytania if not p['grupa']]
    for g, opis in grupy.items():
        ids = [p['id'] for p in pytania if p['grupa'] == g]
        czesci.append(('¬(' + ' ∨ '.join(ids) + ')') if opis['typ'] == 'zadne' else ('(' + ' ∨ '.join(ids) + ')'))
    return {
        'id': w['id'], 'zrodla': w['zrodla'], 'tekst': w['tekst'], 'produkty': len(w['produkty']),
        'rozpoznanie': [{'kod': k, 'nazwa': icd.get(k, {}).get('n', 'zakres ' + k if '-' in k else '')} for k in rozp],
        'cel': [{'kod': k, 'nazwa': icd.get(k, {}).get('n', 'zakres ' + k if '-' in k else '')} for k in cel],
        'auto': {'wiek_min': mn, 'wiek_max': mx, 'plec': plec},
        'pytania': pytania, 'grupy': grupy, 'logika': ' ∧ '.join(czesci) if czesci else '(bez pytań)'}


# --- pytania o wiek, na które odpowiada PESEL (bez pytania lekarza) → specyfikacja „operator:liczba:jednostka”
WIEK_AUTO = [
    (re.compile(r'^Wiek pacjenta ≥ (\d+) lat \(z numeru PESEL\)$'), 'ge', 'l'),
    (re.compile(r'^Czy pacjent jest w wieku powyżej (\d+) (?:lat|roku)\?$'), 'gt', 'l'),
    (re.compile(r'^Czy pacjent jest w wieku powyżej (\d+) tygodni\?$'), 'gt', 't'),
    (re.compile(r'^Czy pacjent ukończył co najmniej (\d+) (?:miesiące|miesięcy|miesiąc) życia\?$'), 'ge', 'm'),
    (re.compile(r'^Czy pacjent należy do populacji pediatrycznej \(nie ukończył (\d+) lat\)\?$'), 'lt', 'l'),
    (re.compile(r'^Czy pacjent (?:ma|jest w wieku) co najmniej (\d+) lat\?$'), 'ge', 'l'),
    (re.compile(r'^Czy pacjent nie ukończył (\d+) lat\?$'), 'lt', 'l'),
    # tura 4
    (re.compile(r'^Czy pacjent ma co najmniej (\d+) (?:miesiące|miesięcy) życia\?$'), 'ge', 'm'),
    (re.compile(r'^Czy osoba otrzymująca szczepionkę ukończyła co najmniej (\d+) (?:miesiące|miesięcy) życia\?$'), 'ge', 'm'),
    (re.compile(r'^Czy dziecko jest w wieku powyżej (\d+) (?:roku|lat)\?$'), 'gt', 'l'),
    (re.compile(r'^Czy leczenie dotyczy dziecka w wieku powyżej (\d+) (?:roku|lat)(?: \(wiek >\d+ (?:rok|lata|lat)\))?\?$'), 'gt', 'l'),
]


def wiek_auto(tresc):
    for wz, op, j in WIEK_AUTO:
        m = wz.match(tresc.strip())
        if m:
            return '%s:%s:%s' % (op, m.group(1), j)
    return None


ankiety = [ankieta(w) for w in dane['wskazania']]

# --- ankiety po audycie (06.12.2026): dla wskazań zmienionych w audycie definicja audytu zastępuje wygenerowaną
#     (pytania, logika, wiek, płeć); rozpoznanie i cel zostają z dopasowania ICD-10. Uwagi z listy weryfikacji → „uwagi”.
zmienione = {x['id_wskazania'] for x in csv.DictReader(open(P('narzedzia/ankiety_rejestr_zmian_audyt.csv'), encoding='utf-8-sig'), delimiter=';')}
audyt = collections.defaultdict(list)
for x in csv.DictReader(open(P('narzedzia/ankiety_po_audycie.csv'), encoding='utf-8-sig'), delimiter=';'):
    audyt[x['id_wskazania']].append(x)
uwagi = collections.defaultdict(list)
for x in csv.DictReader(open(P('narzedzia/ankiety_do_weryfikacji.csv'), encoding='utf-8-sig'), delimiter=';'):
    uwagi[x['id_wskazania']].append({'priorytet': x['priorytet'], 'ustalenie': x['ustalenie'], 'zalecenie': x['zalecenie']})
liczba = lambda v: int(v) if str(v).strip().isdigit() else None
reczne = collections.defaultdict(list)
for x in csv.DictReader(open(P('narzedzia/ankiety_reczne.csv'), encoding='utf-8-sig'), delimiter=';'):
    reczne[x['id_wskazania']].append(x)
# --- tura 4 audytu (06.12.2026): ankiety 182 nowych brzmień; pierwszeństwo przed audytem 1 i generatorem (ręczne nadal wyżej)
tura4 = collections.defaultdict(list)
for x in csv.DictReader(open(P('narzedzia/ankiety_po_audycie_tura4.csv'), encoding='utf-8-sig'), delimiter=';'):
    tura4[x['id_wskazania']].append(x)
# naprawy źródeł po turze 4 zmieniły brzmienie (a więc ID) – ankieta przechodzi na nowe ID
for stare, nowe in {'W8b32ce5870': 'W41fe0829f2',     # kryptokokoza bez nawiasu o zapaleniu opon
                    'W819c03f28b': 'Wede0b2b4af'}.items():   # MIZS + „jako leczenie wspomagające w stanach zaostrzenia”
    tura4[nowe] = tura4.pop(stare)
# uwagi otwarte tury 4, które po wdrożeniu nadal pozostają nierozstrzygnięte (pozostałe – patrz narzedzia/wdrozenie_audytu_tura4.md)
POZOSTAJA_OTWARTE = {('W9de81c2d29', 'A4-ROOT-ZAKRES-NAWIASU-PARENTERALNE')}
uwagi4 = collections.defaultdict(list)
for x in csv.DictReader(open(P('narzedzia/ankiety_uwagi_otwarte_tura4.csv'), encoding='utf-8-sig'), delimiter=';'):
    if (x['id_wskazania'], x['regula']) in POZOSTAJA_OTWARTE:
        uwagi4[x['id_wskazania']].append({'priorytet': x['priorytet'], 'ustalenie': x['problem'], 'zalecenie': x['zalecenie']})
# dodatkowe pytania dopisywane koniunkcją do ankiety (kontekst nagłówka ChPL, którego nie ma w tekście wskazania)
PYT_NLPZ = 'Czy nasilenie choroby wymaga leczenia glikokortykosteroidem i nie można stosować niesteroidowych leków przeciwzapalnych (NLPZ)?'
DOPISZ_PYTANIE = {'Wc42e6d7f87': PYT_NLPZ, 'Wc2fcead2a6': PYT_NLPZ, 'W65e58a5d95': PYT_NLPZ,   # Medoxa: „inne zapalenia stawów…”
                  'Wede0b2b4af': 'Czy lek ma być stosowany jako leczenie wspomagające w stanie zaostrzenia choroby?'}
# korekty własne po audycie: wiek w ukończonych latach z PESEL – „od 6 do 18 lat” w ChPL pediatrycznej = do 18. urodzin;
# DPP-4 (sytagliptyna, wildagliptyna) – wskazane wyłącznie u dorosłych (tura 4: brak nadrzędnej populacji we fragmentach)
KOREKTY_PO_AUDYCIE = {'W54286890e1': {'wiek_max': 17}}
for i in '''W6c61795b9f Wf3143d1fb9 Wf70d024f21 Wa4f59473b0 W880d27c0d9 Wc261ffc7bf W6bad539854 W52678e48ba W7753b633b5
            W6f3bb17ae3 W85a6ad4f63 W1b36ca6ea4 W11846f7441 W30880a868f'''.split():
    KOREKTY_PO_AUDYCIE[i] = {'wiek_min': 18}
for a in ankiety:
    if a['id'] in zmienione and a['id'] in audyt:
        w = audyt[a['id']]
        a['pytania'] = [{'id': x['pytanie_id'], 'tresc': x['pytanie'], 'oczekiwana': x['oczekiwana'] or 'TAK',
                         'fragment': x['fragment'], 'grupa': x['grupa']} for x in w if x['pytanie_id']]
        a['grupy'] = {x['grupa']: {'typ': x['grupa_typ'] or 'co_najmniej', 'min': 1, 'naglowek': x['grupa_naglowek']}
                      for x in w if x['grupa']}
        a['logika'] = w[0]['logika'] or '(bez pytań)'
        a['auto'] = {'wiek_min': liczba(w[0]['wiek_min']), 'wiek_max': liczba(w[0]['wiek_max']), 'plec': w[0]['plec']}
        a['zrodlo_ankiety'] = 'audyt 06.12.2026'
    a['uwagi'] = uwagi.get(a['id'], [])
    if a['id'] in tura4:
        w = tura4[a['id']]
        a['pytania'] = [{'id': x['pytanie_id'], 'tresc': x['pytanie'], 'oczekiwana': 'TAK', 'fragment': '', 'grupa': ''} for x in w if x['pytanie_id']]
        a['grupy'] = {}
        a['logika'] = w[0]['logika'] or '(bez pytań)'
        a['auto'] = {'wiek_min': liczba(w[0]['wiek_min']), 'wiek_max': liczba(w[0]['wiek_max']), 'plec': w[0]['plec']}
        a['zrodlo_ankiety'] = 'audyt tura 4 06.12.2026'
        a['uwagi'] = uwagi4.get(a['id'], [])
    elif a['id'] not in audyt and a['id'] not in reczne and (a['rozpoznanie'] or a['pytania']):
        a['nowe'] = True                      # bez audytu i bez ankiety ręcznej – tylko do statystyki
    if a['id'] in reczne:                     # ankiety ręczne po weryfikacji uwag P0 (06.12.2026) – mają pierwszeństwo
        w = reczne[a['id']]
        a['pytania'] = [{'id': x['pytanie_id'], 'tresc': x['pytanie'], 'oczekiwana': 'TAK', 'fragment': '', 'grupa': ''} for x in w if x['pytanie_id']]
        a['grupy'] = {}
        a['logika'] = w[0]['logika'] if w[0]['logika'] != 'BEZ_ANKIETY' else '(bez pytań)'
        a['auto'] = {'wiek_min': liczba(w[0]['wiek_min']), 'wiek_max': liczba(w[0]['wiek_max']), 'plec': w[0]['plec']}
        a['zrodlo_ankiety'] = 'weryfikacja ręczna 06.12.2026'
        a['uwagi'] = [u for u in a['uwagi'] if u['priorytet'] != 'P0']
        if w[0]['logika'] == 'BEZ_ANKIETY':
            a['rozpoznanie'], a['cel'] = [], []
    a['auto'].update(KOREKTY_PO_AUDYCIE.get(a['id'], {}))
    if a['id'] in DOPISZ_PYTANIE and a['pytania']:
        n = 'P%d' % (max(int(p['id'][1:]) for p in a['pytania'] if p['id'][1:].isdigit()) + 1)
        a['pytania'].append({'id': n, 'tresc': DOPISZ_PYTANIE[a['id']], 'oczekiwana': 'TAK', 'fragment': '', 'grupa': ''})
        a['logika'] = n if a['logika'] in ('', '(bez pytań)') else ('%s ∧ %s' if re.fullmatch(r'[¬(]*P\d+\)*|P\d+( ∧ P\d+)*', a['logika']) else '(%s) ∧ %s') % (a['logika'], n)
    for p in a['pytania']:
        spec = wiek_auto(p['tresc'])
        if spec:
            p['auto_wiek'] = spec
        elif 'auto_wiek' in p and isinstance(p['auto_wiek'], int):
            p['auto_wiek'] = 'ge:%d:l' % p['auto_wiek']

for a in ankiety:   # bez rozpoznania lub zdania pomocnicze z ChPL – bez ankiety
    if a.get('zrodlo_ankiety'):
        continue
    if not a['rozpoznanie'] or (a['zrodla'] == ['chpl'] and re.search(r'należy|powinn\w|można rozpocząć|nie należy', a['tekst'])):
        a['pytania'], a['grupy'], a['logika'] = [], {}, '(bez pytań)'
# fragmenty ChPL z kodami z kontekstu produktu – rozpoznanie z produktu, ankieta z tekstu
kontekst = collections.defaultdict(dict)
for c in dane.get('kontekst_produktu', []):
    kontekst[c['produkt']][c['tekst']] = [x['kod'] for x in c['dopasowania']]

stat = collections.Counter()
for a in ankiety:
    stat['z_pytaniami' if a['pytania'] else 'bez_pytan'] += 1
    stat['z_grupa'] += bool(a['grupy'])
    stat['profilaktyka_rozpoznanie_pacjenta'] += bool(a['cel'])
    stat['wiek_auto'] += a['auto']['wiek_min'] is not None or a['auto']['wiek_max'] is not None
    stat['pytan'] += len(a['pytania'])
    stat['bez_audytu'] += bool(a.get('nowe'))
meta = {'schemat': 'ankiety-wskazan/1', 'wskazan': len(ankiety), 'statystyka': dict(stat),
        'opis': __doc__.split('Wejście:')[0].strip()}

with open(P('ankiety_wskazan.json'), 'w', encoding='utf-8') as f:
    json.dump({'meta': meta, 'ankiety': ankiety}, f, ensure_ascii=False, indent=1)
    f.write('\n')

POLA = ['id_wskazania', 'zrodlo', 'rozpoznanie', 'cel_profilaktyki', 'wiek_min', 'wiek_max', 'plec', 'logika',
        'pytanie_id', 'grupa', 'grupa_typ', 'grupa_naglowek', 'oczekiwana', 'pytanie', 'fragment', 'tekst']
with open(P('ankiety_wskazan.csv'), 'w', encoding='utf-8-sig', newline='') as f:
    pis = csv.writer(f, delimiter=';', lineterminator='\r\n')
    pis.writerow(POLA)
    for a in ankiety:
        wsp = [a['id'], '|'.join(a['zrodla']), ' '.join(x['kod'] for x in a['rozpoznanie']),
               ' '.join(x['kod'] for x in a['cel']), a['auto']['wiek_min'] if a['auto']['wiek_min'] is not None else '',
               a['auto']['wiek_max'] if a['auto']['wiek_max'] is not None else '', a['auto']['plec'], a['logika']]
        if not a['pytania']:
            pis.writerow(wsp + ['', '', '', '', '', '', '', a['tekst']])
        for p in a['pytania']:
            g = a['grupy'].get(p['grupa'], {})
            pis.writerow(wsp + [p['id'], p['grupa'], g.get('typ', ''), g.get('naglowek', ''), p['oczekiwana'],
                                p['tresc'], p['fragment'], a['tekst']])

# skrót dla programu: tekst → {r: rozpoznanie, c: cel, a: [min, max, płeć], q: [[id, treść, oczekiwana, grupa, wiek]], g: {G: [typ, min, nagłówek]}}
sym = {}
for a in ankiety:
    if not a['rozpoznanie'] and not a['pytania'] and not a.get('cel'):
        continue
    sym[a['tekst']] = {
        'r': [x['kod'] for x in a['rozpoznanie']], 'c': [x['kod'] for x in a['cel']],
        'a': [a['auto']['wiek_min'], a['auto']['wiek_max'], a['auto']['plec']],
        'q': [[p['id'], p['tresc'], p['oczekiwana'], p['grupa']] + ([p['auto_wiek']] if 'auto_wiek' in p else [])
              for p in a['pytania']],
        'g': {g: [o['typ'], o['min'], o['naglowek']] for g, o in a['grupy'].items()},
        'l': a['logika'] if a['logika'] != '(bez pytań)' else '',
        'u': [u['priorytet'] + ': ' + u['ustalenie'] for u in sorted(a.get('uwagi', []), key=lambda u: u['priorytet'])][:3]}
with open(P('symulator_ankiety.json'), 'w', encoding='utf-8') as f:
    json.dump({'meta': {'schemat': 'symulator-ankiety/1', 'wskazan': len(sym)}, 't': sym, 'p': kontekst},
              f, ensure_ascii=False, separators=(',', ':'))
    f.write('\n')
print(json.dumps(meta['statystyka'], ensure_ascii=False))
