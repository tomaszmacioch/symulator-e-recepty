# Symulator e-recepty

Program szkoleniowy do nauki wystawiania recept elektronicznych. Odwzorowuje układ i zachowanie
formularza recepty w systemie gabinetowym, ale jest narzędziem wyłącznie edukacyjnym: nie łączy się
z żadnym systemem publicznym, nie wystawia prawdziwych recept i działa na fikcyjnych danych
(fikcyjny lekarz, fikcyjni pacjenci).

Symulator obejmuje recepty na **leki gotowe** i **leki recepturowe**.

## Forma

- Program instalowany na komputerze (najpierw Windows, później Android i iOS), zbudowany jak aplikacja
  RefundLek: cienka natywna powłoka i wspólny interfejs w HTML.
- Po instalacji pobiera bazę leków, a potem pracuje **offline**. Z dostępem do sieci odświeża bazę
  i pozwala otwierać ChPL oraz ulotki.

## Dane

| Plik | Zawartość |
| --- | --- |
| `symulator_leki.json` | baza leków symulatora: produkty z Rejestru Produktów Leczniczych, opakowania (GTIN, kategoria dostępności), refundacja z obwieszczenia MZ (ceny, limity, poziomy odpłatności, wskazania, uprawnienia DZ / S / C, produkt polski) |
| `narzedzia/wskazania_chpl.py` + workflow „Wskazania z ChPL” (`.github/workflows/wskazania-chpl.yml`) | wskazania z ChPL (pkt 4.1) dla leków refundowanych „we wszystkich zarejestrowanych wskazaniach”; uruchamiane na GitHubie (Actions → Wskazania z ChPL → Run workflow); wynik: `wskazania_chpl.json` (pełny, z tekstem 4.1) i `symulator_wskazania_chpl.json` (dla programu). Ponowny podział bez pobierania: `python narzedzia/wskazania_chpl.py --przelicz` |
| `narzedzia/konwersja_surowce.py` | słownik surowców farmaceutycznych dla leków recepturowych (`symulator_surowce.json`) z eksportu RPL „Surowce farmaceutyczne” (XML) |
| `narzedzia/konwersja_symulator.py` | skrypt, który tworzy bazę z załącznika do obwieszczenia (XLSX) i eksportu RPL (XML); opis struktury w `narzedzia/README.md` |
| `pacjenci.json` | fikcyjni pacjenci (schemat `symulator-pacjenci/1`); zmieniany wyłącznie przez serwer administracji po zatwierdzeniu kodem e-mail |
| `wspolne/pacjent.js` | słowniki i walidacja pacjenta (PESEL, adres, oddział NFZ, uprawnienia) – wspólne dla programu i serwera |
| `serwer/` | serwer administracji pacjentów (Google Apps Script) – instrukcja wdrożenia w `serwer/README.md` |
| `aplikacja/web/index.html` | interfejs symulatora (wspólny dla Windows, Androida i iOS) |
| `aplikacja/windows/` | program dla Windows (WinForms + WebView2, .NET 10) i instalator – instrukcja w `aplikacja/windows/README-Windows.md` |
| `aplikacja/web/administracja.html` | panel administratora (logowanie kodem, lista, formularz pacjenta, zatwierdzanie zmian) |
| `aplikacja/web/licencja.js` | licencja w programie: ekran aktywacji, podpis, blokada po wygaśnięciu, odszyfrowanie danych |
| `narzedzia/publikuj_dane.js` | szyfrowanie danych do publikacji (AES-256-GCM, klucz wydania z serwera licencji) |
| `testy/` | testy modelu pacjenta, serwera, licencji i interfejsu |

Dane dla programu (od wersji 0.9) są publikowane **zaszyfrowane** w publicznym repozytorium
`tomaszmacioch/symulator-e-recepty-dane` (workflow „Publikacja danych”, `narzedzia/publikuj_dane.js`).
Program odczytuje je tylko z ważną licencją.

## Licencje

Program jest licencjonowany dla uczelni:

- kody aktywacyjne dla studentów;
- plik licencji dla pracowni;
- licencje próbne.

Po dacie ważności program się blokuje. Licencje wydaje się w panelu administratora (zakładka „Licencje”). Konfiguracja i opis działania: `serwer/README.md`, część „Licencje programu”.

## Fikcyjni pacjenci

Pacjentów tworzy i zmienia administrator w panelu „Administracja” (wymaga sieci). Logowanie
odbywa się 8-cyfrowym kodem wysyłanym e-mailem, a **każdą** zmianę właściciel zatwierdza osobnym
8-cyfrowym kodem ze swojej skrzynki; dopiero wtedy serwer zapisuje nową wersję `pacjenci.json`.
Numery PESEL są generowane zgodnie z datą urodzenia i płcią (z poprawną cyfrą kontrolną), więc
mogą przypadkowo pokrywać się z numerami istniejących osób – w symulatorze nie są powiązane
z żadnymi prawdziwymi danymi.

Aktualizacja bazy po nowym obwieszczeniu: uruchomić skrypt z nowymi plikami i zastąpić
`symulator_leki.json` w katalogu głównym.

## Zastrzeżenia

Ceny i zasady refundacji pochodzą z publicznych źródeł (obwieszczenie MZ, Rejestr Produktów
Leczniczych) z daty podanej w `meta` pliku bazy. Wiązanie wskazań z kodami ICD-10 i ograniczenia
wieku są w tej wersji przybliżone. Symulator nie zastępuje aktualnych przepisów ani oficjalnych
systemów.
