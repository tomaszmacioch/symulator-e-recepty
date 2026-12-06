#!/usr/bin/env python3
"""Automatyczne powiązanie wskazań refundacyjnych (obwieszczenie + ChPL pkt 4.1) z kodami ICD-10.

Wejście:  symulator_leki.json, symulator_wskazania_chpl.json, symulator_icd10.json, narzedzia/leksykon_icd10.csv
Wyjście:  dopasowania_icd10.csv      – wiersz = (wskazanie, kod); do weryfikacji w dowolnym środowisku (UTF-8 z BOM, separator ;)
          wskazania_icd10.json       – to samo w JSON (wskazanie z listą produktów i dopasowań)
          symulator_icd_wskazania.json – skrót dla symulatora: tekst wskazania → kody

Metody (kolumna „metoda”), w kolejności stosowania:
  Kolumna „glowne” = 1: rozpoznanie główne wskazania (pierwsze pojęcie w części tekstu i pojęcia złączone z nim
  spójnikami); 0: pojęcie z dalszej części (kryteria, choroby współistniejące) – do wglądu, nie do oceny zgodności.
  kod_w_tekscie      – kody ICD-10 wpisane w treść wskazania (pewność 1.0)
  leksykon           – pojęcie z narzedzia/leksykon_icd10.csv (pewność z leksykonu, 0.4–0.9)
  nazwa_icd          – wszystkie znaczące wyrazy nazwy kodu ICD-10 występują w tekście (0.5)
  kontekst_produktu  – fragment ChPL bez własnego rozpoznania (np. „W skojarzeniu z metforminą…”) dziedziczy
                       kody z pozostałych wskazań tego samego produktu (0.3; wiersz z id_produktu)
  odeslanie_chpl     – „We wszystkich zarejestrowanych wskazaniach” – kody wynikają ze wskazań ChPL produktu
  brak               – nie znaleziono kodu
Użycie: python narzedzia/dopasuj_icd10.py [--katalog .]
"""
import collections
import csv
import hashlib
import json
import os
import re
import sys

KAT = sys.argv[sys.argv.index('--katalog') + 1] if '--katalog' in sys.argv else '.'
LIT = 'a-ząćęłńóśźżéèüöäáíúôç'
WERSJA = 1


def sciezka(n):
    return os.path.join(KAT, n)


# ---------- słownik ICD-10
icd = json.load(open(sciezka('symulator_icd10.json'), encoding='utf-8'))
KODY = {k['k']: k for k in icd['kody']}
KATEGORIE = sorted(k['k'] for k in icd['kody'] if k['t'] == 'k')


def rozwin(kod):
    """Kod lub zakres → zbiór kategorii (3 znaki) / podkategorii objętych."""
    if '-' in kod:
        a, b = kod.split('-')
        return {k for k in KATEGORIE if a[:3] <= k <= b[:3]}
    return {kod}


def zawiera(szeroki, waski):
    """Czy kod/zakres „szeroki” obejmuje kod „waski”."""
    s = set()
    for k in szeroki:
        s |= rozwin(k)
    for k in waski:
        for x in rozwin(k):
            if x not in s and x[:3] not in s:
                return False
    return True


# ---------- leksykon
def wzorzec(w):
    if w.startswith('!'):   # skrót: wielkość liter ma znaczenie, całe słowo
        w = w[1:].replace(' ', '[^A-Za-z' + LIT + '0-9]+')
        return re.compile('(?<![A-Za-z' + LIT + '0-9])(?:' + w + ')(?![A-Za-z' + LIT + '0-9])'), True
    w = w.replace('~', '[' + LIT + ']*').replace(' ', '[^' + LIT + '0-9]+')
    return re.compile('(?<![' + LIT + '0-9])(?:' + w + ')'), False


LEKSYKON = []
with open(sciezka('narzedzia/leksykon_icd10.csv'), encoding='utf-8') as f:
    for nr, linia in enumerate(f, 1):
        linia = linia.rstrip('\n')
        if not linia.strip() or linia.startswith('#'):
            continue
        w, kody, pojecie, pew = linia.split(';')
        kody = kody.split()
        for k in kody:
            if not (KODY.get(k) or ('-' in k and rozwin(k)) or k in ('C7A',)):
                print(f'leksykon {nr}: nieznany kod {k}', file=sys.stderr)
        kody = [k for k in kody if KODY.get(k) or ('-' in k and rozwin(k))]
        if kody:
            r, skrot = wzorzec(w)
            LEKSYKON.append({'re': r, 'skrot': skrot, 'kody': kody, 'pojecie': pojecie, 'pew': float(pew), 'linia': nr})

