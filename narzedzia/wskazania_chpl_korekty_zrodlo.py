# Źródło pliku narzedzia/wskazania_chpl_korekty.json (decyzje po audycie ankiet 06.12.2026). Uruchamiać z katalogu repozytorium.
import json
U='uwaga'
W={}   # id -> dict
def a(ids, akcja, **kw):
    for i in ids.split(): W[i]=dict(akcja=akcja, **kw)
D={}   # nr dokumentu -> dict
# --- zdania niebędące wskazaniem → uwagi produktu
a('''W382d9a8ce8 W49000ffb23 W28f0ededa7 Wd9d0654e1f W664bf8396e Wcbc1fc5dda Wbd7a53bc25 W16ffad4cbe W251c5b0d48
W9ee43c7817 W6ea0df8f75 Wa86e5e8ccf W3637bb04cd W3b12f90b42 W6e9d203107 Wbc87bedd75 W7cc5087c45 W3d6d90b959 W33294474e4
Wa2596696d9 W3beaa6619e W2d53ff952f W48a058b755 W6aedb62bf8 W744f0353de W99e37a5f62 W7242852acb W22ef201986
W62c98ec86b W484fe9f06f Wd3bb16599e W343ca71660 W449fa8fc16 W7478005ed2 W923908267e Wf5cffd1a02 W528e8faa39 W48eca6cc93
W1550bed77f W33c2f27950 W179112ccb9''', U, uzasadnienie='Zdanie nie jest wskazaniem (ostrzeżenie, zalecenie, populacja produktu) – uwaga przy wskazaniach produktu.')
# --- fragmenty rozdzielone przez podział wierszy → dopisanie do poprzedniego
a('W3ba7d2f15b Wfcce561560 W5fb5811b1d Wb647ad6d42', 'dolacz', uzasadnienie='Kontynuacja zdania przerwana przez złamanie wiersza w ChPL.')
a('W5164f24cdf', 'dolacz', lacznik='; ', uzasadnienie='Warunek rozpoczęcia (>48 h po zawale) należy do wskazania prewencji wtórnej.')
# --- rozdzielenie gałęzi
W['W7caf0b9f77']=dict(akcja='zastap', tekst=['Terapia zastępcza pierwotnej i wtórnej niewydolności kory nadnerczy w chorobie Addisona',
    'Leczenie zespołu nadnerczowo-płciowego z utratą soli'], uzasadnienie='Dwa niezależne wskazania w jednym zdaniu.')
W['W35ecd8df8e']=dict(akcja='zastap', tekst=['Reumatoidalne zapalenie stawów (jako leczenie wspomagające w stanach zaostrzenia)',
    'Młodzieńcze reumatoidalne zapalenie stawów (w przypadkach opornych na inne metody leczenia)'+' – jako leczenie wspomagające w stanach zaostrzenia'], uzasadnienie='Dwa wskazania; zastrzeżenie oporności dotyczy MIZS.')
W['W19367fa8fc']=dict(akcja='zastap', tekst=['Endometrioza: leczenie objawów związanych z endometriozą i (lub) zmniejszenie ognisk endometriozy',
    'UWAGA: Danazol może być stosowany w skojarzeniu z leczeniem operacyjnym, a także, jako jedyny lek, u pacjentek, u których inne leczenie jest nieskuteczne.'],
    uzasadnienie='Niejednoznaczny zakres warunku nieskuteczności – przeniesiony do uwag, bez automatycznej kwalifikacji.')
a('''Wcd81ee04c3 Wc069269b0f Wa4c7a68484 W48929b78aa Wec0dd6d297 W149ba04e0f W4e0c65b311 Wc290c90995 W9801ddbd5a W9b70340f4e
Wb13b27178b W194640cc08 W7467253429 W6ba67ac6d6 W96796fb238 Wd12a29e751 Wdf667c34db W5d7617fe15 Wc56a8d84ff Wef5f1b2723''', U,
  uzasadnienie='Zdanie nie jest wskazaniem (ostrzeżenie, zalecenie, populacja produktu) – uwaga przy wskazaniach produktu.')
a('Wd70794af63 W8cb0f1955c Wc41072318f W8b745b7b03', 'dolacz', uzasadnienie='Kontynuacja zdania przerwana przez złamanie wiersza w ChPL.')
W['W3ceb2ce204']=dict(akcja='zastap', tekst=['W leczeniu nadciśnienia tętniczego samoistnego i (lub) stabilnej choroby wieńcowej, jako leczenie zastępcze u pacjentów, u których objawy są kontrolowane podczas jednoczesnego podawania peryndoprylu i amlodypiny w takich samych dawkach'], uzasadnienie='Przywrócony urwany warunek (pełne zdanie z ChPL).')

# ================= tura 2: pozostałe dokumenty
a("""W84735af2f1 Web39b31052 Wa237650381 W40ae00f076 Wdbde904154 Wffd820d39c Wd7c056fb2b W7f8cad2aa1 W891ccfedb0
W6fb333c903 W9519c6eaf3 W7c79035f1f W236b0ce9dc W811c989bfb W6bdc52f8af W6ea82c77e3 We2fb772920 Wb4b3eb950e""", U,
  uzasadnienie='Zdanie nie jest wskazaniem (populacja produktu, definicja, ostrzeżenie) – uwaga przy wskazaniach produktu.')
W['W02ba4f38ed']=dict(akcja='uwaga', tekst='Pacjenci poddani opioidowej terapii podtrzymującej, to pacjenci otrzymujący co najmniej 60 mg morfiny w postaci doustnej na dobę, co najmniej 25 mikrogramów przezskórnego fentanylu na godzinę, co najmniej 30 mg oksykodonu na dobę, co najmniej 8 mg doustnego hydromorfonu na dobę, lub równoważną dawkę innego leku opioidowego przez tydzień lub dłużej', uzasadnienie='Definicja populacji – uwaga.')
a('W36cb8b666b W9a50021e20 W35d46083f7 W1df51ac7d5 Waf7878a498 W194f948e69 Wddf4a90c2d W9db5e7ef1a W5a2b35e8ba We2b0f7bdcf W9b7688d29c Wc3dfc36585 Wb64e868bdc W38eeaf2217', 'usun', uzasadnienie='Fragment scalony z poprzednim wskazaniem, nagłówek bez treści albo numer procedury.')
a('W6bc8eadc40', 'dolacz', uzasadnienie='Kontynuacja zdania przerwana przez złamanie wiersza w ChPL.')
P1='u dzieci w wieku powyżej 1 roku i o masie ciała ≥10 kg'; P4='u dzieci i młodzieży w wieku powyżej 4 lat'
a('W3477c87545 W31233b6b9e We37ba32d54 Wbf862ceca4 W93f67acecf W0597ee0deb', 'kontekst', tekst=P1, uzasadnienie='Nagłówek populacji pediatrycznej – dopisany do kolejnych wskazań.')
for i in ('W189df460f0','W794ff47a96'):
    W[i]=dict(akcja='zastap', tekst=['Leczenie zespołu Zollingera-Ellisona','KONTEKST: '+P1], uzasadnienie='Rozdzielenie wskazania i nagłówka populacji.')
