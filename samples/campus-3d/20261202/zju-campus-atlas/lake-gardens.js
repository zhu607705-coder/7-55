import { inWestLakeLawn, lawnLevel, westLakeLawn, westLakeLawnFlowers, westCreekBorders } from "./west-lake-lawn.js";
import { nanhuaCourtHeight } from "./heritage.js";
import { drawTree } from "./planting.js";
// The traced banks, ponds and paths have their own surfaces and vertical profiles.
import * as T from "three";
import { fromSurvey, toSurvey, surveySites } from "./survey.js";
import { MeshDraft } from "./mesh-draft.js";

export const lakeGardenIds = new Set([
  "zjg-west-lake-garden",
  "zjg-qizhen-shore",
  "zjg-nanhua-wetland",
]);
const includes = ([x, y], ring) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
};
const scaleRing = (ring, scale) => {
  const c = ring.reduce(
    ([x, y], [a, b]) => [x + a / ring.length, y + b / ring.length],
    [0, 0],
  );
  return ring.map(([x, y]) => [
    c[0] + (x - c[0]) * scale,
    c[1] + (y - c[1]) * scale,
  ]);
};
function bank(d, name, col, outer, lo, inner, hi, quay = null) {
  for (let i = 0; i < outer.length; i++) {
    if (quay && i >= quay.firstVertex && i < quay.lastVertex) continue;
    const j = (i + 1) % outer.length,
      p = (ring, i, y) => [ring[i][0], y, ring[i][1]];
    d.quad(
      name,
      col,
      p(outer, i, lo),
      p(outer, j, lo),
      p(inner, j, hi),
      p(inner, i, hi),
    );
  }
}
// Sample the same terrain triangles used for rendering, including the sloped rims.
function terrainHeight(d) {
  const triangles = [];
  for (const batch of d.batches.values()) {
    const p = batch.coords;
    for (let i = 0; i < p.length; i += 9) {
      const [x, y, z, u, v, w, a, b, c] = p.slice(i, i + 9),
        det = (u - x) * (c - z) - (a - x) * (w - z);
      if (Math.abs(det) > 0.0001)
        triangles.push([
          x,
          y,
          z,
          u - x,
          v - y,
          w - z,
          a - x,
          b - y,
          c - z,
          det,
        ]);
    }
  }
  return (X, Z) => {
    let h = 0.28;
    for (const [x, y, z, ux, uy, uz, vx, vy, vz, det] of triangles) {
      const p = ((X - x) * vz - (Z - z) * vx) / det,
        q = (ux * (Z - z) - uz * (X - x)) / det;
      if (p >= -1e-6 && q >= -1e-6 && p + q <= 1.000001)
        h = Math.max(h, y + p * uy + q * vy);
    }
    return h;
  };
}
function path(d, name, coords, radius, surface, rail = false, pebbleFrom = null) {
  const points = [new T.Vector2(...coords[0])];
  let pebbleStart = Infinity;
  for (let i = 1; i < coords.length; i++) {
    if (i - 1 === pebbleFrom) pebbleStart = points.length - 1;
    const a = new T.Vector2(...coords[i - 1]),
      b = new T.Vector2(...coords[i]);
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / 2));
    for (let j = 1; j <= n; j++) points.push(a.clone().lerp(b, j / n));
  }
  const left = [],
    right = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      v = points[Math.min(i + 1, points.length - 1)]
        .clone()
        .sub(points[Math.max(0, i - 1)])
        .normalize();
    // The stone path climbs onto the adjoining house terrace. Ease the short
    // transition so the last section clears its paving without a raised lip.
    const approach = i > pebbleStart ? Math.min(1, p.distanceTo(points[pebbleStart]) / 3) : 0;
    for (const [strip, side] of [
      [left, -1],
      [right, 1],
    ]) {
      const x = p.x - side * v.y * radius,
        z = p.y + side * v.x * radius;
      const y = surface(x,z);
      strip.push([x, y + approach * Math.max(0,nanhuaCourtHeight + 0.025 - y), z]);
    }
    if (i) {
      const corners = [left[i - 1], right[i - 1], right[i], left[i]];
      if (i > pebbleStart) d.pavedQuad("南华园民居石子路", 0xbebbb0, corners, "pebble");
      else d.quad(name, rail ? 0xaa9b80 : 0xc9bda3, ...corners);
    }
  }
  if (rail)
    for (const edge of [left, right]) {
      edge.forEach(([x, y, z], i) => {
        d.rod("步桥栏柱", 0x898371, [x, y - 0.19, z], [x, y + 1, z], 0.07);
        if (i) {
          const [u, v, w] = edge[i - 1];
          d.rod("步桥扶手", 0x8e8674, [u, v + 1, w], [x, y + 1, z], 0.075);
        }
      });
    }
}
function levelTerrain(d, outer, ponds, stoneQuay) {
  const v = (ring) => ring.map(([x, z]) => new T.Vector2(x, z));
  const pts = [...outer, ...ponds.flat()].map(([x, z]) => d.frame(x, 0.96, z));
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(v(outer), ponds.map(v)))
    d.triangle("湿地林下地形", 0x95a37b, pts[a], pts[b], pts[c]);
  const toe = scaleRing(outer, 1.005);
  bank(d, "湿地边坡", 0x939d72, toe, 0.02, outer, 0.96);
  for (const [index, ring] of ponds.entries()) {
    const shelf = scaleRing(ring, 0.954), floor = scaleRing(ring, 0.88);
    const quay = index === stoneQuay?.pond ? stoneQuay : null;
    if (quay) {
      // At the house the pond ends vertically against stone, including the
      // inset at the side landing. The opposite bank retains its shallow shelf.
      for (let i = quay.firstVertex; i <= quay.lastVertex; i++)
        shelf[i] = floor[i] = ring[i];

    }
    bank(d, "植被缓岸", 0x8c9f72, ring, 0.96, shelf, 0.47, quay);
    bank(d, "浅水岸带", 0x82a79a, shelf, 0.47, floor, 0.36, quay);
    d.flat("独立湿地塘面", 0x80aba9, floor, 0.36);
  }
}

