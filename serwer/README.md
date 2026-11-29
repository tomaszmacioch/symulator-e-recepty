# Serwer administracji pacjentów (Google Apps Script)

Mały serwer na firmowym koncie Google Workspace właściciela (tomasz.macioch@tommacmed.com) –
z tego konta wychodzą e-maile z kodami (limit 1500 odbiorców dziennie) i na nie przychodzą kody zatwierdzeń. Zabezpiecza zmiany w bazie fikcyjnych pacjentów
(`pacjenci.json` w tym repozytorium):

1. **Logowanie:** administrator podaje adres e-mail i dostaje na niego 8-cyfrowy kod (ważny 10 min).
   Na razie zalogować może się tylko właściciel (`WLASCICIEL`).
2. **Zgłoszenie zmiany:** dodanie, edycja albo usunięcie pacjenta trafia do kolejki w arkuszu Google.
3. **Zatwierdzenie:** do **każdej** zmiany serwer wysyła na adres właściciela e-mail z opisem zmiany
   i osobnym 8-cyfrowym kodem (ważny 30 min). Po wpisaniu kodu w panelu serwer zapisuje nową wersję
   `pacjenci.json` w GitHub (commit z opisem zmiany).
4. Programy pobierają `pacjenci.json` tak samo jak bazę leków i dalej pracują offline.

Zabezpieczenia: kody są przechowywane tylko jako skróty SHA-256 z solą, kod jest jednorazowy,
dopuszczalnych jest 5 prób, wysłać można najwyżej 5 kodów w ciągu 15 minut, sesja wygasa po
8 godzinach. Serwer nie zdradza, czy podany adres jest na liście administratorów. Token GitHub
jest zapisany wyłącznie we właściwościach skryptu i nigdy nie trafia do programu.

## Pliki

| Plik w repozytorium | Plik w projekcie Apps Script |
| --- | --- |
| `serwer/Kod.gs` | `Kod.gs` |
| `wspolne/pacjent.js` | `Pacjent.gs` (ta sama walidacja co w programie) |
| `serwer/appsscript.json` | `appsscript.json` (manifest) |

## Wdrożenie (jednorazowo, ok. 15 minut)

**1. Token GitHub** (tylko do tego repozytorium, tylko zapis plików):
GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** →
Generate new token. Repository access: *Only select repositories* → `symulator-e-recepty`.
Permissions → Repository permissions → **Contents: Read and write**. Ważność np. 1 rok.
Skopiuj token (pokazuje się tylko raz).

**2. Ustawienia domeny (konsola administratora Google Workspace, admin.google.com):**
- Aplikacje → Google Workspace → **Dysk i Dokumenty** → Ustawienia udostępniania: udostępnianie poza
  organizację musi być **włączone** – bez tego przy publikacji (krok 8) nie będzie opcji „Każdy”.
- Bezpieczeństwo → Dostęp do danych i kontrola → **Dostęp do interfejsów API**: zwykle nic nie trzeba
  zmieniać. Ważne, by w „Przeglądzie” było „Usługi Google z ograniczonym dostępem: 0” (Gmail, Arkusze
  i Dysk nie są ograniczone). Skrypt utworzony na koncie w domenie jest aplikacją wewnętrzną – jeśli
  w sekcji „Ustawienia” jest opcja zaufania wewnętrznym aplikacjom należącym do domeny, ma być włączona.
  Jeśli w kroku 6 Google pokaże „administrator zablokował dostęp”, wróć tutaj.
- Zmiany w konsoli mogą zacząć działać dopiero po kilkunastu minutach.

**3. Arkusz i projekt skryptu:** na koncie tomasz.macioch@tommacmed.com utwórz arkusz Google
„Symulator e-recepty – administracja”, potem Rozszerzenia → **Apps Script**.

**4. Kod:** w edytorze Apps Script:
- zastąp zawartość `Kod.gs` plikiem `serwer/Kod.gs`;
- „+” → Skrypt → nazwa `Pacjent` → wklej `wspolne/pacjent.js`;
- Ustawienia projektu (koło zębate) → zaznacz „Pokaż plik manifestu appsscript.json w edytorze” →
  wróć do edytora i zastąp `appsscript.json` plikiem `serwer/appsscript.json`.