W['Wb8575a1e63']=dict(akcja='zastap', tekst=['Objawowe leczenie zgagi i zarzucania kwaśnej treści żołądkowej w chorobie refluksowej przełyku','KONTEKST: '+P4], uzasadnienie='Rozdzielenie wskazania i nagłówka populacji.')
W['W03b23ce8ca']=dict(akcja='zastap', tekst=['Leczenie objawowe zgagi i zarzucania kwaśnej treści żołądkowej w chorobie refluksowej przełyku','KONTEKST: '+P4], uzasadnienie='Rozdzielenie wskazania i nagłówka populacji.')
for i in ('W2e55d132ba','We279d31e4d','W2c8b5f0735'):
    W[i]=dict(akcja='zastap', tekst=['KONTEKST: '+P4,'@'], uzasadnienie='Wskazanie z sekcji „dzieci i młodzież powyżej 4 lat” (nagłówek pominięty przy podziale).')
W['W578aba55b9']=dict(akcja='zastap', tekst=['KONTEKST: '+P4,'W skojarzeniu z antybiotykami w leczeniu owrzodzenia dwunastnicy wywołanego przez H. pylori'], uzasadnienie='Rozdzielenie nagłówka populacji.')
W['W9363dd9fb2']=dict(akcja='zastap', tekst=['Długotrwałe leczenie pacjentów po ustąpieniu refluksowego zapalenia przełyku','Objawowe leczenie choroby refluksowej przełyku','Leczenie zespołu Zollingera-Ellisona'], uzasadnienie='Sklejone wskazania.')
PPI=['Leczenie owrzodzenia dwunastnicy','Zapobieganie nawrotom owrzodzenia dwunastnicy','Leczenie owrzodzenia żołądka','Zapobieganie nawrotom owrzodzenia żołądka',
 'W skojarzeniu z odpowiednimi antybiotykami, terapia eradykacyjna Helicobacter pylori (H. pylori) w chorobie wrzodowej',
 'Leczenie owrzodzeń żołądka i dwunastnicy związanych z przyjmowaniem NLPZ (niesteroidowych leków przeciwzapalnych)',
 'Zapobieganie powstawaniu owrzodzeń żołądka i dwunastnicy związanych z przyjmowaniem NLPZ (niesteroidowych leków przeciwzapalnych) u pacjentów narażonych na ryzyko ich wystąpienia',
 'Leczenie refluksowego zapalenia przełyku','Długoterminowe leczenie podtrzymujące pacjentów po wygojeniu refluksowego zapalenia przełyku',
 'Leczenie objawowej choroby refluksowej przełyku','Leczenie zespołu Zollingera-Ellisona']
PPI_DZ=['Leczenie refluksowego zapalenia przełyku – '+P1,'Leczenie objawowe zgagi i zarzucania kwaśnej treści żołądkowej w chorobie refluksowej przełyku – '+P1,
 'W skojarzeniu z antybiotykami w leczeniu owrzodzenia dwunastnicy wywołanego przez H. pylori – '+P4]
for nr in ('8159','41844','8709'):
    D[nr]=dict(wskazania=PPI+PPI_DZ, uzasadnienie='Lista sklejona przez puste punktory – odtworzona z pkt 4.1.')
W['W7fd0b04d44']=dict(akcja='zastap', tekst=['Choroba wrzodowa żołądka lub dwunastnicy, również współistniejąca z zakażeniem Helicobacter pylori','Refluksowe zapalenie przełyku',
 'Objawowe leczenie choroby refluksowej przełyku (pieczenie w przełyku – zgaga)','Zespół Zollingera-Ellisona',
 'Profilaktyka zachłystowego zapalenia płuc przed znieczuleniem ogólnym u pacjentów, u których istnieje ryzyko aspiracji kwaśnej treści żołądkowej',
 'Objawy niestrawności związane z działaniem kwasu',
 'Leczenie i profilaktyka łagodnego wrzodu żołądka i wrzodu dwunastnicy oraz nadżerek spowodowanych stosowaniem niesteroidowych leków przeciwzapalnych (NLPZ) u pacjentów z uszkodzeniem błony śluzowej żołądka i dwunastnicy w wywiadzie, którzy wymagają leczenia NLPZ'],
 uzasadnienie='Wyliczenie wskazań rozdzielone przecinkami.')
W['W39ed0b6931']=dict(akcja='zastap', tekst=['Refluksowe zapalenie przełyku – u dorosłych i młodzieży w wieku 12 lat i powyżej'], uzasadnienie='Nagłówek populacji.')
W['W5ac6dd65d1']=dict(akcja='zastap', tekst=['KONTEKST: u dorosłych','Eradykacja Helicobacter pylori (H. pylori) w skojarzeniu z odpowiednimi antybiotykami u pacjentów z chorobą wrzodową wywołaną przez H. pylori',
 'Choroba wrzodowa żołądka i (lub) dwunastnicy','Zespół Zollingera-Ellisona oraz inne stany chorobowe związane z nadmiernym wydzielaniem kwasu solnego'], uzasadnienie='Sklejone wskazania.')
W['W79eeccaf70']=dict(akcja='zastap', tekst=['Leczenie przewlekłej skurczowej niewydolności serca (grupa III-IV NYHA) jako uzupełnienie standardowego leczenia',
 'Leczenie obrzęków spowodowanych zespołem nerczycowym, gdy inne sposoby leczenia obrzęków nie przyniosły skutku, w szczególności w przypadku podejrzenia hiperaldosteronizmu',
 'Leczenie puchliny brzusznej i obrzęków związanych z niewyrównaną marskością wątroby lub nadciśnieniem wrotnym i innymi chorobami wątroby, gdy inne sposoby leczenia obrzęków nie przyniosły skutku, w szczególności w przypadku podejrzenia hiperaldosteronizmu',
 'Leczenie nadciśnienia tętniczego jako lek dodatkowy u pacjentów niereagujących dostatecznie na inne leki przeciwnadciśnieniowe','Pierwotny hiperaldosteronizm'], uzasadnienie='Sklejone wskazania (puste punktory).')
