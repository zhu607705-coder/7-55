"""Re-light the CC0 Playhouse and build a linked flip-up auditorium chair."""

import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT.parent / "playhouse-stage-light.blend"
SCENE_FILE = ROOT / "playhouse_cel.blend"
AUDITORIUM_IMAGE = "auditorium_cel.png"
STAIR_IMAGE = "aisle_cel.png"
STAGE_IMAGE = "stage_cel.png"
STANDING_EYE_HEIGHT = 1.80
SEAT_IMAGE = "seat_open_closed.png"

PALETTE = {
    "black": "353944", "boards": "A47B58", "carpet": "52404B",
    "cream": "BCACA0", "gilt": "A78A60", "metal": "555864", "ply": "AC9075",
    "rope": "9A8770", "sky": "343147", "teal": "49435A", "velvet": "883246",
    "Seat · fabric": "9B3C4F", "Seat · piping": "A76168",
    "Seat · back shell": "423846", "Seat · structure": "414653",
    "Seat · wood armrest": "987152", "Auditorium · tread": "66515D",
    "Auditorium · riser": "463740", "Auditorium · stair nose": "A39185",
    "Auditorium · front passage": "66505B", "Stage · black masking": "353242",
    "Auditorium · wall panel": "555366", "Auditorium · trim": "6E626C",
    "Auditorium · ceiling": "333340", "Auditorium · wall base": "3C3846",
    "Stage · floor extension": "80664F", "Stage · deck oak": "927451",
    "Stage · deck oak warm": "957653", "Stage · deck oak cool": "907353",
    "Stage · wing velvet": "43364A", "Stage · cyclorama": "404D63",
    "Stage · hardware": "383644", "Stage · tape": "C9BB87",
    "Seat study · ground": "645363",
}


def rgb(hex_color):
    channels = [int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c < 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)


def toon_material(material, base):
    material.diffuse_color = (*base, 1)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    nodes.clear()
    diffuse = nodes.new("ShaderNodeBsdfDiffuse")
    diffuse.location = (-510, 0)
    lighting = nodes.new("ShaderNodeShaderToRGB")
    lighting.location = (-310, 0)
    gray = nodes.new("ShaderNodeRGBToBW")
    gray.location = (-110, 0)
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.label = "Shadow, reflected light, direct light"
    ramp.location = (80, 0)
    ramp.color_ramp.interpolation = "CONSTANT"
    shadow = tuple(c * gain + tint for c, gain, tint in zip(base, (0.24, 0.26, 0.43), (0.006, 0.007, 0.016)))
    middle = tuple(c * gain + tint for c, gain, tint in zip(base, (0.59, 0.57, 0.65), (0.010, 0.008, 0.012)))
    lit = tuple(min(1, c * gain + tint) for c, gain, tint in zip(base, (1.0, 0.92, 0.85), (0.038, 0.029, 0.017)))
    for element, position, color in zip((ramp.color_ramp.elements[0], ramp.color_ramp.elements.new(0.24), ramp.color_ramp.elements[-1]),
                                        (0.0, 0.24, 0.52), (shadow, middle, lit)):
        element.position = position
        element.color = (*color, 1)
    emission = nodes.new("ShaderNodeEmission")
    emission.location = (390, 0)
    output = nodes.new("ShaderNodeOutputMaterial")
    output.location = (590, 0)
    links.new(diffuse.outputs[0], lighting.inputs[0])
    links.new(lighting.outputs["Color"], gray.inputs[0])
    links.new(gray.outputs[0], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], emission.inputs["Color"])
    links.new(emission.outputs[0], output.inputs["Surface"])
    return material


def glow(name, color, strength):
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    nodes.clear()
    emission = nodes.new("ShaderNodeEmission")
    emission.inputs["Color"].default_value = (*rgb(color), 1)
    emission.inputs["Strength"].default_value = strength
    output = nodes.new("ShaderNodeOutputMaterial")
    material.node_tree.links.new(emission.outputs[0], output.inputs["Surface"])
    return material


def collection(scene, name):
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    return group


