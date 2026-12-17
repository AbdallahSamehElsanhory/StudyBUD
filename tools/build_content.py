#!/usr/bin/env python3
"""Builds data/islamic-reminders-*.json and data/adhkar.json.
Arabic text is EXTRACTED from third-party digital editions (Quran: risan/quran-json v3.1.2;
Bukhari/Muslim: AhmedBaset/hadith-json). English text is an original paraphrase of the meaning.
Nothing here is typed from memory except the *selection* of references and short locator phrases,
and every locator must match the source or the build fails."""
import json,re,sys,os
sys.path.insert(0,os.path.dirname(__file__))
from arnorm import extract,norm
from islamic_spec import QURAN,HADITH,ADHKAR_H
SRC='/home/claude/src/'
Q=json.load(open(SRC+'risan_quran-json_v3.1.2_dist_quran.json'))
BD=json.load(open(SRC+'bukhari.json')); MD=json.load(open(SRC+'muslim.json'))
OUT=os.path.join(os.path.dirname(__file__),'..','data')
def clean(t):
    t=re.sub('[\u200f\u200e"]','',t); t=re.sub(r'\s*\.\s*(?=\s|$)','',t); t=re.sub(r'\s+',' ',t).strip(); return t
AR=lambda n:n
ar_items=[];en_items=[];adhkar=[];adhkar_en=[]
def qsrc(s,a,b):
    S=Q[s-1]; rng=f'{a}' if a==b else f'{a}–{b}'
    return ({'work':'القرآن الكريم','ref':f'سورة {S["name"]}، {"الآية" if a==b else "الآيات"} {rng}','surah':s,'ayah':rng},
            {'work':'The Holy Quran','ref':f'Surah {S["transliteration"]} {s}:{rng}'})
def qtext(s,a,b):
    S=Q[s-1]; v={x['id']:x['text'] for x in S['verses']}
    assert S['total_verses']==len(v)
    return ' '.join(v[i] for i in range(a,b+1))
def hsrc(book,n):
    D=BD if book=='B' else MD
    h=[x for x in D['hadiths'] if x['idInBook']==n][0]
    ch=[c for c in D['chapters'] if c['id']==h['chapterId']][0]
    w_ar,w_en=('صحيح البخاري','Sahih al-Bukhari') if book=='B' else ('صحيح مسلم','Sahih Muslim')
    return h,({'work':w_ar,'ref':f'{ch["arabic"]}، رقم {n} (ترقيم النسخة الرقمية)'},
              {'work':w_en,'ref':f'{ch["english"]}, no. {n} (digital-edition numbering)'})
cnt=0
def add(lst_ar,lst_en,typ,cat,tags,ar_text,en_text,sa,se,extra=None):
    global cnt; cnt+=1; i=f'isl-{cnt:04d}'
    d={'id':i,'type':typ,'category':cat,'tags':tags,'text':ar_text,'source':sa,
       'verification':'source-text-matched','needsHumanReview':True}
    if extra: d.update(extra)
    lst_ar.append(d); lst_en.append({'id':i,'text':en_text,'source':se,'englishIsParaphrase':True})
for s,a,b,cat,tags,en in QURAN:
    sa,se=qsrc(s,a,b); t=qtext(s,a,b)
    if cat=='adhkar': add(adhkar,adhkar_en,'quran','adhkar',tags,t,en,sa,se,{'period':tags})
    else: add(ar_items,en_items,'quran',cat,tags,t,en,sa,se)
for book,n,st,en_,cat,tags,en in HADITH:
    h,(sa,se)=hsrc(book,n); t=extract(h['arabic'],st,en_)
    if not t: sys.exit(f'FAILED extraction {book}{n}')
    add(ar_items,en_items,'hadith',cat,tags,clean(t),en,sa,se,{'grade':'Sahih (included in Sahih al-Bukhari / Sahih Muslim)'})
for book,n,st,en_,per,en in ADHKAR_H:
    h,(sa,se)=hsrc(book,n); t=extract(h['arabic'],st,en_)
    if not t: sys.exit(f'FAILED extraction {book}{n}')
    add(adhkar,adhkar_en,'hadith','adhkar',per,clean(t),en,sa,se,{'period':per,'grade':'Sahih (included in Sahih al-Bukhari / Sahih Muslim)'})
meta={'generatedBy':'tools/build_content.py','sources':{'quran':'risan/quran-json v3.1.2 (Uthmani text)','hadith':'AhmedBaset/hadith-json (Bukhari, Muslim)'},
 'note':'Arabic text extracted from digital editions; English is an original paraphrase of meaning, not an official translation. All items need human review. Scholar quotations (Imams, Ibn Taymiyyah, Ibn al-Qayyim) are intentionally excluded because none could be verified against a primary source in this build.'}
for name,a,e in (('islamic-reminders',ar_items,en_items),('adhkar',adhkar,adhkar_en)):
    json.dump({'meta':meta,'items':a},open(f'{OUT}/{name}-ar.json','w'),ensure_ascii=False,indent=1)
    json.dump({'meta':meta,'items':e},open(f'{OUT}/{name}-en.json','w'),ensure_ascii=False,indent=1)
print('reminders',len(ar_items),'adhkar',len(adhkar))
from collections import Counter; print(Counter(x['category'] for x in ar_items))
