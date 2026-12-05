#!/usr/bin/env python3
"""Słownik ICD-10 (polska wersja, Centrum e-Zdrowia – Rejestr Systemów Kodowania) → symulator_icd10.json.

Wyjście (schemat symulator-icd10/1):
  {"meta": {...}, "kody": [{"k": "E11", "n": "Cukrzyca insulinoniezależna", "r": "E10-E14", "t": "k"}, ...]}
  k – kod, n – nazwa polska, r – kod nadrzędny, t – typ: r rozdział, b blok, k kategoria, p podkategoria
  (podkategorie służą do „doszczegółowienia” rozpoznania); oz – †/* (system podwójnego kodowania);
  z – 1, gdy podkategorię uzupełniono ze wspólnego podziału opisanego przy bloku (np. E10–E14 .0–.9).
        python narzedzia/konwersja_icd10.py --popraw symulator_icd10.json   # ponowne uporządkowanie istniejącego pliku

Użycie: python narzedzia/konwersja_icd10.py PLIK.xml [symulator_icd10.json]
        python narzedzia/konwersja_icd10.py PLIK.xml --diagnoza      # struktura pliku (do dopasowania konwertera)
"""
import collections
import io
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET


def wczytaj(sciezka):
    with open(sciezka, 'rb') as f:
        dane = f.read()
    if dane.startswith(b'PK'):
        with zipfile.ZipFile(io.BytesIO(dane)) as z:
            nazwa = next(n for n in z.namelist() if n.lower().endswith('.xml'))
            dane = z.read(nazwa)
    return ET.fromstring(dane)


def lokalna(tag):
    return tag.split('}', 1)[-1]


def diagnoza(root):
    print('korzeń:', root.tag, dict(list(root.attrib.items())[:10]))
    licz = collections.Counter(lokalna(e.tag) for e in root.iter())
    print('elementy:', licz.most_common(40))
    atr = collections.Counter((lokalna(e.tag), a) for e in root.iter() for a in e.attrib)
    print('atrybuty:', atr.most_common(60))
    pokazane = collections.Counter()
    for e in root.iter():
        t = lokalna(e.tag)
        if pokazane[t] < 2:
            pokazane[t] += 1
            print('---', t, dict(e.attrib), repr((e.text or '').strip()[:120]), [lokalna(c.tag) for c in list(e)[:8]])


KOD = re.compile(r'^[A-Z]\d{2}(?:\.\d{1,2})?$')


def konwertuj(root):
    """Format Rejestru Systemów Kodowania (hcd 00CD10): node[@code] / name / attributes / nodes / node…
    Zwraca rozdziały (A00-B99), bloki (A00-A09), kategorie (A00) i podkategorie (A00.0) z kodem nadrzędnym."""
    wynik, widziane = [], set()

    def chodz(nodes, rodzic):
        for n in nodes:
            if lokalna(n.tag) != 'node':
                continue
            kod = (n.attrib.get('code') or '').strip().replace('–', '-').replace('—', '-').replace(' ', '')
            nazwa = ''
            for c in n:
                if lokalna(c.tag) == 'name':
                    nazwa = re.sub(r'\s+', ' ', c.text or '').strip()
            typ = 'r' if nazwa.lower().startswith('rozdział') else 'b' if '-' in kod else 'k' if '.' not in kod else 'p'
            if kod and kod not in widziane:
                widziane.add(kod)
                wynik.append({'k': kod, 'n': nazwa, 'r': rodzic, 't': typ})
            for c in n:
                if lokalna(c.tag) == 'nodes':
                    chodz(list(c), kod)

    for c in root:
        if lokalna(c.tag) == 'nodes':
            chodz(list(c), '')
    return wynik


# Podział na 4. znak wspólny dla całej grupy kategorii – w pliku RSK opisany tylko przy bloku, więc uzupełniamy
# podkategorie (oznaczone "z": 1, żeby inny silnik mógł je odróżnić od pozycji z pliku źródłowego).
WSPOLNE_PODZIALY = {
    ('E10', 'E11', 'E12', 'E13', 'E14'): [
        ('0', 'Ze śpiączką'), ('1', 'Z kwasicą ketonową'), ('2', 'Z powikłaniami nerkowymi'),
        ('3', 'Z powikłaniami ocznymi'), ('4', 'Z powikłaniami neurologicznymi'),
        ('5', 'Z powikłaniami w zakresie krążenia obwodowego'), ('6', 'Z innymi określonymi powikłaniami'),
        ('7', 'Z wieloma powikłaniami'), ('8', 'Z nieokreślonymi powikłaniami'), ('9', 'Bez powikłań')],
    ('F10', 'F11', 'F12', 'F13', 'F14', 'F15', 'F16', 'F17', 'F18', 'F19'): [
        ('0', 'Ostre zatrucie'), ('1', 'Używanie szkodliwe'), ('2', 'Zespół uzależnienia'),
        ('3', 'Zespół abstynencyjny'), ('4', 'Zespół abstynencyjny z majaczeniem'), ('5', 'Zaburzenia psychotyczne'),
        ('6', 'Zespół amnestyczny'), ('7', 'Rezydualne i późno ujawniające się zaburzenia psychotyczne'),
        ('8', 'Inne zaburzenia psychiczne i zaburzenia zachowania'),
        ('9', 'Nieokreślone zaburzenia psychiczne i zaburzenia zachowania')],
    ('K25', 'K26', 'K27', 'K28'): [
        ('0', 'Ostry z krwotokiem'), ('1', 'Ostry z perforacją'), ('2', 'Ostry z krwotokiem i perforacją'),
        ('3', 'Ostry bez krwotoku i perforacji'), ('4', 'Przewlekły lub nieokreślony z krwotokiem'),
        ('5', 'Przewlekły lub nieokreślony z perforacją'), ('6', 'Przewlekły lub nieokreślony z krwotokiem i perforacją'),
        ('7', 'Przewlekły bez krwotoku i perforacji'), ('9', 'Nieokreślony jako ostry lub przewlekły, bez krwotoku i perforacji')],
}


