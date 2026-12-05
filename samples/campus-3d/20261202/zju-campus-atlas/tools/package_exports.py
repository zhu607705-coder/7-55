"""Package the two atlas downloads after matching their build and map sources."""
import argparse
import csv
from io import StringIO
from hashlib import sha256
import json
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
MAP_SOURCES = (
    'details/qiushi-precinct.json', 'details/main-library-grounds.json', 'details/campus-lap.json', 'details/ride-street-edges.json', 'details/campus-cycle-links.json', 'details/east-dining-plaza.json',
    'district-east-survey.json', 'district-midwest-survey.json', 'district-mideast-fronts.json', 'district-mideast-wings.json',
    'atlas.json', 'details/ground.json', 'details/walkways.json', 'details/commute-route.json', 'details/physics-garden.json', 'details/campus-planting.json', 'details/guantong-south.json', 'details/street-facilities.json', 'details/building-streets.json', 'details/building-approaches.json',
    'details/zijingang-campus-traces.json', 'details/marine-court-walls.json', 'details/basic-library-garden.json', 'details/flc-river-road.json', 'details/yuhu-forecourt.json',
    'details/qiushi-avenue.json', 'details/zijingang-landscape.json', 'details/west-teaching.json', 'details/medical-quadrangle.json', 'details/street-canopy.json', 'details/medical-shadows.json',
)
SUPPORTING_FILES = (
    'yangming-bridge.js', 'bifeng-hall.js', 'street-level-wings.js', 'lake-gardens.js', 'west-lake-lawn.js', 'west-lake-flowers.js', 'qiushi-precinct.js', 'world.js', 'ground.js', 'road-surface.js', 'paving-runs.js', 'pavement-clearance.js', 'sports.js', 'court-paint.js', 'walking.js', 'tools/verify_qiushi_precinct.cjs', 'landmarks.js', 'landscape.js', 'north-teaching-halls.js', 'venues.js', 'east-teaching.js', 'facades.js', 'district-east-models.js', 'traced-buildings.js', 'district-mideast-models.js', 'chengjun.js', 'street-verges.js', 'campus-lap.js', 'ride-camera.js', 'frontage-paths.js', 'ride-street-edges.js', 'east-teaching-street.js', 'hetong-court.js', 'ground-floor-glazing.js',
    'tools/verify_campus_lap.cjs', 'tools/verify_paving_joints.cjs', 'RIDE_STREETS.md', 'ride-network.js', 'ride-map.js', 'tools/verify_campus_cycling.cjs',
    'chengyue-frontages.js', 'chengyue-approach.js', 'east-dining-front.js', 'tools/verify_cycling_facades.mjs',
    'district-west-survey.js', 'campus-tree-species.js', 'tools/verify_walkway_frontages.mjs',
    'facility-walkways.js', 'field-training.js', 'roadside-parking.js', 'gate-traffic.js', 'street-facilities.js',
    'tools/verify_street_facilities.mjs', 'tools/verify_building_streets.cjs', 'building-street-fronts.js', 'tools/build_building_streets.py', 'tools/street_scene_geometry.py',
    'details/roof-survey.json', 'tools/zijingang-roof-marks.json', 'tools/build_roof_survey.py',
    'tools/build_street_canopy.py', 'tools/build_medical_shadows.py', 'details/chengjun.json', 'details/campus-walk-traces.json',
    'tools/build_walkways.py', 'tools/map_pavement.py', 'tools/flc_walkways.py', 'tools/yuhu_walkways.py',
    'tools/zijingang-boundary.json', 'tools/build_ground.py', 'tools/athletics.py',
    'tools/verify_athletics.py', 'tools/build_planting.py',
    'yuhu-site.js', 'yuhu-dining.js', 'yuhu-masonry.js', 'yaokun-building.js',
    'west-gardens.js', 'district-west-models.js', 'street-paving.js',
    'tools/verify_yuhu_street.cjs', 'tools/verify_yuhu_crossing.cjs',
)
CREDITS = """浙江大学紫金港校园模型
学校地图 https://map.zju.edu.cn/index
紫金港攀岩基地场馆资料与课程照片 https://tyys.zju.edu.cn/redir.php?catalog_id=172636 和 https://www.zju.edu.cn/2016/0622/c32859a93180/page.htm
主图书馆东立面与鼎 https://libweb.zju.edu.cn/2023/1218/c78766a2839470/page.htm
求是书院铜门楼及大讲堂 https://www.zju.edu.cn/2017/0521/c32862a510453/pagem.htm
潘方仁求是馆庭院 https://zulg.zju.edu.cn/news/events/260.htm
校园非机动车停车管理资料 https://zulg.zju.edu.cn/info/1021/3618.htm 和 https://www.zju.edu.cn/2021/1227/c32862a2455029/page.htm
东门通行记录 https://cds.zju.edu.cn/a/kx-news/2229.html
地理矢量与校界 © OpenStreetMap contributors，ODbL 1.0。
https://www.openstreetmap.org/copyright
OpenFreeMap https://openfreemap.org/
布局参考 Esri World Imagery；只在包中提供独立的几何与场地说明。
成均苑铺装参考杭州园林设计院 https://hzyly.com/mobile/case-show.aspx?id=982
南华园临水宅与折角水台参考《浙大景影》校庆图集 https://www.thepaper.cn/newsDetail_forward_1689470
南华园石子路参考浙江大学校园导览 https://www.zju.edu.cn/2016/1209/c32810a1515506/pagem.htm
历史银杏分布参考浙大草木学社调查图第 24 页 https://www.cncdiversitas.cn/gxzy/ppt_57988/202502/P020250304373416359696.pdf#page=24
混植路段参考校园园林养护记录 https://zulg.zju.edu.cn/info/1036/3405.htm
启真湖湿地植物参考实地样线调查 https://www.sciengine.com/doi/pdfView/A9E44B2BA38840CCA5CE029A6E60F08E#page=6
道路用材参考浙江大学后勤 https://zulg.zju.edu.cn/info/1021/3802.htm 与云峰广场施工记录 https://www.hzhaige.com/index.php?c=show&id=216
模型中的铺装和叶簇纹理均由程序生成。
校图与照片的著作权归原权利人。
"""


