import { clearFlcRoadTrees } from "./flc-river-road.js";
import { campusRoads, roadProfile } from "./road-surface.js";
import { lakeGardenIds, buildLakeGarden } from "./lake-gardens.js";
import {
  anzhongCourtId,
  buildAnzhongCourt,
  insideAnzhongPlanting,
} from "./anzhong.js";
import * as T from "three";
import { courtSites, buildEntranceCourt } from "./entrance-courts.js";
import { MeshDraft } from "./mesh-draft.js";
import { surveySites, fromSurvey, toSurvey, mapPoint, insideRing as inside } from "./survey.js";
import { arenaFlagCourt } from "./arena-flags.js";
import precinct from "./details/qiushi-precinct.json";
import { bronzeGate } from "./qiushi-precinct.js";
import { roof, cloister } from "./venues.js";

function edgeDistance(x, z, ring) {
  let shortest = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = ring[i],
      [c, d] = ring[(i + 1) % ring.length];
    const dx = c - a,
      dz = d - b,
      t = T.MathUtils.clamp(
        ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz),
        0,
        1,
      );
    shortest = Math.min(shortest, Math.hypot(a + t * dx - x, b + t * dz - z));
  }
  return shortest;
}
const hill = surveySites.get("zjg-hill");
const qingxi = surveySites.get("zjg-qingxi-court");
function relief(x, z) {
  if (x < 192 || x > 715 || z < 279 || z > 592 || !inside([x, z], hill.outline))
    return 0;
  const bump = (cx, cz, rx, rz) =>
    Math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));
  const toe = T.MathUtils.smoothstep(edgeDistance(x, z, hill.outline), 0, 57);
  return (
    toe *
    (10.7 * bump(396, 371, 128, 78) +
      8.3 * bump(532, 424, 130, 107) +
      3.4 * bump(621, 507, 93, 65))
  );
}
let hillSurface;
function surface() {
  if (!hillSurface) hillSurface = buildHillSurface();
  return hillSurface;
}
export function hillHeight(x, z) {
  const [u, v] = toSurvey("park", x, z);
  if (!inside([u, v], hill.outline)) return 0;
  const tris = surface().cells.get(cellKey(u, v)) || [];
  for (const [a, b, c] of tris) {
    const ax = b[0] - a[0],
      az = b[1] - a[1],
      bx = c[0] - a[0],
      bz = c[1] - a[1],
      det = ax * bz - az * bx;
    if (Math.abs(det) < 1e-8) continue;
    const t = ((u - a[0]) * bz - (v - a[1]) * bx) / det,
      q = (ax * (v - a[1]) - az * (u - a[0])) / det;
    if (t >= -1e-8 && q >= -1e-8 && t + q <= 1.000001)
      return a[2] + t * (b[2] - a[2]) + q * (c[2] - a[2]);
  }
  return relief(u, v);
}
export function onHillBounds(x, z) {
  const [u, v] = toSurvey("park", x, z);
  return u > 180 && u < 725 && v > 265 && v < 608;
}
const cropSites = [
  "zjg-plots",
  "zjg-futsal",
  "70000058",
  "zjg-qiushi-gate",
  "zjg-garden-court",
  "zjg-arena-flags",
].map((id) => surveySites.get(id));
export function landscapeCanopy(x, z) {
  if (insideAnzhongPlanting(x, z)) return false;
  const wetland = surveySites.get("zjg-nanhua-wetland");
  if (inside(toSurvey(wetland.frame, x, z), wetland.outline)) return false;
  if (inside(toSurvey(qingxi.frame, x, z), qingxi.canopyBoundary)) return false;
  return !cropSites.some((site) =>
    inside(toSurvey(site.frame, x, z), site.outline),
  );
}
// Apply local clearances after assigning the original survey tree its species
// and crown size. Removing a trunk on a stone square must not reseed another street.
export function precinctTreeClear(x,z) {
  if (x < -326 || x > -119 || z < -226 || z > 11) return true;
  if (precinct.plazas.some(({ring})=>inside([x,z],ring))) return false;
  for (const {points} of precinct.paths) for(let i=1;i<points.length;i++) {
    const [ax,az]=points[i-1], dx=points[i][0]-ax, dz=points[i][1]-az;
    const t=T.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
    if (Math.hypot(x-ax-t*dx,z-az-t*dz)<1.6) return false;
  }
  return true;
}
function drawing(frame) {
  return new MeshDraft((x, y, z) => {
    const [east, south] = fromSurvey(frame, [x, z]);
    return new T.Vector3(east, y, south);
  });
}
function strip(d, name, color, points, width, h, closed = false) {
  const frames = points.map(([x, z], i) => {
    const a =
        points[
          closed ? (i - 1 + points.length) % points.length : Math.max(0, i - 1)
        ],
      b =
        points[
          closed ? (i + 1) % points.length : Math.min(points.length - 1, i + 1)
        ];
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz) || 1;
    const y = typeof h === "function" ? h(i) : h;
    return [
      [x - (dz * width) / len / 2, y, z + (dx * width) / len / 2],
      [x + (dz * width) / len / 2, y, z - (dx * width) / len / 2],
    ];
  });
  if (closed) frames.push(frames[0]);
  for (let i = 1; i < frames.length; i++)
    d.quad(name, color, ...frames[i - 1], frames[i][1], frames[i][0]);
  return frames;
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
function fields(d, site) {
  const colors = [0x9eaa70, 0xb2a073, 0x8fa06c, 0xbdad79, 0x9faa75, 0xa99a6e];
  // The original traced first two plots cross the paved farm entrance. Trim
  // the field geometry to the actual southern shoulder of the through road.
  const ids = [2003, 2022, 2023, 2027, 2028, 2024];
  const shoulder = ids.map((id,i) => {
    const [x,z] = campusRoads.nodes[id], edge = campusRoads.links[id].get(ids[i+1] ?? ids[i-1]);
    return toSurvey(site.frame,x,z + roadProfile(edge.kind,edge.bridge,edge.site).width/2 + 1.25);
  });
  function behindShoulder(poly) {
    const min = Math.min(...poly.map(p=>p[0])), max = Math.max(...poly.map(p=>p[0]));
    if (poly.every(p=>p[1]>Math.max(...shoulder.map(q=>q[1])))) return [poly];
    const cuts = [min, ...shoulder.map(p=>p[0]).filter(x=>x>min && x<max), max];
    const bank = x => {
      const i=shoulder.findIndex(p=>p[0]>=x);
      if(i<1)return shoulder[i===0?0:shoulder.length-1][1];
      const a=shoulder[i-1], b=shoulder[i];
      return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
    };
    const pieces=[];
    for(let i=1;i<cuts.length;i++) {
      const a=cuts[i-1], b=cuts[i];
      const slice=clipCell(clipCell(poly,0,a,1),0,b,-1);
      if(slice.length<3)continue;
      const top=bank(a), slope=(bank(b)-top)/(b-a);
      const flattened=slice.map(([x,z])=>[x,z-top-(x-a)*slope]);
      const trimmed=clipCell(flattened,1,0,1).map(([x,z])=>[x,z+top+(x-a)*slope]);
      if(trimmed.length>=3)pieces.push(trimmed);
    }
    return pieces;
  }
  site.plots.forEach(([a, b, c, e], i) => {
    const base = colors[i % colors.length];
    for(const patch of behindShoulder([a,b,c,e]))d.flat("实验田分区",base,patch,.17);
    const rows = Math.max(
      4,
      Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 4.2),
    );
    for (let j = 0; j < rows; j++) {
      const t = (j + 0.2) / rows,
        u = (j + 0.52) / rows;
      const bed=[mix(a,b,t),mix(a,b,u),mix(e,c,u),mix(e,c,t)];
      // Shallow raised beds have a sunlit crown and a shaded soil edge;
      // from the saddle the rows have relief without thousands of leaf cards.
      for(const patch of behindShoulder(bed)) {
        const color=new T.Color(base);
        const top=i%3===1?.32:.43;
        d.flat("种植垄",color.clone().multiplyScalar(.90).getHex(),patch,top);
        for(let k=0;k<patch.length;k++) {
          const [x,z]=patch[k], [X,Z]=patch[(k+1)%patch.length];
          d.quad("垄侧田土",color.clone().multiplyScalar(.70).getHex(),[x,.17,z],[X,.17,Z],[X,top,Z],[x,top,z]);
        }
      }
    }
  });
  for (const lane of site.lanes) strip(d, "田间机耕路", 0xcac1a4, lane, 5, 0.215);
}
// Clip each grid cell to the observed foot of the hill so the toe has a continuous outline.
function clipCell(ring, axis, edge, sign) {
  const result = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i + ring.length - 1) % ring.length],
      b = ring[i];
    const start = (a[axis] - edge) * sign >= 0,
      end = (b[axis] - edge) * sign >= 0;
    if (start !== end)
      result.push(mix(a, b, (edge - a[axis]) / (b[axis] - a[axis])));
    if (end) result.push(b);
  }
  return result;
}
const cellKey = (u, v) =>
  Math.floor((u - 188) / 11) + ":" + Math.floor((v - 276) / 11);
