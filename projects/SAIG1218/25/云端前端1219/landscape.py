"""Original vector illustration for the upload screen."""
from pathlib import Path
import random,math
random.seed(25)
r=random.uniform
out=['''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 940 470">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#f7f5eb"/><stop offset=".72" stop-color="#faefd9"/><stop offset="1" stop-color="#d6e2d5"/></linearGradient>
<linearGradient id="fade"><stop stop-color="#f7f5eb"/><stop offset=".34" stop-color="#f7f5eb" stop-opacity=".19"/><stop offset=".6" stop-color="#f7f5eb" stop-opacity="0"/></linearGradient>
<linearGradient id="sun" x2="0" y2="1"><stop stop-color="#df704c"/><stop offset="1" stop-color="#ffbb7b"/></linearGradient>
<filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="3" stitchTiles="stitch"/></filter>
<filter id="ink" x="-3%" y="-4%" width="106%" height="108%"><feTurbulence baseFrequency=".095" numOctaves="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="5"/></filter>
<path id="tree" d="M0 0L1 -20l-6 -5 6 1 -2 -5 -8 -2 4 -2 7 1 -2 -8 3 2 1 7 6 -3 5 3 -11 3 -1 7 6 -4 8 2 -13 4 -2 19"/>
<path id="bird" d="M0 0q7 -2 12 3 4 -7 13 -8 -8 3 -12 12Q9 2 0 0"/>
</defs>
<path fill="url(#sky)" d="M0 0h940v470H0z"/>
<circle cx="546" cy="165" r="79" fill="url(#sun)"/>''']
def add(s):out.append(s)
for i in range(35):
 x,y=r(120,900),r(85,250)
 add(f'<ellipse cx="{x:.0f}" cy="{y:.1f}" rx="{r(18,160):.0f}" ry="{r(.1,1.8):.2f}" fill="#fff8e3" opacity=".34"/>')
def ridge(points,c,bottom,amp):
 line=[]
 for (x,y),(u,v) in zip(points,points[1:]):
  for a in range(x,u,3):
   k=(a-x)/(u-x)
   z=y+(v-y)*k+amp*(.6*math.sin(a*.115)+.25*math.cos(a*.35)+r(-.4,.4))
   line.append(f'{a} {z:.1f}')
 add(f'<path fill="{c}" filter="url(#ink)" d="M'+ 'L'.join(line)+f'L{points[-1][0]} {bottom}H{points[0][0]}Z"/>')
ridge([(0,300),(185,216),(230,232),(317,181),(366,209),(389,204),(480,242),(572,189),(610,199),(631,181),(700,234),(880,134),(968,182)],'#c3cdc0',316,7)
ridge([(0,268),(172,249),(270,208),(306,224),(326,217),(425,269),(560,239),(667,269),(820,187),(892,216),(978,183)],'#99b8ad',320,6)
ridge([(0,246),(290,280),(346,264),(400,284),(535,302),(688,290),(915,230),(970,242)],'#719990',325,4)
for i in range(280):
 x,y=r(18,960),r(316,470)
 add(f'<path d="M{x:.0f} {y:.0f}h{r(2,92):.0f}" stroke="{random.choice(["#497970","#fff8e4","#fffcef"])}" opacity="{r(.1,.65):.2f}" stroke-width="{r(.4,2):.1f}"/>')
for i in range(60):
 add(f'<path d="M{r(491,563):.0f} {r(318,465):.0f}h{r(2,42):.0f}" stroke="#edb082" opacity=".62" stroke-width="2"/>')
for x,y,s in [(420,117,.81),(460,108,.67),(448,140,.44),(383,152,.52),(616,66,.45),(647,80,.69),(680,64,.39)]:
 add(f'<use href="#bird" transform="translate({x} {y}) scale({s})" fill="#284e47"/>')
def tower(x,y,s):
 add(f'<g transform="translate({x} {y}) scale({s})" fill="#15493f"><path d="M-60 0H60L50 -13H-50Z"/>')
 for i in range(5):
  w=78-5*i
  add(f'<g transform="translate(0 {-i*34-12}) scale({w/80})"><path d="M-46 0v-33h92V0Z" fill="#805345"/>')
  for j in range(-4,5):
   add(f'<path d="M{j*10-3} -7v-15h6v15Z" fill="#f8d297"/>')
  add('<path d="M-58 0V-5H58V0ZM-56 -8v-2H56v2ZM-40 -27v7h80v-7Z"/>')
  for j in range(-7,8):add(f'<path d="M{j*8} -4v-6" stroke="#174339" stroke-width="1.7"/>')
  add('<path d="M-82 -43Q-68 -28 -28 -45H28Q68 -28 82 -43L68 -30L49 -25H-49L-68 -30Z"/><path fill="#316455" d="M-75 -40Q-42 -35 0 -62Q42 -35 75 -40L48 -32H-48Z"/><path d="M-79 -42Q-60 -34 -24 -47H24Q60 -34 79 -42" stroke="#113b35" fill="none" stroke-width="3"/>')
  for j in [-1,1]:
   add(f'<path d="M{j*72} -33v12" stroke="#384539"/><circle cx="{j*72}" cy="-20" r="2.5" fill="#c15f36"/>')
  add('</g>')
 add('<path d="M-36 -178Q-8 -187 0 -210Q8 -187 36 -178Z"/><path d="M0 -197v-29" stroke="#164038" stroke-width="3"/><circle cy="-214" r="4"/></g>')
tower(740,290,1.06)
for x,y in [(618,304),(846,273),(913,248)]:
 add(f'<path transform="translate({x} {y})" d="M-40 -22Q-12 -19 0 -40Q14 -19 40 -22L24 -14H-24ZM-22 -14H22V8H-22Z" fill="#28584d"/>')
ridge([(492,342),(561,321),(625,303),(660,284),(723,275),(786,281),(852,267),(913,244),(958,252)],'#31695d',346,6)
for x in range(550,973,4):
 y=330-(x-550)*.19+r(-8,9)
 add(f'<use href="#tree" transform="translate({x} {y:.0f}) scale({r(.16,1):.2f})" fill="#245448"/>')
ridge([(575,359),(710,312),(776,310),(856,276),(920,293),(970,261)],'#184b43',360,5)
ridge([(660,382),(781,349),(847,325),(916,308),(970,280)],'#103c35',386,6)
for x,y,s in [(407,385,.84),(350,352,.34),(310,365,.46)]:
 add(f'<g transform="translate({x} {y}) scale({s})"><path d="M-44 -8Q-13 -2 49 -9L35 1H-32ZM0 -6V-76H2V-6Z" fill="#224d45"/><path d="M-2 -72Q-25 -54 -30 -14L-2 -8ZM5 -60L5 -11L26 -16Q20 -44 5 -60" fill="#b45c39"/><path d="M-28 -23L-3 -19M-23 -37L-3 -33M-16 -51L-3 -47M5 -26L23 -29M5 -40L18 -42" stroke="#783f33"/><path d="M-50 5H35M-26 10H31M-16 15H5" stroke="#6e9485"/></g>')
ridge([(568,488),(720,430),(773,428),(840,397),(960,349)],'#0b3934',505,9)
add('<path fill="url(#fade)" d="M0 0h940v470H0z"/><path filter="url(#paper)" opacity=".12" d="M0 0h940v470H0z"/></svg>')
Path('web/river.svg').write_text('\n'.join(out),'utf8')

