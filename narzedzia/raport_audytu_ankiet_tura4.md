# Audyt ankiet — tura 4

Data: 6 grudnia 2026 r.  
Projekt: symulator e-recept.  
Materiał: `ankiety_nowe_do_audytu.csv` oraz `weryfikacja_P0_2026-12-06.md`.

## Wynik i status przekazanego pliku

Przejrzano wszystkie **182 wskazania** z nowego eksportu: 181 z oznaczeniem `chpl` i 1 z oznaczeniem `obwieszczenie`. Poprawiono ankiety dla **159 ID**. W tej liczbie **57 wskazań wcześniej nie miało żadnego pytania**. Korekty obejmują treść pytań, zakres warunków, alternatywy, wyłączenia oraz warunki wieku i masy.

**Nowego eksportu nie można uznać za pozbawiony problemów P0.** Poprawki segmentacji opisane w notatce wejściowej nie usunęły wszystkich błędów generatora pytań. Nadal występują również rekordy wymagające naprawy tekstu źródłowego albo kodów. To ustalenie o dostarczonych danych; nie jest dowodem, że każdy taki rekord aktualnie powoduje błąd w działającej aplikacji.

Plik `ankiety_po_audycie_tura4.csv` jest kompletną wersją ankiet po korektach w **tym samym układzie 11 kolumn**. Zawiera również wskazania z otwartymi uwagami, aby zachować pełny zbiór i identyfikatory. **Nie należy utożsamiać obecności rekordu w tym pliku z jego pełnym zatwierdzeniem do automatycznej kwalifikacji.** Status każdego ID znajduje się w `status_wszystkich_wskazan_tura4.csv`, a nierozstrzygnięte kwestie w `uwagi_otwarte_tura4.csv`.

| Miara | Przed | Po |
|---|---:|---:|
| Unikalne wskazania | 182 | 182 |
| Wiersze CSV bez nagłówka | 247 | 407 |
| Pytania | 182 | 399 |
| Wskazania bez pytań | 65 | 8 |

W rejestrze zapisano **165 operacji**: 159 zastąpień ankiet oraz 6 zmian pola `wiek_min`. Pole `plec` i `wiek_max` nie wymagały zmiany w zastosowanych korektach. Większa liczba wierszy wynika z uzupełnienia pytań, a nie dodania nowych wskazań.

Wśród poprawianych ankiet priorytety oceniono następująco: **P0 — 111 ID, P1 — 46 ID, P2 — 2 ID**. P0 oznacza problem mogący zmienić wynik kwalifikacji w istotny sposób; P1 — inne istotne braki lub potrzebę doprecyzowania; P2 — korektę czytelności. Priorytet opisuje wagę ustalenia w danych, nie wynik testu aplikacji.

## Najważniejsze poprawki pytań i logiki

### 1. CAD/PAD — brak dodatniego warunku kwalifikacji

`W581fa80b1e`: pierwotna formuła była wyłącznie negacją listy wyłączeń. Sam brak wyłączeń mógł więc dać wynik dodatni bez potwierdzenia CAD/PAD. Dodano wymagane rozpoznanie oraz uporządkowano zakres ciężkiej niewydolności serca. W każdym wyłączeniu dotyczącym terapii przywrócono znaczenie **konieczności** jej stosowania.

Schemat po korekcie: **CAD lub PAD AND brak któregokolwiek wyłączenia**. Pozostają otwarte uwagi o referencji czasu udaru, znaczeniu odrębnej potrzeby doustnej antykoagulacji i mapowaniu ICD. Materiał MZ wskazany w źródłach jest dokumentem Komisji Ekonomicznej potwierdzającym brzmienie listy; nie stanowi potwierdzenia aktualnej refundacji konkretnego produktu na dzień audytu. Podstawą analizy logicznej jest tekst załączonego CSV.

### 2. Przykłady nie mogą stać się obowiązkową cechą każdego pacjenta

