# Symulator e-recepty – wersja dla Windows

Budowa jak w RefundLek: cienka powłoka WinForms + WebView2 (.NET 10) i wspólny interfejs HTML
(`aplikacja/web`), ten sam później dla Androida i iOS.

| Element | Gdzie |
| --- | --- |
| Powłoka (okno, dane, mostek, podgląd ChPL, zapis PDF) | `SymulatorERecepty/*.cs` (PDF: `PdfDrukarka.cs`) |
| Mostek JS (`window.SymulatorBridge`) | `SymulatorERecepty/Web/mostek-windows.js` |
| Interfejs (wbudowywany w exe) | `../web/index.html`, `../web/symulator.js`, `../web/formularz.js`, `../web/pakiety.js`, `../web/receptura.js`, `../web/administracja.html`, `../../wspolne/pacjent.js` |
| Instalator | `instalator/SymulatorERecepty.iss` (Inno Setup) |

## Jak działa

- Interfejs jest wbudowany w program i otwierany pod adresem `https://symulator-e-recepty.example/`
  (domena zarezerwowana – nigdy nie trafia do internetu, obsługuje ją sam program).
- Dane (`symulator_leki.json`, `pacjenci.json`, `symulator_surowce.json`, `symulator_wskazania_chpl.json`) program pobiera z repozytorium GitHub i trzyma
  w `%LOCALAPPDATA%\SymulatorERecepty\dane`. Później działa **offline**. Przy każdym uruchomieniu
  (i z menu „Aktualizuj dane”) sprawdza, czy są nowe wersje – bazę leków pobiera tylko wtedy,
  gdy się zmieniła (nagłówek ETag), więc zwykle trwa to ułamek sekundy.
- Z siecią: „Informacje o leku” otwiera ChPL w oknie podglądu.
- **Podpis (symulacja):** „Tak” w oknie „Czy podpisać i wysłać recepty?” zapisuje wydruk pakietu jako PDF
  na pulpicie (`Recepta_Nazwisko_Imię_RRRR-MM-DD_PIN.pdf`, przy powtórzeniu nazwy „ (2)”), nadaje losowy
  4-cyfrowy PIN i status „Wystawiony”. PDF drukuje niewidoczny WebView2 (`PrintToPdfAsync`, A4).
- Pakiety recept są zapisywane w profilu WebView2 programu (zostają po zamknięciu), osobno dla każdego pacjenta.
- **Administracja pacjentów:** w programie skrót **Ctrl+Shift+A** (wymaga sieci i logowania kodem
  z poczty właściciela – patrz `serwer/README.md`).

## Budowanie (Visual Studio 2026)

1. Otwórz `aplikacja/windows/SymulatorERecepty.sln`.
2. Uruchom (F5) – Visual Studio pobierze pakiet Microsoft.Web.WebView2. W wersji Debug działa F12
   (narzędzia deweloperskie).
3. Jeden plik exe (z wbudowanym .NET, nie trzeba niczego doinstalowywać):
   Terminal w folderze `aplikacja/windows`:
   ```
   dotnet publish SymulatorERecepty\SymulatorERecepty.csproj -p:PublishProfile=JedenPlik
   ```
   Wynik: `SymulatorERecepty\bin\Publikacja\jeden-plik\SymulatorERecepty.exe`.
4. Instalator: otwórz `instalator/SymulatorERecepty.iss` w Inno Setup 6 → Build → Compile.
   Wynik: `instalator\wynik\SymulatorERecepty-0.9-instalator.exe` (instaluje się bez uprawnień
   administratora, skrót w menu Start, odinstalowanie usuwa też pobrane dane).

Po zmianie plików w `aplikacja/web` lub `wspolne` wystarczy zbudować program ponownie – są
wbudowywane automatycznie.

## Podgląd interfejsu bez budowania

Otwórz `aplikacja/web/index.html` w Chrome – dane zostaną pobrane z GitHuba (wymaga internetu).
Testy automatyczne: `node testy/serwer_atrapa.js 8765`, potem `python testy/test_interfejs.py`.

## Pracownie uczelni (dział IT)

Instalacja dla wszystkich użytkowników komputera, bez pytań:

```
SymulatorERecepty-0.9-instalator.exe /ALLUSERS /VERYSILENT /SUPPRESSMSGBOXES /NORESTART
```

Licencja pracowni:

- **Przy instalacji:** połóż plik `licencja.lic` obok instalatora. Zostanie skopiowany do folderu programu.
- **Osobno:** skopiuj go do `C:\ProgramData\SymulatorERecepty\licencja.lic`.

Program odczytuje licencję na wszystkich kontach komputera.

Program łączy się z adresami:

- `raw.githubusercontent.com` – dane;
- `script.google.com` i `script.googleusercontent.com` – serwer licencji;
- serwery URPL i EMA – podgląd ChPL.

Po pobraniu danych działa bez internetu. Raz na dobę, gdy jest połączenie, sprawdza, czy licencja nie została unieważniona albo przedłużona.