# ---------- nazwy ICD (dopasowanie zapasowe)
STOP = set('''lub oraz jako przez inne innych inny inna nieokreślona nieokreślony nieokreślone określone określony
określona niesklasyfikowane gdzie indziej spowodowane wywołane związane przebiegu postać postaci choroba choroby
zespół zaburzenia leczenie leczeniu pacjentów pacjenci dorosłych dzieci młodzieży stosowanie wskazany wskazane
objawy objawowe ostre ostry przewlekłe przewlekły także również który która które oraz więcej'''.split())


def rdzenie(t):
    return {w[:5] for w in re.findall('[' + LIT + ']{4,}', t.lower()) if w not in STOP}


NAZWY = []
for k in icd['kody']:
    if k['t'] in ('k', 'p') and not k.get('z'):
        r = rdzenie(re.sub(r'\(.*?\)|\[.*?\]', ' ', k['n']))
        if len(r) >= 2:
            NAZWY.append((k['k'], r))

RE_KOD = re.compile(r'(?<![A-Za-z0-9])([A-Z]\d{2}(?:\.\d{1,2})?)(?:\s*[-–]\s*([A-Z]\d{2}(?:\.\d{1,2})?))?(?![0-9])')


def kody_w_tekscie(t):
    wynik = []
    for a, b in RE_KOD.findall(t):
        if b:
            kod = a[:3] + '-' + b[:3]
            if rozwin(kod) and kod not in wynik:
                wynik.append(kod)
        elif a in KODY and a not in wynik:
            wynik.append(a)
    return wynik


RYZYKO = re.compile(r'ryzyk\w*\s+(?:\w+\s+){0,2}$')
WYLICZENIE = re.compile(r'tak\w* jak|czynnik\w* ryzyka|kryteri|spełniając|następując\w*:|z co najmniej')
NEGACJA = re.compile(r'(niezwiązan\w*\s+z|bez|z wyłączeniem|wyłączając|inn\w* niż|oprócz)\s+(\w+\s+){0,2}$')
PREWENCJA = re.compile(r'zapobiega|profilakty|prewencj|zmniejszeni\w* (ryzyka|częstości|zachorowalności)|redukcj')
PACJENCI_Z = re.compile(r'(pacjent\w*|chorych|osób|kobiet|mężczyzn|dzieci|dorosłych)[^;.]{0,45}?\bze?\s+(\S+\s+){0,4}\(?$')