`W83cbaf8df9` i `W7633ff0347`: sformułowanie „w szczególności” nie uzasadnia wymagania ciężkich zaburzeń odporności od wszystkich pacjentów. Rozdzielono leczenie i profilaktykę PJP, aby profilaktyka nie wymagała czynnego zapalenia płuc.

`We93e318b5d` i `W024c2eb755`: podejrzenie hiperaldosteronizmu wskazane jako szczególny przypadek nie jest wymagane u wszystkich pacjentów leczonych z powodu obrzęków. Zachowano właściwą przyczynę obrzęków i nieskuteczność innych sposobów leczenia.

W `W600b5efda6`, `W35524e44da` oraz `W32cf4aa3e3` etiologia gonokokowa pozostaje jedną z możliwości. Jeżeli jest potwierdzona, wymagana jest wrażliwość szczepu: **rozpoznanie AND (brak etiologii gonokokowej OR wrażliwy szczep)**. Nieznana etiologia nie może być automatycznie potraktowana jako jawne zaprzeczenie.

### 3. Alternatywy lecznicze

| Przypadek | Zachowana zależność po korekcie |
|---|---|
| `W9d01dd59a9`, `W9f8c6b28fa` — homozygotyczna hipercholesterolemia rodzinna | Właściwa postać choroby AND (uzupełnienie innych metod OR ich niedostępność). |
| `Wa300dcb3a2`, `W1440556c06` — sytagliptyna/metformina | Wspólne leczenie pomocnicze z dietą i aktywnością AND (niedostateczna kontrola przy maksymalnej tolerowanej dawce metforminy OR już stosowane połączenie obu leków). |
| `W48115ccac6` — RZS | Leczenie wspomagające AND (krótkie leczenie zaostrzenia/pogorszenia OR wymagane małe dawki podtrzymujące). Młodzieńcza postać nie jest obowiązkowa dla wszystkich. |
| `W368d48129b` — MIZS | Ciężka progresja ogólnoustrojowa OR (zapalenie tęczówki i ciała rzęskowego AND nieskuteczne leczenie miejscowe). |
| `Wf6f4b134ee` — zespół nerczycowy | Dwie kompletne gałęzie; toczeń nie jest warunkiem wariantu idiopatycznego. |
| `Wbb373df459` — powikłania NLPZ | Alternatywne cele leczenia/profilaktyki; nie wymaga się jednocześnie wrzodu i nadżerek ani czynnego uszkodzenia w każdej profilaktyce. |

Powyższe korekty dotyczą relacji między warunkami podanymi w eksporcie. Wskazania RZS i alergiczne skonfrontowano także z pkt 4.1 ChPL Depo-Medrol. Dane cukrzycowe zawierają kilka powtarzalnych wariantów — poprawki zastosowano do każdego odpowiedniego ID, nie tylko do jednego przykładu.

### 4. Brakujące warunki

Przywrócono m.in. wymagane współleczenie przeciwgruźlicze, toksyczny przebieg ciężkich zakażeń, właściwą etiologię infekcji, fazę zaostrzenia, leczenie wspomagające, paliatywny cel terapii oraz pełne wymagania niewystarczającej kontroli glikemii. Pytania urwane po zwrotach takich jak „w przypadku” zastąpiono pełnymi warunkami.

W siedmiu wskazaniach alergicznych zachowano: **(ciężki przebieg OR niemożność normalnego funkcjonowania) AND nieskuteczność tradycyjnych metod**. Jest to wspólny warunek pkt 4.1 odpowiadającej ChPL, a nie dowolnie dodany próg ciężkości.

### 5. Wiek, masa i płeć

Pytania odtwarzają dokładne nierówności: **≥6 miesięcy, >1 rok, ≥10 kg, >4 lata, <45 kg, ≥45 kg**. Nie zaokrąglano wieku >1 rok do 2 lat ani >4 lata do 5 lat. Samo słowo „młodzież” nie zostało zamienione na umowne minimum 12 lat.

