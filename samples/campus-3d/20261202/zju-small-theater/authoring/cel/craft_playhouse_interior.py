"""Construction and set dressing for the recital fit-out of the Playhouse sample."""
import math
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

from render_playhouse_cel import add_box, aim, area, chair, collection, empty, glow, rgb, standing_camera


ROOT = Path(__file__).resolve().parent
DECK = 0.904
REAR = 0.765


def mesh_object(group, name, verts, faces, materials, indices=(), smooth=False, parent=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for mat in materials:
        mesh.materials.append(bpy.data.materials[mat])
    for index, polygon in enumerate(mesh.polygons):
        if indices:
            polygon.material_index = indices[index]
        polygon.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    group.objects.link(obj)
    obj.parent = parent
    return obj


def section(group, name, pieces, materials, parent=None):
    """One removable architectural component, with actual seams between its constituent boards."""
    verts, faces, slots = [], [], []
    for center, size, index in pieces:
        cx, cy, cz = center
        dx, dy, dz = [v / 2 for v in size]
        start = len(verts)
        verts.extend((cx + sx * dx, cy + sy * dy, cz + sz * dz) for sx, sy, sz in
                     ((-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)))
        faces.extend(tuple(start + v for v in face) for face in
                     ((3,2,1,0),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)))
        slots.extend((index,) * 6)
    return mesh_object(group, name, verts, faces, materials, slots, parent=parent)


def tube(group, name, start, end, radius, mat, parent=None, segments=18):
    a, b = Vector(start), Vector(end)
    axis = b - a
    rot = axis.to_track_quat("Z", "Y")
    verts = []
    for base in (a, b):
        for i in range(segments):
            theta = math.tau * i / segments
            verts.append(base + rot @ Vector((radius * math.cos(theta), radius * math.sin(theta), 0)))
    faces = [(i, (i + 1) % segments, segments + (i + 1) % segments, segments + i) for i in range(segments)]
    faces.extend((tuple(reversed(range(segments))), tuple(range(segments, 2 * segments))))
    obj = mesh_object(group, name, verts, faces, [mat], smooth=True, parent=parent)
    for p in list(obj.data.polygons)[-2:]:
        p.use_smooth = False
    return obj


def cable(group, name, points, radius, mat, parent=None, cyclic=False):
    line = bpy.data.curves.new(name, "CURVE")
    line.dimensions = "3D"
    line.resolution_u = 8
    line.bevel_depth = radius
    line.bevel_resolution = 2
    spline = line.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for p, co in zip(spline.bezier_points, points):
        p.co = co
        p.handle_left_type = p.handle_right_type = "AUTO"
    spline.use_cyclic_u = cyclic
    obj = bpy.data.objects.new(name, line)
    group.objects.link(obj)
    obj.parent = parent
    line.materials.append(bpy.data.materials[mat])
    return obj


