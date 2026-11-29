using System;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SymulatorERecepty
{
    /// <summary>
    /// Podgląd ChPL (PDF) — odpowiednik PdfViewerActivity.java. Dokument jest pobierany
    /// do TYMCZASOWEGO pliku (%TEMP%\SymulatorERecepty) i wyświetlany wbudowaną w WebView2
    /// przeglądarką PDF (przewijanie, powiększanie, wyszukiwanie w tekście, druk).
    /// Po zamknięciu okna plik jest kasowany.
    /// </summary>
    internal sealed class ChplForm : Form
    {
        private const string Tytul = "Charakterystyka Produktu Leczniczego";
        private const string TekstBledu =
            "Nie udało się wczytać dokumentu. Sprawdź połączenie z internetem i spróbuj ponownie.";

        private readonly WebView2 _web = new WebView2();
        private readonly Label _komunikat = new Label();
        private readonly CoreWebView2Environment _srodowisko;
        private readonly string _adres;
        private readonly CancellationTokenSource _anuluj = new CancellationTokenSource();
        private string? _plik;

        public ChplForm(CoreWebView2Environment srodowisko, string adres, Icon? ikona)
        {
            _srodowisko = srodowisko;
            _adres = adres;

            AutoScaleMode = AutoScaleMode.None;
            Text = Tytul + " — Symulator e-recepty";
            if (ikona != null) Icon = ikona;
            BackColor = ColorTranslator.FromHtml("#eef1f4");
            KeyPreview = true;

            _komunikat.Dock = DockStyle.Fill;
            _komunikat.TextAlign = ContentAlignment.MiddleCenter;
            _komunikat.Font = new Font("Segoe UI", 11F);
            _komunikat.ForeColor = ColorTranslator.FromHtml("#4a5866");
            _komunikat.Padding = new Padding(28);
            _komunikat.Text = "Pobieranie dokumentu…";

            // WebView2 musi być widoczny, żeby się zainicjował — w trakcie pobierania
            // przykrywa go komunikat (BringToFront).
            _web.Dock = DockStyle.Fill;
            Controls.Add(_web);
            Controls.Add(_komunikat);
            _komunikat.BringToFront();

            Load += async (_, _) =>
            {
                UstawieniaOkna.Przywroc(this, 900, 1000, false);
                await ZaladujAsync();
            };
            FormClosed += (_, _) => Sprzataj();
        }

        /// <summary>Esc zamyka podgląd.</summary>
        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == Keys.Escape)
            {
                Close();
                return true;
            }
            return base.ProcessCmdKey(ref msg, keyData);
        }

        private async Task ZaladujAsync()
        {
            try
            {
                Directory.CreateDirectory(AppConfig.KatalogTymczasowy);
                _plik = Path.Combine(AppConfig.KatalogTymczasowy, "chpl_" + Guid.NewGuid().ToString("N") + ".pdf");

                using (HttpResponseMessage odp = await Siec.Klient.GetAsync(_adres, HttpCompletionOption.ResponseHeadersRead, _anuluj.Token))
                {
                    if (odp.StatusCode != HttpStatusCode.OK)
                    {
                        PokazBlad();
                        return;
                    }
                    using (FileStream plik = File.Create(_plik))
                    {
                        await odp.Content.CopyToAsync(plik, _anuluj.Token);
                    }
                }

                // Strona błędu zapisana jako .pdf dałaby pusty podgląd — sprawdź nagłówek pliku.
                if (!ToJestPdf(_plik))
                {
                    PokazBlad();
                    return;
                }

                await _web.EnsureCoreWebView2Async(_srodowisko);
                CoreWebView2 core = _web.CoreWebView2;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                string plikPdf = _plik;
                // Linki w dokumencie otwierają się w przeglądarce, nie w oknie podglądu.
                core.NavigationStarting += (_, e) =>
                {
                    bool toTenPlik = Uri.TryCreate(e.Uri, UriKind.Absolute, out Uri? u) && u.IsFile &&
                                     string.Equals(Path.GetFullPath(u.LocalPath), Path.GetFullPath(plikPdf), StringComparison.OrdinalIgnoreCase);
                    if (!toTenPlik)
                    {
                        e.Cancel = true;
                        Siec.OtworzWPrzegladarce(e.Uri);
                    }
                };
                core.NewWindowRequested += (_, e) =>
                {
                    e.Handled = true;
                    Siec.OtworzWPrzegladarce(e.Uri);
                };
                core.Navigate(new Uri(plikPdf).AbsoluteUri);

                _komunikat.Visible = false;
                _web.BringToFront();
            }
            catch (OperationCanceledException) when (_anuluj.IsCancellationRequested)
            {
                // Okno zamknięte w trakcie pobierania.
            }
            catch (Exception)
            {
                PokazBlad();
            }
        }

        private void PokazBlad()
        {
            if (IsDisposed) return;
            _komunikat.Text = TekstBledu;
            _komunikat.Visible = true;
            _komunikat.BringToFront();
        }

        private static bool ToJestPdf(string sciezka)
        {
            try
            {
                byte[] bufor = new byte[1024];
                int n;
                using (FileStream f = File.OpenRead(sciezka))
                {
                    n = f.Read(bufor, 0, bufor.Length);
                }
                for (int i = 0; i + 4 < n; i++)
                {
                    if (bufor[i] == (byte)'%' && bufor[i + 1] == (byte)'P' && bufor[i + 2] == (byte)'D' &&
                        bufor[i + 3] == (byte)'F' && bufor[i + 4] == (byte)'-') return true;
                }
                return false;
            }
            catch (Exception)
            {
                return false;
            }
        }

        /// <summary>Czyszczenie bufora: zwolnij podgląd i skasuj tymczasowy plik PDF.</summary>
        private async void Sprzataj()
        {
            _anuluj.Cancel();
            try { _web.Dispose(); } catch (Exception) { }
            string? plik = _plik;
            if (plik is null) return;
            // WebView2 może jeszcze chwilę trzymać plik — kilka prób.
            for (int proba = 0; proba < 10; proba++)
            {
                try
                {
                    if (File.Exists(plik)) File.Delete(plik);
                    return;
                }
                catch (Exception)
                {
                    await Task.Delay(300);
                }
            }
        }

        /// <summary>Usuwa pliki ChPL pozostałe po poprzednich uruchomieniach (np. po awarii zasilania).</summary>
        public static void UsunPozostalosci()
        {
            try
            {
                if (!Directory.Exists(AppConfig.KatalogTymczasowy)) return;
                foreach (string f in Directory.GetFiles(AppConfig.KatalogTymczasowy, "chpl_*.pdf"))
                {
                    try
                    {
                        if (File.GetLastWriteTimeUtc(f) < DateTime.UtcNow.AddHours(-1)) File.Delete(f);
                    }
                    catch (Exception) { }
                }
            }
            catch (Exception) { }
        }
    }
}
