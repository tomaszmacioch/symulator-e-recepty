using System;
using System.Diagnostics;
using System.Net;
using System.Net.Http;

namespace SymulatorERecepty
{
    /// <summary>Wspólny klient HTTP i otwieranie linków w domyślnej przeglądarce.</summary>
    internal static class Siec
    {
        /// <summary>
        /// Jeden klient na cały program. Przekierowania (do 6, jak w Javie) obsługuje sam.
        /// Korzysta z ustawień proxy systemu Windows — ważne w sieciach szpitali i aptek.
        /// </summary>
        public static readonly HttpClient Klient = UtworzKlienta();

        private static HttpClient UtworzKlienta()
        {
            var obsluga = new SocketsHttpHandler
            {
                AllowAutoRedirect = true,
                MaxAutomaticRedirections = 6,
                AutomaticDecompression = DecompressionMethods.All,
                ConnectTimeout = TimeSpan.FromSeconds(15),
            };
            var klient = new HttpClient(obsluga) { Timeout = TimeSpan.FromSeconds(120) };
            klient.DefaultRequestHeaders.UserAgent.ParseAdd(AppConfig.UserAgent);
            return klient;
        }

        /// <summary>
        /// Otwiera link w domyślnej przeglądarce (odpowiednik Intent.ACTION_VIEW w Javie).
        /// Tylko http, https i mailto — inne schematy są ignorowane.
        /// </summary>
        public static void OtworzWPrzegladarce(string? adres)
        {
            if (string.IsNullOrWhiteSpace(adres)) return;
            if (!Uri.TryCreate(adres, UriKind.Absolute, out Uri? uri)) return;
            if (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeMailto) return;
            try
            {
                Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
            }
            catch (Exception)
            {
                // Brak skojarzonej przeglądarki itp. — pomiń, jak na Androidzie.
            }
        }
    }
}
