"""Generate the original Ember cutouts with Blender.

Run blender -b -t 8 -P art/render_ember.py from this repository.
Geometry is authored in the 360 by 300 layout, with negative depth towards the camera.
"""
from pathlib import Path
import math

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src/skins/ember"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 22
scene.cycles.use_denoising = True
scene.render.resolution_x = 864
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
world = bpy.data.worlds.new("Cool ambient")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.31, 0.37, 0.44, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.40


def point(x, y, depth=0):
    return ((x - 180) / 36, depth, (150 - y) / 36)


def group(name):
    col = bpy.data.collections.new(name)
    scene.collection.children.link(col)
    return col


def into(obj, col):
    for previous in list(obj.users_collection):
        previous.objects.unlink(obj)
    col.objects.link(obj)


def pigment(name, dark, light=None, rough=0.42, texture=0, subsurface=0.06):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*dark, 1)
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Subsurface Weight"].default_value = subsurface
    if light or texture:
        coordinates = nodes.new("ShaderNodeTexCoord")
    if light:
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 1.8
        noise.inputs["Detail"].default_value = 3
        ramp = nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.17
        ramp.color_ramp.elements[0].color = (*dark, 1)
        ramp.color_ramp.elements[1].position = 0.83
        ramp.color_ramp.elements[1].color = (*light, 1)
        links.new(coordinates.outputs["Object"], noise.inputs["Vector"])
        links.new(noise.outputs["Fac"], ramp.inputs[0])
        links.new(ramp.outputs[0], shader.inputs["Base Color"])
    if texture:
        pores = nodes.new("ShaderNodeTexVoronoi")
        pores.inputs["Scale"].default_value = 36
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = texture
        bump.inputs["Distance"].default_value = 0.018
        links.new(coordinates.outputs["Object"], pores.inputs["Vector"])
        links.new(pores.outputs["Distance"], bump.inputs["Height"])
        links.new(bump.outputs[0], shader.inputs["Normal"])
    return mat


skin = pigment("Burnt copper micro-scales", (0.34, 0.071, 0.025), (0.80, 0.30, 0.091), 0.53, 0.30)
apricot = pigment("Apricot cheeks and toes", (0.45, 0.113, 0.041), (0.83, 0.34, 0.14), 0.53, 0.20)
belly = pigment("Oat milk belly", (0.52, 0.31, 0.12), (0.87, 0.66, 0.38), 0.62, 0.19)
horn = pigment("Toasted keratin", (0.115, 0.043, 0.022), (0.39, 0.215, 0.086), 0.37, 0.13)
fin = pigment("Mulberry wing membrane", (0.127, 0.038, 0.054), (0.36, 0.095, 0.115), 0.61, 0.13, 0.13)
dark = pigment("Umber eyelids", (0.055, 0.022, 0.012), None, 0.48)
sclera = pigment("Amber cream eye", (0.73, 0.53, 0.22), None, 0.31)
iris = pigment("Smoky iris", (0.21, 0.083, 0.025), (0.49, 0.22, 0.06), 0.30)
pupil = pigment("Deep pupil", (0.015, 0.011, 0.009), None, 0.24)
claw = pigment("Ivory claw", (0.68, 0.50, 0.29), None, 0.4)


def ell(col, name, center, radii, mat, rotation=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, location=point(*center))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (radii[0] / 36, radii[1], radii[2] / 36)
    obj.rotation_euler.y = math.radians(rotation)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    into(obj, col)
    return obj


