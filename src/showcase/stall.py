"""Saffron Yard. Hand-built canopy panels, joinery and hardware in metres."""
import math
import random

import bpy
from mathutils import Vector

from kit import *


class Assembly:
    """Batch the pieces of a removable assembly into one multi-material mesh."""

    def __init__(self):
        self.vertices = []
        self.faces = []
        self.face_mats = []
        self.mats = []
        self.smooth = []

    def patch(self, vertices, faces, material, smooth=False):
        if material not in self.mats:
            self.mats.append(material)
        base = len(self.vertices)
        self.vertices.extend(vertices)
        self.faces.extend([tuple(i + base for i in face) for face in faces])
        self.face_mats.extend([self.mats.index(material)] * len(faces))
        self.smooth.extend([smooth] * len(faces))

    def tube(self, points, radius, material, sides=8, radii=None, smooth=True):
        pts = [Vector(p) for p in points]
        verts, faces = [], []
        previous = None
        for i, p in enumerate(pts):
            direction = (pts[min(i+1, len(pts)-1)] - pts[max(0, i-1)]).normalized()
            if previous is None:
                axis = Vector((1, 0, 0)) if abs(direction.x) < .85 else Vector((0, 1, 0))
            else:
                axis = previous
            u = (axis - direction * axis.dot(direction)).normalized()
            v = direction.cross(u)
            previous = u
            r = radius if radii is None else radii[i]
            for j in range(sides):
                a = math.tau * j / sides
                verts.append(p + r * (math.cos(a)*u + math.sin(a)*v))
                if i:
                    k = i*sides+j
                    m = i*sides+(j+1)%sides
                    faces.append((k-sides, m-sides, m, k))
        faces += [tuple(reversed(range(sides))), tuple(range(len(verts)-sides, len(verts)))]
        self.patch(verts, faces, material, smooth)

    def board(self, a, b, width, depth, material):
        """Rectangular section with a hewn chamfer along its four edges."""
        a, b = Vector(a), Vector(b)
        tangent = (b-a).normalized()
        ref = Vector((0, 1, 0)) if abs(tangent.y)<.92 else Vector((0, 0, 1))
        u = ref.cross(tangent).normalized()
        v = tangent.cross(u)
        w, h = width/2, depth/2
        c = min(.008, w*.18, h*.18)
        profile = [(-w+c,-h),(w-c,-h),(w,-h+c),(w,h-c),(w-c,h),(-w+c,h),(-w,h-c),(-w,-h+c)]
        verts = [p+x*u+y*v for p in (a,b) for x,y in profile]
        faces = [(i,(i+1)%8,8+(i+1)%8,8+i) for i in range(8)]
        self.patch(verts, faces + [tuple(reversed(range(8))),tuple(range(8,16))], material)

    def finish(self, name, pivot):
        module(name, pivot)
        obj = mesh(name, self.vertices, self.faces, self.mats[0])
        for material in self.mats[1:]:
            obj.data.materials.append(material)
        for face, idx, smooth in zip(obj.data.polygons, self.face_mats, self.smooth):
            face.material_index = idx
            face.use_smooth = smooth
        return obj