function onGardenPath(uv, walks) {
  return walks.some(walk => walk.slice(1).some((b,i) => {
    const a=walk[i], dx=b[0]-a[0], dy=b[1]-a[1];
    const t=T.MathUtils.clamp(((uv[0]-a[0])*dx+(uv[1]-a[1])*dy)/(dx*dx+dy*dy || 1),0,1);
    return Math.hypot(uv[0]-a[0]-dx*t,uv[1]-a[1]-dy*t)<3.5;
  }));
}

function lateAutumnTree(id, [u, v], grove, index) {
  const seed = grove + index;
  if (id === "zjg-west-lake-garden" && seed % 4 === 0) return true;
  if (id === "zjg-qizhen-shore") {
    // 2018 lake survey lists willow, dawn redwood and reeds. Their local
    // groupings follow existing traced groves and are illustrative.
    // https://doi.org/10.13344/j.microbiol.china.210037 (p. 4430)
    if ((grove === 1 || grove === 2 || grove === 5) && seed % 4 !== 0)
      return "dawnRedwood";
    if ((grove === 0 || grove === 8 || grove === 13) && seed % 3 !== 0)
      return "autumnWillow";
  }
  if (id === "zjg-nanhua-wetland" && u > 468 && u < 582 && v > 346 && v < 509
      && seed % 3 !== 0) {
    // 柳树临栏：学校南华园导览。水塘与民居之间的坝埂已有树冠点。
    // https://www.zju.edu.cn/2016/1209/c32810a1515506/pagem.htm
    return "autumnWillow";
  }
  return seed % 4 === 0 ? "deciduous" : false;
}

