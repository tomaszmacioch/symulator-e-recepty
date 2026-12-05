#!/usr/bin/env python3
"""Słownik ICD-10 (polska wersja, Centrum e-Zdrowia – Rejestr Systemów Kodowania) → symulator_icd10.json.

Wyjście (schemat symulator-icd10/1):
  {"meta": {...}, "kody": [{"k": "E11", "n": "Cukrzyca insulinoniezależna", "r": "E10-E14"}, {"k": "E11.0", "n": "Ze śpiączką", "r": "E11"}, ...]}
  k – kod, n – nazwa polska, r – kod nadrzędny (blok lub kategoria) – używany do „doszczegółowienia”.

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
    """Uniwersalny odczyt: element z atrybutem/podelementem będącym kodem ICD-10 oraz nazwą polską;
    hierarchia z zagnieżdżenia elementów."""
    wynik, widziane = [], set()

    def tekst(e, nazwy):
        for n in nazwy:
            v = e.attrib.get(n)
            if v:
                return v.strip()
        for c in e:
            if lokalna(c.tag).lower() in nazwy and (c.text or '').strip():
                return c.text.strip()
        return ''

    def chodz(e, rodzic):
        kod = tekst(e, ('code', 'kod', 'Code', 'Kod', 'id', 'value'))
        nazwa = tekst(e, ('name', 'nazwa', 'display', 'Name', 'Nazwa', 'description', 'opis', 'title'))
        nowy_rodzic = rodzic
        if kod and nazwa and (KOD.match(kod) or re.match(r'^[A-Z]\d{2}-[A-Z]\d{2}$', kod)):
            if kod not in widziane:
                widziane.add(kod)
                wynik.append({'k': kod, 'n': nazwa, 'r': rodzic or ''})
            nowy_rodzic = kod
        for c in e:
            chodz(c, nowy_rodzic)

    chodz(root, '')
    return wynik


def main():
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
    dane = {'meta': {'schemat': 'symulator-icd10/1', 'zrodlo': 'ICD-10, polska wersja – Centrum e-Zdrowia (Rejestr Systemów Kodowania, dane.gov.pl)',
                     'liczba': len(kody)}, 'kody': kody}
    with open(cel, 'w', encoding='utf-8') as f:
        json.dump(dane, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print(f'{cel}: {len(kody)} kodów; przykłady:', kody[:3], [k for k in kody if k['k'].startswith('E11')][:4])


if __name__ == '__main__':
    main()
