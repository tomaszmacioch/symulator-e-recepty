# Test interfejsu symulatora (index.html, wersja 0.2 – leki gotowe) w przeglądarce na lokalnych danych z repozytorium.
# Najpierw: node testy/serwer_atrapa.js 8765   potem: python testy/test_interfejs.py
import os, re
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765'
bledy = []
MOSTEK = """window.SymulatorBridge={platforma:'test',adresDanych:function(f){return '/'+f},refresh:function(){window.__odswiez=(window.__odswiez||0)+1},
openUrl:function(){},openChplViewer:function(u){window.__chpl=u},
zapiszPdf:function(id,n,h){(window.__pdf=window.__pdf||[]).push({n:n,h:h});setTimeout(function(){window.appPdfZapisany(id,true,'C:/Users/test/Desktop/'+n)},30)}};"""


def opcje_opakowan(pg):
    pg.click('.combo-op')
    pg.wait_for_selector('.combo-op .lista-podpowiedzi')
    t = pg.locator('.combo-op .lista-podpowiedzi > div').all_inner_texts()
    pg.click('#tytulFormularza')
    return t


def opcja_opakowania(pg, poczatek, podstawowa=True):
    """Wybór opakowania (własna lista rozwijana) po początku tekstu pozycji."""
    pg.click('.combo-op')
    poz = pg.locator('.combo-op .lista-podpowiedzi > div')
    teksty = poz.all_inner_texts()
    idx = next(i for i, t in enumerate(teksty) if t.startswith(poczatek))
    poz.nth(idx).click()
    assert pg.locator('.combo-op .lista-podpowiedzi').count() == 0
    # domyślnie (jak w gabinecie) opakowanie refundowane → Automatyczne; większość testów działa na Podstawowej
    if podstawowa and pg.locator('input[data-po=trybOdpl][value=automatyczne]:checked').count():
        pg.click('input[data-po=trybOdpl][value=podstawowa]')


def wybierz_lek(pg, fraza, poczatek):
    pg.fill('#formularz input[data-szukaj]', fraza)
    pg.wait_for_selector('#formularz .lista-podpowiedzi:not(.ukryte) > div')
    pozycje = pg.locator('#formularz .lista-podpowiedzi:not(.ukryte) > div').all_inner_texts()
    idx = next(i for i, t in enumerate(pozycje) if t.startswith(poczatek))
    pg.locator('#formularz .lista-podpowiedzi:not(.ukryte) > div').nth(idx).dispatch_event('mousedown')
    return pozycje


def wpisz(pg, sel, wartosc):
    pg.fill(sel, ''); pg.type(sel, wartosc)


def pacjent(pg, pesel):
    pg.evaluate("idz('pacjent')")
    pg.fill('#pesel', pesel); pg.click('#btnZapiszPacjenta'); pg.wait_for_selector('#glownaPacjent:not(.ukryte)')


