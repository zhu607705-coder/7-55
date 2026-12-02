"""Curate the playable Zijingang study area in the existing IMAP local frame."""
import json
from pathlib import Path
from shapely.geometry import Point, Polygon

# OpenStreetMap university land-use polygon, OpenFreeMap 20261115 zoom 14,
# merged across tile seams in EPSG:32651 and registered with the -9 m east offset.
BOUNDARY = json.loads(Path(__file__).with_name('zijingang-boundary.json').read_text())[0]
CAMPUS = Polygon(BOUNDARY)
CLOCK_SOURCE = 'https://www.ccgp.gov.cn/cggg/zygg/cjgg/202607/t20260729_27034649.htm'

def curate(area):
    area['outline'] = BOUNDARY
    def on_campus(f):
        if f['kind'] == 'surround' or any(s in f['name'] for s in ('紫金西苑','港湾家园','求是第二附属小学')):
            return False
        # University gates belong with the campus even when the surveyed POI is on the street.
        return CAMPUS.covers(Point(f['at'])) or ('门' in f['name'] and CAMPUS.distance(Point(f['at'])) < 38)
    area['objects'] = [f for f in area['objects'] if on_campus(f)]
    hall = next(f for f in area['objects'] if f['id']=='717')
    hall['kind']='building'
    x=-95.2077+354*.3704174075
    y=96.4064-163*.3704174075
    ring=[[x-3,y-.9],[x+1,y-2.3],[x+3,y+.8],[x-1,y+2.3],[x-3,y-.9]]
    # Hotspot 861 is titled 教学楼 but traces the tall, narrow clock silhouette in the illustration.
    clock = next(f for f in area['objects'] if f['id']=='861')
    clock.update(name='建工钟楼', alias='安中大楼后侧钟楼 建工试验大厅钟楼', at=[x,y], source=CLOCK_SOURCE, polys=[[ring]])
    clock.pop('photo',None)
    for f in area['objects']:
        if f['id']=='937': f['alias']='东一A 东一B 东1A 东1B 东一车库 地下车库 非机动车库 自行车库'
        if f['id']=='1265': f['alias']='东教文化长廊 东教长廊 中间连廊 东二连廊 波形顶棚'
    apply_landscape(area)
    indexed = {f['id']: f for f in area['objects']}
    from athletics import align_athletics
    align_athletics(indexed)
    indexed['858'].update(name='海洋试验厅旁小房',alias='篮球场边树带 场边小房')
    indexed['835'].pop('photo',None)
    indexed['835']['source']='https://map.zju.edu.cn/index'
    indexed['813'].update(name='场边单层用房',alias='看台后小房 蓝顶小房 田径场用房 球场用房')
    indexed['803'].update(name='网球场旁小楼',alias='田径场旁教学楼 803 校图旧称教学楼',note='校图旧称教学楼。此处在露天网球场旁，与看台后单层用房分开，现行用途待核。')
    indexed['1258'].update(name='紫云露天网球场',alias='网球场 原网球气膜馆 气模场 紫云宿舍南',note='原气膜顶已拆，保留八片露天网球场。',source='https://www.zjuers.com/welcome/life/campus/')
    indexed['1320'].update(alias='西迁办学纪念碑亭 北山',note='重檐木亭中央立有石碑。校方记载碑高约2.5米、宽1.3米、厚0.23米。',source='https://www.zju.edu.cn/2013/0521/c32862a63115/pagem.htm')
    indexed['1152'].update(name='文化艺术中心（校图规划）',alias='海纳苑旁 文化艺术中心',note='按校图绘出的圆厅、院楼和沿路广场重建规划形态。校图标注待建，当前建设进度待核。',source='https://map.zju.edu.cn/index')
    indexed['70000083'].update(name='基础交叉研究大楼（施工记录）',note='2026年10月21日有工程板材施工分包招标记录。围挡用于标示工程范围，位置为示意。',source='https://www.qianlima.com/bid-640346708.html')
    indexed['70000084'].update(name='前沿学科综合大楼（来同馆，旧图标注在建）',note='校图旧图层标注在建，现况待核。用地轮廓按原图保留。',source='https://map.zju.edu.cn/index')