def uporzadkuj(kody):
    """Czyści kody (†/* do pola "oz"), pomija znaczniki umiejscowienia z rozdziału M (same cyfry),
    uzupełnia brakujący kod nadrzędny kategorii (najwęższy blok obejmujący) i wspólne podziały na 4. znak."""
    wynik, widziane = [], set()
    for k in kody:
        kod = k['k']
        if re.fullmatch(r'\d', kod):
            continue
        k = dict(k)
        oz = ''.join(c for c in kod if c in '†*')
        k['k'] = kod.replace('†', '').replace('*', '')
        k['r'] = k['r'].replace('†', '').replace('*', '')
        if oz:
            k['oz'] = oz
        if k['k'] in widziane:
            continue
        widziane.add(k['k'])
        wynik.append(k)
    zakresy = [(k['k'].split('-')[0], k['k'].split('-')[1], k['k']) for k in wynik if k['t'] in ('r', 'b')]
    for k in wynik:
        if k['t'] in ('k', 'b') and not k['r'] or (k['t'] == 'b' and k['r'] == k['k']):
            pasujace = [(z[1] > z[0] and (z[1], z[0]), z[2]) for z in zakresy
                        if z[2] != k['k'] and z[0] <= k['k'][:3] and k['k'].split('-')[-1][:3] <= z[1]]
            if pasujace:
                # najwęższy zakres
                k['r'] = min(pasujace, key=lambda x: (ord(x[1].split('-')[1][0]) * 100 + int(x[1].split('-')[1][1:3])) -
                             (ord(x[1].split('-')[0][0]) * 100 + int(x[1].split('-')[0][1:3])))[1]
    istniejace = {k['k'] for k in wynik}
    dodane = []
    for kategorie, podzial in WSPOLNE_PODZIALY.items():
        for kat in kategorie:
            for znak, nazwa in podzial:
                kod = kat + '.' + znak
                if kat in istniejace and kod not in istniejace:
                    dodane.append({'k': kod, 'n': nazwa, 'r': kat, 't': 'p', 'z': 1})
    wynik.extend(dodane)
    wynik.sort(key=lambda k: (k['k'].split('-')[0], 0 if k['t'] == 'r' else 1 if k['t'] == 'b' else 2, k['k']))
    return wynik


def zapisz(kody, cel, meta):
    meta = dict(meta, liczba=len(kody), typy=dict(collections.Counter(k['t'] for k in kody)),
                uzupelnione=sum(1 for k in kody if k.get('z')))
    with open(cel, 'w', encoding='utf-8') as f:
        json.dump({'meta': meta, 'kody': kody}, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')


def main():
    if sys.argv[1] == '--popraw':
        d = json.load(open(sys.argv[2], encoding='utf-8'))
        zapisz(uporzadkuj(d['kody']), sys.argv[2], d['meta'])
        print(json.load(open(sys.argv[2], encoding='utf-8'))['meta'])
        return
    zrodlo = sys.argv[1]
    root = wczytaj(zrodlo)
    if '--diagnoza' in sys.argv:
        diagnoza(root)
        return
    cel = sys.argv[2] if len(sys.argv) > 2 else 'symulator_icd10.json'
    kody = konwertuj(root)
    if len(kody) < 1000:
        diagnoza(root)
        sys.exit(f'Za mało kodów ({len(kody)}) – sprawdź strukturę pliku.')
    kody = uporzadkuj(kody)
    zapisz(kody, cel, {'schemat': 'symulator-icd10/1',
                       'zrodlo': 'ICD-10, polska wersja – Centrum e-Zdrowia (Rejestr Systemów Kodowania, dane.gov.pl)',
                       'wersja': (root.findtext('{http://rsk.rejestrymedyczne.csioz.gov.pl}name') or '') + ' v' + root.attrib.get('version', ''),
                       'uwaga': 'z=1: podkategoria uzupełniona ze wspólnego podziału bloku; oz: oznaczenie †/* (kod przyczyny/objawu)'})
    print(f'{cel}: {len(kody)} kodów; przykłady:', kody[:3], [k for k in kody if k['k'].startswith('E11')][:4])


if __name__ == '__main__':
    main()
