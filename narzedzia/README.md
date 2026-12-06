# Symulator e-recepty — narzędzie konwersji danych

`konwersja_symulator.py` tworzy bazę leków symulatora (`symulator_leki.json`) z tych samych plików
źródłowych co RefundLek:

| Plik | Skąd | Co z niego bierzemy |
| --- | --- | --- |
| Załącznik do obwieszczenia MZ (XLSX) | gov.pl, co kwartał | arkusze A1 (refundacja), D1 (DZ, do 18 r.ż.), D2 (S, 65+, z uwagami), E (C, ciąża), G1/G2 (produkt polski) |
| Eksport Rejestru Produktów Leczniczych (XML, schemat v6.0.0) | rejestry.ezdrowie.gov.pl | produkty, opakowania z GTIN, kategoria dostępności, moc, postać, podmiot, substancje, ATC, drogi podania, linki ChPL i ulotki |
| `brakujace_chpl.xlsx` (opcjonalnie) | narzędzia RefundLek | ręcznie uzupełnione linki ChPL (np. leki rejestrowane centralnie w EMA) |

## Uruchomienie

```
pip install pandas openpyxl
python konwersja_symulator.py 84W_zalacznik_do_obwieszczenia.xlsx --rpl rpl_20261128.xml ^
    symulator_leki.json --chpl-uzupelnienie brakujace_chpl.xlsx --data-obwieszczenia "16 września 2026"
```

Wynikowy `symulator_leki.json` zastępuje plik w katalogu głównym repozytorium. Aplikacja pobiera go spod adresu
`https://raw.githubusercontent.com/tomaszmacioch/symulator-e-recepty/refs/heads/main/symulator_leki.json`
i przy następnym uruchomieniu z dostępem do sieci odświeży swoją kopię (tak jak RefundLek).

## Struktura `symulator_leki.json` (schemat `symulator-leki/1`)

```
meta: { schemat, wygenerowano, plik_obwieszczenia, data_obwieszczenia, zrodlo, plik_rpl,
        liczba_produktow, liczba_opakowan, liczba_opakowan_refundowanych }
produkty: [
  { id        identyfikator produktu w RPL (albo "A1-<GTIN>" dla pozycji spoza RPL)
    n         nazwa produktu            np. "MST Continus"
    s         nazwa powszechnie stosowana (substancja)   "Morphini sulfas"
    m         moc                       "10 mg"
    f         postać farmaceutyczna     "Tabletki powlekane o zmodyfikowanym uwalnianiu"
    pod       podmiot odpowiedzialny    "Mundipharma A/S"
    atc, dp   kody ATC, drogi podania
    sc        substancje czynne [{n, il, j, ilp, jp, inny}] — do „łącznej dawki substancji”
    chpl, ul  linki do ChPL i ulotki (przycisk „Informacje o leku”)
    wazne     czy pozwolenie jest ważne
    k         kategorie dostępności opakowań produktu (Rp, Rpz, Rpw, OTC, Lz) — Rpw = środek odurzający
    ref       czy produkt ma choć jedno opakowanie refundowane (zielony wiersz w tabeli wyników)
    op: [
      { g   GTIN
        k   kategoria dostępności opakowania
        o   opis opakowania           "60 tabl."
        il, j  liczba jednostek i jednostka ("60", "tabl.") — do liczenia sugerowanej liczby opakowań
        r   (tylko opakowania z A1 — plakietka REF)
          { cd cena detaliczna (= „100% (pełnopłatne)”), lim limit finansowania,
            gl / gln numer i nazwa grupy limitowej (zamienniki), od / okres decyzji,
            d1 / d2 / e  wykazy D1 (DZ), D2 (S), E (C); d2u uwagi do D2,
            pl  "G1" / "G2" — produkt polski (flaga PL),
            poz: [ { p poziom odpłatności ("ryczałt", "30%", "50%", "bezpłatny do limitu", "100%"),
                     q dopłata pacjenta (cena przy tym poziomie),
                     w: [ { t treść wskazania, poza (pozarejestracyjne),
                            wiek "dorosli" / "dzieci" / "" (wstępnie, z treści),
                            icd kody ICD-10 znalezione w treści } ] } ] } } ] } ]
```

## Ograniczenia (świadome, „kadłubkowe”)

- Wskazania „We wszystkich zarejestrowanych wskazaniach…” nie są rozwijane do listy z ChPL
  (gabinet CeZ robi to z własnej bazy) — pokazujemy treść z obwieszczenia.
- Ograniczenia wieku i kody ICD-10 są wyciągane z treści wskazań heurystycznie — do weryfikacji.
- Powiązania ICD-10 → wskazania i ankiety refundacyjne trybu „Automatyczne” będą osobnym plikiem
  (projekt użytkownika); bez nich symulator pokazuje komunikat o braku ankiety, jak w podręczniku CeZ.
