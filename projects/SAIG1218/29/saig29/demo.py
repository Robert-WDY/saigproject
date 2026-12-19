"""Generate ten original vector posters. No stock pictures, external services or remote fonts."""
from build import *
def rgb(s):return tuple(v/255 for v in bytes.fromhex(s))
def generate():
    designs=[
    ('DAWN',148,210,3,'250g 哑粉纸','FFDEB0','D53A22','192F37'),
    ('TIDE',210,148,3,'300g 白卡','113536','C2E9C6','F87A59'),
    ('ORBIT',120,120,2,'哑面不干胶','1F2A55','F5B448','EDE9D2'),
    ('FOLD',100,210,3,'240g 棉纸','FFA395','8E102C','19342F'),
    ('ARC',297,420,5,'200g 铜版纸','E7E9DF','2455B7','C63523'),
    ('WAVE',240,120,4,'背胶覆哑膜','246062','E0CE89','FFBD9D'),
    ('SEED',90,54,2,'350g 再生卡','F8D354','263E36','AC3A2D'),
    ('RING',180,180,3,'200g 珠光纸','802F32','F2D8B3','FFC45C'),
    ('DELTA',420,297,5,'写真纸覆哑膜','C8D8E9','202C54','F85439'),
    ('ECHO',200,280,3,'230g 艺术纸','39332A','EE8651','F8ECC4')]
    (ROOT/'稿件').mkdir(exist_ok=True)
    with (ROOT/'尺寸表.csv').open('w',encoding='utf-8-sig',newline='') as stream:
        tab=csv.writer(stream);tab.writerow(HEADER)
        for i,(title,w,h,b,material,bg,fg,ink) in enumerate(designs):
            code=f'JK-{i+1:02}';name=title+'.pdf';tab.writerow([code,name,w,h,b,material])
            bg,fg,ink=map(rgb,(bg,fg,ink))
            W,H=(w+2*b)*MM,(h+2*b)*MM
            d=pdf.open();p=d.new_page(width=W,height=H)
            p.draw_rect(p.rect,color=None,fill=bg)
            X,Y=W*.5,H*.48;R=min(W*.395,H*.295)
            def xy(x,y):return X+R*x,Y+R*y
            def dot(x,y,r,c):p.draw_circle(xy(x,y),R*r,color=None,fill=c)
            def line(points,c,wd=.02):p.draw_polyline([xy(*a) for a in points],width=R*wd,color=c)
            def poly(points,c):p.draw_polyline([xy(*a) for a in points],color=None,fill=c,closePath=True)
            def circle(r,n=96,off=0):return [(r*math.cos(t*math.tau/n+off),r*math.sin(t*math.tau/n+off)) for t in range(n+1)]
            if i==0:
                dot(0,-.15,.86,fg)
                for k in range(10):line([(-1,k*.09+.03),(1,k*.09+.03)],ink if k%2 else bg,.04+k*.005)
            if i==1 or i==5:
                for k in range(22):
                    line([(j/40-1,k*.061-.69+(.2 if i==1 else .33)*math.sin(j*.1+k*(.11 if i==1 else -.12))) for j in range(81)],ink if k%5==0 else fg,.023)
                dot(.54 if i==1 else -.5,-.68,.23,ink)
            if i==2 or i==7:
                for j in range(14):
                    r=1-j*.06
                    line([(x+(1-r)*.75,y) for x,y in circle(r)] if i==2 else [(x,y-(1-r)*.72) for x,y in circle(r)],fg,.02)
                dot(.62 if i==2 else 0,0 if i==2 else -.58,.17,ink)
            if i==3 or i==8:
                for j in range(7):
                    y=j*.19-.97
                    poly([(-1,y+.75),(0,y),(1,y+.75),(0,y+.25)],fg if j%2 else ink)
                if i==8:dot(.57,-.55,.27,ink)
            if i==4 or i==9:
                for j in range(15):
                    r=1-.055*j
                    line([(-r,1)]+[(r*math.cos(k*math.pi/48),-.08-r*math.sin(k*math.pi/48)) for k in range(48,-1,-1)]+[(r,1)],ink if j%5==0 else fg,.028)
                dot(0,.55,.16,ink)
            if i==6:
                for j in range(6):
                    a=j*math.pi/3;dot(.6*math.cos(a),.6*math.sin(a),.32,fg)
                dot(0,0,.27,ink)
            pad=b*MM+min(W,H)*.075
            p.insert_font(fontname="title",fontbuffer=pdf.Font("hebo").buffer)
            for x,y,s,sz in [(pad,pad+.025*H,'RIVER STUDIES    /    '+code,min(W,H)*.032),(pad,H-pad,title,min(H*.125,W*.155))]:
                p.insert_text((x,y),s,fontname='title',fontsize=sz,color=ink)
            d.subset_fonts()
            d.save(ROOT/'稿件'/name,deflate=True);d.close()
if __name__=='__main__':generate()

