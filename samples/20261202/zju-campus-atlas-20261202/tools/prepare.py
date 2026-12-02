"""Rebuild the offline atlas from the public ZJU campus map."""
import argparse
import base64
import hashlib
import io
import json
import math
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from zijingang import curate
from shapely import make_valid, set_precision
from shapely.geometry import Polygon, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
CONFIG_URL = 'https://map.zju.edu.cn/resource/imap/js/map.setting.v2.js'
FEATURE_URL = 'https://map.zju.edu.cn/geoserver/wfs?' + urllib.parse.urlencode(dict(
    service='WFS', version='1.0.0', request='GetFeature',
    typeName='IMAP:hotmap_221027', outputFormat='application/json'))
CAMPUSES = {'zjg':'紫金港校区', 'yq':'玉泉校区', 'xx':'西溪校区', 'hjc':'华家池校区',
            'zj':'之江校区','zs':'舟山校区','hn':'海宁国际校区','yxy':'国际医学院',
            'gcs':'工程师学院','other':'其他'}
TRACES = json.loads((ROOT / 'tools/huajiachi-traces.json').read_text())
NEARBY = set('兰家湾 青之坞 青芝坞 玉泉社区 港湾家园 紫金西苑 桃花苑 桂花苑 樱花苑 茶花苑 启真名苑'.split())
def kind(name, site, ident):
    if site == 'other': return 'pin'
    if ident == 'hotmap_221027.934' or (site == 'zjg' and ident == 'hotmap_221027.871'): return 'building'
    if site == 'hjc' and ident in TRACES['buildings']: return 'surround' if '居民楼' in name else 'building'
    if name in NEARBY or '居民楼' in name or '金港湾汽车快修' in name: return 'surround'
    if re.search('待建|规划|在建|工地', name): return 'planned'
    if re.search(r'\d+[-–]\d+幢|\d+幢\d+幢', name): return 'group'
    if re.search('大道|路$|高架$|走道$|^学生街$', name): return 'road'
    if name in ('启真湖','华家池','游泳池'): return 'water'
    if re.search('足球场|篮球场|体育场|运动场|田径场|网球场|匹克球场|羽毛球场|旱冰场|^球场$',name) and not re.search('看台|室内|馆',name): return 'sport'
    if re.search('绿化$|花圃园$|苗圃园?$|实验果园',name): return 'green'
    if re.search('广场|平台$|停车场|停车坪',name): return 'pave'
    if re.search('桥$|长廊$',name): return 'bridge'
    if re.search('门$|雕像$|像$|牌坊$|母气鼎|世纪之光|观景台|楼梯$|通风口|车库入口|^锅$',name): return 'landmark'
    if not name or name in ('待定','海宁国际校区','大健康组团','工地','东横','浙江大学车队','北教','东7'): return 'pin'
    if site == 'hjc': return 'pin'
    if re.search('楼|院|馆|房|舍|幢|中心|堂|仓库|车库|配电|室|站|所|亭|间|队|公寓|宿舍|厅|店|市场|超市|住宅|棚|学校|小学|车间|幼儿园|工教|体育|浴|部|斋|酒店|水塔|公司|塔$|厂|台$|处$|出入口', name): return 'building'
    return 'pin'

def compact(x): return json.dumps(x, ensure_ascii=False, separators=(',',':'))
def coords(seq): return [[round(x,2),round(y,2)] for x,y,*_ in seq]
def polygons(g):
    if g.geom_type=='Polygon': return [g]
    return [p for child in getattr(g,'geoms',[]) for p in polygons(child)]

def fetch_cached(path,url):
    if not path.exists():
        payload=urllib.request.urlopen(url,timeout=40).read()
        path.write_bytes(payload)
    return path.read_bytes()

def baseplate(row, cache):
    key=row['layers']; picture=cache/(key+'.png'); metadata=cache/(key+'.json')
    if picture.exists() and metadata.exists(): return Image.open(picture).convert('RGB'),json.loads(metadata.read_text())
    points=list(map(float,row['remark'].split(','))); x=points[::2];y=points[1::2]
    span=max(max(x)-min(x),max(y)-min(y))
    res=min(json.loads(row['resolution']),key=lambda r:abs(math.log(span/r/1400)))
    size=res*256; ox,oy=map(float,row['tileorigin'].split(','))
    left=math.floor((min(x)-ox)/size);right=math.floor((max(x)-ox)/size)
    top=math.floor((oy-max(y))/size);bottom=math.floor((oy-min(y))/size)
    img=Image.new('RGB',((right-left+1)*256,(bottom-top+1)*256),'white')
    def tile(pair):
        i,j=pair
        bbox=[ox+i*size,oy-(j+1)*size,ox+(i+1)*size,oy-j*size]
        params=dict(SERVICE='WMS',VERSION='1.1.1',REQUEST='GetMap',LAYERS=key,STYLES='',
                    SRS=row['projection'],BBOX=','.join(map(str,bbox)),WIDTH=256,HEIGHT=256,FORMAT='image/png')
        with urllib.request.urlopen(row['url']+'?'+urllib.parse.urlencode(params),timeout=35) as response:
            return i,j,Image.open(io.BytesIO(response.read())).convert('RGBA')
    with ThreadPoolExecutor(max_workers=4) as pool:
        for i,j,t in pool.map(tile,[(i,j) for i in range(left,right+1) for j in range(top,bottom+1)]):
            img.paste(t,((i-left)*256,(j-top)*256),t)
    meta=dict(left=ox+left*size,top=oy-top*size,step=res,size=img.size)
    img.save(picture);metadata.write_text(compact(meta))
    return img,meta

