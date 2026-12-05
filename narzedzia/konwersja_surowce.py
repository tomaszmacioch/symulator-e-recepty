#!/usr/bin/env python3
"""Słownik surowców farmaceutycznych dla leków recepturowych symulatora.

Wejście: eksport Rejestru Produktów Leczniczych (URPL) – „Surowce farmaceutyczne”
(XML, schemat rpl/eksport-danych-v5.0.0, np. Surowce_Farmaceutyczne_stan_na_dzien_20261204.xml).
Wyjście: symulator_surowce.json (schemat symulator-surowce/1):

  {"meta": {...}, "surowce": [{"n": "Ureum (Mocznik)", "l": "Ureum"}, ...]}

  n – tekst podpowiedzi jak w gabinecie: „nazwa łacińska (nazwa polska)”; dla podłoży bez nazwy
      łacińskiej – sama nazwa polska;
  l – nazwa drukowana na recepcie (łacińska, a gdy jej brak – polska).

Pary różniące się tylko wielkością liter traktowane są jak jedna pozycja (jak w gabinecie).
Gotowe leki jako składnik („substancje (Nazwa handlowa)”) symulator buduje sam z symulator_leki.json.

Użycie: python narzedzia/konwersja_surowce.py ŹRÓDŁO.xml [symulator_surowce.json]
"""
import json
import re
import sys
import xml.etree.ElementTree as ET

NS = '{http://rejestry.ezdrowie.gov.pl/rpl/eksport-danych-v5.0.0}'


def czysc(t):
    return re.sub(r'\s+', ' ', (t or '')).strip()


def main(src, cel):
    root = ET.parse(src).getroot()
    widziane, wynik = set(), []
    for p in root.findall(NS + 'produktLeczniczy'):
        pl = czysc(p.get('nazwaProduktu'))
        lac = czysc(p.get('nazwaPowszechnieStosowana'))
        if lac.lower() in ('brak', '-', 'surowiec farmaceutyczny', 'nie dotyczy'):
            lac = ''
        if not pl and not lac:
            continue
        n = f'{lac} ({pl})' if lac and pl else (lac or pl)
        klucz = n.lower()
        if klucz in widziane:
            continue
        widziane.add(klucz)
        wynik.append({'n': n, 'l': lac or pl})
    wynik.sort(key=lambda x: x['n'].lower())
    dane = {
        'meta': {'schemat': 'symulator-surowce/1', 'zrodlo': 'Rejestr Produktów Leczniczych – surowce farmaceutyczne',
                 'stan_na_dzien': root.get('stanNaDzien') or '', 'liczba': len(wynik)},
        'surowce': wynik,
    }
    with open(cel, 'w', encoding='utf-8') as f:
        json.dump(dane, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    print(f'{cel}: {len(wynik)} surowców (stan na {dane["meta"]["stan_na_dzien"]})')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'symulator_surowce.json')