GROUND_TILES = {
    '西四内院方石铺地': (256, 256),
    '步道错缝砖': (256, 256),
    '广场花岗岩板': (256, 256),
    '玉湖广场灰石铺面': (256, 256),
    '连续路面细骨料': (256, 256),
    '南华园自然石子路': (256, 256),
}
SURFACE_TILES = {
    **GROUND_TILES,
    '层叠叶簇': (256, 128),
    '银杏扇形叶': (256, 128),
    '枫香三裂叶': (256, 128),
}


def check_surface_tiles(doc, raw):
    """Only small, named, repeating model materials belong in the editable scene."""
    images, textures = doc.get('images', []), doc.get('textures', [])
    image_ids = set()
    for texture in textures:
        name = texture.get('name')
        if name not in SURFACE_TILES:
            raise ValueError(f'Unexpected atlas texture: {name}')
        sampler = doc['samplers'][texture['sampler']]
        if any(sampler.get(axis, 10497) != 10497 for axis in ('wrapS', 'wrapT')):
            raise ValueError(f'Tile does not repeat: {name}')
        index = texture['source']
        image_ids.add(index)
        img = images[index]
        if 'uri' in img or img.get('mimeType') != 'image/png':
            raise ValueError(f'Expected an embedded PNG for {name}')
        view = doc['bufferViews'][img['bufferView']]
        start = 28 + struct.unpack_from('<I', raw, 12)[0] + view.get('byteOffset', 0)
        if (raw[start:start+8] != b'\x89PNG\r\n\x1a\n' or
                struct.unpack_from('>II', raw, start+16) != SURFACE_TILES[name]):
            raise ValueError(f'Incorrect tile dimensions or format: {name}')
    if image_ids != set(range(len(images))):
        raise ValueError('Found an image not used by a named surface tile')
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            if 'material' not in primitive:
                continue
            pbr = doc['materials'][primitive['material']].get('pbrMetallicRoughness', {})
            if 'baseColorTexture' in pbr and 'TEXCOORD_0' not in primitive['attributes']:
                raise ValueError(f'Missing surface coordinates on {mesh.get("name")}')


def read_model(model, expected_build, required_tiles=()):
    raw = model.read_bytes()
    if len(raw) < 20 or struct.unpack_from('<4sII', raw) != (b'glTF', 2, len(raw)) or raw[16:20] != b'JSON':
        raise ValueError(f'Invalid GLB header: {model}')
    doc = json.loads(raw[20:20 + struct.unpack_from('<I', raw, 12)[0]])
    check_surface_tiles(doc, raw)
    missing = set(required_tiles) - {t.get('name') for t in doc.get('textures', [])}
    if missing:
        raise ValueError(f'Missing expected surface tiles in {model}: {sorted(missing)}')
    nodes = doc['nodes']
    roots = doc['scenes'][doc.get('scene', 0)]['nodes']
    if len(roots) != 1 or nodes[roots[0]].get('extras', {}).get('atlasBuild') != expected_build:
        raise ValueError(f'GLB does not match the current bundle and map-source hashes: {model}')
    return raw, nodes


