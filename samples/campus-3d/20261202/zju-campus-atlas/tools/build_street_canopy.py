"""Locate roadside crowns on the registered Zijingang illustration, in metres."""
import argparse
import json
from math import floor, hypot
from pathlib import Path

import cv2
from shapely import make_valid
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

from build_ground import ROOT, en, raw, write
from build_planting import illustration
from build_walkways import WIDTH


def build(cache):
    campus = json.loads((ROOT / 'atlas.json').read_text())['zjg']
    paths = json.loads((ROOT / 'details/walkways.json').read_text())
    planted = json.loads((ROOT / 'details/campus-planting.json').read_text())
    survey = json.loads((ROOT / 'details/ground.json').read_text())['zjg']
    avenue = json.loads((ROOT / 'details/qiushi-avenue.json').read_text())
    frontage = json.loads((ROOT / 'details/marine-court-walls.json').read_text())['frontage']
    photo, left, top, pixel = illustration(campus, cache)
    b, g, r = cv2.split(photo.astype('float32'))
    cover = cv2.blur(((g > r*1.12) & (g > b*1.38) & (g > 42)).astype('float32'), (7, 7))
    mean = cv2.blur(g, (7, 7))
    variance = cv2.blur(g*g, (7, 7)) - mean*mean

    def score(point):
        x, y = raw(point)
        # The crown seen on the oblique map is above its base in the image.
        u, v = round((x-left)/pixel), round((top-y-2.3)/pixel)
        if not (0 <= u < cover.shape[1] and 0 <= v < cover.shape[0]):
            return 0
        if cover[v,u] < .70 or mean[v,u] > 161 or variance[v,u] < 135:
            return 0
        return cover[v,u] * min(variance[v,u], 1100)

    def polygon(rings):
        return make_valid(Polygon([en(p) for p in rings[0]], [[en(p) for p in hole] for hole in rings[1:]]))

    excluded = [polygon(rings) for kind,rings in survey['areas'] if kind in ('water', 'field', 'basketball', 'court-apron')]
    for f in campus['objects']:
        if f['kind'] in ('building','water','sport','planned'):
            shapes = f.get('groundParts') or ([f['groundFootprint']] if f.get('groundFootprint') else f['polys'])
            excluded.extend(polygon(s).buffer(.85) for s in shapes if len(s[0]) >= 3)
    roads = []
    for kind, bridge, site, ids in paths['roads']:
        line = LineString([(paths['nodes'][i][0], -paths['nodes'][i][1]) for i in ids])
        width = avenue['carriageWidth'] if site == 'qiushi-avenue' else avenue['sidewalkWidth'] if site == 'qiushi-sidewalk' else frontage['width'] if site == 'court-frontage' else WIDTH.get(kind, 5.8)
        excluded.append(line.buffer(width*.5+.7))
        if not bridge and kind in ('tertiary','secondary','minor','residential','service') and site != 'connection':
            roads.append((line, width))
    forbidden = STRtree(excluded)
    occupied = {}
    def near(x,y):
        return [(floor(x/8)+i, floor(y/8)+j) for i in (-1,0,1) for j in (-1,0,1)]
    def claim(x,y):
        occupied.setdefault((floor(x/8),floor(y/8)),[]).append((x,y))
    for p in campus['canopy'] + planted['canopy']:
        claim(*en(p))
    positions = []
    west,north,step = frontage['frame']
    for u,v in frontage['vergeTrees']:
        x,y = west+u*step,north-v*step
        assert not len(forbidden.query(Point(x,y),predicate='intersects')), "court tree outside its verge"
        if not any(hypot(x-a,y-b)<4 for cell in near(x,y) for a,b in occupied.get(cell,[])):
            positions.append(raw((x,y)))
            claim(x,y)
    for line, width in roads:
        for s in range(4, int(line.length), 8):
            p = line.interpolate(s)
            a, b = line.interpolate(s-.5), line.interpolate(s+.5)
            norm = hypot(b.x-a.x,b.y-a.y)
            if norm < .01:
                continue
            for side in (-1,1):
                candidates = []
                for offset in (1.9,3.9,5.9,8.1):
                    d = side*(width/2+offset)/norm
                    xy = (p.x-d*(b.y-a.y), p.y+d*(b.x-a.x))
                    merit = score(xy)
                    if merit and not len(forbidden.query(Point(xy),predicate='intersects')):
                        candidates.append((merit,xy))
                for _,(x,y) in sorted(candidates, reverse=True):
                    if any(hypot(x-u,y-v) < 6.9 for key in near(x,y) for u,v in occupied.get(key,[])):
                        continue
                    positions.append(raw((x,y))); claim(x,y); break

    # Outside the road buffer, recover the small groves on the two banks from
    # the same crown evidence, leaving the open lawns visible between groups.
    ox, oy, scale = avenue['frame']
    for ring in avenue['northReach']['lawns']:
        lawn = Polygon([en((ox + u*scale, oy - v*scale)) for u,v in ring]).buffer(-2)
        west, south, east, north = lawn.bounds
        candidates = []
        for x in range(floor(west), int(east)+1, 3):
            for y in range(floor(south), int(north)+1, 3):
                p = Point(x,y)
                if lawn.contains(p) and not len(forbidden.query(p, predicate='intersects')):
                    merit = score((x,y))
                    if merit:
                        candidates.append((merit,x,y))
        for _,x,y in sorted(candidates, reverse=True):
            if any(hypot(x-u,y-v) < 7.8 for key in near(x,y) for u,v in occupied.get(key,[])):
                continue
            positions.append(raw((x,y)))
            claim(x,y)
    write(ROOT / 'details/street-canopy.json', positions)
    print(len(positions), 'additional mapped roadside and riverbank crowns')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache', type=Path, required=True)
    build(parser.parse_args().cache)
