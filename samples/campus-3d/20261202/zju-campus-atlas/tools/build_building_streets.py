"""Place two human-height views on connected campus paths for each building.

Run against the actual uncompressed campus GLB. Sightlines include other wings,
trees and street furniture. No personal photos or imagery are baked into this data.
"""
import argparse
import json
import math
import re
from collections import defaultdict, deque
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

from street_scene_geometry import AtlasGeometry

ROOT = Path(__file__).resolve().parents[1]


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def read_json(name):
    return json.loads((ROOT / name).read_text())


class Stations:
    def __init__(self, scene):
        net = read_json('details/walkways.json')
        lookup={tuple(p):i for i,p in enumerate(net['nodes'])}
        for filename in ('details/street-facilities.json','details/building-approaches.json'):
            for route in read_json(filename)['routes']:
                ids=[]
                if tuple(route['points'][0]) not in lookup:
                    raise ValueError('Disconnected trace '+route['name'])
                for point in route['points']:
                    key=tuple(point)
                    if key not in lookup:
                        lookup[key]=len(net['nodes'])
                        net['nodes'].append(point)
                    ids.append(lookup[key])
                kind=route.get('type','footway')
                net['roads'].append(['footway' if kind=='bridge' else kind,kind=='bridge',route['name'],ids])
        for link in read_json('details/campus-cycle-links.json')['links']:
            ids = [link['from']]
            for point in link['via']:
                key = tuple(point)
                if key not in lookup:
                    lookup[key] = len(net['nodes'])
                    net['nodes'].append(point)
                ids.append(lookup[key])
            ids.append(link['to'])
            net['roads'].append([link.get('type','cycleway'), False, 'campus-access/'+link['name'], ids])
        self.net = net
        nodes = np.array(net['nodes'])
        links = defaultdict(set)
        edges = {}
        for kind, bridge, site, road in net['roads']:
            for a, b in zip(road, road[1:]):
                links[a].add(b)
                links[b].add(a)
                edges[min(a,b),max(a,b)] = (kind, bridge, site)
        main = set()
        todo = deque([net['places']['1222'][0]])
        while todo:
            a = todo.popleft()
            if a not in main:
                main.add(a)
                todo.extend(links[a]-main)
        cursors, pos, costs = [], [], []
        for (a,b),(kind,bridge,site) in edges.items():
            if a not in main: continue
            start,end=nodes[[a,b]]
            count=max(1, math.ceil(np.linalg.norm(end-start)/3.0))
            for i in range(count):
                t=(i+.5)/count
                point=start+(end-start)*t
                cursors.append([a,b,round(t,6)])
                pos.append([point[0],1.90,point[1]])
                costs.append(0 if kind in ('footway','path','pedestrian','passage','steps') else
                             .16 if kind in ('minor','service','track','cycleway') else .37)
        self.eye=np.asarray(pos)
        # A short local probe resolves steps, pavements and slightly raised landings.
        floor=self.eye.copy()
        floor[:,1]=2.05
        _,drop,_=scene.hit(floor,np.tile([0,-1,0],(len(floor),1)))
        good=(drop<3.5)&(drop>.14)
        self.eye[good,1]=floor[good,1]-drop[good]+1.64
        self.cursors=np.array(cursors)
        self.cost=np.array(costs)
        for direction in ([0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]):
            owner,distance,_=scene.hit(self.eye,np.tile(direction,(len(pos),1)))
            if direction[1]:
                self.cost+=np.where((owner>0)&(distance<40),1.4,0)
            else:
                self.cost+=np.where(distance<1.05,2.1,0)


