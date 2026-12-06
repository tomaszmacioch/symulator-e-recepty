using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Threading;
using System.Threading.Tasks;

namespace SymulatorERecepty
{
    /// <summary>Wynik sprawdzenia aktualizacji: czy przeładować dane w stronie i jaki komunikat pokazać.</summary>
    internal readonly record struct WynikAktualizacji(bool Przeladuj, string Komunikat);

    /// <summary>
    /// Pliki danych (zaszyfrowana baza leków, pacjenci, manifest): pamięć podręczna na dysku + kopia w pamięci.
    /// Logika jak w RefundLek, z jedną różnicą: baza leków ma kilkanaście MB, więc program pyta serwer
    /// warunkowo (nagłówek If-None-Match z zapamiętanym ETag) i pobiera plik tylko wtedy, gdy się zmienił.
    /// </summary>
    internal sealed class MagazynDanych
    {
        private readonly byte[][] _dane = new byte[AppConfig.PlikiDanych.Length][];

        public MagazynDanych()
        {
            for (int i = 0; i < _dane.Length; i++)
            {
                _dane[i] = WczytajZDysku(AppConfig.PlikiDanych[i]);
            }
        }

        /// <summary>Zawartość pliku danych dla strony (null, gdy brak).</summary>
        public byte[]? Pobierz(string nazwaPliku)
        {
            int i = Array.IndexOf(AppConfig.PlikiDanych, nazwaPliku);
            if (i < 0) return null;
            byte[] d = Volatile.Read(ref _dane[i]);
            return d.Length == 0 ? null : d;
        }

        private bool BrakJakichkolwiekDanych
        {
            get
            {
                for (int i = 0; i < _dane.Length; i++)
                {
                    if (Volatile.Read(ref _dane[i]).Length == 0) return true;   // oba pliki są potrzebne
                }
                return false;
            }
        }

        public async Task<WynikAktualizacji> AktualizujAsync(bool przezUzytkownika)
        {
            bool cokolwiekNowe = false;
            bool bladSieci = false;
            bool bladZrodla = false;

            for (int i = 0; i < AppConfig.PlikiDanych.Length; i++)
            {
                string nazwa = AppConfig.PlikiDanych[i];
                try
                {
                    using var zapytanie = new HttpRequestMessage(HttpMethod.Get, AppConfig.BazaUrl + nazwa);
                    string? etag = Volatile.Read(ref _dane[i]).Length > 0 ? WczytajEtag(nazwa) : null;
                    if (etag != null && EntityTagHeaderValue.TryParse(etag, out EntityTagHeaderValue? znacznik))
                        zapytanie.Headers.IfNoneMatch.Add(znacznik);

                    using HttpResponseMessage odp = await Siec.Klient
                        .SendAsync(zapytanie, HttpCompletionOption.ResponseContentRead)
                        .ConfigureAwait(false);
                    if (odp.StatusCode == HttpStatusCode.NotModified) continue;     // bez zmian
                    if (odp.StatusCode != HttpStatusCode.OK)
                    {
                        bladZrodla = true;
                        continue;
                    }
                    byte[] swieze = await odp.Content.ReadAsByteArrayAsync().ConfigureAwait(false);
                    if (!WygladaNaDane(swieze))
                    {
                        bladZrodla = true;
                        continue;
                    }
                    byte[] dotychczasowe = Volatile.Read(ref _dane[i]);
                    if (!new ReadOnlySpan<byte>(swieze).SequenceEqual(new ReadOnlySpan<byte>(dotychczasowe)))
                    {
                        ZapiszNaDysk(nazwa, swieze);
                        Volatile.Write(ref _dane[i], swieze);
                        cokolwiekNowe = true;
                    }
                    ZapiszEtag(nazwa, odp.Headers.ETag?.ToString());
                }
                catch (Exception)
                {
                    // Brak internetu, przekroczony czas, błąd DNS/proxy itp.
                    bladSieci = true;
                }
            }

            bool brakDanych = BrakJakichkolwiekDanych;

            if (cokolwiekNowe)
                return new WynikAktualizacji(true, "Zaktualizowano dane do najnowszej wersji.");
            if (bladSieci)
                return new WynikAktualizacji(false, brakDanych
                    ? "Brak połączenia i brak zapisanych danych. Połącz się z internetem, aby pobrać bazę leków i pacjentów."
                    : "Brak połączenia — używam zapisanych danych.");
            if (bladZrodla && (przezUzytkownika || brakDanych))
                return new WynikAktualizacji(false, "Nie udało się pobrać danych ze źródła.");
            return new WynikAktualizacji(false, "Dane są aktualne.");
        }

        /// <summary>Zaszyfrowany plik danych (nagłówek SER1) albo JSON (pierwszy znak po BOM i spacjach to { albo [).</summary>
        private static bool WygladaNaDane(byte[] dane)
        {
            if (dane.Length > 32 && dane[0] == (byte)'S' && dane[1] == (byte)'E' && dane[2] == (byte)'R' && dane[3] == (byte)'1') return true;
            int i = 0;
            if (dane.Length >= 3 && dane[0] == 0xEF && dane[1] == 0xBB && dane[2] == 0xBF) i = 3;
            while (i < dane.Length && (dane[i] == (byte)' ' || dane[i] == (byte)'\t' || dane[i] == (byte)'\r' || dane[i] == (byte)'\n')) i++;
            return i < dane.Length && (dane[i] == (byte)'{' || dane[i] == (byte)'[');
        }

        private static byte[] WczytajZDysku(string nazwaPliku)
        {
            try
            {
                string sciezka = Path.Combine(AppConfig.KatalogDanych, nazwaPliku);
                return File.Exists(sciezka) ? File.ReadAllBytes(sciezka) : Array.Empty<byte>();
            }
            catch (Exception)
            {
                return Array.Empty<byte>();
            }
        }

        /// <summary>Zapis przez plik tymczasowy — przerwany zapis nie psuje poprzednich danych.</summary>
        private static void ZapiszNaDysk(string nazwaPliku, byte[] dane)
        {
            try
            {
                Directory.CreateDirectory(AppConfig.KatalogDanych);
                string cel = Path.Combine(AppConfig.KatalogDanych, nazwaPliku);
                string tymczasowy = cel + ".tmp";
                File.WriteAllBytes(tymczasowy, dane);
                File.Move(tymczasowy, cel, true);
            }
            catch (Exception)
            {
                // Brak zapisu nie przerywa działania (dane są w pamięci).
            }
        }

        private static string SciezkaEtag(string nazwaPliku) => Path.Combine(AppConfig.KatalogDanych, nazwaPliku + ".etag");

        private static string? WczytajEtag(string nazwaPliku)
        {
            try
            {
                string s = SciezkaEtag(nazwaPliku);
                return File.Exists(s) ? File.ReadAllText(s).Trim() : null;
            }
            catch (Exception)
            {
                return null;
            }
        }

        private static void ZapiszEtag(string nazwaPliku, string? etag)
        {
            try
            {
                Directory.CreateDirectory(AppConfig.KatalogDanych);
                if (string.IsNullOrEmpty(etag)) File.Delete(SciezkaEtag(nazwaPliku));
                else File.WriteAllText(SciezkaEtag(nazwaPliku), etag);
            }
            catch (Exception)
            {
                // Bez ETag program po prostu pobierze plik następnym razem w całości.
            }
        }
    }
}
