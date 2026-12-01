"""Saffron Yard. Joiner's counter, removable trays and the potter's furniture."""
import random
from math import sin, cos, pi
from kit import mat, module, box, rod, tube, mesh


def finish():
    return dict(
        wood=mat("Oiled chestnut", "#75432b"),
        pine=mat("Honey pine", "#b47843"),
        dark=mat("Dark endgrain", "#543222"),
        maple=mat("Quartersawn maple", "#cc955b"),
        teal=mat("Bottle green milk paint", "#33615a", .89),
        edge=mat("Worn teal rail", "#557867", .81),
        shade=mat("Recessed green", "#284b48", .85),
        brass=mat("Hammered brass", "#d19d50", .35, .68),
        cream=mat("Warm ivory slip", "#e6cda5", .4),
        clay=mat("Red earthenware", "#b86445", .92),
        blue=mat("Lagoon glaze", "#327e80", .21),
        leaf=mat("Citrus leaf upper", "#456b35", .58),
    )


def disk(name, x, y, z, radius, material):
    rod(name, (x, y + .003, z), (x, y - .003, z), radius, material, sides=20)


def counter(p):
    module("Joiner's counter | three tray seats", (0, -.64, 0))
    for x in (-1.33, 1.33):
        for y in (-.95, -.33):
            box("Square foot", (x, y, .5), (.105, .095, 1), p["wood"])
            box("Foot ferrule", (x, y, .058), (.11, .10, .067), p["brass"], .005)
    for y in (-.96, -.32):
        for z in (.22, .92):
            box("Long mortised rail", (0, y, z), (2.78, .072, .098), p["wood"])
    for x in (-1.33, 1.33):
        for z in (.22, .92):
            box("Side rail", (x, -.64, z), (.07, .66, .09), p["wood"])
        for y in (-.85, -.65, -.45):
            box("Frame side lining", (x, y, .57), (.047, .19, .64), p["teal"])
    for i in range(6):
        box("Shelf plank", (0, -.94 + i * .118, .264), (2.6, .111, .042), p["pine"])
    for x in (-.898, 0, .898):
        # A fielded front: recessed boards, raised face and narrow moulding.
        box("Panel backing", (x, -.958, .575), (.872, .051, .67), p["shade"])
        for n in range(5):
            box("Painted tongue and groove", (x + (n-2)*.153, -.99, .575),
                (.15, .023, .525), p["teal"], .003)
        for zz in (.289, .861):
            box("Horizontal panel moulding", (x, -1.012, zz), (.83, .028, .042), p["edge"], .007)
        for dx in (-.412, .412):
            box("Vertical panel moulding", (x+dx, -1.012, .575), (.035, .028, .607), p["edge"], .006)
        # Painted fruit rosette inset into each face, stamped from a single flat sheet.
        y = -1.006
        disk("Turned rosette", x, y, .585, .109, p["pine"])
        disk("Rosette centre", x, y-.007, .585, .096, p["cream"])
        for seg in range(8):
            a = 2*pi*seg/8
            verts = [(x+.014*cos(a),y-.013,.585+.014*sin(a))]
            for t in range(5):
                b = a-.32+.16*t
                verts.append((x+.081*cos(b),y-.013,.585+.081*sin(b)))
            mesh("Segmented orange inlay",verts,[tuple(range(6))],p["clay"])
    for ix in range(4):
        y = -.64 + (ix-1.5)*.19
        box("Waxed counter plank", (0,y,.969), (2.84,.188,.062), p["maple"] if ix%3==1 else p["pine"])
    for i in range(4):
        x = (i-1.5)*.88
        box("Tray locating batten", (x,-.64,1.017), (.03,.593,.034), p["wood"], .004)
    for y in (-.928, -.352):
        box("Continuous tray lip", (0,y,1.017), (2.672,.026,.034), p["wood"], .005)