W['W2cd660eae2']=dict(akcja='zastap', tekst=['Złożony produkt leczniczy Polsart Plus (zawierający telmisartan w dawce 80 mg i hydrochlorotiazyd w dawce 25 mg) jest wskazany do stosowania u osób dorosłych, u których ciśnienie tętnicze nie jest kontrolowane w wystarczający sposób produktem Polsart Plus, 80 mg + 12,5 mg (zawierającym telmisartan w dawce 80 mg i hydrochlorotiazyd w dawce 12,5 mg) lub u osób dorosłych, które wcześniej były ustabilizowane za pomocą telmisartanu i hydrochlorotiazydu podawanych osobno'], uzasadnienie='Przywrócone pełne zdanie.')
W['W76853a9c70']=dict(akcja='zastap', tekst=['Złożony produkt leczniczy Telmizek HCT (zawierający telmisartan w dawce 80 mg i hydrochlorotiazyd w dawce 25 mg) jest wskazany do stosowania u osób dorosłych, u których ciśnienie tętnicze nie jest kontrolowane w wystarczający sposób produktem Telmizek HCT 80 mg/12,5 mg (zawierającym telmisartan w dawce 80 mg i hydrochlorotiazyd w dawce 12,5 mg) lub u osób dorosłych, które wcześniej były ustabilizowane za pomocą telmisartanu i hydrochlorotiazydu podawanych osobno'], uzasadnienie='Przywrócone pełne zdanie.')
W['W0f1d9e07fb']=dict(akcja='zastap', tekst=['KONTEKST: u dorosłych','Leczenie wszystkich postaci hiperurykemii, których nie można kontrolować dietą, w tym hiperurykemia wtórna różnego pochodzenia i powikłania kliniczne stanów przebiegających z hiperurykemią, zwłaszcza jawna dna moczanowa, nefropatia moczanowa oraz w celu rozpuszczenia złogów i zapobiegania powstawaniu kamieni moczanowych',
 'Leczenie nawracającej kamicy nerkowej z kamieniami nerkowymi o mieszanym składzie wapniowo-szczawianowym, z towarzyszącą hiperurykemią, gdy leczenie płynami, dietą i innymi sposobami okazało się nieskuteczne'], uzasadnienie='Dwa wskazania i nagłówek populacji.')
W['Wbc55e31c7b']=dict(akcja='zastap', tekst=['KONTEKST: u dzieci i młodzieży','Wtórna hiperurykemia różnego pochodzenia'], uzasadnienie='Nagłówek populacji pediatrycznej (dotyczy też kolejnych pozycji).')
W['We9d30793ef']=dict(akcja='zastap', tekst=['Terapia substytucyjna nadciśnienia tętniczego lub nadciśnienia tętniczego ze współistniejącym przewlekłym zespołem wieńcowym u dorosłych pacjentów, u których odpowiednią kontrolę ciśnienia tętniczego zapewniały podawane jednocześnie ramipryl i bisoprolol w analogicznych dawkach: u pacjentów z jawną klinicznie chorobą sercowo-naczyniową na tle miażdżycowym (choroba wieńcowa lub udar mózgu, lub choroba naczyń obwodowych w wywiadzie) lub z cukrzycą i co najmniej jednym czynnikiem ryzyka sercowo-naczyniowego, i (lub) z przewlekłą niewydolnością serca ze zmniejszoną czynnością skurczową lewej komory (prewencja wtórna po ostrym zawale mięśnia sercowego: zmniejszanie śmiertelności w ostrej fazie zawału u pacjentów z klinicznymi objawami niewydolności serca przy rozpoczynaniu leczenia po upływie >48 godzin od ostrego zawału mięśnia sercowego)'], uzasadnienie='Pełne brzmienie pkt 4.1 Ladinorm: u dorosłych, warunek kontroli ciśnienia ramiprylem i bisoprololem, rozwinięcie prewencji po zawale (audyt tura 4).')
D['1455']=D['1456']=dict(wskazania=[
 'Zaostrzenie przewlekłej obturacyjnej choroby płuc wywołane przez bakterie Gram-ujemne (gdy użycie innych leków przeciwbakteryjnych powszechnie zalecanych do leczenia tych zakażeń uzna się za niewłaściwe)',
 'Zakażenia płucno-oskrzelowe w przebiegu mukowiscydozy lub rozstrzenie oskrzeli wywołane przez bakterie Gram-ujemne','Pozaszpitalne zapalenie płuc wywołane przez bakterie Gram-ujemne',
 'Przewlekłe ropne zapalenie ucha środkowego','Zaostrzenie przewlekłego zapalenia zatok, szczególnie spowodowane przez bakterie Gram-ujemne',
 'Niepowikłane ostre zapalenie pęcherza moczowego (gdy użycie innych leków przeciwbakteryjnych powszechnie zalecanych do leczenia tego zakażenia uzna się za niewłaściwe)',
 'Ostre odmiedniczkowe zapalenie nerek','Powikłane zakażenia układu moczowego','Bakteryjne zapalenie gruczołu krokowego',
 'Rzeżączkowe zapalenie cewki moczowej i zapalenie szyjki macicy wywołane przez wrażliwe szczepy Neisseria gonorrhoeae','Zapalenie jądra i najądrza, w tym wywołane przez wrażliwe szczepy Neisseria gonorrhoeae',
 'Zapalenie narządów miednicy mniejszej, w tym wywołane przez Neisseria gonorrhoeae','Zakażenia układu pokarmowego (np. biegunka podróżnych)','Zakażenia w obrębie jamy brzusznej',
 'Zakażenia skóry i tkanek miękkich wywołane przez bakterie Gram-ujemne','Złośliwe zapalenie ucha zewnętrznego','Zakażenia kości i stawów',
 'Zapobieganie inwazyjnym zakażeniom wywołanym przez Neisseria meningitidis','Płucna postać wąglika (zapobieganie zakażeniom po kontakcie z bakteriami i leczenie)',
 'Neutropenia z gorączką, która przypuszczalnie jest wywołana przez zakażenie bakteryjne',
 'Zakażenia płucno-oskrzelowe wywołane przez Pseudomonas aeruginosa u pacjentów z mukowiscydozą – u dzieci i młodzieży',
 'Powikłane zakażenia układu moczowego i ostre odmiedniczkowe zapalenie nerek – u dzieci i młodzieży',
 'Płucna postać wąglika (zapobieganie zakażeniom po kontakcie z bakteriami i leczenie) – u dzieci i młodzieży',
 'Ciężkie zakażenia u dzieci i młodzieży, jeżeli uzna się to za konieczne'],
 uwagi=['Przed rozpoczęciem terapii należy zwrócić szczególną uwagę na dostępne informacje dotyczące oporności na cyprofloksacynę.',
 'Jeżeli podejrzewa się lub rozpozna, że zakażenia układu płciowego są wywołane przez Neisseria gonorrhoeae, szczególnie istotne jest uzyskanie lokalnych danych o oporności na cyprofloksacynę i potwierdzenie wrażliwości w badaniach laboratoryjnych.',
 'Leczenie dzieci i młodzieży powinni zalecać wyłącznie lekarze, którzy mają doświadczenie w leczeniu mukowiscydozy i (lub) ciężkich zakażeń u dzieci i młodzieży.',
 'Należy uwzględnić oficjalne wytyczne dotyczące właściwego stosowania leków przeciwbakteryjnych.'], uzasadnienie='Lista sklejona przez puste punktory – odtworzona z pkt 4.1.')