def add_box(group, name, center, size, material, bevel=0.018, *, parent=None, tilt=0):
    mesh = bpy.data.meshes.new(name)
    x, y, z = (side / 2 for side in size)
    verts = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z),
             (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    mesh.from_pydata(verts, [], [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5),
                               (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)])
    mesh.materials.append(bpy.data.materials[material])
    obj = bpy.data.objects.new(name, mesh)
    group.objects.link(obj)
    obj.parent = parent
    obj.location = center
    obj.rotation_euler.x = tilt
    if bevel:
        modifier = obj.modifiers.new("Rounded edges", "BEVEL")
        modifier.width, modifier.segments = bevel, 3
        modifier.harden_normals = True
    return obj


def empty(group, name, location, parent=None):
    obj = bpy.data.objects.new(name, None)
    group.objects.link(obj)
    obj.empty_display_size = 0.10
    obj.parent = parent
    obj.location = location
    return obj


def chair(group, name, location, opened, library):
    root = empty(group, name, location)
    root["seat_open"] = float(opened)
    root.id_properties_ui("seat_open").update(min=0, max=1, description="0 auto-folded, 1 sitting position")

    hinge = empty(group, f"{name} · cushion hinge", (0, -0.107, 0.411), root)
    driver = hinge.driver_add("rotation_euler", 0).driver
    driver.type = "SCRIPTED"
    variable = driver.variables.new()
    variable.name = "open_amount"
    variable.type = "SINGLE_PROP"
    variable.targets[0].id = root
    variable.targets[0].data_path = '["seat_open"]'
    driver.expression = f"{math.radians(83):.9f} * (1 - open_amount)"

    # Round the upholstered parts more than their structural mounts.
    parts = (
        ("back shell", (0, -0.244, 0.679), (0.483, 0.118, 0.560), "Seat · back shell", 0.053, root, 0.13),
        ("back upholstery", (0, -0.176, 0.680), (0.456, 0.100, 0.516), "Seat · fabric", 0.047, root, 0.13),
        ("back piping", (0, -0.139, 0.685), (0.394, 0.036, 0.450), "Seat · piping", 0.017, root, 0.13),
        ("back inset", (0, -0.124, 0.685), (0.380, 0.040, 0.435), "Seat · fabric", 0.019, root, 0.13),
        ("cushion base", (0, 0.198, 0.006), (0.459, 0.415, 0.052), "Seat · back shell", 0.023, hinge, 0),
        ("cushion upholstery", (0, 0.202, 0.049), (0.444, 0.405, 0.062), "Seat · fabric", 0.030, hinge, 0),
        ("front piping", (0, 0.390, 0.047), (0.394, 0.025, 0.031), "Seat · piping", 0.011, hinge, 0),
    )
    sides = []
    for sign, side in ((-1, "left"), (1, "right")):
        x = 0.255 * sign
        sides.extend((
            (f"{side} upright", (x, -0.131, 0.28), (0.046, 0.167, 0.56), "Seat · structure", 0.016, root, -0.08),
            (f"{side} foot", (x, -0.09, 0.023), (0.069, 0.232, 0.046), "Seat · structure", 0.012, root, 0),
            (f"{side} armrest", (x, -0.003, 0.594), (0.064, 0.368, 0.048), "Seat · wood armrest", 0.022, root, 0),
            (f"{side} hinge housing", (x, -0.109, 0.411), (0.096, 0.126, 0.091), "Seat · structure", 0.022, root, 0),
        ))
    for part, center, dims, material, radius, parent, tilt in (*parts, *sides):
        object_name = f"{name} · {part}"
        if part in library:
            obj = library[part].copy()
            obj.name = object_name
            group.objects.link(obj)
            obj.parent = parent
            obj.location = center
        else:
            obj = add_box(group, object_name, center, dims, material, radius, parent=parent, tilt=tilt)
            library[part] = obj
    return root


def remove_stock_auditorium(scene):
    # Module numbers from the upstream Playhouse scene, retained as stable asset IDs.
    ranges = ((46, 46), (51, 68), (76, 132), (145, 146))
    for obj in tuple(scene.objects):
        prefix = obj.name.split("-", 1)[0]
        if prefix.isdigit() and any(low <= int(prefix) <= high for low, high in ranges):
            obj.hide_render = True
            obj.hide_set(True)


