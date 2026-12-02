"""Place the shared grandstand on the bisector of the two rendered straights."""
import math

import numpy as np
from shapely.geometry import LineString

from build_ground import en, raw


def align_athletics(records):
    edges = []
    # Pitch corners measured in the official map crops: near left, near right, far left.
    for ident, origin, corners, facing in [
        ('956', (60.4073, 326.4764), [(53,266),(229,317),(169,70)], 1),
        ('955', (184.9823, 289.5664), [(66,271),(242,323),(182,78)], -1),
    ]:
        anchors = [[origin[0]+x*.3704174, origin[1]-y*.3704174] for x,y in corners]
        a,b,c = (np.array(en(p)) for p in anchors)
        width, depth = np.linalg.norm(b-a), np.linalg.norm(c-a)
        across = (b-a)/width
        along = np.array([-across[1], across[0]])
        if along @ (c-a) < 0:
            along *= -1
        center = a + (width*across + depth*along)/2
        scale = min(width/68, depth/105)
        # 36.5 m inner radius + eight lanes + surrounding buffer, in model units.
        radius, half_straight = 47.1*scale, 42.195*scale
        ends = [center-along*half_straight, center+along*half_straight]
        perimeter = LineString(ends).buffer(radius, quad_segs=28)
        records[ident].update(pitchAnchors=anchors, groundFootprint=[[raw(p) for p in perimeter.exterior.coords]])
        edges.append((center+facing*radius*across, along, center))
    west, east = edges
    north = west[1] + east[1]
    north /= np.linalg.norm(north)
    right = np.array([north[1], -north[0]])
    # At the average midfield station intersect both facing lines with the same
    # cross-section. Equal perpendicular distances define the internal bisector.
    station = (west[2]+east[2])/2
    hits = [p + along*((station-p) @ north)/(along @ north) for p,along,_ in edges]
    mid = (hits[0]+hits[1])/2

    # Preserve the length and width measured on the school illustration.
    size = lambda dx,dy: math.hypot(*en((dx*.3704174, -dy*.3704174)))
    width,length = size(36,18),size(134,-242)
    def point(x,z):
        return raw(mid + right*x + north*z, digits=6)
    corners = [point(s*width/2,t*length/2) for s,t in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    stand = records['742']
    stand.update(at=point(0,0), groundFootprint=[corners + [corners[0]]],
                 alias='东西田径场中央看台 两个操场之间的看台')
    # West aisle and east aisle flank the seating. Two beds lie between the
    # east aisle and the east face. Both aisles meet the existing northern path.
    west_x, east_x = -width/2-2.8, width/2+7.5
    end = length/2+4
    stand['aisles'] = [[point(x,-end),point(x,end)] for x in (west_x,east_x)]
    stand['aisles'].append([point(west_x,end),point(east_x,end),[266.75,297.43]])
