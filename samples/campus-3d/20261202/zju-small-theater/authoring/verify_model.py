from math import degrees
from mathutils import Vector
import bpy
from itertools import pairwise
s=bpy.context.scene
g=bpy.context.evaluated_depsgraph_get()
def bounds(o):
    oe=o.evaluated_get(g)
    return [oe.matrix_world @ Vector(corner) for corner in oe.bound_box]
def ray(pt, direction):
    origin=Vector(pt)
    for i in range(5):
        hit,p,normal,_,o,_=s.ray_cast(g,origin,direction,distance=35)
        if not hit or o.name!="Stage air": return hit,p,o
        origin=p+direction*.002
    raise AssertionError("Ray trapped on nonphysical stage volume")
down=Vector((0,0,-1))
cameras=["Audience perspective","Stage from front aisle","Aisle and floor levels","At the operating desks","Seat upholstery and pivots","From the apron by the keys","Across the stepped side fronts"]
assert s.camera.name==cameras[0] and 'EEVEE' in s.render.engine
for name in cameras:
    cam=s.objects[name]
    assert cam.data.type=="PERSP"
    eye=cam.evaluated_get(g).matrix_world.translation
    hit,p,o=ray(eye,down)
    dz=eye.z-p.z
    print("CAMERA",name, o and o.name, round(dz,4), "expected",cam["standing_surface"],flush=True)
    assert hit and o.name==cam["standing_surface"] and abs(dz-1.8)<.004
seats=[o for o in s.objects if "seat_open" in o]
assert len([o for o in seats if o.name.startswith("Seat ")])==70
assert len([o for o in seats if o.name.startswith("Gallery ")])==20
assert sum(o['seat_open'] for o in seats)==1
for o in seats:
    hinge=s.objects[o.name+' · cushion hinge'].evaluated_get(g)
    assert abs(degrees(hinge.rotation_euler.x)-83*(1-o['seat_open'])) < .02, (o.name,degrees(hinge.rotation_euler.x))
assert len([o for o in s.objects if o.name.endswith(" · shared standard")])==71
for row in range(5):
    y=-2.30-1.10*row
    for center in (-2.72,2.72):
        for offset in (-.76,.00,.76):
            hit,p,o=ray((center+offset,y,2.6),down)
            assert hit and o.name==f"Carpet {row+1:02d}", (row,o.name)
for x in (-3,0,3):
    hit,p,o=ray((x,-.64,2.9),down)
    assert hit and o.name=="Clear passage across stage front",o.name
for side in ("left","right"):
    tops=[.045]+[max(p.z for p in bounds(s.objects[f"Stage-side stair {side} {i}"])) for i in range(1,6)]
    print("STEPS", side, [round(z,3) for z in tops])
    assert abs(tops[-1]-.904)<.002 and max(abs((b-a)-.1718) for a,b in pairwise(tops))<.002
bay=bpy.data.collections["FOH · rear technical bay"]
def frontmost(o):
    evaluated=o.evaluated_get(g)
    mesh=evaluated.to_mesh()
    top=max((evaluated.matrix_world@v.co).y for v in mesh.vertices)
    evaluated.to_mesh_clear()
    return top
front,ymax=max((frontmost(o),o.name) for o in bay.objects if o.type in ("MESH","CURVE") and not o.hide_render)
rear_edge=min(p.y for p in bounds(s.objects["Carpet 05"]))
width=rear_edge-front
print("REAR PASSAGE",round(width,3),"starts at",rear_edge,"frontmost",ymax,round(front,3))
assert width>=1.15
rig=s.objects["Recording camera on tripod"].evaluated_get(g)
heading=(rig.matrix_world.to_3x3()@Vector((0,-1,0))).normalized()
target=Vector((.02,5.02,rig.matrix_world.translation.z))-rig.matrix_world.translation
assert target.normalized().dot(heading)>.999
glass=s.objects["head/glass"]
lens=sum(bounds(glass),Vector())/8
piano=s.objects["Grand piano and bench"].matrix_world.translation+Vector((0,0,1.11))
direction=(piano-lens).normalized()
hit,p,obj=ray(lens+direction*.28,direction)
print("TRIPOD SIGHTLINE",tuple(round(a,3) for a in lens),obj and obj.name,tuple(round(a,3) for a in p))
assert hit and p.y>2.
slab=s.objects['Gallery slab']
clear=min(p.z for p in bounds(slab))-max(p.z for p in bounds(s.objects["Rear cross aisle"]))
assert clear>2.45
packed=[i for i in bpy.data.images if i.source=='FILE' and i.users]
assert packed and all(i.packed_file for i in packed),[(i.name,bool(i.packed_file)) for i in packed]
print("ACCEPTANCE: 90 driven chairs; 71 shared standards; both longitudinal aisles; rear passage",round(width,2),"m; headroom",round(clear,2),"m;",len(packed),"packed images; default camera",s.camera.name)

group=bpy.data.collections["Side gallery · five stepped timber fronts"]
for i in range(5):
    root=group.objects[f"Side gallery {i+1:02d}"]
    floor=root.location.z
    assert abs(floor-(2.941+.175*i))<.0001
    hit,p,obj=ray((7.17,root.location.y,floor+.32),down)
    assert hit and obj.name==f"Gallery {i+1} walking surface" and abs(p.z-floor)<.002
    assert group.objects[f"Gallery {i+1} continuous handrail"].type=="MESH"
for x,y in [(5.38,-8.51),(5.89,-8.5),(7.20,-8.5)]:
    hit,p,obj=ray((x,y,4.01),down)
    assert hit and abs(p.z-3.641)<.004,(x,y,obj.name,p.z)
assert len([o for o in s.objects if o.name.startswith("Cloud ") and "formed soffit" in o.name])==5
print("GALLERY: 5 stepped bays lead to rear gallery; side and rear walking surfaces meet; five curved ceiling clouds retained.")
