# Wdrożenie audytu ankiet – tura 4 (06.12.2026)

Tura 4 obejmowała 182 brzmienia wskazań, które powstały po korekcie podziału ChPL w czasie weryfikacji uwag P0.
To ostatnia tura audytu. Generator nie tworzy już pliku `ankiety_nowe_do_audytu.csv`, a w danych nie ma wskazań
z ankietą bez audytu ani bez weryfikacji ręcznej.

## Co przyjęto

- `ankiety_po_audycie_tura4.csv` – 159 poprawionych ankiet. W generatorze mają pierwszeństwo przed audytem 1
  i ankietą wygenerowaną, ale ustępują ankietom ręcznym.
- Zmiany wieku z rejestru tury 4. Pięć pól `wiek_min` wyczyszczono (wiek z nagłówka produktu, nie ze wskazania),
  a dla W131698f743 ustawiono 18.
- Nowe pytania o wiek liczone z PESEL:
  - „ma co najmniej 6 miesięcy życia” i „osoba otrzymująca szczepionkę ukończyła co najmniej 6 miesięcy życia” → `ge:6:m`;
  - „dziecko w wieku powyżej 1 roku” → `gt:1:l`;
  - „pacjent w wieku powyżej 4 lat” → `gt:4:l`.

  Pytania złożone, np. „więcej niż 4 lata **i** populacja pediatryczna”, nadal zostają do odpowiedzi lekarza.

## Naprawy źródeł (uwagi otwarte)

| Uwaga | Rozwiązanie |
|---|---|
| W8b32ce5870 – kryptokokoza: nawias „w tym zapalenie opon” sprzeczny z „bez zajęcia OUN” | Nawias usunięty z tej gałęzi; nowe ID W41fe0829f2, ankieta z tury 4 przeniesiona |
| W10995e1490 – sytagliptyna: doklejony początek „w trójskładnikowej terapii…” | Obcięty. To samo brzmienie miało już ID W6c61795b9f z ankietą z tury 4 |
| 15 fragmentów DPP-4 bez nadrzędnej populacji | `wiek_min` 18 (sytagliptyna i wildagliptyna są wskazane tylko u dorosłych) |
| W31adac537b – deksametazon: 3 sklejone pozycje | Rozdzielenie: W718914c6fb (ciężkie zakażenia + terapia przeciwinfekcyjna), W4890394919 (leczenie paliatywne nowotworów), W3b70032283 (COVID-19: wiek ≥12 z PESEL, masa ≥40 kg, tlenoterapia, U07.1) |
| Wc1581f0c7f – azatiopryna: urwane warunki b–c | Odtworzone wskazanie nadrzędne Wade3704305: lista chorób autoimmunologicznych ∧ (oporność ∨ przeciwwskazanie ∨ ciężkie DN po GKS); kody ICD dla każdej choroby |
| Wc42133a7ea – flukonazol: brak nagłówka profilaktyki u dorosłych | Wcc6a90f527 „Zapobieganie zakażeniom grzybiczym u pacjentów dorosłych z przedłużającą się neutropenią…”, wiek ≥18 |
| Wc10594d951 – Ladinorm: brak „u dorosłych” i warunku po zawale | Pełne brzmienie Wbbcaa51c6e, wiek ≥18, pytanie P7 o objawy niewydolności serca i rozpoczęcie >48 h po zawale |
| W819c03f28b – MIZS bez nagłówka „leczenie wspomagające w zaostrzeniu” | Dopisany kontekst; nowe ID Wede0b2b4af, ankieta z tury 4 + P3, ICD M08 zamiast M05/M06 |
| Wc42e6d7f87 – Medoxa: nagłówek „inne zapalenia stawów…, gdy nie można stosować NLPZ” | Dodatkowe pytanie o nasilenie i niemożność stosowania NLPZ (także Wc2fcead2a6 i W65e58a5d95 spod tego samego nagłówka) |
| W90ada521c7 – „w ciężkich przypadkach powyżej 2–3 miesięcy” | Ankieta z tury 4 nie robi z tego warunku wieku ani czasu leczenia – zamknięte bez zmiany tekstu |
| Wd109970357 – Cortineff | Decyzja użytkownika: P1 pierwotna niewydolność kory nadnerczy (choroba Addisona) ∨ P2 wtórna |
| W581fa80b1e – CAD/PAD | Decyzja użytkownika: okres udaru dosłownie jak w obwieszczeniu. P9 doprecyzowane: doustna terapia przeciwzakrzepowa niezależna od ocenianego leku |
| W7633ff0347 – Bactrim: wiek z nagłówka produktu | P3 „w wieku powyżej 12 lat” liczone z PESEL (Bactrim i Bactrim Forte) |
| 28 uwag Depo-Medrol (podanie domięśniowe) | Zdanie jest już uwagą produktu z ChPL (`dokumenty['19260']`) – zamknięte |

## ICD-10 (17 uwag)

Wszystkie wprowadzono do `korekty_icd10.csv` (źródło „audyt ankiet tura 4”):

- W581fa80b1e: −I63, −I64, −I50; +I20, +I25;
- W3f7a768846: −L00-L08; +B35, +B36.0, +B37.0;
- W28c23ec90b: +B37;
- kryptokokoza (W41fe0829f2, Wa7c455357f): −G00-G03, −A39, −A87, zostaje B45;
- W83cbaf8df9, W7633ff0347: −J12-J18; +B59;
- W36384f3be5: −I00-I02;
- Wff1bc841fb: −K52.9, −K59.1; +A00-A09;
- W525dfe66e2: −J33;
- W600b5efda6: +N45;
- W35524e44da: +N70, +N71, +N73;
- Wede0b2b4af: M08;
- W48115ccac6: +M08;
- W47da7755b3: −I30, −I40; +I01.2;
- W876ab6a3da: −M00-M25, −M79.0, −I30, −I40; +I01.2;
- Wcb46db42a4: +I20, +I25.

## Pozostaje otwarte

W9de81c2d29 (zakażenia dróg oddechowych, P1): nie wiadomo, czy nawias „jako kontynuacja leczenia parenteralnego” dotyczy
całej pozycji. Program pokazuje przy tej ankiecie ostrzeżenie.
