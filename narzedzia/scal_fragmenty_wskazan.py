# Jednorazowa poprawka symulator_leki.json bez ponownej konwersji obwieszczenia: usuwa „x” i scala fragmenty
# wyliczeń (reguła scal_fragmenty z konwersja_symulator.py). Uruchamiać z katalogu repozytorium: --zapisz.
import json,sys,collections
sys.path.insert(0,'narzedzia')
import konwersja_symulator as K
d=json.load(open('symulator_leki.json',encoding='utf-8'))
zm=collections.Counter(); x=0
for p in d['produkty']:
    for o in p['op']:
        r=o.get('r')
        if not r: continue
        for z in r['poz']:
            przed=len(z['w'])
            w=[e for e in z['w'] if e['t'].strip().lower()!='x']; x+=przed-len(w)
            def pol(a,b):
                t=a['t']+'; '+b['t']; return {'t':t,'poza':a['poza'],'wiek':K.wiek(t),'icd':K.kody_icd(t)}
            nowe=[]
            for grupa in (False,True):
                nowe+=K.scal_fragmenty([e for e in w if e['poza']==grupa], tekst=lambda e:e['t'], polacz=pol)
            if len(nowe)!=len(w):
                for e in nowe:
                    if e not in w: zm[e['t'][:110]]+=1
            z['w']=nowe
print('usunięte x:',x)
for k,v in zm.most_common(): print(v,k)
if '--zapisz' in sys.argv:
    json.dump(d,open('symulator_leki.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