function buildHillSurface() {
  const sunlight = new T.Vector3(-0.84, 0.63, -0.39).normalize(),
    cells = new Map();
  const foot = new T.Color(0x8fa584),
    crest = new T.Color(0xb5b986);
  const positions = [],
    colors = [],
    indices = [],
    vertices = new Map();
  function index([u, v, h]) {
    const key = u.toFixed(5) + "," + v.toFixed(5);
    if (vertices.has(key)) return vertices.get(key);
    const i = positions.length / 3,
      [x, z] = fromSurvey("park", [u, v]);
    vertices.set(key, i);
    positions.push(x, 0.14 + h, z);
    const norm = new T.Vector3(
      relief(u - 2, v) - relief(u + 2, v),
      1.68,
      relief(u, v - 2) - relief(u, v + 2),
    ).normalize();
    const tone = foot
      .clone()
      .lerp(crest, Math.min(1, h / 12))
      .multiplyScalar(0.56 + 0.66 * norm.dot(sunlight));
    colors.push(tone.r, tone.g, tone.b);
    return i;
  }
  for (let u = 188; u < 720; u += 11)
    for (let v = 276; v < 600; v += 11) {
      let poly = clipCell(hill.outline, 0, u, 1);
      poly = clipCell(poly, 0, u + 11, -1);
      poly = clipCell(poly, 1, v, 1);
      poly = clipCell(poly, 1, v + 11, -1);
      if (poly.length < 3) continue;
      const verts = poly.map(([x, z]) => [x, z, relief(x, z)]);
      const faces = T.ShapeUtils.triangulateShape(
        poly.map((p) => new T.Vector2(...p)),
        [],
      );
      const tris = faces.map((face) => face.map((i) => verts[i]));
      cells.set(cellKey(u + 5, v + 5), tris);
      for (const tri of tris) indices.push(...tri.slice().reverse().map(index));
    }
  return { cells, positions, colors, indices };
}
function terrain(group, context, f) {
  const { positions, colors, indices } = surface(),
    g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  mesh.name = "林坡地形";
  mesh.userData = { id: f.id, kind: f.kind };
  group.add(mesh);
  context.pickables.push(mesh);
}
export function surveyTrees() {
  const trees = [];
  // The reference shows broad canopy clusters along both slopes and open breaks on the paths.
  for (const [cx, cz, rx, rz, count] of [
    [287, 350, 63, 46, 15],
    [385, 349, 66, 31, 11],
    [542, 363, 54, 46, 11],
    [634, 375, 56, 55, 12],
    [580, 495, 68, 52, 16],
    [475, 447, 27, 43, 6],
    [277, 463, 42, 56, 8],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = 2.4 * i + cx,
        rr = Math.sqrt((i + 0.3) / count),
        u = cx + rr * rx * Math.cos(a),
        v = cz + rr * rz * Math.sin(a);
      if (inside([u, v], hill.outline)) trees.push(mapPoint("park", [u, v]));
    }
  }
  for (const p of [
    [353, 491],
    [363, 532],
    [405, 495],
    [438, 535],
    [535, 493],
    [568, 514],
  ])
    trees.push(mapPoint("garden", p));
  for (const p of qingxi.trees) trees.push(mapPoint(qingxi.frame, p));
  return trees;
}
function dormCourtyard(d, site) {
  d.paved("广场石铺地", 0xb1b6a9, site.outline, 0.31);
  for (const ring of site.pavingPanels) {
    d.paved("南北两处活动铺地", 0xb5afa1, ring, 0.33);
    strip(d, "活动铺地镶边", 0xd8d0bf, ring, 1.6, 0.34, true);
  }
  for (const ring of site.lawns) d.flat("宿舍楼间绿带", 0x92aa7d, ring, 0.29);
  for (const { line, width } of site.walks)
    strip(d, "宿舍区步道", 0xd7cbb2, line, width, 0.32);

  // The two open paved areas and the crossing walk are the gaps between these beds.
  const foliage = [0x95a877, 0x849e73, 0xa3ac7a, 0xa1ac83, 0x91a97d];
  for (const [i, ring] of site.beds.entries()) {
    d.flat("广场植床", foliage[i % foliage.length], ring, 0.48);
    for (let j = 0; j < ring.length; j++) {
      const [x, z] = ring[j],
        [u, v] = ring[(j + 1) % ring.length];
      d.quad(
        "植床石缘",
        0xb9b19c,
        [x, 0.31, z],
        [u, 0.31, v],
        [u, 0.49, v],
        [x, 0.49, z],
      );
    }
    strip(d, "植床压顶石", 0xd8cdb7, ring, 1.8, 0.5, true);
  }
  for (const [x, z, radius] of site.shrubs) {
    const rim = (factor) =>
      Array.from({ length: 8 }, (_, i) => {
        const angle = (i * Math.PI) / 4 + x;
        return [
          x + factor * radius * Math.cos(angle),
          z + 0.8 * factor * radius * Math.sin(angle),
        ];
      });
    const base = rim(1),
      crown = rim(0.65),
      height = 0.5 + 0.13 * radius;
    d.flat("广场低灌木", 0x849765, crown, height);
    for (let i = 0; i < base.length; i++) {
      const j = (i + 1) % base.length;
      d.quad(
        "广场低灌木",
        0x748c64,
        [base[i][0], 0.48, base[i][1]],
        [base[j][0], 0.48, base[j][1]],
        [crown[j][0], height, crown[j][1]],
        [crown[i][0], height, crown[i][1]],
      );
    }
  }
}
function lakeside(d, site) {
  // The northern section and the first river crossing belong to Yishan Ring Rd.
  // Meet its deck at the old route's sixth vertex, then resume the park walk.
  const first = 6, points = site.route.slice(first);
  const [a,b] = points;
  const run = d.frame(a[0],0,a[1]).distanceTo(d.frame(b[0],0,b[1]));
  points.splice(1,0,a.map((v,i)=>v+(b[i]-v)*5/run));
  const spans = site.spans.filter(([a])=>a>=first).map(([a,b])=>[a-first+1,b-first+1]);
  // One continuous shore walk. Only the portions spanning the two water mouths rise on supports.
  const h = (i) => {
    if (i===0) return roadProfile("service",false,"flc-east-bridge").height;
    for (const [a, b] of spans)
      if (i >= a && i <= b)
        return 0.46 + 1.15 * Math.sin((Math.PI * (i - a)) / (b - a));
    return 0.46;
  };
  const edges = strip(d, "滨水弯道与桥面", 0xc5b59a, points, 4.1, h);
  for (const [a, b] of spans) {
    for (let i = a; i < b; i++) {
      for (const side of [0, 1]) {
        const p = edges[i][side],
          q = edges[i + 1][side];
        d.quad(
          "步桥侧梁",
          0x8b8474,
          p,
          q,
          [q[0], q[1] - 0.36, q[2]],
          [p[0], p[1] - 0.36, p[2]],
        );
        const length = d.frame(...p).distanceTo(d.frame(...q));
        const n = Math.ceil(length / 2.3);
        const atop = (v, dy) => [v[0], v[1] + dy, v[2]];
        for (let j = 0; j <= n; j++) {
          if (j === 0 && i !== a) continue;
          const t = j / n,
            r = p.map((v, k) => v + (q[k] - v) * t);
          d.rod("桥栏立柱", 0x807766, r, atop(r, 1.03), 0.075);
        }
        for (const height of [0.53, 1.04])
          d.rod(
            "连续扶手",
            0x9c907c,
            atop(p, height),
            atop(q, height),
            height > 1 ? 0.09 : 0.045,
          );
      }
      if (i > a) {
        const [x, z] = points[i];
        d.box(
          "桥墩",
          0x968d79,
          x - 1.3,
          x + 1.3,
          0.06,
          h(i) - 0.25,
          z - 1.4,
          z + 1.4,
        );
      }
    }
  }
  const marsh = [
    // Aquatic reed beds stop at the open meadow on the inland bank.
    [[310.0, 527.0], [335.0, 484.0], [338.0, 434.0], [310.0, 407.0], [295.0, 375.0], [274.0, 345.0], [186.79, 332.44], [190.07, 340.96], [195.41, 351.24], [202.03, 362.82], [208.59, 372.02], [260.48, 419.64], [261.23, 421.24], [261.3, 423.0], [260.7, 424.66], [260.17, 425.37], [259.14, 426.21], [257.66, 426.73], [274.27, 446.78], [281.24, 476.61], [285.95, 507.69], [295.12, 533.47]],
    [[171.14, 331.74], [171.2, 331.71], [179.28, 338.18], [176.49, 330.94], [170.0, 330.0]],
    [
      [375, 508],
      [355, 503],
      [373, 463],
      [388, 432],
      [406, 405],
      [423, 410],
      [430, 442],
      [419, 473],
    ],
    [
      [429, 494],
      [512, 446],
      [565, 455],
      [624, 448],
      [682, 451],
      [700, 433],
      [706, 460],
      [674, 492],
      [628, 503],
      [557, 494],
      [512, 510],
      [458, 522],
    ],
  ];
  for (const ring of marsh) {
    d.flat("湿地苇岸", 0xa8a27c, ring, 0.17);
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]);
    for (let x = Math.min(...xs) + 3; x < Math.max(...xs); x += 7)
      for (let z = Math.min(...zs) + 3; z < Math.max(...zs); z += 8) {
        const u = x + 2 * Math.sin(x + z),
          v = z + 2 * Math.cos(x * 0.2 - z);
        if (!inside([u, v], ring)) continue;
        const base=d.frame(u,0,v);
        if (!clearFlcRoadTrees(base.x,base.z)) continue;
        for (let k = 0; k < 3; k++) {
          const a = k * 2.1 + u,
            h = 1 + 0.4 * Math.sin(u * v + k),
            off = Math.cos(a);
          d.quad(
            "水岸芦苇丛",
            k % 2 ? 0x94915f : 0xb4a16b,
            [u - 0.55, 0.17, v],
            [u + 0.55, 0.17, v],
            [u + 0.32 + off, h, v + Math.sin(a)],
            [u + off, h + 0.18, v + Math.sin(a)],
          );
        }
      }
  }
}
function ding(d) {
  const body = 0x566a5b,
    rim = 0x728274,
    dark = 0x303f38;
  d.box("广场铺石", 0xc2bba9, -3.6, 3.6, 0.24, 0.34, -3.6, 3.6);
  d.box("鼎座底阶", 0xa89e8c, -1.75, 1.75, 0.34, 0.58, -1.65, 1.65);
  d.box("鼎座台身", 0xbab09b, -1.4, 1.4, 0.58, 1.1, -1.32, 1.32);
  for (let i = 0; i < 3; i++) {
    const a = (0.25 + (i * 2) / 3) * Math.PI;
    d.rod(
      "鼎足",
      body,
      [1.0 * Math.cos(a), 1.1, 1.0 * Math.sin(a)],
      [0.76 * Math.cos(a), 2.03, 0.76 * Math.sin(a)],
      0.21,
      9,
    );
  }
  const ring = (r, h, i) => [
    r * Math.cos((i * Math.PI) / 16),
    h,
    r * Math.sin((i * Math.PI) / 16),
  ];
  const profile = [
    [0.38, 1.7],
    [0.86, 1.87],
    [1.19, 2.2],
    [1.3, 2.77],
    [1.43, 2.82],
    [1.42, 2.98],
    [1.18, 2.96],
    [1.06, 2.58],
    [0.76, 2.23],
    [0.26, 2.16],
  ];
  for (let i = 0; i < 32; i++)
    for (let j = 1; j < profile.length; j++) {
      const [r, h] = profile[j - 1],
        [s, k] = profile[j];
      d.quad(
        "鼎腹与敞口",
        j < 4 ? body : j < 7 ? rim : dark,
        ring(r, h, i),
        ring(r, h, i + 1),
        ring(s, k, i + 1),
        ring(s, k, i),
      );
    }
  d.flat(
    "鼎内底",
    dark,
    Array.from({ length: 32 }, (_, i) => [
      0.27 * Math.cos((i * Math.PI) / 16),
      0.27 * Math.sin((i * Math.PI) / 16),
    ]),
    2.16,
  );
  for (const sign of [-1, 1]) {
    const x = sign * 1.22;
    for (const z of [-0.33, 0.33])
      d.box("鼎耳", rim, x - 0.115, x + 0.115, 2.9, 3.7, z - 0.105, z + 0.105);
    d.box("鼎耳", rim, x - 0.115, x + 0.115, 3.63, 3.82, -0.43, 0.43);
  }
}
function garden(d, building, site) {
  for (const [x, z, w, h] of [
    [336, 483, 119, 64],
    [518, 485, 65, 52],
  ])
    d.flat(
      "院中草木",
      0x8eaa72,
      [
        [x, z],
        [x + w, z],
        [x + w, z + h],
        [x, z + h],
      ],
      0.39,
    );
  strip(
    d,
    "庭内石径",
    0xd4cebb,
    [
      [336, 537],
      [364, 524],
      [396, 530],
      [417, 512],
      [451, 503],
    ],
    5,
    0.45,
  );
  strip(
    d,
    "庭内石径",
    0xd4cebb,
    [
      [523, 504],
      [546, 509],
      [562, 530],
      [583, 528],
    ],
    4,
    0.46,
  );
  for (const [u, v, r] of [
    [354, 497, 8],
    [367, 538, 6],
    [406, 491, 9],
    [427, 528, 7],
    [537, 495, 6],
    [567, 513, 7],
  ]) {
    const ring = Array.from({ length: 13 }, (_, i) => [
      u + r * Math.cos((i * Math.PI) / 6),
      v + 0.8 * r * Math.sin((i * Math.PI) / 6),
    ]);
    d.flat("院内灌木", 0x769266, ring, 0.75);
  }
  const wing = (u, v, vertical, fn) => {
    const [x, z] = fromSurvey(site.frame, [u, v]);
    const draft = new MeshDraft(
      (a, y, b) =>
        new T.Vector3(x + (vertical ? b : a), y, z + (vertical ? a : b)),
    );
    fn(draft);
    draft.finish(building.group, building.context, building.f);
  };
  wing(296, 459, false, (q) => cloister(q, 0, 0, 90, 3.3, 3.2));
  wing(296, 552, false, (q) => cloister(q, 0, 0, 80, 2.9, 3.15));
  wing(470, 468, true, (q) => cloister(q, 0, 0, 16.5, 2.8, 3.1));
  wing(461, 519, true, (q) => {
    const w = 24,
      l = 17;
    q.box("中庭穿堂石台", 0xb9ac95, -0.75, w + 0.75, 0.38, 0.86, -0.8, l + 0.8);
    q.box("粉墙", 0xdcd5bf, 1, w - 1, 0.86, 4.32, 1.3, l - 1.3);
    for (const b of [0, l])
      for (let a = 0; a <= w; a += 4) {
        q.rod("穿堂木柱", 0x79503f, [a, 0.82, b], [a, 4.46, b], 0.21);
        if (a < w)
          q.box(
            "穿堂木格扇",
            0x755544,
            a + 0.45,
            a + 3.65,
            1.1,
            3.99,
            b < 1 ? 1.1 : l - 1.4,
            b < 1 ? 1.31 : l - 1.2,
          );
      }
    roof(q, 0, 0, w, l, 4.5, 3.35);
  });
}
export function buildLandscape(f, context) {
  if (lakeGardenIds.has(f.id)) {
    buildLakeGarden(f, context);
    return true;
  }
  if (f.id === anzhongCourtId) {
    buildAnzhongCourt(f, context);
    return true;
  }
  if (courtSites.has(f.id)) {
    buildEntranceCourt(f, context);
    return true;
  }
  const site = surveySites.get(f.id);
  if (!site || site.kind === "sport" || site.kind === "building") return false;
  const group = new T.Group();
  group.name = f.name;
  group.userData = { id: f.id, kind: f.kind, source: f.source };
  let draw = drawing(site.frame);
  if (f.id === "zjg-arena-flags") arenaFlagCourt(site, f, context, group, draw);
  if (site === qingxi) {
    dormCourtyard(draw, site);
    const [x, z] = fromSurvey(site.frame, site.center);
    context.entranceViews.set(f.id, {
      center: new T.Vector3(x, 1.5, z),
      look: new T.Vector3(-0.04, 1.0, 0.46).normalize(),
      width: 142,
      minHeight: 110,
      distance: 3600,
    });
  }
  if (f.id === "zjg-plots") fields(draw, site);
  if (f.id === "zjg-hill") terrain(group, context, f);
  if (f.id === "zjg-lake-walk") {
    lakeside(draw, site);
    const [x, z] = fromSurvey(site.frame, [255, 435]);
    context.entranceViews.set(f.id, {
      center: new T.Vector3(x, 0.5, z),
      look: new T.Vector3(-0.84, 0.82, 0.56).normalize(),
      width: 315,
      minHeight: 210,
      distance: 6000,
    });
  }
  if (f.id === "zjg-qiushi-gate") {
    const [x,z]=fromSurvey(site.frame,site.center);
    // The north–south hall axis runs just west of true north here.
    draw=new MeshDraft((u,y,v)=>new T.Vector3(x+.99945*u+.03339*v,y,z-.03339*u+.99945*v));
    bronzeGate(draw);
    context.entranceViews.set(f.id, {center:new T.Vector3(x,4.5,z), look:new T.Vector3(-.28,.30,-1).normalize(), width:22,minHeight:15,distance:100});
  }
  if (f.id === "zjg-library-ding") {
    const [x, z] = fromSurvey(site.frame, site.center);
    draw = new MeshDraft((u, y, v) => new T.Vector3(x + u, y, z + v));
    ding(draw);
    context.entranceViews.set(f.id, {
      center: new T.Vector3(x, 1.8, z),
      look: new T.Vector3(-0.8, 0.48, 0.65).normalize(),
      width: 32,
      minHeight: 19,
      distance: 2500,
    });
  }
  if (f.id === "zjg-garden-court") {
    const structures = new T.Group();
    structures.name = "求是园中庭廊与穿堂";
    structures.userData = { upperLayer: true };
    garden(draw, { group: structures, context, f }, site);
    context.root.add(structures);
  }
  draw.finish(group, context, f);
  // The dorm landscaping extends several buildings past the named plaza.
  const bounds =
    site === qingxi
      ? new T.Box3().setFromPoints(
          site.outline.map(([u, v]) => draw.frame(u, 0.5, v)),
        )
      : new T.Box3().setFromObject(group);
  context.detailBounds.set(f.id, bounds);
  context.root.add(group);
  return true;
}
