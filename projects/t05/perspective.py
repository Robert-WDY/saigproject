"""Local, geometry-driven entrance elevation. No project photographs are embedded."""
import math
from reportlab.lib.colors import HexColor
from press import BOLD, REG, text, rect, design
from studio import aisle

def entrance(c,job,x,y,width,height):
    i=job["info"]
    w,d=i["width"]/1000,i["depth"]/1000
    market=i["mode"]=="market"
    theme=i["color"]
    c.saveState()
    c.translate(x,y)
    clip=c.beginPath()
    clip.rect(0,0,width,height)
    c.clipPath(clip,stroke=0)
    eye=2.25 if market else 2.65
    high=max(4.5,max(p["h"] for p in job["points"])/1000+1.3)
    horizon=height*(.562 if market else .625)
    camera=max(1.25,d*.09)
    focal=min(width*.72,height*1.18)
    cx=width/2
    def project(a,b,h):
        f=focal/(camera+d-b)
        return cx+(a-w/2)*f,horizon+(h-eye)*f
    def board(x,y,w,h,col):
        rect(c,x,y,w,h,col)
    def poly(pts,col,edge=None,lw=.25):
        path=c.beginPath()
        path.moveTo(*pts[0])
        for p in pts[1:]:
            path.lineTo(*p)
        path.close()
        if edge:
            c.setStrokeColor(HexColor(edge))
            c.setLineWidth(lw)
        c.setFillColor(HexColor(col))
        c.drawPath(path,fill=1,stroke=int(bool(edge)))
    def plane(pts,col,edge=None,lw=.25):
        poly([project(*p) for p in pts],col,edge,lw)
    def line(a,b,col,s=.6):
        c.setStrokeColor(HexColor(col))
        c.setLineWidth(s)
        c.line(*project(*a),*project(*b))
    def dot(px,py,r,col):
        c.setFillColor(HexColor(col))
        c.circle(px,py,r,stroke=0,fill=1)
    def ellipse(xx,yy,rx,ry,col):
        c.setFillColor(HexColor(col))
        c.ellipse(xx-rx,yy-ry,xx+rx,yy+ry,fill=1,stroke=0)
    def flat(a,b,z,ww,dd,col,edge=None):
        plane([(a,b,z),(a+ww,b,z),(a+ww,b+dd,z),(a,b+dd,z)],col,edge)
    def facade(a,b,z,ww,hh,col,edge=None):
        plane([(a,b,z),(a+ww,b,z),(a+ww,b,z+hh),(a,b,z+hh)],col,edge)
    def cube(a,b,z,ww,dd,hh,front,side,top,edge=None):
        def sideface(xx):
            return [(xx,b,z),(xx,b+dd,z),(xx,b+dd,z+hh),(xx,b,z+hh)]
        if a>=w/2:
            plane(sideface(a),side,edge)
        if a+ww<=w/2:
            plane(sideface(a+ww),side,edge)
        if hh+z<=eye:
            flat(a,b,z+hh,ww,dd,top,edge)
        elif z>eye:
            flat(a,b,z,ww,dd,side,edge)
        facade(a,b+dd,z,ww,hh,front,edge)
    def art(p,a,b,z,ww,hh):
        # Only render the project's built-in artwork or a text placeholder.
        # Custom source files stay on the print side of the project.
        sx,sy=project(a,b,z)
        ex,ey=project(a+ww,b,z+hh)
        face=p["art"]
        if face["source"]:
            board(sx,sy,ex-sx,ey-sy,theme)
            text(c,p["id"]+"-P",sx+(ex-sx)*.5,sy+(ey-sy)*.45,min(ex-sx,ey-sy)*.14,"#fffdf2",BOLD,(ex-sx)*.84,"center")
        else:
            design(c,job,p,sx,sy,ex-sx,ey-sy,0)

    board(0,0,width,height,"#e2dacf")
    board(0,horizon,width,height-horizon,"#333f42")
    flat(-8,0,0,w+16,d+.2,"#d9cdb9")
    # Warm stone floor and a runner guide the eye to the theme wall.
    for n in range(0,math.ceil(d)):
        flat(-9,n,0,w+18,1,"#e8ded0" if n%2==0 else "#e6dbcc")
    for n in range(-1,math.ceil(w)+1):
        line((n,0,0),(n,d,0),"#d6c8b8",.38)
    for n in range(1,math.ceil(d)):
        line((0,n,0),(w,n,0),"#d1c3b2",.35)
    a=aisle(i)
    start=a["y"]/1000
    aw=a["w"]/1000
    flat((w-aw)/2,start,.001,aw,d-start,"#f0e9df" if market else "#bfcaca")
    for side in [-1,1]:
        edge=(w+side*aw)/2
        flat(edge-.022,start,.003,.044,d-start,"#d6bb8c" if market else "#819ea1")
    # Ceiling slats and warm luminous panels.
    for n in range(math.ceil(w)+1):
        line((n,0,high),(n,d,high),"#445454",.7)
    for n in range(0,math.ceil(d),2):
        cube(-1,n,high-.19,w+2,.14,.18,"#857f74","#595753","#ada590")
        for xx in (w*.2,w*.38,w*.62,w*.8):
            flat(xx-.047,n+.3,high-.03,.094,min(1.35,d-n),"#fff8dc")
    for xx in (0,w):
        for k in range(0,math.ceil(d),2):
            def side(y0,y1,h0,h1,col):
                plane([(xx,y0,h0),(xx,y1,h0),(xx,y1,h1),(xx,y0,h1)],col)
            side(k,k+2,0,high,"#d0c4af")
            side(k+.06,k+1.94,.5,high-.2,"#b4cbcd")
            side(k+.06,k+1.94,.5,1.35,"#90aaad")
            side(k+.06,k+1.94,high*.53,high*.55,"#f5efe2")
            side(k+.957,k+1.043,.5,high-.15,"#f5efe2")
    facade(0,0,0,w,high,"#dfd6c4")
    facade(0,0,0,w,.2,"#b0a792")
    facade(0,0,high-.22,w,.22,"#b8aa92")
    for xx in range(0,math.ceil(w),2):
        facade(xx+.1,0,.25,1.8,high-.7,"#eae2d3")
        facade(xx+.1,0,high-.5,1.8,.08,"#fffbed")
        for n in range(6):
            line((xx+.32+n*.24,0,.27),(xx+.32+n*.24,0,high-.6),"#d8cbb7",.32)
    # A hanging lighting bar around the stage emphasizes depth without
    # suggesting that the rigging is specified in the material list.
    for xx in (w*.30,w*.39,w*.5,w*.61,w*.70):
        line((xx,1.5,high),(xx,1.5,high-.55),"#524a42",.7)
        a1,a2=project(xx,1.5,high-.58)
        r=.075*focal/(d+camera-1.5)
        dot(a1,a2,r*1.54,"#554f43")
        dot(a1,a2,r,"#fff3c7")

    for z in i["zones"]:
        xx,yy,ww,dd=(z[k]/1000 for k in ("x","y","w","d"))
        flat(xx,yy,0,ww,dd,"#d5ab9e","#ab745d")

    def pottery(a,b,z,h,style):
        px,py=project(a,b,z)
        k=focal*h/(camera+d-b)
        color,side,mouth=style
        ellipse(px+.08*k,py,.40*k,.07*k,"#b48053")
        silhouette=[(-.21,0),(-.35,.11),(-.37,.54),(-.22,.76),(-.18,.94),(-.22,.98),
                    (.22,.98),(.18,.94),(.22,.76),(.37,.54),(.35,.11),(.21,0)]
        poly([(px+dx*k,py+dy*k) for dx,dy in silhouette],color)
        poly([(px+dx*k,py+dy*k) for dx,dy in [(.21,0),(.35,.11),(.37,.54),(.22,.76),(.18,.94),(.08,.94),(.14,.57),(.11,.16)]],side)
        ellipse(px,py+.98*k,k*.22,k*.052,mouth)
        ellipse(px,py+.98*k,k*.15,k*.033,side)
        ellipse(px-k*.18,py+k*.46,k*.041,k*.11,mouth)
    def sprig(a,b,z,h):
        px,py=project(a,b,z)
        k=focal*h/(camera+d-b)
        for m in (-.28,0,.32):
            angle=1-abs(m)*.7
            c.setStrokeColor(HexColor("#586443"))
            c.setLineWidth(max(.22,k*.014))
            c.line(px,py,px+m*k,py+angle*k)
            for da in (-1,1):
                for n in (.55,.8):
                    sx,sy=px+m*k*n,py+k*angle*n
                    poly([(sx,sy),(sx+da*k*.102,sy+k*.037),(sx+da*k*.16,sy+k*.18),(sx+da*k*.034,sy+k*.116)],
                      "#526349" if da==1 else "#849267")
            dot(px+m*k,py+angle*k,k*.055,"#cf8251" if m else "#fff5d5")

    for p in sorted(job["points"],key=lambda p:(p["y"]+p["d"],-abs(p["x"]+p["w"]/2-i["width"]/2))):
        xx,yy,ww,dd,hh=(p[k]/1000 for k in ("x","y","w","d","h"))
        k=p["kind"]
        if xx>w/2 and project(xx,yy,0)[0]>width+5 or xx+ww<w/2 and project(xx+ww,yy,0)[0]<-5:
            continue
        flat(xx-.03,yy+.09,.002,ww+.12,dd+.035,"#c1b4a0")
        if k=="chair":
            for dx in (.075,.87):
                for dy in (.07,.84):
                    cube(xx+dx*ww,yy+dd*dy,0,ww*.064,dd*.064,hh*.52,"#343f45","#111f2b","#293335")
            cube(xx,yy,hh*.46,ww,dd,hh*.11,theme,"#22324b","#75899b","#f1eee7")
            cube(xx,yy+dd*.89,hh*.54,ww,dd*.11,hh*.46,theme,"#203447","#8499a5","#f7f7ef")
            facade(xx+ww*.45,yy+dd,hh*.91,ww*.1,hh*.027,"#e2dad0")
        elif k in ("desk","table","booth"):
            cube(xx,yy,0,ww,dd,hh*.948,"#c68f60","#a46d45","#edd5b4")
            for n in range(8):
                facade(xx+n*ww/8,yy+dd,0,ww*.008,hh*.94,"#b67e55")
            cube(xx-.018,yy-.014,hh*.948,ww+.036,dd+.028,hh*.052,"#e0b486","#c69265","#f2d3a8")
            if k=="booth":
                ceramic=[("#b76742","#854329","#efaa74"),("#f6e7cf","#cfb390","#ffffed"),("#647b72","#3e514e","#8fa49d")]
                swap=int(p["id"][1:])%2
                for n,h0 in enumerate([.22,.34,.19]):
                    ax=xx+ww*(.42+.16*n)
                    ay=yy+dd*(.25+.22*(n%2))
                    if n==1:
                        sprig(ax,ay,hh+.29,.49)
                    pottery(ax,ay,hh,h0,ceramic[(n+swap)%3])
                sw,sh=p["art"]["w"]/1000,p["art"]["h"]/1000
                art(p,xx+ww*.08,yy+dd*.87,hh,sw,sh)
            if k=="desk":
                sw,sh=p["art"]["w"]/1000,p["art"]["h"]/1000
                art(p,xx+(ww-sw)/2,yy+dd,(hh-sh)/2,sw,sh)
        elif k=="stage":
            cube(xx,yy,0,ww,dd,hh,"#2f3c42","#1d2d37","#8c9490")
            facade(xx,yy+dd,hh*.79,ww,hh*.075,"#d1aa6a")
        elif "art" in p:
            cube(xx,yy,0,ww,dd,hh,"#254146","#5a5551","#cec8b3")
            art(p,xx,yy+dd,0,ww,hh)
    c.restoreState()
