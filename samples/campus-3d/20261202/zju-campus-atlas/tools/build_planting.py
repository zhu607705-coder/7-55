"""Trace planted ground near campus buildings from ZJU's public illustrated map."""
import argparse
import concurrent.futures
import json
import math
import re
from pathlib import Path
from urllib.parse import urlencode

import cv2
import numpy as np
from shapely import make_valid
from shapely import contains_xy
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

from build_ground import ROOT, en, raw, pack, parts
from prepare import fetch_cached


def illustration(area, cache):
    config = json.loads(re.search(r'basemap_wms_param = (\[.*?\]);', (cache/'config.js').read_text())[1])
    row = next(r for r in config if r['layers'] == 'zjg')
    res = min(json.loads(row['resolution']), key=lambda x: abs(x-.74))
    tx, ty = map(float, row['tileorigin'].split(','))
    ox, oy = area['origin']
    l, b, r, t = Polygon(area['outline']).bounds
    size = res*256
    i0, i1 = [math.floor((x+ox-tx)/size) for x in (l,r)]
    j0, j1 = [math.floor((ty-y-oy)/size) for y in (t,b)]
    image = np.full(((j1-j0+1)*256,(i1-i0+1)*256,3),255,np.uint8)
    def tile(ij):
        i,j=ij
        x,y=tx+i*size,ty-j*size
        q=dict(SERVICE='WMS',VERSION='1.1.1',REQUEST='GetMap',LAYERS='zjg',STYLES='',SRS=row['projection'],BBOX=','.join(map(str,(x,y-size,x+size,y))),WIDTH=256,HEIGHT=256,FORMAT='image/png')
        payload=fetch_cached(cache/f'zjg-{res}-{i}-{j}.png',row['url']+'?'+urlencode(q))
        return i,j,cv2.imdecode(np.frombuffer(payload,np.uint8),cv2.IMREAD_COLOR)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        for i,j,data in pool.map(tile,[(i,j) for i in range(i0,i1+1) for j in range(j0,j1+1)]):
            image[(j-j0)*256:(j-j0+1)*256,(i-i0)*256:(i-i0+1)*256]=data
    return image,tx+i0*size-ox,ty-j0*size-oy,res


def planted_canopy(area, soil, green, channel, left, top, step):
    # Tree symbols contain both shaded and sunlit foliage. A uniformly coloured
    # lawn stays open even if its green hue matches the adjacent grove.
    cover = cv2.blur(green.astype('float32'), (7, 7))
    mean = cv2.blur(channel, (7, 7))
    variance = cv2.blur(channel * channel, (7, 7)) - mean * mean
    inner = soil.buffer(-2.8)
    existing = STRtree([Point(en(p)) for p in area['canopy']])
    x0, y0, x1, y1 = inner.bounds
    positions = []
    rng = np.random.default_rng(42)
    for row, y in enumerate(np.arange(y0, y1, 9.5)):
        for x in np.arange(x0 + 5.5 * (row % 2), x1, 11):
            e, n = x + rng.uniform(-1.6, 1.6), y + rng.uniform(-1.4, 1.4)
            coordinate = raw((e, n))
            px, py = round((coordinate[0] - left) / step), round((top - coordinate[1]) / step)
            if not (0 <= py < cover.shape[0] and 0 <= px < cover.shape[1]):
                continue
            if cover[py, px] < .78 or variance[py, px] < 160 or mean[py, px] > 129:
                continue
            if contains_xy(inner, e, n) and not len(existing.query(Point(e, n), predicate='dwithin', distance=5)):
                positions.append(coordinate)
    return positions