def build_auditorium(scene, library):
    remove_stock_auditorium(scene)
    group = collection(scene, "Auditorium · stepped floor")
    chairs = collection(scene, "Auditorium · linked folding chairs")
    first_edge, row_pitch, rise = -1.75, 1.10, 0.18
    audience_half_width = 7.79
    for row_index in range(5):
        front = first_edge - row_index * row_pitch
        y = front - row_pitch / 2
        top = 0.045 + row_index * rise
        add_box(group, f"Tread {row_index + 1:02d}", (0, y, (top - 0.16) / 2),
                (2 * audience_half_width, row_pitch, top + 0.16), "Auditorium · riser", bevel=0)
        add_box(group, f"Carpet {row_index + 1:02d}", (0, y, top - 0.006),
                (2 * audience_half_width, row_pitch, 0.018), "Auditorium · tread", bevel=0.004)
        for left, right, side in ((-3.50, -1.94, "L"), (1.94, 3.50, "R")):
            add_box(group, f"{side} stair nosing {row_index + 1:02d}", ((left + right) / 2, front - 0.028, top + 0.004),
                    (right - left, 0.061, 0.023), "Auditorium · stair nose", bevel=0.008)
            edge = left + 0.11 if side == "L" else right - 0.11
            add_box(group, f"{side} marker {row_index + 1:02d}", (edge, front + 0.002, top - 0.071),
                    (0.13, 0.026, 0.038), "Step light", bevel=0.008)

        banks = ((-5.75, -5.13, -4.51, -3.89), (-1.55, -0.93, -0.31, 0.31, 0.93, 1.55), (3.89, 4.51, 5.13, 5.75))
        for bank_index, bank in enumerate(banks):
            row = empty(chairs, f"Row {row_index + 1:02d} · section {bank_index + 1}", (0, y, top + 0.004))
            for index, x in enumerate(bank):
                seat = chair(chairs, f"Seat {row_index + 1:02d}-{bank_index + 1}-{index + 1}", (x, 0, 0), False, library)
                seat.parent = row

    top_rear = 0.045 + 4 * rise
    add_box(group, "Rear cross aisle", (0, -8.55, (top_rear - 0.16) / 2),
            (2 * audience_half_width, 2.60, top_rear + 0.16), "Auditorium · tread", bevel=0.018)
    add_box(group, "Clear passage across stage front", (0, -0.11, -0.045),
            (2 * audience_half_width, 3.28, 0.18), "Auditorium · front passage", bevel=0.012)
    for x, side in ((-5.42, "left"), (5.42, "right")):
        for index in range(5):
            top = 0.18 * (index + 1)
            front = 0.14 + index * 0.278
            add_box(group, f"Stage-side stair {side} {index + 1}", (x, (front + 1.56) / 2, top / 2),
                    (1.05, 1.56 - front, top), "boards", bevel=0.012)


