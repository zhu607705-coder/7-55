"""Render the approved Playhouse layout as a finished Blender cel sequence."""

import argparse
import math
from pathlib import Path
import sys

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_playhouse_cel import add_box, collection, empty, glow, rgb
from craft_playhouse_interior import fit_out

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "playhouse_cel.blend"
DESTINATION = ROOT / "成片"
SHOTS = {
    "auditorium": ("Audience perspective", "01_观众席.png"),
    "stage": ("Stage from front aisle", "02_台前.png"),
    "aisle": ("Aisle and floor levels", "03_排阶.png"),
    "booth": ("At the operating desks", "04_后排工作位.png"),
    "seats": ("Seat upholstery and pivots", "05_翻椅细部.png"),
    "onstage": ("From the apron by the keys", "06_台上近景.png"),
    "gallery": ("Across the stepped side fronts", "07_侧墙挑台.png"),
}

# Indirect, bounced and direct-light colors stay editable per surface.
COLORS = {
    "velvet": ("391829", "762B47", "C25F65"),
    "gilt": ("3E2D3D", "886143", "CB9C6C"),
    "boards": ("483246", "A36C48", "EEC18B"),
    "Stage · deck oak": ("4B3848", "A77354", "F0C99B"),
    "Stage · deck oak warm": ("4D3948", "AE7854", "F4CC9B"),
    "Stage · deck oak cool": ("493746", "A36F54", "ECC498"),
    "Stage · wing velvet": ("222031", "44374F", "7A5667"),
    "Stage · cyclorama": ("101622", "1B2431", "30394B"),
    "Stage · black masking": ("14172A", "2C3147", "424662"),
    "Stage · hardware": ("161B2C", "333748", "6B6872"),
    "Stage · tape": ("574947", "B69B6E", "EBD3A6"),
    "black": ("151B2A", "303549", "505875"),
    "metal": ("202637", "434957", "A9A0A0"),
    "cream": ("35324B", "6E6B7E", "B5ADC0"),
    "Seat · fabric": ("311928", "69344D", "BC687D"),
    "Seat · piping": ("422437", "86546D", "C78794"),
    "Seat · back shell": ("202237", "42415B", "7A6278"),
    "Seat · structure": ("171D2E", "383F56", "747F92"),
    "Seat · wood armrest": ("382B39", "765445", "C99668"),
    "Auditorium · ceiling": ("181C2F", "2A3048", "424D65"),
    "Auditorium · wall base": ("1B2336", "33394F", "555D78"),
    "Auditorium · wall panel": ("293046", "454B66", "737C98"),
    "Auditorium · trim": ("23283B", "44445B", "757993"),
    "Auditorium · tread": ("262339", "434057", "766477"),
    "Auditorium · riser": ("201D2E", "373044", "554657"),
    "Auditorium · stair nose": ("413745", "76666B", "BE9590"),
    "Auditorium · front passage": ("29243A", "484054", "756074"),
    "carpet": ("292238", "46394C", "6C5367"),
}

# Each finish uses the world position so the grain scale holds for every linked instance.
TEXTURES = {
    "velvet": ((2.8, 2.8, 0.20), 1.3, 0.20),
    "Stage · wing velvet": ((5.0, 5.0, 0.36), 1.3, 0.17),
    "Stage · cyclorama": ((0.5, 0.15, 0.73), 1.2, 0.10),
    "Stage · deck oak": ((12.0, 0.31, 3.0), 1.35, 0.25),
    "Stage · deck oak warm": ((12.0, 0.31, 3.0), 1.35, 0.25),
    "Stage · deck oak cool": ((12.0, 0.31, 3.0), 1.35, 0.25),
    "boards": ((12.0, 0.31, 3.0), 1.35, 0.24),
    "Seat · fabric": ((8.9, 5.4, 7.2), 1.47, 0.22),
    "Auditorium · wall panel": ((5.1, 5.1, 5.1), 1.6, 0.19),
    "Auditorium · tread": ((8.0, 8.0, 1.0), 1.8, 0.19),
    "Auditorium · front passage": ((8.0, 8.0, 1.0), 1.8, 0.17),
}

SPOT_FOCUS = (0.05, 4.82, 0.904)
LIGHT_TRIMS = {
    "Soft house fill": (350, 7.2, (0.62, 0.75, 1.0)),
    "Aisle side light": (360, 5.7, (0.76, 0.79, 1.0)),
    "Warm stage front": (460, 4.5, (1.0, 0.83, 0.69)),
    "Crosslight on the wings": (215, 2.8, (0.72, 0.81, 1.0)),
    "Recessed wash on backcloth": (72, 3.4, (0.62, 0.76, 1.0)),
    "Backlight on rehearsal mic": (190, 2.0, (0.88, 0.82, 1.0)),
    "Quiet ceiling rim": (240, 5.3, (0.8, 0.89, 1.0)),
}


