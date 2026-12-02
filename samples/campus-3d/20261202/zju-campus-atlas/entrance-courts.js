// Local metres on north-up reference frames. Paving and steps have their own ground
// records, so the independent ground export keeps the outdoor approach to each door.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { fromSurvey, toSurvey } from "./survey.js";
import { basicForecourtPaving, buildBasicGardenTiles, buildBasicGardenTrees, inBasicNorthGarden } from "./basic-library-garden.js";
import basicGarden from "./details/basic-library-garden.json";

const library = { frame: "basic-library", origin: [262, 388] },
  swim = { frame: "swimming", origin: [279, 340] };
const paving = 0xaeb4b1,
  granite = 0xc5beb0,
  tread = 0xd8d4c8,
  leaf = 0x91a77d,
  white = 0xe2ded2,
  bronze = 0x817a69,
  glass = 0x526e71;
function frameOf(site) {
  const [x, z] = fromSurvey(site.frame, site.origin);
  return (u, y, v) => new T.Vector3(x + u, y, z + v);
}
const rectangle = (x, z, w, l) => [
  [x, z],
  [x + w, z],
  [x + w, z + l],
  [x, z + l],
];
const oval = (x, z, rx, rz, n = 32) =>
  Array.from({ length: n }, (_, i) => [
    x + rx * Math.cos((i * 2 * Math.PI) / n),
    z + rz * Math.sin((i * 2 * Math.PI) / n),
  ]);
