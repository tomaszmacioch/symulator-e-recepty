# Symulator e-recepty

Program szkoleniowy do nauki wystawiania recept elektronicznych. Odwzorowuje układ i zachowanie
formularza recepty w systemie gabinetowym, ale jest narzędziem wyłącznie edukacyjnym: nie łączy się
z żadnym systemem publicznym, nie wystawia prawdziwych recept i działa na fikcyjnych danych
(fikcyjny lekarz, fikcyjni pacjenci).

Wersja 1 obejmuje recepty na **leki gotowe**. Moduł leków recepturowych to kolejny etap.

## Forma

- Program instalowany na komputerze (najpierw Windows, później Android i iOS), zbudowany jak aplikacja
  RefundLek: cienka natywna powłoka i wspólny interfejs w HTML.
- Po instalacji pobiera bazę leków, a potem pracuje **offline**. Z dostępem do sieci odświeża bazę
  i pozwala otwierać ChPL oraz ulotki.

## Dane

| Plik | Zawartość |
| --- | --- |
| `symulator_leki.json` | baza leków symulatora: produkty z Rejestru Produktów Leczniczych, opakowania (GTIN, kategoria dostępności), refundacja z obwieszczenia MZ (ceny, limity, poziomy odpłatności, wskazania, uprawnienia DZ / S / C, produkt polski) |
| `narzedzia/konwersja_symulator.py` | skrypt, który tworzy bazę z załącznika do obwieszczenia (XLSX) i eksportu RPL (XML); opis struktury w `narzedzia/README.md` |

Adres pobierania bazy przez aplikację:
`https://raw.githubusercontent.com/tomaszmacioch/symulator-e-recepty/refs/heads/main/symulator_leki.json`

Aktualizacja bazy po nowym obwieszczeniu: uruchomić skrypt z nowymi plikami i zastąpić
`symulator_leki.json` w katalogu głównym.

## Zastrzeżenia

Ceny i zasady refundacji pochodzą z publicznych źródeł (obwieszczenie MZ, Rejestr Produktów
Leczniczych) z daty podanej w `meta` pliku bazy. Wiązanie wskazań z kodami ICD-10 i ograniczenia
wieku są w tej wersji przybliżone. Symulator nie zastępuje aktualnych przepisów ani oficjalnych
systemów.
