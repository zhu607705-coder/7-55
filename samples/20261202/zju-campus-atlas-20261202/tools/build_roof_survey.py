"""Register hand traces from the Zijingang IMAP axonometric plate to the atlas.

Each mark is in percent of the square enclosing the original hotspot plus 6% on
either side. 'drop' is the observed eave-to-grade vertical image displacement,
in the same units. It is independent of the illustrative storey height.
"""
import json
import math
from pathlib import Path

from shapely import make_valid
from shapely.affinity import translate
from shapely.geometry import LineString, Polygon
from shapely.ops import split, unary_union

from build_ground import ROOT, en, pack, parts, raw, write

TYPES = dict(a="headhouse", b="courtBed", c="court", g="garden", h="glasshouse", l="rooflight",
             o="round", q="panels", r="ridge", t="terrace", w="walkway")


def roof_frame(poly):
    corners = list(poly.minimum_rotated_rectangle.exterior.coords)
    edges = [(math.dist(a, b), a, b) for a, b in zip(corners, corners[1:])]
    length, a, b = max(edges)
    ux, uy = (b[0] - a[0]) / length, (b[1] - a[1]) / length
    cx, cy = poly.centroid.coords[0]
    return lambda x, y: (cx + x * ux - y * uy, cy + x * uy + y * ux), length, min(e[0] for e in edges)


def surface(kind, poly):
    record = {"kind": kind, "rings": pack(poly)}
    if kind not in {"glasshouse", "ridge", "panels", "rooflight"}:
        return record
    pos, length, width = roof_frame(poly)
    # Draw a ridge on each greenhouse span. Split the actual polygon so hips,
    # courtyards and clipped ends remain inside the original measured outline.
    bounds = length + width + 2
    cross = lambda y: LineString([pos(-bounds, y), pos(bounds, y)])
    span_count = max(1, round(width / 6.4)) if kind == "glasshouse" else 1
    cx, cy = pos(0, 0)
    px, py = pos(0, 1)
    def lateral(xy):
        return (xy[0]-cx)*(px-cx) + (xy[1]-cy)*(py-cy)
    offsets = [lateral(p) for p in poly.exterior.coords]
    low, high = min(offsets), max(offsets)
    step = (high-low) / span_count
    folds = kind in {"ridge", "glasshouse"}
    rise = min(step * .21, 2.2 if kind == "glasshouse" else 1.5) if folds else 0
    def lift(p):
        phase = ((lateral(p)-low)/step) % 1
        return round(rise * (1-abs(phase*2-1)), 3)
    faces = [poly]
    if folds:
        for i in range(1, span_count * 2):
            axis = cross(low + step*i/2)
            faces = [piece for face in faces for piece in split(face, axis).geoms if piece.area > .01]
        record["faces"] = [[[ *raw(p), lift(p)] for p in list(face.exterior.coords)[:-1]] for face in faces]
    wires = []
    if kind != "ridge":
        for axis in [cross(low+i*step/2) for i in range(1, span_count*2)] + [
                LineString([pos(i, -bounds), pos(i, bounds)])
                for i in range(-math.ceil(length), math.ceil(length), 4 if kind == "glasshouse" else 3)]:
            for face in faces:
                for seg in parts(axis.intersection(face), "LineString"):
                    a, b = seg.coords[0], seg.coords[-1]
                    if math.dist(a,b) > .22:
                        wires.append([[*raw(p), lift(p)] for p in [a,b]])
    if wires: record["bars"] = wires
    return record


