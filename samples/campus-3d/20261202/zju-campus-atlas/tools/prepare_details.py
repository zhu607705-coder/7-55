"""Sample official illustrated map tiles for traced architectural surfaces and flat sports grounds."""
import argparse, io, json, math, re, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageDraw
import cv2
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
# Pixel workspaces on the original 3 by 3 official tiles. Only the annotated detail regions are retained.
CROPS={'35':(157,347,392,522),'934':(225,195,527,465),'935':(140,267,654,578),'936':(228,401,391,539),'993':(303,368,514,468),
 '31':(247,384,315,569),'1042':(347,255,493,344),'684':(196,373,307,470),'1221':(338,244,768,498),
 '830':(336,239,593,502),'1222':(82,307,457,617)}
# Walkways and planted courts only, keeping the building silhouettes out of the ground art.
GARDENS={
 '934': [[(231,357),(248,360),(272,395),(303,426),(349,447),(397,448),(465,442),(493,418),(514,389),(543,386),(527,456),(492,531),(446,540),(429,559),(394,568),(367,562),(352,547),(313,552),(307,525),(266,502),(236,466),(218,416)],[(208,234),(239,240),(224,277),(213,326),(215,375),(228,429),(245,458),(229,477),(206,429),(193,379),(194,309)]],
 '935':[[(279,519),(320,516),(445,547),(455,551),(445,582),(429,594),(341,572),(298,561)],[(475,548),(617,582),(673,597),(663,610),(554,585),(548,604),(599,615),(590,629),(455,595)],[(281,580),(345,594),(400,607),(454,622),(496,643),(470,668),(431,693),(384,708),(338,716),(290,710),(298,681),(282,656),(264,635)]],
 '936':[[(238,512),(252,524),(286,528),(302,532),(316,537),(337,532),(360,522),(387,503),(402,491),(413,491),(392,537),(359,571),(322,597),(298,588),(278,575),(255,555)]],
 '830':[[(205,356),(253,321),(248,342),(236,362),(231,383),(242,413),(272,444),(312,463),(348,470),(373,462),(392,470),(374,487),(344,496),(302,477),(257,455),(216,425),(195,393)]],
}
def vector_patches(img,mask,left,top,d,garden):
    rgb=np.asarray(img);hsv=cv2.cvtColor(rgb,cv2.COLOR_RGB2HSV)
    h,s,v=cv2.split(hsv);inside=np.asarray(mask)>0
    definitions=[('grass',(h>23)&(h<92)&(s>38)),('clay',((h<18)|(h>160))&(s>60)),
                 ('court',(h>89)&(h<145)&(s>40)),('line',(s<44)&(v>190))]
    patches=[]
    for kind,select in definitions:
        if garden and kind!='grass':continue
        m=(inside&select).astype(np.uint8)
        if kind!='line':m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
        contours,hierarchy=cv2.findContours(m,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
        if hierarchy is None:continue
        def ring(c):return [[round(left+float(x)*d,2),round(top-float(y)*d,2)] for x,y in cv2.approxPolyDP(c,.8 if kind=='line' else 1.7,True)[:,0]]
        for i,(_,_,child,parent) in enumerate(hierarchy[0]):
            if parent!=-1 or cv2.contourArea(contours[i])<(32 if kind=='line' else 70):continue
            outer=ring(contours[i])
            if len(outer)<3:continue
            rings=[outer]
            while child!=-1:
                hole=ring(contours[child])
                if len(hole)>2 and cv2.contourArea(contours[child])>9:rings.append(hole)
                child=hierarchy[0][child][0]
            patches.append([kind,rings])
    return patches
def main():
    p=argparse.ArgumentParser();p.add_argument('--cache',required=True,type=Path);args=p.parse_args();cache=args.cache
    if not (cache/'config.js').exists():
        cache.mkdir(parents=True,exist_ok=True)
        (cache/'config.js').write_bytes(urllib.request.urlopen('https://map.zju.edu.cn/resource/imap/js/map.setting.v2.js',timeout=30).read())
    config=json.loads(re.search(r'basemap_wms_param = (\[.*?\]);',(cache/'config.js').read_text())[1])
    atlas=json.loads((ROOT/'atlas.json').read_text());assets={}
    for row in config:
        key=row['layers']
        if key not in atlas:continue
        area=atlas[key];origin=area['origin'];scales=json.loads(row['resolution'])
        tx,ty=map(float,row['tileorigin'].split(','))
        jobs=[(f,f['id'],CROPS.get(f['id'])) for f in area['objects']]
        for f in area['objects']:
            if f['id'] in GARDENS:
                points=[p for ring in GARDENS[f['id']] for p in ring];xs,ys=zip(*points)
                jobs.append((f, f['id']+'-ground',(min(xs)-1,min(ys)-1,max(xs)+2,max(ys)+2)))
        for f,ident,crop in jobs:

            if not crop or (ident not in {'830','934','935','936','993'} and not ident.endswith('-ground')):continue
            if crop:
                d=min(scales,key=lambda x:abs(x-.37041740750148167));size=d*256
                source=next(obj for obj in area['objects'] if obj['id']=='31') if ident=='35' else f
                cx,cy=source['at'];i=math.floor((cx+origin[0]-tx)/size);j=math.floor((ty-cy-origin[1])/size)
                anchor=[tx+(i-1)*size-origin[0],ty-(j-1)*size-origin[1]]
                left=anchor[0]+crop[0]*d;top=anchor[1]-crop[1]*d;w,h=crop[2]-crop[0],crop[3]-crop[1]
            else:
                nodes=[p for poly in f['polys'] for p in poly[0]];xs,ys=zip(*nodes)
                left,top=min(xs),max(ys);span=max(max(xs)-left,top-min(ys))
                d=min(scales,key=lambda x:abs(math.log(max(.1,span/400)/x)));size=d*256
                w=math.ceil((max(xs)-left)/d)+1;h=math.ceil((top-min(ys))/d)+1
            i0=math.floor((left+origin[0]-tx)/size);j0=math.floor((ty-origin[1]-top)/size)
            offset=[round((left+origin[0]-tx-i0*size)/d),round((ty-j0*size-origin[1]-top)/d)]
            cols=math.ceil((offset[0]+w)/256);rows=math.ceil((offset[1]+h)/256);im=Image.new('RGB',(256*cols,256*rows),'white')
            def fetch(pair):
                i,j=pair;name=cache/f'{key}-{d}-{i}-{j}.png'
                if not name.exists():
                    x=tx+i*size;y=ty-j*size
                    params=dict(SERVICE='WMS',VERSION='1.1.1',REQUEST='GetMap',LAYERS=key,STYLES='',SRS=row['projection'],BBOX=','.join(map(str,[x,y-size,x+size,y])),WIDTH=256,HEIGHT=256,FORMAT='image/png')
                    data=urllib.request.urlopen(row['url']+'?'+urllib.parse.urlencode(params),timeout=30).read();Image.open(io.BytesIO(data)).verify();name.write_bytes(data)
                return i,j,Image.open(name).convert('RGB')
            with ThreadPoolExecutor(max_workers=3) as ex:
                for i,j,t in ex.map(fetch,[(i,j) for i in range(i0,i0+cols) for j in range(j0,j0+rows)]):
                    im.paste(t,((i-i0)*256,(j-j0)*256))
            im=im.crop((offset[0],offset[1],offset[0]+w,offset[1]+h))

            if not crop:
                # Retain only the mapped field face, keeping adjacent imagery out of the portable file.
                mask=Image.new('L',im.size);draw=ImageDraw.Draw(mask)
                for poly in f['polys']:
                    for n,ring in enumerate(poly):draw.polygon([((x-left)/d,(top-y)/d) for x,y in ring], fill=255 if n==0 else 0)
                im=Image.composite(im,Image.new('RGB',im.size,(168,182,151)),mask)
            rings=GARDENS[f['id']] if ident.endswith('-ground') else []
            if rings:
                mask=Image.new('L',im.size);draw=ImageDraw.Draw(mask)
                for ring in rings:draw.polygon([(x-crop[0],y-crop[1]) for x,y in ring],fill=255)
                im=Image.composite(im,Image.new('RGB',im.size,(178,183,156)),mask)
            assets[ident]={'rect':[left,top,d,w,h]}
            if not crop or rings:assets[ident]['patches']=vector_patches(im,mask,left,top,d,bool(rings))
            if crop:assets[ident]['anchor']=anchor
            if rings:assets[ident]['rings']=rings
    (ROOT/'details/surfaces.json').write_text(json.dumps(assets,separators=(',',':')))
    print('Calibrated detail records:',len(assets))
if __name__=='__main__':main()
