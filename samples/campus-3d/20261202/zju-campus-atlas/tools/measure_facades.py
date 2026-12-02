"""Measure repeated window openings on visible wall edges in the registered IMAP illustration.

Only a pattern recurring across adjacent storeys and across at least three bays is accepted.
Result stores aperture positions and palette samples, never tile pixels.
"""
import argparse, json, re, math, urllib.parse, subprocess
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
import numpy as np
from PIL import Image
from prepare import ROOT, compact

def openings(traces):
    values=np.median(traces,axis=0)
    # Local baseline removes gradual facade/illumination changes.
    large=max(7,min(49,len(values)//3*2-1))
    smooth=np.convolve(np.pad(values,large//2,mode='edge'),np.ones(large)/large,mode='valid')
    signal=smooth-values
    cut=max(9,np.percentile(signal,65))
    runs=np.where(np.diff(np.r_[False,signal>cut,False]))[0].reshape(-1,2)
    spans=[(int(l),int(r)) for l,r in runs if 2<=r-l<=24 and l>=1 and r<len(values)-1]
    if len(spans)<3:return []
    centers=np.array([(l+r)/2 for l,r in spans]);pitches=np.diff(centers);median=np.median(pitches)
    if not (6<=median<=35):return []
    # Reject vegetation, lettering and eaves that do not repeat like a row of openings.
    consistent=abs(pitches-median)<median*.30
    start=0;best=[]
    for i,ok in enumerate(np.r_[consistent,False]):
        if not ok:
            run=spans[start:i+1]
            if len(run)>len(best):best=run
            start=i+1
    if len(best)<3 or (best[-1][1]-best[0][0])<len(values)*.48:return []
    width=np.median([r-l for l,r in best])
    if width/median<.13 or width/median>.81:return []
    # Each contrast run must also be darker than its immediate reveals on multiple independent rows.
    votes=[]
    for line in traces:
        hits=0
        for l,r in best:
            a=max(0,l-2);b=min(len(line),r+2)
            if (np.mean(line[a:l])+np.mean(line[r:b]))*.5-np.mean(line[l:r])>4:hits+=1
        votes.append(hits/len(best))
    if sum(x>=.56 for x in votes)<2:return []
    return best

def main(cache):
    area=json.loads((ROOT/'atlas.json').read_text())['zjg'];ground=json.loads((ROOT/'details/ground.json').read_text())['zjg']
    row=next(r for r in json.loads(re.search(r'basemap_wms_param = (\[.*?\]);',(cache/'config.js').read_text())[1]) if r['layers']=='zjg')
    step=min(json.loads(row['resolution']),key=lambda d:abs(d-.37));size=256*step
    tx,ty=map(float,row['tileorigin'].split(','));ox,oy=area['origin'];datasets=[];needed=set()
    for f in area['objects']:
        if f['kind']!='building':continue
        parts=[ground['footprints'][f['id']]] if f['id'] in ground['footprints'] else f['polys']
        for poly in parts:
            ring=poly[0];ccw=sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(ring,ring[1:]))>0
            for a,b in zip(ring,ring[1:]):
                dx=b[0]-a[0];dy=b[1]-a[1];length=math.hypot(dx,dy*math.sqrt(2))
                if length<13 or (dx if ccw else -dx)<length*.32:continue
                t=np.linspace(0,1,int(length/.28)+1)
                hs=[1.65,2.35,4.9,5.6,8.13,8.8] if f['floors']!=1 else [1.45,1.85,2.25]
                x=np.rint((ox+a[0]+dx*t-tx)/step).astype(int)
                ys=np.rint((ty-oy-a[1]-dy*t-np.array(hs)[:,None]*math.sqrt(.5))/step).astype(int)
                needed.update((int(i),int(j)) for i,j in zip(np.tile(x//256,len(hs)),ys.ravel()//256))
                datasets.append((f['id'],a,b,x,ys))
    def tile(pair):
        i,j=pair;path=cache/f'zjg-{step}-{i}-{j}.png';X=tx+i*size;Y=ty-j*size
        if not path.exists():
            q=dict(SERVICE='WMS',VERSION='1.1.1',REQUEST='GetMap',LAYERS='zjg',STYLES='',SRS=row['projection'],BBOX=','.join(map(str,[X,Y-size,X+size,Y])),WIDTH=256,HEIGHT=256,FORMAT='image/png')
            res=subprocess.run(['curl','-fsSL','--max-time','18','--retry','1',row['url']+'?'+urllib.parse.urlencode(q)],capture_output=True)
            if res.returncode:raise RuntimeError(f'Cannot read official tile {i},{j}')
            Image.open(BytesIO(res.stdout)).verify();path.write_bytes(res.stdout)
        return pair,np.asarray(Image.open(path).convert('RGB'))
    with ThreadPoolExecutor(max_workers=6) as pool:tiles=dict(pool.map(tile,sorted(needed)))
    result={}
    for id,a,b,x,ys in datasets:
        rgb=np.array([[tiles[(int(px)//256,int(py)//256)][py%256,px%256] for px,py in zip(x,r)] for r in ys])
        green=(rgb[:,:,1].astype(float)>rgb[:,:,0]*1.15)&(rgb[:,:,1]>rgb[:,:,2]*1.15)
        if np.mean(green)>.19:continue
        lum=rgb@[.299,.587,.114];runs=openings(lum)
        if not runs:continue
        mask=np.zeros(len(x),dtype=bool)
        for l,r in runs:mask[l:r]=True
        outside=rgb[:,~mask,:].reshape(-1,3);light=outside.mean(axis=1)
        wall=np.median(outside[(light>=np.percentile(light,50))&(light<=np.percentile(light,84))],axis=0)
        glass=np.median(rgb[:,mask,:].reshape(-1,3),axis=0)
        def tint(c):return int.from_bytes(bytes(np.rint(c).astype(np.uint8)),'big')
        result.setdefault(id,[]).append(dict(a=a,b=b,openings=[[round(l/(len(x)-1),4),round(r/(len(x)-1),4)] for l,r in runs],wall=tint(wall),glass=tint(glass)))
    (ROOT/'details/zijingang-windows.json').write_text(compact(result))
    print(len(needed),'source tiles;',len(result),'buildings;',sum(map(len,result.values())),'facades',flush=True)
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--cache',type=Path,required=True);main(ap.parse_args().cache)
