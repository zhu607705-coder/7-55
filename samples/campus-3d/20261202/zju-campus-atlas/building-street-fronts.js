// Human-scale finish follows the selected, visible face in each building's own
// mesh. Its source outline, window spacing and existing openings remain authoritative.
import { Group, Matrix4, Vector3 } from "three";
import { MeshDraft } from "./mesh-draft.js";
import { clearsPavement } from "./pavement-clearance.js";
import { streetCasterLayer } from "./street-light.js";
import stations from "./details/building-streets.json";
import planting from "./details/campus-planting.json";

const heritage = new Set(["871", "1320", "70000063", "1221"]);
const fieldBuildings = new Set([
  "803",
  "813",
  "835",
  "842",
  "858",
  "867",
  "963",
  "1318",
  "1224",
  "70000056",
  "70000089",
  "70000090",
  "70000091",
]);
const sectorPhotos = new Set(
  "1136 1137 1138 1140 1141 1204 1205 1206 1213 1214 1216 1217 1225 1226 1230 1231 1291 1160 1166 1219 1222 1254 1256".split(
    " ",
  ),
);
const sharedPhotos = new Set(
  "714 921 922 715 925 720 764 731 736 746 749 761 762 833 916 918 926 927 928 929 932 930 933 1147 1229 1148 1228 1149 1227 1161 1162 1163 1167 1164 1260 1315 1316".split(
    " ",
  ),
);
const unavailablePhotos = new Set("850 1151 1169 1261 1318 1319 867 963 1159".split(" "));
export function buildingMapPhoto(f) {
  return unavailablePhotos.has(f.id) ? null : f.photo;
}
export function streetEvidence(f) {
  if (f.id === "1150") return "餐厅广场实景";
  if (sectorPhotos.has(f.id)) return "校图组团鸟瞰或规划图";
  if (sharedPhotos.has(f.id)) return "同组楼共用参考照片";
  if (buildingMapPhoto(f)) return "校图配图";
  return "校图轮廓与已建模立面";
}

function palette(f) {
  if (heritage.has(f.id)) return { edge: 0x745644, trim: 0x57483e, stone: 0xa69f90, timber: true };
  if (fieldBuildings.has(f.id)) return { edge: 0xb1bab8, trim: 0x586975, stone: 0x999991, utility: true };
  if (/学园|宿舍|公寓|白沙|青溪|丹阳|紫云|蓝田|翠柏|碧峰|玉湖.*幢|银泉.*幢/.test(f.name))
    return { edge: 0xb4a38b, trim: 0x6d6256, stone: 0xa5a08e, residential: true };
  if (/餐厅|食堂|服务中心|剧场|活动中心/.test(f.name))
    return { edge: 0xc2ae91, trim: 0x675d54, stone: 0xb1a999, publicHall: true };
  return { edge: 0xacb1ad, trim: 0x526471, stone: 0xa8a59b };
}
function door(d, w, h, p) {
  const x = w / 2,
    depth = p.timber ? 0.13 : p.utility ? 0.075 : 0.095;
  for (const sign of [-1, 1]) {
    const at = sign * (x - 0.04);
    d.box(p.timber ? "木门侧框" : "门洞侧框", p.trim, at - 0.04, at + 0.04, 0, h, 0.013, depth);
  }
  d.box("门框上梃", p.trim, -x, x, h - 0.082, h, 0.014, depth);
  d.box("门槛压边", p.stone, -x, x, 0, 0.045, 0.014, depth + 0.065);
  if (p.utility) {
    const y = Math.min(h * 0.54, 1.12);
    d.box("门叶中部踢护横档", p.trim, -x + 0.09, x - 0.09, y - 0.039, y + 0.039, 0.017, 0.045);
    const ax = Math.min(x * 0.59, 0.45);
    d.rod("金属门明装拉手", 0xadb3ad, [ax, y - 0.12, 0.083], [ax, y + 0.12, 0.083], 0.021);
    for (const sy of [y - 0.12, y + 0.12]) d.rod("拉手固定座", p.trim, [ax, sy, 0.025], [ax, sy, 0.089], 0.026);
    return;
  }
  const transom = Math.min(h * 0.83, 2.32);
  if (h - transom > 0.18)
    d.box("上亮窗分格", p.edge, -x + 0.035, x - 0.035, transom - 0.028, transom + 0.028, 0.018, depth * 0.79);
  const pair = w > 1.45,
    panels = pair ? [-1, 1] : [1],
    hand = Math.min(1.08, h * 0.49);
  if (pair) d.box("双扇合缝", p.trim, -0.016, 0.016, 0, transom, 0.016, 0.047);
  for (const side of panels) {
    const at = pair ? side * Math.min(w * 0.105, 0.23) : x * 0.62;
    const half = p.publicHall ? 0.27 : p.residential ? 0.12 : 0.19;
    for (const y of [hand - half, hand + half]) d.rod("门把手出挑支座", p.trim, [at, y, 0.033], [at, y, 0.112], 0.021);
    d.rod(
      p.timber ? "木门铜拉手" : "入口明装拉手",
      p.timber ? 0xac8b5a : 0xb8bcb6,
      [at, hand - half, 0.112],
      [at, hand + half, 0.112],
      0.022,
    );
  }
}
function sill(d, w, h, p) {
  d.box("首层窗下企口", p.trim, -w / 2, w / 2, 0, 0.035, 0.012, 0.078);
  d.quad(
    "向外落水的窗台",
    p.stone,
    [-w / 2, 0.1, 0.013],
    [w / 2, 0.1, 0.013],
    [w / 2, 0.065, 0.16],
    [-w / 2, 0.065, 0.16],
  );
  d.box("窗台滴水边", p.edge, -w / 2, w / 2, 0.026, 0.065, 0.13, 0.16);
  if (w > 1.55 && h > 1.25) d.box("首层窗框内压条", p.trim, -0.014, 0.014, 0.08, h - 0.04, 0.012, 0.042);
}
function structuralFace(d, w, h, p, part) {
  if (/柱|塔基|石台/.test(part)) {
    const foot = Math.min(0.46, h * 0.32);
    d.box(p.timber ? "柱座石础外沿" : "柱脚石护面", p.stone, -w / 2, w / 2, 0, foot, 0.008, 0.076);
    d.box("柱座收边", p.edge, -w / 2 - 0.02, w / 2 + 0.02, foot, foot + 0.048, 0.012, 0.097);
  } else if (/窗|玻璃|栏板/.test(part)) {
    sill(d, w, h, p);
  } else {
    d.box("基座与外墙接缝", p.trim, -w / 2, w / 2, 0.12, 0.153, 0.011, 0.035);
    d.box("外墙基座压顶", p.stone, -w / 2, w / 2, 0.153, 0.215, 0.012, 0.079);
  }
}

