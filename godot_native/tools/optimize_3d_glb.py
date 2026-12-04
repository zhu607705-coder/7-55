#!/usr/bin/env python3
"""Build the scoped 7:55 runtime GLBs from the editable baseline (never optimize an LOD twice).

Python with NumPy and Pillow:
  python optimize_3d_glb.py --source-root ../base --output-root . --blender /path/to/Blender
  python optimize_3d_glb.py --source-root ../base --output-root . --backend meshopt
Optionally append asset stems. The CPU backend uses the repository's meshoptimizer npm package.
The Blender backend runs DECIMATE as a headless batch. Both retain source attribute tuples,
joint order, bind matrices and semantic material slots rather than round-tripping the armature.
"""
import argparse
import copy
import io
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

import numpy as np

DTYPE = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class GLB:
    def __init__(self, path):
        raw = path.read_bytes()
        magic, version, length, size, kind = struct.unpack_from("<4sIII4s", raw)
        if (magic, version, length, kind) != (b"glTF", 2, len(raw), b"JSON"):
            raise ValueError(f"Not a GLB 2 file: {path}")
        self.doc = json.loads(raw[20:20+size])
        self.bin = raw[28+size:]
        self.out = copy.deepcopy(self.doc)
        self.out.update(accessors=[], bufferViews=[], meshes=[], buffers=[{}])
        self.data = bytearray()

    def read_view(self, index):
        v = self.doc["bufferViews"][index]
        start = v.get("byteOffset", 0)
        return self.bin[start:start+v["byteLength"]]

    def read(self, index):
        a = self.doc["accessors"][index]
        v = self.doc["bufferViews"][a["bufferView"]]
        dtype = np.dtype(DTYPE[a["componentType"]])
        n = WIDTH[a["type"]]
        return np.ndarray((a["count"], n), dtype, self.bin,
                          offset=v.get("byteOffset", 0)+a.get("byteOffset", 0),
                          strides=(v.get("byteStride", n*dtype.itemsize), dtype.itemsize)).copy()

    def view(self, data):
        views = self.out["bufferViews"]
        views.append(dict(buffer=0, byteOffset=len(self.data), byteLength=len(data)))
        self.data.extend(data)
        self.data.extend(bytes(-len(self.data) % 4))
        return len(views)-1

    def accessor(self, array, bounds=False):
        a = np.ascontiguousarray(array)
        key = next(k for k, t in DTYPE.items() if a.dtype == np.dtype(t))
        shape = next(k for k, n in WIDTH.items() if n == a.shape[1])
        accessors = self.out["accessors"]
        item = dict(bufferView=self.view(a.tobytes()), count=len(a), type=shape, componentType=key)
        if bounds:
            item.update(min=a.min(axis=0).tolist(), max=a.max(axis=0).tolist())
        accessors.append(item)
        return len(accessors)-1

    def save(self, path):
        self.out["buffers"][0]["byteLength"] = len(self.data)
        s = json.dumps(self.out, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
        s += b" " * (-len(s) % 4)
        path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, len(s)+len(self.data)+28, len(s), b"JSON")
                         + s + struct.pack("<I4s", len(self.data), b"BIN\0") + self.data)


def transform(n):
    if "matrix" in n:
        return np.array(n["matrix"]).reshape(4, 4).T
    x, y, z, w = n.get("rotation", [0, 0, 0, 1])
    rotation = np.array([[1-2*y*y-2*z*z, 2*x*y-2*z*w, 2*x*z+2*y*w],
                         [2*x*y+2*z*w, 1-2*x*x-2*z*z, 2*y*z-2*x*w],
                         [2*x*z-2*y*w, 2*y*z+2*x*w, 1-2*x*x-2*y*y]])
    mat = np.eye(4)
    mat[:3, :3] = rotation @ np.diag(n.get("scale", [1]*3))
    mat[:3, 3] = n.get("translation", [0]*3)
    return mat