function edging(d, name, col, ring, lo, hi) {
  ring.forEach(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    d.quad(name, col, [x, lo, z], [u, lo, v], [u, hi, v], [x, hi, z]);
  });
}
function bed(d, ring, col = leaf) {
  d.flat("抬高植床", col, ring, 0.64);
  edging(d, "花池石侧缘", 0xb0aa99, ring, 0.32, 0.64);
}
function entranceDoors(d, x, z, count, h, base) {
  const bay = 2.15;
  for (let i = 0; i < count; i++) {
    const u = x + i * bay;
    d.box(
      "入口双扇玻璃门",
      0x40585a,
      u,
      u + bay - 0.09,
      base,
      base + h,
      z,
      z + 0.14,
    );
    for (const dx of [0, bay / 2, bay - 0.09])
      d.box(
        "门扇金属边框",
        0xa6aea5,
        u + dx - 0.035,
        u + dx + 0.035,
        base,
        base + h,
        z - 0.07,
        z + 0.18,
      );
    d.box(
      "入口门楣",
      white,
      u,
      u + bay,
      base + h,
      base + h + 0.26,
      z - 0.19,
      z + 0.25,
    );
    for (const dx of [0.84, 1.31])
      d.rod(
        "门把手",
        0xd2c8af,
        [u + dx, base + 1.0, z - 0.11],
        [u + dx, base + 1.53, z - 0.11],
        0.035,
      );
  }
}
// 浙大校图实体 830 侧照与学校 2022-06-20 门前台阶照片
// https://map.zju.edu.cn/upload/entity/thumb/141_20160923155129%28DN-XB%29.jpg
// https://imagepphcloud.thepaper.cn/pph/image/201/662/552.jpg
// https://imagepphcloud.thepaper.cn/pph/image/201/662/554.jpg
// Projection and storey heights are visual estimates on the existing surveyed footprint.
function readingWall(d, a, b, porchSide) {
  const porch = porchSide !== 0;
  const along = new T.Vector2(b[0] - a[0], b[1] - a[1]);
  const len = along.length();
  along.normalize();
  const p = (t, y, out = 0) => [a[0] + along.x * t + along.y * out, y, a[1] + along.y * t - along.x * out];
  const face = (name, color, lo, hi, left, right, out) =>
    d.quad(name, color, p(left, lo, out), p(right, lo, out), p(right, hi, out), p(left, hi, out));
  face("阅览楼幕墙玻璃", porch ? 0x4e6464 : 0x667984, 0.34, 19, 0, len, 0);
  function ledge(name, y, height, depth, color) {
    const start = porchSide === 2 ? depth : 0;
    const end = porchSide === 1 ? len - depth : len;
    face(name + "前缘", color, y, y + height, start, end, depth);
    d.quad(
      name + "上口",
      0xd1c6b1,
      p(0, y + height),
      p(len, y + height),
      p(end, y + height, depth),
      p(start, y + height, depth),
    );
    d.quad(name + "底面", 0x928978, p(0, y), p(len, y), p(end, y, depth), p(start, y, depth));
    const outerEnd = porchSide === 1 ? 0 : len;
    d.quad(name + "端面", color, p(outerEnd, y), p(outerEnd, y, depth),
      p(outerEnd, y + height, depth), p(outerEnd, y + height));
  }
  if (porch) {
    // The stacked horizontal stone members return into both walls of the recessed corner.
    ledge("门廊内侧二层外挑梁", 6.22, 0.65, 0.85, 0xbab09b);
    ledge("门廊内侧三层外挑梁", 10.24, 0.7, 0.72, 0xbab09b);
    ledge("门廊内侧上部横梁", 15.02, 0.72, 0.45, 0xb5aa96);
    // Warm spandrels between the recessed bands are visible through the outer colonnade.
    for (const sill of [3.4, 6.87, 10.94]) {
      face("内廊窗下暖灰石板", 0x9f9788, sill, sill + 0.98, 0, len, 0.1);
      face("内廊窗台暗口", 0x605e54, sill + 0.98, sill + 1.05, 0, len, 0.15);
    }
    for (const y of [16.6, 16.94, 17.28, 17.62])
      face("内廊高窗横百叶", 0x768281, y, y + 0.11, 0, len, 0.16);
  }
  const bays = Math.max(1, Math.round(len / (porch ? 6.6 : 7.4)));
  for (let i = 0; i < bays; i++) {
    const mid = ((i + 0.5) * len) / bays;
    face("幕墙窗格细梃", 0x434e50, 0.34, 19, mid - 0.05, mid + 0.05, 0.055);
    const start = (i * len) / bays,
      right = Math.min(len, start + (porch ? 0.7 : 0.61));
    const depth = porch ? 0.58 : 0.38;
    face("阅览楼窗间石柱", 0xbfb6a4, 0.34, 19, start, right, depth);
    for (const end of [start, right])
      d.quad("石柱侧面", 0x9f998c, p(end, 0.34), p(end, 19), p(end, 19, depth), p(end, 0.34, depth));
  }
  for (const y of [2.2, 5.1, 8.05, 11.25, 14.25, 17.4]) {
    face("幕墙深色横框", 0x39464a, y, y + 0.16, 0, len, 0.09);
    if (!porch)
      for (const dy of [0.3, 0.54, 0.78])
        face("窗上金属遮阳条", 0x85949a, y + dy, y + dy + 0.07, 0, len, 0.12);
  }
}
function libraryEaves(d) {
  // Outer and inner edges meet in a mitred corner. The soffit rises towards the thin lip.
  const courses = [
    [
      [0, -2.35],
      [96.35, -2.35],
      [96.35, 70],
    ],
    [
      [0, -1.9],
      [95.9, -1.9],
      [95.9, 70],
    ],
    [
      [0, 0.85],
      [93.15, 0.85],
      [93.15, 70],
    ],
  ];
  const at = ([x, z], y) => [x, y, z];
  for (let i = 0; i < 2; i++) {
    const strip = (name, col, from, y0, to, y1) =>
      d.quad(name, col, at(from[i], y0), at(from[i + 1], y0), at(to[i + 1], y1), at(to[i], y1));
    const [lip, fold, back] = courses;
    strip("转角挑檐金属面", 0xa29e92, lip, 19.73, back, 19.73);
    strip("转角挑檐滴水边", 0x797b75, lip, 19.55, lip, 19.73);
    strip("挑檐外缘折边", 0xb5b0a3, lip, 19.55, fold, 19.38);
    strip("柱列外悬挑檐底", 0xb3ac9b, fold, 19.38, back, 19.06);
    strip("挑檐内侧封板", 0x938d80, back, 19.06, back, 19.73);
    const end = i === 0 ? 0 : 2;
    d.quad(
      "挑檐端部封板",
      0xb3ac9b,
      at(lip[end], 19.73),
      at(back[end], 19.73),
      at(back[end], 19.06),
      at(fold[end], 19.38),
    );
    d.triangle("挑檐端部封板", 0xb3ac9b, d.frame(...at(lip[end], 19.73)),
      d.frame(...at(fold[end], 19.38)), d.frame(...at(lip[end], 19.55)));
  }
}
function libraryVestibule(d) {
  // Recessed doors sit behind the faceted tinted screen. Narrow gaps at the ends
  // of the screen preserve the lateral approaches visible from the steps.
  const front = [
    [62, 33],
    [66, 28.8],
    [83.8, 28.8],
    [88, 33],
  ];
  const head = [
    [60.9, 32.5],
    [65.25, 26.8],
    [84.65, 26.8],
    [89.15, 32.5],
  ];
  const coords = [];
  const sample = (ring, i, t, y) => [
    ring[i][0] + t * (ring[i + 1][0] - ring[i][0]),
    y,
    ring[i][1] + t * (ring[i + 1][1] - ring[i][1]),
  ];
  for (let i = 0; i < 3; i++) {
    const bays = i === 1 ? 8 : 3;
    for (let j = 0; j < bays; j++) {
      const left = j / bays,
        right = (j + 1) / bays;
      const a = sample(front, i, left, 2.04),
        b = sample(front, i, right, 2.04);
      const c = sample(head, i, right, 6.78),
        e = sample(head, i, left, 6.78);
      for (const corner of [a, b, c, a, c, e]) coords.push(...d.frame(...corner).toArray());
      d.rod("门厅玻璃接缝", 0x788f8c, a, e, 0.035);
      d.rod("斜面玻璃顶夹", 0x9faea5, e, c, 0.06);
      if (j % 2 === 0) d.rod("门厅内侧斜撑", 0x536b68, a, c, 0.08);
    }
  }
  d.rod("门厅玻璃端框", 0x788f8c, [front[3][0], 2.04, front[3][1]], [head[3][0], 6.78, head[3][1]], 0.06);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
  return geometry;
}
function basicBuilding(d) {
  const wing = [
    [0, 0],
    [55, 0],
    [55, 41],
    [94, 41],
    [94, 70],
    [30, 70],
    [30, 49],
    [10, 49],
    [0, 42],
  ];
  d.flat("基础馆阅览楼屋面", 0xafaa98, wing, 19.25);
  edging(d, "屋顶压边", 0xd0cabc, wing, 19, 19.28);
  wing.forEach((p, i) => readingWall(d, p, wing[(i + 1) % wing.length], i === 1 || i === 2 ? i : 0));
  // 北向航片上，西翼矩形屋面与东侧柱廊采光顶之间有清晰分界。
  d.box("西翼内收屋面", 0xa39e8e, 10, 54.5, 19.25, 19.75, 11.1, 27.3);
  libraryEaves(d);
  d.flat("门厅平台", 0xd4cbba, rectangle(54, -0.6, 40.6, 42.2), 1.96);
  d.box("内退玻璃门厅", 0x677873, 58, 92, 1.96, 5.9, 34.55, 41.1);
  entranceDoors(d, 65.5, 34.27, 9, 3.25, 1.96);
  // Perimeter beams and slender columns frame the open corner up to the glass canopy.
  function stonePier(x, z) {
    d.box("通高石柱", 0xc7bba7, x - 0.58, x + 0.58, 1.95, 18.91, z - 0.58, z + 0.58);
    // Recessed cladding joints are visible on both faces from the stair.
    for (let y = 3.65; y < 18.6; y += 1.73) {
      for (const face of [-0.586, 0.586]) {
        d.quad(
          "石柱板缝",
          0x948e82,
          [x - 0.58, y, z + face],
          [x + 0.58, y, z + face],
          [x + 0.58, y + 0.06, z + face],
          [x - 0.58, y + 0.06, z + face],
        );
        d.quad(
          "石柱板缝",
          0x948e82,
          [x + face, y, z - 0.58],
          [x + face, y, z + 0.58],
          [x + face, y + 0.06, z + 0.58],
          [x + face, y + 0.06, z - 0.58],
        );
      }
    }
    d.box("檐下柱头金属连接", 0x8a918a, x - 0.38, x + 0.38, 18.91, 19.32, z - 0.38, z + 0.38);
  }
  for (const x of [55, 61.5, 68, 74.5, 81, 87.5, 94]) stonePier(x, 0);
  for (const z of [6.8, 13.6, 20.4, 27.2, 34, 40.8]) stonePier(94, z);
  d.box("柱廊临街檐梁", 0xb3a994, 54.1, 95.5, 18.25, 19.55, -1.45, -0.5);
  d.box("柱廊临街檐梁", 0xb3a994, 94.55, 95.5, 18.25, 19.55, -1.4, 41.9);
  for (let x = 55; x <= 94; x += 6.5) {
    d.box("玻璃顶桁架连续下弦", 0xb2b9aa, x - 0.13, x + 0.13, 17.62, 17.84, -0.6, 41.25);
    for (let z = 0; z <= 40.9; z += 6.8)
      d.box("桁架端部竖腹杆", 0xc1c8ba, x - 0.085, x + 0.085, 17.75, 18.97, z - 0.1, z + 0.1);
  }
  // Thin glass and an open structural grid let the steps and doors read from outside.
  const roof = new T.BufferGeometry().setFromPoints([
    d.frame(54.7, 19.13, -0.55),
    d.frame(94.85, 19.13, -0.55),
    d.frame(94.85, 19.13, 41.25),
    d.frame(54.7, 19.13, 41.25),
  ]);
  roof.setIndex([0, 1, 2, 0, 2, 3]);
  for (let x = 55; x <= 94; x += 3.25) {
    d.box("采光顶纵向桁梁", 0xcbd5c9, x - 0.09, x + 0.09, 18.68, 19.1, -0.7, 41.3);
    if ((x - 55) % 6.5 === 0)
      for (let z = 0; z <= 34; z += 6.8)
        d.rod("玻璃顶下斜撑", 0xc8d2c8, [x, 17.75, z], [x, 18.8, z + 6.8], 0.085);
  }
  for (let i = 0; i <= 12; i++) {
    const z = i * 3.4;
    d.box("采光顶横向分格", 0xd4d9cd, 54.7, 94.9, 19.02, 19.19, z - 0.065, z + 0.065);
  }
  return { roof, vestibule: libraryVestibule(d) };
}
function basicCourt(d) {
  basicForecourtPaving(d);
  // Two flights meet around the open corner; each tread has an exposed riser.
  for (let i = 0; i < 10; i++) {
    const out = (10 - i) * 0.52,
      h = 0.32 + (i + 1) * 0.164;
    const ring = [
      [54.8, -out],
      [94 + out, -out],
      [94 + out, 41],
      [94, 41],
      [94, 0],
      [54.8, 0],
    ];
    d.flat("图书馆门前大台阶踏面", i % 2 ? tread : 0xd1cabb, ring, h);
    edging(d, "大台阶踢面", 0xa8a395, ring, 0.32 + i * 0.164, h);
  }
  for (const [x, z] of [
    [57, -5.1],
    [90, -5.1],
  ]) {
    d.rod("大台阶边扶手", bronze, [x, 0.92, z], [x, 2.75, -0.28], 0.055);
    d.rod("扶手端柱", bronze, [x, 0.46, z], [x, 0.92, z], 0.055);
    d.rod("扶手端柱", bronze, [x, 1.93, -0.28], [x, 2.75, -0.28], 0.055);
  }
}
// Rounded forecourt and roof edges are traced separately; the southern concavity admits the entrance.
const poolPixel = ([x, z]) => [(x - 279) * 0.28, (z - 340) * 0.28];
function curve(start, segments) {
  const shape = new T.CurvePath();
  let prev = new T.Vector2(...poolPixel(start));
  for (const [a, b, end] of segments) {
    const q = new T.Vector2(...poolPixel(end));
    shape.add(
      new T.CubicBezierCurve(
        prev,
        new T.Vector2(...poolPixel(a)),
        new T.Vector2(...poolPixel(b)),
        q,
      ),
    );
    prev = q;
  }
  return shape.getPoints(15).map((v) => [v.x, v.y]);
}
function poolRim() {
  const start = [294, 610];
  return curve(start, [
    [
      [292, 552],
      [329, 490],
      [378, 440],
    ],
    [
      [421, 385],
      [491, 337],
      [547, 337],
    ],
    [
      [624, 334],
      [696, 400],
      [701, 481],
    ],
    [
      [706, 550],
      [675, 583],
      [617, 588],
    ],
    [
      [573, 591],
      [545, 567],
      [489, 597],
    ],
    [
      [453, 614],
      [437, 666],
      [387, 678],
    ],
    [[329, 694], [292, 656], start],
  ]).slice(0, -1);
}
function tileArea(d, ring, base, dx, dz) {
  const [x, z] = poolPixel(base),
    ux = Math.cos(-0.71),
    uz = Math.sin(-0.71);
  const p = (a, b) => [x + a * ux - b * uz, z + a * uz + b * ux];
  const polygon = ring.map(([u, v]) => new T.Vector2(u, v));
  const inside = ([a, b]) =>
    polygon.reduce((hit, q, i) => {
      const p = polygon[(i + 1) % polygon.length];
      return p.y > b !== q.y > b &&
        a < ((q.x - p.x) * (b - p.y)) / (q.y - p.y) + p.x
        ? !hit
        : hit;
    }, false);
  for (let u = 0; u < dx - 1; u += 3)
    for (let v = 0; v < dz - 1; v += 2.2) {
      const corners = [
        p(u, v),
        p(u + 2.87, v),
        p(u + 2.87, v + 2.07),
        p(u, v + 2.07),
      ];
      if (corners.every(inside))
        d.flat("屋顶深色板阵列", 0x748581, corners, 12.1);
    }
}
function swimmingBuilding(d) {
  const ring = poolRim();
  d.flat("游泳馆双弧屋盖", 0xd9dbd4, ring, 12.04);
  edging(d, "泳馆薄檐", 0xbec3bc, ring, 11.55, 12.04);
  const inner = ring.map(([x, z]) => [
    56 + (x - 56) * 0.974,
    44 + (z - 44) * 0.974,
  ]);
  // Open the lower facade on the concave side. Each door sits behind the face,
  // with exposed jambs, threshold and lintel tying it into the curved landing.
  for (let i = 0; i < ring.length; i++) {
    const a = inner[i],
      b = inner[(i + 1) % inner.length],
      [x, z] = ring[i];
    const outerA=ring[i], outerB=ring[(i+1)%ring.length];
    d.quad("双弧檐下回折底板",0xb7beb1,[outerA[0],11.55,outerA[1]],[outerB[0],11.55,outerB[1]],[b[0],11.55,b[1]],[a[0],11.55,a[1]]);
    const entry = a[0] > 61 && a[0] < 79 && a[1] > 57;
    const face = (name, col, lo, hi, offset = 0) =>
      d.quad(
        name,
        col,
        [a[0], lo, a[1] + offset],
        [b[0], lo, b[1] + offset],
        [b[0], hi, b[1] + offset],
        [a[0], hi, a[1] + offset],
      );
    face("弧形门厅玻璃", glass, entry ? 4.95 : 0.42, 11.55);
    d.rod("环向遮阳竖片", 0xb1b9b0, [x, entry ? 5 : 3, z], [x, 11.65, z], 0.17);
    if (!entry) continue;
    face("泳馆入口双扇门", 0x39565b, 1.51, 4.61, -0.92);
    face("泳馆入口水平门楣", 0xc8c1ab, 4.62, 4.97);
    const posts = [
      [a[0], a[1]],
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    ];
    for (const [u, v] of posts)
      d.rod(
        "泳馆玻璃门立框",
        white,
        [u, 1.51, v - 0.82],
        [u, 4.67, v - 0.82],
        0.065,
      );
    const [u, v] = posts[1];
    d.rod(
      "泳馆门把手",
      bronze,
      [u + 0.2, 2.43, v - 0.7],
      [u + 0.2, 3.05, v - 0.7],
      0.05,
    );
    d.quad(
      "泳馆入口门槛",
      granite,
      [a[0], 1.51, a[1] - 0.98],
      [b[0], 1.51, b[1] - 0.98],
      [b[0], 1.51, b[1] + 1.5],
      [a[0], 1.51, a[1] + 1.5],
    );
  }
  tileArea(d, ring, [339, 503], 66, 15);
  tileArea(d, ring, [485, 553], 55, 15);
  const terrace = curve(
    [481, 608],
    [
      [
        [519, 578],
        [587, 582],
        [623, 597],
      ],
      [
        [653, 612],
        [681, 559],
        [697, 532],
      ],
    ],
  );
  const edge = curve(
    [488, 621],
    [
      [
        [525, 595],
        [581, 597],
        [629, 638],
      ],
      [
        [665, 624],
        [692, 583],
        [701, 540],
      ],
    ],
  );
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1],
      b = edge[i],
      c = terrace[i],
      e = terrace[i - 1];
    d.quad(
      "门厅外弧形挑台",
      0xd4d0c4,
      [a[0], 4.45, a[1]],
      [b[0], 4.45, b[1]],
      [c[0], 4.45, c[1]],
      [e[0], 4.45, e[1]],
    );
    d.quad(
      "挑台檐带",
      white,
      [a[0], 4.0, a[1]],
      [b[0], 4.0, b[1]],
      [b[0], 4.45, b[1]],
      [a[0], 4.45, a[1]],
    );
    d.rod("挑台栏杆", 0x929e96, [a[0], 5.45, a[1]], [b[0], 5.45, b[1]], 0.07);
    if (i % 2 === 0)
      d.rod("挑台立柱", 0xb4b7a8, [b[0], 0.42, b[1]], [b[0], 5.45, b[1]], 0.16);
  }
}
function swimCourt(d) {
  const traced = (pts) => pts.map(poolPixel);
  const plaza = traced([
    [215, 702],
    [252, 673],
    [315, 704],
    [373, 703],
    [441, 669],
    [478, 604],
    [513, 580],
    [570, 576],
    [627, 592],
    [673, 558],
    [715, 536],
    [724, 675],
    [677, 710],
    [615, 726],
    [576, 751],
    [488, 752],
    [445, 747],
    [406, 763],
    [280, 775],
    [221, 764],
  ]);
  d.paved("泳馆入口集散铺地", paving, plaza, 0.33);
  const [roundX, roundZ] = poolPixel([542, 770]);
  d.paved(
    "泳馆前圆形集散区",
    paving,
    oval(roundX, roundZ, 25.1, 23.4, 72),
    0.345,
  );
  const upper = curve(
    [414, 683],
    [
      [
        [449, 666],
        [457, 621],
        [483, 606],
      ],
      [
        [519, 578],
        [578, 575],
        [618, 603],
      ],
      [
        [661, 614],
        [687, 565],
        [704, 544],
      ],
    ],
  );
  const lower = curve(
    [422, 701],
    [
      [
        [467, 681],
        [468, 637],
        [495, 624],
      ],
      [
        [531, 591],
        [574, 597],
        [617, 627],
      ],
      [
        [671, 643],
        [699, 585],
        [711, 551],
      ],
    ],
  );
  for (let i = 1; i < upper.length; i++) {
    const v = (j, t, y) => [
      upper[j][0] * (1 - t) + lower[j][0] * t,
      y,
      upper[j][1] * (1 - t) + lower[j][1] * t,
    ];
    for (let step = 0; step < 7; step++) {
      const t = step / 7,
        b = (step + 1) / 7,
        h = 1.51 - step * 0.168;
      d.quad(
        "泳馆弧阶踏面",
        step % 2 ? granite : tread,
        v(i - 1, t, h),
        v(i, t, h),
        v(i, b, h),
        v(i - 1, b, h),
      );
      d.quad(
        "泳馆弧阶踢面",
        0xa5a296,
        v(i - 1, b, h - 0.168),
        v(i, b, h - 0.168),
        v(i, b, h),
        v(i - 1, b, h),
      );
    }
  }
  const landing = traced([
    [475, 597],
    [511, 567],
    [559, 562],
    [604, 575],
    [638, 586],
    [669, 564],
    [702, 520],
  ]);
  d.flat("泳馆入口平台", 0xc8c3b4, upper.concat(landing.reverse()), 1.5);
  const [x, z] = poolPixel([542, 770]);
  d.flat("圆形铺装外环", 0xbab4a0, oval(x, z, 8, 8), 0.36);
  d.flat("广场中央圆形花池石圈", white, oval(x, z, 4.55, 4.55), 0.61);
  d.flat("圆形花池植被", 0x8fa775, oval(x, z, 4.15, 4.15), 0.66);
  bed(
    d,
    traced([
      [222, 676],
      [268, 643],
      [296, 681],
      [357, 702],
      [360, 730],
      [301, 733],
      [254, 715],
    ]),
  );
  bed(
    d,
    traced([
      [635, 707],
      [676, 654],
      [705, 600],
      [713, 587],
      [713, 653],
      [695, 690],
      [660, 721],
    ]),
  );
  for (const r of [9.1, 12.8, 16.3]) {
    const ring = oval(x, z, r, r, 60);
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = ring[i],
        [u, v] = ring[(i + 1) % ring.length];
      d.rod("广场同心石带", 0xc2b5a3, [a, 0.369, b], [u, 0.369, v], 0.085, 4);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      r = 3.0;
    d.flat(
      "圆池内低植栽",
      i % 2 ? 0x839768 : 0x9da970,
      oval(x + r * Math.cos(a), z + r * Math.sin(a), 0.83, 0.66, 10),
      0.79,
    );
  }
  // The aerial shows a marked parking aisle northeast of the entrance loop.
  const lot = traced([
    [718, 174],
    [987, 123],
    [993, 148],
    [724, 202],
  ]);
  d.paved("泳馆北侧停车铺地", 0x909896, lot, 0.31, "asphalt");
  for (let i = 0; i <= 20; i++) {
    const t = i / 20,
      u = 723 + 263 * t,
      v = 177 - 50 * t;
    const a = poolPixel([u, v]),
      b = poolPixel([u + 4, v + 18]);
    d.rod(
      "停车位分隔线",
      0xe8e1ce,
      [a[0], 0.34, a[1]],
      [b[0], 0.34, b[1]],
      0.08,
      4,
    );
  }
  // Western pedestrian link from the entrance round to the north side of the site.
  const walk = curve(
    [270, 729],
    [
      [
        [225, 681],
        [217, 616],
        [256, 552],
      ],
      [
        [307, 470],
        [387, 363],
        [458, 322],
      ],
    ],
  );
  for (let i = 1; i < walk.length; i++) {
    const a = walk[i - 1],
      b = walk[i],
      v = new T.Vector2(b[0] - a[0], b[1] - a[1]).normalize(),
      nx = -v.y * 1.6,
      nz = v.x * 1.6;
    d.quad(
      "西侧绕馆步道",
      0xcabfa9,
      [a[0] - nx, 0.34, a[1] - nz],
      [b[0] - nx, 0.34, b[1] - nz],
      [b[0] + nx, 0.34, b[1] + nz],
      [a[0] + nx, 0.34, a[1] + nz],
    );
  }
}
export const courtSites = new Set([
  "zjg-basic-library-plaza",
  "zjg-pool-plaza",
]);
export function buildEntranceCourt(f, context) {
  const basic = f.id === "zjg-basic-library-plaza",
    site = basic ? library : swim,
    pos = frameOf(site),
    d = new MeshDraft(pos),
    group = new T.Group();
  group.name = f.name;
  group.userData = { id: f.id, kind: f.kind, source: f.source };
  if (basic) {
    group.userData.ownerBuildingId = "830";
    basicCourt(d);
    buildBasicGardenTiles(group, context, f, pos);
    buildBasicGardenTrees(context, f, pos);
    const [east, south] = basicGarden.eastAccess[0];
    context.streetApproaches.set(f.id, pos(east, 0, south));
  } else swimCourt(d);
  d.finish(group, context, f);
  context.root.add(group);
  context.detailBounds.set(f.id, new T.Box3().setFromObject(group));
  const center = basic ? pos(62, 2, -14) : pos(70, 1.6, 104),
    look = basic ? new T.Vector3(0.5, 0.86, -1) : new T.Vector3(0.25, 0.57, 1);
  context.entranceViews.set(f.id, {
    center,
    labelAnchor: basic ? pos(67, 0.8, -22) : pos(73, 0.7, 120),
    look: look.normalize(),
    width: basic ? 120 : 126,
    minHeight: basic ? 77 : 83,
    distance: 3200,
  });
}
export function buildEntranceBuilding(f, group, context) {
  const basic = f.id === "830",
    site = basic ? library : swim,
    pos = frameOf(site),
    d = new MeshDraft(pos);
  if (basic) {
    const { roof, vestibule } = basicBuilding(d);
    for (const [geometry, name, color, opacity] of [
      [roof, "基础馆入口透光玻璃", 0xb3cfca, 0.34],
      [vestibule, "斜撑门厅折面玻璃", 0x83aaa4, 0.52],
    ]) {
      const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({
        color, transparent: true, opacity, side: T.DoubleSide, depthWrite: false,
      }));
      mesh.name = name;
      mesh.userData = { id: f.id, name: f.name, kind: f.kind };
      group.add(mesh);
      context.pickables.push(mesh);
    }
  } else {
    swimmingBuilding(d);
  }
  d.finish(group, context, f);
  context.entranceViews.set(f.id, {
    center: basic ? pos(57, 7, 22) : pos(65, 4, 67),
    look: (basic
      ? new T.Vector3(0.82, 0.5, -1)
      : new T.Vector3(0.38, 0.49, 1)
    ).normalize(),
    width: basic ? 148 : 153,
    minHeight: basic ? 82 : 105,
    distance: 3000,
  });
}
const siteTrees = [
  [
    swim,
    [
      [0, 106],
      [-8, 98],
      [108, 97],
      [116, 86],
      [-3, 58],
      [-8, 65],
      [21, 4],
      [27, -3],
    ],
  ],
];
export function courtTreePoints() {
  return siteTrees.flatMap(([site, coords]) =>
    coords.map(([x, z]) => frameOf(site)(x, 0, z)),
  );
}
export function clearApproaches(x, z) {
  for (const [site, x0, x1, z0, z1] of [
    [library, 0, 129, -26, 67],
    [swim, -12, 127, -6, 145],
  ]) {
    const [u, v] = toSurvey(site.frame, x, z),
      dx = (u - site.origin[0]) * 0.28,
      dz = (v - site.origin[1]) * 0.28;
    if (site === library && inBasicNorthGarden(dx,dz)) return false;
    if (dx >= x0 && dx <= x1 && dz >= z0 && dz <= z1) return false;
  }
  return true;
}