**5. Właściwości skryptu:** Ustawienia projektu → Właściwości skryptu → dodaj:

| Właściwość | Wartość |
| --- | --- |
| `GITHUB_TOKEN` | token z kroku 1 |
| `WLASCICIEL` | `tomasz.macioch@tommacmed.com` (domyślnie, można pominąć) |
| `GITHUB_REPO`, `GITHUB_GALAZ`, `PLIK_PACJENTOW` | opcjonalnie; domyślnie `tomaszmacioch/symulator-e-recepty`, `main`, `pacjenci.json` |
| `ADMINI` | na przyszłość: lista dodatkowych adresów, np. `["ktos@example.com"]` |

**6. Pierwsze uruchomienie:** w edytorze wybierz funkcję `przygotuj` → Uruchom. Google poprosi
o zgodę na wysyłanie poczty, dostęp do arkusza i połączenia zewnętrzne. Ponieważ to Twój własny
skrypt, przy ewentualnym ostrzeżeniu „Aplikacja niezweryfikowana” wybierz Zaawansowane → Przejdź do projektu.
W dzienniku wykonania powinno być `HTTP 200` i uprawnienie `push: true`; w arkuszu pojawią się
karty „Zmiany” i „Dziennik”.

**7. Sprzątanie:** Wyzwalacze (ikona zegara) → Dodaj wyzwalacz → funkcja `sprzataj`, źródło:
według czasu, codziennie.

**8. Publikacja:** Wdróż → Nowe wdrożenie → typ **Aplikacja internetowa** →
Wykonaj jako: **Ja**, Kto ma dostęp: **Każdy** → Wdróż. Skopiuj adres kończący się na `/exec`.
„Każdy” oznacza tylko, że program może się z serwerem połączyć bez konta Google — bez kodu
z Twojej skrzynki nikt niczego nie zmieni.

**Wdrożony adres (29.11.2026):** `https://script.google.com/macros/s/AKfycbx-Jbqum57lnS00Y6iAFZUHp94xJqfMbdQu5sJ5bxZn8_ta_jX0ssxibo1DDjQSKDTgFQ/exec` – wbudowany w panel (`SERWER_WBUDOWANY`).

**9. Adres serwera:** wpisz go w panelu administratora przy pierwszym uruchomieniu (zostanie
zapamiętany); docelowo zostanie wbudowany w program.

## Aktualizacja kodu serwera

Po zmianie `Kod.gs` lub `wspolne/pacjent.js` wklej nowe wersje do edytora, a potem
Wdróż → Zarządzaj wdrożeniami → ołówek → Wersja: **Nowa wersja** → Wdróż. Adres `/exec` się nie zmienia.

## Interfejs (POST, treść JSON jako `text/plain`)

| `akcja` | Parametry | Wynik |
| --- | --- | --- |
| `logowanie_start` | `email` | `wyslano` |
| `logowanie_kod` | `email`, `kod` | `token`, `email`, `wlasciciel`, `wygasa` |
| `sesja`, `wyloguj` | `token` | dane sesji / — |
| `pacjenci` | `token` | `baza` (aktualny `pacjenci.json` z GitHub) |
| `zglos` | `token`, `typ` (`dodaj` / `edytuj` / `usun`), `pacjent`, `id_pacjenta` | `id`, `opis`, `wyslanoDo` |
| `zatwierdz` | `token`, `id`, `kod` | `baza`, `commit` |
| `nowy_kod`, `anuluj` | `token`, `id` | — |
| `oczekujace` | `token` | `zmiany` |

Błąd: `{ok: false, kod, komunikat, bledy?}`.

## Testy (bez konta Google)

```
node testy/test_pacjent.js        # model pacjenta, PESEL, walidacja, baza startowa
node testy/test_serwer.js         # serwer na atrapach usług Google i API GitHub
node testy/serwer_atrapa.js 8765  # lokalna atrapa serwera do sprawdzania panelu w przeglądarce
```