def images(g, profile):
    from PIL import Image
    doc = g.doc
    out = g.out
    if not doc.get("images"):
        return
    def load(i):
        return Image.open(io.BytesIO(g.read_view(doc["images"][i]["bufferView"])))
    def store(i, img, fmt, **options):
        data = io.BytesIO()
        img.save(data, fmt, **options)
        entry = copy.deepcopy(doc["images"][i])
        entry.update(bufferView=g.view(data.getvalue()), mimeType="image/"+fmt.lower())
        return entry
    if profile == "west":
        for img in out["images"]:
            img["bufferView"] = g.view(g.read_view(img["bufferView"]))
        return
    if profile == "ride":
        for i, im in enumerate(doc["images"]):
            img = load(i)
            is_color = "diffuse" in im["name"]
            if img.mode == "RGBA" and img.getextrema()[3] != (255, 255):
                raise ValueError("Albedo has non-opaque alpha; use an alpha-preserving profile")
            size = 1024 if is_color else 512
            img = img.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
            if not is_color and "normal" in im["name"]:
                normals = np.asarray(img, dtype=np.float32)/127.5-1
                normals /= np.maximum(np.linalg.norm(normals, axis=2, keepdims=True), .001)
                img = Image.fromarray(np.uint8(np.clip((normals+1)*127.5+.5, 0, 255)))
            # Lossless data maps avoid chroma subsampling of normals and independent PBR channels.
            out["images"][i] = store(i, img, "JPEG", quality=91, subsampling=0) if is_color else store(i,img,"PNG",optimize=True)
            out["images"][i]["name"] += "_lod"
        return
    # Audio desks use the same clamped sampler. Pair the corresponding albedo/ORM
    # images in a padded two-tile atlas; keep stage-box and display UVs independent.
    remap = {}
    result = []
    for i, im in enumerate(doc["images"]):
        if i in (3, 4):
            remap[i] = remap[i-3]
            continue
        img = load(i)
        if i in (0, 1):
            tiles = [load(j).convert("RGB").resize((508, 1016), Image.Resampling.LANCZOS) for j in (i, i+3)]
            pixels = [np.pad(np.asarray(t), ((4,4),(2,2),(0,0)), mode="edge") for t in tiles]
            img = Image.fromarray(np.concatenate(pixels, axis=1))
        else:
            img.thumbnail((768, 768), Image.Resampling.LANCZOS)
        remap[i] = len(result)
        result.append(store(i, img, "PNG", optimize=True))
    out["images"] = result
    for tex in out["textures"]:
        tex["source"] = remap[tex["source"]]


# Retain exact surviving source UVs, normals and skin tuples. The attribute-aware
# cost discourages seam/pose errors; the locks keep all six geometric extrema.
JS_SIMPLIFY = """
import fs from 'node:fs';
import {MeshoptSimplifier as mesh} from 'meshoptimizer';
await mesh.ready;
const [dir] = process.argv.slice(1);
const read=(name,T)=>new T(Uint8Array.from(fs.readFileSync(dir+'/'+name)).buffer);
for(const [i,job] of JSON.parse(fs.readFileSync(dir+'/jobs.json')).entries()){
 const ix=read(i+'.i',Uint32Array), pos=read(i+'.p',Float32Array), att=read(i+'.a',Float32Array);
 const [result]=mesh.simplifyWithAttributes(ix,pos,3,att,job.weights.length,job.weights,
   read(i+'.l',Uint8Array),job.target*3,job.planar?1e-8:1,job.planar || job.preserve_seams ? [] : ['Permissive']);
 fs.writeFileSync(dir+'/'+i+'.out',new Uint8Array(result.buffer,result.byteOffset,result.byteLength));
}
"""