SUN='w celu poprawy kontroli glikemii u dorosłych z cukrzycą typu 2 z glikemią niedostatecznie wyrównaną podczas stosowania maksymalnej tolerowanej dawki metforminy w monoterapii, lub u pacjentów już leczonych sytagliptyną w skojarzeniu z metforminą'
W['W64a2a1ff3e']=dict(akcja='zastap', tekst=['Jako uzupełnienie diety i ćwiczeń fizycznych '+SUN], uzasadnienie='Przywrócony urwany warunek.')
W['W7c2e7c2eac']=dict(akcja='zastap', tekst=['Oprócz diety i ćwiczeń fizycznych '+SUN], uzasadnienie='Przywrócony urwany warunek.')
W['W7069bc3a98']=dict(akcja='zastap', tekst=['Czynne uodpornienie osób dorosłych i dzieci od ukończenia 6. miesiąca życia w celu zapobiegania zachorowaniu na grypę'], uzasadnienie='Przywrócona granica wieku (6. miesiąc).')
W['W70d7e8d500']=dict(akcja='zastap', tekst=['Szczepienie kobiet w ciąży w celu biernego uodpornienia niemowląt od urodzenia do wieku poniżej 6 miesięcy'], uzasadnienie='Pacjentką (osobą szczepioną) jest kobieta w ciąży; chronione jest niemowlę.')
W['W509805ac54']=dict(akcja='zastap', tekst=['Hormonalna terapia zastępcza w leczeniu objawów niedoboru estrogenów takich jak zaburzenia naczynioruchowe (uderzenia gorąca), atrofia narządów moczowo-płciowych związanych z menopauzą u kobiet po histerektomii',
 'UWAGA: U kobiet z zachowaną macicą należy stosować dodatkowo progestagen w celu zapobiegania hiperplazji i raka endometrium.'], uzasadnienie='Zalecenie dla kobiet z macicą przeniesione do uwag.')
W['W4d06b6e5f9']=dict(akcja='zastap', tekst=['Leczenie przeciwbólowe po zabiegach chirurgicznych'], uzasadnienie='Przywrócony kontekst „przeciwbólowo”.')
W['W4db5f960da']=dict(akcja='zastap', tekst=['Leczenie przeciwbólowe w bolesnym miesiączkowaniu'], uzasadnienie='Przywrócony kontekst „przeciwbólowo”.')
W['W2260dbdfa3']=dict(akcja='zastap', tekst=['Leczenie objawowe zapalnych postaci chorób reumatycznych (np. reumatoidalne zapalenie stawów, zesztywniające zapalenie stawów kręgosłupa, choroby zwyrodnieniowe stawów)'], uzasadnienie='Przywrócony kontekst „leczenie objawowe”.')
W['Wccfc809cdf']=dict(akcja='zastap', tekst=['Leczenie objawowe reumatycznych i pourazowych stanów zapalnych ścięgien, więzadeł i tkanek miękkich okołostawowych'], uzasadnienie='Przywrócony kontekst „leczenie objawowe”.')
PEN=' o przebiegu lekkim do umiarkowanego, wywołane przez drobnoustroje wrażliwe na penicylinę: '
W['Waee0c305cb']=dict(akcja='zastap', tekst=['Zakażenia dróg oddechowych'+PEN+'bakteryjne zapalenie oskrzeli, bakteryjne zapalenie płuc, odoskrzelowe zapalenie płuc (jako kontynuacja leczenia produktami leczniczymi podawanymi parenteralnie)'], uzasadnienie='Przywrócony nagłówek (przebieg lekki do umiarkowanego, wrażliwość na penicylinę).')
W['W87f864a1ef']=dict(akcja='zastap', tekst=['Zakażenia dróg oddechowych'+PEN+'bakteryjne zapalenie oskrzeli, bakteryjne zapalenie płuc, odoskrzelowe zapalenie płuc (z wyjątkiem przypadków, w których penicylinę należy podawać parenteralnie, lub jako kontynuacja leczenia produktami leczniczymi podawanymi parenteralnie)'], uzasadnienie='Przywrócony nagłówek.')
W['W9234865093']=dict(akcja='zastap', tekst=['Zakażenia skóry i tkanek miękkich'+PEN+'róża, różyca, ropne zapalenie skóry (np. liszajec, czyraczność), ropnie, ropowica'], uzasadnienie='Przywrócony nagłówek.')
W['Wb8a007e54e']=dict(akcja='zastap', tekst=['Zapobieganie gorączce reumatycznej'], uzasadnienie='Porządek tekstu.')
W['W930ad34885']=dict(akcja='uwaga', tekst='W leczeniu ciężkiego zapalenia płuc, ropniaka opłucnej, posocznicy, zapalenia osierdzia, zapalenia wsierdzia, zapalenia opon mózgowo-rdzeniowych, zapalenia stawów i zapalenia szpiku penicylinę należy podawać parenteralnie w ostrej fazie zakażenia.', uzasadnienie='Zalecenie, nie wskazanie dla postaci doustnej.')
D['1469']=dict(wskazania=['Kamica dróg moczowych złożona z kwasu moczowego i moczanów','Dna moczanowa'], uwagi=['Citrolyt jest wskazany do stosowania u osób dorosłych i dzieci w wieku powyżej 12 lat.'], uzasadnienie='Brakujące wskazanie „Dna moczanowa”.')
AZ=['Ostre paciorkowcowe zapalenie migdałków i zapalenie gardła','Ostre bakteryjne zapalenie zatok','Ostre bakteryjne zapalenie ucha środkowego','Pozaszpitalne zapalenie płuc (PZP)',
 'Ostre bakteryjne zakażenia skóry i tkanek miękkich (ABSSSI)','Rumień wędrujący (wczesna miejscowa borelioza)']