def inventory(nodes, objects):
    records = [f for f in objects if f['kind'] == 'building']
    building_group = next(n for n in nodes if '建筑体量' in n.get('name', ''))
    children = [nodes[i] for i in building_group['children']]
    by_id = {n.get('extras', {}).get('atlasId'): n for n in children}
    if len(children) != len(by_id) or set(by_id) != {f['id'] for f in records}:
        raise ValueError('Selectable atlas buildings and exported building models differ')
    result = StringIO()
    writer = csv.writer(result)
    writer.writerow(['校图编号', '建筑名称', '校图记载层数', '本版建筑特征', '校图或校方参考',
                     '街景依据', '近看构件', '沿街构件', '立面街景', '沿街视点'])
    streets = json.loads((ROOT / 'details/building-streets.json').read_text())
    for f in records:
        g = by_id[f['id']]
        if not g.get('children') or not g['extras'].get('architecture'):
            raise ValueError(f"Missing modeled components or evidence for {f['id']}")
        finish = next((nodes[i] for i in g['children'] if nodes[i].get('extras', {}).get('streetFinish')), None)
        view = streets[f['id']]
        if not finish or not finish.get('children') or any(finish['extras'][s] != view[s]['edge'] for s in ('near','street')):
            raise ValueError(f"Missing modeled frontage or mismatched sightline for {f['id']}")
        url = g['extras'].get('referencePhoto') or (
            f.get('photo') if finish['extras']['source'] != '校图轮廓与已建模立面' else None)
        entry = 'index.html?place=' + f['id'] + '&activity=street'
        writer.writerow([f['id'], f['name'], f.get('floors') or '', g['extras']['architecture'],
                         url or 'https://map.zju.edu.cn/index', finish['extras']['source'],
                         view['near']['part'], view['street']['part'], entry, entry+'&side=street'])
    return result.getvalue().encode('utf-8-sig')


def package(model, out, sources, expected_build, objects):
    required = SURFACE_TILES if objects else GROUND_TILES
    raw, nodes = read_model(model, expected_build, required)
    if objects:
        listing = inventory(nodes, objects)
    elif any(n.get('extras', {}).get('atlasId') for n in nodes):
        raise ValueError(f'Ground export includes buildings: {model}')
    with ZipFile(out, 'w', ZIP_DEFLATED, compresslevel=7) as archive:
        archive.writestr(model.name, raw)
        if objects:
            archive.writestr('紫金港逐栋建模清单.csv', listing)
        scope = '建筑、设施、道路和地形；逐栋编号见同包 CSV' if objects else '独立地表和道路，不含楼体'
        archive.writestr('模型说明.md', f'# 紫金港校园 · {scope}\n\n'
                         f'解压后在 Blender 中选择「文件 → 导入 → glTF 2.0」，打开 `{model.name}`。'
                         '模型单位为米；地表数据和来源说明随包附上。'
                         '要使用可骑行的版本，请打开仓库中同批次 zju-campus-atlas 目录的 index.html。\n')
        for name, data in sources.items():
            archive.writestr('地表来源/' + name, data)
        archive.writestr('来源与许可.txt', CREDITS)
    with ZipFile(out) as archive:
        if archive.testzip() is not None:
            raise ValueError(f'Archive CRC failure: {out}')
        for name, digest in expected_build['sources'].items():
            if sha256(archive.read('地表来源/' + name)).hexdigest() != digest:
                raise ValueError(f'Packaged map source differs from GLB: {name}')


    if objects:
        return listing


def main(downloads):
    sources = {name: (ROOT / name).read_bytes() for name in MAP_SOURCES + SUPPORTING_FILES}
    version = sha256((ROOT / 'atlas.bundle.js').read_bytes()).hexdigest()
    if f'src="atlas.bundle.js?v={version}"' not in (ROOT / 'index.html').read_text():
        raise ValueError('The preview HTML does not reference the current bundle hash')
    expected_build = {
        'bundleSha256': version,
        'sources': {name: sha256(sources[name]).hexdigest() for name in MAP_SOURCES},
    }
    objects = json.loads(sources['atlas.json'])['zjg']['objects']
    views = (
        ('campus', 'zju-campus-scenes-20261202.zip', sum(obj['kind'] == 'building' for obj in objects)),
        ('ground', 'zju-campus-ground-20261202.zip', 0),
    )
    exports = ROOT / 'exports'
    exports.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=exports) as staging:
        staged = Path(staging)
        for view, name, count in views:
            listing = package(downloads / f'zju-zjg-{view}.glb', staged / name, sources,
                              expected_build, objects if count else None)
            if listing:
                (staged / 'zju-buildings.csv').write_bytes(listing)
        west = downloads / 'zju-west-teaching.glb'
        if west.is_file():
            raw, nodes = read_model(west, expected_build)
            members = [n['extras']['atlasId'] for n in nodes if n.get('extras', {}).get('atlasId')]
            if sorted(members) != ['823', '838', '943']:
                raise ValueError('West teaching export must contain exactly its three buildings')
            (staged / west.name).write_bytes(raw)
        for attachment in ['zju-buildings.csv', west.name]:
            if (staged / attachment).is_file():
                (staged / attachment).replace(exports / attachment)
        for _, name, count in views:
            out = exports / name
            (Path(staging) / name).replace(out)
            print(out.name, out.stat().st_size, count, version)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('downloads', type=Path)
    main(parser.parse_args().downloads)
