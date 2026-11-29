# Test panelu administratora w przeglądarce (Playwright + Chrome) na lokalnej atrapie serwera.
# Najpierw: node testy/serwer_atrapa.js 8765   potem: python testy/test_panel.py
import os
import json, re, urllib.request
from playwright.sync_api import sync_playwright
BASE='http://localhost:8765'
GAS='https://script.google.com/macros/s/TEST/exec'
def poczta(): return json.load(urllib.request.urlopen(BASE+'/poczta'))
def kod(): return re.search(r'\b(\d{8})\b', poczta()[-1]['body']).group(1)
def gh(): return json.load(urllib.request.urlopen(BASE+'/github'))
bledy=[]
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}), args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1280,'height':900})
    pg.on('console', lambda m: bledy.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: bledy.append(str(e)))
    def route(r):
        req=r.request
        data=urllib.request.urlopen(urllib.request.Request(BASE+'/exec', data=(req.post_data or '').encode() if req.method=='POST' else None, method=req.method)).read()
        r.fulfill(status=200, body=data, headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'*'})
    pg.route('https://script.google.com/**', route)  # adres wbudowany w panel i testowy
    pg.add_init_script("try{localStorage.setItem('adm_serwer','%s')}catch(e){}" % GAS)
    pg.goto(BASE+'/aplikacja/web/administracja.html')
    pg.wait_for_selector('#widokLogowanie:not(.ukryte)')
    assert pg.input_value('#email')=='tomasz.macioch@tommacmed.com'
    pg.screenshot(path='zrzut_01_logowanie.png')
    pg.click('#btnWyslijKod'); pg.wait_for_selector('#krokKod:not(.ukryte)')
    pg.fill('#kodLogowania', kod())
    pg.wait_for_selector('#widokLista:not(.ukryte)')
    N=pg.locator('#tabPacjenci tr').count(); assert N>=6, N
    pg.screenshot(path='zrzut_02_lista.png', full_page=True)
    # walidacja
    pg.click('#btnDodaj'); pg.click('#btnZglos')
    assert pg.locator('#widokFormularz .pole.blad').count()>=5, pg.locator('#widokFormularz .pole.blad').count()
    pg.screenshot(path='zrzut_03_bledy.png', full_page=True)
    # dodanie
    pg.fill('#f_imie','Ewa'); pg.fill('#f_nazwisko','Próbna')
    pg.fill('#f_data','1972-03-15'); pg.select_option('#f_plec','K'); pg.click('#btnGenerujPesel')
    pesel=pg.input_value('#f_pesel'); assert re.fullmatch(r'72031\d{6}', pesel), pesel
    pg.select_option('#f_woj','pomorskie'); pg.fill('#f_kod','80001'); assert pg.input_value('#f_kod')=='80-001'
    pg.fill('#f_miejsc','Gdańsk'); pg.fill('#f_nrdomu','4')
    pg.check('#f_uprawnienia input[value=ZK]')
    assert 'Pomorski' in pg.inner_text('#infoOddzial')
    pg.click('#btnZglos'); pg.wait_for_selector('#oknoKod:not(.ukryte)')
    pg.screenshot(path='zrzut_04_kod.png')
    pg.fill('#kodZmiany', kod())
    pg.wait_for_selector('#oknoKod.ukryte', state='attached'); pg.wait_for_function("document.querySelectorAll('#tabPacjenci tr').length==%d" % (N+1))
    g=gh(); assert len(g['plik']['pacjenci'])==N+1 and g['plik']['pacjenci'][-1]['uprawnienia']==['ZK'], g['plik']['pacjenci'][-1]
    # edycja + zamknięcie okna -> oczekujące
    pg.click('button[data-edytuj=P%03d]' % (N+1) + ''); pg.fill('#f_miejsc','Gdynia'); pg.click('#btnZglos'); pg.wait_for_selector('#oknoKod:not(.ukryte)')
    k=kod(); pg.click('#btnZamknijKod'); pg.wait_for_selector('#widokOczekujace:not(.ukryte)')
    pg.screenshot(path='zrzut_05_oczekujace.png', full_page=True)
    pg.click('#tabOczekujace button'); pg.fill('#kodZmiany', k)
    pg.wait_for_selector('#oknoKod.ukryte', state='attached'); pg.wait_for_selector('#widokOczekujace.ukryte', state='attached')
    assert gh()['plik']['pacjenci'][-1]['adres']['miejscowosc']=='Gdynia'
    # usunięcie
    pg.click('button[data-usun=P%03d]' % (N+1) + ''); pg.click('#btnTakUsun'); pg.wait_for_selector('#oknoKod:not(.ukryte)')
    pg.fill('#kodZmiany', '00000000' if kod()!='00000000' else '11111111')
    pg.wait_for_selector('.tost.blad')
    pg.fill('#kodZmiany', kod()); pg.wait_for_function("document.querySelectorAll('#tabPacjenci tr').length==%d" % N)
    g=gh(); assert len(g['plik']['pacjenci'])==N and len(g['commity'])==3, len(g['commity'])
    print([c['wiadomosc'] for c in g['commity']])
    pg.click('#btnWyloguj'); pg.wait_for_selector('#widokLogowanie:not(.ukryte)')
    b.close()
print('błędy konsoli:', bledy)
print('OK UI')