def apply_landscape(area):
    """Register independently surveyed sites in the same frame as the campus illustration."""
    from math import cos, pi, sqrt
    data = json.loads((Path(__file__).resolve().parents[1] / 'details/zijingang-landscape.json').read_text())
    records = {f['id']: f for f in area['objects']}
    for site in data['sites']:
        left, north, spacing = data['frames'][site['frame']]
        def raw(p):
            east = left + p[0] * spacing
            n = north - p[1] * spacing
            return [round(cos(pi/6)*east + .5*n, 3), round(sqrt(.5)*(-.5*east + cos(pi/6)*n), 3)]
        ring = [raw(p) for p in site['outline']]
        record = records.setdefault(site['id'], {'id':site['id'],'floors':0})
        record.update({k:site[k] for k in ('name','kind','alias','note','source')})
        record.update(at=raw(site['center']), polys=[[ring + [ring[0]]]], survey=True)
        if 'floors' in site: record['floors'] = site['floors']
        for building_id, perimeter in site.get('groundOutlines', {}).items():
            base = [raw(p) for p in perimeter]
            records[building_id]['groundFootprint'] = [base + [base[0]]]
    register_traces(records)
    courts = json.loads((Path(__file__).resolve().parents[1] / 'details/marine-court-walls.json').read_text())
    left, top, step = courts['frame']
    banks = []
    for bank in courts['banks']:
        ring = [[round(left + u*step, 4), round(top - v*step, 4)] for u,v in bank['ring']]
        banks.append([ring + [ring[0]]])
    records['958']['groundParts'] = banks
    area['objects'] = list(records.values())

def register_traces(records):
    """Use the union of the actual wings to clip paths; leave courtyard voids open."""
    from math import cos, pi, sqrt, hypot
    from shapely.ops import unary_union
    data = json.loads((Path(__file__).resolve().parents[1] / 'details/zijingang-campus-traces.json').read_text())
    for ident, spec in data['buildings'].items():
        f = records[ident]
        frame = data['frames'][spec['frame']]
        a, b, step = frame['origin']
        def east_north(uv):
            u, v = a + step * uv[0], b - step * uv[1]
            if frame['type'] == 'illustration':
                return cos(pi/6)*u-v/sqrt(2), .5*u+sqrt(1.5)*v
            return u, v
        polys = []
        for part in spec['parts']:
            p, q, r = [east_north(uv) for uv in part['axes']]
            dx, dy = q[0]-p[0], q[1]-p[1]
            w, depth = hypot(dx,dy), hypot(r[0]-p[0],r[1]-p[1])
            sign = 1 if -dy*(r[0]-p[0])+dx*(r[1]-p[1]) > 0 else -1
            dx, dy = -dy/w*depth*sign, dx/w*depth*sign
            polys.append(Polygon([p,q,(q[0]+dx,q[1]+dy),(p[0]+dx,p[1]+dy)]))
        union=unary_union(polys)
        def ring(coords):
            return [[round(cos(pi/6)*x+.5*y,3),round(sqrt(.5)*(-.5*x+cos(pi/6)*y),3)] for x,y in coords]
        f['groundParts'] = [[ring(poly.exterior.coords), *[ring(h.coords) for h in poly.interiors]]
                            for poly in getattr(union,'geoms',[union])]
        f['note'] = spec['note']
        if ident in ('70000034','70000035','70000036'):
            f['kind'] = 'building'
            f['alias'] = '海纳苑 化学组团'
        if ident == '871':
            f.update(
                alias='南花园 南华园 古民居',
                photo='https://www.zju.edu.cn/_upload/article/images/74/8b/af057ab14682963cb1076fb984e8/9f6bc90d-5216-4572-95c6-d9fc4dfdbd3a.jpg',
                source='https://www.zju.edu.cn/2016/1209/c32810a1515506/pagem.htm',
            )
        if ident == '803': f['alias'] = '田径场旁教学楼 球场旁小楼'
