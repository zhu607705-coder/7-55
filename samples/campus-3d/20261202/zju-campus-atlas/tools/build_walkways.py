"""Build the rendered streets and their pedestrian network in local campus metres."""

import json
from collections import Counter, defaultdict
from math import cos, hypot, sin, tau
from pathlib import Path
import argparse
from map_pavement import MapPavement
from flc_walkways import fit_flc_streets
from yuhu_walkways import fit_yuhu_court, yuhu_obstacles

from shapely import make_valid, prepare
from shapely.affinity import scale as flip
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import nearest_points, substring, unary_union
from shapely.strtree import STRtree

from build_ground import ROOT, en, parts

WIDTH = {
    "tertiary": 7.4,
    "secondary": 9,
    "minor": 5.8,
    "service": 4.5,
    "track": 3,
    "footway": 2.3,
    "pedestrian": 3.4,
    "path": 1.8,
    "cycleway": 2.7,
    "steps": 2.15,
    "passage": 0.86,
}


def polygon(rings):
    return make_valid(
        Polygon([en(p) for p in rings[0]], [[en(p) for p in r] for r in rings[1:]])
    )


def junction_cuts(lines, meta, tree):
    cuts = [set([0, line.length]) for line in lines]
    for i, line in enumerate(lines):
        for j in tree.query(line, predicate="intersects"):
            if j <= i:
                continue
            hit = line.intersection(lines[j])
            points = parts(hit, "Point")
            for section in parts(hit, "LineString"):
                points.extend([Point(section.coords[0]), Point(section.coords[-1])])
            for p in points:
                if meta[i][1] != meta[j][1]:
                    span = lines[i] if meta[i][1] else lines[j]
                    if min(p.distance(Point(span.coords[k])) for k in (0, -1)) > 0.025:
                        continue
                cuts[i].add(line.project(p))
                cuts[j].add(lines[j].project(p))
    # Project every endpoint onto neighboring centrelines as well. Floating-point
    # projection onto a long segment can miss an exact GEOS intersection.
    for i, line in enumerate(lines):
        for xy in [line.coords[0], line.coords[-1]]:
            p = Point(xy)
            for j in tree.query(p, predicate="dwithin", distance=0.02):
                if i == j:
                    continue
                if (
                    meta[j][1]
                    and min(p.distance(Point(lines[j].coords[k])) for k in (0, -1))
                    > 0.025
                ):
                    continue
                cuts[j].add(lines[j].project(p))
    return cuts


