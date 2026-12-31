"""Example group (not built: only g_*.py groups with other names go out). Shows the way the food files are written."""
from ware import *
def burger(m):
    y=plate(m); bun=palette("hamburger",6,near=(214,150,74))                      # 1 px voxels (coarse=True), like his poster
    m.add(octa(4,1,3),mat(bun,light=.3),coarse=True); m.add(octa(4.6,3,4),mat([(58,30,18),(84,46,26),(110,62,34)],light=0))
    m.add(turn(box((-3.8,4,-3.8),(3.8,4.5,3.8)),45),mat([(236,164,30),(250,196,50),(255,216,90)],light=0)); m.add(octa(5,4.5,5),mat([(66,130,36),(96,168,52),(140,204,84)],light=0,size=2,grain=1))
    m.add(union(octa(4,5,7),octa(3,7,8)),mat(bun,light=.8),coarse=True); m.paint(inter(box((-3,6.5,-3),(3,16,3)),lambda X,Y,Z:noise(9,1)>.9),flat((252,236,190)))
def cherry(m):
    m.add(ellipsoid((-2,2.5,0),(2.5,2.5,2.5)),mat((200,20,40))); m.add(ellipsoid((2.5,2,-1),(2.2,2.2,2.2)),mat((200,20,40)))
    m.add(tube([(-2,5,0),(0,9,0)],.45),(80,130,40)); m.add(tube([(2.5,4,-1),(0,9,0)],.45),(80,130,40))
def banana(m):
    p=arc((0,2,-7),8.5,35,145,10,lift=1.5); m.add(tube(p,[1,1.7,2,2,2,2,2,2,2,1.7,1]),mat(palette("banana",6),light=.7)); m.add(tube([p[0],(p[0][0]+.8,p[0][1]+1.5,p[0][2]-1)],.7),(96,70,30))
def ramen(m):
    y=bowl(m,mat(palette("ramen",5,near=(230,190,110)),size=2),c=WHITE,stripe=(190,40,36)); m.add(turn(box((-2,y,-1),(0,y+.5,1.5)),20),mat((214,140,100))); m.add(cyl(2,1.5,1.3,y,y+.5),flat((250,250,240))); m.paint(cyl(2,1.5,.7,y,y+.5),flat((248,180,50))); m.add(box((1,y,-3),(3,y+2,-2.5)),mat((40,80,50))); m.add(tube([(-1,y+.5,1),(-7,y+4,4)],.4),(150,90,40))
def cappuccino(m): y=mug(m,mat([(150,90,50),(196,140,90)]),saucer=True,h=5,r=3.2); m.paint(octa(1.5,y-.5,y),mat([(240,226,204),(252,244,230)],light=0))
def bubble_tea(m): tall_glass(m,mat([(190,140,100),(214,170,126)]),straw=[(40,40,60),(240,240,240)])
def jam_jar(m): jar(m,mat(palette("strawberry_jam",5,near=(180,20,30)))); label(m,(-2,2,-4),(2,5,-3.4),art_rows=["R R","RRR"," R "])
def sriracha(m): bottle(m,mat([(170,20,16),(214,36,28),(236,70,50)]),glass=False,cap=(40,140,50)); label(m,(-1.5,2,-3),(1.5,5,-2.4),c=(250,250,250))
FOODS={k.__name__:k for k in (burger,cherry,banana,ramen,cappuccino,bubble_tea,jam_jar,sriracha)}