def apply_finish(name, colors):
    material = bpy.data.materials[name]
    tree = material.node_tree
    ramp = next(n for n in tree.nodes if n.type == "VALTORGB")
    for element in list(ramp.color_ramp.elements)[1:-1]:
        ramp.color_ramp.elements.remove(element)
    first, last = ramp.color_ramp.elements[0], ramp.color_ramp.elements[-1]
    thresholds = (0.11, 0.31) if name.startswith(("Seat", "Auditorium")) else (0.17, 0.47)
    if name == "Stage · cyclorama":
        thresholds = (0.21, 0.58)
    low, high = thresholds
    # A narrow transition at each break keeps the color bands but avoids stair-stepped penumbrae.
    ramp.color_ramp.interpolation = "LINEAR"
    stops = ((0.0, colors[0]), (low - .04, colors[0]), (low + .04, colors[1]),
             (high - .05, colors[1]), (high + .04, colors[2]), (1.0, colors[2]))
    for index, (position, color) in enumerate(stops):
        element = first if index == 0 else last if index == len(stops) - 1 else ramp.color_ramp.elements.new(position)
        element.position = position
        element.color = (*rgb(color), 1)
    material.diffuse_color = (*rgb(colors[1]), 1)

    if name not in TEXTURES:
        return
    frequency, scale, weight = TEXTURES[name]
    geom = tree.nodes.new("ShaderNodeNewGeometry")
    geom.location = (-510, -270)
    stretch = tree.nodes.new("ShaderNodeVectorMath")
    stretch.operation = "MULTIPLY"
    stretch.inputs[1].default_value = frequency
    stretch.location = (-305, -270)
    texture = tree.nodes.new("ShaderNodeTexNoise")
    texture.label = "Restrained directional surface grain"
    texture.inputs["Scale"].default_value = scale
    texture.inputs["Detail"].default_value = 1.65
    texture.inputs["Roughness"].default_value = 0.56
    texture.location = (-90, -270)
    grain = tree.nodes.new("ShaderNodeMapRange")
    grain.inputs["To Min"].default_value = 0.55
    grain.inputs["To Max"].default_value = 1.30
    grain.location = (100, -270)
    mix = tree.nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = weight
    mix.location = (380, 0)
    emission = next(n for n in tree.nodes if n.type == "EMISSION")
    output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
    emission.location, output.location = (570, 0), (770, 0)
    tree.links.new(geom.outputs["Position"], stretch.inputs[0])
    tree.links.new(stretch.outputs["Vector"], texture.inputs["Vector"])
    tree.links.new(texture.outputs["Fac"], grain.inputs["Value"])
    tree.links.new(ramp.outputs["Color"], mix.inputs[1])
    tree.links.new(grain.outputs["Result"], mix.inputs[2])
    tree.links.new(mix.outputs[0], emission.inputs["Color"])


def rehearsal_lighting(scene):
    for name, (power, size, color) in LIGHT_TRIMS.items():
        light = scene.objects[name].data
        light.energy = power
        light.size = size
        light.color = color
        light.volume_factor = 0.0
    group = collection(scene, "Finish · rehearsal light and air")
    data = bpy.data.lights.new("Warm rehearsal special", "SPOT")
    data.energy = 1750
    data.color = (1.0, 0.74, 0.42)
    data.spot_size = math.radians(43)
    data.spot_blend = 0.57
    data.shadow_soft_size = 0.14
    key = bpy.data.objects.new(data.name, data)
    group.objects.link(key)
    key.location = (-1.41, 3.85, 5.72)
    focus = empty(group, "Rehearsal pool focus", SPOT_FOCUS)
    tracking = key.constraints.new("TRACK_TO")
    tracking.target = focus
    tracking.track_axis = "TRACK_NEGATIVE_Z"
    tracking.up_axis = "UP_Y"
    # Haze is confined to the stage. The audience room stays clear and quiet.
    air = bpy.data.materials.new("Stage · subtle haze")
    air.use_nodes = True
    tree = air.node_tree
    tree.nodes.clear()
    scatter = tree.nodes.new("ShaderNodeVolumeScatter")
    scatter.inputs["Color"].default_value = (0.81, 0.87, 0.98, 1)
    grid = tree.nodes.new("ShaderNodeVolumeInfo")
    density = tree.nodes.new("ShaderNodeMath")
    density.operation = "MULTIPLY"
    density.inputs[1].default_value = 0.0036
    tree.links.new(grid.outputs["Density"], density.inputs[0])
    tree.links.new(density.outputs[0], scatter.inputs["Density"])
    scatter.inputs["Anisotropy"].default_value = 0.18
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(scatter.outputs[0], output.inputs["Volume"])
    # A fog grid leaves the piano visible to Freestyle. Rendering the surface of
    # the bounding box would cut off every ink stroke from outside the stage.
    bounds = add_box(group, "Stage air", (0, 5.22, 3.80), (11.72, 6.90, 5.74), air.name, bevel=0)
    bounds.display_type = "WIRE"
    bounds.hide_select = True
    bounds.hide_render = True
    bounds.hide_set(True)
    volume_data = bpy.data.volumes.new("Atmosphere above the stage")
    volume_data.materials.append(air)
    volume = bpy.data.objects.new(volume_data.name, volume_data)
    group.objects.link(volume)
    mask = volume.modifiers.new("Keep the house air clear", "MESH_TO_VOLUME")
    mask.object = bounds
    mask.resolution_mode = "VOXEL_AMOUNT"
    mask.voxel_amount = 80
    mask.interior_band_width = 0.20
    mask.density = 1.0
    scene.eevee.volumetric_samples = 96
    scene.eevee.volumetric_tile_size = "4"
    scene.eevee.use_volumetric_shadows = True

    # Keep stair lights readable while giving the overhead stage hardware an independent practical material.
    glow("Step light", "FFCE92", 1.65)
    glow("glow", "F6CB86", 1.55)
    fixture = glow("Stage · overhead lantern glass", "FFE1A8", 2.15)
    for obj in scene.objects:
        if obj.name.startswith(("151-lighting-bar", "152-lighting-bar")):
            for slot in obj.material_slots:
                if slot.material and slot.material.name == "glow":
                    slot.link = "OBJECT"
                    slot.material = fixture