def crate(p, name, x, y, z, w, d, h):
    module(name, (x, y, z))
    wall = .025
    for i in range(4):
        box("Sawn bottom board", (x+(i-1.5)*w/4,y,z+.015),
            (w/4-.004,d-.01,.03), p["pine"])
    for sx in (-1,1):
        for sy in (-1,1):
            box("Corner block", (x+sx*(w/2-.048),y+sy*(d/2-.048),z+h/2),
                (.054,.054,h),p["maple"], .004)
    rows = 2 if h < .25 else 3
    spacing = (h-.017)/rows
    for i in range(rows):
        zz=z+.017+(i+.5)*spacing
        for sy in (-1,1):
            yy = y + sy*(d-wall)/2
            box("Long crate slat",(x,yy,zz),(w,wall,spacing-.014),p["pine"] if i%2 else p["maple"],.005)
            for sx in (-1,1):
                disk("Wrought tack",x+sx*(w/2-.049),yy+sy*.014,zz,.007,p["dark"])
        for sx in (-1,1):
            xx=x+sx*(w-wall)/2
            lengths=[(y,d-.052)]
            if i==rows-1 and h>.25:
                # Open handholds with a continuous eased top rail.
                lengths=[(y-.147,.15),(y+.147,.15)]
                box("Hand grip",(xx,y,z+h-.018),(wall,d-.052,.036),p["maple"])
            for yy,length in lengths:
                box("End slat",(xx,yy,zz),(wall,length,spacing-.014),p["pine"],.005)


def lathe(name, x, y, z, profile, material, sides=32):
    verts = [(x+r*cos(a*2*pi/sides),y+r*sin(a*2*pi/sides),z+h)
             for h,r in profile for a in range(sides)]
    faces = []
    for b in range(len(profile)-1):
        for j in range(sides):
            k=b*sides+j
            l=b*sides+(j+1)%sides
            faces.append((k,l,l+sides,k+sides))
    mesh(name,verts,faces,material,smooth=True)


def greenery(p,x,y,z,angle,size):
    # Folded lanceolate leaves with a convex midrib and a dropped tip.
    axis=(cos(angle),sin(angle))
    positions=[(0,0,0),(.33,-.17,.065),(.65,-.145,.05),(1,0,-.096),
               (.65,.145,.05),(.33,.17,.065),(.45,0,.15)]
    verts=[(x+size*(a*axis[0]-b*axis[1]),y+size*(a*axis[1]+b*axis[0]),z+size*v)
           for a,b,v in positions]
    mesh("Folded waxy leaf",verts,[(0,1,6),(1,2,6),(2,3,6),(3,4,6),(4,5,6),(5,0,6)],p["leaf"])


def fruit_batch(p,rng,cx,cy,base,kind):
    palettes = [
        ["#e87a28","#d36b1f","#f58d35"],
        ["#edd250","#dfbc3e","#f3dd6a"],
        ["#a2b54b","#819e45","#b4bd59"]
    ]
    shades=[mat(("Mandarin","Citron","Lime")[kind]+" rind "+str(i), col,.76) for i,col in enumerate(palettes[kind])]
    buffers=[([],[]) for _ in shades]
    for tier,(cols,rows) in enumerate(((6,4),(5,3),(3,2))):
        for row in range(rows):
            for col in range(cols):
                xx=cx+(col-(cols-1)/2)*.121+rng.uniform(-.014,.014)
                yy=cy+(row-(rows-1)/2)*.115+rng.uniform(-.009,.009)
                zz=base+.091+tier*.083+rng.uniform(-.009,.009)
                rad=rng.uniform(.061,.069)
                spin=rng.random()*pi
                v,f=buffers[rng.randrange(3)]
                start=len(v)
                for ring in range(9):
                    lat=pi*(ring/8-.5)
                    for a in range(12):
                        lon=2*pi*a/12
                        dx=rad*cos(lat)*cos(lon)*(1.32 if kind==1 else 1)
                        dy=rad*cos(lat)*sin(lon)
                        # Lemons have an elongated body and little terminal nipples.
                        if kind==1:
                            dx+=.011*(cos(lon)*cos(lat))**9
                        dz=rad*sin(lat)*(.87 if kind==0 else .95)
                        v.append((xx+dx*cos(spin)-dy*sin(spin),yy+dx*sin(spin)+dy*cos(spin),zz+dz))
                for j in range(8):
                    for i in range(12):
                        a=start+j*12+i
                        b=start+j*12+(i+1)%12
                        f.append((a,b,b+12,a+12))
                if tier>0 and rng.random()<.17:
                    greenery(p,xx,yy,zz+rad*.87,2*spin,.089)
    for i,(v,f) in enumerate(buffers):
        mesh("Tree-picked fruit",v,f,shades[i],smooth=True)


