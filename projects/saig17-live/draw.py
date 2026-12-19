"""Generate the menu's original vector illustrations."""
from pathlib import Path
from random import Random
import math

out=Path(__file__).parent/'public'
for kind in ['roe','tomato','beef','onion','egg','green','drink','plain','side','cup']:
    r=Random(kind)
    svg=['<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="rim" x2="0.7" y2="1"><stop stop-color="#fffefa"/><stop offset="1" stop-color="#eedabc"/></linearGradient><clipPath id="food"><circle cx="100" cy="100" r="75"/></clipPath></defs>']
    def add(s):svg.append(s)
    def circle(x,y,d,c):
        add(f'<circle cx="{x}" cy="{y}" r="{d}" fill="{c}"/>')
    def rect(x,y,w,h,angle,color,rad=2):
        add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rad}" transform="rotate({angle} {x} {y})" fill="{color}"/>')
    def egg(x,y,a):
        add(f'<g transform="translate({x} {y}) rotate({a})"><ellipse rx="26" ry="35" fill="#8d4623"/><ellipse ry="32" rx="24" fill="#ffebbe" cy="-3"/><circle cy="2" r="17" fill="#efa326"/><circle cy="1" r="14" fill="#ffbd27"/><path d="M-12 1Q-11 -9 -3 -10" stroke="#ffe295" stroke-width="4" fill="none"/></g>')
    if kind in ['drink','cup']:
        add('<ellipse cx="103" cy="172" rx="54" ry="12" fill="#623923" opacity=".2"/><path d="M50 48L61 163Q100 184 139 163L150 48Z" fill="#ffedc8" stroke="#824026" stroke-width="4"/><path d="M56 65L66 159Q100 174 134 159L144 65Z" fill="#802620"/><ellipse cx="100" cy="52" rx="50" ry="19" fill="#d6894d" stroke="#834624" stroke-width="3"/><ellipse cx="100" cy="55" rx="44" ry="14" fill="#602221"/><path d="M65 77L71 143" stroke="#ff9b68" stroke-width="6" stroke-linecap="round"/><path d="M108 54L140 8" stroke="#345b4a" stroke-width="8"/>')
        for _ in range(23):rect(r.randint(69,127),r.randint(47,58),6,4,r.randint(0,360),'#ffce52')
        circle(102,114,26,'#ffdfa3')
        add('<path d="M85 124Q90 97 118 99Q115 122 85 124" fill="#527444"/><path d="M88 123L109 106" stroke="#fde9bf" stroke-width="3"/>')
    else:
        circle(102,105,92,'#ac806157')
        circle(100,100,92,'#244d43')
        circle(100,100,90,'url(#rim)')
        circle(100,100,85,'#316056')
        circle(100,100,82,'#fff7dd')
        circle(100,100,77,'#cfac7a')
        circle(100,100,75,{'beef':'#a63712','tomato':'#e78332','green':'#eedeb9','egg':'#cb874a','side':'#e5cea8'}.get(kind,'#bf6c22'))
        add('<g clip-path="url(#food)">')
        if kind not in ['green','egg','side']:
            for i in range(32):
                y=i*6+10
                a,b=r.randint(-27,27),r.randint(-27,27)
                d=f'M-5 {y} C40 {y+a} 61 {y+b} 96 {y} S156 {y-a} 205 {y+5}'
                for color,w in [('#ab551a',8),('#ffcb64',6),('#ffea9f',2)]:
                    add(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w}" transform="rotate(-34 100 100)"/>')
        if kind in ['roe','onion','beef','tomato','plain']:
            for _ in range(100):
                x,y=int(r.gauss(96,23)),int(r.gauss(98,18))
                circle(x,y,r.randint(6,13),r.choice(['#6a3019','#7e3513','#993c18','#b15821']))
            for _ in range(58):
                rect(r.randint(58,129),r.randint(70,124),r.randint(4,10),6,r.randint(0,360),r.choice(['#ce7435','#72351b','#562617']))
        if kind in ['green','side']:
            for _ in range(36):
                a=r.randint(-180,180)
                x,y=r.randint(50,148),r.randint(44,153)
                rect(x,y,36,17,a,'#1b633d',5)
                rect(x,y,32,12,a,'#85b54f',4)
                rect(x,y,28,7,a,'#c9dc7a',3)
        if kind=='egg':
            egg(73,104,24);egg(130,92,-16)
        if kind=='tomato':
            for _ in range(38):
                rect(r.randint(54,143),r.randint(61,130),24,16,r.randint(0,360),r.choice(['#df3219','#ffca36','#fff08a','#f54d1c']),7)
        if kind=='beef':
            for x,y,a in [(42,82,-22),(91,48,20),(92,100,-18),(70,99,38),(113,122,-10)]:
                rect(x,y,41,29,a,'#632817',7);rect(x,y,38,24,a,'#ae4921',6);rect(x+3,y+4,28,4,a,'#de8842')
        if kind in ['roe','onion','plain']:
            for i in range(13):
                rect(89+i*4,43+i,44,5,23+i,r.choice(['#93b546','#428641','#185a3a','#bfd875']))
        if kind=='roe':
            for _ in range(94):
                a=r.random()*math.tau
                d=math.sqrt(r.random())*27
                x,y=round(83+d*math.cos(a)),round(96+d*math.sin(a))
                circle(x,y,5,'#a3320e');circle(x,y-1,4,r.choice(['#f16e19','#f69914','#ff5816']));circle(x-1,y-2,1.4,'#ffe49c')
        if kind=='onion':
            for _ in range(25):rect(r.randint(48,135),r.randint(68,122),26,4,r.randint(-50,50),'#432716')
        for _ in range(29):
            rect(r.randint(39,159),r.randint(52,153),8,5,r.randint(0,360),r.choice(['#478637','#23643c','#abe048','#fff6bb']) if kind!='green' else r.choice(['#e4451b','#fff4bc']))
        for _ in range(30):rect(r.randint(38,156),r.randint(44,154),5,2,r.randint(0,360),'#fff4c2')
        add('</g>')
    add('</svg>')
    (out/(kind+'.svg')).write_text(''.join(svg),'utf8')
