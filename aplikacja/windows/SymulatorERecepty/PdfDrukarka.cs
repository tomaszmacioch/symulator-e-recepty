using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace SymulatorERecepty
{
    /// <summary>
    /// Zapis wydruku recepty do PDF na pulpicie (symulacja podpisu). HTML wydruku przygotowuje
    /// interfejs (pakiety.js → wydrukHtml); tutaj jest tylko renderowany w osobnym, niewidocznym
    /// dla użytkownika WebView2 i drukowany do pliku funkcją PrintToPdfAsync (A4, bez marginesów).
    /// </summary>
    internal static class PdfDrukarka
    {
        /// <summary>Zapisuje PDF i zwraca pełną ścieżkę pliku. Wyjątek przy błędzie.</summary>
        public static async Task<string> ZapiszAsync(CoreWebView2Environment srodowisko, Control rodzic, string nazwa, string html)
        {
            string katalog = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            if (string.IsNullOrEmpty(katalog) || !Directory.Exists(katalog))
                katalog = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            string sciezka = WolnaSciezka(katalog, BezpiecznaNazwa(nazwa));

            CoreWebView2Controller kontroler = await srodowisko.CreateCoreWebView2ControllerAsync(rodzic.Handle);
            try
            {
                // Poza widocznym obszarem okna — użytkownik niczego nie widzi, a strona renderuje się normalnie.
                kontroler.Bounds = new Rectangle(-3000, -3000, 800, 1130);
                kontroler.IsVisible = true;
                CoreWebView2 core = kontroler.CoreWebView2;
                core.Settings.IsScriptEnabled = false;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreDevToolsEnabled = false;

                var zaladowano = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                core.NavigationCompleted += (_, e) => zaladowano.TrySetResult(e.IsSuccess);
                core.NavigateToString(html);
                Task gotowe = await Task.WhenAny(zaladowano.Task, Task.Delay(TimeSpan.FromSeconds(20)));
                if (gotowe != zaladowano.Task || !zaladowano.Task.Result)
                    throw new InvalidOperationException("Nie udało się przygotować wydruku recepty.");

                CoreWebView2PrintSettings ust = srodowisko.CreatePrintSettings();
                ust.Orientation = CoreWebView2PrintOrientation.Portrait;
                ust.PageWidth = 8.27;
                ust.PageHeight = 11.69;
                ust.MarginTop = 0;
                ust.MarginBottom = 0;
                ust.MarginLeft = 0;
                ust.MarginRight = 0;
                ust.ScaleFactor = 1.0;
                ust.ShouldPrintBackgrounds = true;
                ust.ShouldPrintHeaderAndFooter = false;
                ust.ShouldPrintSelectionOnly = false;

                bool ok = await core.PrintToPdfAsync(sciezka, ust);
                if (!ok || !File.Exists(sciezka))
                    throw new IOException("Nie udało się zapisać pliku PDF: " + sciezka);
                return sciezka;
            }
            finally
            {
                kontroler.Close();
            }
        }

        private static string BezpiecznaNazwa(string nazwa)
        {
            if (string.IsNullOrWhiteSpace(nazwa)) nazwa = "Recepta.pdf";
            char[] zle = Path.GetInvalidFileNameChars();
            string czysta = new string(nazwa.Select(c => zle.Contains(c) ? '_' : c).ToArray()).Trim();
            if (czysta.Length > 150) czysta = czysta.Substring(0, 150);
            if (!czysta.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase)) czysta += ".pdf";
            return czysta;
        }

        /// <summary>Gdy plik już istnieje, dopisuje kolejny numer: „… (2).pdf”, „… (3).pdf”.</summary>
        private static string WolnaSciezka(string katalog, string nazwa)
        {
            string sciezka = Path.Combine(katalog, nazwa);
            string rdzen = Path.GetFileNameWithoutExtension(nazwa);
            for (int i = 2; File.Exists(sciezka); i++)
                sciezka = Path.Combine(katalog, rdzen + " (" + i + ").pdf");
            return sciezka;
        }
    }
}