W['W3ec0a6e759']=dict(akcja='zastap', tekst=['KONTEKST: u dzieci i młodzieży w wieku od 6 miesięcy o masie ciała poniżej 45 kg']+AZ[:5], uzasadnienie='Lista wskazań z nagłówkiem populacji.')
W['W6a55defe0e']=dict(akcja='zastap', tekst=['KONTEKST: ','Ostre zaostrzenie przewlekłego zapalenia oskrzeli u dorosłych',
 'UWAGA: U dorosłych i młodzieży o masie ciała co najmniej 45 kg niezdolnych do połykania stałych postaci farmaceutycznych zawiesina jest wskazana także we wskazaniach wymienionych dla dzieci.'], uzasadnienie='Wskazanie dla dorosłych; zakończenie nagłówka pediatrycznego.')
W['Wf9f5c09ce8']=dict(akcja='zastap', tekst=['KONTEKST: u dorosłych i młodzieży o masie ciała co najmniej 45 kg']+AZ+['Zapalenie cewki moczowej i szyjki macicy wywołane przez Chlamydia trachomatis',
 'Zapalenie cewki moczowej i szyjki macicy wywołane przez Neisseria gonorrhoeae, w skojarzeniu z innym odpowiednim lekiem przeciwbakteryjnym (np. ceftriaksonem)','KONTEKST: ',
 'Ostre zaostrzenie przewlekłego zapalenia oskrzeli u dorosłych'], uzasadnienie='Lista wskazań sklejona przez punktory (miękki dywiz).')
KRY=['Kryptokokoza u pacjentów bez osłabionej odporności i bez zajęcia ośrodkowego układu nerwowego',   # tura 4: bez nawiasu o zapaleniu opon (sprzeczny z „bez zajęcia OUN”)
 'Kryptokokoza (w tym kryptokokowe zapalenie opon mózgowo-rdzeniowych) u pacjentów z osłabioną odpornością lub z kryptokokozą ośrodkowego układu nerwowego, gdy leczenie pierwszego rzutu jest nieskuteczne']
for i in ('W595bf92533','W6f8a50f10b'):
    W[i]=dict(akcja='zastap', tekst=['Grzybice układowe: aspergiloza układowa i kandydoza układowa']+KRY, uzasadnienie='Warunek nieskuteczności I rzutu dotyczy kryptokokozy u pacjentów z osłabioną odpornością lub z zajęciem OUN (audyt).')
W['Wbf795c4d6a']=dict(akcja='zastap', tekst=KRY, uzasadnienie='Jw.')
W['W07a520e3a4']=dict(akcja='zastap', tekst=['Histoplazmoza','Blastomikoza','Sporotrychoza, w tym limfatyczno-skórna/skórna i pozaskórna','Parakokcydioidomikoza','Chromoblastomikoza (dawniej chromomikoza)'], uzasadnienie='Lista grzybic oddzielona od warunku dla kryptokokozy.')
W['Wc7add25b4b']=dict(akcja='zastap', tekst=['Histoplazmoza','Blastomikoza','Sporotrychoza','Parakokcydioidomikoza','Inne, rzadko występujące, układowe lub tropikalne zakażenia grzybicze'], uzasadnienie='Jw.')
W['W909e49baf8']=dict(akcja='zastap', tekst=['Zapobieganie chorobom układu sercowo-naczyniowego: zmniejszenie zachorowalności i umieralności z przyczyn sercowo-naczyniowych u pacjentów z jawną chorobą układu sercowo-naczyniowego pochodzenia miażdżycowego (z chorobą niedokrwienną serca lub udarem mózgu, lub z chorobą naczyń obwodowych w wywiadzie) lub cukrzycą i co najmniej jednym czynnikiem ryzyka dla choroby sercowo-naczyniowej'], uzasadnienie='Zdanie rozbite przez numer procedury w tekście ChPL.')
W['W6b4bfbdcff']=dict(akcja='zastap', tekst=['Początkowe stadium cukrzycowej nefropatii kłębuszkowej stwierdzone na podstawie obecności mikroalbuminurii',
 'Jawna cukrzycowa nefropatia kłębuszkowa stwierdzona na podstawie białkomoczu u pacjentów z co najmniej jednym czynnikiem ryzyka dla choroby sercowo-naczyniowej',
 'Jawna niecukrzycowa nefropatia kłębuszkowa, w której białkomocz wynosi co najmniej 3 g/dobę'], uzasadnienie='Trzy wskazania nerkowe sklejone punktorami „o”.')
W['W2f7ca4df34']=dict(akcja='zastap', tekst=['Prewencja wtórna po ostrym zawale mięśnia sercowego: zmniejszenie umieralności u pacjentów z klinicznymi objawami niewydolności serca po ostrej fazie zawału mięśnia sercowego (leczenie włączane po upływie 48 godzin od ostrej fazy zawału)'], uzasadnienie='Usunięty śmieć „o”, warunek czasu w treści.')
for i in ('Wfc9519ad84','W815c5f4a9a'):
    W[i]=dict(akcja='zastap', tekst=['Leczenie objawowe choroby refluksowej przełyku (GERD)'], uzasadnienie='Doklejony nagłówek kolejnej grupy wskazań.')
