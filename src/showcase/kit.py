"""Small world-space modelling helpers. Each module keeps its own insertion point."""
import math
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

groups = {}
origins = {}
current = None


def module(name, origin=(0, 0, 0)):
    global current
    current = name
    groups[name] = []
    origins[name] = Vector(origin)


def mat(name, hexcolor, rough=.7, metal=0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    rgb = [int(hexcolor[i:i+2], 16)/255 for i in (1, 3, 5)]
    color = tuple(v/12.92 if v < .04045 else ((v+.055)/1.055)**2.4 for v in rgb) + (1,)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = color
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    m.diffuse_color = color
    return m


def mesh(name, verts, faces, material, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(material)
    for poly in data.polygons:
        poly.use_smooth = smooth
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    groups[current].append(obj)
    return obj


def box(name, loc, size, material, bevel=.012, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector([a*b for a,b in zip(v.co, size)])
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(min(size)*.2, bevel),
                        segments=1, affect='EDGES')
    bm.verts.index_update()
    rotation = Euler(rot).to_matrix()
    obj = mesh(name, [rotation @ v.co + Vector(loc) for v in bm.verts],
               [[v.index for v in face.verts] for face in bm.faces], material)
    bm.free()
    return obj


def beam(name, a, b, width, depth, material, bevel=.008):
    a,b = Vector(a),Vector(b)
    return box(name,(a+b)/2,(width,depth,(b-a).length),material,bevel,
               (b-a).to_track_quat('Z','Y').to_euler())


def tube(name, points, radius, material, sides=8):
    pts = [Vector(p) for p in points]
    verts, faces = [], []
    normal = None
    for i, point in enumerate(pts):
        axis = (pts[min(len(pts)-1,i+1)] - pts[max(0,i-1)]).normalized()
        if normal is None:
            normal = axis.orthogonal().normalized()
        normal = (normal - axis * axis.dot(normal)).normalized()
        other = axis.cross(normal)
        for j in range(sides):
            angle = j*math.tau/sides
            verts.append(point + radius*(normal*math.cos(angle)+other*math.sin(angle)))
            if i:
                n = i*sides+j
                k = i*sides+(j+1)%sides
                faces.append((n-sides,k-sides,k,n))
    faces.extend([tuple(reversed(range(sides))),tuple(range(len(verts)-sides,len(verts)))])
    return mesh(name,verts,faces,material)


def rod(name,a,b,radius,material,sides=12):
    return tube(name,[a,b],radius,material,sides)


def consolidate():
    for name, parts in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in parts:
            obj.select_set(True)
        obj = parts[0]
        bpy.context.view_layer.objects.active = obj
        if len(parts)>1:
            bpy.ops.object.join()
        # Model in world space, then move vertices into the module's own coordinates.
        origin = origins[name]
        obj.data.transform(Matrix.Translation(-origin) @ obj.matrix_world)
        obj.matrix_world = Matrix.Translation(origin)
        obj.name = name
        obj.data.name = name
