import json,sys
sys.path.insert(0,'.')
from arnorm import norm
B=json.load(open('/home/claude/src/bukhari.json'))['hadiths']
M=json.load(open('/home/claude/src/muslim.json'))['hadiths']
NB=[norm(h['arabic']) for h in B]; NM=[norm(h['arabic']) for h in M]
def find(p):
    p=norm(p)
    return [('B',B[i]['idInBook']) for i,t in enumerate(NB) if p in t], [('M',M[i]['idInBook'],M[i]['chapterId']) for i,t in enumerate(NM) if p in t]
if __name__=='__main__':
    for p in open(sys.argv[1],encoding='utf8').read().split('\n'):
        if p.strip():
            b,m=find(p); print(p[:40],'| B',[x[1] for x in b][:8],'| M',[(x[1]) for x in m][:8])
