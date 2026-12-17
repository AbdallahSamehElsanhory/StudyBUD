import sys; sys.path.insert(0,'.')
from find import *
for p in sys.argv[1:]:
    q=norm(p); print('##',p)
    for src,N,H in (('B',NB,B),('M',NM,M)):
        c=0
        for i,t in enumerate(N):
            k=t.find(q)
            if k>=0 and c<3:
                c+=1; print(src,H[i]['idInBook'],'ch',H[i]['chapterId'],'|',t[max(0,k-60):k+260].replace('\n',' '))
