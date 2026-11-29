// =====================================================================
//  Symulator e-recepty dla Windows — mostek JS <-> program (WebView2)
//
//  Wstrzykiwany przez MainForm.cs PRZED skryptami strony. Udostępnia
//  window.SymulatorBridge — ten sam kontrakt będzie miała wersja na Androida
//  i iOS, dzięki czemu interfejs (aplikacja/web) jest wspólny:
//    platforma            'windows'
//    adresDanych(plik)    adres pliku danych z pamięci podręcznej programu
//    refresh()            sprawdź aktualizację danych (wynik: appSetStatus / appReloadFromBridge)
//    openUrl(url)         otwórz link w domyślnej przeglądarce
//    openChplViewer(url)  otwórz ChPL (PDF) w oknie podglądu
// =====================================================================
(function () {
  'use strict';
  if (location.host !== 'symulator-e-recepty.example') return;  // tylko strony programu
  if (!window.chrome || !window.chrome.webview) return;          // poza WebView2 nic nie rób

  function wyslij(cmd, url) {
    try {
      window.chrome.webview.postMessage({ cmd: cmd, url: url == null ? null : String(url) });
    } catch (e) { /* brak hosta — pomiń */ }
  }

  window.SymulatorBridge = {
    platforma: 'windows',
    adresDanych: function (plik) { return '/dane/' + plik + '?t=' + Date.now(); },
    refresh: function () { wyslij('refresh'); },
    openUrl: function (url) { wyslij('openUrl', url); },
    openChplViewer: function (url) { wyslij('openChplViewer', url); }
  };
})();