def dopasuj(tekst):
    t = tekst.lower()
    jawne = kody_w_tekscie(tekst)
    if jawne:
        return [{'kod': k, 'metoda': 'kod_w_tekscie', 'fragment': k, 'pew': 1.0, 'glowne': True} for k in jawne]
    if re.search(r'wszystkich\s+zarejestrowanych\s+wskazaniach', t):
        return [{'kod': '', 'metoda': 'odeslanie_chpl', 'fragment': '', 'pew': 0}]
    traf = []
    for e in LEKSYKON:
        for m in e['re'].finditer(tekst if e['skrot'] else t):
            traf.append((m.start(), m.end(), e, tekst[m.start():m.end()]))
    # dłuższe dopasowanie wygrywa z zawartym w nim krótszym
    traf.sort(key=lambda x: -(x[1] - x[0]))
    zostaja = []
    for a, b, e, frag in traf:
        if any(a >= a2 and b <= b2 and (a, b) != (a2, b2) for a2, b2, _, _ in zostaja):
            continue
        zostaja.append((a, b, e, frag))
    if any(e['pew'] >= 0.6 for _, _, e, _ in zostaja):
        zostaja = [z for z in zostaja if z[2]['pew'] >= 0.5]
    if any(e['pew'] >= 0.8 for _, _, e, _ in zostaja):
        zostaja = [z for z in zostaja if z[2]['pew'] > 0.5]
    # pojęcie ogólne ustępuje szczegółowemu, które obejmuje (np. „cukrzyca” E10–E14 vs „typu 2” E11)
    wynik = []
    for z in zostaja:
        if any(z2 is not z and z2[2]['pew'] > z[2]['pew'] and zawiera(z[2]['kody'], z2[2]['kody'])
               for z2 in zostaja):
            continue
        wynik.append(z)
    # rozpoznanie główne: pierwsze pojęcie w każdej części tekstu rozdzielonej średnikiem oraz pojęcia
    # połączone z nim samymi spójnikami („astma i POChP”, „Astma; POChP”); pozostałe to zwykle kryteria/choroby
    # współistniejące (np. „cukrzyca typu 2 u pacjentów z chorobą sercowo-naczyniową”)
    wynik.sort(key=lambda x: x[0])
    glowne, koniec, pacjent_z = set(), None, False
    for i, (a, b, e, frag) in enumerate(wynik):
        if NEGACJA.search(t[max(0, a - 35):a]) or RYZYKO.search(t[max(0, a - 40):a]):
            continue
        przerwa = t[koniec:a] if koniec is not None else ''
        nowa_czesc = ';' in przerwa and not WYLICZENIE.search(t[:a])
        if koniec is None or nowa_czesc or re.fullmatch(r'[\s,/()\-–—.:]*((i|lub|oraz|albo|a także|bądź|w tym|np\.?)[\s,()\-–—:]*)*', przerwa):
            glowne.add(i)
            koniec = b
        elif not pacjent_z and PREWENCJA.search(t[:a]) and PACJENCI_Z.search(t[max(0, a - 70):a]):
            pacjent_z = True
            # „Zapobieganie udarom … u pacjentów z migotaniem przedsionków” – rozpoznaniem jest choroba pacjenta
            glowne.add(i)
            koniec = b
    out, byly = [], set()
    for i, (a, b, e, frag) in enumerate(wynik):
        for k in e['kody']:
            if k in byly:
                continue
            byly.add(k)
            out.append({'kod': k, 'metoda': 'leksykon', 'fragment': frag, 'pew': e['pew'],
                        'pojecie': e['pojecie'], 'linia_leksykonu': e['linia'], 'poz': a, 'glowne': i in glowne})
    if out:
        return out
    r = rdzenie(tekst)
    kand = [(len(rn), k) for k, rn in NAZWY if rn <= r]
    if kand:
        naj = max(n for n, _ in kand)
        return [{'kod': k, 'metoda': 'nazwa_icd', 'fragment': KODY[k]['n'], 'pew': 0.5, 'glowne': True}
                for n, k in sorted(kand) if n == naj][:3]
    return []


def ident(t):
    return 'W' + hashlib.sha1(t.encode('utf-8')).hexdigest()[:10]


# ---------- wskazania
leki = json.load(open(sciezka('symulator_leki.json'), encoding='utf-8'))
chpl = json.load(open(sciezka('symulator_wskazania_chpl.json'), encoding='utf-8'))
nazwa_produktu = {}
wsk = collections.OrderedDict()   # tekst → {'zrodla': set, 'produkty': set}
chpl_produktu = collections.defaultdict(list)


def dodaj(t, zrodlo, pid):
    w = wsk.setdefault(t, {'zrodla': set(), 'produkty': set()})
    w['zrodla'].add(zrodlo)
    w['produkty'].add(pid)


for p in leki['produkty']:
    nazwa_produktu[p['id']] = p['n'] + (', ' + p['m'] if p.get('m') else '')
    for o in p['op']:
        for z in (o.get('r') or {}).get('poz', []):
            for w in z.get('w', []):
                dodaj(w['t'], 'pozarejestracyjne' if w.get('poza') else 'obwieszczenie', p['id'])
for pid, lista in chpl['w'].items():
    for c in lista:
        dodaj(c[0], 'chpl', pid)
        chpl_produktu[pid].append(c[0])

wyniki = {t: dopasuj(t) for t in wsk}

# kontekst produktu dla fragmentów ChPL bez rozpoznania
kontekst = []
for pid, teksty in chpl_produktu.items():
    kody = []
    for t in teksty:
        for d in wyniki[t]:
            if d['pew'] >= 0.6 and d.get('glowne') and d['kod'] and d['kod'] not in kody:
                kody.append(d['kod'])
    if not kody:
        continue
    for t in teksty:
        if not wyniki[t]:
            kontekst.append({'id': ident(t), 'produkt': pid, 'tekst': t,
                             'dopasowania': [{'kod': k, 'metoda': 'kontekst_produktu', 'fragment': '', 'pew': 0.3, 'glowne': True}
                                             for k in kody]})


