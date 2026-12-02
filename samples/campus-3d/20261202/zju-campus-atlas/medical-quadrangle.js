// Ground contacts measured on the university's oblique plate. Rise is in campus metres.
import * as T from "three";
import data from "./details/medical-quadrangle.json";
import { MeshDraft } from "./mesh-draft.js";
import { insideRing } from "./survey.js";
import shadows from "./details/medical-shadows.json";
import { drawTree } from "./planting.js";

const [left, top, scale] = data.frame;
const onMap = ([u, v]) => [left + scale * u, top - scale * v];
const identity = (x, y, z) => new T.Vector3(x, y, z);
const outline = (ring, world) =>
  ring.map((p) => {
    const v = world(onMap(p));
    return [v.x, v.z];
  });
export const medicalNote = (f) => data.buildings[f.id]?.note;
export function outsideMedicalCourt([x, y]) {
  const p = [(x - left) / scale, (top - y) / scale];
  return (
    !insideRing(p, data.quad) &&
    !insideRing(p, data.pool) &&
    !Object.values(data.buildings).some((b) =>
      b.parts.some((part) => insideRing(p, part.ring)),
    )
  );
}

// Fixed sun in world space. Bake discrete light bands into vertices so the
// downloadable model and the rotating offline browser use the same cel palette.
const sun = new T.Vector3(-400, 750, 200).normalize();
const warm = new T.Color(0xffedca),
  cool = new T.Color(0x98b6c6);
