# Test zakładki „Licencje” panelu administratora (Playwright) na atrapie serwera.
# Najpierw: node testy/serwer_atrapa.js 8765   potem: python testy/test_panel_licencje.py
import os, json, re, base64, urllib.request
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765'
GAS = 'https://script.google.com/macros/s/TEST/exec'
def kod(): return re.search(r'\b(\d{8})\b', json.load(urllib.request.urlopen(BASE + '/poczta'))[-1]['body']).group(1)
bledy = []
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}), args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: bledy.append(str(e)))
    def route(r):
        req = r.request
        data = urllib.request.urlopen(urllib.request.Request(BASE + '/exec', data=(req.post_data or '').encode() if req.method == 'POST' else None, method=req.method)).read()
        r.fulfill(status=200, body=data, headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    pg.route('https://script.google.com/**', route)
    pg.goto(BASE + '/aplikacja/web/administracja.html')
    pg.wait_for_selector('#widokLogowanie:not(.ukryte)')
    pg.click('#btnWyslijKod'); pg.wait_for_selector('#krokKod:not(.ukryte)'); pg.fill('#kodLogowania', kod())
    pg.wait_for_selector('#widokLista:not(.ukryte)')
    assert pg.is_visible('#zakladki')
    pg.click('#zakLicencje'); pg.wait_for_selector('#widokLicencje:not(.ukryte)')
    assert pg.locator('#licBrakKluczy.ukryte').count() == 1, 'atrapa ma klucze'
    assert re.match(r'\d{4}-09-30$', pg.input_value('#l_do'))

    # generator kluczy
    pg.click('details summary'); pg.click('#btnGenerujKlucze'); pg.wait_for_selector('#kluczeWynik:not(.ukryte)')
    pryw, sekret, publ = pg.input_value('#k_prywatny'), pg.input_value('#k_sekret'), pg.input_value('#k_publiczny')
    assert pryw.startswith('-----BEGIN PRIVATE KEY-----\\n') and '\n' not in pryw, 'klucz prywatny w jednym wierszu'
    assert re.fullmatch(r'[0-9a-f]{64}', sekret) and publ.startswith('-----BEGIN PUBLIC KEY-----\n')

    # nowa licencja – kody
    pg.fill('#l_uczelnia', 'Uniwersytet Medyczny'); pg.fill('#l_jednostka', 'Wydział Farmaceutyczny'); pg.fill('#l_do', '2027-09-30')
    pg.fill('#l_liczba', '4'); pg.click('#btnNowaLic')
    pg.wait_for_selector('#btnPobierzKody')
    kody = re.findall(r'\b[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}\b', pg.inner_text('.kody-wynik'))
    assert len(kody) == 4, kody
    with pg.expect_download() as d: pg.click('#btnPobierzKody')
    csv = open(d.value.path(), encoding='utf-8-sig').read()
    assert csv.splitlines()[0] == 'nr;kod;uczelnia;jednostka;wazna_do' and kody[0] in csv and '"2027-09-30"' in csv, csv[:200]
    pg.screenshot(path='zrzut_panel_licencje.png', full_page=True)

    # pracownia – plik
    pg.check('input[name=licTyp][value=pracownia]'); assert pg.locator('#l_blokKody.ukryte').count() == 1
    pg.fill('#l_uczelnia', 'Uniwersytet Medyczny'); pg.fill('#l_jednostka', 'Pracownia 2.14'); pg.fill('#l_do', '2027-06-30'); pg.check('#l_proba')
    pg.click('#btnNowaLic'); pg.wait_for_selector('#btnPobierzPlikLic')
    with pg.expect_download() as d: pg.click('#btnPobierzPlikLic')
    tok = open(d.value.path()).read().strip()
    assert d.value.suggested_filename == 'licencja.lic' and tok.startswith('SER-LIC-1.')
    dane = json.loads(base64.urlsafe_b64decode(tok.split('.')[1] + '=='))
    assert dane['typ'] == 'pracownia' and dane['proba'] is True and dane['do'] == '2027-06-30'
    assert pg.locator('#tabLicencje tr').count() == 2

    # przedłużenie i dodanie kodów
    pg.locator('#tabLicencje tr', has_text='kody dla studentów').locator('[data-lic=zmien]').click()
    pg.wait_for_selector('#oknoLic:not(.ukryte)'); pg.fill('#z_do', '2028-09-30'); pg.fill('#z_kody', '2'); pg.click('#btnZapiszLic')
    pg.wait_for_selector('#oknoLic.ukryte', state='attached'); pg.wait_for_selector('#btnPobierzKody')
    assert '5. ' in pg.inner_text('.kody-wynik') and '6. ' in pg.inner_text('.kody-wynik')
    wiersz = pg.locator('#tabLicencje tr', has_text='kody dla studentów').inner_text()
    assert '30.09.2028' in wiersz and 'z 6 użyte' in wiersz, wiersz

    # zwolnienie kodu i unieważnienie
    pg.fill('#l_kodReset', kody[1]); pg.click('#btnKodReset')
    pg.wait_for_selector('.tost.sukces:has-text("zwolniono komputerów: 0")')
    pg.once('dialog', lambda dlg: dlg.accept())
    pg.locator('#tabLicencje tr', has_text='Pracownia 2.14').locator('[data-lic=uniewaznij]').click()
    pg.wait_for_selector('#tabLicencje tr.niewazna:has-text("Pracownia 2.14")')
    assert 'unieważniona' in pg.locator('#tabLicencje tr', has_text='Pracownia 2.14').inner_text()
    pg.locator('#tabLicencje tr', has_text='Pracownia 2.14').locator('[data-lic=przywroc]').click()
    pg.wait_for_selector('#tabLicencje tr:not(.niewazna):has-text("Pracownia 2.14")')
    # powrót do pacjentów
    pg.click('#zakPacjenci'); pg.wait_for_selector('#widokLista:not(.ukryte)')
    assert not bledy, bledy
    b.close()
print('OK panel licencji (generator kluczy, kody + CSV, plik pracowni, przedłużenie, dodanie kodów, zwolnienie kodu, unieważnienie)')
