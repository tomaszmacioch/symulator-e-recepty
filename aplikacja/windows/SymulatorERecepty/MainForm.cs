using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SymulatorERecepty
{
    /// <summary>
    /// Główne okno: WebView2 (silnik Edge/Chromium) z interfejsem symulatora (aplikacja/web)
    /// i mostkiem do danych. Budowa jak w RefundLek: interfejs jest wspólny dla wszystkich
    /// platform, powłoka tylko serwuje pliki, przechowuje dane i otwiera linki/ChPL.
    /// </summary>
    internal sealed class MainForm : Form
    {
        private readonly WebView2 _web = new WebView2();
        private readonly MagazynDanych _magazyn = new MagazynDanych();
        private readonly string _mostekJs = Encoding.UTF8.GetString(Zasoby.Wczytaj("mostek-windows.js"));
        private CoreWebView2Environment? _srodowisko;
        private bool _pobieranieTrwa;
        private bool _zadanieUzytkownikaWTrakcie;

        public MainForm()
        {
            AutoScaleMode = AutoScaleMode.None;
            Text = "Symulator e-recepty";
            Icon = Zasoby.IkonaProgramu();
            BackColor = Color.White;
            StartPosition = FormStartPosition.WindowsDefaultLocation;

            _web.Dock = DockStyle.Fill;
            _web.DefaultBackgroundColor = Color.White;
            Controls.Add(_web);

            Load += async (_, _) =>
            {
                UstawieniaOkna.Przywroc(this, 1280, 900, true);
                await InicjujAsync();
            };
            FormClosing += (_, _) => UstawieniaOkna.Zapisz(this);
        }

        // ---- Uruchomienie WebView2 ----
        private async Task InicjujAsync()
        {
            try
            {
                Directory.CreateDirectory(AppConfig.KatalogWebView2);
                _srodowisko = await CoreWebView2Environment.CreateAsync(null, AppConfig.KatalogWebView2);
                await _web.EnsureCoreWebView2Async(_srodowisko);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                DialogResult odp = MessageBox.Show(this,
                    "Do działania programu potrzebny jest składnik Microsoft Edge WebView2 Runtime " +
                    "(w Windows 10 i 11 zwykle jest już zainstalowany).\n\nCzy otworzyć stronę pobierania?",
                    "Symulator e-recepty", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
                if (odp == DialogResult.Yes)
                    Siec.OtworzWPrzegladarce("https://developer.microsoft.com/microsoft-edge/webview2/");
                BeginInvoke(new Action(Close));
                return;
            }
            catch (Exception ex)
            {
                if (IsDisposed) return;
                MessageBox.Show(this, "Nie udało się uruchomić okna programu.\n\n" + ex.Message,
                    "Symulator e-recepty", MessageBoxButtons.OK, MessageBoxIcon.Error);
                BeginInvoke(new Action(Close));
                return;
            }

            CoreWebView2 core = _web.CoreWebView2;
            CoreWebView2Settings ust = core.Settings;
#if DEBUG
            ust.AreDevToolsEnabled = true;      // F12 — narzędzia deweloperskie tylko w wersji Debug
#else
            ust.AreDevToolsEnabled = false;
#endif
            ust.IsStatusBarEnabled = false;
            ust.IsGeneralAutofillEnabled = false;
            ust.IsPasswordAutosaveEnabled = false;
            ust.IsZoomControlEnabled = true;

            // Mostek: window.SymulatorBridge tworzony przed skryptami strony (mostek-windows.js).
            // + stały identyfikator komputera dla licencji (Instalacja.cs).
            string? instalacja = Instalacja.Identyfikator();
            string mostek = _mostekJs + (instalacja is null ? "" :
                "\n;if (window.SymulatorBridge) window.SymulatorBridge.instalacja = " + JsonSerializer.Serialize(instalacja) + ";\n");
            await core.AddScriptToExecuteOnDocumentCreatedAsync(mostek);

            core.AddWebResourceRequestedFilter("https://" + AppConfig.HostAplikacji + "/*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += ObsluzZasob;
            core.WebMessageReceived += ObsluzWiadomosc;
            core.NavigationStarting += ObsluzNawigacje;
            core.NewWindowRequested += (_, e) =>
            {
                e.Handled = true;
                Siec.OtworzWPrzegladarce(e.Uri);
            };
            // Po załadowaniu strony głównej sprawdź, czy są nowe dane (jak w RefundLek).
            core.NavigationCompleted += async (_, e) =>
            {
                if (e.IsSuccess && core.Source.EndsWith("/index.html", StringComparison.OrdinalIgnoreCase))
                    await PobierzDaneAsync(false);
            };
            core.ProcessFailed += (_, e) =>
            {
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited ||
                    e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)
                {
                    try { core.Reload(); } catch (Exception) { }
                }
            };

            core.Navigate(AppConfig.AdresStartowy);
        }

        // ---- Odpowiedzi na zapytania pod https://symulator-e-recepty.example/ ----
        private void ObsluzZasob(object? sender, CoreWebView2WebResourceRequestedEventArgs e)
        {
            if (_srodowisko is null) return;
            if (!Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out Uri? uri)) return;
            if (!string.Equals(uri.Host, AppConfig.HostAplikacji, StringComparison.OrdinalIgnoreCase)) return;

            string sciezka = uri.AbsolutePath;
            byte[]? tresc = null;
            string typ = "application/octet-stream";

            if (sciezka.StartsWith("/dane/", StringComparison.Ordinal))
            {
                string plik = sciezka.Substring("/dane/".Length);
                tresc = _magazyn.Pobierz(plik);
                typ = plik.EndsWith(".enc", StringComparison.Ordinal) ? "application/octet-stream" : "application/json; charset=utf-8";
            }
            else if (sciezka == "/licencja-pracowni")
            {
                tresc = LicencjaPracowni.Wczytaj();
                typ = "text/plain; charset=utf-8";
            }
            else
            {
                if (sciezka == "/") sciezka = "/index.html";
                tresc = Zasoby.Strona(sciezka, out typ);
            }

            if (tresc is null)
            {
                e.Response = _srodowisko.CreateWebResourceResponse(null, 404, "Not Found", "Cache-Control: no-store");
                return;
            }
            e.Response = _srodowisko.CreateWebResourceResponse(
                new MemoryStream(tresc, false), 200, "OK",
                "Content-Type: " + typ + "\r\nCache-Control: no-store");
        }

        // ---- Polecenia ze strony: refresh / openUrl / openChplViewer ----
        private async void ObsluzWiadomosc(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                if (!e.Source.StartsWith("https://" + AppConfig.HostAplikacji + "/", StringComparison.OrdinalIgnoreCase)) return;

                string polecenie = "";
                string? adres = null, id = null, nazwa = null, html = null;
                using (JsonDocument dok = JsonDocument.Parse(e.WebMessageAsJson))
                {
                    JsonElement k = dok.RootElement;
                    if (k.ValueKind != JsonValueKind.Object) return;
                    if (k.TryGetProperty("cmd", out JsonElement c) && c.ValueKind == JsonValueKind.String)
                        polecenie = c.GetString() ?? "";
                    if (k.TryGetProperty("url", out JsonElement u) && u.ValueKind == JsonValueKind.String)
                        adres = u.GetString();
                    if (k.TryGetProperty("id", out JsonElement i) && i.ValueKind == JsonValueKind.String)
                        id = i.GetString();
                    if (k.TryGetProperty("name", out JsonElement n) && n.ValueKind == JsonValueKind.String)
                        nazwa = n.GetString();
                    if (k.TryGetProperty("html", out JsonElement h) && h.ValueKind == JsonValueKind.String)
                        html = h.GetString();
                }

                switch (polecenie)
                {
                    case "refresh":
                        await PobierzDaneAsync(true);
                        break;
                    case "openUrl":
                        Siec.OtworzWPrzegladarce(adres);
                        break;
                    case "openChplViewer":
                        OtworzChpl(adres);
                        break;
                    case "savePdf":
                        await ZapiszPdfAsync(id, nazwa, html);
                        break;
                }
            }
            catch (Exception)
            {
                // Błędna wiadomość — pomiń.
            }
        }

        /// <summary>Symulacja podpisu: wydruk recepty zapisany jako PDF na pulpicie; wynik wraca do strony (appPdfZapisany).</summary>
        private async Task ZapiszPdfAsync(string? id, string? nazwa, string? html)
        {
            if (string.IsNullOrEmpty(id) || _srodowisko is null) return;
            bool ok = false;
            string info;
            if (string.IsNullOrEmpty(html))
            {
                info = "Brak treści wydruku.";
            }
            else
            {
                try
                {
                    info = await PdfDrukarka.ZapiszAsync(_srodowisko, this, nazwa ?? "Recepta.pdf", html);
                    ok = true;
                }
                catch (Exception ex)
                {
                    info = ex.Message;
                }
            }
            if (IsDisposed || _web.CoreWebView2 is null) return;
            string js = "window.appPdfZapisany && window.appPdfZapisany(" + JsonSerializer.Serialize(id) + "," +
                (ok ? "true" : "false") + "," + JsonSerializer.Serialize(info) + ")";
            await _web.CoreWebView2.ExecuteScriptAsync(js);
        }

        /// <summary>Strony programu zostają w oknie; każdy inny adres otwiera się w przeglądarce.</summary>
        private void ObsluzNawigacje(object? sender, CoreWebView2NavigationStartingEventArgs e)
        {
            if (Uri.TryCreate(e.Uri, UriKind.Absolute, out Uri? uri) &&
                uri.Scheme == Uri.UriSchemeHttps &&
                string.Equals(uri.Host, AppConfig.HostAplikacji, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
            e.Cancel = true;
            Siec.OtworzWPrzegladarce(e.Uri);
        }

        private void OtworzChpl(string? adres)
        {
            if (_srodowisko is null || string.IsNullOrWhiteSpace(adres)) return;
            if (!Uri.TryCreate(adres, UriKind.Absolute, out Uri? uri) ||
                (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp)) return;
            var okno = new ChplForm(_srodowisko, uri.AbsoluteUri, Icon);
            okno.Show(this);
        }

        // ---- Pobieranie danych ----
        private async Task PobierzDaneAsync(bool przezUzytkownika)
        {
            if (_pobieranieTrwa)
            {
                _zadanieUzytkownikaWTrakcie |= przezUzytkownika;
                return;
            }
            _pobieranieTrwa = true;
            _zadanieUzytkownikaWTrakcie = przezUzytkownika;
            try
            {
                WynikAktualizacji wynik = await _magazyn.AktualizujAsync(_zadanieUzytkownikaWTrakcie);
                if (IsDisposed || _web.CoreWebView2 is null) return;
                string tekst = JsonSerializer.Serialize(wynik.Komunikat);   // bezpieczny literał JS
                string js = wynik.Przeladuj
                    ? "window.appReloadFromBridge && window.appReloadFromBridge(" + tekst + ")"
                    : "window.appSetStatus && window.appSetStatus(" + tekst + ")";
                await _web.CoreWebView2.ExecuteScriptAsync(js);
            }
            catch (Exception)
            {
                // Zamknięte okno itp. — pomiń.
            }
            finally
            {
                _pobieranieTrwa = false;
            }
        }
    }

    /// <summary>Plik licencji pracowni (licencja.lic) – treść sprawdza interfejs (podpis RSA, data ważności).</summary>
    internal static class LicencjaPracowni
    {
        public static byte[]? Wczytaj()
        {
            foreach (string sciezka in AppConfig.SciezkiLicencjiPracowni)
            {
                try
                {
                    if (!File.Exists(sciezka)) continue;
                    byte[] dane = File.ReadAllBytes(sciezka);
                    if (dane.Length > 0 && dane.Length < 16384) return dane;
                }
                catch (Exception)
                {
                    // Brak uprawnień, plik zablokowany itp. — sprawdź następne miejsce.
                }
            }
            return null;
        }
    }

    /// <summary>Pliki interfejsu wbudowane w program i ikona.</summary>
    internal static class Zasoby
    {
        public static byte[] Wczytaj(string nazwa)
        {
            byte[]? dane = WczytajLubNull(nazwa);
            if (dane is null) throw new InvalidOperationException("Brak zasobu w programie: " + nazwa);
            return dane;
        }

        private static byte[]? WczytajLubNull(string nazwa)
        {
            Assembly asm = typeof(Zasoby).Assembly;
            using Stream? s = asm.GetManifestResourceStream("SymulatorERecepty.Web." + nazwa);
            if (s is null) return null;
            using var ms = new MemoryStream();
            s.CopyTo(ms);
            return ms.ToArray();
        }

        /// <summary>
        /// Pliki interfejsu dostępne pod adresem programu — wyłącznie z tej listy
        /// (ścieżka → nazwa zasobu w SymulatorERecepty.csproj, typ MIME).
        /// </summary>
        public static byte[]? Strona(string sciezka, out string typ)
        {
            string? zasob;
            switch (sciezka)
            {
                case "/index.html": zasob = "index.html"; typ = "text/html; charset=utf-8"; break;
                case "/administracja.html": zasob = "administracja.html"; typ = "text/html; charset=utf-8"; break;
                case "/wspolne/pacjent.js": zasob = "pacjent.js"; typ = "text/javascript; charset=utf-8"; break;
                case "/symulator.js": zasob = "symulator.js"; typ = "text/javascript; charset=utf-8"; break;
                case "/formularz.js": zasob = "formularz.js"; typ = "text/javascript; charset=utf-8"; break;
                case "/pakiety.js": zasob = "pakiety.js"; typ = "text/javascript; charset=utf-8"; break;
                case "/receptura.js": zasob = "receptura.js"; typ = "text/javascript; charset=utf-8"; break;
                case "/ankieta.js": zasob = "ankieta.js"; typ = "text/javascript; charset=utf-8"; break;
                case "/licencja.js": zasob = "licencja.js"; typ = "text/javascript; charset=utf-8"; break;
                default: zasob = null; typ = "application/octet-stream"; break;
            }
            return zasob is null ? null : WczytajLubNull(zasob);
        }

        public static Icon? IkonaProgramu()
        {
            try { return Icon.ExtractAssociatedIcon(Application.ExecutablePath); }
            catch (Exception) { return null; }
        }
    }
}