def build_stage(scene):
    stage = collection(scene, "Stage · apron, wings and upstage")
    # Keep the original curtain assembly and draw the two traveling leaves open.
    curtain = "039-house-tabs-on-track-open"
    for suffix in ("/0", "/1"):
        scene.objects[curtain + suffix].scale.x *= 1.30
    for side, direction in (("left", -1), ("right", 1)):
        leaf = scene.objects[f"{curtain}/tab-{side}"]
        for suffix in ("/black", "/gilt"):
            trim = scene.objects[leaf.name + suffix]
            trim_world = trim.matrix_world.copy()
            trim.parent = leaf
            trim.matrix_world = trim_world
        leaf.location.x += direction * 0.94

    # Stagger the two pairs of masking legs and the borders above them.
    for module, distance in (
        ("040-stage-leg-drape", 0.42), ("041-stage-leg-drape", 0.42),
        ("042-stage-border-drape", 0.42),
        ("043-stage-leg-drape", 1.05), ("044-stage-leg-drape", 1.05),
        ("045-stage-border-drape", 1.05),
    ):
        rig = scene.objects[module]
        rig.location.y += distance
        if "border" in module:
            rig.location.z += 0.53
        for part in rig.children:
            if part.type == "MESH" and part.name.endswith("/0"):
                part.material_slots[0].link = "OBJECT"
                part.material_slots[0].material = bpy.data.materials["Stage · wing velvet"]

    # The stock deck stops at Y=7. Continue it to the upstage wall in real space.
    add_box(stage, "Upstage deck extension", (0, 7.96, 0.47),
            (12.0, 1.92, 0.86), "Stage · floor extension", bevel=0)
    deck_finishes = ("Stage · deck oak", "Stage · deck oak warm", "Stage · deck oak cool")
    for index in range(30):
        x = -5.80 + index * 0.40
        seam = 4.1 + ((index * 3) % 7) * 0.31
        for part, (start, end) in enumerate(((2.0, seam), (seam + 0.006, 8.89)), 1):
            add_box(stage, f"Oak deck board {index + 1:02d}.{part}", (x, (start + end) / 2, 0.9015),
                    (0.396, end - start, 0.005), deck_finishes[(index * 7 + part) % 3], bevel=0)
    for i in (-5, -4, -3, 3, 4, 5):
        x = i * 0.69
        add_box(stage, f"Deck rehearsal spike {i:+03d}", (x, 4.37 + abs(i) * 0.08, 0.903),
                (0.067, 0.026, 0.003), "Stage · tape", bevel=0)

    add_box(stage, "Recessed blue-gray backcloth", (0, 8.78, 3.58),
            (9.70, 0.13, 5.36), "Stage · cyclorama", bevel=0.025)
    for side, sign in (("left", -1), ("right", 1)):
        add_box(stage, f"{side} stage wall return", (5.99 * sign, 5.69, 3.94),
                (0.24, 6.44, 6.08), "Stage · black masking", bevel=0.024)
        add_box(stage, f"{side} upstage masking return", (5.53 * sign, 8.68, 3.64),
                (1.41, 0.17, 5.48), "Stage · black masking", bevel=0.027)
    add_box(stage, "Stage overhead black-box ceiling", (0, 5.78, 6.99),
            (12.24, 6.37, 0.26), "Stage · black masking", bevel=0.024)

    # Two independent rehearsal props give a human scale without blocking the stage.
    monitor = add_box(stage, "Downstage floor monitor", (-1.64, 2.83, 0.996),
                      (0.49, 0.32, 0.19), "Stage · hardware", bevel=0.018, tilt=0.22)
    add_box(stage, "Monitor grille", (0, 0.051, 0.099), (0.41, 0.208, 0.018),
            "metal", bevel=0.009, parent=monitor)
    stand = empty(stage, "Rehearsal microphone", (0.42, 5.12, 0.90))
    add_box(stage, "Microphone base", (0, 0, 0.027), (0.33, 0.27, 0.054),
            "Stage · hardware", bevel=0.024, parent=stand)
    add_box(stage, "Microphone stand shaft", (0, 0, 0.712), (0.026, 0.026, 1.39),
            "Stage · hardware", bevel=0.012, parent=stand)
    add_box(stage, "Microphone head", (0, -0.035, 1.41), (0.045, 0.18, 0.048),
            "metal", bevel=0.022, parent=stand, tilt=-0.23)