W['W4c605fac7f']=dict(akcja='zastap', tekst=['Leczenie wrzodów żołądka związanych z leczeniem niesteroidowymi lekami przeciwzapalnymi u pacjentów, u których konieczne jest długotrwałe leczenie NLPZ'], uzasadnienie='Nagłówek populacji doklejony do wskazania.')
W['W876bd93971']=dict(akcja='zastap', tekst=['W monoterapii u dorosłych z cukrzycą typu 2 nieodpowiednio kontrolowanych wyłącznie dietą i ćwiczeniami fizycznymi, u których stosowanie metforminy jest niewłaściwe z powodu przeciwwskazań lub nietolerancji'], uzasadnienie='Nagłówek i populacja monoterapii scalone.')
DWU='W dwuskładnikowej terapii doustnej w skojarzeniu z '; TRZY='W trójskładnikowej terapii doustnej w skojarzeniu z '
a('W1594a82dc5 Wa8c9b1eac9 W464c56bb3b Wef9d08cd42 Weecdc56dcb', 'prefiks', tekst=DWU, uzasadnienie='Przywrócony początek zdania (terapia dwuskładnikowa).')
a('W08fce31f42 Wc35b6b59d7 Wfc8cea6534 Wf2570d2f34', 'prefiks', tekst=TRZY, uzasadnienie='Przywrócony początek zdania (terapia trójskładnikowa).')
SU='pochodną sulfonylomocznika w przypadku, gdy dieta i ćwiczenia fizyczne oraz stosowanie jedynie maksymalnej tolerowanej dawki pochodnej sulfonylomocznika nie '
W['Weafc1c85b6']=dict(akcja='zastap', tekst=[DWU+SU+'wystarczają do odpowiedniej kontroli glikemii oraz w przypadku, gdy stosowanie metforminy jest niewłaściwe z powodu przeciwwskazań lub nietolerancji'], uzasadnienie='Scalenie urwanego zdania.')
W['W280469b469']=dict(akcja='zastap', tekst=[DWU+SU+'zapewniają odpowiedniej kontroli glikemii oraz w przypadku, gdy stosowanie metforminy jest niewłaściwe z powodu przeciwwskazań lub nietolerancji'], uzasadnienie='Scalenie urwanego zdania.')
W['W0bc0dde1ef']=dict(akcja='zastap', tekst=['Zakażenia górnych dróg oddechowych (np. zapalenie gardła wywołane przez paciorkowce, zapalenie zatok)','Zakażenia dolnych dróg oddechowych (np. zapalenie oskrzeli, zapalenie płuc)'], uzasadnienie='Sklejone wskazania.')
W['W4ff425d671']=dict(akcja='zastap', tekst=['Ostre zapalenie ucha środkowego','Zakażenia skóry i tkanek miękkich (np. liszajec zakaźny, zapalenie mieszków włosowych, zapalenie tkanki łącznej, ropnie)',
 'Rozsiane lub zlokalizowane zakażenia Mycobacterium avium lub Mycobacterium intracellulare'], uzasadnienie='Sklejone wskazania i resztka odsyłacza.')
W['We97c8bc54d']=dict(akcja='zastap', tekst=['Zlokalizowane zakażenia Mycobacterium chelonae, Mycobacterium fortuitum lub Mycobacterium kansasii',
 'Zapobieganie rozsianym zakażeniom wywołanym przez kompleks Mycobacterium avium (MAC) u pacjentów zakażonych HIV (liczba limfocytów CD4 ≤100/mm3)'], uzasadnienie='Sklejone wskazania.')
W['Wa6fa8294d8']=dict(akcja='zastap', tekst=['Zakażenie dróg oddechowych – zaostrzenie przewlekłego zapalenia oskrzeli'], uzasadnienie='Usunięty wstęp „Wskazania do stosowania”.')
W['W9c23ef61bb']=dict(akcja='zastap', tekst=['Zakażenie dróg oddechowych – zaostrzenie przewlekłego zapalenia oskrzeli','Zapalenie ucha środkowego'], uzasadnienie='Sklejone wskazania.')
W['W1245723ca4']=dict(akcja='zastap', tekst=['Niedobór kwasu foliowego u pacjentów leczonych dializą','Niedobór kwasu foliowego u pacjentów przyjmujących niektóre leki (barbiturany, prymidon, cyklosporyna, sulfasalazyna, trimetoprym)'], uzasadnienie='Dwie niezależne gałęzie; przywrócony kontekst niedoboru kwasu foliowego.')
W['W129ed1e277']=dict(akcja='zastap', tekst=['Niedobór kwasu foliowego u kobiet stosujących doustne środki antykoncepcyjne'], uzasadnienie='Przywrócony kontekst niedoboru kwasu foliowego.')
W['Wb23fb034cf']=dict(akcja='zastap', tekst=['Akromegalia – jako lek wspomagający lub w specjalnych przypadkach jako lek alternatywny dla zabiegu chirurgicznego lub radioterapii'], uzasadnienie='Przywrócony nagłówek choroby.')
W['W4e5cfaab8f']=dict(akcja='zastap', tekst=['Gruczolaki przysadki wydzielające prolaktynę – przed operacjami podejmowanymi w celu zmniejszenia wielkości guza i ułatwienia usunięcia guza'], uzasadnienie='Przywrócony nagłówek choroby.')
W['Wd89c8631e5']=dict(akcja='zastap', tekst=['Gruczolaki przysadki wydzielające prolaktynę – po operacji, jeżeli poziom prolaktyny jest nadal podwyższony'], uzasadnienie='Przywrócony nagłówek choroby.')
W['We920800e6c']=dict(akcja='zastap', tekst=['Zapalenie stawów w sarkoidozie (SD: b początkowa)','Zapalenie serca w gorączce reumatycznej, w ciężkich przypadkach powyżej 2-3 miesięcy (SD: a)',
 'Młodzieńcze idiopatyczne zapalenie stawów z ciężką progresją ogólnoustrojową (choroba Stilla) lub z zapaleniem tęczówki i ciała rzęskowego, gdy leczenie miejscowe jest nieskuteczne (SD: a)'], uzasadnienie='Sklejone wskazania.')


