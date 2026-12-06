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
        public const string Wersja = "0.8";

        // =====================================================================
        //  ADRES PLIKÓW Z DANYMI — repozytorium tomaszmacioch/symulator-e-recepty.
        //  symulator_leki.json tworzy narzedzia/konwersja_symulator.py,
        //  pacjenci.json zapisuje serwer administracji (po zatwierdzeniu kodem e-mail).
        // =====================================================================
        public const string BazaUrl =
            "https://raw.githubusercontent.com/tomaszmacioch/symulator-e-recepty/refs/heads/main/";

        /// <summary>Pliki danych: baza leków (obwieszczenie + RPL) i fikcyjni pacjenci.</summary>
        public static readonly string[] PlikiDanych = { "symulator_leki.json", "pacjenci.json", "symulator_surowce.json", "symulator_wskazania_chpl.json", "symulator_ankiety.json", "symulator_icd10.json" };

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
