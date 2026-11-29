using System;
using System.Windows.Forms;

namespace SymulatorERecepty
{
    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            ChplForm.UsunPozostalosci();
            Application.Run(new MainForm());
        }
    }
}
