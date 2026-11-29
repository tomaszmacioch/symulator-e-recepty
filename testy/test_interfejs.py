# Test interfejsu symulatora (index.html) w przeglądarce na lokalnych danych z repozytorium.
# Najpierw: node testy/serwer_atrapa.js 8765   potem: python testy/test_interfejs.py
import os, re
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765'
bledy = []
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}), args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 900})
    pg.on('console', lambda m: bledy.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: bledy.append(str(e)))
    # mostek jak w programie (adres danych z „pamięci programu”)
    pg.add_init_script("window.SymulatorBridge={platforma:'test',adresDanych:function(f){return '/'+f},refresh:function(){window.__odswiez=(window.__odswiez||0)+1},openUrl:function(){},openChplViewer:function(u){window.__chpl=u}};")
    pg.goto(BASE + '/aplikacja/web/index.html')
    pg.wait_for_selector('#wczytywanie.ukryte', state='attached', timeout=60000)
    assert 'pacjenci szkoleniowi: 7' in pg.inner_text('#stanDanych'), pg.inner_text('#stanDanych')
    pg.screenshot(path='zrzut_i01_glowna.png')
    # bez pacjenta -> „Stwórz nową” prowadzi do danych pacjenta
    pg.click('#widokGlowna a[data-idz=nowa]')
    pg.wait_for_selector('#widokPacjent:not(.ukryte)')
    # błędny PESEL i spoza bazy
    pg.fill('#pesel', '12345678901'); assert 'PESEL' in pg.inner_text('#polePesel .blad-tekst'), pg.inner_text('#polePesel')
    pg.fill('#pesel', '84060223833'); assert 'kontrolna' in pg.inner_text('#polePesel .blad-tekst')
    pg.fill('#pesel', '84060223832'); assert 'Piotr' in pg.inner_text('#kartaPesel')
    # lista pacjentów szkoleniowych
    pg.click('#lnkListaPacjentow'); pg.wait_for_selector('#oknoPacjenci:not(.ukryte)')
    assert pg.locator('#tabPacjenci tr').count() == 7
    pg.screenshot(path='zrzut_i02_lista_pacjentow.png')
    pg.click('#tabPacjenci tr[data-pesel="48013010294"]')
    assert 'Stanisław Nowicki' in pg.inner_text('#kartaPesel') and pg.input_value('#miejsc') == 'Będzin'
    pg.screenshot(path='zrzut_i03_dane_pacjenta.png', full_page=True)
    pg.click('#btnZapiszPacjenta')
    pg.wait_for_selector('#glownaPacjent:not(.ukryte)')
    assert '78 lat, mężczyzna' in pg.inner_text('#glownaPacjent')
    pg.screenshot(path='zrzut_i04_karta_pacjenta.png', full_page=True)
    # nowa recepta
    pg.click('#widokGlowna a[data-idz=nowa]'); pg.wait_for_selector('#widokNowa:not(.ukryte)')
    assert pg.input_value('#oddzial') == '12'
    pg.click('#multiPole'); kody = pg.locator('.multi-lista input[value]').evaluate_all('l=>l.map(x=>x.value)')
    assert 'S' in kody and 'DZ' not in kody, kody
    pg.check('.multi-lista input[value=S]'); assert pg.locator('.multi-lista').count() == 1
    pg.click('#widokNowa h1'); assert pg.locator('.multi-lista').count() == 0 and 'S' in pg.inner_text('#multiPole')
    pg.fill('#nazwaLeku', 'mst con'); pg.wait_for_selector('#podpowiedzi:not(.ukryte)')
    pozycje = pg.locator('#podpowiedzi > div').all_inner_texts()
    print('MST:', pozycje[:6])
    assert pozycje[0].startswith('MST Continus, 10 mg'), pozycje[:3]
    pg.fill('#nazwaLeku', 'enare'); pg.wait_for_selector('#podpowiedzi:not(.ukryte)')
    pozycje = pg.locator('#podpowiedzi > div').all_inner_texts(); print('Enarenal:', pozycje[:5])
    pg.screenshot(path='zrzut_i05_podpowiedzi.png')
    pg.fill('#nazwaLeku', 'mst con'); pg.wait_for_selector('#podpowiedzi:not(.ukryte)')
    pg.click('#podpowiedzi > div >> nth=0')
    opcje = pg.locator('#opakowanie option').all_inner_texts(); print('opakowania:', opcje)
    assert '60 tabl.' in opcje[1] and 'REF' in opcje[1]
    pg.select_option('#opakowanie', index=1)
    assert 'Rpw' in pg.inner_text('#infoLeku') and 'Mundipharma' in pg.inner_text('#infoLeku')
    pg.click('#btnInfoLeku'); assert 'characteristic' in pg.evaluate('window.__chpl')
    pg.screenshot(path='zrzut_i06_recepta.png', full_page=True)
    # refundacja wyłączona -> brak „Wskazanie”
    pg.uncheck('#refundacja'); assert not pg.is_visible('#lblWskazanie') and not pg.is_visible('#blokRefundacja')
    pg.check('#refundacja')
    pg.click('#btnWystaw'); pg.wait_for_selector('.tost.blad')
    # lista pakietów, menu, o programie, aktualizacja
    pg.click('button[data-idz=lista]'); pg.wait_for_selector('#widokLista:not(.ukryte)')
    pg.click('#btnMenu'); pg.wait_for_selector('#menu:not(.ukryte)'); pg.screenshot(path='zrzut_i07_menu.png')
    pg.click('#menuAktualizuj'); assert pg.evaluate('window.__odswiez') == 1
    pg.click('#btnMenu'); pg.click('#menuOProgramie'); assert '16 września 2026' in pg.inner_text('#oProgramieTresc')
    pg.keyboard.press('Escape')
    # przeładowanie danych z mostka
    pg.evaluate("window.appReloadFromBridge('Zaktualizowano dane do najnowszej wersji.')")
    pg.wait_for_selector('.tost.sukces')
    # Ctrl+Shift+A -> administracja
    pg.keyboard.press('Control+Shift+A'); pg.wait_for_url('**/administracja.html')
    assert pg.locator('text=Powrót do symulatora').count() == 1
    b.close()
print('błędy konsoli:', [e for e in bledy if 'script.google' not in e])
print('OK interfejs')
