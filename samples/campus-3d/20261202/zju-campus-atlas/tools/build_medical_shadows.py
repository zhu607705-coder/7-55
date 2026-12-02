"""Project the traced medical volumes along the atlas sun onto paving and roofs."""
import json
from math import sin, cos, tau

from shapely.affinity import translate
from shapely.geometry import Polygon
from shapely.ops import unary_union

from build_ground import ROOT, en, pack, parts

data = json.loads((ROOT / "details/medical-quadrangle.json").read_text())
left, top, step = data["frame"]
def ground(p):
    return en((left + p[0]*step, top - p[1]*step))
volumes = [part for b in data["buildings"].values() for part in b["parts"]]
shapes = [Polygon(list(map(ground, part["ring"]))) for part in volumes]
oval = data["oval"]
angle = oval["tilt"]
hole = []
for i in range(48):
    u = (oval["radii"][0]+3.1)*cos(tau*i/48)
    v = (oval["radii"][1]+3.1)*sin(tau*i/48)
    hole.append(ground([oval["center"][0]+u*cos(angle)-v*sin(angle),oval["center"][1]+u*sin(angle)+v*cos(angle)]))
for key in ("rim","link"):
    volumes.append({"name": "内院架廊"+key,"bottom": 4.1,"top": 4.7})
    shapes.append(Polygon(list(map(ground,data["gallery"][key])),[hole] if key=="rim" else []))

def project(i, level):
    part = volumes[i]
    if part["top"] <= level + 0.04:
        return None
    height = max(level, part["bottom"]) - level
    base = translate(shapes[i], height*400/750, height*200/750)
    delta = part["top"] - level - height
    lid = translate(base, delta*400/750, delta*200/750)
    walls = [Polygon([a,b,d,c]) for a,b,c,d in zip(base.exterior.coords,list(base.exterior.coords)[1:],lid.exterior.coords,list(lid.exterior.coords)[1:])]
    return unary_union([base,lid,*walls])
output = {}
for i,level in [(-1,0), *[(i,v["top"]) for i,v in enumerate(volumes)]]:
    mask = unary_union([cast for j in range(len(volumes)) if j!=i and (cast:=project(j,level)) is not None])
    if i>=0: mask=mask.intersection(shapes[i])
    else: mask=mask.difference(unary_union([g for g,p in zip(shapes,volumes) if p["bottom"]==0]))
    if not mask.is_empty:
        output['ground' if i<0 else volumes[i]['name']] = [pack(p) for p in parts(mask,'Polygon') if p.area>0.1]
(ROOT/'details/medical-shadows.json').write_text(json.dumps(output,ensure_ascii=False,separators=(',',':'))+'\n')
