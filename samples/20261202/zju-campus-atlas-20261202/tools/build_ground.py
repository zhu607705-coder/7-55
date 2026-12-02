"""Reconstruct editable campus surfaces from real vector features; do not texture a map plane."""
import argparse, subprocess, collections, concurrent.futures, gzip, json, math, urllib.request, time
from pathlib import Path
import cv2, mapbox_vector_tile, numpy as np
from pyproj import Transformer
from shapely import make_valid
from shapely.affinity import translate
from shapely.geometry import box, LineString, Point, Polygon, shape
from shapely.ops import transform, unary_union, linemerge

ROOT=Path(__file__).resolve().parents[1]
Z=14; N=2**Z; R=20037508.342789244
C=math.cos(math.pi/6); K=math.sqrt(.5)
MERC=Transformer.from_crs(32651,3857,always_xy=True).transform
UTM=Transformer.from_crs(3857,32651,always_xy=True).transform
TILES='https://tiles.openfreemap.org/planet/20261115_080022_pt/{z}/{x}/{y}.pbf'
def en(p):return (C*p[0]-.5*p[1]/K,.5*p[0]+C*p[1]/K)
def raw(p, digits=2):return [round(C*p[0]+.5*p[1],digits),round(K*(-.5*p[0]+C*p[1]),digits)]
def parts(g,typ):
    if g.is_empty:return []
    if g.geom_type==typ:return [g]
    return [p for c in getattr(g,'geoms',[]) for p in parts(c,typ)]
def pack(poly):return [[raw(x) for x in r.coords] for r in [poly.exterior,*poly.interiors]]
def write(path,obj):path.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')))
def download(cache,x,y):
    path=cache/f'{Z}-{x}-{y}.pbf'
    if not path.exists():
        for attempt in range(3):
            try:
                data=subprocess.check_output(['curl','--compressed','-fsSL','--max-time','25',TILES.format(z=Z,x=x,y=y)])
                if data[:2]==b'\x1f\x8b':data=gzip.decompress(data)
                mapbox_vector_tile.decode(data);path.write_bytes(data);break
            except Exception:
                if attempt==2:raise
                time.sleep(attempt+1)
    return mapbox_vector_tile.decode(path.read_bytes(),default_options={'y_coord_down':True})
