using System;
using System.IO;

namespace SymulatorERecepty
{
    /// <summary>
    /// Ustawienia programu. Ten sam układ co w RefundLek (AppConfig.cs) — dane z repozytorium
    /// GitHub projektu, pamięć podręczna w %LOCALAPPDATA%, interfejs pod wirtualnym adresem.
    /// </summary>
    internal static class AppConfig
    {
        public const string Wersja = "0.9";

        // =====================================================================
        //  ADRES PLIKÓW Z DANYMI — publiczne repozytorium danych tomaszmacioch/symulator-e-recepty-dane.
        //  Dane są tam zaszyfrowane (narzedzia/publikuj_dane.js, workflow „Publikacja danych”);
        //  klucz wydania daje serwer licencji tylko programom z ważną licencją (aplikacja/web/licencja.js).
        // =====================================================================
        public const string BazaUrl =
            "https://raw.githubusercontent.com/tomaszmacioch/symulator-e-recepty-dane/refs/heads/main/";

        /// <summary>
        /// Pliki danych: zaszyfrowana baza leków, pacjenci, słowniki i ankiety; manifest.json (wydanie danych)
        /// pobierany NA KOŃCU, żeby nie wskazywał wydania, którego plików jeszcze nie ma.
        /// </summary>
        public static readonly string[] PlikiDanych = { "symulator_leki.json.enc", "pacjenci.json.enc", "symulator_surowce.json.enc",
            "symulator_wskazania_chpl.json.enc", "symulator_ankiety.json.enc", "symulator_icd10.json.enc", "manifest.json" };

        /// <summary>
        /// Plik licencji pracowni (licencja instytucjonalna uczelni): najpierw wspólny dla wszystkich kont
        /// (C:\ProgramData\SymulatorERecepty\licencja.lic – wgrywa dział IT), potem obok programu (instalator).
        /// </summary>
        public static string[] SciezkiLicencjiPracowni => new[]
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "SymulatorERecepty", "licencja.lic"),
            Path.Combine(AppContext.BaseDirectory, "licencja.lic"),
        };

        /// <summary>
        /// Wirtualny adres interfejsu. Domena .example jest zarezerwowana (nigdy nie istnieje
        /// w internecie) — wszystkie zapytania pod ten adres obsługuje program (MainForm.ObsluzZasob).
        /// </summary>
        public const string HostAplikacji = "symulator-e-recepty.example";
        public const string AdresStartowy = "https://" + HostAplikacji + "/index.html";

        public const string UserAgent = "SymulatorERecepty/" + Wersja + " (Windows)";

        /// <summary>%LOCALAPPDATA%\SymulatorERecepty — dane programu tego użytkownika Windows.</summary>
        public static string KatalogAplikacji =>
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SymulatorERecepty");

        /// <summary>Pamięć podręczna danych — dzięki niej program działa offline.</summary>
        public static string KatalogDanych => Path.Combine(KatalogAplikacji, "dane");

        /// <summary>Profil przeglądarki WebView2 (localStorage itp.).</summary>
        public static string KatalogWebView2 => Path.Combine(KatalogAplikacji, "WebView2");

        /// <summary>Zapamiętany rozmiar i położenie okna.</summary>
        public static string PlikOkna => Path.Combine(KatalogAplikacji, "okno.json");

        /// <summary>Tymczasowe pliki ChPL — kasowane po zamknięciu podglądu.</summary>
        public static string KatalogTymczasowy => Path.Combine(Path.GetTempPath(), "SymulatorERecepty");
    }
}
