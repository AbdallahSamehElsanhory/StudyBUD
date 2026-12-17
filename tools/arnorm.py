import re
_TASH = re.compile('[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200f\u200e\u061c]')
def norm_map(s):
    out=[];idx=[]
    for i,ch in enumerate(s):
        if _TASH.match(ch): continue
        c={'أ':'ا','إ':'ا','آ':'ا','ٱ':'ا','ى':'ي','ة':'ه'}.get(ch,ch)
        if c in '"\'{}‏.،,:؛;()[]': continue
        if c.isspace():
            if out and out[-1]==' ': continue
            c=' '
        out.append(c); idx.append(i)
    return ''.join(out), idx
def norm(s): return norm_map(s)[0].strip()
def extract(src, start, end):
    """return original (diacritised) substring from start..end phrase (normalised matching) or None"""
    n,idx=norm_map(src); s=norm(start); e=norm(end)
    a=n.find(s)
    if a<0: return None
    b=n.find(e,a)
    if b<0: return None
    b_end=b+len(e)-1
    return re.sub(r'\s+',' ',src[idx[a]:idx[b_end]+1]).strip()