| ID / grupa | Zmiana |
|---|---|
| `Wab25a28bd7`, `Wedfb106ff0`, `W70c3c018dd`, `W845a3eada8` | Usunięto przybliżone globalne `wiek_min=4`; pełny warunek dzieci/młodzieży w wieku **>4 lata** jest w pytaniu. Puste pole wieku nie znosi tego warunku. |
| `W31adac537b` | Usunięto globalne `wiek_min=12`. Wiek ≥12 lat, masa ≥40 kg i tlenoterapia pozostają w gałęzi COVID-19; nie obejmują pozostałych dwóch wskazań. |
| `W131698f743`, nazwany Metsigletic | Uzupełniono `wiek_min=18` na podstawie jednoznacznego wspólnego nagłówka pkt 4.1 ChPL RPL41024. |
| `W14042ae677` | Pytanie dotyczy ciąży kobiety otrzymującej szczepionkę. Wiek chronionego niemowlęcia nie został przypisany matce. Zachowano `plec=K`. |
| `Wd1bbb7dc62` | Menopauza i histerektomia obejmują całą opisaną gałąź HTZ, a nie tylko jeden przykład objawów. Zachowano `plec=K`; porównano odpowiednie zdanie ChPL Systen 50. |

Nie dodawano administracyjnego filtra płci wyłącznie na podstawie nazwy narządu lub choroby. Jeśli rozpoznanie i pytanie już określają właściwy stan, nie zastępowano go dodatkowym nieobecnym w tekście ograniczeniem.

## Pozostające kwestie — osobny rejestr

Pozostały **74 uwagi dla 66 ID**. Spośród nich 58 wskazań ma już poprawione pytania, ale nadal wymaga rozstrzygnięcia innej kwestii. Najwyższy otwarty priorytet to P0 dla **11 ID** oraz P1 dla **55 ID**. Liczby uwag i ID nie są równoważne: jeden rekord może mieć kilka niezależnych uwag.

### Otwarte P0

| ID | Co trzeba rozstrzygnąć lub naprawić |
|---|---|
| `W581fa80b1e` | Kody wyłączeń trafiły do dodatniego rozpoznania, a brakuje CAD. Pytania są poprawione, mapowanie pozostaje otwarte. |
| `W3f7a768846` | Grzybicom przypisano zakres L00–L08, który je wyklucza. |
| `W8b32ce5870`, `Wa7c455357f` | Kryptokokozie dodano kody innych etiologii zapalenia opon; w pierwszym rekordzie pozostaje również sprzeczny nawias o ZOMR przy braku zajęcia OUN. |
| `W36384f3be5` | Gorączkę reumatyczną potraktowano jako dodatnie wskazanie, choć tekst mówi o braku danych dla jej zapobiegania. |
| `Wd109970357` | Niejednoznaczność pierwotnej/wtórnej niewydolności i choroby Addisona występuje w samym pasującym źródle. Potrzebna interpretacja w kontekście konkretnego produktu. |
| `W819c03f28b` | Sprawdzić odziedziczenie wspólnego warunku leczenia wspomagającego w zaostrzeniu z pasującej ChPL; osobno uzupełnić mapowanie postaci młodzieńczej. |
| `Wc1581f0c7f` | Osierocone warunki stosowania azatiopryny bez nadrzędnego wskazania i pierwszej alternatywy. Nie stanowią samodzielnej ankiety. |
| `Wc42133a7ea` | W pasującej ChPL jest to gałąź zapobiegania zakażeniom; w CSV brakuje nagłówka profilaktyki i kontekstu populacji. |
| `W31adac537b` | Wciąż scalone trzy odrębne pozycje. Należy rozdzielić źródło, mapowanie oraz wybór właściwej gałęzi. |
| `Wc10594d951` | Ucięte warunki pełnej ChPL Ladinorm i nierozstrzygnięty zakres gałęzi. Korekta według obecnego tekstu nie zamyka tej uwagi. |

