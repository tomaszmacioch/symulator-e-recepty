# Weryfikacja uwag P0 z audytu ankiet – 06.12.2026

Audyt ankiet zgłosił 183 uwagi P0 (177 wskazań): 166 dla wskazań z ChPL i 17 dla wskazań z obwieszczenia.
Prawie wszystkie wynikały z błędnego podziału tekstu na wskazania, nie z treści ankiet.
Po poprawkach żadna uwaga P0 nie pozostała w programie.

## Decyzje użytkownika

- Aprepitant (cisplatyna >70 mg/m², doksorubicyna i cyklofosfamid) – wszystkie trzy leki łącznie, jak w tekście.
- Flozyny/GLP-1 (komunikat MZ z 04.10.2022) – progi kwalifikacji „obecnie lub w momencie rozpoczęcia leczenia”,
  jak w ankiecie gabinetu.
- Zdania z ChPL, które nie są wskazaniem (ostrzeżenia, zalecenia mikrobiologiczne, populacja produktu) –
  uwagi przy wskazaniach produktu („Uwagi z ChPL” w programie).
- „We wszystkich zarejestrowanych wskazaniach…” bez odczytanej ChPL – komunikat o braku ankiety
  (jak w gabinecie; lekarz wybiera Podstawową lub Wskazanie).

## Obwieszczenie (17 uwag)

`narzedzia/konwersja_symulator.py` – reguła `scal_fragmenty`:
- pozycje po wyliczeniu otwartym („takim jak”, „z którąkolwiek z poniższych cech”) zaczynające się małą literą
  są jego elementami: czynniki ryzyka w AF, wyłączenia CAD/PAD;
- „pacjenci …” po dwukropku to druga populacja tego samego wskazania (Coatoris);
- „x” w kolumnie wskazań = brak wskazania zarejestrowanego na tym poziomie – pomijane.

Istniejący `symulator_leki.json` poprawia `narzedzia/scal_fragmenty_wskazan.py --zapisz` (bez ponownej konwersji).

## ChPL (166 uwag)

1. Reguły ogólne w `narzedzia/wskazania_chpl.py`:
   - średnik w nawiasie nie dzieli wskazania;
   - pozycja kończąca się na „lub/oraz” łączy się z następną;
   - wstęp „…u pacjentów z:” (zapobieganie sercowo-naczyniowe) i „w skojarzeniu z:” wraca do treści;
   - punktor „− ” na początku wskazania jest usuwany;
   - zdania-zalecenia (`UWAGA_AUTO`) trafiają do uwag produktu.
2. Korekty ręczne: `narzedzia/wskazania_chpl_korekty.json` (źródło: `wskazania_chpl_korekty_zrodlo.py`), 191 wskazań i 8 dokumentów:
   - `uwaga` – zdanie przeniesione do uwag produktu;
   - `zastap` – rozdzielenie sklejonych wskazań lub przywrócenie urwanego zdania;
   - `dolacz` – kontynuacja zdania przerwana złamaniem wiersza;
   - `prefiks` – przywrócony początek zdania (terapia dwu-/trójskładnikowa);
   - `kontekst` – nagłówek populacji (np. „u dzieci w wieku powyżej 1 roku i o masie ciała ≥10 kg”)
     dopisany do kolejnych wskazań;
   - `dokumenty` – pełna lista odtworzona z pkt 4.1: glikokortykosteroidy (2201, 19260), inhibitory pompy protonowej
     (8159, 41844, 8709), cyprofloksacyna (1455, 1456), Citrolyt (1469).
   - Itrakonazol: warunek nieskuteczności leczenia pierwszego rzutu dotyczy tylko kryptokokozy u pacjentów z osłabioną
     odpornością lub z zajęciem OUN. Są dwa osobne wskazania kryptokokozy; pozostałe grzybice nie mają tego warunku.
3. Ankiety ręczne: `narzedzia/ankiety_reczne.csv` – mają pierwszeństwo przed audytem i generatorem:
   - ból (buprenorfina, morfina);
   - zapalenie naczyń;
   - flozyny/GLP-1;
   - aprepitant;
   - Coatoris;
   - zapobieganie sercowo-naczyniowe („miażdżyca LUB cukrzyca”);
   - telmisartan + HCTZ 80/25.

## Skutek

- Ankiety z audytu zachowane dla 2107 wskazań.
- 182 wskazania mają nowe brzmienie i ankietę wygenerowaną automatycznie. Program oznacza je uwagą P2.
  Lista do kolejnej tury audytu: `narzedzia/ankiety_nowe_do_audytu.csv`.