def nazwa(k):
    if k in KODY:
        return KODY[k]['n']
    if '-' in k:
        return 'zakres ' + k
    return ''


def typ(k):
    return KODY[k]['t'] if k in KODY else ('zakres' if '-' in k else '')


# ---------- zapis CSV
POLA = ['id_wskazania', 'zrodlo', 'id_produktu', 'kod', 'nazwa_icd', 'typ_kodu', 'glowne', 'metoda', 'fragment',
        'pozycja', 'pojecie', 'linia_leksykonu', 'pewnosc', 'liczba_produktow', 'tekst']
with open(sciezka('dopasowania_icd10.csv'), 'w', encoding='utf-8-sig', newline='') as f:
    pis = csv.writer(f, delimiter=';', quoting=csv.QUOTE_MINIMAL, lineterminator='\r\n')
    pis.writerow(POLA)
    for t, w in wsk.items():
        d = wyniki[t] or [{'kod': '', 'metoda': 'brak', 'fragment': '', 'pew': 0}]
        for x in d:
            pis.writerow([ident(t), '|'.join(sorted(w['zrodla'])), '', x['kod'], nazwa(x['kod']), typ(x['kod']),
                          1 if x.get('glowne') else 0, x['metoda'], x['fragment'], x.get('poz', ''),
                          x.get('pojecie', ''), x.get('linia_leksykonu', ''),
                          x['pew'], len(w['produkty']), t])
    for c in kontekst:
        for x in c['dopasowania']:
            pis.writerow([c['id'], 'chpl', c['produkt'], x['kod'], nazwa(x['kod']), typ(x['kod']), 1, x['metoda'], '',
                          '', '', '', x['pew'], 1, c['tekst']])

statystyka = collections.Counter()
for t in wsk:
    m = {x['metoda'] for x in wyniki[t]} or {'brak'}
    statystyka[sorted(m, key=['kod_w_tekscie', 'leksykon', 'nazwa_icd', 'odeslanie_chpl', 'brak'].index)[0]] += 1
statystyka['brak_po_kontekscie'] = sum(1 for t in wsk if not wyniki[t]) - len({c['tekst'] for c in kontekst})
meta = {'schemat': 'icd10-dopasowania/%d' % WERSJA, 'slownik': icd['meta'].get('wersja', ''),
        'wskazan': len(wsk), 'metody': dict(statystyka), 'kontekst_produktu': len(kontekst),
        'opis_metod': __doc__.split('Metody (kolumna „metoda”), w kolejności stosowania:')[1].split('Użycie:')[0].strip()}

with open(sciezka('wskazania_icd10.json'), 'w', encoding='utf-8') as f:
    json.dump({'meta': meta,
               'wskazania': [{'id': ident(t), 'zrodla': sorted(w['zrodla']), 'tekst': t, 'produkty': sorted(w['produkty']),
                              'dopasowania': [dict(x, nazwa=nazwa(x['kod'])) for x in wyniki[t]]}
                             for t, w in wsk.items()],
               'kontekst_produktu': kontekst}, f, ensure_ascii=False, indent=1)
    f.write('\n')

with open(sciezka('symulator_icd_wskazania.json'), 'w', encoding='utf-8') as f:
    p_kontekst = collections.defaultdict(dict)
    for c in kontekst:
        p_kontekst[c['produkt']][c['tekst']] = [x['kod'] for x in c['dopasowania']]
    json.dump({'meta': {'schemat': 'symulator-icd-wskazania/1', 'wskazan': len(wsk),
                        'opis': 't: tekst wskazania → kody rozpoznania głównego; p: id produktu → {fragment ChPL → kody z kontekstu}'},
               't': {t: [x['kod'] for x in wyniki[t] if x['kod'] and x.get('glowne')]
                     for t in wsk if any(x['kod'] and x.get('glowne') for x in wyniki[t])},
               'p': p_kontekst}, f, ensure_ascii=False, separators=(',', ':'))
    f.write('\n')

print(json.dumps(meta, ensure_ascii=False, indent=1)[:1500])