// Near street views should read a shallow opening before any screen-space
// treatment is applied. Keep this relief deliberately coarse so a facade gains
// depth cues from a few broad pixel-like pieces instead of another fine texture.
function pixelOpening(d, w, h, p) {
  const frame = Math.min(0.095, Math.max(0.038, w * 0.045));
  const depth = p.utility ? 0.045 : p.publicHall ? 0.075 : 0.06;
  const bottom = Math.min(0.22, h * 0.13);
  const top = Math.min(0.24, h * 0.12);
  const inner = p.utility ? 0x35494d : 0x40565b;
  const frameColor = p.publicHall ? p.edge : p.trim;
  d.box(
    "像素化开口阴影槽",
    inner,
    -w / 2 + frame,
    w / 2 - frame,
    bottom,
    h - top,
    0.01,
    depth * 0.48,
  );
  d.box("像素化开口左框", frameColor, -w / 2, -w / 2 + frame, 0, h, depth * 0.42, depth);
  d.box("像素化开口右框", frameColor, w / 2 - frame, w / 2, 0, h, depth * 0.42, depth);
  d.box("像素化开口上框", frameColor, -w / 2 + frame, w / 2 - frame, h - top, h, depth * 0.42, depth);
  d.box("像素化窗台压边", p.stone, -w / 2 + frame, w / 2 - frame, 0, bottom, depth * 0.42, depth * 1.55);
  if (w > 0.82)
    d.box("像素化中梃", p.edge, -0.027, 0.027, bottom, h - top, depth * 0.48, depth * 1.05);
}

