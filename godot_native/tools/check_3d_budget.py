#!/usr/bin/env python3
"""Check the ride, campus-letter detail and editable sample GLBs. No importer required.

python3 godot_native/tools/check_3d_budget.py [--root ../base] --report [markdown|json]
Explicit paths (files or directories) use general limits outside the named profiles.
Counts describe resource primitives, not measured GPU draws or a scene's instance count.
"""
import argparse
import json
from pathlib import Path
import struct
import sys

RODIN = Path("godot_native/assets/native_755/ride/rodin")
DETAIL = Path("godot_native/campuses/campus_letter/assets3d/detail")
SAMPLES = Path("samples/campus-3d/20261202")
WEST = SAMPLES / "zju-campus-atlas/exports/zju-west-teaching.glb"
AUDIO = SAMPLES / "zju-small-theater/authoring/live-audio-control-kit.glb"
RIDE_IDS = "campus_student_rigged campus_glass_canopy campus_theater_foyer campus_willow_verge".split()
PROP_IDS = "bridge_support projection_lamp reading_chair campus_bench reading_lamp worktable sculpture_hands".split()
TARGETS = [WEST, AUDIO, *(RODIN / (i+".glb") for i in RIDE_IDS),
           *(DETAIL / (i+".glb") for i in PROP_IDS)]


def header(path):
    with path.open("rb") as f:
        magic, version, length, size, kind = struct.unpack("<4sIII4s", f.read(20))
        if (magic, version, length, kind) != (b"glTF", 2, path.stat().st_size, b"JSON") or size > length-20:
            raise ValueError("invalid GLB 2 header")
        return json.loads(f.read(size))


def measure(path):
    d = header(path)
    triangles = primitives = 0
    positions = set()
    for mesh in d["meshes"]:
        for p in mesh["primitives"]:
            pos = p["attributes"]["POSITION"]
            positions.add(pos)
            count = d["accessors"][p.get("indices", pos)]["count"]
            mode = p.get("mode", 4)
            triangles += count // 3 if mode == 4 else max(0, count-2) if mode in (5, 6) else 0
            primitives += 1
    images = {im["bufferView"] for im in d.get("images", []) if "bufferView" in im}
    return dict(bytes=path.stat().st_size, triangles=triangles,
                vertices=sum(d["accessors"][a]["count"] for a in positions), primitives=primitives,
                materials=len(d.get("materials", [])),
                image_bytes=sum(d["bufferViews"][i]["byteLength"] for i in images))


def limits(path):
    if path == WEST:
        return 87840, 15, 256_000
    if path == AUDIO:
        return 3000, 8, 1_500_000
    if path.parent == RODIN:
        return (16000 if path.stem == "campus_student_rigged" else 12000), 1, 1_500_000
    if path.parent == DETAIL and path.stem in PROP_IDS:
        return 6000, 16, 250_000
    return 100_000, 150, 8_000_000


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    ap.add_argument("--report", choices=("markdown", "json"), nargs="?", const="markdown", default="markdown")
    ap.add_argument("paths", nargs="*", type=Path)
    args = ap.parse_args()
    args.root = args.root.resolve()
    paths = set(TARGETS) if not args.paths else set()
    for p in args.paths or [RODIN, DETAIL]:
        full = (args.root / p).resolve()
        if not full.is_relative_to(args.root):
            ap.error(f"{p}: path is outside --root")
        if full.is_dir():
            paths.update(f.relative_to(args.root) for f in full.rglob("*.glb"))
        else:
            paths.add(full.relative_to(args.root))
    rows, errors = {}, []
    for p in sorted(paths):
        try:
            row = measure(args.root / p)
            if not row["triangles"]:
                raise ValueError("no triangle geometry")
            rows[str(p)] = row
            for field, limit in zip(("triangles", "primitives", "image_bytes"), limits(p)):
                if row[field] > limit:
                    errors.append(f"{p}: {field}={row[field]} > {limit}")
        except (OSError, ValueError, KeyError, IndexError, struct.error) as e:
            errors.append(f"{p}: {e}")
    ride = sum(r["bytes"] for p, r in rows.items() if Path(p).parent == RODIN)
    if ride > 8_000_000:
        errors.append(f"Rodin GLBs: {ride} bytes > 8000000")
    if not rows:
        errors.append("No GLBs measured")
    if args.report == "json":
        print(json.dumps(dict(assets=rows, ride_bytes=ride, violations=errors), indent=2))
    else:
        print("| GLB | MB (10⁶ B) | Triangles | Vertices | Primitives | Materials | Embedded image B |")
        print("|---|---:|---:|---:|---:|---:|---:|")
        for p, r in rows.items():
            print(f"| {p} | {r['bytes']/1e6:.3f} | {r['triangles']} | {r['vertices']} | "
                  f"{r['primitives']} | {r['materials']} | {r['image_bytes']} |")
        print(f"\nRodin: {ride} B. " + ("PASS" if not errors else "\n"+"\n".join(errors)))
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