ZAO=' – w okresach zaostrzenia (długotrwałe leczenie jest niewskazane)'; ALG=' – o ciężkim przebiegu, oporne na inne metody leczenia'
KOL=' – w okresach zaostrzenia lub w niektórych przypadkach jako leczenie podtrzymujące'; REU=' – jako leczenie wspomagające w stanach zaostrzenia'
NOW=' – z równoczesnym leczeniem przeciwnowotworowym lub paliatywnym'
D['2201']=dict(wskazania=[
 'Niewydolność kory nadnerczy pierwotna (choroba Addisona) i wtórna (lekami z wyboru są hydrokortyzon i kortyzon, syntetyczne analogi mogą być stosowane z mineralokortykoidami)',
 'Zespół nadnerczowo-płciowy (wrodzony, hiperplazja nadnerczy)','Ostra niewydolność kory nadnerczy','Nieropne zapalenie tarczycy','Hiperkalcemia związana z chorobą nowotworową',
 'Choroba posurowicza'+ALG,'Reakcje nadwrażliwości na leki'+ALG,'Całoroczny lub sezonowy alergiczny nieżyt nosa'+ALG,
 'Ostre gośćcowe zapalenie mięśnia sercowego'+KOL,'Toczeń rumieniowaty układowy'+KOL,
 'Złuszczające zapalenie skóry','Opryszczkowe pęcherzowe zapalenie skóry','Ciężkie łojotokowe zapalenie skóry','Ciężkie zapalne choroby skóry',
 'Ciężki rumień wielopostaciowy (zespół Stevensa-Johnsona)','Kontaktowe zapalenie skóry','Atopowe zapalenie skóry','Ziarniniak grzybiasty','Pęcherzyca','Ciężka łuszczyca',
 'Wrzodziejące zapalenie okrężnicy'+ZAO,'Choroba Crohna-Leśniowskiego'+ZAO,
 'Niedokrwistość hemolityczna nabyta (autoimmunologiczna)','Niedokrwistość aplastyczna wrodzona','Niedokrwistość wskutek wybiórczej hipoplazji układu czerwonokrwinkowego',
 'Małopłytkowość wtórna u dorosłych','Idiopatyczna plamica małopłytkowa (choroba Werlhofa) u dorosłych',
 'Białaczki i chłoniaki u dorosłych'+NOW,'Białaczka ostra lub przewlekła'+NOW,
 'Zespół nerczycowy: wywołanie diurezy lub uzyskanie remisji białkomoczu w zespole nerczycowym idiopatycznym bez mocznicy lub poprawa czynności nerek u chorych z toczniem rumieniowatym',
 'Stwardnienie rozsiane w okresach zaostrzenia',
 'Zapalenie tęczówki','Zapalenie tęczówki i ciała rzęskowego','Zapalenie naczyniówki i siatkówki','Rozlane zapalenie błony naczyniowej tylnego odcinka oka','Zapalenie nerwu wzrokowego',
 'Współczulne zapalenie naczyniówki','Zapalenie przedniego odcinka oka','Alergiczne zapalenie spojówek','Zapalenie rogówki (nie związane z zakażeniem wirusem opryszczki lub zakażeniem grzybiczym)',
 'Alergiczne owrzodzenie brzeżne rogówki',
 'Beryloza','Zespół Löfflera nie poddający się leczeniu innymi środkami','Zachłystowe zapalenie płuc','Objawowa sarkoidoza','Astma oskrzelowa',
 'Piorunująca lub rozsiana gruźlica płuc (z jednoczesnym leczeniem przeciwprątkowym)',
 'Zesztywniające zapalenie stawów kręgosłupa'+REU,'Łuszczycowe zapalenie stawów'+REU,'Reumatoidalne zapalenie stawów'+REU,
 'Młodzieńcze reumatoidalne zapalenie stawów (w przypadkach opornych na inne metody leczenia)'+REU,
 'Ostre dnawe zapalenie stawów','Pourazowe zapalenie kości i stawów','Zapalenie błony maziowej u pacjentów z zapaleniem kości i stawów','Ostre i podostre zapalenie kaletki maziowej',
 'Gruźlicze zapalenie opon mózgowo-rdzeniowych z blokiem podpajęczynówkowym (jednocześnie z leczeniem przeciwprątkowym)','Włośnica z zajęciem mięśnia sercowego lub układu nerwowego'],
 uwagi=['Zespół nadnerczowo-płciowy: leczenie stosuje się w celu zahamowania wirylizacji spowodowanej nadmiernym wytwarzaniem androgenów w nadnerczach; zaleca się podawanie sodu, u niektórych pacjentów może być konieczne także podawanie mineralokortykoidów.',
 'W idiopatycznym zespole nerczycowym długotrwałe leczenie może być konieczne w celu zapobieżenia częstym nawrotom.'],
 uzasadnienie='Nagłówki grup doklejone do wskazań – lista odtworzona z pkt 4.1; warunki grup dopisane do wskazań.')
KR=' – leczenie wspomagające do krótkotrwałego stosowania w czasie zaostrzenia lub pogorszenia stanu zdrowia'
UK=' – w okresie zaostrzenia lub jako leczenie podtrzymujące'; AL=' – ciężkie lub uniemożliwiające normalne funkcjonowanie, gdy tradycyjne metody leczenia są nieskuteczne'
GI=' – wspomagająco w ostrej fazie (leczenie układowe)'; PAL=' – leczenie paliatywne'
D['19260']=dict(wskazania=[
 'Pierwotna lub wtórna niedoczynność kory nadnerczy (hydrokortyzon lub kortyzon są lekami z wyboru; w razie konieczności syntetyczne analogi mogą być stosowane jednocześnie z mineralokortykosteroidami; u niemowląt i dzieci uzupełniające podawanie mineralokortykosteroidów jest szczególnie istotne)',
 'Ostra niedoczynność kory nadnerczy (hydrokortyzon lub kortyzon są lekami z wyboru; leczenie uzupełniające mineralokortykosteroidami może być konieczne, szczególnie w przypadku stosowania syntetycznych analogów)',
 'Wrodzony przerost nadnerczy','Hiperkalcemia w przebiegu choroby nowotworowej','Nieropne zapalenie tarczycy',
 'Pourazowa choroba zwyrodnieniowa stawów'+KR,'Zapalenie nadkłykcia'+KR,'Zapalenie błony maziowej w przebiegu choroby zwyrodnieniowej stawów'+KR,
 'Ostre nieswoiste zapalenie pochewki ścięgna'+KR,
 'Reumatoidalne zapalenie stawów, w tym młodzieńcze reumatoidalne zapalenie stawów (w niektórych przypadkach może być wymagane podawanie małych dawek jako leczenie podtrzymujące)'+KR,
 'Łuszczycowe zapalenie stawów'+KR,'Ostre dnawe zapalenie stawów'+KR,'Zesztywniające zapalenie stawów kręgosłupa'+KR,'Ostre i podostre zapalenie kaletki maziowej'+KR,
 'Toczeń rumieniowaty układowy'+UK,'Układowe zapalenie wielomięśniowe i zapalenie skórno-mięśniowe'+UK,'Ostre reumatyczne zapalenie mięśnia sercowego'+UK,
 'Pęcherzyca','Pęcherzowe opryszczkowate zapalenie skóry','Ciężka odmiana rumienia wielopostaciowego (zespół Stevensa-Johnsona)','Ciężka postać łojotokowego zapalenia skóry',
 'Złuszczające zapalenie skóry','Ziarniniak grzybiasty','Ciężka postać łuszczycy',
 'Astma oskrzelowa'+AL,'Reakcja nadwrażliwości na leki'+AL,'Wyprysk kontaktowy (kontaktowe zapalenie skóry)'+AL,'Reakcje pokrzywkowe po transfuzji'+AL,
 'Atopowe zapalenie skóry'+AL,'Ostry nietowarzyszący infekcji obrzęk krtani (lekiem pierwszego wyboru jest adrenalina)'+AL,'Choroba posurowicza'+AL,
 'Półpasiec oczny','Reakcja nadwrażliwości na leki obejmująca oko i jego przydatki','Zapalenie tęczówki, zapalenie tęczówki i ciała rzęskowego','Zapalenie w obrębie przedniego odcinka oka',
 'Zapalenie naczyniówki i siatkówki','Alergiczne zapalenie spojówek','Rozlane zapalenie błony naczyniowej tylnego odcinka oka','Alergiczne brzeżne owrzodzenia rogówki',
 'Zapalenie nerwu wzrokowego','Zapalenie rogówki',
 'Wrzodziejące zapalenie jelita grubego'+GI,'Choroba Leśniowskiego-Crohna'+GI,
 'Piorunująca lub rozsiana gruźlica płuc, jednocześnie z odpowiednim chemioterapeutycznym leczeniem przeciwgruźliczym','Objawowa sarkoidoza płuc','Beryloza (pylica berylowa)',
 'Zespół Loefflera niepoddający się leczeniu innymi produktami leczniczymi','Zachłystowe zapalenie płuc',
 'Wtórna małopłytkowość u osób dorosłych','Niedobór erytroblastów w szpiku (erytroblastopenia)','Nabyta (autoimmunologiczna) niedokrwistość hemolityczna','Wrodzona niedokrwistość hipoplastyczna',
 'Białaczki i chłoniaki u osób dorosłych'+PAL,'Ostra białaczka u dzieci'+PAL,
 'Zespół nerczycowy bez mocznicy, idiopatyczny lub w przebiegu tocznia rumieniowatego – w celu wywołania diurezy albo remisji białkomoczu',
 'Gruźlicze zapalenie opon mózgowo-rdzeniowych przy obecności bloku podpajęczynówkowego lub w sytuacji zagrożenia blokiem podpajęczynówkowym z odpowiednim leczeniem przeciwgruźliczym',
 'Włośnica z zajęciem układu nerwowego lub mięśnia sercowego'],
 uwagi=['Glikokortykosteroidy powinny być stosowane jedynie w leczeniu objawowym, oprócz przypadków zaburzeń endokrynologicznych, kiedy są stosowane w leczeniu substytucyjnym.',
 'Podanie domięśniowe stosuje się, gdy leczenie doustne nie może być zastosowane. Wskazania do podania dostawowego i do kaletki – patrz pełna ChPL.'],
 uzasadnienie='Lista sklejona przez punktory „−” – odtworzona z pkt 4.1 (część A, podanie domięśniowe).')