def enclose_auditorium(scene):
    group = collection(scene, "Auditorium · wall and ceiling")
    add_box(group, "Auditorium ceiling", (0, -4.07, 6.39), (16.28, 11.78, 0.27), "Auditorium · ceiling", 0.045)
    add_box(group, "Rear acoustic backing", (0, -9.96, 3.60), (16.04, 0.22, 5.68), "Auditorium · wall base", 0.031)
    for sign, name in ((-1, "west"), (1, "east")):
        x = 8.02 * sign
        add_box(group, f"{name} upper wall", (x, -4.08, 5.43), (0.23, 11.76, 1.80), "Auditorium · wall base", 0.025)
        add_box(group, f"{name} rear wall extension", (x, -8.95, 2.41), (0.24, 1.93, 4.53), "Auditorium · wall base", 0.023)
        add_box(group, f"{name} proscenium return", (7.075 * sign, 1.68, 3.14),
                (1.95, 0.29, 6.19), "Auditorium · wall base", 0.038)
        for i in range(3):
            add_box(group, f"{name} proscenium panel {i + 1}", ((6.43 + i * 0.63) * sign, 1.49, 3.64),
                    (0.53, 0.10, 3.77), "Auditorium · wall panel", 0.044)
        for i in range(7):
            add_box(group, f"{name} upper acoustic panel {i + 1}", ((x - sign * 0.16), 0.83 - 1.43 * i, 5.30),
                    (0.11, 1.19, 1.16), "Auditorium · wall panel", 0.033)
        add_box(group, f"{name} ceiling cove", (7.79 * sign, -4.09, 5.98), (0.29, 11.33, 0.18), "Auditorium · trim", 0.026)
    add_box(group, "Balcony structural soffit", (0, -8.95, 2.75), (9.01, 2.03, 0.28), "Auditorium · ceiling", 0.024)
    for x in (-4.45, 4.45):
        add_box(group, f"Balcony side support {x}", (x, -8.84, 1.72),
                (0.22, 0.63, 1.92), "Auditorium · wall panel", 0.030)
    for y in (-1.56, -4.38, -7.18):
        add_box(group, f"Ceiling transverse rib {y}", (0, y, 6.15), (15.67, 0.19, 0.27), "Auditorium · trim", 0.026)
        for x in (-6.51, 6.51):
            add_box(group, f"House downlight {x} {y}", (x, y, 5.99), (0.38, 0.22, 0.07), "Step light", 0.013)
    for x in (-3.72, 0.0, 3.72):
        add_box(group, f"Lantern rig hanger {x}", (x, -2.6, 5.80),
                (0.054, 0.062, 1.13), "metal", bevel=0.006)


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def add_camera(group, name, position, target, lens, ortho=None):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    if ortho is not None:
        data.type, data.ortho_scale = "ORTHO", ortho
    obj = bpy.data.objects.new(name, data)
    group.objects.link(obj)
    obj.location = position
    aim(obj, target)
    return obj


def standing_camera(scene, group, name, x, y, floor_name, target, lens):
    floor = scene.objects[floor_name]
    corners = [floor.matrix_world @ Vector(point) for point in floor.bound_box]
    assert min(p.x for p in corners) < x < max(p.x for p in corners)
    assert min(p.y for p in corners) < y < max(p.y for p in corners)
    eye_z = max(p.z for p in corners) + STANDING_EYE_HEIGHT
    camera = add_camera(group, name, (x, y, eye_z), target, lens)
    camera["standing_surface"] = floor_name
    camera["height_above_floor_m"] = STANDING_EYE_HEIGHT
    return camera


def area(group, name, position, target, energy, size, color):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.size, data.color = energy, size, color
    light = bpy.data.objects.new(name, data)
    group.objects.link(light)
    light.location = position
    aim(light, target)


def settings(scene, background):
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = 1600, 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.world = bpy.data.worlds.new(scene.name + " environment")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (*rgb(background), 1)
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1
    scene.eevee.taa_render_samples = 64


def choose_outlines(scene, thickness):
    scene.render.use_freestyle = True
    line_sets = scene.view_layers[0].freestyle_settings.linesets
    outline = line_sets[0] if len(line_sets) else line_sets.new("Visible object contour")
    if outline.linestyle is None:
        outline.linestyle = bpy.data.linestyles.new("Soft charcoal")
    outline.select_crease = False
    outline.select_border = True
    outline.select_silhouette = True
    outline.select_external_contour = True
    outline.linestyle.thickness = thickness
    outline.linestyle.color = rgb("282431")
    outline.linestyle.alpha = 0.60


def render(scene, camera, filename):
    scene.camera = camera
    scene.render.filepath = str(ROOT / filename)
    bpy.ops.render.render(scene=scene.name, write_still=True)