### Dwie zbiorcze kwestie kontekstu produktu

**28 ID** odpowiada sekcji 4.1.A ChPL Depo-Medrol. W źródle istnieje wspólny warunek dotyczący podania domięśniowego, gdy leczenie doustne nie może być zastosowane. CSV nie pokazuje przypisania produktu ani „Uwag z ChPL”. Trzeba sprawdzić, czy ten warunek jest odpowiednio uwzględniony w działającym mechanizmie. To **jedna kategoria weryfikacji obejmująca 28 ID, nie 28 potwierdzonych błędów programu**.

**15 anonimowych fragmentów** terapii przeciwcukrzycowych wymaga powiązania z produktem i wspólnym nagłówkiem populacji. Podobieństwo do ChPL leków dla dorosłych nie wystarcza do automatycznego dopisania `wiek_min=18` wszystkim takim rekordom. To również jedna zbiorcza kwestia kontekstu, a nie 15 dowiedzionych błędów aplikacji. Inaczej potraktowano nazwany w tekście Metsigletic, którego pełna ChPL pozwoliła jednoznacznie odtworzyć próg.

Pozostałe uwagi P1 dotyczą m.in. zakresu nawiasu o leczeniu parenteralnym, czasu rozpoczęcia/udaru, urwanego prefiksu następnej pozycji i innych braków kontekstu. Każda ma wskazany ID, opis i źródło w CSV uwag.

## ICD-10 — wykryte problemy, bez cichej zmiany mapowań

Przy przeglądzie ankiet zapisano **17 konkretnych uwag do kodów**. Zawiera je `uwagi_ICD10_tura4.csv`: stan przed, kody do usunięcia, proponowany kierunek uzupełnienia, uzasadnienie i strony klasyfikacji.

**Kody `rozpoznanie` i `cel_profilaktyki` w głównym pliku zachowano.** Jest to audyt nowej puli ankiet, a nie ponowny kompletny audyt wszystkich wcześniejszych mapowań. Propozycje ICD trzeba odnieść do źródłowego mapowania i produktu. Samo dopisanie pytania nie naprawi braku kodu, przez który właściwa ankieta w ogóle nie zostanie wybrana.

W szczególności rozróżniono dodatnie rozpoznanie, wyłączenie, przykład oraz cel profilaktyki. Nie wprowadzano automatycznego dziedziczenia rozpoznań między sąsiednimi wskazaniami ani samodzielnego użycia kodu manifestacji oznaczonego gwiazdką. Zakresy kodów mogą nadal pełnić funkcję grup wyszukiwania, ale potrzebują właściwych pytań doprecyzowujących.

## Walidacja i jej granice

1. Sprawdzono kompletność ręcznego przeglądu **182/182 ID**.
2. Zachowano kolejność wskazań, identyfikatory, źródło, tekst oraz oba pola ICD. Zachowano nagłówek 11 kolumn, średnik, UTF-8 z BOM i poprawny odczyt/zapis CSV.
3. Wszystkie końcowe formuły dają się sparsować i odwołują się wyłącznie do pytań obecnych w danym wskazaniu. Nie ma powielonych numerów pytań ani konfliktów pól wewnątrz jednego ID.
4. **584/584 scenariuszy** dało oczekiwany wynik; obejmują wszystkie 159 poprawione ankiety. Są wśród nich alternatywne gałęzie, wyłączenia oraz opisane przypadki graniczne.
5. Każde nowe pytanie ma zapisany fragment dowodowy występujący dosłownie w tekście jego wskazania. Uzupełnienie pola wieku Metsigletic jest odrębną, jawną korektą na podstawie pełnej ChPL.
6. Wykonano dodatkowo 18 kontroli odrzucania nieznanej odpowiedzi w niezależnym walidatorze przy formułach z negacją. To zabezpieczenie walidatora audytowego, nie wynik testu silnika aplikacji.