def cues_for(scene, owner, original):
    cues = scene.components(owner)
    if not cues: return []
    ordered=sorted(cues,key=lambda c:(c[0][0],np.linalg.norm(c[1][[0,2]]-original),c[0][1:]))
    result=[]
    for rank,limit in enumerate([55,32,26,24]):
        group=[c for c in ordered if c[0][0]==rank]
        if not group: continue
        centers=np.array([c[1] for c in group])
        keep=[0]
        residual=np.linalg.norm(centers-centers[0],axis=1)
        while len(keep)<min(len(group),limit) and np.max(residual)>1.4:
            best=np.argmax(residual)
            keep.append(best)
            residual=np.minimum(residual,np.linalg.norm(centers-centers[best],axis=1))
        result.extend(group[i] for i in keep)
    # From across the road the distinctive feature can be high on the building,
    # for example a clock face, clerestory, arch or the underside of a gallery.
    height=scene.bounds[owner][1][1]
    skyline=[]
    for label,triangles in scene.parts[owner]:
        specific=re.search('钟面|钟盘|拱额|桥拱|大跨|连廊|挑檐|悬索|弧形|折面|廊桥|山花|采光带|弧窗|塔冠|歇山|柱列',label)
        if not specific and not re.search('檐口|窗带|拱|顶沿|女儿墙|屋面',label): continue
        mid=triangles.mean(axis=1)
        normals=np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0])
        area=np.linalg.norm(normals,axis=1)
        keep=np.flatnonzero((area>.20)&(mid[:,1]>max(2.0,height*.23))&(mid[:,1]<height+1))
        if not len(keep): continue
        j=keep[np.argmin(abs(mid[keep,1]-height*.61)+.035*np.linalg.norm(mid[keep][:,[0,2]]-original,axis=1))]
        skyline.append((0 if specific else 1,abs(mid[j,1]-height*.64),((4,0,0),mid[j],normals[j]/area[j],label,triangles[j])))
    skyline.sort(key=lambda c:c[:2])
    upper=[]
    for _,__,cue in skyline:
        if len(upper)>=14: break
        if all(np.linalg.norm(cue[1]-c[1])>4 for c in upper): upper.append(cue)
    return result+upper


def composition(scene, owner, eye, aim):
    front=unit(aim-eye)
    right=unit(np.cross(front,[0,1,0]))
    up=np.cross(right,front)
    # Cover a portrait frame plus the additional margins of a landscape frame.
    grid=np.array([(x,y) for y in [-.51,-.27,0,.28,.52]
                   for x in [-.83,-.46,-.22,0,.22,.46,.83]])
    dirs=unit(front[:,None,:]+right[:,None,:]*grid[None,:,0,None]+up[:,None,:]*grid[None,:,1,None])
    origins=np.repeat(eye,len(grid),axis=0)
    hit,dist,_=scene.hit(origins,dirs.reshape(-1,3))
    subject=(hit==owner).reshape(len(eye),-1)
    foreground=(dist<3.0).reshape(len(eye),-1)
    wide=subject.mean(axis=1)
    narrow=subject[:,abs(grid[:,0])<.23].mean(axis=1)
    return wide,narrow,foreground.mean(axis=1)