def set_compositor(scene):
    tree = bpy.data.node_groups.new("Finish · practical highlight bloom", "CompositorNodeTree")
    scene.compositing_node_group = tree
    tree.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    layers = tree.nodes.new("CompositorNodeRLayers")
    layers.scene = scene
    layers.location = (-290, 20)
    glare = tree.nodes.new("CompositorNodeGlare")
    glare.location = (-30, 20)
    glare.inputs["Type"].default_value = "Fog Glow"
    glare.inputs["Quality"].default_value = "High"
    glare.inputs["Threshold"].default_value = 1.32
    glare.inputs["Strength"].default_value = 0.25
    glare.inputs["Size"].default_value = 0.31
    output = tree.nodes.new("NodeGroupOutput")
    output.location = (250, 20)
    tree.links.new(layers.outputs["Image"], glare.inputs["Image"])
    tree.links.new(glare.outputs["Image"], output.inputs["Image"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("shots", nargs="*", metavar="SHOT", help=", ".join(SHOTS))
    parser.add_argument("--preview", type=Path, help="Write half-size proofs to a separate folder without saving over the final project.")
    parser.add_argument("--final-dir", type=Path, default=DESTINATION, help="Destination for the editable scene and full-size stills.")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if invalid := set(args.shots) - set(SHOTS):
        parser.error("unknown shot: " + ", ".join(sorted(invalid)))
    destination = args.preview or args.final_dir
    destination.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    scene = bpy.context.scene
    scene.name = "剧场 · 排练前"
    for name, colors in COLORS.items():
        apply_finish(name, colors)
    rehearsal_lighting(scene)
    fit_out(scene)
    set_compositor(scene)
    scene.view_settings.view_transform="AgX"
    scene.view_settings.look="AgX - Medium High Contrast"
    scene.view_settings.exposure=-.30
    scene.render.resolution_x, scene.render.resolution_y = 2560, 1440
    scene.render.resolution_percentage = 50 if args.preview else 100
    scene.render.image_settings.color_depth = "8"
    scene.eevee.taa_render_samples = 48 if args.preview else 144
    # The overlapping house and stage lights use up to ~5,000 shadow pages at 1440p.
    scene.eevee.shadow_pool_size = "1536"
    style = scene.view_layers[0].freestyle_settings.linesets[0].linestyle
    style.thickness = 1.28
    style.color = rgb("241B33")
    style.alpha = 0.68
    scene.camera = scene.objects[SHOTS["auditorium"][0]]
    scene.render.filepath = "//" + SHOTS["auditorium"][1]
    bpy.ops.object.select_all(action="DESELECT")
    if not args.preview:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.file.pack_all()
        for bitmap in bpy.data.images:
            if bitmap.packed_file and bitmap.filepath:
                bitmap.filepath_raw = "//" + Path(bitmap.filepath).name
                for resource in bitmap.packed_files:
                    resource.filepath = bitmap.filepath_raw
        for panel in bpy.data.screens["Layout"].areas:
            if panel.type=="VIEW_3D":
                panel.spaces.active.shading.type="RENDERED"
                panel.spaces.active.region_3d.view_perspective="CAMERA"
        bpy.ops.wm.save_as_mainfile(filepath=str(destination / "剧场_排练前.blend"), relative_remap=False)
    for name in args.shots or SHOTS:
        camera, image = SHOTS[name]
        scene.camera = scene.objects[camera]
        scene.render.filepath = str(destination / image)
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