def surface(name, dark, light, roughness=.55, grain=None, sheen=0., metallic=0., cel=.55):
    """A real material response under a color-banded diffuse layer; hardware can catch highlights."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*rgb(light), 1)
    tree = mat.node_tree
    tree.nodes.clear()
    make = tree.nodes.new
    link = tree.links.new
    bsdf = make("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*rgb(light), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Sheen Weight"].default_value = sheen
    if roughness >= .68:
        bsdf.inputs["Specular IOR Level"].default_value = .19
    diffuse = make("ShaderNodeBsdfDiffuse")
    lighting = make("ShaderNodeShaderToRGB")
    band = make("ShaderNodeValToRGB")
    band.label = "Warm paper / reflected light / ink shadow"
    band.color_ramp.interpolation = "EASE"
    base, lit = rgb(dark), rgb(light)
    for i, (position, level) in enumerate(((0.,0.),(.16,.16),(.23,.38),(.50,.58),(.60,1.0),(1.,1.0))):
        if i == 0: element = band.color_ramp.elements[0]
        elif position == 1: element = band.color_ramp.elements[-1]
        else: element = band.color_ramp.elements.new(position)
        element.color = (*[lo + (hi-lo)*level for lo,hi in zip(base,lit)], 1)
    link(diffuse.outputs[0],lighting.inputs[0])
    link(lighting.outputs["Color"],band.inputs[0])
    ramp_color = band.outputs[0]
    if grain:
        geom = make("ShaderNodeNewGeometry")
        stretch = make("ShaderNodeVectorMath")
        stretch.operation = "MULTIPLY"
        stretch.inputs[1].default_value = grain
        noise = make("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 1.7
        noise.inputs["Detail"].default_value = 2.4
        noise.inputs["Roughness"].default_value = .65
        noise.inputs["Distortion"].default_value = .38
        mix = make("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = .26
        link(geom.outputs["Position"],stretch.inputs[0])
        link(stretch.outputs[0],noise.inputs["Vector"])
        link(noise.outputs["Fac"],mix.inputs[2])
        link(ramp_color,mix.inputs[1])
        ramp_color = mix.outputs[0]
        tint = make("ShaderNodeMixRGB")
        tint.blend_type = "MULTIPLY"
        tint.inputs[0].default_value = .36
        tint.inputs[1].default_value = (*lit,1)
        link(noise.outputs["Fac"],tint.inputs[2])
        link(tint.outputs[0],bsdf.inputs["Base Color"])
        bump = make("ShaderNodeBump")
        bump.inputs["Strength"].default_value = .16
        bump.inputs["Distance"].default_value = .004
        link(noise.outputs["Fac"],bump.inputs["Height"])
        link(bump.outputs["Normal"],bsdf.inputs["Normal"])
        for n,xy in ((geom,(-1020,-300)),(stretch,(-830,-300)),(noise,(-620,-300)),(bump,(-200,-430)),(tint,(-200,-690)),(mix,(-140,160))):
            n.location = xy
    flat = make("ShaderNodeEmission")
    link(ramp_color,flat.inputs["Color"])
    result = make("ShaderNodeMixShader")
    result.inputs[0].default_value = cel
    link(bsdf.outputs[0],result.inputs[1])
    link(flat.outputs[0],result.inputs[2])
    out = make("ShaderNodeOutputMaterial")
    link(result.outputs[0],out.inputs["Surface"])
    for n,xy in ((diffuse,(-760,160)),(lighting,(-570,160)),(band,(-380,160)),(bsdf,(40,-200)),(flat,(100,160)),(result,(400,80)),(out,(610,80))):
        n.location=xy
    return mat


def finishes():
    surface("Walnut veneer", "281F2B","946449",.52,(23,18,.65),cel=.45)
    surface("Walnut end grain", "31242A","AE7E55",.47,(18,19,.85),cel=.48)
    surface("Oak amber", "38262A","BB8B60",.58,(21,17,.5),cel=.44)
    surface("Ochre concert floor", "372935","B08562",.34,(22,.85,4),cel=.32)
    surface("Pale floor variation", "3B2C35","BA8C65",.34,(24,.9,4),cel=.32)
    surface("Deep floor variation", "342834","AB7C59",.34,(23,.8,4),cel=.32)
    surface("Plaster reflector", "393744","BBAD99",.80,None,cel=.54)
    surface("Shell ivory", "493F48","B7A68F",.72,None,cel=.51)
    surface("Architectural bronze", "302A34","AA8C67",.35,metallic=.55,cel=.28)
    surface("Charcoal steel", "101624","4F535E",.35,metallic=.52,cel=.32)
    surface("Acoustic shadow", "111721","343440",.96,cel=.62)
    surface("House drape garnet", "291522","9E3847",.85,(9,7,.65),.20,cel=.45)
    surface("Velvet hem", "351C26","92323D",.70,(8,6,.65),.30,cel=.45)
    surface("Wing serge", "131525","393640",.94,(12,7,.65),.10,cel=.60)
    surface("Scarlet mohair", "3E212D","BA4050",.71,(22,19,18),.38,cel=.46)
    surface("Wine welt", "452635","A35457",.68,(10,9,9),.22,cel=.51)
    surface("Canvas teal", "18272D","436064",.87,(27,25,23),.24,cel=.53)
    surface("Bag webbing", "191D28","42424A",.88,(27,19,26),cel=.54)
    surface("Seat moulded timber", "35232B","815440",.42,(29,18,.9),cel=.39)
    glow("House lamp opal","FFEACE",1.65)
    glow("Aisle lamp opal","FFD5A4",1.32)
    glow("Cue lamp opal","FDE6C5",1.90)
    glow("Egress green","49AA82",.85)
    glow("Egress pictogram","D5E8CE",1.0)


def hide(obj):
    obj.hide_render = True
    obj.hide_set(True)


def retire_stock_skin(scene):
    # Keep the structural deck, five seat tiers, navigation clearances, and named hinges.
    for obj in tuple(scene.objects):
        number = obj.name[:3]
        if number.isdigit() and (30 <= int(number) <= 50 or 147 <= int(number) <= 152):
            hide(obj)
        if obj.name.startswith(("Neutral rehearsal", "Backdrop pleat", "Oak deck board", "Deck rehearsal spike",
                                "Lantern rig hanger", "House downlight", "Ceiling transverse rib", "Balcony structural",
                                "Balcony side support", "Downstage floor monitor", "Monitor grille", "Microphone ",
                                "west proscenium panel", "east proscenium panel", "west upper acoustic", "east upper acoustic")):
            hide(obj)


def curtain(group, name, left, right, y, bottom, top, folds, mat, gather=0, hem=False, phase=0):
    nx, nz = folds * 12, 26
    def point(u,v):
        # The outer edge is anchored; the loose inner edge twists and opens at the middle.
        width = right-left
        gathering = .20*math.sin(math.tau*u + phase) + .11*math.sin(5*math.pi*u+.9)
        t = math.tau*(folds*u+gathering) + phase + .65*math.sin(3.1*v+5.1*u+phase)
        fullness = (0.073 + .034*(1-v)) * (.88+.13*math.cos(13*u+phase))
        x = left + width*u + gather*math.sin(math.pi*v)**1.35 * (u if gather < 0 else 1-u)
        depth = fullness*(math.sin(t)+.19*math.sin(2*t-.6)) + .037*math.sin(4.5*u+3.2*v)
        z = bottom + (top-bottom)*v + (1-v)**5*(.025+.022*math.sin(t-.65))
        return x, y+depth, z
    verts = [point(i/nx,j/nz) for j in range(nz+1) for i in range(nx+1)]
    faces = []
    for j in range(nz):
        for i in range(nx):
            a=j*(nx+1)+i; faces.append((a,a+1,a+nx+2,a+nx+1))
    obj=mesh_object(group,name,verts,faces,[mat],smooth=True)
    solid=obj.modifiers.new("Woven return edge","SOLIDIFY");solid.thickness=.009
    if hem:
        for rise in (.073,.086):
            p=[point(i/nx,rise/(top-bottom)) for i in range(nx+1)]
            cable(group, name+f" waist hem {rise}",[(x,py-.007,z) for x,py,z in p],.0028,"Velvet hem")
    return obj


def portal_and_stage(scene):
    group = collection(scene,"Architecture · veneered portal and apron")
    wood = ("Walnut veneer","Oak amber","Walnut end grain")
    # Wood cladding meets the hall wall; the stage stairs lead onto an unobstructed apron.
    for side,sg in (("west",-1),("east",1)):
        edge=6.03*sg
        panel_width=(8.03-6.03)/3
        pieces=[((sg*(6.03+(i+.5)*panel_width),1.44,3.12),(panel_width-.008,.13,6.16),i%3) for i in range(3)]
        section(group,side+" proscenium cheek",pieces,wood)
        add_box(group,side+" dark reveal",(edge,1.97,3.51),(.12,.95,5.20),"Acoustic shadow",.012)
        # Narrow pilasters are separate from the main curtain; no gold frame spans the side stairs.
        add_box(group,side+" portal hardwood edge",(sg*5.86,2.43,3.54),(.24,.24,5.27),"Walnut end grain",.028)
        add_box(group,side+" portal shadow mould",(sg*5.69,2.50,3.49),(.085,.18,5.17),"Charcoal steel",.012)
    section(group,"Proscenium lintel veneer", [((-7.53+i*1.005,1.83,6.05),(.997,.46,.61),i%3) for i in range(16)],wood)
    add_box(group,"Portal underside",(0,2.18,5.75),(11.86,1.02,.113),"Acoustic shadow",.015)
    for z in (5.84,6.25):
        add_box(group,"Frieze reveal "+str(z),(0,1.589,z),(15.99,.024,.022),"Architectural bronze",.004)
    for i in range(6):
        x=-5.0+i*2
        add_box(group,"Apron fascia backing "+str(i),(x,1.625,.468),(1.999,.16,.83),"Walnut veneer",.008)
        if i in (1,4):
            section(group,f"Apron return grille {i+1}",[
                ((x-1+(j+.5)/12,1.531,.49),(.073,.039,.63),0) for j in range(24)],wood)
        else:
            section(group,f"Apron removable fascia {i+1}",[
                ((x-.5+j,1.531,.49),(.989,.037,.67),0) for j in range(2)],wood)
            for j in (-.73,.73):
                add_box(group,f"Fascia flush latch {i} {j}",(x+j,1.510,.727),(.048,.007,.013),"Architectural bronze",.002)
    add_box(group,"Apron front nosing",(0,1.548,.884),(12.0,.066,.047),"Walnut end grain",.011)
    add_box(group,"Apron kick",(0,1.548,.098),(12,.09,.09),"Acoustic shadow",.006)
    for name,x in (("069-prompt-desk-with-monitor-and-cue-light",5.22),("070-stage-manager-desk-with-paging-panel",-5.22)):
        desk=scene.objects[name]
        desk.location.x,desk.location.y=x,3.63
        desk.rotation_quaternion=Quaternion((0,0,1),math.pi/2) @ desk.rotation_quaternion
    for name,dy in (("071-counterweight-frame-with-weights",.53),("073-sandbag-pile",.38),("075-flight-case",.55)):
        scene.objects[name].location.y+=dy
    # Narrow boards, staggered end joints, no thick outlines on every seam.
    planks=[]
    for col in range(96):
        x=-6+(col+.5)*.125
        start=1.55
        length=.74+(col*17%25)*.073
        while start<8.89:
            end=min(8.89,start+length)
            if end-start>.003:
                planks.append(((x,(start+end)/2,DECK-.004),(.1234,end-start-.0025,.008), (col+int(start*9))%3))
            start=end
            length=1.98+((col+int(start)*5)%9)*.105
    section(group,"Sprung floor · staggered maple boards",planks,
            ("Ochre concert floor","Pale floor variation","Deep floor variation"))
    for side,x in (("left",-5.42),("right",5.42)):
        for i in range(5):
            step=scene.objects[f"Stage-side stair {side} {i+1}"]
            step.material_slots[0].material=bpy.data.materials["Walnut veneer"]
            y=.14+i*.278; z=.045+(DECK-.045)*(i+1)/5
            step.scale.z=z/(.18*(i+1))
            step.location.z=z/2
            add_box(group,f"{side} stair edge {i+1}",(x,y+.022,z+.0008),(1.045,.035,.006),"Walnut end grain",.004)
            if i in (1,3):
                add_box(group,f"{side} step recessed bezel {i}",(x+(.39 if x>0 else -.39),y-.004,z-.073),(.085,.012,.037),"Charcoal steel",.006)
                add_box(group,f"{side} step safety lens {i}",(x+(.39 if x>0 else -.39),y-.011,z-.073),(.060,.004,.012),"Aisle lamp opal",.002)

    soft=collection(scene,"Soft goods · gathered house curtain and masking")
    curtain(soft,"Travel curtain · left",-5.82,-3.87,2.89,.914,6.12,10,"House drape garnet",-.43,True,.6)
    curtain(soft,"Travel curtain · right",3.87,5.82,2.89,.914,6.12,10,"House drape garnet",.43,True,1.9)
    curtain(soft,"House teaser",-5.85,5.85,2.94,5.16,6.28,44,"House drape garnet",phase=.75)
    for i,(y,gap,drop) in enumerate(((4.39,3.72,5.04),(6.48,3.51,4.98)),1):
        for side,sg in (("L",-1),("R",1)):
            a,b=sorted((sg*5.22,sg*gap))
            curtain(soft,f"Black leg {i} {side}",a,b,y,.924,6.37,8,"Wing serge",phase=i+sg)
        curtain(soft,f"Black border {i}",-5.88,5.88,y+.05,drop,6.37,36,"Wing serge",phase=i*.7)
    tube(soft,"House traveler track",(-5.91,2.89,6.15),(5.91,2.89,6.15),.043,"Charcoal steel")

    # Folding orchestra shell; each tower turns independently, and stands just off the floor.
    shell=collection(scene,"Recital set · folding acoustic shell")
    for i in range(5):
        x=(i-2)*1.48
        y=8.04-.17*abs(i-2)**1.7
        face=empty(shell,f"Reflector tower {i+1}",(x,y,DECK))
        face.rotation_euler.z=-math.radians(5.7*(i-2))
        add_box(shell,f"Tower {i+1} backing",(0,0,2.04),(1.50,.142,3.82),"Acoustic shadow",.016,parent=face)
        add_box(shell,f"Tower {i+1} upper face",(0,-.080,2.55),(1.486,.05,2.83),"Shell ivory",.013,parent=face,tilt=-.014)
        for j in range(7):
            add_box(shell,f"Tower {i+1} louvre {j+1}",(0,-.106,.257+j*.133),(1.484,.06,.132),
                    "Shell ivory",.008,parent=face,tilt=-.16)
        for k in (-.57,.57):
            tube(shell,f"Tower {i+1} caster {k}",(k-.030,0,.065),(k+.030,0,.065),.063,"Charcoal steel",parent=face)
    return soft


def ceiling_cloud(group, number, y0, width, z0):
    # Concentric rectangular-to-circular rings make actual light wells in a curved soffit.
    verts, faces, slots = [], [], []
    cells,n=6,48
    half_x=7.85/cells
    def soffit(x,y):
        return z0 + .19*(x/7.85)**2 + .30*((y-y0)/(width/2))**2 + .08*(y-y0)
    for cell in range(cells):
        cx=(cell+.5)*2*half_x-7.85
        def uv(i):
            t=math.tau*i/n
            c,s=math.cos(t),math.sin(t)
            m=max(abs(c),abs(s))
            return c,s,c/m*half_x,s/m*width/2
        start=len(verts)
        for ring in range(8):
            for i in range(n):
                c,s,rx,ry=uv(i)
                if ring < 4:
                    alpha=(0,.32,.65,1.)[ring]
                    x=cx+rx*(1-alpha)+.162*c*alpha; y=y0+ry*(1-alpha)+.162*s*alpha; lift=0
                else:
                    rad,lift=((.150,.014),(.123,.072),(.075,.091),(.047,.092))[ring-4]
                    x=cx+rad*c; y=y0+rad*s
                verts.append((x,y,soffit(x,y)+lift))
        for j in range(7):
            for i in range(n):
                k=(i+1)%n
                faces.append((start+j*n+i,start+(j+1)*n+i,start+(j+1)*n+k,start+j*n+k))
                slots.append(0 if j<4 else 1 if j==4 else 2)
        faces.append(tuple(start+7*n+i for i in reversed(range(n))));slots.append(3)
    obj=mesh_object(group,f"Cloud {number} · formed soffit with six lamp wells",verts,faces,
                    ["Plaster reflector","Architectural bronze","Charcoal steel","House lamp opal"],slots,smooth=True)
    # Only the perimeter has a return; adjacent formed cells have no vertical seam walls.
    for s in (-1,1):
        y=y0+s*width/2
        v=[]; f=[]
        for i in range(33):
            x=-7.85+i*15.7/32
            v.extend(((x,y,soffit(x,y)),(x,y,soffit(x,y)+.125)))
            if i: f.append((2*i-2,2*i,2*i+1,2*i-1))
        mesh_object(group,f"Cloud {number} rolled edge {s}",v,f,["Plaster reflector"],smooth=True)
    return obj


def side_gallery(scene):
    """The five projecting fronts seen on the side wall in the Wenqin concert photo."""
    group=collection(scene,"Side gallery · five stepped timber fronts")
    surface("Side gallery smoked bronze","191719","493D38",.59,metallic=.22,cel=.35)
    surface("Gallery honey elm","3A241E","BF8A4A",.53,(20,24,.65),cel=.50)
    surface("Gallery golden elm","422922","B47A3C",.54,(21,25,.60),cel=.50)
    metal="Side gallery smoked bronze"
    wall=7.84
    start=.80
    length=1.72
    floors=[]
    for i,edge in enumerate((6.24,6.35,6.32,6.44,6.47)):
        y1=start-i*length
        y0=y1-length
        z=2.941+i*.175
        floors.append(z)
        bay=empty(group,f"Side gallery {i+1:02d}",(0,(y0+y1)/2,z))
        depth=wall-edge
        add_box(group,f"Gallery {i+1} cantilever slab",((wall+edge)/2,0,-.114),
                (depth,length,.208),"Walnut end grain",.012,parent=bay)
        add_box(group,f"Gallery {i+1} walking surface",((wall+edge+.055)/2,0,-.005),
                (depth-.055,length-.002,.010),"Auditorium · tread",.003,parent=bay)
        # Wrap the veneer around the short return rather than hanging a flat sheet on the wall.
        add_box(group,f"Gallery {i+1} front backing",(edge-.014,0,.247),
                (.105,length-.025,.74),"Walnut end grain",.016,parent=bay)
        for j in range(3):
            add_box(group,f"Gallery {i+1} veneer leaf {j+1}",(edge-.073,(j-1)*(length-.035)/3,.243),
                    (.024,(length-.035)/3-.005,.70),("Gallery honey elm","Gallery golden elm","Gallery honey elm")[(j+i)%3],
                    .003,parent=bay)
        return_depth=depth if i==0 else .29
        add_box(group,f"Gallery {i+1} panel return",(edge+return_depth/2-.047,length/2-.050,.247),
                (return_depth,.104,.74),"Walnut end grain",.010,parent=bay)
        add_box(group,f"Gallery {i+1} front cap",(edge-.016,0,.628),(.135,length-.016,.036),
                "Walnut veneer",.009,parent=bay)
        for j,along in enumerate((-.76,0,.76)):
            tube(group,f"Gallery {i+1} rail upright {j+1}",(edge+.012,along,.637),(edge+.012,along,.995),
                 .014,metal,parent=bay)
        tube(group,f"Gallery {i+1} continuous handrail",(edge+.012,-length/2,.998),
             (edge+.012,length/2,.998),.022,metal,parent=bay)
        if i==0:
            tube(group,"Gallery front rail turn",(edge+.012,length/2,.998),
                 (wall,length/2,.998),.022,metal,parent=bay)
            tube(group,"Gallery tip rail post",(wall-.27,length/2,.61),
                 (wall-.27,length/2,.998),.015,metal,parent=bay)
        # The outer strip remains continuous for a person moving between the stepped bays.
        if i:
            tube(group,f"Gallery {i+1} rising rail joint",(edge+.012,length/2-.085,.998),
                 (previous_edge+.012,length/2+.085,.823),.022,metal,parent=bay)
        previous_edge=edge

    # Open the end of the existing rear balcony onto the connecting landing.
    end=start-5*length
    old=scene.objects["Gallery side parapet 1"]
    hide(old)
    add_box(group,"Gallery rear return beside opening",(5.37,-9.37,4.055),(.16,.72,.84),"Walnut veneer",.010)
    add_box(group,"Gallery corner landing",(6.54,(end-9.02)/2,floors[-1]-.114),
            (2.62,end+9.02,.208),"Walnut end grain",.012)
    add_box(group,"Gallery corner floor",(6.54,(end-9.02)/2,floors[-1]-.005),
            (2.62,end+9.02,.010),"Auditorium · tread",.003)
    add_box(group,"Gallery front corner fascia",(5.93,end+.014,floors[-1]+.309),
            (1.09,.12,.826),"Walnut end grain",.009)
    tube(group,"Rail around front corner",(5.39,end+.014,4.59),(6.485,end+.014,floors[-1]+.998),
         .022,metal)
    add_box(group,"Gallery landing rear guard",(6.53,-8.99,floors[-1]+.425),
            (2.64,.10,.86),"Walnut veneer",.012)
    tube(group,"Gallery landing rear cap",(5.26,-8.99,floors[-1]+.982),
         (7.81,-8.99,floors[-1]+.982),.022,metal)

    # Below the boxes, a separate wall-mounted rail follows the rake of the stalls.
    # Its rounded returns finish behind the side exit and clear the rear cross aisle.
    def rail_z(y): return .045+.94+(-2.22-y)*(.72/4.4)
    for k,y in enumerate((-2.31,-3.40,-4.49,-5.58,-6.67,-7.04)):
        z=rail_z(y)
        tube(group,f"Stalls handrail bracket {k}",(7.812,y,z-.104),(7.645,y,z-.104),
             .025,"Architectural bronze")
        tube(group,f"Stalls handrail saddle {k}",(7.645,y,z-.104),(7.645,y,z-.015),
             .016,"Architectural bronze")
    tube(group,"Stalls sloping handrail",(7.645,-2.19,rail_z(-2.19)),(7.645,-7.13,rail_z(-7.13)),
         .036,"Walnut end grain")
    for y in (-2.19,-7.13):
        tube(group,f"Stalls handrail return {y}",(7.645,y,rail_z(y)),(7.81,y,rail_z(y)),
             .035,"Walnut end grain")
    area(group,"Warm bounce on the side fronts",(3.20,-2.68,4.14),(7.1,-4.3,3.75),235,3.4,(1,.80,.58))


def architecture(scene):
    house = collection(scene,"House · acoustic joinery and reflector ceiling")
    for number,(y,w,z) in enumerate(((-7.00,1.65,5.72),(-4.79,1.66,5.65),(-2.59,1.65,5.58),(-.39,1.66,5.62),(1.37,1.0,5.72)),1):
        ceiling_cloud(house,number,y,w,z)
    wood=("Walnut veneer","Walnut end grain","Oak amber")
    for name,sg in (("west",-1),("east",1)):
        for bay in range(8):
            y=-9.10+bay*1.37
            # Continuous tall wood wall above the service doors; lower sections leave original door openings.
            add_box(house,f"{name} high veneer bay {bay}",(7.878*sg,y,4.08),(.12,1.355,3.95),
                    wood[(bay*5)%3],.006)
            slats=[((7.795*sg,y-.642+j*.059,3.96),(.061,.037,3.52),j%3) for j in range(23)]
            if bay%3!=1:
                section(house,f"{name} slotted acoustic face {bay}",slats,wood)
            add_box(house,f"{name} upper panel shadow line {bay}",(7.80*sg,y,2.12),(.045,1.36,.032),"Architectural bronze",.006)
            if -2.20 < y < .20:
                continue
            if name=="west" and -7.6<y<-6.30:
                continue
            for j in range(2):
                add_box(house,f"{name} dado bay {bay}.{j}",(7.855*sg,y,1.01+(j-.5)*.98),
                        (.095,1.354,.965),wood[(bay+j)%3],.008)
    # Make the side exit portals read as doors, not as dark holes in the fabric wall.
    for name,sg in (("west",-1),("east",1)):
        for y in (-1.76,-.24):
            add_box(house,f"{name} door lining {y}",(7.79*sg,y,1.16),(.18,.083,2.27),"Walnut end grain",.012)
        add_box(house,f"{name} head casing",(7.79*sg,-1.0,2.28),(.18,1.61,.079),"Walnut end grain",.012)
        x=7.756*sg
        plate=empty(house,name+" exit pictogram",(x,-1.0,2.51))
        plate.rotation_euler.z=-sg*math.pi/2
        add_box(house,name+" exit sign frame",(0,0,0),(.385,.037,.146),"Charcoal steel",.011,parent=plate)
        add_box(house,name+" exit sign field",(0,-.022,0),(.364,.007,.126),"Egress green",.006,parent=plate)
        tube(house,name+" way out arrow",(.034,-.029,.002),(.125,-.029,.002),.008,"Egress pictogram",plate)
        for sign in (-1,1):
            tube(house,name+f" arrow head {sign}",(.096,-.029,sign*.024),(.126,-.029,0),.007,"Egress pictogram",plate)
        for i,(start,end) in enumerate((((-.102,.014),(-.070,-.012)),((-.070,-.012),(-.093,-.045)),((-.071,-.012),(-.037,-.031)),((-.085,.003),(-.061,.026)),((-.061,.026),(-.035,.020)))):
            tube(house,name+f" exit figure {i}",(start[0],-.032,start[1]),(end[0],-.032,end[1]),.006,"Egress pictogram",plate)
        tube(house,name+" exit figure head",(-.101,-.035,.033),(-.101,-.028,.033),.014,"Egress pictogram",plate)
        add_box(house,name+" crash bar",(7.855*sg,-1.00,1.025),(.065,1.08,.045),"Charcoal steel",.016)
        for dy in (-.47,.47):
            add_box(house,name+f" crash bar heel {dy}",(7.91*sg,-1.0+dy,1.025),(.105,.042,.045),"Charcoal steel",.008)

    # Existing gallery sits very low over an operator's head. Raise its entire structural underside.
    balcony=collection(scene,"House · gallery and upper seating")
    add_box(balcony,"Gallery slab",(0,-8.78,3.48),(10.78,2.16,.30),"Plaster reflector",.045)
    add_box(balcony,"Gallery apron backing",(0,-7.755,3.99),(10.80,.15,1.02),"Acoustic shadow",.013)
    section(balcony,"Gallery bookmatched veneer",[
        ((-5.40+(i+.5)*.60,-7.664,3.99),(.586,.055,.93),i%3) for i in range(18)],wood)
    add_box(balcony,"Gallery cap moulding",(0,-7.75,4.464),(10.83,.23,.047),"Walnut end grain",.017)
    tube(balcony,"Gallery guard rail",(-5.39,-7.745,4.59),(5.39,-7.745,4.59),.019,"Charcoal steel")
    for i in range(11):
        x=-5.25+i*1.05
        tube(balcony,f"Gallery rail post {i}",(x,-7.745,4.46),(x,-7.745,4.59),.014,"Charcoal steel")
    for sg in (-1,1):
        x=5.24*sg
        add_box(balcony,f"Gallery side pier {sg}",(x,-9.34,1.99),(.27,.83,2.70),"Walnut veneer",.019)
        add_box(balcony,f"Gallery side parapet {sg}",(5.37*sg,-8.75,4.055),(.16,1.97,.84),"Walnut veneer",.016)
    for i in range(4):
        x=-3.72+i*2.49
        tube(balcony,f"Under-balcony recess {i}",(x,-8.04,3.314),(x,-8.04,3.338),.084,"Charcoal steel")
        tube(balcony,f"Under-balcony lens {i}",(x,-8.04,3.310),(x,-8.04,3.315),.051,"House lamp opal")
    hide(scene.objects["Rear acoustic backing"])
    add_box(balcony,"Rear technical wall",(0,-9.96,2.27),(16.02,.22,3.02),"Auditorium · wall base",.014)
    for j in range(4):
        add_box(balcony,f"Rear bay acoustic panel {j+1}",(-3.33+j*2.22,-9.836,2.12),(2.16,.045,1.14),"Acoustic shadow",.025)
    # Door apertures are left between the upper infill panels, with a separate recessed leaf in each.
    for i,(lo,hi) in enumerate(((-8.00,-5.10),(-4.10,4.10),(5.10,8.00)),1):
        add_box(balcony,f"Upper vestibule wall {i}",((lo+hi)/2,-9.96,4.85),(hi-lo,.22,2.16),"Walnut veneer",.010)
    add_box(balcony,"Upper rear transom",(0,-9.96,6.19),(16.02,.22,.52),"Walnut veneer",.008)
    for side,x in (("west",-4.60),("east",4.60)):
        add_box(balcony,f"{side} gallery door",(x,-9.965,4.84),(.952,.062,2.074),"Walnut end grain",.014)
        add_box(balcony,f"{side} gallery push bar",(x,-9.925,4.78),(.748,.047,.037),"Charcoal steel",.01)
        for k in (-.485,.485):
            add_box(balcony,f"{side} gallery door jamb {k}",(x+k,-9.920,4.85),(.030,.125,2.16),"Architectural bronze",.003)
    library={}
    for row,(y,floor) in enumerate(((-8.52,3.641),(-9.39,3.813)),1):
        add_box(balcony,f"Gallery tread {row}",(0,y,floor-.094),(10.46,.87,.188),"Auditorium · tread",.005)
        for side in (-1,1):
            for i in range(5):
                chair(balcony,f"Gallery {row}-{side:+d}-{i+1}",(side*(.84+i*.62),y,floor),False,library)
    side_gallery(scene)
    return balcony


def padded_mesh(name,width,height,depth,materials,horizontal=False):
    n=40
    def sp(val): return math.copysign(abs(val)**.59,val)
    profile=((.43,-.52),(.85,-.49),(.975,-.34),(1.,-.13),(1.,.05),(.985,.28),(.91,.46),(.63,.54),(.25,.49))
    verts, faces, slots=[],[],[]
    for scale,d in profile:
        for j in range(n):
            t=math.tau*j/n
            u,v=sp(math.cos(t)),sp(math.sin(t))
            x=.5*width*scale*u*(.97+.035*v)
            h=.5*height*scale*v
            y=depth*d + (.014 if not horizontal else .004)*u*u
            verts.append((x,h,-y) if horizontal else (x,y,h))
    for i in range(len(profile)-1):
        for j in range(n):
            k=(j+1)%n; faces.append((i*n+j,(i+1)*n+j,(i+1)*n+k,i*n+k))
            slots.append(1 if len(materials)>1 and i==4 else 0)
    faces.extend((tuple(range(n)),tuple((len(profile)-1)*n+j for j in reversed(range(n)))));slots.extend((0,0))
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    for m in materials: me.materials.append(bpy.data.materials[m])
    for i,p in enumerate(me.polygons):p.material_index=slots[i];p.use_smooth=True
    return me


def refine_seats(scene):
    # Replace linked upholstery data once; no two chairs share a transform or the opening driver.
    shaped={
        "back shell":padded_mesh("Wrapped back, continuous crown seam",.490,.572,.105,("Scarlet mohair","Wine welt")),
        "back upholstery":padded_mesh("Dished upholstered front",.457,.52,.104,("Scarlet mohair","Wine welt")),
        "left armrest":padded_mesh("Left shaped wooden arm",.056,.361,.044,("Seat moulded timber",),True),
        "right armrest":padded_mesh("Right shaped wooden arm",.056,.361,.044,("Seat moulded timber",),True),
        "cushion base":padded_mesh("Folded seat exposed timber",.466,.426,.054,("Seat moulded timber",),True),
        "cushion upholstery":padded_mesh("Seat pad, rolled front",.451,.416,.073,("Scarlet mohair","Wine welt"),True),
    }
    veneer=padded_mesh("Sculpted veneer rear inset",.403,.280,.019,("Seat moulded timber",))
    hard={}
    study=bpy.data.scenes["Seat · two positions"]
    objects=tuple(scene.objects)+tuple(study.objects)
    for obj in objects:
        if obj.type!='MESH' or " · " not in obj.name: continue
        part=obj.name.rsplit(" · ",1)[-1]
        if part in shaped:
            obj.modifiers.clear()
            obj.data=shaped[part]
        elif part in ("back inset","back piping","front piping","left hinge housing","right hinge housing"):
            obj.hide_render=True
            obj.hide_viewport=True
    for root in objects:
        if "seat_open" not in root: continue
        group=root.users_collection[0]
        rear=bpy.data.objects.new(root.name+" · moulded veneer back",veneer)
        group.objects.link(rear);rear.parent=root; rear.location=(0,-.294,.600); rear.rotation_euler.x=.13
        for side,sign in (("L",-1),("R",1)):
            k=(side,"brace")
            nm=root.name+" · "+side+" cast arm bracket"
            if k not in hard:
                yz=((-0.193,.38),(-.185,.51),(-.133,.578),(.113,.578),(.123,.562),(.027,.527),(-.059,.496),(-.083,.397))
                vv=[(sign*.255+w,y,z) for w in (-.021,.021) for y,z in yz]
                nn=len(yz)
                ff=[tuple(reversed(range(nn))),tuple(range(nn,nn*2))]+[(j,(j+1)%nn,nn+(j+1)%nn,nn+j) for j in range(nn)]
                brace=mesh_object(group,nm,vv,ff,["Charcoal steel"],parent=root)
                hard[k]=brace.data
            else:
                brace=bpy.data.objects.new(nm,hard[k]);group.objects.link(brace);brace.parent=root
            bevel=brace.modifiers.new("Casting edge","BEVEL");bevel.width=.003;bevel.segments=2
            for label, start, end, rad, mat in (
                ("pivot boss",(sign*.215,-.109,.411),(sign*.302,-.109,.411),.043,"Charcoal steel"),
                ("pivot retainer",(sign*.302,-.109,.411),(sign*.304,-.109,.411),.017,"Architectural bronze"),
                ("floor anchor",(sign*.255,-.166,.046),(sign*.255,-.166,.053),.014,"Charcoal steel"),
            ):
                key=(side,label);nm=root.name+" · "+side+" "+label
                if key not in hard:
                    item=tube(group,nm,start,end,rad,mat,parent=root)
                    hard[key]=item.data
                else:
                    item=bpy.data.objects.new(nm,hard[key]);group.objects.link(item);item.parent=root
    # A bolted row has one floor standard and arm cap between neighbours. The two
    # short pivot shafts meet that standard, but neither cushion follows the other.
    bpy.context.view_layer.update()
    rows={}
    for root in scene.objects:
        if "seat_open" in root:
            rows.setdefault(round(root.matrix_world.translation.y,3),[]).append(root)
    for row in rows.values():
        row.sort(key=lambda root:root.matrix_world.translation.x)
        for left,right in zip(row,row[1:]):
            pitch=right.matrix_world.translation.x-left.matrix_world.translation.x
            if abs(pitch-.62)>.005:
                continue  # Keep the two full end standards at a break in the bank.
            standard=empty(left.users_collection[0],left.name+" · shared standard",
                           left.location+Vector((pitch/2,0,0)),left.parent)
            for outgoing,incoming in (("right armrest","left armrest"),("right upright","left upright"),
                                      ("right foot","left foot"),("R cast arm bracket","L cast arm bracket"),
                                      ("R floor anchor","L floor anchor")):
                part=scene.objects[left.name+" · "+outgoing]
                part.parent=standard
                part.location.x-=.255
                bpy.data.objects.remove(scene.objects[right.name+" · "+incoming],do_unlink=True)
    # One weighted seat makes the pivot and the horizontal sitting surface legible at human eye height.
    seat=scene.objects["Seat 02-2-6"]
    seat["seat_open"]=1.0
    seat.update_tag()
    group=collection(scene,"Props · portable recording kit")
    bag=empty(group,"Field recorder bag",(0,.068,.493),seat)
    bag.rotation_euler.z=math.radians(-9)
    add_box(group,"Canvas equipment bag",(0,0,.092),(.285,.193,.184),"Canvas teal",.031,parent=bag)
    add_box(group,"Zip lid",(0,0,.184),(.286,.198,.032),"Canvas teal",.015,parent=bag)
    add_box(group,"Bag front pocket",(0,.102,.085),(.208,.038,.108),"Canvas teal",.012,parent=bag)
    add_box(group,"Pocket zip",(0,.123,.119),(.18,.007,.007),"Architectural bronze",.002,parent=bag)
    cable(group,"Web carry handle",[(-.081,0,.193),(-.058,-.003,.236),(.060,-.003,.236),(.081,0,.193)],.009,"Bag webbing",bag)
    cable(group,"Loose shoulder strap",[(-.142,-.012,.143),(-.174,-.020,.097),(-.150,.084,.012),
                                        (-.038,.147,.005),(.147,.109,.022),(.151,-.013,.14)],.006,"Bag webbing",bag)
    for x in (-.084,.084):
        add_box(group,f"Handle anchor {x}",(x,0,.199),(.028,.031,.007),"Bag webbing",.002,parent=bag)


def import_device(group, path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    result = sorted(set(bpy.data.objects)-before,key=lambda o:o.name)
    for obj in result:
        for owner in list(obj.users_collection):
            owner.objects.unlink(obj)
        group.objects.link(obj)
    return result


def task_lamp(group, x, y, z):
    cable(group,"Desk gooseneck",[(x,y,z),(x,y,z+.14),(x+.04,y+.01,z+.23),(x+.13,y+.005,z+.23)],.008,"Charcoal steel")
    tube(group,"Desk clamp foot",(x,y,z-.013),(x,y,z+.013),.044,"Charcoal steel")
    tube(group,"Desk lamp hood",(x+.12,y,z+.231),(x+.23,y,z+.210),.030,"Charcoal steel")
    add_box(group,"Desk task diffuser",(x+.178,y,z+.195),(.085,.023,.008),"Cue lamp opal",.003)
    area(group,"Local console wash",(x+.16,y-.02,z+.187),(x+.13,y-.24,z-.02),8,.21,(1,.82,.58))


def production_and_instrument(scene):
    recital = collection(scene,"Recital set · grand piano and pickup")
    piano=empty(recital,"Grand piano and bench",(.02,5.02,DECK+.002))
    for obj in import_device(recital,ROOT/"tevy-grand-piano-v1-blender.glb"):
        if obj.parent is None:
            obj.parent=piano
    piano.rotation_euler.z=math.radians(-67)
    lacquer=bpy.data.materials["grand_piano_lacquer"]
    tree=lacquer.node_tree
    coat=next(n for n in tree.nodes if n.type=="BSDF_PRINCIPLED")
    coat.inputs["Coat Roughness"].default_value=.22
    rough=coat.inputs["Roughness"]
    if rough.is_linked:
        tex=rough.links[0].from_socket
        clamp=tree.nodes.new("ShaderNodeMath");clamp.operation="MAXIMUM";clamp.inputs[1].default_value=.23
        tree.links.new(tex,clamp.inputs[0]);tree.links.new(clamp.outputs[0],rough)
    else:
        rough.default_value=max(.23,rough.default_value)

    piano["source"]="https://tevy.dev/models/grand-piano"
    piano["license"]="CC0-1.0; v1 LOD0, mesh and textures decoded for Blender"
    # Small condenser on a boom reaches the open side of the instrument. The cable leaves through the wing.
    base=Vector((2.05,5.12,DECK+.015))
    for i in range(3):
        a=i*math.tau/3+.3
        tip=base+Vector((.35*math.cos(a),.35*math.sin(a),.01))
        tube(recital,f"Mic tripod leg {i+1}",base+Vector((0,0,.14)),tip,.014,"Charcoal steel")
    tube(recital,"Mic stand lower tube",base,base+Vector((0,0,.89)),.021,"Charcoal steel")
    tube(recital,"Mic stand clutch",base+Vector((0,0,.83)),base+Vector((0,0,.91)),.029,"Charcoal steel")
    pivot=base+Vector((0,0,1.34))
    tube(recital,"Mic upper mast",base+Vector((0,0,.89)),pivot,.012,"Architectural bronze")
    end=pivot+Vector((-.76,-.06,.10))
    tube(recital,"Mic boom",pivot+Vector((.19,.015,-.025)),end,.012,"Charcoal steel")
    tube(recital,"Condenser body",end+Vector((-.08,0,-.13)),end,.021,"Charcoal steel")
    tube(recital,"Condenser capsule",end+Vector((-.105,0,-.166)),end+Vector((-.077,0,-.122)),.022,"Architectural bronze")
    cable(recital,"Microphone lead",[(end.x,end.y,end.z+.02),(1.60,5.06,2.23),(2.05,5.13,2.23),
                                      (2.078,5.16,1.40),(2.18,5.24,.916),(2.61,5.38,.914),
                                      (3.15,5.55,.914),(4.05,5.58,.914),(4.82,5.62,.924)],.006,"Charcoal steel")

    booth=collection(scene,"FOH · rear technical bay")
    desk=empty(booth,"FOH and lighting desks",(-.40,-9.62,REAR))
    patch=empty(recital,"Stage input box",(5.69,6.26,DECK))
    for obj in import_device(booth,ROOT.parent/"live-audio-control-kit.glb"):
        if obj.name.startswith("SB_"):
            booth.objects.unlink(obj);recital.objects.link(obj)
            if not obj.parent:obj.parent=patch
        elif not obj.parent:obj.parent=desk
    # Keep the source UV atlas, but show an actual rehearsal cue and a stereo sound check.
    for code,filename in (("LC","lighting_playback.png"),("FOH","audio_check.png")):
        mat=bpy.data.materials[f"MAT_AC_{code}_display"]
        mat.use_nodes=True
        tree=mat.node_tree;tree.nodes.clear()
        atlas=bpy.data.images.load(str(ROOT/"设备屏面"/filename))
        atlas.pack()
        image=tree.nodes.new("ShaderNodeTexImage");image.image=atlas
        emission=tree.nodes.new("ShaderNodeEmission")
        emission.inputs["Strength"].default_value=.91
        out=tree.nodes.new("ShaderNodeOutputMaterial")
        tree.links.new(image.outputs["Color"],emission.inputs["Color"])
        tree.links.new(emission.outputs[0],out.inputs["Surface"])
        for index in (0,1):
            face=scene.objects[f"{code}_Screen{index}"]
            mesh=face.data
            coords=[face.matrix_world@v.co for v in mesh.vertices]
            axis=2 if code=="LC" else 1
            xmin,xmax=min(v.x for v in coords),max(v.x for v in coords)
            ymin,ymax=min(v[axis] for v in coords),max(v[axis] for v in coords)
            vlo,vhi=((.51333,.99333),(.020,.50))[index] if code=="LC" else ((.51818,.99091),(.02727,.50))[index]
            for loop in mesh.loops:
                v=coords[loop.vertex_index]
                mesh.uv_layers.active.data[loop.index].uv=(.00769+.98462*(v.x-xmin)/(xmax-xmin),
                                                          vlo+(vhi-vlo)*(v[axis]-ymin)/(ymax-ymin))
    recording=empty(booth,"Recording camera on tripod",(3.45,-9.21,REAR))
    for obj in import_device(booth,ROOT.parent/"shoulder-camera-tripod.glb"):
        if not obj.parent:obj.parent=recording
    dx,dy=.02-recording.location.x,5.02-recording.location.y
    recording.rotation_euler.z=math.atan2(dx,-dy)
    for x in (-1.28,.43):
        # Adjustable backless perch provides a knee bay at the faders.
        center=(x,-9.58,REAR)
        tube(booth,f"Operator pedestal {x}",(x,-9.58,REAR+.025),(x,-9.58,REAR+.62),.029,"Charcoal steel")
        tube(booth,f"Operator pedestal base {x}",center,(x,-9.58,REAR+.035),.203,"Charcoal steel")
        add_box(booth,f"Operator perch {x}",(x,-9.58,REAR+.64),(.393,.328,.069),"Seat moulded timber",.032)
    task_lamp(booth,-.92,-8.83,REAR+1.095)
    area(booth,"Ceiling bounce at desks",(-2.20,-9.1,3.14),(.05,-8.96,1.77),98,1.85,(1,.87,.73))
    probe=bpy.data.lightprobes.new("Reflection · piano lacquer","SPHERE")
    probe.influence_distance=4.7
    probe.visibility_collection=recital
    probe.invert_visibility_collection=True
    probe.clip_start=.18
    probe.clip_end=15
    sphere=bpy.data.objects.new(probe.name,probe)
    recital.objects.link(sphere);sphere.location=(.09,4.52,2.32)
    return recital


def lanterns(scene):
    gear=collection(scene,"Lighting · front-of-house pipe and focused lanterns")
    tube(gear,"FOH pipe",(-6.4,-1.51,5.95),(6.4,-1.51,5.95),.033,"Charcoal steel")
    for x in (-5.85,-2.05,2.05,5.85):
        tube(gear,f"Pipe drop {x}",(x,-1.51,5.95),(x,-1.51,6.24),.015,"Charcoal steel")
    for i,(x, tx) in enumerate(((-3.05,.78),(-1.02,-.30),(1.15,.1),(3.18,-.72)),1):
        pos=Vector((x,-1.51,5.66))
        tube(gear,f"Lamp {i} clamp",(x,-1.51,5.72),(x,-1.51,5.98),.022,"Charcoal steel")
        lamp=empty(gear,f"Fresnel {i} · barrel and doors",pos)
        lamp.rotation_euler=(Vector((tx,4.9,1.61))-pos).to_track_quat("-Z","Y").to_euler()
        tube(gear,f"Lamp {i} barrel",(0,0,-.127),(0,0,.133),.109,"Charcoal steel",lamp,24)
        for j in range(4):
            z=.008+j*.033
            tube(gear,f"Lamp {i} rear cooling fin {j}",(0,0,z),(0,0,z+.008),.116,"Acoustic shadow",lamp,24)
        tube(gear,f"Lamp {i} lens barrel",(0,0,-.157),(0,0,-.128),.089,"Architectural bronze",lamp,24)
        tube(gear,f"Lamp {i} Fresnel glass",(0,0,-.160),(0,0,-.157),.074,"House lamp opal",lamp,24)
        for j in range(4):
            t=j*math.pi/2
            flap=add_box(gear,f"Lamp {i} barn door {j}",(.077*math.cos(t),.077*math.sin(t),-.18),
                         (.007,.118,.06),"Charcoal steel",.0015,parent=lamp)
            flap.rotation_euler.y=.36
            flap.rotation_euler.z=t

    for title,p,target,energy,size,color in (
        ("Softbox · piano case rim",(-2.48,5.61,4.19),(0,5.06,1.72),360,2.5,(1,.88,.73)),
        ("Softbox · keybed",(2.36,2.83,4.03),(-.2,4.86,1.65),250,1.6,(.83,.91,1)),
        ("Amber wash on portal",(-3.95,-.36,4.95),(2.30,2.87,3.65),190,2.3,(1,.65,.42)),
        ("Walnut bounce",(5.81,-5.43,4.77),(7.7,-3,3.54),130,2.8,(1,.78,.56)),
        ("Gallery reflected light",(-4.55,-6.3,3.72),(-.50,-7.68,4.12),140,2.2,(1,.84,.67)),
    ):
        area(gear,title,p,target,energy,size,color)


def fit_out(scene):
    retire_stock_skin(scene)
    finishes()
    soft=portal_and_stage(scene)
    architecture(scene)
    refine_seats(scene)
    set_group=production_and_instrument(scene)
    lanterns(scene)
    bpy.context.view_layer.update()
    cameras=scene.objects["Audience perspective"].users_collection[0]
    stage=scene.objects["Stage from front aisle"]
    stage.location.x=-3.31; stage.location.y=-1.51
    aim(stage,(-.02,5.06,2.35));stage.data.lens=27
    standing_camera(scene,cameras,"At the operating desks",-.67,-9.67,"Rear cross aisle",(1.28,-5.56,1.56),20)
    standing_camera(scene,cameras,"Seat upholstery and pivots",3.09,-1.52,"Clear passage across stage front",(1.16,-3.61,.81),33)
    # The onstage detail uses an actual floorboard hit rather than the stage's world elevation.
    graph=bpy.context.evaluated_depsgraph_get()
    down=Vector((0,0,-1))
    hit,point,_,_,floor,_=scene.ray_cast(graph,Vector((-2.18,2.56,1.81)),down)
    if hit and floor.name=="Stage air":
        hit,point,_,_,floor,_=scene.ray_cast(graph,point+down*.001,down)
    assert hit and floor.name=="Sprung floor · staggered maple boards", (floor and floor.name,tuple(point))
    standing_camera(scene,cameras,"From the apron by the keys",-2.18,2.56,floor.name,(.06,5.08,2.01),34)
    standing_camera(scene,cameras,"Across the stepped side fronts",-.88,2.16,floor.name,(4.85,-4.65,2.95),22)
    # Exclude the floor seams, wood slots and velvet folds from screen-space outlines.
    # Their thickness comes from the geometry and lighting, not black stripes.
    ink=collection(scene,"Ink · principal stage silhouettes")
    for obj in set_group.objects:
        if obj.type=="MESH" and (obj.name in ("grand-piano_body","lid_mesh","bench_mesh") or obj.name.startswith("Condenser")):
            ink.objects.link(obj)
    for o in scene.objects:
        if o.name.endswith(" · back shell") and o.name.startswith("Seat "):
            ink.objects.link(o)
    line=scene.view_layers[0].freestyle_settings.linesets[0]
    line.select_by_collection=True
    line.collection=ink
    return soft
