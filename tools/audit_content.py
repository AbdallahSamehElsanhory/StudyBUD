#!/usr/bin/env python3
"""Phase-6 audit: re-verifies every shipped religious item against the source editions and checks schema + content rules."""
import json,sys,os,re
sys.path.insert(0,os.path.dirname(__file__))
from arnorm import norm
SRC=os.environ.get('SRC','/home/claude/src/'); D=os.path.join(os.path.dirname(__file__),'..','data')
Q=json.load(open(SRC+'risan_quran-json_v3.1.2_dist_quran.json')); B=json.load(open(SRC+'bukhari.json'))['hadiths']; M=json.load(open(SRC+'muslim.json'))['hadiths']
fails=[]; n=0
def load(name): return json.load(open(f'{D}/{name}'))['items']
for f in ('islamic-reminders','adhkar'):
    ar={x['id']:x for x in load(f+'-ar.json')}; en={x['id']:x for x in load(f+'-en.json')}
    assert set(ar)==set(en),f'{f}: ar/en id mismatch'
    for i,x in ar.items():
        n+=1
        for k in ('id','type','category','text','source','verification','needsHumanReview'):
            if k not in x: fails.append(f'{i}: missing {k}')
        if x['type'] not in('quran','hadith'): fails.append(f'{i}: unexpected type {x["type"]} (scholar quotes must be excluded unless verified)')
        if x['needsHumanReview'] is not True: fails.append(f'{i}: must be flagged for human review')
        if not en[i]['text'] or not en[i]['source']: fails.append(f'{i}: english text/source missing')
        src=x['source']
        if x['type']=='quran':
            s=x['source']['surah']; rng=str(x['source']['ayah']); a,b=(map(int,rng.split('–')) if '–' in rng else (int(rng),int(rng)))
            S=Q[s-1]; txt=' '.join(v['text'] for v in S['verses'] if a<=v['id']<=b)
            if txt!=x['text']: fails.append(f'{i}: Quran text differs from source {s}:{rng}')
        else:
            m=re.search(r'رقم (\d+)',src['ref']); num=int(m[1]); D_=B if src['work']=='صحيح البخاري' else M
            h=[y for y in D_ if y['idInBook']==num]
            if not h: fails.append(f'{i}: hadith number {num} not found'); continue
            if norm(x['text']) not in norm(h[0]['arabic']): fails.append(f'{i}: hadith text not found inside source hadith {num}')
        if len(x['text'])<8: fails.append(f'{i}: text too short')
print(f'audited {n} religious items')
mot=load('motivational-ar.json'); mote=load('motivational-en.json'); print('motivational',len(mot))
if len(mot)!=len(mote): fails.append('motivational ar/en count mismatch')
if len({x['text'] for x in mot})!=len(mot): fails.append('duplicate motivational text')
for x in mot:
    if x['text'].count('{')!=x['text'].count('}'): fails.append(x['id']+': unbalanced gender marker')
    if re.search(r'[\U0001F300-\U0001FAFF]',x['text']): fails.append(x['id']+': emoji in motivational text')
print('FAILURES:' if fails else 'AUDIT PASSED'); [print(' -',f) for f in fails]; sys.exit(1 if fails else 0)