def sample(scene, stations, f):
    key=f['id']; owner=scene.codes[key]
    lo,hi=scene.bounds[owner]
    net=stations.net
    anchor=net['places'].get(key)
    if anchor:
        a,b,t=anchor
        original=np.array(net['nodes'][a])*(1-t)+np.array(net['nodes'][b])*t
    else:
        original=((lo+hi)/2)[[0,2]]
    cues=cues_for(scene,owner,original)
    if not cues:
        raise ValueError('No visible-height feature: '+key)
    focus=np.asarray([c[1] for c in cues])
    normal=np.asarray([c[2] for c in cues])
    ranks=np.array([c[0][0] for c in cues])
    candidates=np.flatnonzero(np.all(stations.eye[:,[0,2]]>=lo[[0,2]]-135,axis=1)&
                              np.all(stations.eye[:,[0,2]]<=hi[[0,2]]+135,axis=1))
    delta=focus[None,:,:]-stations.eye[candidates,None,:]
    distances=np.linalg.norm(delta,axis=2)
    angles=np.abs((unit(delta)*normal[None,:,:]).sum(axis=2))
    rr,cc=np.nonzero((distances>3.3)&(distances<145)&(angles>.18))
    rr=candidates[rr]
    eye=stations.eye[rr]
    aim=focus[cc]
    dist=np.linalg.norm(aim-eye,axis=1)
    directions=unit(aim-eye)
    target,travel,face=scene.hit(eye,directions)
    # The right owner is insufficient at a corner: a gable can hide doors on
    # the returning wing. Require the named face itself as the first hit.
    same=np.array([n>=0 and scene.names[scene.part[n]]==cues[j][3] for n,j in zip(face,cc)])
    visible=(target==owner)&same&(abs(travel-dist)<.18)
    if not np.any(visible):
        visible=(target==owner)&(abs(travel-dist)<.045)
    rr,cc,dist,directions,face=(v[visible] for v in (rr,cc,dist,directions,face))
    if not len(rr): raise ValueError('No public sightline: '+key)
    eye=stations.eye[rr]
    # Prefer the intended entrance side and face almost square on; long wings
    # still offer a more oblique corner view with enough room for the skyline.
    frontage=np.clip(np.linalg.norm(focus[cc][:,[0,2]]-original,axis=1)/38,0,2)
    incidence=np.abs((directions*normal[cc]).sum(axis=1))
    size=hi-lo
    preferred=np.clip(.68*size[1]+3.5,7,24)
    result={}
    previous=None
    for mode,ideal in [('near',preferred),('street',max(14,min(60,1.28*size[1]+.14*max(size[0],size[2])+6)))]:
        scores=-abs(np.log(dist/ideal))*.88-stations.cost[rr]-.13*frontage
        if mode=='near':
            scores-=np.where(ranks[cc]==4,30,ranks[cc]*.47)
        else:
            scores+=np.where(ranks[cc]==4,.41,-ranks[cc]*.11)
        if previous is not None:
            sep=np.linalg.norm(eye-previous,axis=1)
            scores-=2.8*np.maximum(0,1-sep/max(9,preferred*.65))
        scores+=incidence*(.34 if mode=='near' else .12)
        # Give each road station a chance before comparing the actual viewfinder.
        order=np.argsort(-scores,kind='stable')
        seen=set(); keep=[]
        for i in order:
            token=(rr[i],int(ranks[cc[i]]==0))
            if token in seen: continue
            keep.append(i);seen.add(token)
            if len(keep)>=125: break
        keep=np.array(keep)
        eyes=eye[keep]; points=focus[cc[keep]].copy()
        # Tilt to include the first storeys. Keep the source feature in the lower
        # half of the composition and only use an offset whose centre hits the building.
        proposed=points.copy()
        lift=.105 if mode=='near' else .18
        proposed[:,1]=np.minimum(hi[1]-.29,points[:,1]+np.where(ranks[cc[keep]]==4,-size[1]*.20,dist[keep]*lift))
        hits,dd,_=scene.hit(eyes,unit(proposed-eyes))
        accepted=(hits==owner)&(abs(dd-np.linalg.norm(proposed-eyes,axis=1))<max(8, .2*size[1]))
        points[accepted]=proposed[accepted]
        wide,narrow,blocked=composition(scene,owner,eyes,points)
        value=scores[keep]+.82*np.minimum(wide/.32,1)+.58*np.minimum(narrow/.40,1)-1.5*blocked
        # Leave room inside the walking camera's tilt stops, including raised
        # pavements. A far tower must stay centred after OrbitControls updates.
        vertical = unit(points-eyes)[:,1]
        comfortable = (vertical < math.sin(math.radians(54))) & (vertical > -.81)
        if not comfortable.any():
            raise ValueError('No sightline within walking camera tilt: '+key)
        value[~comfortable] = -np.inf
        winner=np.argmax(value)
        i=keep[winner]; station=rr[i]
        previous=stations.eye[station]
        a,b,t=stations.cursors[station]
        part=cues[cc[i]]
        result[mode]={'edge':[int(a),int(b),float(t)],'look':points[winner].round(3).tolist(),
                      'part':part[3]}
        if mode=='near':
            # Actual outward normal, facade face and triangular extents support
            # street detailing in the local plane, even on rotated wings.
            n=normal[cc[i]][[0,2]]
            n=unit(n*np.sign(np.dot(previous[[0,2]]-part[1][[0,2]],n)))
            result['front']={'face':part[1].round(3).tolist(),'normal':n.round(5).tolist(),
                             'vertices':np.round(part[4].astype(float),3).tolist(),'rank':int(ranks[cc[i]])}
        result[mode]['frame']=[round(float(wide[winner]),3),round(float(narrow[winner]),3)]
    return result