W['Wbbc0ce2aad']=dict(akcja='zastap', tekst=['Zakażenia narządów płciowych: grzybica pochwy i sromu'], uzasadnienie='Usunięte punktory „o”.')
W['Wcab93455fd']=dict(akcja='zastap', tekst=['Zakażenia skóry, błony śluzowej lub oczu: grzybica skóry, łupież pstry, kandydoza jamy ustnej, grzybicze zakażenie rogówki'], uzasadnienie='Usunięte punktory „o”.')
# --- przyjęte bez zmiany treści (uwaga audytu rozwiązana w ankiecie ręcznej)
a('W48f239875c W93df12dcaa W11c999b3c1 W62b56c4b30 W6bfaf45ff0 W8d454482e5', 'zostaw', uzasadnienie='Treść wskazania poprawna; ankieta poprawiona ręcznie.')

# ================= tura 4 audytu ankiet (06.12.2026) – naprawy źródeł z uwag otwartych
W['W464c56bb3b']=dict(akcja='zastap', tekst=[DWU+'agonistą receptora aktywowanego przez proliferatory peroksysomów typu gamma (PPARγ) (tj. tiazolidynedionem), jeśli zastosowanie agonisty receptora PPARγ jest wskazane i kiedy stosowanie diety i ćwiczeń fizycznych w połączeniu z agonistą receptora PPARγ w monoterapii nie zapewnia odpowiedniej kontroli glikemii'],
    uzasadnienie='Usunięty doklejony początek następnej pozycji („w trójskładnikowej terapii doustnej w skojarzeniu z”).')
W['W972c37228e']=dict(akcja='zastap', tekst=['Zapobieganie zakażeniom grzybiczym u pacjentów dorosłych z przedłużającą się neutropenią (np. u pacjentów z nowotworami krwi, otrzymujących chemioterapię lub u pacjentów po przeszczepieniu krwiotwórczych komórek macierzystych)'],
    uzasadnienie='Przywrócony nagłówek „U pacjentów dorosłych w zapobieganiu następującym zakażeniom”.')
W['W31adac537b']=dict(akcja='zastap', tekst=['Ciężkie choroby zakaźne ze stanami toksycznymi (np. gruźlica, dur brzuszny) – wyłącznie w połączeniu z terapią przeciwinfekcyjną',
    'Leczenie paliatywne nowotworów złośliwych',
    'Choroba wywołana przez koronawirusa 2019 (COVID-19) u pacjentów dorosłych i młodzieży (w wieku 12 lat i starszych, o masie ciała wynoszącej co najmniej 40 kg), wymagających tlenoterapii'],
    uzasadnienie='Trzy wskazania sklejone w jednym zdaniu (audyt tura 4).')
W['W258340cd95']=dict(akcja='zastap', tekst=['Choroby o podłożu autoimmunologicznym (toczeń rumieniowaty układowy, ciężkie reumatoidalne zapalenie stawów, zapalenie skórno-mięśniowe, zapalenie wielomięśniowe, guzkowe zapalenie okołotętnicze, pęcherzyca zwyczajna, piodermia zgorzelinowa, autoimmunologiczna niedokrwistość hemolityczna, przewlekła oporna plamica małopłytkowa, autoimmunologiczne przewlekłe zapalenie wątroby), gdy choroby te są oporne na kortykosteroidy, kortykosteroidy są przeciwwskazane lub konieczne byłoby leczenie kortykosteroidami w dawkach powodujących ciężkie działania niepożądane'],
    uzasadnienie='Odtworzone wskazanie nadrzędne z pkt 4.1 (lista chorób i warunki a–c).')
a('Wc1581f0c7f', 'usun', uzasadnienie='Warunki b–c włączone do wskazania nadrzędnego.')
a('Wfc8ffebd98', U, uzasadnienie='Opis produktu, nie wskazanie.')
json.dump({'meta':{'opis':'Korekty podziału ChPL pkt 4.1 po audycie ankiet (06.12.2026)'},'wskazania':W,'dokumenty':D},
          open('narzedzia/wskazania_chpl_korekty.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
print(len(W),'wskazań,',len(D),'dokumentów')