- Leki nierefundowane nie mają ceny (RPL jej nie zawiera) — tak samo jak w gabinecie
  („Sugerowana cena podawana jest tylko dla leków refundowanych”).

## Słownik ICD-10 i powiązanie wskazań z kodami

**Słownik** – `symulator_icd10.json` (schemat `symulator-icd10/1`): polska wersja ICD-10 (ICD-10-2008-PL v7) z Rejestru
Systemów Kodowania Centrum e-Zdrowia, plik XML z dane.gov.pl. Pobiera i konwertuje go workflow **Słownik ICD-10**
(`.github/workflows/icd10.yml`, skrypt `narzedzia/konwersja_icd10.py`). Pola: `k` kod, `n` nazwa, `r` kod nadrzędny,
`t` typ (`r` rozdział, `b` blok, `k` kategoria, `p` podkategoria), `oz` znak †/*, `z: 1` – podkategoria uzupełniona
ze wspólnego podziału bloku (E10–E14, F10–F19, K25–K28 .0–.9 są w pliku źródłowym opisane tylko przy bloku).

**Dopasowanie** – `python narzedzia/dopasuj_icd10.py` (kilka sekund, bez sieci). Dopasowuje wszystkie wskazania:
z obwieszczenia, pozarejestracyjne i z ChPL (pkt 4.1). Korzysta z `narzedzia/leksykon_icd10.csv`, czyli
leksykonu pojęć klinicznych z wzorcami, kodami i pewnością. Leksykon można poprawiać w każdym edytorze;
po zmianie wystarczy ponownie uruchomić skrypt.

Pliki wynikowe (w katalogu głównym):

| plik | do czego |
|---|---|
| `dopasowania_icd10.csv` | **do weryfikacji w innym środowisku** (Excel, R, Python, inny model językowy). UTF-8 z BOM, separator `;`, wiersz = para (wskazanie, kod) |
| `wskazania_icd10.json` | to samo w JSON: wskazanie → lista produktów i dopasowań |
| `symulator_icd_wskazania.json` | skrót dla symulatora: tekst wskazania → kody rozpoznania głównego |

Kolumny CSV:

| kolumna | znaczenie |
|---|---|
| `id_wskazania` | `W` + 10 znaków SHA-1 z tekstu wskazania (UTF-8) – stały identyfikator do łączenia wyników weryfikacji |
| `zrodlo` | `obwieszczenie`, `pozarejestracyjne`, `chpl` (kilka rozdzielonych `\|`) |
| `id_produktu` | wypełnione tylko dla metody `kontekst_produktu` |
| `kod`, `nazwa_icd`, `typ_kodu` | kod ICD-10 lub zakres (`I10-I15`, typ `b`/`zakres`); kod 3-znakowy obejmuje swoje podkategorie |
| `glowne` | 1 – rozpoznanie główne wskazania; 0 – pojęcie z dalszej części tekstu (kryteria, choroby współistniejące) |
| `rola` | `rozpoznanie`, `cel_profilaktyki` (choroba, której się zapobiega), `dodatkowy` (manifestacja *, B95–B97, V–Y, ogólna alergia) |
| `metoda` | `kod_w_tekscie` (1.0), `leksykon`, `korekta` (z `narzedzia/korekty_icd10.csv`), `nazwa_icd` (0.5), `odeslanie_chpl`, `brak` |
| `fragment`, `pozycja` | dopasowany fragment tekstu i jego położenie (znak od 0) |
| `pojecie`, `linia_leksykonu` | które pojęcie leksykonu zadziałało (numer wiersza w `leksykon_icd10.csv`) |
| `pewnosc` | 0–1 |
| `liczba_produktow`, `tekst` | ilu produktów dotyczy wskazanie i jego pełna treść |

Weryfikacja w innym silniku polega na tym, że dla każdego `id_wskazania` ocenia się, czy kody z `glowne = 1` są właściwe.
Wynik warto zapisać jako CSV z kolumnami `id_wskazania;kod;ocena(ok/zle/brakuje);kod_poprawny;uwagi`. Taki plik
można wczytać z powrotem i nadpisać nim wynik automatyczny.

## Ankiety refundacyjne (tryb Automatyczne)

`python narzedzia/ankiety_wskazan.py` – uruchamiać po `dopasuj_icd10.py`. Dla każdego wskazania tworzy ankietę:

- **rozpoznanie** – kody ICD-10 choroby pacjenta, czyli to, co lekarz wybiera w trybie Automatyczne. Przy wskazaniach
  profilaktycznych („Zapobieganie udarom … u pacjentów z migotaniem przedsionków”) jest to choroba pacjenta (I48),
  a choroba, której się zapobiega (I63, I64, I74), trafia do pola **cel**.
- **auto** – wiek (z PESEL) i płeć, sprawdzane bez pytania.
- **pytania** – dodatkowe wymogi z obwieszczenia lub ChPL, każde TAK/NIE. Kolumna `oczekiwana` podaje odpowiedź,
  która spełnia warunek.
- **grupy** – wyliczenia („takim jak …”, „rozumianym jako: 1. … 2. …”) tworzą grupę „co najmniej 1”.
  Wyłączenia („z wyłączeniem … z którąkolwiek z poniższych cech”) tworzą grupę „żadne”.
  Element „wiek ≥75 lat” w grupie jest sprawdzany automatycznie.
- **logika** – czytelny zapis, np. `P1 ∧ (P2 ∨ P3 ∨ P4)`.

Pliki wynikowe:

- `ankiety_wskazan.csv` – plik do weryfikacji (UTF-8 z BOM, `;`). Jeden wiersz to jedno pytanie; wskazanie bez pytań
  ma jeden wiersz z pustym pytaniem.
- `ankiety_wskazan.json` – pełna struktura.
- `symulator_ankiety.json` – plik dla programu.

W programie wynikiem jest najkorzystniejszy dla pacjenta poziom spośród wskazań, których warunki są spełnione.
Warunek kwalifikacji to formuła logiczna w kolumnie `logika` (pole `l` w pliku programu): `Pn` = odpowiedź „Tak”
na pytanie n, `∧` = i, `∨` = lub, `¬` = nie, nawiasy. Ocena jest trójwartościowa (spełnione / niespełnione / brak
odpowiedzi). Pytania o wiek rozstrzyga PESEL (pole `auto_wiek`: `gt:2:l` – powyżej 2 lat, `ge:6:m` – ukończone 6 miesięcy,
`lt:18:l` – poniżej 18 lat; jednostki l/m/t).
Jeśli żadne wskazanie nie jest spełnione, odpłatność wynosi 100%.

### Ankiety po audycie (06.12.2026)

- `ankiety_po_audycie.csv` – pełny zestaw ankiet po audycie innego silnika (te same kolumny co `ankiety_wskazan.csv`).
  Dla 922 wskazań z `ankiety_rejestr_zmian_audyt.csv` generator bierze pytania, logikę, wiek i płeć z audytu
  (rozpoznanie i cel nadal z dopasowania ICD-10). Pozostałe ankiety są identyczne z wygenerowanymi.
- `ankiety_do_weryfikacji.csv` – 345 uwag (P0/P1/P2) dla 320 wskazań; program pokazuje przy nich ostrzeżenie, a przy P0
  – że wynik jest orientacyjny. `ankiety_status_weryfikacji.csv` – status każdego wskazania.
- Weryfikacja uwag P0 (06.12.2026): korekty podziału ChPL `wskazania_chpl_korekty.json`, ankiety ręczne
  `ankiety_reczne.csv` (pierwszeństwo przed audytem). Opis: `weryfikacja_P0_2026-12-06.md`.
- Tura 4 audytu (06.12.2026, ostatnia): 182 nowe brzmienia – `ankiety_po_audycie_tura4.csv` (pierwszeństwo przed audytem 1
  i generatorem, ręczne nadal wyżej), uwagi `ankiety_uwagi_otwarte_tura4.csv` (w programie zostaje tylko ta, która pozostała
  otwarta), ICD-10 `icd10_uwagi_tura4.csv`, raport `raport_audytu_ankiet_tura4.md`. Co przyjęto i jak naprawiono źródła:
  `wdrozenie_audytu_tura4.md`. Kolejnych tur audytu nie przewiduje się – generator nie tworzy już pliku do audytu. Kolejność przeliczenia: `scal_fragmenty_wskazan.py --zapisz` (raz),
  `wskazania_chpl.py --przelicz`, `decyzje_icd10.py`, `ankiety_wskazan.py`.
- Korekta własna: W54286890e1 (nadciśnienie u dzieci „od 6 do 18 lat”) – `wiek_max` 17, bo wiek liczony w ukończonych latach. Brak odpowiedzi nie blokuje wyniku, gdy warunek jest już
rozstrzygnięty – tak jak w gabinecie.

Po audycie innego silnika (06.12.2026) dziedziczenie kodów z innych wskazań produktu jest wyłączone. Korekty pojedynczych
wskazań są w `narzedzia/korekty_icd10.csv`, a przyjęte i odrzucone uwagi opisuje `narzedzia/audyt_icd10_2026-12-06.md`.