def taper(col, name, nodes, radii, mat):
    points = [Vector(point(*p)) for p in nodes]
    verts, faces = [], []
    n = 16
    for i, (p, r) in enumerate(zip(points, radii)):
        tangent = (points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]).normalized()
        edge = tangent.cross(Vector((0, 1, 0))).normalized()
        normal = tangent.cross(edge).normalized()
        verts.extend(p + (edge * math.cos(j * math.tau/n) + normal * math.sin(j * math.tau/n)) * (r/36)
                     for j in range(n))
        if i:
            faces.extend(((i-1)*n+j, (i-1)*n+(j+1)%n, i*n+(j+1)%n, i*n+j) for j in range(n))
    faces += [tuple(reversed(range(n))), tuple(range(len(verts)-n, len(verts)))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    mesh.materials.append(mat)
    smooth = obj.modifiers.new("Smooth taper", "SUBSURF")
    smooth.levels = 2
    smooth.render_levels = 2
    for poly in mesh.polygons:
        poly.use_smooth = True


def wing(col, anchors):
    depth = 0.82
    vertices = [point(x, y, depth) for x, y in anchors]
    mesh = bpy.data.meshes.new("Wing skin")
    triangles = tessellate_polygon([[Vector(v) for v in vertices]])
    mesh.from_pydata(vertices, [], triangles)
    obj = bpy.data.objects.new("Wing skin", mesh)
    col.objects.link(obj)
    mesh.materials.append(fin)
    solid = obj.modifiers.new("Membrane thickness", "SOLIDIFY")
    solid.thickness = .06
    bevel = obj.modifiers.new("Rounded edges", "BEVEL")
    bevel.width = .07
    bevel.segments = 3
    rib = anchors[0:3]
    taper(col, "Wing leading edge", [(x,y,depth-.12) for x,y in rib] +
          [(rib[-1][0]+.1,rib[-1][1]+.1, depth-.10)], [5,4,1.2,.3], skin)


tail = group("tail")
taper(tail, "Curled copper tail", [(192,200,.6),(220,205,.6),(259,192,.55),(284,173,.47),
      (299,151,.4),(297,126,.33),(283,113,.30),(277,105,.3)], [23,21,16,12,8,6,4,1], skin)
for dv in [(257,181),(274,170),(285,153)]:
    x,y = dv
    taper(tail,"Dorsal speck",[(x-3,y+6,.42),(x,y,.34),(x+2,y-7,.34),(x+4,y-9,.34)], [4.6,4.2,2,0.3],horn)
wings = group("wings")
wing(wings, [(126,159),(100,126),(69,111),(75,136),(66,157),(86,152),(94,173),(116,165)])
wing(wings, [(203,156),(235,120),(264,100),(262,123),(275,138),(248,142),(242,157),(218,156)])

body = group("body")
ell(body, "Chest", (177,166,.03), (46,1.02,56),skin,-9)
ell(body, "Lower body", (178,185,-.05), (53,1.14,38),skin,10)
ell(body, "Soft belly", (178,185,-.85), (39,.45,42),belly,8)
ell(body, "Near thigh", (145,190,-.8), (21,.62,27),skin,16)
ell(body, "Far thigh", (215,188,-.43), (22,.58,23),apricot,-16)
for x in (147, 208):
    ell(body,"Back foot",(x,207,-.78),(20,.52,11),skin,9)

face = group("face")
taper(face,"Tall near horn",[(129,75,.10),(121,53,-.03),(109,36,-.09),(97,31,-.07),
      (90,31,-.06)],[12,10,5,2.4,.4],horn)
taper(face,"Far horn",[(193,74,.18),(201,57,.21),(214,39,.22),(225,34,.22),(232,36,.19)], [10,9,6,3,.35],horn)
ell(face,"Head",(165,102,-.44),(54,1.26,48),skin,10)
ell(face,"Cheek",(160,122,-.93),(42,1.02,28),apricot,9)
ell(face,"Nose bridge",(187,118,-1.12),(34,1.07,25),skin,-10)
ell(face,"Soft muzzle",(194,131,-1.61),(30,.66,17),belly,4)
ell(face,"Near nostril",(201,122,-2.22),(3.2,.09,2.1),dark,15)
ell(face,"Far nostril",(215,122,-2.10),(2.4,.07,1.4),dark,-22)
taper(face,"Soft smile",[(170,137,-1.96),(182,142,-2.22),(193,143,-2.24),(204,138,-2.17)],
      [.72,1.15,1.14,.58],dark)
for x,y in [(133,117),(137,120),(142,115),(138,125),(148,119)]:
    ell(face,"Copper pore fleck",(x,y,-1.86),(1.11,.044,.91),horn,12)

eyes = group("eyes")
pupils = group("pupils")
lids = group("lids")
for x,y,w,h,depth,angle in [(151,100,14,17,-1.49,8),(203,94,11,15,-1.03,-9)]:
    ell(face,"Brow ridge",(x-2,y-10,depth+.32),(w+5,.43,10),skin,angle)
    ell(eyes,"Eye socket",(x,y,depth),(w+1.4,.44,h+1.8),dark,angle)
    ell(eyes,"Eye white",(x,y,depth-.24),(w-1,.32,h-1),sclera,angle)
    ell(pupils,"Amber ring",(x+1.5,y+1,depth-.51),(w*.61,.17,h*.67),iris,angle)
    ell(pupils,"Pupil",(x+2.1,y+1,depth-.65),(w*.34,.13,h*.55),pupil,angle)
    ell(pupils,"Catchlight",(x-.7,y-5,depth-.76),(2.9,.02,2.8),claw)
    ell(lids,"Closed lid",(x,y,depth-.11),(w+1.8,.53,h+1.6),apricot,angle)
    taper(lids,"Closed lid fold",[(x-w+1,y+2,depth-.45),(x-4,y-2,depth-.65),
          (x+4,y-3,depth-.65),(x+w-1,y+1,depth-.48)], [.68,1.44,1.4,.73],dark)

upper = group("upper")
ell(upper,"Upper arm",(174,150,0),(26,.41,13.4),skin,5)
ell(upper,"Shoulder muscle",(164,150,-.09),(17,.42,13),apricot)
lower = group("lower")
ell(lower,"Forearm",(176,150,0),(26,.33,10),skin,-4)
ell(lower,"Elbow",(163,149,-.01),(14,.35,10),skin)
paw = group("paw")
ell(paw,"Palm",(177,149,-.08),(16,.38,10),skin)
for i,y in enumerate((142,148,154,159)):
    ell(paw,"Toe",(185-abs(i-1.5)*1.3,y,-.25),(8.6,.24,3.5),apricot,6)
    ell(paw,"Claw tip",(192-abs(i-1.5)*1.3,y,-.35),(2.3,.12,1.6),claw,4)

camera = bpy.data.cameras.new("Sprite orthographic")
cam = bpy.data.objects.new("Sprite orthographic",camera)
scene.collection.objects.link(cam)
cam.location = (0,-20,0)
cam.rotation_euler = (Vector((0,0,0))-cam.location).to_track_quat("-Z","Y").to_euler()
camera.type = "ORTHO"
camera.ortho_scale = 10
scene.camera = cam
for name, location, power, size, color in [
        ("Window key",(-4,-7,6),1100,7,(1,.78,.60)),
        ("Soft reflected sky",(5,-4,3),580,6,(.55,.73,1)),
        ("Warm back rim",(2,4,6),1350,6,(1,.55,.35))]:
    lamp = bpy.data.lights.new(name,"AREA")
    lamp.energy, lamp.size, lamp.color = power,size,color
    obj = bpy.data.objects.new(name,lamp)
    scene.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (-obj.location).to_track_quat("-Z","Y").to_euler()

layers = [tail,wings,body,face,eyes,pupils,lids,upper,lower,paw]
if "--preview" in __import__("sys").argv:
    for c in (lids,upper,lower,paw):
        c.hide_render = True
    scene.render.filepath = "/tmp/desk-pet-ember-preview.png"
    bpy.ops.render.render(write_still=True)
else:
    for layer in layers:
        for c in layers:
            c.hide_render = c != layer
        scene.render.filepath = str(OUT/(layer.name+".png"))
        bpy.ops.render.render(write_still=True)
