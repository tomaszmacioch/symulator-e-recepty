#!/usr/bin/env python3
"""Decyzje użytkownika (06.12.2026) w sprawach otwartych po audycie 2 → korekty pojedynczych wskazań.

Czyta: dopasowania_icd10.csv (bieżący wynik), narzedzia/icd10_do_rozstrzygniecia_audyt2.csv (sprawy otwarte).
Dopisuje na końcu narzedzia/korekty_icd10.csv wiersze ze źródłem „decyzja użytkownika 06.12.2026” (poprzednie takie
wiersze zastępuje). Reguły ogólne tych decyzji są też w leksykonie – korekty dotyczą spraw, których leksykon nie obejmuje.
Skrypt sam przelicza dopasowania (przed i po dopisaniu decyzji).
"""
import collections
import csv
import re
import subprocess
import sys

ZRODLO = 'decyzja użytkownika 06.12.2026'
DECYZJE = {
    'EN_GLYCEMIC_CONTEXT': 'Kontrola glikemii bez nazwy choroby → E11',
    'EN_DIABETES_ALTERNATIVES': 'Typ cukrzycy niepodany → wszystkie typy E10–E14 jako alternatywy',
    'R02_DVT_ANATOMY': 'ZŻG → I80.1–I80.3, I80.8 (także kończyny górne), I82.8; bez żył powierzchownych',
    'R02_STROKE_HISTORY': 'Udar w wywiadzie → I69.3/I69.4 (następstwa udaru)',
    'R02_PAIN_SUBTYPE': 'R52.1 tylko przy „nieustępujący”, R52.2 tylko przy „przewlekły”, inaczej R52',
    'EN_AUTOIMMUNE_SCOPE': 'Tylko wymienione choroby; ogólne D89.9/M35.9 tylko bez wyliczenia',
    'N_AUTOIMMUNE_RANGE': 'Tylko wymienione choroby; ogólne D89.9/M35.9 tylko bez wyliczenia',
    'INF_CANDIDA_SEPSIS_CONDITIONAL': 'B37.7 tylko przy kandydemii; kandydoza inwazyjna → B37.8',
    'N_FOCAL_SUBTYPES': 'Napady ogniskowe → G40.0, G40.1, G40.2',
    'N_PSORIATIC_ARTHROPATHY_RANGE': 'ŁZS → L40.5 + M07.0–M07.3 (kody dodatkowe)',
    'EN_DIALYSIS_NOT_CKD': 'Dializy → N18 + Z99.2, bez Z49',
    'EX_DIALYSIS_ENCOUNTER_STATUS': 'Dializy → N18 + Z99.2, bez Z49',
}
# HIV (B20–B24 + Z21), zapalenie kaletek (M70–M71), alergiczne zapalenie spojówek (H10.1 + H10.4) – decyzja: bez zmian.

# 1) usuń poprzednie wiersze decyzji i przelicz dopasowania bez nich (decyzje liczone od stanu „przed decyzją”)
wiersze = [l for l in open('narzedzia/korekty_icd10.csv', encoding='utf-8-sig').read().splitlines() if not l.endswith(';' + ZRODLO)]
with open('narzedzia/korekty_icd10.csv', 'w', encoding='utf-8-sig', newline='') as f:
    f.write('\n'.join(wiersze) + '\n')
subprocess.run([sys.executable, 'narzedzia/dopasuj_icd10.py'], check=True, capture_output=True)

wynik = collections.defaultdict(dict)
teksty = {}
for x in csv.DictReader(open('dopasowania_icd10.csv', encoding='utf-8-sig'), delimiter=';'):
    teksty[x['id_wskazania']] = x['tekst']
    if x['kod']:
        wynik[x['id_wskazania']][x['kod']] = (x['glowne'], x['rola'])
sprawy = collections.defaultdict(set)
for x in csv.DictReader(open('narzedzia/icd10_do_rozstrzygniecia_audyt2.csv', encoding='utf-8-sig'), delimiter=';'):
    if x['regula'] in DECYZJE:
        sprawy[x['regula']].add(x['id_wskazania'])

nowe = []


def usun(i, k, r):
    nowe.append([i, 'usun', k, '', '', DECYZJE[r], ZRODLO])


def dodaj(i, k, g, rola, r):
    nowe.append([i, 'dodaj', k, g, rola, DECYZJE[r], ZRODLO])