def pigment(name, hex_color, roughness, metal=0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    rgb = [int(hex_color[j:j+2],16)/255 for j in (0,2,4)]
    linear = [((c+.055)/1.055)**2.4 if c>.04045 else c/12.92 for c in rgb]
    shader.inputs['Base Color'].default_value = (*linear,1)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = roughness
    m.diffuse_color = (*linear,1)
    return m


def build():
    rng = random.Random(41)
    wood = pigment("Chestnut | oiled timber","754b35",.59)
    edge = pigment("Chestnut | cut end","977054",.78)
    grain = pigment("Chestnut | growth rings","593e30",.74)
    iron = pigment("Iron | blued socket","464849",.39,.76)
    brass = pigment("Brass | hammered pins","bd9151",.31,.77)
    rope = pigment("Flax | laid cord","bba073",.94)
    ochre = pigment("Canvas | golden saffron","d39037",.93)
    cream = pigment("Canvas | flax white","f8e8c9",.96)
    seam = pigment("Canvas | cinnamon welt","9e6032",.89)
    # The feet and cheek plates form a single removable trestle on each end.
    for sign in (-1,1):
        x = sign*1.5
        unit = Assembly()
        for y,h in ((-.78,2.38),(.78,2.8)):
            unit.board((x,y,.018),(x,y,h+.095),.11,.11,wood)
            unit.board((x,y,0),(x,y,.145),.12,.12,iron)
            # offset lines and tiny knots read as growth marks on the post face
            for j in range(12):
                s = rng.uniform(-.041,.041)
                low = rng.uniform(.16,h-.35)
                length = rng.uniform(.14,.58)
                pts = [(x+s+.002*math.sin(k*.86+j),y-.0556,low+length*k/7) for k in range(8)]
                unit.tube(pts,.00145,grain,4,[.0003,.0008,.0011,.0015,.0015,.0011,.0007,.00025])
            # wedge pegged through the upright where the side rafter bears.
            unit.board((x-.073,y,h-.072),(x+.073,y,h-.072),.036,.049,edge)
            for z in (.085,h-.23):
                unit.tube([(x,y-.064,z),(x,y-.052,z)],.016,brass,8, smooth=False)
            unit.tube([(x,y,h+.088),(x,y,h+.113)],.082,edge,8,smooth=False)
            unit.tube([(x,y,h+.113),(x,y,h+.128),(x,y,h+.16),(x,y,h+.225)],.04,brass,12,
                      [.041,.047,.035,.002])
            # Spiral binding with a returning hitch and a tapered free tail.
            turns = 4.25
            pts = []
            for i in range(91):
                a = i/90*turns*math.tau
                u,v = math.cos(a), math.sin(a)
                r=.064/max(abs(u),abs(v))
                pts.append((x+r*u,y+r*v,h-.167+i/90*.088))
            unit.tube(pts,.0073,rope,6)
            unit.tube([pts[-1],(x+.076,y-.054,h-.102),(x+.073,y-.078,h-.198),
                       (x+.059,y-.071,h-.26)],.0068,rope,6,[.007,.007,.006,.0035])
        unit.board((x,-.9,2.345),(x,.9,2.83),.09,.10,edge)
        for y,z,d in ((-.78,2.38,1),(.78,2.8,-1)):
            unit.board((x,y,z-.48),(x,y+d*.36,z+d*.09-.061),.065,.067,wood)
        unit.finish("Timber bent • "+("east" if sign>0 else "west"),(x,0,0))

    for y,z in ((-.78,2.38),(.78,2.8)):
        unit = Assembly()
        unit.board((-1.68,y,z),(1.68,y,z),.084,.084,wood)
        for side in (-1,1):
            unit.board((1.5*side,y,z-.49),(1.10*side,y,z-.033),.070,.066,edge)
            for dx,dz in ((.02,-.455),(.36,-.081)):
                xx=(1.5-dx)*side
                unit.tube([(xx,y-.045,z+dz),(xx,y-.027,z+dz)],.017,brass,8,smooth=False)
        unit.finish("Pegged head rail • "+("street" if y<0 else "rear"),(0,y,z))

    # Each panel has catenary sag, bias ripples and narrow contrasting warp stripes.
    sheet = Assembly()
    bays, ny = 11, 18
    width = 3.62
    def skin(panel, s, t):
        x = -width/2+width*(panel+s)/bays
        y = -1.039+2.01*t
        # The warp is supported on the two head rails and both side rafters.
        # Keep sag inside that opening, with free cloth beyond the eaves.
        span = max(0, min(1, (y+.78)/1.56))
        along = max(0, 1-(x/1.44)**2)
        sag = .088 * math.sin(math.pi*span)**1.6 * along
        fold = .018 * (1+math.cos(math.tau*s+.48*math.sin(math.pi*t)))
        overhang = max(0, abs(y)-.78)
        z = 2.451 + .42*span - sag + fold - .075*overhang
        return x,y,z
    for p in range(bays):
        primary = ochre if p%2==0 else cream
        # Uneven spacing leaves room for woven tramlines on the unbleached panels.
        ss=[0,.052,.082,.11,.15,.25,.375,.5,.625,.75,.85,.89,.918,.948,1]
        for j,(left,right) in enumerate(zip(ss,ss[1:])):
            cloth = ochre if p%2 and j in (1,len(ss)-3) else primary
            verts = [skin(p,s,k/ny) for k in range(ny+1) for s in (left,right)]
            sheet.patch(verts,[(2*k,2*k+1,2*k+3,2*k+2) for k in range(ny)],cloth,True)
            for t in (0,1):
                verts = []
                for s in (left,right):
                    x,y,z=skin(p,s,t)
                    drop=(.10+.108*math.sin(math.pi*s)**.66) if t==0 else (.06+.066*math.sin(math.pi*s)**.75)
                    verts.extend([(x,y,z),(x,y+(.008 if t==1 else -.008),z-drop)])
                sheet.patch(verts,[(0,1,3,2) if t==0 else (0,2,3,1)],cloth,True)
        lower = []
        for s in ss:
            x,y,z=skin(p,s,0)
            lower.append((x,y-.008,z-.10-.108*math.sin(math.pi*s)**.66))
        sheet.tube(lower,.005,seam,5)
        sheet.tube([skin(p,0,k/ny) for k in range(ny+1)],.0045,cream,5)
    for p,s,x in ((0,0,-1.5),(bays-1,1,1.5)):
        for t,y,h in ((0,-.78,2.38),(1,.78,2.8)):
            tip=skin(p,s,t)
            mid=((tip[0]+x)*.5,(tip[1]+y)*.5,(tip[2]+h)*.5-.07)
            sheet.tube([tip,mid,(x,y,h-.116)],.006,rope,6)
        # Side binding folds around a narrow hem. Brass eyelets take the tie load.
        upper = [skin(p,s,k/ny) for k in range(ny+1)]
        hem = []
        for k,(xx,yy,zz) in enumerate(upper):
            hem.extend([(xx,yy,zz),(xx,yy,zz-.053-.025*math.sin(math.pi*k/ny))])
        side_faces = [(2*k,2*k+1,2*k+3,2*k+2) for k in range(ny)]
        if p==0:
            side_faces = [tuple(reversed(face)) for face in side_faces]
        sheet.patch(hem,side_faces,ochre,True)
        sheet.tube(upper,.008,seam,6)
        sheet.tube(hem[1::2],.0045,cream,6)
        for t in (.015,.985):
            xx,yy,zz = skin(p,s,t)
            xx += .0025*(1 if p else -1)
            eye = [(xx,yy+.017*math.cos(math.tau*k/14),zz-.026+.017*math.sin(math.tau*k/14))
                   for k in range(15)]
            sheet.tube(eye,.004,brass,6)
    sheet.finish("Saffron ticking • laced fly and scalloped valances",(0,0,2.43))