def build(cache):
    read = lambda name: json.loads((ROOT / name).read_text())
    area = read("atlas.json")["zjg"]
    ground = read("details/ground.json")["zjg"]
    survey = read("details/zijingang-landscape.json")
    by_id = {f["id"]: f for f in area["objects"]}
    chengjun = read("details/chengjun.json")
    court_left, court_top, court_step = chengjun["frame"]

    def court_point(point, drop=0):
        return en((court_left + point[0] * court_step, court_top - (point[1] + drop) * court_step))

    roof_survey = read("details/roof-survey.json")
    def plate_point(frame, point):
        left, top, step = frame
        return en((left + point[0] * step, top - point[1] * step))

    medical = read("details/medical-quadrangle.json")
    def med_points(ring):
        return [plate_point(medical["frame"], p) for p in ring]

    teaching = read("details/west-teaching.json")
    def teaching_points(ring):
        return [plate_point(teaching["frame"], p) for p in ring]

    court_site = read("details/marine-court-walls.json")
    def court_line(points):
        return LineString([plate_point(court_site["frame"], p) for p in points])

    aisle = court_line(court_site["aisle"])
    walls, gates, court_targets = [], [], {}
    for c in court_site["courts"]:
        runs = [court_line(run) for run in c["runs"]]
        walls.extend(runs)
        opening = LineString([runs[0].coords[0], runs[-1].coords[-1]])
        midpoint = opening.interpolate(0.5, normalized=True)
        landing = plate_point(court_site["frame"], c["landing"])
        gate = LineString([plate_point(court_site["frame"], c["junction"]), midpoint, landing])
        assert gate.distance(aisle) < 0.001 and gate.distance(unary_union(runs)) > 1
        gates.append(gate)
        if c["id"] not in court_targets or c.get("primary"):
            court_targets[c["id"]] = Point(landing)
    court_access = unary_union([aisle, *gates]).buffer(1.55)
    solids = []
    shapes = {}
    for f in area["objects"]:
        rings = roof_survey.get(f["id"], {}).get("footprints") or f.get("groundParts") or (
            [f["groundFootprint"]]
            if f.get("groundFootprint")
            else [ground["footprints"][f["id"]]]
            if f["id"] in ground["footprints"]
            else f["polys"]
        )
        shape = unary_union([polygon(r) for r in rings])
        if f["id"] in teaching["buildings"]:
            shape = unary_union([Polygon(teaching_points(p["ring"])) for p in teaching["buildings"][f["id"]]["parts"]
                                 if p.get("bottom", 0) < 2])
        if f["id"] in medical["buildings"]:
            shape = unary_union([Polygon(med_points(p["ring"])) for p in medical["buildings"][f["id"]]["parts"]
                                 if p["bottom"] < 2])
        if f["id"] in chengjun["buildings"]:
            hall = chengjun["buildings"][f["id"]]
            shape = Polygon([court_point(p, hall["baseDrop"]) for p in hall["eaves"]])
            if bay := hall.get("portalBay"):
                a, b = list(shape.exterior.coords)[bay["edge"]:bay["edge"] + 2]
                segment = LineString([a, b])
                middle = segment.interpolate(bay["fraction"], normalized=True)
                dx, dy = (b[0] - a[0]) / segment.length, (b[1] - a[1]) / segment.length
                outward = 1 if shape.exterior.is_ccw else -1
                half, depth = bay["span"] / 2, bay["depth"]
                corners = [(-half, -0.01), (half, -0.01), (half, depth), (-half, depth)]
                shape = shape.union(Polygon([
                    (middle.x + t * dx + v * dy * outward, middle.y + t * dy - v * dx * outward)
                    for t, v in corners
                ]))
        if not shape.is_empty:
            shapes[f["id"]] = shape
        if f["kind"] in ("building", "planned", "sport"):
            solids.append(shape.difference(court_access) if f["id"] in court_targets else shape)

    solids.extend(wall.buffer(0.22) for wall in walls)

    solids.extend(Polygon(teaching_points(bed)) for bed in teaching["beds"])
    for ident, record in roof_survey.items():
        if ident in teaching["buildings"]:
            continue
        solids.extend(polygon(feature["rings"]) for feature in record["features"]
                      if feature["kind"] == "courtBed")

    solids.extend(Polygon(med_points(r)) for r in medical["beds"])
    solids.extend(Point(p).buffer(0.34) for p in med_points(medical["columns"]))
    solids.extend(Point(p).buffer(0.32) for p in med_points(medical["porchPiers"] + medical["frontTrees"] + medical["gallery"]["piers"]))
    oval = medical["oval"]
    ring = []
    for i in range(36):
        u = oval["radii"][0] * cos(tau*i/36)
        v = oval["radii"][1] * sin(tau*i/36)
        a = oval["tilt"]
        ring.append([oval["center"][0]+u*cos(a)-v*sin(a), oval["center"][1]+u*sin(a)+v*cos(a)])
    solids.append(Polygon(med_points(ring)))

    # The IMAP hotspot includes the main library's raised roof. Use the same ground
    # contacts as its 3D model for the apron and the foot of the entrance steps.
    def library_point(x, y):
        return en(
            (
                -207.99661332648247 + x * 0.37041740750148167,
                358.62670391984284 - y * 0.37041740750148167,
            )
        )

    solids.remove(shapes["1222"])
    shapes["1222"] = Polygon(
        [library_point(*p) for p in [(89, 530), (309, 609), (445, 438), (225, 359)]]
    )
    solids.append(shapes["1222"])
    water = [polygon(r) for kind, r in ground["areas"] if kind == "water"]
    water.append(Polygon(med_points(medical["pool"])))
    water += [
        LineString([en(p) for p in r]).buffer(1.65)
        for kind, _, r in ground["roads"]
        if kind == "stream"
    ]
    # The lake illustration also contributes a visible water surface. Raised
    # island meshes in the lakeside model provide the land inside that outline.
    lake_water = unary_union(
        [
            shapes[f["id"]]
            for f in by_id.values()
            if f["kind"] == "water" and f["id"] in shapes
        ]
    )
    boundary = polygon([area["outline"]])
    lines, meta = [], []

    def add(line, kind, bridge=False, site=""):
        if line.length > 0.06:
            lines.append(line)
            meta.append((kind, bool(bridge), site))

    authored = []
    targets = dict(court_targets)
    house_paths = []
    for s in survey["sites"]:
        left, top, scale = survey["frames"][s["frame"]]

        def convert(path):
            return [(left + x * scale, top - y * scale) for x, y in path]

        # A large shore polygon touches numerous unrelated streets. Preserve its public arrival.
        if "arrival" in s:
            targets[s["id"]] = Point(convert([s["arrival"]])[0])
        if approach := s.get("houseApproach"):
            # The house is across the pond from the eastern perimeter road.
            # The north approach ends at the landward entrance to its veranda.
            house_path = LineString(convert(s["walks"][approach["walk"]]))
            house_paths.append(house_path)
            targets[approach["arrivalFor"]] = Point(house_path.coords[-1])
        water.extend(Polygon(convert(r)) for r in s.get("ponds", []))
        if s["id"] == "zjg-qizhen-shore":
            lake_water = lake_water.difference(
                unary_union([Polygon(convert(ring)) for ring in s.get("islands", [])])
            )
        for path in [*s.get("walks", []), *s.get("lanes", [])]:
            authored.append(
                (
                    LineString(
                        convert(path["line"] if isinstance(path, dict) else path)
                    ),
                    False,
                    s["id"],
                )
            )
        if s["id"] == "zjg-lake-walk":
            pts = convert(s["route"])
            for i in range(len(pts) - 1):
                authored.append(
                    (
                        LineString(pts[i : i + 2]),
                        any(a <= i < b for a, b in s["spans"]),
                        s["id"],
                    )
                )
        elif "walks" in s:
            authored.extend(
                (LineString(convert(span)), True, s["id"])
                for span in s.get("spans", [])
            )
    water.append(lake_water)
    library_grounds = read("details/main-library-grounds.json")
    library_beds = [
        Polygon([library_point(*p) for p in plot["outline"]])
        for plot in library_grounds
        if plot.get("planting")
    ]
    court_beds = []
    for ident, yard in chengjun["yards"].items():
        court_beds.extend(Polygon([court_point(p) for p in r]) for r in yard["beds"])
        if ident != chengjun["forecourt"]["owner"]:
            authored.extend((LineString([court_point(p) for p in r]), False, "chengjun") for r in yard["walks"])
    north_court = chengjun["yards"]["1230"]["northCourt"]
    court_beds.append(Polygon([court_point(p) for p in north_court["stripField"]]))
    court_beds.append(Polygon([court_point(p) for p in chengjun["buildings"]["1230"]["groundFloor"]["eastRoof"]]))
    forecourt = chengjun["forecourt"]
    court_beds.append(Polygon([court_point(p) for p in forecourt["innerGarden"]]))
    court_fixtures = [Point(court_point(forecourt["shelter"])).buffer(1.65, cap_style="square")]
    for wall in forecourt["sideWalls"]:
        court_fixtures.append(LineString([court_point(p) for p in wall]).buffer(.18, cap_style="flat"))
    left, gate_center, right = [court_point(p) for p in forecourt["moonWall"]]
    for jamb in (left, right):
        wall = LineString([gate_center,jamb])
        court_fixtures.append(substring(wall, 1.25, wall.length).buffer(.18, cap_style="flat"))
    for gate in forecourt["gatePosts"]:
        court_fixtures.extend(Point(court_point(p)).buffer(0.33, cap_style="square") for p in gate)
    buildings = unary_union(solids + library_beds + court_beds + court_fixtures).buffer(0.32)
    barriers = buildings.union(unary_union(water).buffer(0.30))
    channels = unary_union(water).buffer(0.30)
    for path in house_paths:
        # lake-gardens.js draws a 1.90 m garden walk with the same centreline.
        assert boundary.covers(path.buffer(0.95)) and path.buffer(0.95).disjoint(barriers), (
            "Nanhua house approach must fit on dry land clear of the historic walls"
        )
    for kind, bridge, path in ground["roads"]:
        if kind not in WIDTH:
            continue
        geom = LineString([en(p) for p in path]).intersection(boundary)
        for line in parts(
            geom.difference(buildings if bridge else barriers), "LineString"
        ):
            add(line, kind, bridge)
        # A continuous mapped street can cross a canal without a bridge tag.
        # Restore just the bank-to-bank portion when both approaches exist.
        if not bridge:
            for source in parts(geom, "LineString"):
                ends = [Point(source.coords[k]) for k in (0, -1)]
                for deck in parts(source.intersection(channels), "LineString"):
                    if deck.length > 32 or not deck.disjoint(buildings):
                        continue
                    if min(deck.distance(p) for p in ends) < 1:
                        continue
                    add(deck, kind, True)
    for i, points in enumerate(teaching["walks"]):
        lane = LineString(teaching_points(points))
        assert boundary.covers(lane) and lane.buffer(WIDTH["footway"] / 2).disjoint(barriers), ("west teaching", i, lane.distance(barriers))
        add(lane, "footway", site="west-teaching")

    for points in medical["walks"]:
        lane = LineString(med_points(points))
        assert boundary.covers(lane) and lane.buffer(WIDTH["footway"] / 2).disjoint(barriers), ("medical courtyard", lane.intersection(barriers))
        add(lane, "footway", site="medical-court")

    for public_path in [aisle, *gates]:
        assert public_path.disjoint(barriers), "court path intersects a wall or a building"
        add(public_path, "footway", site="court-aisle")

    avenue = read("details/qiushi-avenue.json")
    axis = LineString([plate_point(avenue["frame"], p) for p in avenue["axis"]])
    sidewalk = axis.offset_curve(avenue["sidewalkOffset"], join_style="mitre")
    for alignment, kind, site in [(axis, "secondary", "qiushi-avenue"),
                                  (sidewalk, "pedestrian", "qiushi-sidewalk")]:
        assert boundary.covers(alignment) and buildings.disjoint(alignment), site
        # Split only at actual water edges, sharing the bank node with both approaches.
        for piece in parts(alignment.difference(channels), "LineString"):
            add(piece, kind, site=site)
        for deck in parts(alignment.intersection(channels), "LineString"):
            add(deck, kind, True, site)
    court_barriers = barriers.buffer(WIDTH["footway"] / 2)
    for line, bridge, site in authored:
        blocked = court_barriers if site == "chengjun" else buildings if bridge else barriers
        for part in parts(
            line.intersection(boundary).difference(blocked),
            "LineString",
        ):
            add(part, "footway", bridge, site)

    # Recover surveyed road axes that have room for a person even though
    # full-width roads were clipped by the illustrated building footprints.
    beds = read("details/campus-planting.json")["beds"]
    gardens = unary_union([polygon(r) for _, r in beds])
    street_cover = unary_union(lines).buffer(1.15)
    no_path = barriers.union(gardens).buffer(0.85).union(street_cover)
    for kind, path in ground["pedestrianAlignments"]:
        if kind not in WIDTH:
            continue
        for part in parts(
            LineString([en(p) for p in path]).difference(no_path), "LineString"
        ):
            if part.length > 3.5 and boundary.covers(part):
                add(part, "path", site="recovered")

    # Connect the two real side streets through the clear strip south of the courts.
    frontage = court_site["frontage"]
    left, north, step = frontage["frame"]
    points = [(left+u*step, north-v*step) for u,v in frontage["route"]]
    streets = STRtree(lines)
    for end, kind in [(0, "service"), (-1, "minor")]:
        point = Point(points[end])
        candidates = [lines[i] for i in streets.query(point, predicate="dwithin", distance=2)
                      if meta[i][:2] == (kind, False)]
        assert candidates, "court frontage must join an existing side street"
        street = min(candidates, key=point.distance)
        junction = nearest_points(point, street)[1]
        endpoint = min((Point(street.coords[i]) for i in (0,-1)), key=junction.distance)
        points[end] = (endpoint if endpoint.distance(junction) < .15 else junction).coords[0]
    lane = LineString(points)
    assert lane.buffer(frontage["width"]/2).disjoint(barriers) and boundary.covers(lane), "court frontage clearance"
    add(lane, "service", site="court-frontage")

    for path in read("details/campus-walk-traces.json").values():
        lane = LineString([en(p) for p in path])
        assert lane.buffer(0.9).disjoint(barriers) and boundary.covers(lane)
        add(lane, "path", site="pavement")

    for plot in library_grounds:
        if plot.get("centerline"):
            road = LineString([library_point(*p) for p in plot["centerline"]])
            for piece in parts(
                road.intersection(boundary).difference(barriers), "LineString"
            ):
                add(piece, "minor", site="library-frontage" if plot["name"] == "主馆北侧道路" else "pavement")

    # Behind the athletics annex (#813) the two aisles meet the service road
    # through the narrow strip between the wall and the traced planting edge.
    streets = STRtree(lines)
    start, end = [
        nearest_points(p, lines[streets.nearest(p)])[1]
        for p in [Point(20.698, 497.651), Point(41.679, 500.489)]
    ]
    passage = LineString([start, (24.198, 502.651), (39.198, 504.151), end])
    assert passage.buffer(WIDTH["passage"] / 2).disjoint(unary_union(solids))
    add(passage, "passage", site="connection")

    # Connect only short gaps where the ends of two street surfaces meet. Keep
    # bridge interiors separate from streets underneath, even at XY crossings.
    original = len(lines)
    tree = STRtree(lines)
    joins = []
    for i in range(original):
        for xy in [lines[i].coords[0], lines[i].coords[-1]]:
            p = Point(xy)
            candidates = []
            for j in tree.query(p.buffer(7)):
                if i == j:
                    continue
                q = nearest_points(p, lines[j])[1]
                if (
                    meta[j][1]
                    and min(q.distance(Point(lines[j].coords[k])) for k in (0, -1))
                    > 0.03
                ):
                    continue
                gap = p.distance(q)
                if gap < 0.025:
                    candidates = [(0, None)]
                    break
                if gap > (WIDTH[meta[j][0]] + WIDTH[meta[i][0]]) / 2 + 1.2:
                    continue
                link = LineString([p, q])
                if boundary.covers(link) and link.disjoint(barriers):
                    candidates.append((gap, link))
            if candidates:
                link = min(candidates, key=lambda pair: pair[0])[1]
                if link is not None:
                    joins.append(link)
    seen = set()
    for line in joins:
        key = tuple(sorted(tuple(round(v, 3) for v in p) for p in line.coords))
        if key not in seen:
            add(line, "footway")
            seen.add(key)

    # Continue the frontage sidewalk around the corner while retaining the short
    # transverse footpath between the frontage and the through road.
    frontage = next(plot for plot in library_grounds if plot["name"] == "主馆北侧道路")
    join = [plate_point(avenue["frame"], p) for p in avenue["northReach"]["frontageJoin"]]
    through_roads = unary_union([line for line, (kind, bridge, site) in zip(lines, meta)
                                 if kind == "minor" and not bridge and not site])
    junction = nearest_points(Point(join[-1]), through_roads.intersection(sidewalk))[1]
    assert junction.distance(Point(join[-1])) < 1
    approach = LineString([library_point(*frontage["centerline"][-1]), *join[:-1], junction.coords[0]])
    assert boundary.covers(approach) and approach.buffer(WIDTH["pedestrian"] / 2).disjoint(barriers)
    add(approach, "pedestrian", site="library-north-turn")
    # Label the existing through road and its western crossing without creating
    # another carriageway along the library frontage.
    for mark in avenue["northReach"]["throughRoadMarks"]:
        point = Point(plate_point(avenue["frame"], mark))
        i = min((i for i, (kind, _, site) in enumerate(meta) if kind == "minor" and not site),
                key=lambda i: lines[i].distance(point))
        assert lines[i].distance(point) < 1
        meta[i] = (*meta[i][:2], "library-north")

    # End the library approach at the foot of the actual front staircase.
    door = Point(
        library_point(89 + 220 * 0.505 - 136 * 0.045, 530 + 79 * 0.505 + 171 * 0.045)
    )
    for ident, (i, stop) in teaching["arrivals"].items():
        targets[ident] = Point(teaching_points(teaching["walks"][i])[stop])
    for ident, (path_index, stop) in medical["arrivals"].items():
        targets[ident] = Point(med_points(medical["walks"][path_index])[stop])
    targets[avenue["id"]] = nearest_points(Point(axis.coords[avenue["arrivalStation"]]), sidewalk)[1]

    def access(ident, p, limit):
        options = []
        for i in STRtree(lines).query(p.buffer(limit)):
            if meta[i][1]:
                continue
            q = nearest_points(p, lines[i])[1]
            link = LineString([q, p])
            if link.disjoint(barriers) and boundary.covers(link):
                options.append((link.length, link))
        if options:
            link = min(options, key=lambda item: item[0])[1]
            add(link, "footway")
            targets[ident] = p

    apron = Point(
        library_point(89 + 220 * 0.505 - 136 * 0.132, 530 + 79 * 0.505 + 171 * 0.132)
    )
    access("1222", apron, 80)
    assert "1222" in targets, "library apron must meet a public road"
    approach = LineString([apron, door])
    assert approach.buffer(0.75).disjoint(barriers)
    add(approach, "footway", site="pavement")
    targets["1222"] = door

    for approach in avenue["approaches"]:
        points = [plate_point(avenue["frame"], xy) for xy in approach["points"]]
        if approach["from"] == "librarySteps":
            start = door
        else:
            service = [line for line, (kind, _, _) in zip(lines, meta) if kind == "service"]
            start = nearest_points(Point(points[0]), min(service, key=Point(points[0]).distance))[1]
        end = nearest_points(Point(points[-1]), sidewalk)[1]
        assert start.distance(Point(points[0])) < 1 and end.distance(Point(points[-1])) < 1
        path = LineString([start, *points[1:-1], end])
        assert path.buffer(1.15).disjoint(barriers.union(gardens)), "avenue approach hits a planted bed or wall"
        add(path, "footway", site="qiushi-approach")

    # Stop at the end of the paved approach outside the glazed gable of #1230.
    court_entry = Point(court_point(chengjun["yards"]["1230"]["walks"][0][-1]))
    assert min(line.distance(court_entry) for line in lines) < 0.02
    targets["1230"] = court_entry

    # Split lines at every legal junction, retaining intermediate bends for both
    # rendering and routing. Endpoints may change bridge level only at a bridgehead.
    tree = STRtree(lines)
    cuts = junction_cuts(lines, meta, tree)
    # Connect nearby disconnected pieces by short visibly paved paths on clear
    # land. Prefer the shortest link and never bridge water or cut planted beds.
    parents = list(range(len(lines)))

    def root(i):
        while parents[i] != i:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    def union(i, j):
        parents[root(i)] = root(j)

    junctions = {}
    for i, ds in enumerate(cuts):
        for dist in ds:
            pt = lines[i].interpolate(dist)
            key = tuple(round(v, 3) for v in pt.coords[0])
            if not meta[i][1] or dist < 0.025 or lines[i].length - dist < 0.025:
                if key in junctions:
                    union(i, junctions[key])
                junctions[key] = i
    obstacles = barriers.union(gardens).buffer(0.40)
    prepare(obstacles)
    candidates = []
    for i, line in enumerate(lines):
        if meta[i][1]:
            continue
        for j in tree.query(line, predicate="dwithin", distance=30):
            if j <= i or meta[j][1] or root(i) == root(j):
                continue
            a, b = nearest_points(line, lines[j])
            gap = a.distance(b)
            if gap <= 0.06:
                continue
            candidates.append((gap, i, int(j), a, b))

    def fits(path):
        return boundary.covers(path) and obstacles.disjoint(path)

    for gap, i, j, a, b in sorted(candidates, key=lambda item: item[:3]):
        if root(i) == root(j):
            continue
        link = LineString([a, b])

        if not fits(link):
            # A short frontage can continue around a corner, e.g. behind the
            # single-storey athletics annex. Keep the detour on the same bank.
            if not link.disjoint(channels) or gap < 2:
                continue
            dx = (b.x - a.x) / gap
            dy = (b.y - a.y) / gap
            detours = []
            for offset in (3, 6, 10, 15):
                for side in (-1, 1):
                    x = -dy * side * offset
                    y = dx * side * offset
                    turn = LineString([a, (a.x + x, a.y + y), (b.x + x, b.y + y), b])
                    if fits(turn):
                        detours.append(turn)
                if detours:
                    break
            if not detours:
                continue
            link = min(detours, key=lambda p: p.length)
        add(link, "footway", site="connection")
        union(i, j)
    # Check longer gaps against visible pavement, including dormitory lanes.
    # Only accept a short land path that clears the actual building and bed meshes.
    pavement = MapPavement(area, cache, obstacles, boundary)
    possibilities = []
    for i, line in enumerate(tree.geometries):
        if meta[i][1]:
            continue
        for j in tree.query(line, predicate="dwithin", distance=100):
            if j <= i or meta[j][1] or root(i) == root(j):
                continue
            a, b = nearest_points(line, lines[j])
            gap = a.distance(b)
            if gap > 1:
                possibilities.append((gap, i, int(j), a, b))
    for gap, i, j, a, b in sorted(possibilities, key=lambda item: item[:3]):
        if root(i) == root(j):
            continue
        link = pavement.link(a, b)
        if link is None:
            continue
        add(link, "path", site="pavement")
        union(i, j)

    # The north porch is a second, tap-to-walk approach. The building index
    # still leads to the glass gable. Join the existing road at its centreline.
    points = [court_point(p) for p in north_court["approach"]]
    start = Point(points[0])
    north_road = min((road for road, (kind, bridge, _) in zip(lines, meta)
                      if kind == "minor" and not bridge), key=start.distance)
    assert start.distance(north_road) < 1, "north courtyard must meet its waterfront road"
    points[0] = nearest_points(start, north_road)[1].coords[0]
    path = LineString(points)
    assert boundary.covers(path) and path.buffer(WIDTH["path"] / 2).disjoint(barriers), "north porch clearance"
    add(path, "path", site="chengjun-north")

    # The brick axis meets the campus road, passes through the moon gate and
    # stops on its inner threshold. The gravel and tree beds stay outside it.
    for i, row in enumerate(chengjun["yards"][forecourt["owner"]]["walks"]):
        points = [court_point(p) for p in row]
        if i == 0:
            start = Point(points[0])
            street = min((road for road, (kind, bridge, _) in zip(lines, meta)
                          if kind == "minor" and not bridge), key=start.distance)
            assert start.distance(street) < 1
            points[0] = nearest_points(start, street)[1].coords[0]
            targets[forecourt["owner"]] = Point(points[-1])
        path = LineString(points)
        assert boundary.covers(path) and path.buffer(.75).disjoint(barriers), ("ancient library courtyard", i)
        add(path, "path", site="ancient-library-court")

    # West IV's roof outline includes two open-sided covered walks. Its north
    # service road already ends in the paved inner court, short of both passages.
    traces = read("details/zijingang-campus-traces.json")
    west_lab = traces["buildings"]["946"]
    lab_frame = traces["frames"][west_lab["frame"]]["origin"]
    lab_rows = [[plate_point(lab_frame, p) for p in row] for row in west_lab["courtWalks"]]
    start = Point(lab_rows[0][0])
    service = min((road for road, (kind, bridge, _) in zip(lines, meta)
                   if kind == "service" and not bridge), key=start.distance)
    assert start.distance(service) < 0.02, "west lab must begin on the existing north service road"
    lab_rows[0][0] = nearest_points(start, service)[1].coords[0]
    lab_paths = [LineString(row) for row in lab_rows]
    # Match measuredFrame's perpendicular side and measured depth for each
    # solid wing. The two covered walks have columns at the sides of each bay.
    wings = []
    for part in west_lab["parts"]:
        if "低连廊" in part["role"]:
            continue
        a, b, c = [plate_point(lab_frame, p) for p in part["axes"]]
        width, depth = Point(a).distance(Point(b)), Point(a).distance(Point(c))
        nx, ny = (a[1] - b[1]) / width, (b[0] - a[0]) / width
        if nx * (c[0] - a[0]) + ny * (c[1] - a[1]) < 0:
            nx, ny = -nx, -ny
        wings.append(Polygon([a, b, (b[0] + depth * nx, b[1] + depth * ny),
                              (a[0] + depth * nx, a[1] + depth * ny)]))
    lab_clearance = unary_union(lab_paths).buffer(WIDTH["path"] / 2)
    planted = [Polygon([plate_point(lab_frame, v) for v in west_lab["courtyard"][key]])
               for key in ("eastBed", "westBed", "eastIsland", "westIsland", "smallIsland")]
    assert boundary.covers(lab_clearance) and lab_clearance.disjoint(unary_union(wings + planted))
    for path in lab_paths:
        add(path, "path", site="zjg-west-lab-court")

    # The Basic Library has an open elevated entrance below the glazed roof.
    # Exterior routes use local east/south metres in its calibrated survey frame.
    basic = next(site for site in survey["sites"] if site["id"] == "zjg-basic-library-plaza")
    left, top, scale = survey["frames"][basic["frame"]]
    u, v = basic["routeOrigin"]
    origin = (left + u * scale, top - v * scale)
    garden = json.loads((ROOT / "details/basic-library-garden.json").read_text())
    local_routes = {"garden": garden["eastAccess"], **basic["accessRoutes"]}
    # The open ends of the faceted glazing and the gaps between the stair
    # columns admit pedestrians. The garden route stays outside all turf.
    beds = [Polygon(garden[key]) for key in ("frontageBed", "eastBorder", "bankLawn", "bridgeBed", "insetPanel")]
    glazing = LineString([(62, 33), (66, 28.8), (83.8, 28.8), (88, 33)])
    piers = [(x, 0) for x in (55, 61.5, 68, 74.5, 81, 87.5, 94)] + [(94, z * 6.8) for z in range(1, 7)]
    walls = [box(x - .58, z - .58, x + .58, z + .58) for x, z in piers]
    obstacles = unary_union([glazing, box(58, 34.55, 92, 41.1), *walls, *beds])
    basic_rows = {}
    for name, row in local_routes.items():
        assert LineString(row).buffer(.4).disjoint(obstacles), ("blocked basic library path", name)
        basic_rows[name] = [(origin[0] + x, origin[1] - z) for x, z in row]
    for name, end, kind in [("garden", 0, "footway"), ("northSteps", 0, "footway"),
                            ("eastSteps", 0, "service"), ("eastPath", -1, "service")]:
        point = Point(basic_rows[name][end])
        street = min((road for road, (cls, bridge, _) in zip(lines, meta)
                      if not bridge and cls == kind), key=point.distance)
        assert point.distance(street) < 0.04, ("basic library public approach", name)
        basic_rows[name][end] = nearest_points(point, street)[1].coords[0]
    for name, row in basic_rows.items():
        path = LineString(row)
        assert boundary.covers(path.buffer(0.4)), ("basic library approach", name)
        add(path, "path", site=basic["id"])
    # Keep only this validated under-canopy approach open in the roof mask.
    # Elsewhere the library retains its existing footprint for collision checks.
    basic_clearance = unary_union([LineString(row) for row in basic_rows.values()]).buffer(0.45)

    cuts = junction_cuts(lines, meta, STRtree(lines))
    vertices = []
    ids = {}
    roads = []
    cells = defaultdict(list)

    def node(xy, layer):
        key = (round(xy[0], 3), round(-xy[1], 3), layer)
        if key in ids:
            return ids[key]
        x, y = key[:2]
        cx, cy = int(x // 0.03), int(y // 0.03)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for n in cells[cx + dx, cy + dy, layer]:
                    if hypot(vertices[n][0] - x, vertices[n][1] - y) < 0.025:
                        ids[key] = n
                        return n
        n = len(vertices)
        ids[key] = n
        vertices.append((x, y))
        cells[cx, cy, layer].append(n)
        return n

    deck_ends = {
        tuple(round(v, 3) for v in p)
        for ln, (_, bridge, _) in zip(lines, meta)
        if bridge
        for p in [ln.coords[0], ln.coords[-1]]
    }
    for line, distances, (kind, bridge, site) in zip(lines, cuts, meta):
        coords = []
        distances = sorted(distances)
        for lo, hi in zip(distances, distances[1:]):
            if hi - lo < 1e-7:
                continue
            for xy in substring(line, lo, hi).coords:
                n = node(xy, bridge and tuple(round(v, 3) for v in xy) not in deck_ends)
                if not coords or coords[-1] != n:
                    coords.append(n)
        if len(coords) > 1:
            roads.append([kind, int(bridge), site, coords])
    # Corrections measured against the IMAP wings at walking height. Each landing is
    # on an existing public centreline in the exported (east, south) coordinate frame.
    # A former tip is supplied only for a blind branch that ended inside its building.
    frontage_landings = {
        "729": ((576.610, -788.903), None),  # 金秀楼 service approach
        "828": ((571.766, 520.591), None),  # 纳米楼 south frontage
        "833": ((406.368, -714.272), (404.835, -721.245)),  # 白沙二幢
        "894": ((542.522, -954.152), None),  # 西部发展研究院 west path
        "1151": ((-1009.755, 385.899), (-1018.952, 385.781)),  # 艺博馆
        "1165": ((-979.809, -353.922), (-981.139, -356.966)),  # 银泉7幢
        "1166": ((-1041.239, -492.822), (-1036.503, -482.125)),  # 惟学1幢
        "1319": ((620.678, 679.279), None),  # 生命科学交叉中心 east approach
    }
    neighbours = defaultdict(set)
    for _, _, _, road in roads:
        for a, b in zip(road, road[1:]):
            neighbours[a].add(b)
            neighbours[b].add(a)
    for ident, (landing, old_tip) in frontage_landings.items():
        if old_tip:
            end = vertices.index(old_tip)
            assert len(neighbours[end]) == 1, ("frontage is no longer a blind branch", ident)
            previous = vertices[next(iter(neighbours[end]))]
            assert LineString([previous, old_tip]).distance(Point(landing)) < 0.002, (
                "new tip must stay on the original street", ident
            )
            vertices[end] = landing
        targets[ident] = Point(landing[0], -landing[1])

    # Validate the actual rounded, shared coordinates used in the browser.
    # The default survey mask still blocks roofed passages for unrelated roads.
    # The court's own graph may cross its validated ground-level corridors.
    solid_core = unary_union(solids + library_beds).buffer(-0.06)
    courtyard_cores = {}
    for site, ident, allowed in [("zjg-west-lab-court", "946", lab_clearance),
                                 (basic["id"], "830", basic_clearance)]:
        courtyard_cores[site] = unary_union([
            shape.difference(allowed) if shape is shapes[ident] else shape for shape in solids
        ] + library_beds).buffer(-0.06)
    water_core = channels.buffer(-0.10)
    campus = boundary.buffer(0.035)
    # Pick a roadside arrival along the nearest facade, rather than routing to a
    # building centroid. The UI identifies these as nearby points.
    segments = []
    indices = []
    for _, _, site, road in roads:
        # A building's interior branches are not street-front arrivals for
        # other buildings. Keep the public street index independent of them.
        if site in courtyard_cores:
            continue
        for a, b in zip(road, road[1:]):
            segments.append(LineString([vertices[a], vertices[b]]))
            indices.append([a, b])
    street = STRtree(segments)
    parents = list(range(len(vertices)))
    for a, b in indices:
        union(a, b)
    main = Counter(root(i) for i in range(len(vertices))).most_common(1)[0][0]
    main_indices = [j for j, (a, b) in enumerate(indices) if root(a) == main]
    main_street = STRtree([segments[j] for j in main_indices])
    places = {}
    court_landings = {"946": lab_rows[4][0], "830": basic_rows["door"][-1],
                      basic["id"]: basic_rows["garden"][-1]}
    for ident, f in by_id.items():
        if ident in court_landings:
            x, y = court_landings[ident]
            stop = vertices.index((round(x, 3), round(-y, 3)))
            assert len(neighbours[stop]) == 1
            places[ident] = [stop, next(iter(neighbours[stop])), 0.0]
            continue
        g = targets.get(ident)
        if g is None:
            g = shapes.get(ident, Point(en(f["at"])))
        g = flip(g, xfact=1, yfact=-1, origin=(0, 0))
        idx = street.nearest(g)
        # A courtyard cul-de-sac need not become the public arrival for a
        # whole building if a connected street also runs beside its facade.
        if root(indices[idx][0]) != main and ident not in targets:
            nearby = main_indices[main_street.nearest(g)]
            if segments[nearby].distance(g) <= min(35, segments[idx].distance(g) + 22):
                idx = nearby
        seg = segments[idx]
        p = nearest_points(g, seg)[1]
        places[ident] = [*indices[idx], round(seg.project(p, normalized=True), 6)]
    # Keep the campus-wide entrance index stable when replacing this precinct.
    # Polygon-to-street distances elsewhere can tie across several courtyards.
    river = read("details/flc-river-road.json")
    lakeside = next(s for s in survey["sites"] if s["id"] == "zjg-lake-walk")
    fit_flc_streets(vertices, roads, places, river, lakeside, survey["frames"][lakeside["frame"]])

    yuhu = read("details/yuhu-forecourt.json")
    fit_yuhu_court(vertices, roads, places, yuhu)
    courtyard_cores["yuhu-court"] = yuhu_obstacles(yuhu, solids, shapes, library_beds)

    physics = read("details/physics-garden.json")
    west, north, step = physics["frameOrigin"]
    garden_nodes = {tuple(xz): i for i, xz in enumerate(vertices)}
    def physics_point(uv):
        return round(west + step * uv[0], 3), round(step * uv[1] - north, 3)
    assert physics_point(physics["routes"][0][0]) in garden_nodes, "physics garden entrance must meet the campus path"
    for path in physics["routes"]:
        ids = []
        for uv in path:
            xz = physics_point(uv)
            if xz not in garden_nodes:
                garden_nodes[xz] = len(vertices)
                vertices.append(xz)
            ids.append(garden_nodes[xz])
        roads.append(["footway", 0, "physics-garden", ids])

    for _, bridge, site, road in roads:
        path = LineString([(vertices[n][0], -vertices[n][1]) for n in road])
        obstacles = courtyard_cores.get(site, solid_core)
        assert campus.covers(path) and obstacles.disjoint(path), (
            "route leaves navigable campus ground", site, road,
            [(key, round(path.intersection(shape).length,2)) for key,shape in shapes.items() if shape.intersects(path)]
        )
        assert bridge or water_core.disjoint(path), "unbridged crossing"

    # The bronze gate is seen from the north plaza approach, not from its plinth.
    places["zjg-qiushi-gate"] = read("details/qiushi-precinct.json")["gateArrival"]
    out = dict(nodes=vertices, roads=roads, places=places)
    (ROOT / "details/walkways.json").write_text(json.dumps(out, separators=(",", ":")))
    print(
        len(vertices),
        "street vertices,",
        len(roads),
        "paths,",
        len(joins),
        "junction links, entrances:",
        list(targets),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, required=True)
    build(parser.parse_args().cache)