def ground(key,area,cache):
    origin=en(area['origin']); bounds=Polygon([en(p) for p in area['outline']]).buffer(0)
    extent=transform(MERC,translate(bounds.buffer(180),xoff=origin[0],yoff=origin[1]))
    l,b,r,t=extent.bounds;tile=lambda m:math.floor((m+R)*N/(2*R))
    pairs=[(x,y) for x in range(tile(l),tile(r)+1) for y in range(tile(-t),tile(-b)+1)]
    vectors=collections.defaultdict(list)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for (x,y),doc in zip(pairs,pool.map(lambda pair:download(cache,*pair),pairs)):
            side=2*R/N;X=x*side-R;Y=R-y*side
            for layer in ['building','transportation','water','waterway','park','landcover','landuse']:
                sub=doc.get(layer,{})
                for f in sub.get('features',[]):
                    tags=f['properties']; cls=tags.get('class',''); subcls=tags.get('subclass','')
                    if layer=='transportation' and (cls in ['rail','aerialway','ferry','pier'] or tags.get('brunnel')=='tunnel'):continue
                    if layer=='landuse' and cls not in ['grass','pitch','recreation_ground','village_green','flowerbed','garden','park','parking','pedestrian','cemetery']:continue
                    g=make_valid(shape(f['geometry']));E=sub['extent']
                    g=g.intersection(box(0,0,E,E)); 
                    if g.is_empty:continue
                    def local(px,py):
                        east,north=UTM(X+np.asarray(px)*side/E,Y-np.asarray(py)*side/E)
                        return np.asarray(east)-origin[0],np.asarray(north)-origin[1]
                    geom=transform(local,g).intersection(bounds.buffer(160))
                    if not geom.is_empty:vectors[(layer,cls,subcls,tags.get('brunnel',''))].append(geom)
    osm_build=[g for k,gs in vectors.items() if k[0]=='building' for v in gs for g in parts(v,'Polygon')]
    official=[Polygon([en(p) for p in rings[0]],[[en(p) for p in h] for h in rings[1:]]) for f in area['objects'] if f['kind']=='building' for rings in f['polys']]
    # Fit one translation using all overlapping building footprints. Record uncertain campuses separately.
    minx,miny,maxx,maxy=bounds.bounds;step=3;pad=60
    W=int((maxx-minx)/step)+1;H=int((maxy-miny)/step)+1
    def occupancy(polys,padding):
        img=np.zeros((H+padding*2,W+padding*2),np.uint8)
        for p in polys:
            for n,ring in enumerate([p.exterior,*p.interiors]):
                P=np.asarray(ring.coords);uv=np.round((P-[minx,miny])/step+padding).astype(np.int32);cv2.fillPoly(img,[uv],1 if n==0 else 0)
        return img
    official_mask=occupancy(official,pad);osm_mask=occupancy(osm_build,0)
    score=0;dx=dy=0
    if len(osm_build)>4 and osm_mask.any():
        corr=cv2.matchTemplate(official_mask,osm_mask,cv2.TM_CCORR_NORMED)
        _,score,_,(px,py)=cv2.minMaxLoc(corr)
        if score>.38:dx=(px-pad)*step;dy=(py-pad)*step
    if key=='zjg':
        # Registration computed on the full illustrated extent; keep the same world frame after cropping.
        dx,dy=-9,0
    sports=[Polygon([en(p) for p in rings[0]]) for f in area['objects'] if f['kind']=='sport'
            for rings in (f.get('groundParts') or ([f['groundFootprint']] if f.get('pitchAnchors') else f['polys']))]
    # The school illustration includes vertical facades in some silhouettes.
    # Use the independently traced ground perimeter when clipping nearby paths.
    buildings = [Polygon([en(p) for p in rings[0]], [[en(p) for p in h] for h in rings[1:]])
                 for f in area['objects'] if f['kind']=='building'
                 for rings in (f.get('groundParts') or ([f['groundFootprint']] if f.get('groundFootprint') else f['polys']))]
    occupied=unary_union([make_valid(p) for p in buildings+sports])
    if key == 'zjg':
        courts=json.loads((ROOT/'details/marine-court-walls.json').read_text())
        frontage=courts['frontage']
        cx,cy,unit=frontage['frame']
        def court_coords(ring):
            return [(cx+u*unit,cy-v*unit) for u,v in ring]
        def site_polygon(ring):
            return Polygon(court_coords(ring))
        replaced_axis=LineString(court_coords(frontage['replacedServiceAxis'])).buffer(.8, cap_style='square')
        frontage_axis=LineString(court_coords(frontage['route']))
        def meet_frontage(p):
            node=Point(p)
            if replaced_axis.covers(node) and frontage_axis.distance(node)<2:
                return frontage_axis.interpolate(frontage_axis.project(node)).coords[0]
            return p
        surfaces=next(f for f in area['objects'] if f['id']=='958')['groundParts']
        court_pads=[Polygon([en(p) for p in rings[0]]) for rings in surfaces]
        survey=json.loads((ROOT/'details/zijingang-landscape.json').read_text())
        walk=next(s for s in survey['sites'] if s['id']=='zjg-lake-walk')
        l,n,step=survey['frames'][walk['frame']]
        deck=LineString([(l+u*step,n-v*step) for u,v in walk['route']]).buffer(.07)
        open_water=translate(unary_union([g for k,gs in vectors.items() if k[0]=='water' for g in gs]),xoff=dx,yoff=dy)
        avenue=json.loads((ROOT/'details/qiushi-avenue.json').read_text())
        avenue_left,avenue_top,avenue_unit=avenue['frame']
        reach=avenue['northReach']
        def bank(points):
            return [en((avenue_left+x*avenue_unit, avenue_top-y*avenue_unit)) for x,y in points]
        north_channel=Polygon(bank(reach['fieldBank'] + reach['libraryBank'][::-1]))
        assert north_channel.is_valid and bounds.covers(north_channel)
        mouth=north_channel.exterior.interpolate(.5)
        open_water=open_water.union(north_channel)
        # The older vector bank intrudes into the completed roadside block.
        learning=next(s for s in survey['sites'] if s['id']=='zjg-flc')
        left,top,spacing=survey['frames'][learning['frame']]
        riverbank=Polygon([(left+u*spacing,top-v*spacing) for u,v in learning['dryBank']])
        open_water=open_water.difference(riverbank)
        # The OSM service spur terminates in the stand. IMAP shows paved aisles
        # along the two sides of the seating and a path past the low blue roof.
        def stand_point(uv):
            return en((116.7323 + uv[0]*.3704174075, 308.9114 - uv[1]*.3704174075))
        stand_spur=LineString([stand_point(p) for p in [(220,121),(288,-3),(405,31)]]).buffer(2.1)
    pedestrian_alignments=[]
    result={'offset' :[dx,dy],'fit':round(score,3),'roads':[],'areas':[],'footprints':{}}
    area_sources={}
    for (layer,cls,subcls,bridge),geoms in vectors.items():
        if layer=='building':continue
        merged=translate(unary_union(geoms),xoff=dx,yoff=dy).intersection(bounds)
        if layer in ['transportation','waterway']:
            if key=='zjg' and layer=='transportation' and (subcls or cls)=='service':
                merged=merged.difference(stand_spur)
                # The vector service road is the same frontage shifted into the courts.
                # Remove its east-west stretches before road rendering and path recovery.
                # Keep transverse streets at both junctions and along the frontage.
                kept=[]
                for line in parts(merged,'LineString'):
                    if line.disjoint(replaced_axis):
                        kept.append(line)
                        continue
                    for a,b in zip(line.coords,line.coords[1:]):
                        segment=LineString([a,b])
                        if abs(b[0]-a[0]) > 4*abs(b[1]-a[1]):
                            segment=segment.difference(replaced_axis)
                        else:
                            segment=LineString([meet_frontage(a),meet_frontage(b)])
                        kept.extend(parts(segment,'LineString'))
                merged=unary_union(kept)
            if key=='zjg' and layer=='transportation' and bridge!='bridge':
                # Keep the measured axes through narrow places where full-width
                # vehicle carriageways were clipped. Walking uses its own clearance.
                source=parts(merged,'LineString')
                if len(source)>1:source=parts(linemerge(source),'LineString')
                pedestrian_alignments.extend([subcls or cls,[raw(p) for p in ln.simplify(.30).coords]]
                                              for ln in source if ln.length>=4)

                widths={'motorway':15,'trunk':13,'primary':11,'secondary':9,'tertiary':7.4,'minor':5.8,'service':4.5,'footway':2.3,'path':1.8,'pedestrian':3.4,'cycleway':2.7}
                half=widths.get(subcls or cls,5.8)/2
                merged=merged.difference(occupied.buffer(half+.35)).intersection(bounds.buffer(-half))
            if key == 'zjg' and layer == 'waterway':
                merged=merged.difference(open_water)
            if key == 'zjg' and layer == 'transportation' and (subcls or cls) == 'path':
                merged=merged.difference(deck)
            lines=parts(merged,'LineString')
            if len(lines)>1:lines=parts(linemerge(lines),'LineString')
            for line in lines:
                if line.length<4:continue
                if key=='zjg' and layer=='waterway' and north_channel.buffer(3).covers(line) and all(
                    north_channel.distance(line.interpolate(s,normalized=True)) < .02 for s in (0,1)
                ):
                    continue  # A short excursion of the old centreline outside the retraced bank.
                route='stream' if layer=='waterway' else (subcls or cls)
                if route in ['rail','service_rail','tram','subway','light_rail','construction']:continue
                result['roads'].append([route,bridge=='bridge',[raw(p) for p in line.simplify(.45).coords]])
        else:
            if layer=='water':
                kind='water'
                if key=='zjg': merged=merged.difference(riverbank)
            elif cls=='parking' or cls=='pedestrian':kind='paving'
            elif cls=='pitch':kind='field'
            elif layer=='park' and merged.area>bounds.area*.52:continue
            elif layer=='landcover' and cls not in ['grass','wood','farmland','wetland','scrub']:continue
            else:kind='wood' if cls=='wood' else 'lawn'
            for p in parts(merged,'Polygon'):
                if key=='zjg' and kind=='field' and any(p.intersection(pad).area > .5*min(pad.area,p.area) for pad in court_pads):
                    continue  # The two surveyed pads replace the displaced pitch outlines.
                if key=='zjg' and kind=='water' and p.covers(mouth):
                    # One continuous surface at the fork, without the vector centreline or a bank across the mouth.
                    p=p.union(north_channel)
                    area_sources[len(result['areas'])]='OpenStreetMap、浙江大学校园地图水岸描线'
                if p.area>18:result['areas'].append([kind,pack(p.simplify(.65))])
    if key=='zjg':
        assert area_sources, 'the north channel must meet the mapped western river'
        for outline in reach['lawns']:
            for lawn in parts(Polygon(bank(outline)).difference(open_water), 'Polygon'):
                if lawn.area < 4: continue
                area_sources[len(result['areas'])]='浙江大学校园地图滨水绿地'
                result['areas'].append(['riverbank',pack(lawn.simplify(.30))])
        area_names={}
        def court_surface(kind, name, shape):
            for part in parts(shape,'Polygon'):
                if part.area < 1: continue
                index=len(result['areas'])
                area_sources[index]='浙江大学校园地图、Esri World Imagery，地表比例估算'
                area_names[index]=name
                result['areas'].append([kind,pack(part)])
        for bank,pad in zip(courts['banks'],court_pads,strict=True):
            court_surface('basketball',bank['label']+'场坪',pad)
        court_surface('court-apron','海洋与计算中心楼临场铺地',site_polygon(frontage['apron']).difference(occupied))
        court_surface('court-verge','两片篮球场间绿地',site_polygon(frontage['green']).difference(occupied))
        result['areaSources']=area_sources
        result['areaNames']=area_names
        stand = next(f for f in area['objects'] if f['id']=='742')
        for path in stand['aisles']:
            line=LineString([en(p) for p in path]).difference(occupied.buffer(1.55))
            for section in parts(line, 'LineString'):
                if section.length>2.5:result['roads'].append(['footway',False,[raw(p) for p in section.coords]])
    # Replace a schematic generic outline only for a unique, strong footprint match.
    from shapely.strtree import STRtree
    footprints=[translate(g,xoff=dx,yoff=dy) for g in osm_build];tree=STRtree(footprints);claimed=set()
    for f in area['objects']:
        if f['kind']!='building' or len(f['polys'])!=1:continue
        rings=f['polys'][0];p=make_valid(Polygon([en(x) for x in rings[0]],[[en(x) for x in h] for h in rings[1:]]))
        options=[]
        for j in tree.query(p):
            g=footprints[j];over=p.intersection(g).area/max(.01,p.union(g).area)
            if over>.60:options.append((j,over))
        if len(options)==1 and options[0][0] not in claimed:
            j,ratio=options[0];claimed.add(j);result['footprints'][f['id']]=pack(footprints[j].simplify(.26))
    if pedestrian_alignments:result['pedestrianAlignments']=pedestrian_alignments
    print(key,len(result['roads']),len(result['areas']),len(result['footprints']),result['offset'],result['fit'],flush=True);return result

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--cache',type=Path,required=True);args=ap.parse_args();args.cache.mkdir(parents=True,exist_ok=True)
    atlas=json.loads((ROOT/'atlas.json').read_text());data={}
    for k,area in atlas.items():
        if k!='other':data[k]=ground(k,area,args.cache)
    write(ROOT/'details/ground.json',data)
