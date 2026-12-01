"""Run blender -b -P build.py to export the kit and photograph it."""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0,str(root))
import kit, goods, stall

bpy.ops.wm.read_factory_settings(use_empty=True)
stall.build()
goods.build()
green = kit.mat("Enamel | juniper", "#254b49", .38)
gold = kit.mat("Signwriter's ochre", "#eec06c", .52)
ivory = kit.mat("Signwriter's ivory", "#fff1cc", .6)
iron = kit.mat("Brass | hanging wire", "#ac824c", .33, .65)
kit.module("Merchant's sign | Agrumi", (0,-.79,2.32))
kit.box("Double-faced signboard", (0,-.8,2.00), (1.38,.038,.31), green,.018)
for x in (-.51,.51):
    kit.rod("Hanger",(x,-.80,2.13),(x,-.80,2.36),.007,iron)
for z in (1.872,2.128):
    kit.box("Sign rule",(0,-.821,z),(1.31,.003,.006),gold,0)
for x in (-.65,.65):
    kit.box("Sign rule",(x,-.821,2),(.006,.003,.256),gold,0)
    kit.rod("Stud",(x*.91,-.82,2),(x*.91,-.827,2),.015,gold,16)


def lettering(body,z,size,spacing):
    font = bpy.data.curves.new("Signwriting", 'FONT')
    font.body = body
    font.size = size
    font.space_character = spacing
    font.align_x = 'CENTER'
    font.align_y = 'CENTER'
    font.resolution_u = 3
    obj = bpy.data.objects.new(body,font)
    bpy.context.scene.collection.objects.link(obj)
    obj.rotation_euler.x = math.pi/2
    obj.location = (0,-.823,z)
    obj.data.materials.append(ivory)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    kit.groups[kit.current].append(obj)


lettering("A G R U M I",2.026,.166,1.1)
lettering("S A F F R O N    Y A R D",1.921,.044,1.12)
# Centre the sign over the first two trays and leave the weighing arm free.
for part in kit.groups[kit.current]:
    part.location.x -= .24
kit.origins[kit.current].x -= .24
bpy.context.view_layer.update()
kit.consolidate()
bpy.ops.export_scene.gltf(filepath=str(root/"saffron-yard.glb"),export_format='GLB',
                          export_texcoords=False,export_tangents=False,export_animations=False)
# Fibre and tool marks are render-only. The runtime model retains a compact
# solid PBR palette and its modelled seams, growth lines and hardware.
def surface_finish(material, scale, stretch, distance):
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    coord = nodes.new('ShaderNodeTexCoord')
    mapping = nodes.new('ShaderNodeVectorMath')
    mapping.operation = 'MULTIPLY'
    mapping.inputs[1].default_value = stretch
    links.new(coord.outputs['Object'], mapping.inputs[0])
    grain = nodes.new('ShaderNodeTexNoise')
    grain.inputs['Scale'].default_value = scale
    grain.inputs['Detail'].default_value = 2.5
    links.new(mapping.outputs[0], grain.inputs['Vector'])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .22
    bump.inputs['Distance'].default_value = distance
    links.new(grain.outputs['Fac'], bump.inputs['Height'])
    shader = nodes.get('Principled BSDF')
    links.new(bump.outputs[0], shader.inputs['Normal'])
    base = shader.inputs['Base Color'].default_value[:]
    ramp = nodes.new('ShaderNodeValToRGB')
    for stop, factor in zip(ramp.color_ramp.elements, (.74,1.12)):
        stop.color = tuple(min(1, c*factor) for c in base[:3]) + (1,)
    links.new(grain.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], shader.inputs['Base Color'])

for material in bpy.data.materials:
    name = material.name.lower()
    if 'chestnut' in name:
        surface_finish(material, 6, (18,18,1), .0015)
    elif any(s in name for s in ('pine', 'maple', 'endgrain')):
        surface_finish(material, 6, (1,16,15), .0015)
    elif 'canvas' in name:
        surface_finish(material, 195, (1.3,1,1), .0007)
    elif 'rind' in name or 'earthenware' in name:
        surface_finish(material, 130, (1,1,1), .0012)
# A studio floor, camera, and softboxes belong only to the photograph.
floor = kit.mat("Studio | biscuit", "#dcc9ad", .94)
bpy.ops.mesh.primitive_plane_add(size=200)
bpy.context.object.data.materials.append(floor)
scene=bpy.context.scene
scene.world = bpy.data.worlds.new('Linen studio')
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.64,.70,.8,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.52


def point(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


def softbox(location,energy,size,color):
    bpy.ops.object.light_add(type='AREA', location=location)
    lamp=bpy.context.object
    lamp.data.energy=energy
    lamp.data.shape='DISK'
    lamp.data.size=size
    lamp.data.color=color
    point(lamp,(0,0,1))


softbox((-3.5,-4,7),750,3,(1,.88,.73))
softbox((5,-2,4),350,4,(.8,.9,1))
softbox((-.5,3.2,6),650,3,(1,.86,.63))
bpy.ops.object.camera_add(location=(4.8,-10.6,5.0))
scene.camera=bpy.context.object
point(scene.camera,(-.05,-.16,1.55))
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=6.14
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=20
scene.cycles.use_denoising=True
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.resolution_x=1500
scene.render.resolution_y=1060
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.quality=93
scene.render.filepath=str(root/'hero.webp')
bpy.ops.render.render(write_still=True)