function celTone(color, normal) {
  const light = normal.dot(sun);
  const shade =
    light > 0.58 ? 1.0 : light > 0.12 ? 0.83 : light > -0.21 ? 0.61 : 0.43;
  return new T.Color(color)
    .multiply(light > 0.12 ? warm : cool)
    .multiplyScalar(shade)
    .getHex();
}
function castMask(group, rings, world, y, name) {
  if (!rings?.length) return;
  const positions = [];
  for (const poly of rings) {
    const loops = poly.map((r) => r.slice(0, -1).map((p) => world(p, y)));
    const flat = loops.flat();
    const xy = loops.map((loop) => loop.map((v) => new T.Vector2(v.x, v.z)));
    for (const tri of T.ShapeUtils.triangulateShape(xy[0], xy.slice(1))) {
      for (const i of tri) positions.push(...flat[i].toArray());
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: 0x48596b,
      transparent: true,
      opacity: 0.29,
      depthWrite: false,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  mesh.name = name;
  group.add(mesh);
}
function elevation(d, part, ring, edge, winding) {
  const { style, bottom: lo, top: hi, name } = part;
  const [x, z] = ring[edge],
    [x2, z2] = ring[(edge + 1) % ring.length];
  const width = Math.hypot(x2 - x, z2 - z);
  if (width < 0.01) return;
  const u = (x2 - x) / width,
    v = (z2 - z) / width;
  const point = (a, y, depth) => [
    x + u * a + winding * v * depth,
    y,
    z + v * a - winding * u * depth,
  ];
  const face = (label, color, a, b, y, h, depth) =>
    d.quad(
      label,
      color,
      point(a, y, depth),
      point(b, y, depth),
      point(b, h, depth),
      point(a, h, depth),
    );
  const framed = [
    "lab",
    "teaching",
    "tower",
    "pavilion",
    "link",
    "plant",
  ].includes(style);
  const wall =
    style === "copper"
      ? 0x936a55
      : style === "bridge"
        ? 0x9da7ab
        : style === "pavilion"
          ? 0x886955
          : style === "tower"
            ? 0xbcbec0
            : 0xd7d5d0;
  const normal = new T.Vector3(winding * v, 0, -winding * u);
  const shade = celTone(wall, normal);
  face(name + "外墙", shade, 0, width, lo, hi, 0);
  if (part.style === "copper" && part.name === "连廊中层步廊") {
    face("步廊下挂边梁", 0x895b4b, 0, width, hi - 0.48, hi, 0.08);
    face("步廊扶手", 0x576c69, 0, width, hi + 1, hi + 1.08, 0);
    for (let x = 0.15; x < width; x += 1.6)
      face("步廊栏杆", 0x677670, x, x + 0.055, hi, hi + 1, 0);
  }
  if (width > 2.5 && !part.blank.includes(edge)) {
    d.rod(
      "屋檐墨线",
      0x49515a,
      point(0, hi, 0.065),
      point(width, hi, 0.065),
      0.125,
      4,
    );
    if (hi - lo > 4)
      d.rod(
        "转角收边",
        0x626971,
        point(0, lo, 0.05),
        point(0, hi, 0.05),
        0.11,
        4,
      );
  }
  if (style === "lab" && lo < 1 && part.blank.includes(edge)) {
    // The cut through the street wing exposes its dark inner glass walls.
    const rooms = Math.max(2, Math.round(width / 2.8));
    face("门洞侧壁玻璃", 0x334854, 0.12, width - 0.12, 0.18, 19.02, 0.08);
    for (let i = 0; i < rooms; i++) {
      const at = (i * width) / rooms;
      face("门洞钢梃", 0x778895, at, at + 0.11, 0.18, 19.02, 0.15);
    }
    for (let y = 3.15; y < 19; y += 3.2)
      face("门洞玻璃横框", 0x6f7983, 0, width, y, y + 0.12, 0.14);
  }
  if (!framed || part.blank.includes(edge)) return;
  const tower = style === "tower",
    hall = style === "pavilion";
  const levels = Math.max(1, Math.round((hi - lo) / (hall ? 3.9 : 3.2)));
  const bays = Math.max(
    1,
    Math.round(width / (tower ? 2.55 : hall ? 2.8 : 4.4)),
  );
  const pitch = width / bays,
    storey = (hi - lo) / levels;
  for (let i = 0; i < bays; i++) {
    const a = pitch * (i + (tower ? 0.18 : 0.12)),
      b = pitch * (i + (tower ? 0.82 : 0.87));
    for (let j = 0; j < levels; j++) {
      const door =
        j === 0 &&
        lo === 0 &&
        edge === part.entrance &&
        i === Math.floor(bays / 2);
      const sill = lo + storey * (j + (door ? 0.025 : tower ? 0.16 : 0.23));
      const head = lo + storey * (j + 0.88);
      const reveal = tower ? 0.3 : 0.23;
      face(
        door ? "内凹玻璃门" : "成组深窗",
        celTone((i + j) % 4 === 1 ? 0x718d99 : 0x4e707e, normal),
        a,
        b,
        sill,
        head,
        0.035,
      );
      const mid = (a + b) / 2;
      face("深窗中梃", 0x98a3a8, mid - 0.035, mid + 0.035, sill, head, 0.08);
      if (style === "lab" && b - a > 2.2) {
        face(
          "实验室侧扇",
          celTone(0x8da4a6, normal),
          a + 0.1,
          mid - 0.3,
          sill + 0.13,
          head - 0.15,
          0.055,
        );
        face("通风上悬窗横框", 0xaeb4b2, a, b, head - 0.58, head - 0.5, 0.075);
      }
      if (j % 2 === 0 && (i % 3 !== 1 || tower))
        face(
          "玻璃上缘的天光",
          celTone(0xa4bec4, normal),
          a + 0.08,
          b - 0.08,
          head - 0.32,
          head - 0.1,
          0.073,
        );
      if (door) {
        face("入口门楣", 0x666661, a - 0.22, b + 0.22, head, head + 0.32, 0.41);
        face("门前石柱", shade, a - 0.17, a + 0.09, lo, head, 0.4);
        face("门前石柱", shade, b - 0.09, b + 0.17, lo, head, 0.4);
        d.quad(
          "门厅雨篷",
          0x9c8f80,
          point(a - 0.4, head + 0.3, 0),
          point(b + 0.4, head + 0.3, 0),
          point(b + 0.4, head + 0.18, 1.4),
          point(a - 0.4, head + 0.18, 1.4),
        );
      }
      d.quad(
        "窗洞侧壁",
        shade,
        point(a, sill, 0.04),
        point(a, head, 0.04),
        point(a, head, reveal),
        point(a, sill, reveal),
      );
      d.quad(
        "外挑窗台",
        0xa9aaab,
        point(a, sill, reveal),
        point(b, sill, reveal),
        point(b, sill, 0.04),
        point(a, sill, 0.04),
      );
    }
    if (tower && i % 2 === 0) {
      const edgeX = i * pitch + 0.1;
      face("综合楼通高竖肋", shade, edgeX, edgeX + 0.2, lo, hi, 0.37);
      d.quad(
        "竖肋侧壁",
        0x959da2,
        point(edgeX, lo, 0),
        point(edgeX, hi, 0),
        point(edgeX, hi, 0.37),
        point(edgeX, lo, 0.37),
      );
    }
  }
  if (style === "tower" && width > 15) {
    const seam = width * 0.35;
    face(
      "综合楼竖向玻璃缝",
      celTone(0x496f78, normal),
      seam,
      seam + 0.67,
      lo + 0.32,
      hi - 0.3,
      0.4,
    );
  }
  if (style === "lab" || tower) {
    for (let j = tower ? 4 : 2; j < levels; j += tower ? 4 : 2) {
      const y = lo + storey * j;
      d.quad(
        "层间折边",
        celTone(0xc0c4c3, normal),
        point(0, y, 0.04),
        point(width, y, 0.04),
        point(width, y, 0.36),
        point(0, y, 0.36),
      );
      face("层间挂板", celTone(0xadb3b2, normal), 0, width, y - 0.17, y, 0.36);
    }
  }
  face("女儿墙内缘", 0xb0b5b6, 0, width, hi, hi + 0.29, -0.18);
  d.quad(
    "屋面压边",
    0xe2e0da,
    point(0, hi + 0.29, -0.18),
    point(width, hi + 0.29, -0.18),
    point(width, hi + 0.29, 0.04),
    point(0, hi + 0.29, 0.04),
  );
  face("浅石檐带", 0xc7cbd0, 0, width, hi - 0.27, hi + 0.29, 0.05);
}
// The copper gallery continues through the tall opening and wraps around the silver roof.
function innerGallery(d, world) {
  const outer = outline(data.gallery.rim, world);
  const {
    center,
    radii: [a, b],
    tilt,
  } = data.oval;
  const c = Math.cos(tilt),
    s = Math.sin(tilt);
  const inner = outline(
    Array.from({ length: 48 }, (_, i) => {
      const t = (2 * Math.PI * i) / 48,
        u = (a + 3.1) * Math.cos(t),
        v = (b + 3.1) * Math.sin(t);
      return [center[0] + c * u - s * v, center[1] + s * u + c * v];
    }),
    world,
  );
  const loops = [outer, inner].map((r) => r.map((p) => new T.Vector2(...p)));
  const all = [...outer, ...inner];
  const at = ([x, z], y) => new T.Vector3(x, y, z);
  for (const tri of T.ShapeUtils.triangulateShape(loops[0], loops.slice(1))) {
    d.triangle("椭圆厅环廊顶面", 0xc5a597, ...tri.map((i) => at(all[i], 4.7)));
    d.triangle("环廊底面", 0x827978, ...tri.map((i) => at(all[i], 4.1)));
  }
  const link = outline(data.gallery.link, world);
  d.flat("穿楼平台接段", 0xb49483, link, 4.7);
  d.flat("穿楼平台底面", 0x827978, link, 4.1);
  for (const ring of [outer, inner, link]) {
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length];
      d.quad(
        "环廊铜色挂板",
        ring === inner ? 0x615b5c : 0x976e5b,
        [x, 4.1, z],
        [u, 4.1, v],
        [u, 4.7, v],
        [x, 4.7, z],
      );
      if (ring === inner) {
        d.rod("内环收边", 0x6c7573, [x, 4.75, z], [u, 4.75, v], 0.1, 5);
      } else if (ring === outer && i >= 2 && i <= 5) {
        d.rod("平台扶手", 0x586e6c, [x, 5.65, z], [u, 5.65, v], 0.09, 5);
        const count = Math.ceil(Math.hypot(u - x, v - z) / 1.9);
        for (let n = 0; n < count; n++) {
          const a = x + ((u - x) * n) / count,
            b = z + ((v - z) * n) / count;
          d.rod("平台栏杆竖件", 0x657a77, [a, 4.7, b], [a, 5.65, b], 0.055, 4);
        }
      }
    });
  }
  for (const p of data.gallery.piers) {
    const { x, z } = world(onMap(p));
    d.box(
      "架空平台支柱",
      0x6a6968,
      x - 0.2,
      x + 0.2,
      0.16,
      4.13,
      z - 0.2,
      z + 0.2,
    );
  }
}
function silverRoof(group, d, world, context, f) {
  const {
    center,
    radii: [a, b],
    tilt,
    height,
  } = data.oval;
  const c = Math.cos(tilt),
    s = Math.sin(tilt);
  function point(i, phi) {
    const t = (2 * Math.PI * i) / 36,
      u = a * Math.cos(t) * Math.cos(phi),
      v = b * Math.sin(t) * Math.cos(phi);
    return world(
      onMap([center[0] + c * u - s * v, center[1] + s * u + c * v]),
      2.9 + height * Math.sin(phi),
    ).toArray();
  }
  const pos = [],
    col = [],
    indices = [];
  const latitude = 32,
    longitude = 96;
  const center3 = world(onMap(center), 2.9);
  for (let j = 0; j <= latitude; j++) {
    const angle = (j * Math.PI) / (2 * latitude);
    for (let i = 0; i <= longitude; i++) {
      const p = point((36 * i) / longitude, angle),
        normal = new T.Vector3(...p).sub(center3);
      normal.y *= 1.5;
      const dot = normal.normalize().dot(sun);
      const color = new T.Color(0x677a88);
      color
        .lerp(new T.Color(0xa4b3c1), T.MathUtils.smoothstep(dot, -0.23, -0.1))
        .lerp(new T.Color(0xd5dce2), T.MathUtils.smoothstep(dot, 0.08, 0.2))
        .lerp(new T.Color(0xf4f5ef), T.MathUtils.smoothstep(dot, 0.48, 0.63));
      pos.push(...p);
      col.push(color.r, color.g, color.b);
      if (j < latitude && i < longitude) {
        const v = j * (longitude + 1) + i;
        indices.push(
          v,
          v + 1,
          v + longitude + 1,
          v + 1,
          v + longitude + 2,
          v + longitude + 1,
        );
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  geometry.setIndex(indices);
  const shell = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  shell.name = "内院银色椭圆屋盖";
  shell.userData = { id: f.id, kind: f.kind, name: f.name };
  group.add(shell);
  context.pickables.push(shell);
  for (let i = 0; i < 36; i++) {
    const p = point(i, 0),
      q = point(i + 1, 0);
    d.quad(
      "椭圆屋盖暗色基座",
      0x535d61,
      [p[0], 0.2, p[2]],
      [q[0], 0.2, q[2]],
      q,
      p,
    );
    d.rod("椭圆裙边金属环", 0x829096, p, q, 0.13, 5);
  }
}

export function buildMedical(f, group, context, world) {
  const record = data.buildings[f.id];
  if (!record) return false;
  const d = new MeshDraft(identity);
  for (const part of record.parts) {
    const ring = outline(part.ring, world);
    const color =
      part.style === "copper"
        ? 0xb49483
        : part.style === "pavilion"
          ? 0xc5c6ce
          : 0xd7d9dd;
    d.flat(
      part.name + "屋面",
      part.style === "copper"
        ? color
        : new T.Color(color).lerp(new T.Color(0xb9c7d2), 0.23).getHex(),
      ring,
      part.top,
    );
    castMask(
      group,
      shadows[part.name],
      world,
      part.top + 0.03,
      "上层在" + part.name + "的投影",
    );
    if (part.bottom) d.flat(part.name + "下缘", 0x858588, ring, part.bottom);
    const winding = Math.sign(
      T.ShapeUtils.area(ring.map(([x, z]) => new T.Vector2(x, z))),
    );
    ring.forEach((_, i) => elevation(d, part, ring, i, winding));
  }
  if (f.id === "1316") {
    innerGallery(d, world);
    silverRoof(group, d, world, context, f);
    castMask(group, shadows.ground, world, 0.57, "医学院组团地面投影");
  }
  const porch =
    f.id === "1316"
      ? data.porchPiers.slice(0, 2)
      : f.id === "910"
        ? data.porchPiers.slice(2)
        : [];
  for (const p of porch) {
    const { x, z } = world(onMap(p));
    d.box(
      "门廊支柱",
      0x797775,
      x - 0.21,
      x + 0.21,
      0.18,
      f.id === "910" ? 2.85 : 4.16,
      z - 0.21,
      z + 0.21,
    );
  }
  if (f.id === "1315") {
    for (const p of data.columns) {
      const { x, z } = world(onMap(p));
      d.box(
        "连廊通高钢柱",
        0x697479,
        x - 0.23,
        x + 0.23,
        0.2,
        12.95,
        z - 0.23,
        z + 0.23,
      );
    }
  }
  d.finish(group, context, f);
  group.userData.source = "浙江大学紫金港校园地图与校图楼宇照片";
  return true;
}

export function medicalGarden(context, world, owner) {
  const layer = new T.Group(),
    d = new MeshDraft(identity);
  layer.name = "医学院楼间广场与水院";
  d.paved("医学院内院铺地", 0xafb3ad, outline(data.quad, world), 0.17);
  d.paved("椭圆厅外暖色铺面", 0xc1a79b, outline(data.courtPaving, world), 0.205);
  d.flat("科研辅楼临水池", 0x709da7, outline(data.pool, world), 0.215);
  // Lay a few transverse joints into the paved entry platform; keep the path above them.
  const joint = (a, b, color, r = 0.085) =>
    d.rod(
      "广场石材分缝",
      color,
      world(onMap(a), 0.211).toArray(),
      world(onMap(b), 0.211).toArray(),
      r,
      4,
    );
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    joint([435 + 55 * t, 451 - 61 * t], [456 + 55 * t, 460 - 61 * t], 0x9f9c8d);
  }
  const shore = outline(data.pool, world);
  for (let i = 0; i < shore.length; i++) {
    const a = shore[i],
      b = shore[(i + 1) % shore.length];
    d.rod(
      "水池压顶石",
      0xb9b3a1,
      [a[0], 0.3, a[1]],
      [b[0], 0.3, b[1]],
      0.21,
      4,
    );
  }
  // Submerged edge follows the same pool polygon; let the open water take a cooler colour.
  const poolCenter = shore.reduce(
    ([x, z], [a, b]) => [x + a / shore.length, z + b / shore.length],
    [0, 0],
  );
  d.flat(
    "水池深水色带",
    0x76a8b1,
    shore.map(([x, z]) => [
      x * 0.935 + poolCenter[0] * 0.065,
      z * 0.935 + poolCenter[1] * 0.065,
    ]),
    0.219,
  );
  for (const [index, bed] of data.beds.entries()) {
    const ring = outline(bed, world);
    d.flat("庭院种植池", 0xa1ad88, ring, 0.29);
    const center = ring.reduce(
      ([x, z], [u, v]) => [x + u / ring.length, z + v / ring.length],
      [0, 0],
    );
    const h = [3.4, 2.8, 4.9, 6.2, 7.1][index];
    for (let j = 0; j < ring.length; j++) {
      const [a, b] = ring[j],
        [c, e] = ring[(j + 1) % ring.length];
      d.quad(
        "内院植床石缘",
        0xbcb8a2,
        [a, 0.2, b],
        [c, 0.2, e],
        [c, 0.48, e],
        [a, 0.48, b],
      );
      const count = 1 + Math.floor(Math.hypot(c - a, e - b) / 7);
      for (let k = 0; k < count; k++) {
        const t = (k + 0.3) / count,
          x = 0.67 * (a + (c - a) * t) + 0.33 * center[0],
          z = 0.67 * (b + (e - b) * t) + 0.33 * center[1];
        const height = h * (0.89 + 0.1 * Math.cos(k + j));
        const r = height * 0.42;
        const shadow = Array.from({ length: 10 }, (_, n) => [
          x + r * 0.45 + r * Math.cos(n * 0.62832),
          z - r * 0.24 + r * Math.sin(n * 0.62832),
        ]);
        d.flat("树下背光草地", 0x758e74, shadow, 0.3);
        drawTree(d, x, z, 0.31, height, false, j * 4 + k);
      }
    }
  }
  for (const [i, p] of data.frontTrees.entries()) {
    const { x, z } = world(onMap(p));
    drawTree(d, x, z, 0.18, 4.2 + (i % 3) * 0.4, false, i);
  }
  d.finish(layer, context, owner);
  return layer;
}
