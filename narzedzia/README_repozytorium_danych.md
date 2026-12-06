# Symulator e-recepty – dane programu

Zaszyfrowane dane programu szkoleniowego „Symulator e-recepty”:

- baza leków (obwieszczenie MZ i Rejestr Produktów Leczniczych);
- fikcyjni pacjenci;
- słowniki;
- wskazania z ChPL;
- ankiety refundacyjne.

Pliki `.enc` odczyta tylko program z ważną licencją. Klucz każdego wydania danych podaje serwer licencji.
`manifest.json` zawiera oznaczenie wydania i listę plików.

Repozytorium jest nadpisywane przy każdej publikacji (workflow „Publikacja danych” w repozytorium programu), więc nie ma historii.

Program jest narzędziem szkoleniowym. Nie jest związany z Centrum e-Zdrowia ani z Ministerstwem Zdrowia.