def blender_jobs(directory):
    import bpy
    for i, job in enumerate(json.loads((directory/"jobs.json").read_text())):
        pos = np.fromfile(directory/f"{i}.p", "<f4").reshape(-1, 3)
        faces = np.fromfile(directory/f"{i}.i", "<u4").reshape(-1, 3)
        mesh = bpy.data.meshes.new("source")
        mesh.from_pydata(pos.tolist(), [], faces.tolist())
        mesh.update()
        # DECIMATE carries point-domain integers through the collapse. Reuse the
        # selected endpoint's unmodified attribute tuple (including skin weights).
        source = mesh.attributes.new("source_index", "INT", "POINT")
        source.data.foreach_set("value", np.arange(len(pos), dtype=np.int32))
        obj = bpy.data.objects.new("lod", mesh)
        bpy.context.collection.objects.link(obj)
        mod = obj.modifiers.new("Planar" if job["planar"] else "Collapse", "DECIMATE")
        if job["planar"]:
            mod.decimate_type = "DISSOLVE"
            mod.angle_limit = 1e-6
            mod.use_dissolve_boundaries = False
        else:
            mod.ratio = min(1, job["target"]/len(faces))
            mod.use_collapse_triangulate = True
            group = obj.vertex_groups.new(name="Interior")
            unlocked = np.flatnonzero(np.fromfile(directory/f"{i}.l", "u1")==0).tolist()
            group.add(unlocked, 1, "REPLACE")
            mod.vertex_group = group.name
            mod.vertex_group_factor = 100
        evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        result = evaluated.to_mesh()
        result.calc_loop_triangles()
        ids = np.empty(len(result.vertices), dtype=np.int32)
        result.attributes["source_index"].data.foreach_get("value", ids)
        tris = np.empty(len(result.loop_triangles)*3, dtype=np.int32)
        result.loop_triangles.foreach_get("vertices", tris)
        ids[tris].astype("<u4").tofile(directory/f"{i}.out")
        evaluated.to_mesh_clear()
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)


