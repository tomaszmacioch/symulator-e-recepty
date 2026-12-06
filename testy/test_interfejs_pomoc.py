# Funkcje pomocnicze wspólne dla testów interfejsu (wycięte z test_interfejs.py).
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


