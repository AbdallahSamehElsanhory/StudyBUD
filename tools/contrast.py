#!/usr/bin/env python3
"""WCAG contrast check for the design tokens used for text."""
import re,sys,os
css=open(os.path.join(os.path.dirname(__file__),'../css/variables.css')).read()+open(os.path.join(os.path.dirname(__file__),'../css/themes.css')).read()
def lum(h):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]; f=lambda c:c/12.92 if c<=.03928 else((c+.055)/1.055)**2.4
    return .2126*f(r)+.7152*f(g)+.0722*f(b)
def cr(a,b): x,y=sorted([lum(a),lum(b)],reverse=True); return (x+.05)/(y+.05)
def tokens(block): return dict(re.findall(r'--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})',block))
light=tokens(css.split(':root[data-theme="dark"]')[0]); dark=tokens(css.split(':root[data-theme="dark"]')[1].split('@media')[0])
bad=0
for name,tk in (('light',light),('dark',{**light,**dark})):
    for fg,bg in [('text','bg'),('text','surface'),('text-2','bg'),('text-2','surface'),('text-2','soft-blue'),('text-2','soft-lavender'),('text-2','soft-sage'),('accent-text','surface'),('accent-text','bg'),('accent-text','soft-blue'),('on-accent','accent'),('warn-text','warn-bg'),('danger','surface')]:
        r=cr(tk[fg],tk[bg]); flag='' if r>=4.5 else '  <-- below 4.5:1'; bad+=r<4.5; print(f'{name:5} {fg:12} on {bg:14} {r:5.2f}{flag}')
sys.exit(1 if bad else 0)