**Nie uruchamiano trybu Automatyczne ani kodu aplikacji — nie został dołączony.** Scenariusze sprawdzają wynik formuły po przypisaniu odpowiedzi TAK/NIE. Przypadek „dokładnie 45 kg” zawiera oczekiwaną odpowiedź na konkretne pytanie; nie jest testem parsowania masy lub daty urodzenia przez aplikację. Wiek w miesiącach i ścisłe nierówności wymagają odpowiedniej interpretacji w formularzu. Zachowane pola `wiek_max=17` należy stosować zgodnie z istniejącą reprezentacją ukończonych lat, a nie jako granicę 17,000 roku przy ciągłym obliczeniu wieku.

Wynik kwalifikacji nie może wynikać z automatycznej zamiany pustej lub nieznanej odpowiedzi na NIE. Ma to szczególne znaczenie dla negowanych wyłączeń. W systemie trzeba również odróżniać warunek nieznany od pytania nieistotnego dla już wybranej, kompletnej gałęzi.

## Jak przekazać wynik do dalszej pracy

- Jako pełny stan ankiet użyć `ankiety_po_audycie_tura4.csv`, zachowując połączenie przez `id_wskazania` z rejestrem statusów.
- Wskazania z otwartym P0 utrzymać w ścieżce ręcznego rozstrzygnięcia do naprawy źródła/mapowania. Dla P1 rozstrzygnąć opisaną kwestię przed uznaniem rekordu za w pełni zweryfikowany.
- Poprawki generatora oprzeć na klasach błędów: utrata wspólnych nagłówków, zbyt wąski zakres nawiasu/zaimka, niewłaściwe AND/OR, przykłady potraktowane jako konieczne, pominięte progi i mylenie osoby leczonej z beneficjentem profilaktyki.
- Następny eksport powinien dołączać identyfikator produktu/ChPL, wersję dokumentu, miejsce źródłowe, kontekst nadrzędny oraz informację, czy wspólny warunek jest sprawdzany przez automat. To pozwoli zamknąć zbiorcze uwagi kontekstowe bez ponownego zgadywania.
- Scenariusze z `testy_logiki_tura4.csv` wykorzystać jako przypadki akceptacyjne po włączeniu danych do rzeczywistego mechanizmu. Do powtórzenia kontroli plików służy `python sprawdz_audyt_tura4.py`.

Uwzględniono decyzje z notatki P0: ostrzeżenia nie zostały automatycznie zamienione we wskazania, nie przywracano globalnie usuniętych uwag produktowych, a udokumentowany wspólny kontekst można odtwarzać po pewnym przypisaniu produktu. W tej nowej puli nie ma podstaw do ponownego zmieniania przyjętych wcześniej rozstrzygnięć o aprepitancie ani kryteriach SGLT2/GLP-1; ich nie modyfikowano.

## Zawartość pakietu

| Plik | Przeznaczenie |
|---|---|
| `ankiety_po_audycie_tura4.csv` | Wszystkie 182 wskazania po korektach, oryginalny układ 11 kolumn. |
| `rejestr_zmian_tura4.csv` | Każda zastosowana operacja, stan przed/po i uzasadnienie. |
| `status_wszystkich_wskazan_tura4.csv` | Status każdego ID i przesłanka ręcznego przeglądu. |
| `uwagi_otwarte_tura4.csv` | Wszystkie nierozstrzygnięte uwagi, w tym kwestie kodów. |
| `uwagi_ICD10_tura4.csv` | Osobny wyciąg propozycji dotyczących mapowań. |
| `testy_logiki_tura4.csv` | Scenariusze z jawnymi odpowiedziami i oczekiwanymi wynikami. |
| `uzasadnienia_pytan_tura4.csv` | Pytania oraz fragmenty tekstu wskazania stanowiące dowód. |
| `sprawdz_audyt_tura4.py` | Niezależny od aplikacji walidator plików i scenariuszy. |
| `manifest_audytu_tura4.json` | Statystyki, sumy SHA-256 i lista źródeł. |
| `material_wejsciowy/` w ZIP | Niezmienione kopie obu załączników tej tury. |

