"""Fit the Tianmu Road crossroads, Yishan Ring Road and the two pedestrian approaches.

The vector site already connects to the outer streets. Reuse those junctions and
reproject only affected destinations before the campus validates the final geometry.
"""

from shapely.geometry import LineString


def fit_flc_streets(vertices, roads, places, survey, lakeside, lake_frame):
    old_vertices = vertices.copy()
    left, top, scale = survey["frameOrigin"]

    def world(p):
        return (round(left + p[0] * scale, 3), round(-top + p[1] * scale, 3))

    def original(point):
        return vertices.index(tuple(point))

    # The east shore was a narrow cul-de-sac with two duplicate 6 cm gap fillers.
    # The original lake walk supplied its distinct endpoint and six ordered edges.
    west = original((-751.743, 43.244))
    culdesac = original((-628.473, 47.453))
    lake_x, lake_n, lake_scale = lake_frame
    lake_ids = [original((round(lake_x + u * lake_scale, 3), round(-lake_n + v * lake_scale, 3)))
                for u, v in lakeside["route"][:7]]
    west_bank = [original((-752.631, 57.604)), original((-752.984, 91.513))]
    south_junction = original((-752.176, 100.273))
    old_north = original((-748.605, -138.083))
    old_west = original((-937.985, 38.943))
    east = lake_ids[0]
    seam = frozenset([culdesac, east])
    obsolete = {seam, frozenset([west, culdesac]), frozenset([west, west_bank[0]]),
                frozenset(west_bank), *(frozenset(link) for link in zip(lake_ids, lake_ids[1:]))}
    kept = []
    removed = set()
    outer_west, outer_north = None, None
    for kind, bridge, site, nodes in roads:
        key = frozenset(nodes)
        if key in obsolete and len(nodes) == 2:
            removed.add(key)
            continue
        if old_west in nodes and west in nodes:
            assert nodes == [west, old_west]
            outer_west = [kind, bridge, site, nodes]
            kept.append(outer_west)
            continue
        if old_north in nodes and west in nodes:
            assert nodes[:2] == [west, old_north]
            outer_north = [kind, bridge, site, nodes]
            kept.append(outer_north)
            continue
        if west_bank[1] in nodes and south_junction in nodes:
            assert nodes[-2:] == [south_junction, west_bank[1]]
            nodes = nodes[:-1]
        kept.append([kind, bridge, site, nodes])
    assert removed == obsolete and outer_west and outer_north, "old cross or shore topology changed"
    roads[:] = kept

    # Reusing old indices keeps recorded trips on distant roads intact.
    deck = survey["yishanDeck"]
    assert len(deck) == len(lake_ids[1:6])
    controls = [(west, survey["westCross"]), (east, survey["eastT"]),
                (culdesac, survey["vehicleEnd"]), (south_junction, survey["youzhiCrossing"][-2]),
                *zip(west_bank, (survey["youzhiDeck"][0], survey["youzhiDeck"][-1])),
                *zip(lake_ids[1:6], deck)]
    for index, point in controls:
        vertices[index] = world(point)
    indices = {point: i for i, point in enumerate(vertices)}

    def index(point):
        xy = world(point)
        if xy not in indices:
            indices[xy] = len(vertices)
            vertices.append(xy)
        return indices[xy]

    def add(kind, site, line, bridge=False):
        nodes = [index(p) for p in line]
        assert len(set(nodes)) == len(nodes) >= 2, (site, line)
        roads.append([kind, int(bridge), site, nodes])

    # Join the measured arms into the existing through streets only once.
    tianmu = survey["tianmu"]
    north = survey["xixiNorth"]
    outer_west[3] = [index(tianmu[0]), *outer_west[3][1:]]
    outer_north[3] = [index(north[-1]), *outer_north[3][1:]]
    add("minor", "flc-riverbank", tianmu)
    add("minor", "flc-west-road", north)
    west_road = survey["youzhiCrossing"]
    west_deck = survey["youzhiDeck"]
    add("minor", "flc-west-road", [*west_road[:2], west_deck[0]])
    add("minor", "flc-west-road", west_deck, True)
    add("minor", "flc-west-road", [west_deck[-1], *west_road[5:7]])
    ring = survey["yishanRing"]
    add("service", "flc-east-bridge", [*ring[:4], deck[0]])
    add("service", "flc-east-bridge", deck, True)
    old_shore = vertices[lake_ids[-1]]
    join = [(old_shore[0] - left) / scale, (old_shore[1] + top) / scale]
    add("service", "flc-east-bridge", [deck[-1], *ring[9:], join])
    assert index(join) == lake_ids[-1]
    add("footway", "flc-shore-path", survey["eastFootpath"])
    for key in ("westPedestrianFacing", "frontWalk", "forecourtCrossing", "doorWalk"):
        add("pedestrian", "flc-forecourt", survey[key])
    # Preserve other buildings' former access points on their physical streets.
    # Only reproject those whose underlying old edge has moved or disappeared.
    segments = {(a, b): LineString([vertices[a], vertices[b]]) for _, _, _, row in roads
                for a, b in zip(row, row[1:])}
    for ident, (a, b, t) in places.items():
        if ((a, b) in segments or (b, a) in segments) and \
                vertices[a] == old_vertices[a] and vertices[b] == old_vertices[b]:
            continue
        old_point = LineString([old_vertices[a], old_vertices[b]]).interpolate(t, normalized=True)
        pair = min(segments, key=lambda pair: segments[pair].distance(old_point))
        places[ident] = [*pair, round(segments[pair].project(old_point, normalized=True), 6)]
    stop = [index(p) for p in survey["doorWalk"][-2:]]
    places["zjg-flc"] = [stop[1], stop[0], 0.]
    places["1335"] = [index(west_deck[1]), index(west_deck[2]), .5]