def reduce(parts, budget, planar, preserve_seams, args, directory):
    total = sum(len(idx)//3 for _, idx in parts)
    jobs = []
    for attrs, idx in parts:
        pos = attrs["POSITION"]
        weights, features = [], []
        for key, weight in (("NORMAL", .10), ("TEXCOORD_0", .25)):
            if key in attrs:
                features.append(attrs[key])
                weights += [weight]*attrs[key].shape[1]
        if "WEIGHTS_0" in attrs:
            # Dense, joint-indexed weights compare influences by bone, not by slot.
            dense = np.zeros((len(pos), int(attrs["JOINTS_0"].max())+1), np.float32)
            np.add.at(dense, (np.arange(len(pos))[:,None], attrs["JOINTS_0"]), attrs["WEIGHTS_0"])
            features.append(dense)
            weights += [.25]*dense.shape[1]
        lock = np.zeros(len(pos), dtype="u1")
        for axis in pos.T:
            lock[[axis.argmin(), axis.argmax()]] = 1
        i = len(jobs)
        pos.astype("<f4").tofile(directory/f"{i}.p")
        idx.astype("<u4").tofile(directory/f"{i}.i")
        (np.column_stack(features) if features else np.empty(0)).astype("<f4").tofile(directory/f"{i}.a")
        lock.tofile(directory/f"{i}.l")
        jobs.append(dict(weights=weights, target=max(1, int(len(idx)/3*budget/total)), planar=planar, preserve_seams=preserve_seams))
    (directory/"jobs.json").write_text(json.dumps(jobs))
    if args.backend == "meshopt":
        subprocess.run(["node", "--input-type=module", "-e", JS_SIMPLIFY, str(directory)],
                       cwd=Path(__file__).resolve().parents[2], check=True)
    else:
        subprocess.run([args.blender,"--background","--factory-startup","--python-exit-code","1",
                        "--python",str(Path(__file__).resolve()),"--","--jobs",str(directory)],check=True)
    output = []
    for i, (attrs, _) in enumerate(parts):
        idx = np.fromfile(directory/f"{i}.out", "<u4")
        ids, local = np.unique(idx, return_inverse=True)
        pos = attrs["POSITION"]
        if not (np.array_equal(pos.min(0), pos[ids].min(0)) and np.array_equal(pos.max(0), pos[ids].max(0))):
            raise ValueError("Decimator lost a coordinate extreme; original was not replaced")
        output.append(({k: v[ids] for k,v in attrs.items()},local.astype("<u4")))
    return output


def join(parts):
    keys = parts[0][0].keys()
    offset, indices = 0, []
    for attrs, idx in parts:
        if attrs.keys() != keys:
            raise ValueError("Incompatible vertex layouts")
        indices.append(idx + offset)
        offset += len(attrs["POSITION"])
    return {k: np.concatenate([a[k] for a,_ in parts]) for k in keys}, np.concatenate(indices)


def optimize(path, dest, args, tmp):
    from check_3d_budget import WEST, AUDIO, RIDE_IDS
    g = GLB(path)
    doc, out = g.doc, g.out
    profile = "west" if path.name == WEST.name else "audio" if path.name == AUDIO.name else "ride" if path.stem in RIDE_IDS else "prop"
    if doc.get("animations") or doc.get("skins") and profile != "ride":
        raise ValueError("Cannot statically batch animated geometry")
    images(g, profile)
    nodes = doc["nodes"]
    parents = {child:i for i,n in enumerate(nodes) for child in n.get("children", [])}
    worlds = {}
    def world(i):
        if i not in worlds:
            worlds[i] = (world(parents[i]) if i in parents else np.eye(4)) @ transform(nodes[i])
        return worlds[i]
    mats = doc["materials"]
    groups = {}
    owners = {}
    for i,n in enumerate(nodes):
        if "mesh" not in n:
            continue
        name = n.get("name", "")
        owner = path.stem
        local = world(i)
        if profile == "ride":
            owner, local = name, np.eye(4)
            owners[name] = i
        elif profile == "west":
            owner = "庭院与步道"
            j = i
            while j in parents:
                j = parents[j]
                if nodes[j].get("extras",{}).get("atlasId"):
                    owner = nodes[j]["name"]
                    owners[owner] = j
                    local = np.linalg.inv(world(j)) @ local
                    break
        elif profile == "audio":
            owner = name if name in {"FOH_Screen0","FOH_Screen1","LC_Screen0","LC_Screen1"} else "SB_StageBox" if name.startswith("SB_") else "FOH_Desks"
        for p in doc["meshes"][n["mesh"]]["primitives"]:
            if p.get("mode", 4) != 4 or "targets" in p:
                raise ValueError("Expected static triangles")
            attrs = {k:g.read(a) for k,a in p["attributes"].items()}
            pos = attrs["POSITION"]
            idx = g.read(p["indices"]).ravel().astype("<u4") if "indices" in p else np.arange(len(pos),dtype="<u4")
            attrs["POSITION"] = (pos @ local[:3,:3].T + local[:3,3]).astype("<f4")
            if not np.allclose(local[:3,:3], np.eye(3)):
                if "NORMAL" in attrs:
                    normals = attrs["NORMAL"] @ np.linalg.inv(local[:3,:3])
                    attrs["NORMAL"] = (normals/np.maximum(1e-12, np.linalg.norm(normals,axis=1)[:,None])).astype("<f4")
                if np.linalg.det(local[:3,:3]) < 0:
                    idx = idx.reshape(-1,3)[:,[0,2,1]].ravel()
            # Unlit shapes split the same corner across faces. Weld within each
            # authoring piece, never across separate buildings or color boundaries.
            if profile == "west":
                rows = np.column_stack(list(attrs.values()))
                _, first, inverse = np.unique(rows, axis=0, return_index=True, return_inverse=True)
                idx = inverse[idx].astype("<u4")
                attrs = {k:v[first] for k,v in attrs.items()}
            elif profile == "prop" and "TEXCOORD_0" not in attrs:
                # Non-textured primitives without a UV attribute use the glTF default.
                attrs["TEXCOORD_0"] = np.zeros((len(pos), 2), dtype="<f4")
            m = p["material"]
            if profile == "audio" and m in (0,3):
                uv = attrs["TEXCOORD_0"]
                if uv.min() < -1e-5 or uv.max() > 1.00001:
                    raise ValueError("Audio atlas UVs exceed their clamped tile")
                uv[:,0] = (uv[:,0]*508 + (514 if m==3 else 2))/1024
                uv[:,1] = (uv[:,1]*1016 + 4)/1024
                m = 0
            if profile == "audio" and m == 5:
                m = 2  # Same emissive shader; only the authoring extras/name differ.
            groups.setdefault((owner,m),[]).append((attrs,idx))
    keys = list(groups)
    parts = [join(groups[key]) for key in keys]
    if profile != "audio":
        budget = 15600 if path.stem=="campus_student_rigged" else 11900 if profile=="ride" else 5250
        parts = reduce(parts, budget, profile=="west", profile=="ride", args, tmp)
    packed, materials, mat_ids = {}, [], {}
    for (owner,m),(attrs,idx) in zip(keys,parts):
        mat = copy.deepcopy(mats[m])
        if profile == "west" and "baseColorTexture" not in mat["pbrMetallicRoughness"]:
            color = mat["pbrMetallicRoughness"].pop("baseColorFactor", [1]*4)
            attrs["COLOR_0"] = np.tile(np.asarray(color[:3],dtype="<f4"),(len(attrs["POSITION"]),1))
        signature = json.dumps(mat,sort_keys=True)
        if signature not in mat_ids:
            mat_ids[signature] = len(materials)
            materials.append(mat)
        packed.setdefault(owner,{}).setdefault(mat_ids[signature],[]).append((attrs,idx))
    out["materials"] = materials
    if profile != "ride":
        out["nodes"] = []
        out["scenes"][0]["nodes"] = []
        if profile == "west":
            root = copy.deepcopy(nodes[doc["scenes"][0]["nodes"][0]])
            root["children"] = []
            out["nodes"].append(root)
            out["scenes"][0]["nodes"] = [0]
    for owner, batches in packed.items():
        mi = len(out["meshes"])
        if profile == "ride":
            node = out["nodes"][owners[owner]]
            mesh_name = doc["meshes"][node["mesh"]].get("name",owner)
            node["mesh"] = mi
        else:
            mesh_name = owner
            node = dict(name=owner,mesh=mi)
            if owner in owners:
                j = owners[owner]
                node.update(extras=nodes[j]["extras"],matrix=world(j).T.ravel().tolist())
            ni = len(out["nodes"])
            out["nodes"].append(node)
            (out["nodes"][0]["children"] if profile=="west" else out["scenes"][0]["nodes"]).append(ni)
        mesh = dict(name=mesh_name, primitives=[])
        out["meshes"].append(mesh)
        for m, group in batches.items():
            attrs,idx = join(group)
            ids = {k:g.accessor(v,k=="POSITION") for k,v in attrs.items()}
            indices = idx.astype("<u2" if idx.max()<65536 else "<u4").reshape(-1,1)
            mesh["primitives"].append(dict(attributes=ids,indices=g.accessor(indices),material=m))
    for skin in out.get("skins",[]):
        skin["inverseBindMatrices"] = g.accessor(g.read(skin["inverseBindMatrices"]))
    candidate = tmp/"candidate.glb"
    g.save(candidate)
    from check_3d_budget import measure, limits
    r = measure(candidate)
    relative = path.relative_to(args.source_root)
    for field, limit in zip(("triangles","primitives","image_bytes"),limits(relative)):
        if r[field] > limit:
            raise ValueError(f"{relative}: {field}={r[field]} exceeds {limit}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    os.replace(candidate,dest)
    print(dest.name, r, flush=True)


def main():
    from check_3d_budget import TARGETS
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source-root",required=True,type=Path)
    p.add_argument("--output-root",required=True,type=Path)
    p.add_argument("--backend",choices=("blender","meshopt"),default="blender")
    p.add_argument("--blender",default="blender")
    p.add_argument("stems",nargs="*",choices=None)
    args=p.parse_args()
    args.source_root=args.source_root.resolve()
    args.output_root=args.output_root.resolve()
    if args.source_root==args.output_root:
        p.error("Use a distinct, recoverable source baseline")
    if set(args.stems)-{f.stem for f in TARGETS}:
        p.error("Unknown asset stem")
    for f in TARGETS:
        if args.stems and f.stem not in args.stems:
            continue
        dest=args.output_root/f
        dest.parent.mkdir(parents=True,exist_ok=True)
        with tempfile.TemporaryDirectory(dir=dest.parent) as directory:
            optimize(args.source_root/f, dest, args, Path(directory))


if __name__ == "__main__":
    if "--jobs" in sys.argv:
        blender_jobs(Path(sys.argv[sys.argv.index("--jobs")+1]))
    else:
        main()