def main():
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    scene = bpy.context.scene
    scene.name = "Playhouse · Cel auditorium"
    for obj in tuple(scene.objects):
        if obj.type in {"LIGHT", "CAMERA"}:
            bpy.data.objects.remove(obj, do_unlink=True)
    for name, color in PALETTE.items():
        toon_material(bpy.data.materials.get(name) or bpy.data.materials.new(name), rgb(color))
    glow("glow", "F4C188", 0.90)
    glow("Step light", "FFBF7C", 1.6)
    library = {}
    build_auditorium(scene, library)
    enclose_auditorium(scene)
    build_stage(scene)
    bpy.context.view_layer.update()

    lights = collection(scene, "Cel lighting and cameras")
    main_camera = standing_camera(scene, lights, "Audience perspective", -2.43, -7.02,
                                  "Carpet 05", (-0.23, 3.26, 2.46), 18.5)
    stage_camera = standing_camera(scene, lights, "Stage from front aisle", 2.38, -1.45,
                                   "Clear passage across stage front", (0.10, 4.40, 2.78), 18.0)
    stair_camera = standing_camera(scene, lights, "Aisle and floor levels", -6.7, -1.40,
                                   "Clear passage across stage front", (0.8, -5.32, 1.51), 20)
    area(lights, "Soft house fill", (-5.8, -5.3, 4.8), (0.6, -3.35, 0.60), 950, 8.5, (0.75, 0.81, 1))
    area(lights, "Aisle side light", (5.8, -2.3, 4.8), (0, -5.8, 0.9), 720, 6, (1, 0.92, 0.88))
    area(lights, "Warm stage front", (1.6, 0.2, 5.8), (0, 4.4, 1.8), 2100, 4.8, (1, 0.90, 0.78))
    area(lights, "Crosslight on the wings", (-3.2, 4.7, 5.65), (1.5, 5.5, 1.3), 550, 2.3, (0.82, 0.86, 1.0))
    area(lights, "Recessed wash on backcloth", (-0.85, 7.30, 5.55), (-0.65, 8.78, 2.5),
         380, 4.4, (0.72, 0.80, 1.0))
    area(lights, "Backlight on rehearsal mic", (1.9, 6.5, 4.3), (0.15, 4.9, 1.5),
         400, 1.8, (0.91, 0.85, 1.0))
    area(lights, "Quiet ceiling rim", (0, -5.6, 4.95), (0, -1.0, 6.24), 325, 5.3, (0.8, 0.89, 1))
    settings(scene, "211E2B")
    choose_outlines(scene, 0.85)
    scene.camera = main_camera
    for screen in bpy.data.screens:
        if screen.name == "Layout":
            for panel in screen.areas:
                if panel.type == "VIEW_3D":
                    panel.spaces.active.region_3d.view_perspective = "CAMERA"
    scene.render.filepath = f"//{AUDITORIUM_IMAGE}"

    study = bpy.data.scenes.new("Seat · two positions")
    group = collection(study, "Fold-up chair examples")
    chair(group, "Closed · unoccupied", (-0.47, 0, 0), False, library)
    chair(group, "Open · seated", (0.47, 0, 0), True, library)
    floor_material = bpy.data.materials["Seat study · ground"]
    floor_ramp = next(node for node in floor_material.node_tree.nodes if node.type == "VALTORGB")
    floor_ramp.color_ramp.interpolation = "EASE"
    floor_ramp.color_ramp.elements[0].color = (*rgb("514858"), 1)
    floor_ramp.color_ramp.elements[1].color = (*rgb("62576A"), 1)
    floor_ramp.color_ramp.elements[2].color = (*rgb("6D6172"), 1)
    add_box(group, "Floor plane", (0, 0, -0.045), (200, 200, 0.085), "Seat study · ground", bevel=0)
    study_camera = add_camera(group, "Seat forms", (1.9, 4.1, 1.95), (0, 0, 0.51), 45, ortho=2.70)
    area(group, "Seat key", (1.3, 2.7, 3.6), (0, 0.1, 0.57), 490, 3, (1, 0.91, 0.81))
    area(group, "Seat rim", (-2.4, -1.15, 2.0), (0, 0, 0.57), 245, 2.1, (0.80, 0.87, 1))
    settings(study, "39333F")
    choose_outlines(study, 0.85)
    study.camera = study_camera
    study.render.filepath = f"//{SEAT_IMAGE}"

    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SCENE_FILE))
    views = {
        "auditorium": (scene, main_camera, AUDITORIUM_IMAGE),
        "stage": (scene, stage_camera, STAGE_IMAGE),
        "stairs": (scene, stair_camera, STAIR_IMAGE),
        "seat": (study, study_camera, SEAT_IMAGE),
    }
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for key in args or views:
        render(*views[key])


if __name__ == "__main__":
    main()