def build(cache):
    area=json.loads((ROOT/'atlas.json').read_text())['zjg']
    ground=json.loads((ROOT/'details/ground.json').read_text())['zjg']
    im,left,top,step=illustration(area,cache)
    b,g,r=cv2.split(im.astype('float32'))
    green=((g>r*1.12)&(g>b*1.38)&(g>42)).astype('uint8')
    kernel=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3))
    mask=cv2.morphologyEx(green,cv2.MORPH_CLOSE,kernel)
    mask=cv2.morphologyEx(mask,cv2.MORPH_OPEN,kernel)
    contours,tree=cv2.findContours(mask,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
    def polygon(rings):
        return make_valid(Polygon([en(p) for p in rings[0]],[[en(p) for p in hole] for hole in rings[1:]]))
    widths={'motorway':15,'trunk':13,'primary':11,'secondary':9,'tertiary':7.4,'minor':5.8,'service':4.5,'footway':2.3,'path':1.8,'cycleway':2.7,'pedestrian':3.4,'stream':3.3}
    blocked=[LineString([en(p) for p in path]).buffer(widths.get(kind,6)*.68+1) for kind,_,path in ground['roads']]
    # The final walk network also contains the field-surveyed paths through
    # courtyards. Its node coordinates are east/south, unlike the map rings.
    walk=json.loads((ROOT/'details/walkways.json').read_text())
    for kind, _, _, nodes in walk['roads']:
        path=[(walk['nodes'][n][0],-walk['nodes'][n][1]) for n in nodes]
        if len(path)>1:
            blocked.append(LineString(path).buffer(widths.get(kind,2.4)/2+.32))
    physics=json.loads((ROOT/'details/physics-garden.json').read_text())
    west,north,scale=physics['frameOrigin']
    detailed_soil=[Polygon([(west+u*scale,north-v*scale) for u,v in bed['ring']]) for bed in physics['beds']]
    blocked.extend(detailed_soil)
    south=json.loads((ROOT/'details/guantong-south.json').read_text())
    east,north,step_m=south['surveyFrame']
    blocked.append(Polygon([(east+u*step_m,north-v*step_m) for u,v in south['outline']]).buffer(.85))
    # The illustration shows a tree-lined footpath beside the Bifeng residences.
    # Its overhanging canopy must not be traced as a continuous planted bed.
    for path in json.loads((ROOT/'details/campus-walk-traces.json').read_text()).values():
        blocked.append(LineString([en(p) for p in path]).buffer(1.4))
    blocked.extend(polygon(r) for k,r in ground['areas'] if k=='water')
    shapes=[]; ids=[]
    for f in area['objects']:
        rings=f.get('groundParts') or ([f['groundFootprint']] if f.get('groundFootprint') else f['polys'])
        shape=unary_union([polygon(r) for r in rings])
        if f['kind']=='building':
            shapes.append(shape);ids.append(f['id']);blocked.append(shape.buffer(.85))
        elif f['kind'] in ('sport','water','planned','pave') or f.get('survey'):
            blocked.append(shape.buffer(1))
    zone=unary_union(shapes).buffer(50).intersection(polygon([area['outline']])).difference(unary_union(blocked))
    gardens=[];soils=[];index=STRtree(shapes)
    def ring(c):
        return [en([left+x*step,top-y*step]) for x,y in c[:,0,:]]
    for i,contour in enumerate(contours):
        if tree[0,i,3]!=-1 or cv2.contourArea(contour)<24:continue
        holes=[];j=tree[0,i,2]
        while j!=-1:
            if len(contours[j])>=3:holes.append(ring(contours[j]))
            j=tree[0,j,0]
        orig=make_valid(Polygon(ring(contour),holes))
        for p in parts(orig.intersection(zone),'Polygon'):
            if p.area<16 or p.buffer(-.95).is_empty:continue
            # The oblique illustration shows the teeth of tree crowns around wide
            # lawns. Round those into a ground edge while retaining narrow beds.
            interior = p.buffer(-2.6)
            outline = p if interior.is_empty else interior.buffer(2.6)
            for bed in parts(outline.simplify(.65).intersection(zone),'Polygon'):
                if bed.area<16:continue
                owner=ids[index.nearest(bed.representative_point())]
                gardens.append([owner,pack(bed)])
                soils.append(bed)
    soil=unary_union(soils)
    canopy=planted_canopy(area,soil,green,g,left,top,step)
    # Distinguish contiguous dark, textured planting symbols from uniform lawns.
    # Confine the raised beds to traced ground; don't turn surrounding crowns
    # over roofs, roads or rivers into solid ground cover.
    shade=cv2.blur((green*(g<124)).astype('float32'),(7,7))
    coverage=cv2.blur(green.astype('float32'),(7,7))
    average=cv2.blur(g,(7,7))
    variation=cv2.blur(g*g,(7,7))-average*average
    dense=((shade>.53)&(coverage>.87)&(variation>130)).astype('uint8')
    dense=cv2.morphologyEx(dense,cv2.MORPH_OPEN,kernel)
    outlines,hierarchy=cv2.findContours(dense,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
    garden_index=STRtree(soils)
    layers=[]
    if hierarchy is not None:
        for i,c in enumerate(outlines):
            if hierarchy[0,i,3]!=-1 or cv2.contourArea(c)<28:continue
            holes=[];j=hierarchy[0,i,2]
            while j!=-1:
                if len(outlines[j])>=3:holes.append(ring(outlines[j]))
                j=hierarchy[0,j,0]
            patch=make_valid(Polygon(ring(c),holes))
            for ix in sorted(garden_index.query(patch,predicate='intersects')):
                for clipped in parts(soils[ix].buffer(-.42).intersection(patch),'Polygon'):
                    if clipped.area<20 or clipped.buffer(-1.15).is_empty:continue
                    # simplify before clipping again so cuts never jump across paths
                    for piece in parts(clipped.simplify(.72).intersection(soils[ix]),'Polygon'):
                        if piece.area<19:continue
                        # Low planting blends into the lawn along a sloping margin.
                        # Preserve splits and holes when a narrow patch pinches out.
                        core=piece.buffer(-.75,join_style=2)
                        caps=[pack(p) for p in parts(core,'Polygon')]
                        margins=[pack(p) for p in parts(piece.difference(core),'Polygon')]
                        layers.append([int(ix),caps,margins])
    nearby=[sorted(ids[i] for i in index.query(bed,predicate='dwithin',distance=22)) for bed in soils]
    covered=set().union(*map(set,nearby))
    print('Within 22 m:',len(covered),'of',len(ids),'building records;',len(layers),'dense planting patches')
    (ROOT/'details/campus-planting.json').write_text(json.dumps(dict(beds=gardens,canopy=canopy,nearby=nearby,understory=layers),separators=(',',':')))
    print(len(gardens),'planted areas;',len(set(x[0] for x in gardens)),'adjacent buildings;',len(canopy),'canopy positions')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path,required=True)
    build(parser.parse_args().cache)