def plate_reference(key, img, meta, area, origin):
    target=img.copy();target.thumbnail((2048,2048))
    scale=target.width/img.width
    def pixel(p): return ((p[0]+origin[0]-meta['left'])/meta['step']*scale,
                           (meta['top']-origin[1]-p[1])/meta['step']*scale)
    inside=Image.new('L',target.size); painter=ImageDraw.Draw(inside)
    painter.polygon([pixel(p) for p in area['outline']],fill=255)
    reference=img.convert('RGBA'); reference.putalpha(inside.resize(img.size))
    (ROOT/'maps').mkdir(exist_ok=True)
    reference.save(ROOT/'maps'/(key+'.webp'),'WEBP',quality=87,method=5)
    return target, scale, pixel, inside

def prepare_ground(key, img, meta, area, origin):
    # Derive schematic ground cover from the illustration. Bright roof pixels are not road vectors.
    target, scale, pixel, inside = plate_reference(key, img, meta, area, origin)
    a=np.array(target.filter(ImageFilter.MedianFilter(3))).astype('float32')
    r,g,b=a[:,:,0],a[:,:,1],a[:,:,2]
    greens=(g>r*1.045)&(g>b*1.065)
    blues=(b>r*1.07)&(g>r*1.07)
    shades=np.mean(a,axis=2)
    luma=np.mean(np.asarray(target,dtype='float32'),axis=2)
    trees=Image.fromarray((greens.astype('uint8')*255)); td=ImageDraw.Draw(trees)
    for f in area['objects']:
        samples=[]
        for rings in f['polys']:
            pts=[pixel(p) for p in rings[0]]
            if f['kind'] not in ('green','pin','road','group'):
                td.polygon(pts,fill=0)
            if f['kind'] in ('building','surround','planned'):
                # Preserve courtyards.
                mask=Image.new('1',target.size);draw=ImageDraw.Draw(mask);draw.polygon(pts,fill=1)
                for h in rings[1:]: draw.polygon([pixel(p) for p in h],fill=0)

                if f['kind']=='building':
                    bounds=mask.getbbox()
                    if bounds:
                        l,t,rgt,bm=bounds
                        selected=np.asarray(mask.crop(bounds)) & ~greens[t:bm,l:rgt] & ~blues[t:bm,l:rgt]
                        selected &= (luma[t:bm,l:rgt]>65) & (luma[t:bm,l:rgt]<240)
                        sample=a[t:bm,l:rgt][selected]
                        if len(sample)>15:samples.append(sample)
        if samples:
            # Cluster interior map colours; reject foliage/water. This is a palette cue, not a material survey.
            px=np.concatenate(samples)
            bins=(px//24).astype(int);keys=bins[:,0]*121+bins[:,1]*11+bins[:,2]
            winner=np.bincount(keys).argmax()
            colour=np.median(px[keys==winner],axis=0)*.85+np.array([202,193,175])*.15
            f['mapTint']=int.from_bytes(bytes(np.clip(colour,0,255).astype('uint8')), 'big')
    area['plate']=[round(meta['left']-origin[0],3),round(meta['top']-origin[1],3),meta['step'],*img.size]
    tree_mask=(np.array(trees)>0)&(np.array(inside)>0)
    rng=np.random.default_rng(list(CAMPUSES).index(key))
    canopy=[]
    for px,py in rng.random((25000,2))*[target.width,target.height]:
        if tree_mask[int(py),int(px)] and rng.random()<0.5:
            canopy.append([round(meta['left']+px/scale*meta['step']-origin[0],1),
                           round(meta['top']-py/scale*meta['step']-origin[1],1)])
        if len(canopy)>=min(1600,max(85,int(np.sum(tree_mask)*(meta['step']/scale)**2/340))):break
    area['canopy']=canopy

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--cache',type=Path,required=True)
    parser.add_argument('--plate-only',action='store_true',help='Fetch the reference overlay without changing the model or survey data.')
    args=parser.parse_args()
    cache=args.cache;cache.mkdir(parents=True,exist_ok=True)
    config=fetch_cached(cache/'config.js',CONFIG_URL)
    rows=json.loads(re.search(r'basemap_wms_param = (\[.*?\]);',config.decode())[1])
    layers={r['layers']:r for r in rows}
    if args.plate_only:
        area=json.loads((ROOT/'atlas.json').read_text())['zjg']
        img,meta=baseplate(layers['zjg'],cache)
        x,y=area['origin']
        if [round(meta['left']-x,3), round(meta['top']-y,3), meta['step'], *img.size] != area['plate']:
            raise ValueError('The official map registration changed; review the overlay before using it.')
        plate_reference('zjg',img,meta,area,(x,y))
        return
    raw=fetch_cached(cache/'features.geojson',FEATURE_URL)
    source=json.loads(raw)
    if len(source['features'])!=int(source['totalFeatures']): raise ValueError('Incomplete WFS response')
    groups={key:[] for key in CAMPUSES};byname={v:k for k,v in CAMPUSES.items()}
    for f in source['features']: groups[byname[f['properties']['sname'].strip()]].append(f)
    atlas={}
    for key in ['zjg']:
        fs=groups[key]
        row=layers.get(key)
        if row:
            values=list(map(float,row['remark'].split(',')));outline=list(zip(values[::2],values[1::2]))
        else:
            union=unary_union([make_valid(shape(f['geometry'])) for f in fs])
            outline=list(union.convex_hull.exterior.coords)
        ox=round((min(p[0] for p in outline)+max(p[0] for p in outline))/2)
        oy=round((min(p[1] for p in outline)+max(p[1] for p in outline))/2)
        def local(seq):return coords([(p[0]-ox,p[1]-oy) for p in seq])
        area={'name':CAMPUSES[key],'origin':[ox,oy],'outline':local(outline),'objects':[]}
        for f in fs:
            p=f['properties'];ident=f['id'];name=(p['name'] or '').strip()
            if key=='hjc':
                signature=hashlib.sha256(json.dumps(f['geometry'],separators=(',',':')).encode()).hexdigest()[:16]
                if TRACES['signatures'].get(ident)!=signature: raise ValueError('Review Huajiachi traces: '+ident)
            geom=make_valid(shape(f['geometry']));pgs=polygons(geom)
            pgs=[part for pg in pgs for part in polygons(set_precision(pg, 0.01)) if part.area>0]
            center=max(pgs,key=lambda pg:pg.area).representative_point() if pgs else geom.representative_point()
            rings=[[local(poly.exterior.coords),*[local(r.coords) for r in poly.interiors]] for poly in pgs]
            typ=kind(name,key,ident)
            obj=dict(id=ident.split('.')[-1],name=name or '未命名地点',kind=typ,
                     floors=int(p['build_floor'] or 0),at=local([center.coords[0]])[0],
                     polys=[] if typ=='pin' else rings)
            if typ=='pin' and key!='other' and rings: obj['polys']=rings
            alias=' '.join(str(p.get(k) or '').strip() for k in ('alias','otherName','beforeName')).strip()
            if alias:obj['alias']=alias
            photo=(p.get('picNum') or '').split(';')[0].strip()
            if photo and photo not in ('Xzjglkt.jpg','jxl.png','road.png'):obj['photo']='https://map.zju.edu.cn/upload/entity/thumb/'+urllib.parse.quote(photo)
            area['objects'].append(obj)
        if key=='hjc':
            area['roads']=[[w,local(line)] for w,line in TRACES['roads']]
            pond, lake = [[local(r) for r in rings] for rings in TRACES['water']]
            lake_feature = next(f for f in area['objects'] if f['name']=='华家池' and f['kind']=='water')
            if lake_feature['polys'][0][0] != lake[0]:
                delta=Polygon(lake_feature['polys'][0][0]).hausdorff_distance(Polygon(lake[0]))
                if delta > 0.05: raise ValueError('Review Huajiachi shoreline before applying the island')
            lake_feature['polys'][0].extend(lake[1:])
            area['water']=[pond]
        curate(area)
        if row: prepare_ground(key,*baseplate(row,cache),area,(ox,oy))
        atlas[key]=area
    (ROOT/'atlas.json').write_text(compact(atlas))
    print('Source SHA256:', hashlib.sha256(raw).hexdigest())
    for key,a in atlas.items():
        objs=a['objects'];vol=[f for f in objs if f['kind']=='building'];print(key,len(objs),len(vol),sum(f['floors']>0 for f in vol))
if __name__=='__main__': main()