for r, ids in sprawy.items():
    for i in sorted(ids):
        kody, t = wynik.get(i, {}), teksty.get(i, '').lower()
        if r == 'EN_GLYCEMIC_CONTEXT':
            for k in kody:
                if re.match(r'E1[0-4]', k):
                    usun(i, k, r)
            dodaj(i, 'E11', '1', 'rozpoznanie', r)
        elif r == 'EN_DIABETES_ALTERNATIVES':
            for k, (g, rola) in kody.items():
                m = re.match(r'E1([0-4])(\.\d)?$', k)
                if m:
                    for n in range(5):
                        dodaj(i, 'E1%d%s' % (n, m.group(2) or ''), g, rola, r)
        elif r == 'R02_DVT_ANATOMY':
            for k, (g, rola) in kody.items():
                if k == 'I80':
                    usun(i, k, r)
                    for n in ('I80.1', 'I80.2', 'I80.3', 'I80.8'):
                        dodaj(i, n, g, rola, r)
                elif k == 'I82':
                    usun(i, k, r)
                    dodaj(i, 'I82.8', g, rola, r)
        elif r == 'R02_STROKE_HISTORY':
            for k, (g, rola) in kody.items():
                if k in ('I63', 'I64'):
                    nowy = 'I69.3' if k == 'I63' else 'I69.4'
                    if rola == 'cel_profilaktyki':      # udar przyszły zostaje celem, przebyty dochodzi jako stan pacjenta
                        dodaj(i, nowy, '0', '', r)
                    else:
                        usun(i, k, r)
                        dodaj(i, nowy, g, rola, r)
        elif r == 'R02_PAIN_SUBTYPE':
            zostaje = dict(kody)
            for k, (g, rola) in kody.items():
                if (k == 'R52.1' and 'nieustępując' not in t) or (k == 'R52.2' and 'przewlek' not in t):
                    usun(i, k, r)
                    zostaje.pop(k)
                    if not any(z.startswith('R52') for z in zostaje):
                        dodaj(i, 'R52', g, rola, r)
                        zostaje['R52'] = (g, rola)
        elif r in ('EN_AUTOIMMUNE_SCOPE', 'N_AUTOIMMUNE_RANGE'):
            inne = [k for k, (g, _) in kody.items() if g == '1' and k not in ('D89.9', 'M35.9', 'M35.1')]
            if inne:
                for k in ('D89.9', 'M35.9', 'M35.1'):
                    if k in kody:
                        usun(i, k, r)
        elif r == 'INF_CANDIDA_SEPSIS_CONDITIONAL':
            if 'B37.7' in kody and 'kandydemi' not in t:
                g, rola = kody['B37.7']
                usun(i, 'B37.7', r)
                if 'B37.8' not in kody:
                    dodaj(i, 'B37.8', g, rola, r)
        elif r == 'N_FOCAL_SUBTYPES':
            for k in ('G40.1', 'G40.2'):
                if k in kody:
                    dodaj(i, 'G40.0', kody[k][0], kody[k][1], r)
                    break
        elif r == 'N_PSORIATIC_ARTHROPATHY_RANGE':
            if 'M07' in kody:
                usun(i, 'M07', r)
                for n in ('M07.0', 'M07.1', 'M07.2', 'M07.3'):
                    dodaj(i, n, '0', 'dodatkowy', r)
        elif r in ('EN_DIALYSIS_NOT_CKD', 'EX_DIALYSIS_ENCOUNTER_STATUS'):
            for k in kody:
                if k.startswith('Z49'):
                    usun(i, k, r)
            if 'N18' not in kody:
                dodaj(i, 'N18', '1', 'rozpoznanie', r)
            if 'Z99.2' not in kody:
                dodaj(i, 'Z99.2', '0', '', r)

with open('narzedzia/korekty_icd10.csv', 'a', encoding='utf-8', newline='') as f:
    w = csv.writer(f, delimiter=';', lineterminator='\n')
    for n in nowe:
        w.writerow(n)
print('korekt z decyzji:', len(nowe), {r: len(v) for r, v in sprawy.items()})
subprocess.run([sys.executable, 'narzedzia/dopasuj_icd10.py'], check=True, capture_output=True)   # 2) wynik z decyzjami
