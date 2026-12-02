"""Trace the West Campus central lake shoreline, with islands, on registered official tiles."""
import argparse, math, json, re, io
from pathlib import Path
import urllib.request, urllib.parse
import cv2
import numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from shapely.geometry import Polygon,Point
from shapely import make_valid
from prepare import ROOT,fetch_cached,CONFIG_URL,polygons,coords,compact

def trace(cache):
    area=json.loads((ROOT/'atlas.json').read_text())['zjg']
    cfg=next(r for r in json.loads(re.search(r'basemap_wms_param = (\[.*?\]);',fetch_cached(cache/'config.js',CONFIG_URL).decode())[1]) if r['layers']=='zjg')
    ox,oy=area['origin'];tx,ty=map(float,cfg['tileorigin'].split(','))
    step=min(json.loads(cfg['resolution']),key=lambda s:abs(s-.74));size=256*step
    left,right,bottom,top=-710,32,-170,342
    i0,i1=math.floor((left+ox-tx)/size),math.floor((right+ox-tx)/size)
    j0,j1=math.floor((ty-top-oy)/size),math.floor((ty-bottom-oy)/size)
    img=Image.new('RGB',((i1-i0+1)*256,(j1-j0+1)*256))
    def tile(pair):
        i,j=pair;X=tx+i*size;Y=ty-j*size
        args=dict(SERVICE='WMS',VERSION='1.1.1',REQUEST='GetMap',LAYERS='zjg',STYLES='',SRS=cfg['projection'],BBOX=','.join(map(str,[X,Y-size,X+size,Y])),WIDTH=256,HEIGHT=256,FORMAT='image/png')
        data=fetch_cached(cache/f'zjg-{step}-{i}-{j}.png',cfg['url']+'?'+urllib.parse.urlencode(args))
        return i,j,Image.open(io.BytesIO(data)).convert('RGB')
    with ThreadPoolExecutor(max_workers=4) as ex:
        for i,j,tileimg in ex.map(tile,[(i,j) for i in range(i0,i1+1) for j in range(j0,j1+1)]):img.paste(tileimg,((i-i0)*256,(j-j0)*256))
    X=tx+i0*size-ox;Y=ty-j0*size-oy
    h,s,v=cv2.split(cv2.cvtColor(np.asarray(img),cv2.COLOR_RGB2HSV))
    wet=((h>80)&(h<103)&(s>52)&(v>104)).astype(np.uint8)
    wet=cv2.morphologyEx(wet,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))
    contours,tree=cv2.findContours(wet,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
    def ring(c):return [(X+x*step,Y-y*step) for [[x,y]] in cv2.approxPolyDP(c,1.5,True)]
    for i,(_,_,child,parent) in enumerate(tree[0]):
        if parent!=-1 or cv2.contourArea(contours[i])<2000:continue
        outer=ring(contours[i]);holes=[]
        while child!=-1:
            if cv2.contourArea(contours[child])>45:holes.append(ring(contours[child]))
            child=tree[0][child][0]
        for p in polygons(make_valid(Polygon(outer,holes))):
            if p.covers(Point(-284,54)):
                return [coords(r.coords) for r in [p.exterior,*p.interiors]]
    raise ValueError('West central lake seed is outside water')
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--cache',type=Path,required=True);args=ap.parse_args()
    rings=trace(args.cache);(ROOT/'details/west-lake.json').write_text(compact(rings))
    print('West central lake:',len(rings),'rings')
