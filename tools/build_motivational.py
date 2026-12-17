import json,re,os,sys
src=open(os.path.join(os.path.dirname(__file__),'motivational_src.txt'),encoding='utf8').read().strip().split('\n')
MAP={'رتّب':'رتّبي','قسّم':'قسّمي','اكتب':'اكتبي','حط':'حطي','شوف':'شوفي','ابحث':'ابحثي','ركّز':'ركّزي','نفّذ':'نفّذي','اضحك':'اضحكي','اسأل':'اسألي','اتعلّم':'اتعلّمي','اتحسّن':'اتحسّني','جرّب':'جرّبي','حبّ':'حبّي','اعمل':'اعملي','نظّم':'نظّمي','ذاكر':'ذاكري','اطلب':'اطلبي','اطمّن':'اطمّني','استمر':'استمري','استعن':'استعيني','مدّ':'مدّي','اتخيّل':'اتخيّلي','افتكر':'افتكري','كمّل':'كمّلي','قوم':'قومي','قول':'قولي','وقعت':'وقعتي','ماتخافش':'ماتخافيش','ماتقولش':'ماتقوليش','ماتسيبش':'ماتسيبيش','متنساش':'متنسيش','متحمّلش':'متحمّليش','متقولش':'متقوليش','متبصش':'متبصيش','متحاولش':'متحاوليش','متتأخرش':'متتأخريش','متستناش':'متستنّيش','بطل':'بطلة','متفكرش':'متفكريش','خلّي':'خلّي','اصبر':'اصبري','ابدأ':'ابدئي','خليك':'خليكي','اشتغل':'اشتغلي','اشرب':'اشربي','ارجع':'ارجعي','افتح':'افتحي','اقفل':'اقفلي','خد':'خدي','اقرا':'اقري','سيب':'سيبي','احترم':'احترمي','سامح':'سامحي','اهدى':'اهدي','افهم':'افهمي','راجع':'راجعي','اشكر':'اشكري','ابتسم':'ابتسمي','متنساش':'متنسيش'}
def autog(t):
    parts=re.split(r'(\{[^}]*\})',t)
    out=[]
    for part in parts:
        if part.startswith('{'): out.append(part); continue
        def rep(m):
            w=m.group(0)
            return '{%s/%s}'%(w,MAP[w]) if w in MAP else w
        out.append(re.sub(r'[\u0621-\u064A\u0651]+',rep,part))
    return ''.join(out)
ar=[];en=[];seen=set()
for i,l in enumerate(src,1):
    p=[x.strip() for x in l.split('|||')]
    assert len(p)==3,l
    a,e,t=p
    a=autog(a)
    if a in seen: continue
    seen.add(a)
    id=f'mot-{len(ar)+1:04d}'
    ar.append({'id':id,'tone':t,'text':a}); en.append({'id':id,'tone':t,'text':e})
out=os.path.join(os.path.dirname(__file__),'..','data')
json.dump({'items':ar},open(out+'/motivational-ar.json','w'),ensure_ascii=False,indent=1)
json.dump({'items':en},open(out+'/motivational-en.json','w'),ensure_ascii=False,indent=1)
from collections import Counter
print(len(ar),Counter(x['tone'] for x in ar))

un=[x['text'] for x in ar if '{' not in x['text']]
print('unmarked lines:',len(un))
open('/tmp/unmarked.txt','w',encoding='utf8').write('\n'.join(un))