def build():
    area = json.loads((ROOT / "atlas.json").read_text())["zjg"]
    ground = json.loads((ROOT / "details/ground.json").read_text())["zjg"]["footprints"]
    marks = json.loads(Path(__file__).with_name("zijingang-roof-marks.json").read_text())
    result = {}
    rejected = []
    for f in area["objects"]:
        id = f["id"]
        if id not in marks: continue
        paths = marks[id]
        hotspot = max((Polygon(poly[0]) for poly in f["polys"]), key=lambda p: p.area)
        x,y,X,Y = hotspot.bounds
        size = max(X-x, Y-y)*1.12
        def station(u, v):
            return en(((x+X)/2 + (u-50)*size/100, (y+Y)/2 - (v-50+paths["drop"])*size/100))
        footprint = f.get("groundFootprint") or ground.get(id)
        rings = [footprint] if footprint else f["polys"]
        shell = unary_union([make_valid(Polygon([en(p) for p in rs[0]],
                              [[en(p) for p in hole] for hole in rs[1:]])) for rs in rings])
        features = [(TYPES[k], make_valid(Polygon([station(*p) for p in pts]))) for k,pts in paths["marks"]]
        original_shell = shell
        if paths.get("eaves") and not footprint:
            shell = make_valid(Polygon([station(*p) for p in paths["eaves"]]))
        # Match courts to existing surveyed holes before cutting. An illustration
        # and a ground survey can register the same court a few metres apart.
        surveyed_holes = [Polygon(h) for q in parts(shell, "Polygon") for h in q.interiors]
        matches = []
        for idx,(kind,mark) in enumerate(features):
            if kind != "court" or not surveyed_holes: continue
            near = min(surveyed_holes, key=lambda h: h.centroid.distance(mark.centroid))
            same_court_area = .85 < near.area/mark.area < 1.18
            threshold = 1.2 if same_court_area else .85
            if near.centroid.distance(mark.centroid) < max(5, math.sqrt(mark.area)*threshold):
                features[idx] = kind, near
                matches.append((mark,near))
                surveyed_holes.remove(near)
        for idx,(kind,bed) in enumerate(features):
            if kind != "courtBed": continue
            for mark,hole in matches:
                if mark.covers(bed.centroid):
                    features[idx] = kind, translate(bed, hole.centroid.x-mark.centroid.x, hole.centroid.y-mark.centroid.y)
                    break
        bodies = [p for kind,p in features if kind == "glasshouse"]
        if bodies:
            shell = unary_union(bodies)
        court_marks = [p for kind,p in features if kind == "court" and
                      p.intersection(unary_union([Polygon(q.exterior) for q in parts(shell, "Polygon")])).area >= p.area*.38]
        old_shell = shell
        if court_marks:
            shell = shell.difference(unary_union(court_marks))
        features_out = []
        for (kind, shape), color in zip(features, paths["colors"], strict=True):
            # Courtyards can already be open in a surveyed footprint. Allow the
            # ground surface within the exterior, including the existing opening.
            host = unary_union([Polygon(p.exterior) for p in parts(old_shell, "Polygon")]) if kind in {"court", "walkway"} else shell
            if kind == "courtBed":
                host = unary_union(court_marks).difference(shell)
            visible = shape.intersection(host)
            if visible.area < shape.area*.38 or visible.area < 1:
                rejected.append((id,kind)); continue
            for poly in parts(visible, "Polygon"):
                if poly.area > 1:
                    item = surface(kind, poly)
                    if color: item["color"] = int(color,16)
                    features_out.append(item)
        if rim := paths.get("courtRim"):
            for opening in court_marks:
                terrace = opening.buffer(rim, join_style="mitre").difference(opening).intersection(shell)
                for poly in parts(terrace, "Polygon"):
                    features_out.append({**surface("terrace", poly), "color": 0xd2c8c2})
        if not features_out: continue
        record = {"features": features_out}
        if color := paths.get("roofColor"):
            record["roofColor"] = int(color,16)
        if front := paths.get("front"):
            record["front"] = dict(kind=front["kind"], wall=int(front["wall"],16),
                                   ends=[raw(station(*p)) for p in front["ends"]])
        if bodies or not original_shell.equals(shell):
            record["footprints"] = [pack(p) for p in parts(shell, "Polygon") if p.area > 1]
        if bodies:
            record["eaveHeight"] = 3.6
        result[id] = record
    write(ROOT/"details/roof-survey.json",result)
    print(len(result), "buildings;", sum(len(r['features']) for r in result.values()),"features;",len(rejected),"unregistered marks",rejected)

if __name__ == "__main__":
    build()