## Źródła

Pierwszym źródłem dla warunków jest załączony tekst konkretnego wskazania. Źródła urzędowe służą sprawdzeniu kontekstu i trudnych rozstrzygnięć. W anonimowych fragmentach podobieństwo treści nie jest równoznaczne z dowiedzionym powiązaniem z konkretnym produktem. Szczegółowe adresy są również przy poszczególnych zmianach i uwagach.

1. [CeZ — ICD-10, tom I, wydanie 2008, polskie wydanie 2012](https://ezdrowie.gov.pl/pobierz/icd_10_tom_i)
2. [43_Ospen_1000_tabl_powl_1_000_000_jm.pdf](https://leki.urpl.gov.pl/files/43_Ospen_1000_tabl_powl_1_000_000_jm.pdf)
3. [Systen 50 — ChPL URPL](https://leki.urpl.gov.pl/files/50_SYSTEN_50.pdf)
4. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/1455/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/1455/characteristic)
5. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/1597/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/1597/characteristic)
6. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/2201/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/2201/characteristic)
7. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/22461/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/22461/characteristic)
8. [Azathioprine VIS — nadrzędne wskazanie i warunki](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/24734/characteristic)
9. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/35346/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/35346/characteristic)
10. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/36610/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/36610/characteristic)
11. [Metsigletic — populacja dorosłych i schematy skojarzone](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/41024/characteristic)
12. [Medoxa — MIZS i pozostałe wskazania](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/45381/characteristic)
13. [Ladinorm — pełny zakres pkt 4.1](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/46090/characteristic)
14. [Orungal — pkt 4.1, kryptokokoza i inne grzybice](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/4990/characteristic)
15. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/5002/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/5002/characteristic)
16. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/7865/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/7865/characteristic)
17. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/867/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/867/characteristic)
18. [https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/868/characteristic](https://rejestry.ezdrowie.gov.pl/api/rpl/medicinal-products/868/characteristic)
19. [Bioprazol — powikłania NLPZ](https://rejestrymedyczne.ezdrowie.gov.pl/api/rpl/medicinal-products/10220/characteristic)
20. [Piramil — nefropatie i prewencja po zawale](https://rejestrymedyczne.ezdrowie.gov.pl/api/rpl/medicinal-products/13306/characteristic)
21. [https://rejestrymedyczne.ezdrowie.gov.pl/api/rpl/medicinal-products/1597/leaflet](https://rejestrymedyczne.ezdrowie.gov.pl/api/rpl/medicinal-products/1597/leaflet)
22. [Depo-Medrol — pkt 4.1, wspólne warunki i alternatywy](https://rejestrymedyczne.ezdrowie.gov.pl/api/rpl/medicinal-products/19260/characteristic)
23. [Dexamethasone Zentiva — trzy odrębne pozycje](https://rejestrymedyczne.ezdrowie.gov.pl/api/rpl/medicinal-products/46462/characteristic)
24. [Polprazol — pediatria i H. pylori](https://rejestrymedyczne.ezdrowie.gov.pl/api/rpl/medicinal-products/8159/characteristic)
25. [sitagliptin-sun-epar-product-information_pl.pdf](https://www.ema.europa.eu/pl/documents/product-information/sitagliptin-sun-epar-product-information_pl.pdf)
26. [diflucan-article-30-referral-annex-iii_pl.pdf](https://www.ema.europa.eu/pl/documents/referral/diflucan-article-30-referral-annex-iii_pl.pdf)
27. [MZ — dokument Komisji Ekonomicznej, 28–30 lipca 2025; pomocnicze potwierdzenie tekstu CAD/PAD](https://www.gov.pl/attachment/0a778355-a2bd-448a-96b2-d885868d09ea)
