using System;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Win32;

namespace SymulatorERecepty
{
    /// <summary>
    /// Stały identyfikator tego komputera dla licencji studenta (kod aktywacyjny = limit komputerów).
    /// Skrót SHA-256 z identyfikatora Windows (MachineGuid) i stałej programu — nie zdradza samego
    /// identyfikatora, a ponowna instalacja programu nie zużywa kolejnego miejsca na kodzie.
    /// Gdy odczyt się nie uda, interfejs losuje identyfikator i zapamiętuje go w profilu.
    /// </summary>
    internal static class Instalacja
    {
        public static string? Identyfikator()
        {
            try
            {
                using RegistryKey baza = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64);
                using RegistryKey? klucz = baza.OpenSubKey(@"SOFTWARE\Microsoft\Cryptography");
                string? guid = klucz?.GetValue("MachineGuid") as string;
                if (string.IsNullOrWhiteSpace(guid)) return null;
                byte[] skrot = SHA256.HashData(Encoding.UTF8.GetBytes("symulator-e-recepty/instalacja:" + guid.Trim().ToLowerInvariant()));
                string x = Convert.ToHexString(skrot, 0, 16).ToLowerInvariant();
                return x.Substring(0, 8) + "-" + x.Substring(8, 4) + "-" + x.Substring(12, 4) + "-" + x.Substring(16, 4) + "-" + x.Substring(20, 12);
            }
            catch (Exception)
            {
                return null;
            }
        }
    }
}