function reedClump(d, a, b, ground, seed) {
  for (let m = 0; m < 7; m++) {
    const t = 0.1 + m * 0.09;
    const x = a[0] * (1 - t) + b[0] * t, z = a[1] * (1 - t) + b[1] * t;
    const y = ground(x, z), h = 0.86 + 0.29 * Math.sin(seed + m);
    const lean = 0.16 + 0.14 * Math.sin(seed * 2 + m);
    d.quad("塘岸芦苇", m % 3 === 0 ? 0x939769 : 0xaaa176,
      [x - 0.08, y, z], [x + 0.08, y, z],
      [x + lean + 0.04, y + h, z + 0.11], [x + lean - 0.04, y + h * 0.77, z + 0.1]);
    if (m % 2 === 0)
      d.quad("暮秋浅褐芦穗", 0xc1b292,
        [x + lean, y + h * 0.83, z + 0.1], [x + lean + 0.14, y + h, z + 0.14],
        [x + lean + 0.22, y + h + 0.28, z + 0.18], [x + lean + 0.02, y + h + 0.12, z + 0.13]);
  }
}

export function buildLakeGarden(f, context) {
  const s = surveySites.get(f.id),
    wet = !!s.ponds;
  const xy = (p) => fromSurvey(s.frame, p);
  const d = new MeshDraft((x, y, z) => new T.Vector3(x, y, z)),
    canopy = new MeshDraft(d.frame);
  const group = new T.Group(),
    trees = new T.Group();
  group.name = f.name;
  group.userData = { id: f.id, kind: f.kind, source: f.source };
  trees.name = f.name + "树冠";
  trees.userData = { id: f.id, upperLayer: true };
  if (wet)
    levelTerrain(
      d,
      s.outline.map(xy),
      s.ponds.map((r) => r.map(xy)),
      s.stoneQuay,
    );

  for (const [i, r] of s.islands.entries()) {
    if (s.southLawn?.island === i) {
      westLakeLawn(d);
      continue;
    }
    const outside = r.map(xy),
      mid = scaleRing(outside, 0.82),
      top = scaleRing(outside, 0.57);
    const h =
      i === 0 && f.id === "zjg-qizhen-shore" ? 2.15 : 1.05 + (i % 3) * 0.48;
    bank(d, "湖畔缓坡脚", 0x98a285, outside, 0.21, mid, 0.56 * h);
    bank(d, "草坡土体", 0xa3af88, mid, 0.56 * h, top, h);
    d.flat("坡顶与林岛", 0xaab78c, top, h);
  }
  const ground = terrainHeight(d),
    tread = (x, z) => ground(x, z) + 0.073;
  for (const [index, r] of s.walks.entries()) {
    const pebbleFrom = index === s.houseApproach?.walk ? s.houseApproach.fromNode : null;
    path(d, "滨水园路", r.map(xy), wet ? 0.95 : 1.36, tread, false, pebbleFrom);
  }
  for (const r of s.spans || []) {
    const [a, b] = r.map(xy),
      length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    path(
      d,
      "入岛步桥",
      [a, b],
      1.36,
      (x, z) => {
        const t = T.MathUtils.clamp(
          ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) /
            (length * length),
          0,
          1,
        );
        return (
          (1 - t) * tread(...a) + t * tread(...b) + 1.15 * Math.sin(t * Math.PI)
        );
      },
      true,
    );
  }
  for (const [j, [cx, cz, rx, rz, n]] of s.groves.entries()) {
    const count = wet ? Math.ceil(n * 2.65) : n;
    for (let k = 0; k < count; k++) {
      const angle = k * 2.39996 + j,
        rad = Math.sqrt((k + 0.28) / count);
      const uv = [
          cx + rx * rad * Math.cos(angle),
          cz + rz * rad * Math.sin(angle),
        ],
        p = xy(uv);
      if (s.southLawn && inWestLakeLawn(...p)) continue;
      if (
        wet &&
        (s.ponds.some((r) => includes(uv, r)) || !includes(uv, s.outline))
      )
        continue;
      // Keep the two historic houses, the gallery and their forecourt clear.
      if (wet && uv[0] > 474 && uv[0] < 571 && uv[1] > 405 && uv[1] < 491)
        continue;
      if (wet && onGardenPath(uv,s.walks)) continue;
      const base = ground(...p);
      const tall = (wet ? 5.5 : 4.4) + (wet ? 4.2 : 2.8) * (0.5 + 0.5 * Math.sin(k * 5.13 + j));
      const form = lateAutumnTree(f.id, uv, j, k);
      drawTree(canopy, ...p, base, form === "dawnRedwood" ? tall * 1.22 : tall, form, k + j);
    }
  }
  if(s.southLawn) {
    westLakeLawnFlowers(d);
    westCreekBorders(d);
  }
  for(const [i,point] of (s.southLawn?.trees || []).entries()) {
    const [x,z]=xy(point);
    if(inWestLakeLawn(x,z))
      drawTree(canopy,x,z,lawnLevel(x,z),4.4+1.1*(i%3),i%3===0?"deciduous":false,47+i);
  }
  if (f.id === "zjg-qizhen-shore") {
    // Two short edges on the south island, away from its footbridge landings.
    const island = s.islands[0].map(xy);
    for (const k of [6, 15]) reedClump(d, island[k], island[k + 1], ground, k);
  }
  if (wet) {
    // Reeds follow the waterline. Bamboo occupies the planted bank by the houses.
    for (const [j, ring] of s.ponds.entries()) {
      const bank = ring.map(xy);
      for (let k = 0; k < bank.length; k += 3) {
        const quay = s.stoneQuay;
        if (j === quay?.pond && k >= quay.firstVertex && k < quay.lastVertex) continue;
        const a = bank[k],
          b = bank[(k + 1) % bank.length];
        reedClump(d, a, b, ground, j + k);
      }
    }
    for (const [u, v] of [
      [506, 394],
      [514, 502],
      [468, 490],
      [518, 522],
    ]) {
      const [cx, cz] = xy([u, v]);
      for (let k = 0; k < 20; k++) {
        const ang = k * 2.4,
          r = 3.1 * Math.sqrt(k / 20),
          x = cx + r * Math.cos(ang),
          z = cz + r * Math.sin(ang);
        const uv = toSurvey(s.frame,x,z);
        if (s.ponds.some(ring => includes(uv,ring)) || onGardenPath(uv,s.walks)) continue;
        const h = 3.8 + 1.55 * Math.sin(k),
          y = ground(x, z);
        canopy.rod(
          "南华园竹竿",
          0x82956a,
          [x, y, z],
          [x + 0.22, y + h, z - 0.1],
          0.083,
          5,
        );
        for (let j = 0; j < 3; j++) {
          const dir = ang + j * 2,
            dx = Math.cos(dir),
            dz = Math.sin(dir),
            base = y + h - j * 0.77;
          canopy.quad(
            "竹叶簇",
            j === 0 ? 0x729563 : 0x63865d,
            [x, base - 0.55, z],
            [x + dx * 0.7 - dz * 0.29, base + 0.08, z + dz * 0.7 + dx * 0.29],
            [x + dx * 1.55, base + 0.32, z + dz * 1.55],
            [x + dx * 0.64 + dz * 0.23, base + 0.2, z + dz * 0.64 - dx * 0.23],
          );
        }
      }
    }
  }
  d.finish(group, context, f);
  canopy.finish(trees, context, f);
  context.root.add(group, trees);
  context.detailBounds.set(f.id, new T.Box3().setFromObject(group));
  const p = xy(s.center),
    west = f.id === "zjg-west-lake-garden",
    lake = f.id === "zjg-qizhen-shore";
  context.entranceViews.set(f.id, {
    center: new T.Vector3(p[0], 1, p[1]),
    look: new T.Vector3(
      wet ? 0.58 : -0.94,
      1.16,
      wet ? 0.68 : 0.32,
    ).normalize(),
    width: wet ? 310 : west ? 585 : 740,
    minHeight: wet ? 216 : west ? 396 : 455,
    distance: 3900,
  });
}
