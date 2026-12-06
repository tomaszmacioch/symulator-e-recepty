"""Kontrola słownika ICD-10 i automatycznych dopasowań wskazań (uruchom z katalogu głównego repozytorium)."""
import csv
import json

icd = {k['k']: k for k in json.load(open('symulator_icd10.json', encoding='utf-8'))['kody']}
assert icd['I10']['n'].startswith('Nadciśnienie samoistne'), icd['I10']
assert icd['E11']['r'] == 'E10-E14' and icd['E11.2'].get('z') == 1
assert 'A17' in icd and icd['A17'].get('oz') == '†'
assert not any(k.isdigit() for k in icd)

S = json.load(open('symulator_icd_wskazania.json', encoding='utf-8'))['t']


def kody(poczatek):
    t = next(t for t in S if t.startswith(poczatek))
    return S[t]


assert kody('Leczenie nadciśnienia tętniczego samoistnego') == ['I10']
assert kody('Cukrzyca typu 2, u pacjentów stosujących co najmniej jeden lek') == ['E11']
k = kody('Zapobieganie udarom mózgu i zatorowości systemowej u dorosłych pacjentów z niezastawkowym')
assert k == ['I48'], k          # udar i zatorowość to cel profilaktyki (audyt 06.12.2026)
assert kody('Zmniejszenie ryzyka incydentów sercowych u pacjentów po przebytym zawale') == ['I25.2']
assert kody('Schizofrenia u dorosłych') == ['F20']
assert kody('Astma; Przewlekła obturacyjna choroba płuc')[:2] == ['J45', 'J44']
assert kody('Jadłowstręt psychiczny (F50.0; F50.1') == ['F50.0', 'F50.1']
assert kody('anemia aplastyczna') == ['D61']
# skrót AML nie może trafić w „amlodypinę”
assert not any('C92.0' in k for t, k in S.items() if 'amlodyp' in t.lower() and 'białacz' not in t.lower())

wiersze = list(csv.DictReader(open('dopasowania_icd10.csv', encoding='utf-8-sig'), delimiter=';'))
assert wiersze and set(wiersze[0]) >= {'id_wskazania', 'kod', 'glowne', 'metoda', 'pewnosc', 'tekst'}
for w in wiersze:
    if w['kod'] and '-' not in w['kod']:
        assert w['kod'] in icd, w['kod']
print('ICD-10: OK', len(icd), 'kodów,', len(S), 'wskazań z kodem,', len(wiersze), 'wierszy CSV')
