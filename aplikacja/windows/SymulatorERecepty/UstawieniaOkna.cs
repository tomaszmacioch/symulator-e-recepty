using System;
using System.Drawing;
using System.IO;
using System.Text.Json;
using System.Windows.Forms;

namespace SymulatorERecepty
{
    /// <summary>Zapamiętany rozmiar i położenie głównego okna (okno.json).</summary>
    internal sealed class ZapisOkna
    {
        public int X { get; set; }
        public int Y { get; set; }
        public int Szerokosc { get; set; }
        public int Wysokosc { get; set; }
        public bool Zmaksymalizowane { get; set; }
    }

    internal static class UstawieniaOkna
    {
        /// <summary>
        /// Ustawia rozmiar okna: zapamiętany (jeśli mieści się na którymś ekranie) albo domyślny
        /// (szerokosc × wysokosc w punktach przy 100%, przeliczone na DPI ekranu, nie większe
        /// niż ~90% obszaru roboczego), wyśrodkowany. Wołać w zdarzeniu Load.
        /// </summary>
        public static void Przywroc(Form okno, int szerokosc, int wysokosc, bool zapamietane)
        {
            float skala = okno.DeviceDpi / 96f;
            okno.MinimumSize = new Size((int)(380 * skala), (int)(560 * skala));

            if (zapamietane)
            {
                ZapisOkna? z = Wczytaj();
                if (z != null)
                {
                    var r = new Rectangle(z.X, z.Y, z.Szerokosc, z.Wysokosc);
                    if (r.Width >= okno.MinimumSize.Width && r.Height >= okno.MinimumSize.Height && JestNaEkranie(r))
                    {
                        okno.StartPosition = FormStartPosition.Manual;
                        okno.Bounds = r;
                        if (z.Zmaksymalizowane) okno.WindowState = FormWindowState.Maximized;
                        return;
                    }
                }
            }

            Rectangle obszar = (okno.Owner != null ? Screen.FromControl(okno.Owner) : Screen.FromPoint(Cursor.Position)).WorkingArea;
            int w = Math.Min((int)(szerokosc * skala), (int)(obszar.Width * 0.9));
            int h = Math.Min((int)(wysokosc * skala), (int)(obszar.Height * 0.92));
            okno.StartPosition = FormStartPosition.Manual;
            okno.Bounds = new Rectangle(obszar.X + (obszar.Width - w) / 2, obszar.Y + (obszar.Height - h) / 2, w, h);
        }

        public static void Zapisz(Form okno)
        {
            try
            {
                Rectangle r = okno.WindowState == FormWindowState.Normal ? okno.Bounds : okno.RestoreBounds;
                var z = new ZapisOkna
                {
                    X = r.X,
                    Y = r.Y,
                    Szerokosc = r.Width,
                    Wysokosc = r.Height,
                    Zmaksymalizowane = okno.WindowState == FormWindowState.Maximized,
                };
                Directory.CreateDirectory(AppConfig.KatalogAplikacji);
                File.WriteAllText(AppConfig.PlikOkna, JsonSerializer.Serialize(z));
            }
            catch (Exception)
            {
                // Brak zapisu położenia okna nie ma znaczenia dla działania.
            }
        }

        private static ZapisOkna? Wczytaj()
        {
            try
            {
                if (!File.Exists(AppConfig.PlikOkna)) return null;
                return JsonSerializer.Deserialize<ZapisOkna>(File.ReadAllText(AppConfig.PlikOkna));
            }
            catch (Exception)
            {
                return null;
            }
        }

        private static bool JestNaEkranie(Rectangle r)
        {
            foreach (Screen ekran in Screen.AllScreens)
            {
                Rectangle czesc = Rectangle.Intersect(ekran.WorkingArea, r);
                if (czesc.Width >= 200 && czesc.Height >= 120) return true;   // widoczny pasek tytułu i kawałek okna
            }
            return false;
        }
    }
}