def trace_planting(scene, stations, records):
    planting=read_json('details/campus-planting.json')
    def xz(p):
        x,y=p
        return [math.cos(math.pi/6)*x-.5*y/math.sqrt(.5), -.5*x-math.cos(math.pi/6)*y/math.sqrt(.5)]
    plots=[]
    for _,rings in planting['beds']:
        polygon=Polygon([xz(p) for p in rings[0]], [[xz(p) for p in hole] for hole in rings[1:]])
        plots.append(polygon if polygon.is_valid else polygon.buffer(0))
    nodes=np.array(stations.net['nodes'])
    lines=[LineString(nodes[r]) for _,_,_,r in stations.net['roads']]
    paths=STRtree(lines)
    used=set()
    for ident,row in records.items():
        if ident in ('813','835','742'): continue  # retain the surveyed clear sports aprons
        a,b,t=row['near']['edge']
        eye=Point(nodes[a]*(1-t)+nodes[b]*t)
        face=Point(row['front']['face'][::2])
        nearby=[(poly.distance(eye)+.48*poly.distance(face),i) for i,poly in enumerate(plots)
                if i not in used and ident in planting['nearby'][i] and poly.geom_type=='Polygon'
                and 5<poly.area<11000 and poly.distance(eye)<38 and poly.distance(face)<44]
        for _,i in sorted(nearby):
            polygon=plots[i]; ring=polygon.exterior
            # Follow the part of the mapped perimeter that a walker sees. Do
            # not close it across entrances or crop a concave bed to a rectangle.
            middle=ring.project(eye); length=min(13.,ring.length*.42)
            line=np.array([ring.interpolate(d%ring.length).coords[0]
                           for d in np.linspace(middle-length/2,middle+length/2,max(4,int(length/.72)))])
            mid=(line[1:]+line[:-1])/2; diff=np.diff(line,axis=0)
            normals=unit(np.column_stack((-diff[:,1],diff[:,0])))
            for j,(m,n) in enumerate(zip(mid,normals)):
                if not polygon.covers(Point(m+n*.17)): normals[j]*=-1
            ins=mid+normals*.19
            if not all(polygon.covers(Point(v)) for v in ins): continue
            line_geometry=LineString(line)
            candidates=paths.query(line_geometry.buffer(1.2))
            if any(lines[k].distance(line_geometry)<1.12 for k in candidates): continue
            origins=np.column_stack((ins[:,0],np.full(len(mid),1.08),ins[:,1]))
            _,down,_=scene.hit(origins,np.tile([0,-1,0],(len(mid),1)))
            up,_,_=scene.hit(origins,np.tile([0,1,0],(len(mid),1)))
            level=1.08-down
            if np.any((level>.65)|(level<-.15)|(up>0)): continue
            tufts=[]
            for j in range(1,len(mid),3):
                r=.24+.04*(j%3); pos=mid[j]+normals[j]*(.52+.11*(j%2))
                if polygon.covers(Point(pos).buffer(r)):
                    tufts.append([round(float(v),3) for v in [*pos,max(.14,level[j]),r,math.atan2(*normals[j])+.42*j]])
            row['bed']={'id':i,'line':line.round(3).tolist(),'inner':normals.round(4).tolist(),
                        'level':level.astype(float).round(3).tolist(),'tufts':tufts}
            used.add(i)
            break


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('campus_glb',type=Path)
    parser.add_argument('--output',type=Path,default=ROOT/'details/building-streets.json')
    args=parser.parse_args()
    scene=AtlasGeometry(args.campus_glb)
    stations=Stations(scene)
    features=[f for f in read_json('atlas.json')['zjg']['objects'] if f['kind']=='building']
    result={}; failed=[]
    for f in features:
        try: result[f['id']]=sample(scene,stations,f)
        except ValueError as err: failed.append(str(err));print(f['name'],err,flush=True)
        if len(result)%25==0: print(len(result),'buildings surveyed',flush=True)
    for ident, view in read_json('details/qiushi-precinct.json')['street'].items():
        result[ident]['street'] = dict(view)
    trace_planting(scene,stations,result)
    if failed: print(failed,flush=True)
    tmp=args.output.with_suffix('.tmp')
    tmp.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
    if failed: raise SystemExit('Incomplete survey saved at '+str(tmp))
    tmp.replace(args.output)
    print('Wrote',len(result),'pairs to',args.output)

if __name__=='__main__':
    main()
