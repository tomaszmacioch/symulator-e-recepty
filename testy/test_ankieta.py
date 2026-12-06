# Test odpłatności „Automatyczne” (rozpoznanie ICD-10 + ankieta refundacyjna).
# Najpierw: node testy/serwer_atrapa.js 8765   potem: python testy/test_ankieta.py
import os
from playwright.sync_api import sync_playwright
import test_interfejs_pomoc as T

with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}), args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 1000})
    bledy = []
    pg.on('console', lambda m: bledy.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: bledy.append(str(e)))
    pg.add_init_script(T.MOSTEK)
    pg.goto(T.BASE + '/aplikacja/web/index.html')
    pg.wait_for_selector('#wczytywanie.ukryte', state='attached', timeout=60000)
    pg.evaluate("localStorage.clear()")
    assert pg.evaluate("Object.keys(stan.ankiety.t).length") > 1000 and pg.evaluate("stan.icd['I48'].n").startswith('Migotanie')
    # --- Abatixent 5 mg (apiksaban), pacjent 78 lat: I48 + ankieta (niezastawkowe + czynniki ryzyka, wiek ≥75 automatycznie)
    T.pacjent(pg, '48013000000')
    pg.evaluate("idz('nowa')")
    T.wybierz_lek(pg, 'abatixent', 'Abatixent, 5 mg'); T.opcja_opakowania(pg, '60 tabl.')
    pg.click('input[value=automatyczne][data-po=trybOdpl]')
    opcje = pg.locator('select[data-k$="odpl.icd"] option').all_inner_texts()
    print('ICD Abatixent:', [o[:40] for o in opcje])
    assert any(o.startswith('I48 - ') for o in opcje), opcje
    assert not any(o.startswith('I63 - ') for o in opcje), 'udar to cel profilaktyki, nie rozpoznanie'
    pg.select_option('select[data-k$="odpl.icd"]', 'I48')
    tresc = pg.inner_text('.ramka-ankiety'); print(tresc[:900])
    assert 'niezastawkowa' in tresc and 'Wiek pacjenta ≥ 75 lat' in tresc and 'TAK – z numeru PESEL' in tresc and 'Warunek kwalifikacji: P1 i (P2 lub P3' in tresc
    assert '100% (pełnopłatne)' in pg.inner_text('.wynik-ankiety')
    pyt = pg.locator('details.ankieta-wsk[open] .pyt:has-text("niezastawkowa")').first
    pyt.locator('input[data-v=TAK]').click()
    w = pg.inner_text('.wynik-ankiety'); print('wynik:', w)
    assert '30%' in w and pg.locator('.wynik-ankiety.ok').count() == 1
    pg.screenshot(path='zrzut_ankieta_apiksaban.png', full_page=True)
    pg.locator('details.ankieta-wsk[open] .pyt:has-text("niezastawkowa")').first.locator('input[data-v=NIE]').click()
    assert '100%' in pg.inner_text('.wynik-ankiety') and pg.locator('.wynik-ankiety.uwaga').count() == 1
    pg.locator('details.ankieta-wsk[open] .pyt:has-text("niezastawkowa")').first.locator('input[data-v=TAK]').click()
    # tryb Wskazanie – rozwijane warunki przy wskazaniu
    pg.click('input[value=wskazanie][data-po=trybOdpl]')
    assert pg.locator('details.warunki-wsk').count() >= 1
    pg.locator('details.warunki-wsk summary').first.click()
    print('warunki (Wskazanie):', pg.locator('details.warunki-wsk').first.inner_text()[:300])
    # --- Forxiga, pacjent 42 lata: E11, reguła 1 ∧ 2 ∧ (3 ∨ 4 ∨ 5)
    T.pacjent(pg, '84060200000')
    pg.evaluate("resetFormularza(); idz('nowa')")
    T.wybierz_lek(pg, 'forxiga', 'Forxiga, 10 mg'); T.opcja_opakowania(pg, '30 tabl.')
    pg.click('input[value=automatyczne][data-po=trybOdpl]')
    pg.select_option('select[data-k$="odpl.icd"]', 'E11')
    assert pg.locator('select[data-k$="odpl.icd2"] option').count() == 11      # E11.0–E11.9 + podpowiedź
    pg.select_option('select[data-k$="odpl.icd2"]', 'E11.9')
    det = pg.locator('details.ankieta-wsk')
    print('wskazań dla E11:', det.count())
    d0 = det.filter(has_text='potwierdzona choroba sercowo-naczyniowa').first
    if not d0.get_attribute('open') is not None:
        d0.locator('summary').click()
    for frag in ['lek hipoglikemizujący', 'HbA1c', 'potwierdzona choroba sercowo-naczyniowa']:
        assert '30%' not in pg.inner_text('.wynik-ankiety') or frag == 'x'
        d0.locator('.pyt', has_text=frag).first.locator('input[data-v=TAK]').click()
    w = pg.inner_text('.wynik-ankiety'); print('Forxiga:', w)
    assert '30%' in w
    # dawkowanie i wystawienie → wydruk z „Podstawa wyliczenia refundacji recepty”
    pg.select_option('select[data-k=daneRef]', '123456')
    pg.click('button[data-a=ustaw][data-arg="30"][data-k$="okresy.0.dni"]')
    T.wpisz(pg, 'input[data-k$="okresy.0.dawka"]', '1')
    pg.select_option('select[data-k$="okresy.0.czest"]', 'Raz dziennie')
    pg.click('button[data-a=wystaw]'); pg.wait_for_selector('#widokLista:not(.ukryte)')
    html = pg.evaluate("wydrukHtml(pakietyPacjenta().slice(-1)[0])")
    assert 'Podstawa wyliczenia refundacji recepty' in html and 'Ankieta refundacyjna' in html, html[:300]
    # logika po audycie: trójwartościowa ocena formuł (≥3 z 5 jako alternatywa trójek, eGFR z nawiasami, negacja)
    wyn = pg.evaluate("""() => {
      const A = (l, q) => ({r: ['X'], c: [], a: [null, null, ''], q: q.map(i => [i, i, 'TAK', '']), g: {}, l: l});
      const t = (ank, o) => ocenAnkiete(ank, o, null);
      const trojki = 'P1 ∧ ((P2 ∧ P3 ∧ P4) ∨ (P2 ∧ P3 ∧ P5) ∨ (P2 ∧ P4 ∧ P5) ∨ (P3 ∧ P4 ∧ P5))';
      const a = A(trojki, ['P1','P2','P3','P4','P5']);
      const e = A('(P1 ∨ (P2 ∧ P3)) ∧ P4', ['P1','P2','P3','P4']);
      return [t(a, {P1:'TAK',P2:'TAK',P3:'TAK'}), t(a, {P1:'TAK',P2:'TAK',P3:'NIE',P4:'NIE'}), t(a, {P1:'TAK',P2:'TAK',P3:'TAK',P4:'TAK'}),
              t(e, {P1:'NIE',P2:'TAK',P3:'TAK',P4:'TAK'}), t(e, {P1:'NIE',P2:'NIE',P4:'TAK'}), t(e, {P1:'TAK'}),
              t(A('¬P1 ∧ P2', ['P1','P2']), {P1:'NIE',P2:'TAK'}), logikaSlownie('¬P1 ∧ (P2 ∨ P3)')];
    }""")
    print('logika:', wyn)
    assert wyn == [None, False, True, True, False, None, True, 'nie P1 i (P2 lub P3)'], wyn
    # ankieta oznaczona do weryfikacji po audycie pokazuje ostrzeżenie
    n_uw = pg.evaluate("Object.values(stan.ankiety.t).filter(a => a.u && a.u.length).length")
    n_p0 = pg.evaluate("Object.values(stan.ankiety.t).filter(a => a.u && a.u.length && a.u[0].indexOf('P0') === 0).length")
    print('ankiet z uwagami:', n_uw, 'P0:', n_p0); assert n_uw > 100 and n_p0 == 0
    # uwagi z ChPL (zdania niebędące wskazaniem) przypięte do wskazań produktu
    n_uw_chpl = pg.evaluate("""stan.leki.filter(p => p.op.some(o => o.r && o.r.poz && o.r.poz.some(z => z.w.some(w => w.uw && w.uw.length)))).length""")
    print('produktów z uwagami ChPL:', n_uw_chpl); assert n_uw_chpl > 20
    # tura 4 audytu: wiek z PESEL, DPP-4 tylko u dorosłych, rozdzielony deksametazon, pozostała jedna uwaga otwarta
    t4 = pg.evaluate("""() => {
      const T = stan.ankiety.t, z = s => Object.keys(T).find(k => k === s) || Object.keys(T).find(k => k.indexOf(s) === 0);
      const bactrim = T[z('Leczenie i profilaktyka (pierwotna i wtórna) zapalenia płuc wywołanego przez Pneumocystis jirovecii u dorosłych i młodzieży, w szczególności u osób z ciężkimi zaburzeniami odporności')];
      const dpp4 = T[z('W dwuskładnikowej terapii doustnej w skojarzeniu z metforminą w przypadku, gdy dieta i ćwiczenia fizyczne oraz stosowanie jedynie metforminy nie wystarczają do odpowiedniej kontroli glikemii')];
      const covid = T[z('Choroba wywołana przez koronawirusa 2019')];
      const kryp = T[z('Kryptokokoza u pacjentów bez')];
      return [bactrim.q[2][4], dpp4.a[0], covid.a[0], covid.r.indexOf('U07.1') >= 0, kryp.r.join(' '),
              !!z('Ciężkich chorób zakaźnych ze stanami toksycznymi'),
              Object.values(T).filter(a => a.u && a.u.some(u => u.indexOf('P1: Nawias o kontynuacji') === 0)).length];
    }""")
    print('tura 4:', t4)
    assert t4 == ['gt:12:l', 18, 12, True, 'B45', False, 1], t4
    bledy = [e for e in bledy if 'favicon' not in e and '404' not in e]
    print('BŁĘDY KONSOLI:', bledy)
    assert not bledy
    print('OK – ankieta refundacyjna')
    b.close()
