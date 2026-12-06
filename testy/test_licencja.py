# Test licencji w programie: ekran aktywacji, kod studenta, plik pracowni, zaszyfrowane dane,
# unieważnienie, wygaśnięcie, podrobiona licencja.
# Najpierw: node testy/serwer_atrapa.js 8765  (pliki programu); serwer licencji uruchamia ten test sam.
import json, os, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8765'
LIC = 'http://localhost:8766'
katalog = os.path.dirname(os.path.abspath(__file__))
serwer = subprocess.Popen(['node', os.path.join(katalog, 'serwer_licencji_atrapa.js'), '8766'], stdout=subprocess.PIPE, text=True)
serwer.stdout.readline()


def zapytanie(sciezka, dane=None):
    req = urllib.request.Request(LIC + sciezka, data=json.dumps(dane).encode() if dane is not None else None, method='POST' if dane is not None else 'GET')
    return json.loads(urllib.request.urlopen(req).read())


def admin(akcja, **pola):
    w = zapytanie('/test/admin', dict(pola, akcja=akcja))
    assert w.get('ok'), w
    return w


try:
    KLUCZ = zapytanie('/test/klucz')['klucz']
    kody = admin('licencja_nowa', typ='kody', uczelnia='Uniwersytet Medyczny', jednostka='Wydział Farmaceutyczny', do='2027-09-30', liczba_kodow=3, aktywacji_na_kod=1)
    lic_kody, KODY = kody['licencja'], [k['kod'] for k in kody['kody']]
    prac = admin('licencja_nowa', typ='pracownia', uczelnia='Uniwersytet Medyczny', jednostka='Pracownia 2.14', do='2026-12-31', proba=True)
    plik_lic = os.path.join('/tmp', 'licencja.lic')
    open(plik_lic, 'w').write(prac['plik']['tresc'])
    INIT = 'window.TEST_LICENCJA = %s;' % json.dumps({'klucz': KLUCZ, 'serwer': LIC + '/exec', 'dane': LIC + '/dane/'})

    with sync_playwright() as p:
        b = p.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}), args=['--no-sandbox'])
        bledy = []

        def nowa_strona():
            ctx = b.new_context(viewport={'width': 1280, 'height': 900})
            ctx.add_init_script(INIT)
            pg = ctx.new_page()
            pg.on('pageerror', lambda e: bledy.append(str(e)))
            return ctx, pg

        def dane_wczytane(pg):
            pg.wait_for_function('window.stan && stan.leki && stan.leki.length > 1000', timeout=60000)

        # --- 1. brak licencji → ekran; zły kod; dobry kod → dane odszyfrowane
        ctx1, pg = nowa_strona()
        pg.goto(BASE + '/aplikacja/web/index.html')
        pg.wait_for_selector('#ekranLicencji:not(.ukryte)')
        assert 'wymaga licencji' in pg.inner_text('#licPowod')
        assert pg.evaluate('!window.stan.leki'), 'bez licencji dane nie są wczytywane'
        pg.fill('#licKod', 'ABCD-EFGH-JK23'); pg.click('#licAktywuj')
        pg.wait_for_function("document.getElementById('licBlad').textContent.length > 0")
        print('zły kod:', pg.inner_text('#licBlad'))
        assert 'Nie znaleziono' in pg.inner_text('#licBlad')
        pg.fill('#licKod', KODY[0].lower()); pg.click('#licAktywuj')
        dane_wczytane(pg)
        assert pg.locator('#ekranLicencji.ukryte').count() == 1
        etyk = pg.inner_text('#licencjaEtykieta'); print('nagłówek:', etyk)
        assert 'Uniwersytet Medyczny' in etyk and '30.09.2027' in etyk
        assert pg.evaluate('stan.wydanieDanych') and pg.evaluate('stan.pacjenci.length') > 0 and pg.evaluate("Object.keys(stan.ankiety.t).length") > 1000
        pg.evaluate("document.getElementById('menuOProgramie').click()")
        okno = pg.inner_text('#oknoOProgramie'); assert 'licencja studenta, ważna do 30.09.2027' in okno and 'Wydanie danych' in okno
        pg.screenshot(path=os.path.join(katalog, 'zrzut_licencja_aktywna.png'))
        assert zapytanie('/test/licznik')['klucze'] == 1
        # ponowne uruchomienie: licencja i klucz z pamięci, bez internetu do serwera licencji
        pg.route(LIC + '/exec', lambda r: r.abort())
        pg.reload(); dane_wczytane(pg)
        assert pg.locator('#ekranLicencji.ukryte').count() == 1 and zapytanie('/test/licznik')['klucze'] == 1
        pg.unroute(LIC + '/exec')

        # --- 2. ten sam kod na drugim komputerze (limit 1) → odmowa
        ctx2, pg2 = nowa_strona()
        pg2.goto(BASE + '/aplikacja/web/index.html'); pg2.wait_for_selector('#ekranLicencji:not(.ukryte)')
        pg2.fill('#licKod', KODY[0]); pg2.click('#licAktywuj')
        pg2.wait_for_function("document.getElementById('licBlad').textContent.length > 0")
        print('drugi komputer:', pg2.inner_text('#licBlad'))
        assert 'już użyty' in pg2.inner_text('#licBlad')
        pg2.screenshot(path=os.path.join(katalog, 'zrzut_licencja_ekran.png'))

        # --- 3. podrobiona licencja (zmieniona data) → odrzucona
        tok = pg.evaluate("localStorage.getItem('lic_token')")
        czesci = tok.split('.')
        import base64
        dane = json.loads(base64.urlsafe_b64decode(czesci[1] + '=' * (-len(czesci[1]) % 4)))
        dane['do'] = '2099-12-31'
        podrobka = czesci[0] + '.' + base64.urlsafe_b64encode(json.dumps(dane).encode()).decode().rstrip('=') + '.' + czesci[2]
        pg2.evaluate("t => { localStorage.setItem('lic_token', t); localStorage.setItem('lic_instalacja', %s); }" % json.dumps(dane['inst']), podrobka)
        pg2.reload(); pg2.wait_for_selector('#ekranLicencji:not(.ukryte)')
        assert pg2.evaluate('!window.stan.leki'), 'podrobiona licencja nie odblokowuje programu'

        # --- 4. plik licencji pracowni (próbnej)
        pg2.set_input_files('#licPlik', plik_lic)
        dane_wczytane(pg2)
        assert 'wersja próbna' in pg2.inner_text('#licencjaEtykieta')

        # --- 5. wygaśnięcie: pracownia ważna do 31.12.2026, zegar komputera 2.01.2027
        ctx3, pg3 = nowa_strona()
        pg3.clock.install(time=time.mktime((2027, 1, 2, 10, 0, 0, 0, 0, -1)))
        pg3.goto(BASE + '/aplikacja/web/index.html'); pg3.wait_for_selector('#ekranLicencji:not(.ukryte)')
        pg3.set_input_files('#licPlik', plik_lic)
        pg3.wait_for_function("document.getElementById('licBlad').textContent.length > 0")
        print('wygasła:', pg3.inner_text('#licBlad'))
        assert 'wygasła 31.12.2026' in pg3.inner_text('#licBlad') and pg3.evaluate('!window.stan.leki')

        # --- 6. unieważnienie licencji kodów → przy sprawdzeniu online program się blokuje
        admin('licencja_zmien', id=lic_kody['id'], status='uniewazniona')
        pg.evaluate("localStorage.setItem('lic_sprawdzono', '0')")
        pg.reload(); dane_wczytane(pg)
        pg.wait_for_selector('#ekranLicencji:not(.ukryte)', timeout=15000)
        print('unieważniona:', pg.inner_text('#licPowod'))
        assert 'unieważniona' in pg.inner_text('#licPowod') and pg.evaluate("localStorage.getItem('lic_token')") is None
        admin('licencja_zmien', id=lic_kody['id'], status='aktywna')

        # --- 7. przedłużenie: program dostaje nowy token przy sprawdzeniu online
        pg.fill('#licKod', KODY[0]); pg.click('#licAktywuj')
        pg.wait_for_selector('#ekranLicencji.ukryte', state='attached')
        admin('licencja_zmien', id=lic_kody['id'], do='2028-09-30')
        pg.evaluate("localStorage.setItem('lic_sprawdzono', '0')")
        pg.reload(); dane_wczytane(pg)
        pg.wait_for_function("document.getElementById('licencjaEtykieta').textContent.indexOf('30.09.2028') >= 0", timeout=15000)

        assert not bledy, bledy
        b.close()
    print('OK licencja (aktywacja kodem, limit komputerów, podróbka, pracownia, wygaśnięcie, unieważnienie, przedłużenie, dane zaszyfrowane)')
finally:
    serwer.terminate()