// Include the planting edge seen from this approach, inside the actual traced bed.
// The open path always retains its surveyed width.
function gardenEdge(d, bed, style) {
  if (!bed) return false;
  let visible = false;
  const edge = bed.line,
    stone = style.residential ? 0xaf9f88 : 0xa4a39a;
  for (let i = 1; i < edge.length; i++) {
    const [ax, az, bx, bz] = [...edge[i - 1], ...edge[i]],
      mid = bed.inner[i - 1];
    const dx = bx - ax,
      dz = bz - az,
      len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const [nx, nz] = mid;
    const lip = 0.11,
      base = bed.level[i - 1],
      height = base + 0.11;
    // These short links follow a bed traced before some of the cycleways. Test
    // the whole curb, including both ends, rather than just its centre.
    if (!clearsPavement((ax + bx) / 2, (az + bz) / 2, len / 2 + lip)) continue;
    visible = true;
    d.quad("绿地临路石缘", stone, [ax, base, az], [bx, base, bz], [bx, height, bz], [ax, height, az]);
    d.quad(
      "绿地缘石压顶",
      0xb4b1a2,
      [ax, height, az],
      [bx, height, bz],
      [bx + nx * lip, height, bz + nz * lip],
      [ax + nx * lip, height, az + nz * lip],
    );
  }
  for (const [x, z, y, r, heading] of bed.tufts) {
    if (!clearsPavement(x, z, r)) continue;
    visible = true;
    // Broad strap leaves grow in fans. They remain legible without isolated dot textures.
    for (let i = 0; i < 6; i++) {
      const a = heading + i * 2.4,
        dx = Math.cos(a),
        dz = Math.sin(a),
        reach = r * (i % 2 ? 0.7 : 1);
      const foot = [x, y, z],
        tip = [x + dx * reach, y + r * 0.56, z + dz * reach];
      const mid = [x + dx * reach * 0.47, y + r * (i % 2 ? 0.92 : 0.82), z + dz * reach * 0.47];
      const width = r * 0.125,
        left = [mid[0] - dz * width, mid[1] - 0.028, mid[2] + dx * width];
      const right = [mid[0] + dz * width, mid[1] - 0.045, mid[2] - dx * width];
      d.quad("林缘带状叶丛", i % 2 ? 0x718857 : 0x849567, foot, left, tip, mid);
      d.quad("叶片折面", i % 2 ? 0x62794c : 0x74845b, foot, mid, tip, right);
    }
  }
  return visible;
}

export function finishBuildingStreet(f, model, context) {
  const station = stations[f.id],
    p = palette(f);
  const front = station.front,
    part = station.near.part;
  const [nx, nz] = front.normal,
    tx = nz,
    tz = -nx;
  const xs = front.vertices.map(([x, , z]) => x * tx + z * tz),
    ys = front.vertices.map((v) => v[1]);
  const low = Math.min(...ys),
    high = Math.max(...ys),
    start = Math.min(...xs),
    end = Math.max(...xs);
  const y = Math.max(0.07, low),
    h = Math.min(4.75, high - y);
  const center = (start + end) / 2,
    plane = front.face[0] * nx + front.face[2] * nz;
  model.updateWorldMatrix(true, false);
  const inverse = new Matrix4().copy(model.matrixWorld).invert();
  const raw = new MeshDraft((x, y, z) => new Vector3(x, y, z).applyMatrix4(inverse));
  const local = raw.local((u, v, w) => [
    (center + u) * tx + (plane + w) * nx,
    y + v,
    (center + u) * tz + (plane + w) * nz,
  ]);
  const ownRelief = f.id==="70000041" || f.id==="927" || f.id==="711" || f.id==="1213" || f.id==="1217";
  const width = Math.min(end - start, front.rank === 0 ? 4.25 : 5.8);
  if (width > 0.26 && h > 0.07 && h < 0.25 && part.includes("窗台")) {
    local.box("外挑窗台底缘滴水槽", p.trim, -width / 2, width / 2, 0.012, 0.034, 0.014, 0.049);
  } else if (width > 0.26 && h > 0.25) {
    if (
      front.rank === 0 &&
      /门/.test(part) &&
      !/门梃|门槽|端框|接缝|柱|包边|合缝|侧框/.test(part) &&
      width > 0.62 &&
      h > 1.52
    ) {
      if (ownRelief) local.box("门口踏面防滑嵌条",p.stone,-width*.46,width*.46,.008,.024,.14,.19);
      else door(local,width,h,p);
    } else structuralFace(local, width, h, p, part);
  } else if (end - start > 0.045 && h > 0.45) {
    local.box("竖向接边", p.trim, -(end - start) * 0.44, (end - start) * 0.44, 0.04, h - 0.04, 0.009, 0.037);
  }
  if (!ownRelief && front.rank <= 1 && /窗|玻璃/.test(part) && width > 0.34 && h > 0.55)
    pixelOpening(local, width, h, p);
  const hasStreetBed = gardenEdge(raw, station.bed, p);
  const group = new Group();
  group.name = f.name + " · 临街细部";
  group.userData = {
    streetFinish: true,
    source: streetEvidence(f),
    feature: part,
    near: station.near.edge,
    street: station.street.edge,
    nearLook: station.near.look,
    streetLook: station.street.look,
  };
  if (hasStreetBed) group.userData.plantingSource = planting.beds[station.bed.id][0] + " · 浙江大学校图绿地轮廓";
  raw.finish(group, context, f);
  group.traverse((o) => {
    if (o.isMesh) o.layers.enable(streetCasterLayer);
  });
  model.add(group);
}