def earthenware(p,name,x,y,z,height,radius,glaze,handles=False):
    module(name,(x,y,z))
    profile=[(0,.54),(.025,.60),(.08,.57),(.17,.70),(.36,.95),(.50,1),(.63,.94),
             (.74,.79),(.82,.56),(.86,.53),(.91,.53),(.94,.61),(.98,.61),(1,.57),
             (1,.46),(.97,.44),(.91,.44),(.79,.44),(.2,.52),(.13,0)]
    rings=[(a*height,b*radius) for a,b in profile]
    lathe("Wheel thrown body",x,y,z,rings,glaze)
    for k in (.32,.36,.62):
        r=radius*(.90 if k==.32 else .95)
        lathe("Slip trailed ring",x,y,z,[(height*k,r),(height*(k+.010),r+.003),
            (height*(k+.017),r+.004)],p["cream"])
    if handles:
        for s in (-1,1):
            nodes=[(x+s*radius*a,y,z+height*b) for a,b in
                   [(.53,.88),(.82,.88),(1.07,.81),(1.16,.72),(1.13,.63),(.97,.51)]]
            tube("Pulled clay handle",nodes,.018,glaze)


def balance(p):
    """A saddle on the detachable street rail carries the knife-edge balance."""
    x,y,z=1.015,-.78,2.38
    module("Hanging beam balance",(x,y,z))
    # Brass saddle wraps across the 84 mm square head rail.
    tube("Square rail saddle",[(x,y-.051,z-.066),(x,y-.051,z+.049),
        (x,y+.051,z+.049),(x,y+.051,z-.066)],.009,p["brass"])
    rod("Clevis pin",(x,y-.064,z-.065),(x,y+.064,z-.065),.012,p["dark"])
    rod("Central hanger",(x,y,z-.065),(x,y,2.025),.009,p["brass"])
    disk("Knife-edge hub",x,y,2.025,.025,p["brass"])
    # A slight cant offsets the unequal load. Three wires keep each pan level.
    tube("Balance beam",[(x-.265,y,1.997),(x-.21,y,2.01),(x,y,2.025),
                        (x+.21,y,2.037),(x+.265,y,2.032)],.013,p["brass"])
    for side in (-1,1):
        xx=x+side*.264
        top=2.015+side*.0175
        rim=top-.228
        lathe("Spun weighing pan",xx,y,rim,[
            (-.061,0),(-.058,.045),(-.042,.092),(-.024,.129),
            (0,.15),(.004,.149),(-.015,.128),(-.038,.09),
            (-.052,.045),(-.054,0)],p["brass"])
        for i in range(3):
            a=2*pi*i/3+pi/6
            rod("Suspension wire",(xx,y,top),(xx+.143*cos(a),y+.143*sin(a),rim-.002),
                .0028,p["dark"],sides=6)
    lathe("Cast counterweight",x-.264,y,1.997-.228-.054,[(0,.024),(.005,.029),
        (.038,.022),(.041,.011),(.049,.011),(.052,.015),(.066,.013),(.069,0)],p["dark"],16)


def build():
    p=finish()
    rng=random.Random(9714)
    counter(p)
    balance(p)
    for i,name in enumerate(("Mandarins","Citrons","Limes")):
        x=(i-1)*.88
        crate(p,"Produce tray | "+name,x,-.64,1,.84,.54,.146)
        fruit_batch(p,rng,x,-.64,1,i)
    crate(p,"Packing crate | left pedestal",-1.86,-.43,0,.69,.52,.46)
    earthenware(p,"Amphora | lagoon glaze",-1.88,-.43,.46,.52,.174,p["blue"],True)
    earthenware(p,"Water crock | bare clay",-2.08,-.93,0,.38,.16,p["clay"])
    x,y=1.86,-.59
    module("Three-legged potter's stool",(x,y,0))
    lathe("Turned elm seat",x,y,0,[(.40,0),(.40,.196),(.413,.231),(.44,.236),(.46,.222),(.46,0)],p["pine"])
    for i in range(3):
        a=(.25+i*2/3)*pi
        rod("Splayed leg",(x+.219*cos(a),y+.219*sin(a),.018),
            (x+.147*cos(a),y+.147*sin(a),.416),.028,p["wood"])
        b=a+2*pi/3
        rod("Stool stretcher",(x+.193*cos(a),y+.193*sin(a),.163),
            (x+.193*cos(b),y+.193*sin(b),.163),.013,p["pine"])
    earthenware(p,"Oil jar | terracotta",x,y,.46,.32,.121,p["clay"],True)
    earthenware(p,"Small salt jar | ivory",1.98,-.13,0,.228,.109,p["cream"])
