"""Join the shared Yuhu plaza and its two door approaches to the surrounding paths."""

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union


def ground_point(survey, p):
    west, north, step = survey["frameOrigin"]
    return round(west + step * p[0], 3), round(-north + step * p[1], 3)


def yuhu_obstacles(survey, solids, shapes, library_beds):
    """The plaza crosses under the eaves, outside the measured ground-floor walls."""
    old_footprints = {id(shapes[ident]) for ident in survey["floorSolids"]}
    rest = [geometry for geometry in solids if id(geometry) not in old_footprints]
    def en(p):
        x, z = ground_point(survey, p)
        return x, -z
    measured = [Polygon([en(p) for p in ring]) for wings in survey["floorSolids"].values() for ring in wings]
    for u, v, w, h in survey["treePits"]:
        measured.append(Polygon([en([u+w*dx, v+h*dy]) for dx, dy in ((-1,-1),(-1,1),(1,1),(1,-1))]))
    return unary_union([*rest, *library_beds, *measured]).buffer(-0.06)


def fit_yuhu_court(vertices, roads, places, survey):
    index = {tuple(xz): i for i, xz in enumerate(vertices)}
    def node(xz):
        if xz not in index:
            index[xz] = len(vertices)
            vertices.append(xz)
        return index[xz]

    # Split the existing Yushi Road edge at the projected east opening. Preserve
    # the positions of destinations that already refer to this particular edge.
    a, b = [index[tuple(p)] for p in survey["roadEdge"]]
    east = ground_point(survey, survey["routes"]["west"][-1])
    edge = LineString([vertices[a], vertices[b]])
    t = edge.project(Point(east), normalized=True)
    assert 0 < t < 1
    junction = node(tuple(round(n, 3) for n in edge.interpolate(t, normalized=True).coords[0]))
    count = 0
    for _, _, _, ids in roads:
        for i, (u, v) in enumerate(zip(ids, ids[1:])):
            if {u, v} == {a, b}:
                ids.insert(i+1, junction)
                count += 1
                break
    assert count == 1, "Yushi Road should have a single edge at the covered plaza exit"
    for ident, (u, v, fraction) in list(places.items()):
        if {u, v} != {a, b}:
            continue
        fraction = fraction if u == a else 1-fraction
        places[ident] = ([a, junction, round(fraction/t, 6)] if fraction <= t else
                         [junction, b, round((fraction-t)/(1-t), 6)])

    for key, line in survey["routes"].items():
        ids = [node(ground_point(survey, p)) for p in line]
        if key == "west":
            ids = [index[tuple(survey["westAnchor"])], *ids, junction]
        elif key in {"dining", "centre"}:
            place_id = {"dining": "1150", "centre": "1219"}[key]
            places[place_id] = [ids[-1], ids[-2], 0.0]
        roads.append(["pedestrian", 0, "yuhu-court", ids])