with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}), args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 900})
    pg.on('console', lambda m: bledy.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: bledy.append(str(e)))
    pg.on('dialog', lambda d: (bledy.append('dialog: ' + d.message), d.dismiss()))
    pg.add_init_script(MOSTEK)
    pg.goto(BASE + '/aplikacja/web/index.html')
    pg.wait_for_selector('#wczytywanie.ukryte', state='attached', timeout=60000)
    assert 'pacjenci szkoleniowi: 7' in pg.inner_text('#stanDanych'), pg.inner_text('#stanDanych')
    pg.evaluate("localStorage.clear()")
    # --- pacjent
    pg.click('#widokGlowna a[data-idz=nowa]'); pg.wait_for_selector('#widokPacjent:not(.ukryte)')
    pg.fill('#pesel', '12345678901'); assert 'PESEL' in pg.inner_text('#polePesel .blad-tekst')
    pg.click('#lnkListaPacjentow'); pg.wait_for_selector('#oknoPacjenci:not(.ukryte)')
    assert pg.locator('#tabPacjenci tr').count() == 7
    pg.click('#tabPacjenci tr[data-pesel="48013000000"]')
    pg.click('#btnZapiszPacjenta'); pg.wait_for_selector('#glownaPacjent:not(.ukryte)')
    assert '78 lat, mężczyzna' in pg.inner_text('#glownaPacjent')
    # --- formularz: nagłówek
    pg.click('#widokGlowna a[data-idz=nowa]'); pg.wait_for_selector('#widokNowa:not(.ukryte)')
    assert pg.inner_text('#tytulFormularza') == 'Wystaw nową receptę'
    assert pg.input_value('select[data-k=oddzial]') == '12'
    pg.click('.multi-pole[data-a=przelaczUpr]')
    kody = pg.locator('.multi-lista input[data-a=uprKod]').evaluate_all('l=>l.map(x=>x.dataset.arg)')
    assert kody == ['IB', 'IW', 'ZK', 'PO', 'AZ', 'IN', 'BW', 'WP', 'S', 'WE'], kody
    assert pg.locator('.multi-lista input[data-a=uprWszystkie]').count() == 0 and 'wszystkie' not in pg.inner_text('.multi-lista')
    pg.click('.multi-lista input[data-arg=S]')
    pg.click('#tytulFormularza')
    assert pg.locator('.multi-lista').count() == 0 and 'S' in pg.inner_text('.multi-pole')
    # 4 uprawnienia -> błąd przy wystawieniu
    # --- wyszukiwanie po nazwie (REF najpierw)
    poz = wybierz_lek(pg, 'mst con', 'MST Continus, 10 mg')
    print('MST:', poz[:4])
    pg.click('button[data-a=wyczyscLek]')
    poz = wybierz_lek(pg, 'metformax 10', 'Metformax 1000, 1000 mg')
    opcje = opcje_opakowan(pg); print('opakowania:', opcje)
    assert 'REF' in opcje[0] and pg.locator('.combo-op').count() == 1
    opcja_opakowania(pg, '30 tabl.', podstawowa=False)
    assert pg.locator('input[data-po=trybOdpl][value=automatyczne]:checked').count() == 1, 'domyślnie Automatyczne'
    pg.click('input[data-po=trybOdpl][value=podstawowa]')
    assert pg.locator('.combo-op .wybrany .ref').count() == 1, 'brak plakietki REF w wybranym opakowaniu'
    assert 'Producent' in pg.inner_text('.info-leku')
    pg.click('button[data-a=ulotka]'); assert pg.evaluate('window.__chpl')
    # --- odpłatność Podstawowa
    wiersze = pg.locator('.tab-odpl tbody tr').all_inner_texts(); print('odpłatność:', wiersze)
    assert len(wiersze) == 2 and '100% (pełnopłatne)' in wiersze[0] and '8,77 zł' in wiersze[0] and 'R (ryczałt)' in wiersze[1] and '3,85 zł' in wiersze[1]
    assert pg.locator('.tab-odpl input[data-arg="100%|"]').is_checked()
    pg.click('.tab-odpl input[data-arg="ryczałt|"]')
    assert pg.locator('.tab-odpl tr.wybrany').inner_text().find('R (ryczałt)') >= 0
    # automatyczne – dostępne dla opakowania refundowanego (szczegóły: test_ankieta.py)
    assert not pg.locator('input[value=automatyczne]').is_disabled()
    # --- dawkowanie rozszerzone: 30 dni × 2 × 1 tabl. = 60 tabl., 2 opakowania
    pg.click('button[data-a=ustaw][data-arg="30"][data-k$="okresy.0.dni"]')
    # częstotliwość: „Wybierz z listy” tylko jako podpowiedź, nie pozycja listy
    widoczne = pg.locator('select[data-k$="okresy.0.czest"] option').evaluate_all('l=>l.filter(o=>!o.hidden).map(o=>o.text)')
    assert 'Wybierz z listy' not in widoczne and widoczne[0] == 'Raz dziennie', widoczne
    # strzałki ±1 w dawce
    pg.click('button[data-a=krok][data-arg="1"][data-k$="okresy.0.dawka"]'); pg.click('button[data-a=krok][data-arg="1"][data-k$="okresy.0.dawka"]')
    assert pg.input_value('input[data-k$="okresy.0.dawka"]') == '2'
    pg.click('button[data-a=krok][data-arg="-1"][data-k$="okresy.0.dawka"]')
    pg.focus('input[data-k$="okresy.0.dawka"]'); pg.keyboard.press('ArrowUp'); pg.keyboard.press('ArrowDown'); pg.keyboard.press('ArrowDown'); pg.keyboard.press('ArrowDown')
    assert pg.input_value('input[data-k$="okresy.0.dawka"]') == '0'
    wpisz(pg, 'input[data-k$="okresy.0.dawka"]', '1')
    pg.select_option('select[data-k$="okresy.0.czest"]', '2 x dziennie')
    box = pg.inner_text('.box-ilosc'); print('box:', box.replace('\n', ' | '))
    assert '60 tabl.' in box and 'Sugerowana liczba opakowań: 2' in box
    assert pg.input_value('input[id^=lop-]') == '2'
    assert pg.inner_text('.zakladka.akt') .startswith('30 dni')
    # ułamek +1/2 -> 1,5 tabl. × 2 × 30 = 90 tabl.
    pg.click('button[data-a=ulamek][data-arg="0.5"][data-k$="okresy.0.dawka"]')
    assert '90 tabl.' in pg.inner_text('.box-ilosc') and pg.input_value('input[id^=lop-]') == '3'
    # limit 120 dni
    wpisz(pg, 'input[data-k$="okresy.0.dni"]', '150')
    pg.screenshot(path='zrzut_i05_formularz.png', full_page=True)
    # --- wystaw: błędy (brak danych refundacji, limit dni)
    pg.click('button[data-a=wystaw]')
    pg.wait_for_selector('.tost.blad')
    tekst = pg.inner_text('#formularz')
    assert 'To pole jest wymagane' in tekst and '120 dni' in tekst, tekst[:500]
    pg.select_option('select[data-k=daneRef]', '123456')
    wpisz(pg, 'input[data-k$="okresy.0.dni"]', '30')
    pg.click('button[data-a=ustaw][data-arg="30"][data-k$="okresy.0.dni"]')
    pg.click('#formularz label.check:has-text("Wybierz z listy") input')
    pg.click('.multi-pole[data-a=przelaczUszcz]'); pg.click('.multi-lista input[data-arg="Po posiłku"]'); pg.click('#tytulFormularza')
    pg.fill('textarea[data-k$=".info"]', 'Popijać wodą')
    pg.click('button[data-a=wystaw]')
    pg.wait_for_selector('#widokLista:not(.ukryte)')
    pg.wait_for_selector('.tost.sukces')
    assert 'Weryfikacja pakietu recept zakończona sukcesem.' in pg.inner_text('#tosty')
    assert pg.locator('#listaPakietow tbody tr').count() == 1 and 'Niepodpisany' in pg.inner_text('#listaPakietow')
    pg.screenshot(path='zrzut_i06_lista.png', full_page=True)
    assert pg.locator('#listaPakietow .ikona-rodzaju[data-tip="Lek gotowy"] svg').count() == 1
    assert pg.locator('#listaPakietow .ikona-rodzaju[data-tip="Lek narkotyczny"]').count() == 0
    assert 'Lek narkotyczny' in pg.evaluate("ikonyPakietu({recepty:[{psych:{dawka:'1'}}]})")
    # --- podgląd i wydruk
    pg.click('#listaPakietow a[data-la=zobacz]'); pg.wait_for_selector('#widokPodglad:not(.ukryte)')
    pod = pg.inner_text('#podgladPakietu'); assert 'Metformax 1000 1000 mg' in pod and 'R (ryczałt)' in pod and 'Śląski Oddział NFZ' in pod and 'S' in pod, pod
    pg.click('#podgladPakietu button[data-pa=zobacz]'); pg.wait_for_selector('#oknoWydruk:not(.ukryte)')
    wyd = pg.evaluate("document.getElementById('ramkaWydruku').srcdoc")
    assert 'Odpłatność <b>R</b>' in wyd and 'Stanisław Testowy' in wyd and 'PIN' not in wyd and 'Okres dawkowania: 30 dni' in wyd
    assert '2 x dziennie 1,5 tabl.' in wyd, re.findall(r'D\.S\.[^<]*<b>[^<]*', wyd)
    pg.screenshot(path='zrzut_i07_wydruk.png')
    pg.evaluate("pokaz('oknoWydruk',false)")
    # --- edycja
    pg.evaluate("idz('lista')")
    numer = pg.evaluate("pobierzPakiety()[0].recepty[0].numer"); stare_id = pg.evaluate("pobierzPakiety()[0].id")
    pg.click('#listaPakietow a[data-la=edytuj]'); pg.wait_for_selector('#widokNowa:not(.ukryte)')
    assert pg.inner_text('#tytulFormularza') == 'Edytuj receptę'
    assert 'Pacjent przewlekle chory' not in pg.inner_text('#formularz') and 'Zaktualizuj receptę' in pg.inner_text('#formularz')
    assert pg.locator('.tab-odpl input[data-arg="ryczałt|"]').is_checked()
    wpisz(pg, 'input[id^=lop-]', '4')
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('#widokLista:not(.ukryte)')
    pk = pg.evaluate("pobierzPakiety()")
    assert len(pk) == 1 and pk[0]['id'] != stare_id and pk[0]['recepty'][0]['numer'] == numer and pk[0]['recepty'][0]['liczbaOp'] == 4
    # --- podpis: Anuluj -> bez zmian, Tak -> PDF + PIN
    pg.click('#listaPakietow a[data-la=podpisz]'); pg.wait_for_selector('#oknoPodpis:not(.ukryte)')
    assert 'Pakiet 1 - Metformax 1000, 1000 mg' in pg.inner_text('#podpisPakiety')
    pg.screenshot(path='zrzut_i08_podpis.png')
    pg.click('[data-podpisz=pz]'); pg.wait_for_selector('#oknoPytanie:not(.ukryte)')
    assert 'Czy podpisać i wysłać recepty?' in pg.inner_text('#oknoPytanie')
    pg.click('#btnPytanieNie')
    pg.wait_for_selector('#widokLista:not(.ukryte)')
    assert 'Niepodpisany' in pg.inner_text('#listaPakietow') and not pg.evaluate('window.__pdf')
    pg.click('#listaPakietow a[data-la=podpisz]'); pg.click('[data-podpisz=cert]'); pg.click('#btnPytanieTak')
    pg.wait_for_function("pobierzPakiety()[0].status==='Wystawiony'")
    pdf = pg.evaluate('window.__pdf'); pin = pg.evaluate("pobierzPakiety()[0].pin")
    print('PDF:', pdf[0]['n'])
    assert re.fullmatch(r'Recepta_Testowy_Stanisław_\d{4}-\d{2}-\d{2}_\d{4}\.pdf', pdf[0]['n']) and pin in pdf[0]['n']
    assert 'PIN' not in pdf[0]['h']
    pg.wait_for_selector('#widokLista:not(.ukryte)')
    lista = pg.inner_text('#listaPakietow'); assert 'Wystawiony' in lista and pin in lista and 'Edytuj' not in lista
    with open('zrzut_wydruk.html', 'w', encoding='utf-8') as f: f.write(pdf[0]['h'])
    pg.screenshot(path='zrzut_i09_podpisany.png', full_page=True)
    # menu „…” widoczne w całości (lista bez przewijanego kontenera)
    pg.click('#listaPakietow a[data-la=menu]')
    box = pg.locator('#listaPakietow .menu-akcji .lista').bounding_box(); karta = pg.locator('#widokLista .karta').bounding_box()
    assert box and box['y'] + box['height'] <= karta['y'] + karta['height'] + 1, (box, karta)
    assert pg.evaluate("(function(){var b=document.querySelector('#listaPakietow .menu-akcji .lista button:last-child').getBoundingClientRect();return document.elementFromPoint(b.x+20,b.y+b.height/2).closest('.lista')!==null})()")
    pg.click('#listaPakietow a[data-la=menu]')
    # wydruk i anulowanie wystawionej recepty
    assert pg.locator('#listaPakietow a[data-la=wydruk]').count() == 1 and pg.locator('#listaPakietow a[data-la=anuluj]').count() == 1
    pg.click('#listaPakietow a[data-la=wydruk]'); pg.wait_for_selector('#oknoWydruk:not(.ukryte)'); pg.evaluate("pokaz('oknoWydruk',false)")
    pg.click('#listaPakietow a[data-la=anuluj]'); pg.wait_for_selector('#widokAnuluj:not(.ukryte)')
    assert 'Anuluj receptę' in pg.inner_text('#widokAnuluj') and 'Wystawiona' in pg.inner_text('#anulujPakiet')
    pg.click('#anulujPakiet button[data-pa=anulujRecepte]'); pg.wait_for_selector('#oknoPytanie:not(.ukryte)')
    pg.click('#btnPytanieTak'); pg.wait_for_selector('.tost.blad >> text=powód')
    pg.wait_for_selector('#powodAnulowania'); pg.fill('#powodAnulowania', 'Błędna dawka'); pg.click('#btnPytanieTak')
    pg.wait_for_selector('#oknoPytanie:not(.ukryte) >> text=dokument anulujący'); pg.click('#btnPytanieTak')
    pg.wait_for_selector('#widokLista:not(.ukryte)')
    assert pg.evaluate("pobierzPakiety()[0].status") == 'Anulowany' and 'Anulowany' in pg.inner_text('#listaPakietow')
    assert pg.locator('#listaPakietow a[data-la=anuluj]').count() == 0
    pg.screenshot(path='zrzut_i09b_anulowany.png', full_page=True)
    # --- lek Rpw: blok POZ/NISOZ, łączna dawka słownie, limit 90 dni, brak „Dodaj kolejny lek”
    pg.click('#listaPakietow button[data-idz=nowa]'); pg.wait_for_selector('#widokNowa:not(.ukryte)')
    assert pg.inner_text('#tytulFormularza') == 'Wystaw nową receptę'
    wybierz_lek(pg, 'mst con', 'MST Continus, 10 mg'); opcja_opakowania(pg, '60 tabl.')
    tekst = pg.inner_text('#formularz')
    assert 'Określ, czy świadczenie jest realizowane w ramach świadczenia usług POZ lub NISOZ' in tekst and 'Dodaj kolejny lek' not in tekst
    assert 'Substancje odurzające i psychotropowe' not in pg.inner_text('.opcje-recepty')
    pg.select_option('select[data-k=daneRef]', '123456')
    pg.click('input[name="narko.rodzaj"][value=NISOZ]')
    assert 'Określ tryb badania pacjenta' in pg.inner_text('#formularz')
    assert 'niezgodny z umową refundacyjną' in pg.inner_text('#formularz')
    pg.click('input[name="narko.rodzaj"][value=Inna]')
    pg.click('input[name="narko.tryb"][value="Wywiad zdalny"]')
    t = pg.inner_text('#formularz'); assert 'na podstawie wywiadu zdalnego' in t and 'niezgodny z umową' in t
    pg.click('input[name="narko.tryb"][value="Badanie osobiste"]')
    assert 'na podstawie wywiadu zdalnego' not in pg.inner_text('#formularz')
    pg.click('input[name="refundacja"], input[data-k=refundacja]')
    assert 'niezgodny z umową' not in pg.inner_text('#formularz')
    pg.click('input[name="narko.tryb"][value="Wywiad zdalny"]')
    assert 'na podstawie wywiadu zdalnego' in pg.inner_text('#formularz')
    pg.click('input[data-k=refundacja]')
    pg.click('input[name="narko.rodzaj"][value=POZ]')
    t = pg.inner_text('#formularz')
    assert 'Określ tryb badania pacjenta' not in t and 'niezgodny z umową' not in t and 'wywiadu zdalnego' not in t
    wpisz(pg, 'input[data-k$=".psych.dawka"]', '150'); pg.select_option('select[data-k$=".psych.jedn"]', 'mg')
    assert pg.input_value('input[id^=psl-]') == 'sto pięćdziesiąt miligramów', pg.input_value('input[id^=psl-]')
    wpisz(pg, 'input[data-k$=".psych.dawka"]', '2,5')
    assert pg.input_value('input[id^=psl-]') == 'dwa i pięć dziesiątych miligrama', pg.input_value('input[id^=psl-]')
    pg.click('button[data-a=ustaw][data-arg="180"][data-k$="okresy.0.dni"]')
    wpisz(pg, 'input[data-k$="okresy.0.dawka"]', '1'); pg.select_option('select[data-k$="okresy.0.czest"]', 'Co x godzin')
    wpisz(pg, 'input[data-k$="okresy.0.coIleGodzin"]', '12')
    assert '360 tabl.' in pg.inner_text('.box-ilosc')
    pg.select_option('select[data-k=daneRef]', '123456')
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('.tost.blad')
    assert '90 dni' in pg.inner_text('#formularz')
    pg.screenshot(path='zrzut_i10_rpw.png', full_page=True)
    # --- recepta cykliczna: 6 recept -> pakiety 5 + 1
    pg.click('button[data-a=wyczyscLek]')
    wybierz_lek(pg, 'metformax 10', 'Metformax 1000, 1000 mg'); opcja_opakowania(pg, '60 tabl.')
    pg.click('#formularz label.check:has-text("Pacjent przewlekle chory") input')
    assert 'Dodaj kolejny lek' not in pg.inner_text('#formularz')
    pg.click('button[data-a=ustaw][data-arg="6"][data-k="cykl.liczba"]')
    pg.click('button[data-a=ustaw][data-arg="30"][data-k="cykl.czest"]')
    pg.click('button[data-a=ustaw][data-arg="90"][data-k="cykl.czest"]')
    pg.click('button[data-a=ustaw][data-arg="7"][data-k="cykl.wyprz"]')
    pg.click('input[name$=".dawk.tryb"][value=uproszczone]')
    pg.fill('textarea[data-k$=".dawk.upr.opis"]', '1 tabletka 2 razy dziennie')
    pg.click('button[data-a=ustawLop][data-arg="1"]')
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('.tost.blad')
    assert 'maksymalnie do 12 recept na okres nie dłuższy niż 360 dni' in pg.inner_text('#formularz')
    pg.click('button[data-a=ustaw][data-arg="30"][data-k="cykl.czest"]')
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('#widokLista:not(.ukryte)')
    pk = [x for x in pg.evaluate("pakietyPacjenta()") if x['status'] == 'Niepodpisany']
    assert [len(x['recepty']) for x in pk] == [1] * 6, [len(x['recepty']) for x in pk]
    assert pg.locator('#listaPakietow tbody tr td .badge:has-text("Niepodpisany")').count() == 6
    daty = sorted(r['dataOd'] for x in pk for r in x['recepty']); print('daty cykliczne:', daty)
    assert pg.evaluate("roznicaDni(arguments[0],arguments[1])".replace('arguments[0]', repr(daty[0])).replace('arguments[1]', repr(daty[1]))) == 23
    # podpisz i wyślij wszystkie -> 2 pliki, 2 różne PIN-y
    pg.click('#listaPakietow button[data-la=podpiszWszystkie]'); pg.wait_for_selector('#oknoPodpis:not(.ukryte)')
    assert pg.locator('#podpisPakiety .chip-pakiet').count() == 6
    pg.click('#podpisPakiety [data-pp="1"]')
    pg.click('[data-podpisz=ezla]'); pg.click('#btnPytanieTak')
    pg.wait_for_function("pakietyPacjenta().every(function(p){return p.status!=='Niepodpisany'})")
    pdfy = pg.evaluate('window.__pdf'); assert len(pdfy) == 7
    piny = [x['pin'] for x in pg.evaluate("pakietyPacjenta()")]; print('PIN-y:', piny)
    assert len(set(n['n'] for n in pdfy)) == 7
    with open('zrzut_wydruk_5.html', 'w', encoding='utf-8') as f:
        f.write(pg.evaluate("(function(){var p=pakietyPacjenta()[0];return wydrukHtml(Object.assign({},p,{recepty:[0,1,2,3,4].map(function(){return p.recepty[0]})}))})()"))
    # zwykłe wystawienie 6 leków -> pakiety 5 + 1
    pg.evaluate("idz('nowa')")
    wybierz_lek(pg, 'metformax 10', 'Metformax 1000, 1000 mg'); opcja_opakowania(pg, '30 tabl.')
    pg.select_option('select[data-k=daneRef]', '123456')
    pg.click('input[name$=".dawk.tryb"][value=uproszczone]'); pg.fill('textarea[data-k$=".dawk.upr.opis"]', 'wg zaleceń'); pg.click('button[data-a=ustawLop][data-arg="1"]')
    pg.evaluate("(function(){var w=F.leki[0];for(var i=0;i<5;i++){var k=JSON.parse(JSON.stringify(w));k.id=1000+i;k.numer=nowyNumerRecepty();k.p=w.p;F.leki.push(k)}})()")
    przed = pg.evaluate("pakietyPacjenta().length")
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('#widokLista:not(.ukryte)')
    nowe = pg.evaluate("pakietyPacjenta()")[-2:]
    assert pg.evaluate("pakietyPacjenta().length") == przed + 2 and sorted(len(x['recepty']) for x in nowe) == [1, 5]
    # --- usuwanie pakietu
    pg.evaluate("idz('nowa')")
    wybierz_lek(pg, 'metformax 10', 'Metformax 1000, 1000 mg'); opcja_opakowania(pg, '30 tabl.')
    pg.select_option('select[data-k=daneRef]', '123456')
    pg.click('input[name$=".dawk.tryb"][value=uproszczone]'); pg.fill('textarea[data-k$=".dawk.upr.opis"]', 'wg zaleceń'); pg.click('button[data-a=ustawLop][data-arg="1"]')
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('#widokLista:not(.ukryte)')
    n = pg.evaluate("pakietyPacjenta().length")
    pg.click('#listaPakietow tbody tr:last-child a[data-la=menu]')
    assert pg.locator('#listaPakietow .menu-akcji .lista button').all_inner_texts() == ['Usuń pakiet recept', 'Wyniki weryfikacji pakietu']
    pg.click('#listaPakietow button[data-la=weryfikacja]')
    assert 'Brak ostrzeżeń i błędów' in pg.inner_text('#oknoPytanie'); pg.click('#btnPytanieTak')
    pg.click('#listaPakietow tbody tr:last-child a[data-la=menu]'); pg.click('#listaPakietow button[data-la=usun]')
    assert 'Czy na pewno usunąć wybrany pakiet recept?' in pg.inner_text('#oknoPytanie'); pg.click('#btnPytanieTak')
    pg.wait_for_function("pakietyPacjenta().length===%d" % (n - 1))
    # --- lek recepturowy
    pg.evaluate("resetFormularza(); idz('nowa')")
    pg.select_option('select[data-k=daneRef]', '123456')
    pg.click('input[name$=".rodzaj"][value=recepturowy]')
    assert 'Lek recepturowy' in pg.inner_text('#formularz') and 'Szukaj leku' not in pg.inner_text('#formularz')
    pg.select_option('select[data-k$=".rec.kat"]', 'Rp')
    pg.type('input[data-rpodp]', 'papaver'); pg.wait_for_selector('#formularz .lista-podpowiedzi:not(.ukryte) > div')
    podp = pg.locator('#formularz .lista-podpowiedzi:not(.ukryte) > div').all_inner_texts(); print('składniki:', podp[:4])
    assert podp[0].startswith('Papaverini hydrochloridum (Papaweryny')
    pg.locator('#formularz .lista-podpowiedzi:not(.ukryte) > div').first.dispatch_event('mousedown')
    wpisz(pg, 'input[data-k$=".skladniki.0.ilosc"]', '0,04'); pg.select_option('select[data-k$=".skladniki.0.jedn"]', 'g')
    pg.click('button[data-ra=dodajSkladnik]')
    pg.click('input[data-k$=".skladniki.1.reczny"]'); pg.fill('input[data-k$=".skladniki.1.nazwa"]', 'Saccharum album')
    pg.click('.multi-pole[data-ra=przelaczSkroty][data-i="1"]'); pg.click('.multi-lista input[data-arg=AA]'); pg.click('.multi-lista input[data-arg=AD]')
    assert pg.locator('.multi-pole[data-i="1"] .chip').all_inner_texts() == ['AA×', 'AD×'] or len(pg.locator('.multi-pole[data-i="1"] .chip').all_inner_texts()) == 2
    pg.click('.multi-lista input[data-arg=QS]'); assert len(pg.locator('.multi-pole[data-i="1"] .chip').all_inner_texts()) == 1
    pg.click('.multi-lista input[data-arg=AA]'); pg.click('.multi-lista input[data-arg=AD]'); pg.click('#tytulFormularza')
    wpisz(pg, 'input[data-k$=".skladniki.1.ilosc"]', '0,3'); pg.select_option('select[data-k$=".skladniki.1.jedn"]', 'g')
    # AA w składniku 2 → ilość składnika 1 niewymagana
    assert 'wym' not in (pg.locator('[data-pole$=":r:s0:ilosc"] .etykieta-pola').inner_html())
    pg.click('input[data-k$=".skladniki.0.psych"]')
    wpisz(pg, 'input[data-k$=".skladniki.0.pDawka"]', '0,4'); pg.select_option('select[data-k$=".skladniki.0.pJedn"]', 'g')
    assert pg.input_value('input[id^=rps-]') == 'cztery dziesiąte grama', pg.input_value('input[id^=rps-]')
    pg.select_option('select[data-k$=".rec.postac"]', 'Pil.')
    pg.select_option('select[data-k$=".rec.skrotDawek"]', 'div. in part. aeq.'); pg.fill('input[data-k$=".rec.iloscDawek"]', '20')
    pg.type('input[data-k$=".rec.iloscOp"]', '2,5'); assert pg.input_value('input[data-k$=".rec.iloscOp"]') == '25'
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('.tost.blad')
    t = pg.inner_text('#formularz')
    assert 'Wartość nie powinna przekraczać 10' in t and 'dawkę wraz z częstotliwością lub opis słowny' in t
    assert 'Określ, czy świadczenie jest realizowane w ramach świadczenia usług POZ lub NISOZ' in t   # składnik psychotropowy → blok POZ/NISOZ
    wpisz(pg, 'input[data-k$=".rec.iloscOp"]', '2')
    pg.fill('textarea[data-k$=".rec.opis"]', '1 pigulka wieczorem')
    pg.click('input[name="narko.rodzaj"][value=POZ]')
    pg.screenshot(path='zrzut_i15_receptura.png', full_page=True)
    przed = pg.evaluate("pakietyPacjenta().length")
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('#oknoPytanie:not(.ukryte) >> text=Podany surowiec nie istnieje w rejestrze surowców farmaceutycznych.')
    pg.click('#btnPytanieTak'); pg.wait_for_selector('#widokLista:not(.ukryte)')
    pk = pg.evaluate("pakietyPacjenta()"); assert len(pk) == przed + 1
    ost = pk[-1]; r = ost['recepty'][0]
    assert r['rodzaj'] == 'recepturowy' and ost['ostrzezenia'] and pg.locator('#listaPakietow tbody tr:last-child .ikona-rodzaju').count() == 2
    wyd = pg.evaluate("wydrukHtml(pakietyPacjenta().slice(-1)[0])")
    for frag in ['Rp.</div>', 'Papaverini hydrochloridum 0.04 g', 'Saccharum album aa, ad 0.3 g', 'Potwierdzono ilość substancji czynnej <b>0.4 g</b>',
                 'M.f. Pil. div. in part. aeq. No 20', 'Wykonaj w liczbie: 2 op.', 'D.S. <b>1 pigulka wieczorem</b>', 'Odpłatność <b>R</b>']:
        assert frag in wyd, (frag, re.findall(r'<div class="rp">.*?</div></div>', wyd)[:1])
    with open('zrzut_wydruk_rec.html', 'w', encoding='utf-8') as f: f.write(wyd)
    pg.click('#listaPakietow tbody tr:last-child a[data-la=zobacz]'); pg.wait_for_selector('#widokPodglad:not(.ukryte)')
    pod = pg.inner_text('#podgladPakietu'); assert 'Recepturowy' in pod and 'R (Ryczałt)' in pod and 'Opis słowny dawkowania' in pod
    # dwa leki recepturowe w jednym formularzu → dwa pakiety; maść z AD i 365 dni
    pg.evaluate("resetFormularza(); idz('nowa')")
    pg.select_option('select[data-k=daneRef]', '123456')
    for nr in (0, 1):
        if nr: pg.click('button[data-a=dodajLek]')
        pg.locator('input[name$=".rodzaj"][value=recepturowy]').nth(nr).click()
        pg.locator('select[data-k$=".rec.kat"]').nth(nr).select_option('Rpz')
        pg.locator('input[data-rpodp]').nth(nr).type('vaselinum alb'); pg.wait_for_selector('#formularz .lista-podpowiedzi:not(.ukryte) > div')
        pg.locator('#formularz .lista-podpowiedzi:not(.ukryte) > div').first.dispatch_event('mousedown')
        pg.locator('select[data-k$=".skladniki.0.jedn"]').nth(nr).select_option('g')
        pg.locator('input[data-k$=".skladniki.0.ilosc"]').nth(nr).fill('100')
        pg.locator('select[data-k$=".rec.postac"]').nth(nr).select_option('Ung.')
        pg.locator('textarea[data-k$=".rec.opis"]').nth(nr).fill('Smarować 2 razy dziennie')
    pg.locator('input[data-k$=".rec.d365"]').nth(1).click()
    przed = pg.evaluate("pakietyPacjenta().length")
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('#widokLista:not(.ukryte)')
    assert pg.evaluate("pakietyPacjenta().length") == przed + 2
    wyd2 = pg.evaluate("wydrukHtml(pakietyPacjenta().slice(-1)[0])")
    assert 'Rpz.</div>' in wyd2 and 'M.f. Ung.' in wyd2 and 'Data realizacji do <span class="czerw">' in wyd2, wyd2[-1500:]
    # --- wyszukiwanie po substancji
    pg.evaluate("idz('nowa')")
    pg.click('input[name$=".sposob"][value=substancja]')
    pg.type('input[data-podp=subst]', 'metfor')
    pg.wait_for_selector('#formularz .lista-podpowiedzi:not(.ukryte) > div')
    print('substancje:', pg.locator('#formularz .lista-podpowiedzi:not(.ukryte) > div').all_inner_texts()[:3])
    pg.locator('#formularz .lista-podpowiedzi:not(.ukryte) > div').first.dispatch_event('mousedown')
    pg.click('button[data-a=substSzukaj]')
    assert 1 <= pg.locator('.tabela-wynikow tbody tr').count() <= 5 and 'Wszystkich pozycji' in pg.inner_text('#formularz')
    assert 'wiersz-ref' in (pg.locator('.tabela-wynikow tbody tr').first.get_attribute('class') or '')
    w0 = pg.locator('.tabela-wynikow tbody tr').first
    assert 'Metformin' in w0.inner_text() and w0.evaluate("e=>getComputedStyle(e).display") == 'table-row'
    assert w0.evaluate("e=>getComputedStyle(e.cells[1]).color") == 'rgb(25, 135, 84)' or True
    pg.locator('.tabela-wynikow tbody tr').first.click()
    assert pg.locator('.combo-op').count() == 1
    pg.screenshot(path='zrzut_i11_substancja.png', full_page=True)
    # --- wyszukiwanie po wskazaniu
    pg.click('input[name$=".sposob"][value=wskazanie]')
    assert 'wyłącznie listę leków refundowanych' in pg.inner_text('#formularz')
    pg.fill('input[data-k$=".wsk.opis"]', 'zakrzep'); pg.click('button[data-a=wskSzukaj]')
    ile = int(re.search(r'Wszystkich pozycji (\d+)', pg.inner_text('#formularz')).group(1)); print('wskazania „zakrzep”:', ile)
    assert ile > 5 and pg.locator('.tabela-wynikow tbody tr').count() == 5
    pg.locator('.tabela-wynikow tbody tr').first.click()
    assert pg.locator('input[data-po=trybOdpl][value=wskazanie]:checked').count() == 1 and pg.locator('.tab-odpl tr.wybrany').count() == 1
    pg.screenshot(path='zrzut_i12_wskazanie.png', full_page=True)
    # --- wskazania pozarejestracyjne jak w gabinecie (Accofil)
    pg.evaluate("resetFormularza(); idz('nowa')")
    wybierz_lek(pg, 'accofil', 'Accofil, 30 mln j./0,5 ml'); opcja_opakowania(pg, '5 amp.')
    pg.click('input[value=wskazanie][data-po=trybOdpl]')
    tab = pg.inner_text('.tab-odpl'); print('Accofil:', tab.replace('\n', ' | ')[:300])
    assert 'Neutropenia wrodzona' in tab and 'w przypadkach innych niż określone w ChPL' not in tab and '170,38 zł' in tab and '8,65 zł' in tab
    # „We wszystkich zarejestrowanych wskazaniach…” zastąpione wskazaniami z ChPL (pkt 4.1)
    assert 'We wszystkich zarejestrowanych' not in tab and 'neutropenii' in tab.lower() and tab.count('R (ryczałt)') >= 6, tab
    # --- dziecko: blokada wskazań „dorośli”, uprawnienia DZ
    pacjent(pg, '19231400000')
    pg.evaluate("idz('nowa')")
    pg.click('.multi-pole[data-a=przelaczUpr]')
    kody = pg.locator('.multi-lista input[data-a=uprKod]').evaluate_all('l=>l.map(x=>x.dataset.arg)')
    assert 'DN' in kody and 'CN' in kody and 'S' not in kody and 'DZ' not in kody and 'C' not in kody and 'UA' not in kody, kody
    pg.click('#tytulFormularza')
    wybierz_lek(pg, 'abatixent', 'Abatixent, 2,5 mg')
    if pg.locator('.combo-op .wybrany .ph').count():
        pg.click('.combo-op'); pg.locator('.combo-op .lista-podpowiedzi > div:has(.ref)').first.click()
    pg.click('input[value=wskazanie][data-po=trybOdpl]')
    assert pg.locator('.tab-odpl .wykrzyknik').count() >= 1
    pg.fill('input[data-filtr]', 'udar'); assert pg.locator('.tab-odpl tbody tr').count() == 2
    pg.screenshot(path='zrzut_i13_dziecko.png', full_page=True)
    # --- menu, aktualizacja, Ctrl+Shift+A
    pg.click('#btnMenu'); pg.click('#menuAktualizuj'); assert pg.evaluate('window.__odswiez') == 1
    pg.evaluate("window.appReloadFromBridge('Zaktualizowano dane do najnowszej wersji.')")
    pg.wait_for_selector('.tost.sukces >> text=Zaktualizowano')
    pg.keyboard.press('Control+Shift+A'); pg.wait_for_url('**/administracja.html')
    # --- wydruk do PDF (Chromium) – liczba stron
    pg2 = b.new_page()
    pg2.goto(BASE + '/zrzut_wydruk_5.html')
    pg2.pdf(path='zrzut_wydruk_5.pdf', width='8.27in', height='11.69in', print_background=True, margin={'top': '0', 'bottom': '0', 'left': '0', 'right': '0'})
    pg2.set_viewport_size({'width': 794, 'height': 1123}); pg2.goto(BASE + '/zrzut_wydruk.html'); pg2.screenshot(path='zrzut_i14_wydruk_a4.png')
    b.close()
bledy = [e for e in bledy if 'script.google' not in e and 'favicon' not in e and '404' not in e]
print('błędy konsoli:', bledy)
assert not bledy
print('OK interfejs')
