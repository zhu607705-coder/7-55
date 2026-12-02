// Ground axes measured against the university illustration, registered to the aerial view.
import * as T from "three";
import { MeshDraft, measuredFrame } from "./mesh-draft.js";
import { fromSurvey, surveySites } from "./survey.js";

export const anzhongCourtId = "zjg-anzhong-court";
const site = surveySites.get(anzhongCourtId);
const point = (p) => {
  const [x, z] = fromSurvey(site.frame, p);
  return new T.Vector3(x, 0, z);
};
const [origin, across, back] = site.axes.map(point);
const pos = measuredFrame(point, ...site.axes);
const width = origin.distanceTo(across),
  depth = origin.distanceTo(back);
const southFace = depth * 0.2,
  northFace = depth * 0.78,
  gallery = width * 0.84;
const brick = 0xa87359,
  returnBrick = 0x8e634f,
  sill = 0xc4ac8d;
const glass = 0x50636b,
  darkGlass = 0x354950,
  trim = 0x777b73;

export function insideAnzhongPlanting(x, z) {
  const dx = x - origin.x,
    dz = z - origin.z;
  const u = (dx * (across.x - origin.x) + dz * (across.z - origin.z)) / width;
  const v = (dx * (back.x - origin.x) + dz * (back.z - origin.z)) / depth;
  return u > -30 && u < width + 4 && v > -4 && v < depth + 4;
}

function rect(d, name, color, x0, x1, z0, z1, y) {
  d.flat(
    name,
    color,
    [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
    y,
  );
}

function elevation(d, length, height, wideDoors) {
  // The three vertical recesses each span several floors. The glazing and
  // masonry returns are behind the face of the piers, including at ground level.
  const count = Math.round(length / 4.55),
    pitch = length / count,
    storey = height / 8;
  for (let i = 0; i < count; i++) {
    const entry =
      wideDoors && [3, Math.floor(count / 2), count - 4].includes(i);
    const x = i * pitch,
      end = x + pitch;
    const halfPier = entry ? 0.35 : pitch * 0.25;
    const a = x + halfPier,
      b = end - halfPier;
    const recess = entry ? 1.68 : 0.31;
    d.box("立面基座", returnBrick, x, end, 0.05, 0.44, 0, recess + 0.16);
    for (const [p, q] of [
      [x, a],
      [b, end],
    ]) {
      d.box("红砖竖壁柱", brick, p, q, 0.43, height, 0, 0.58);
    }
    if (entry) {
      for (const u of [a, b]) {
        d.quad(
          "门洞与高窗侧壁",
          returnBrick,
          [u, 0.43, 0],
          [u, 0.43, recess],
          [u, height, recess],
          [u, height, 0],
        );
      }
    }
    for (let level = 0; level < 8; level++) {
      const base = 0.43 + level * storey,
        top = Math.min(base + storey, height);
      const recessed = entry && level < 6;
      const door = entry && level === 0;
      const bottom = door ? 0.8 : base + (recessed ? 0.24 : 0.66);
      const head = top - (recessed ? 0.17 : 0.48),
        inset = recessed ? recess - 0.16 : 0;
      if (!door)
        d.box(
          recessed ? "内凹窗下横梁" : "砖窗台",
          recessed ? trim : brick,
          a,
          b,
          base,
          bottom,
          inset,
          recess + 0.02,
        );
      d.box(
        "窗楣",
        recessed ? trim : brick,
        a,
        b,
        head,
        top,
        inset,
        recess + 0.02,
      );
      d.quad(
        door ? "院门双扇玻璃" : entry ? "高窗凹槽玻璃" : "砖柱间竖窗",
        entry ? darkGlass : glass,
        [a, bottom, recess],
        [b, bottom, recess],
        [b, head, recess],
        [a, head, recess],
      );
      const mid = (a + b) / 2;
      d.box(
        "窗间细框",
        trim,
        mid - 0.048,
        mid + 0.048,
        bottom,
        head,
        recess - 0.08,
        recess,
      );
      if (entry || level === 0) {
        const bar = bottom + (head - bottom) * 0.73;
        d.box("窗间细框", trim, a, b, bar, bar + 0.08, recess - 0.08, recess);
      }
      if (!entry)
        d.box(
          "浅色窄窗沿",
          sill,
          a - 0.07,
          b + 0.07,
          bottom - 0.13,
          bottom,
          -0.1,
          0.17,
        );
      d.quad(
        "窗扇上亮",
        door ? 0x667671 : 0x73848a,
        [a + 0.12, head - 0.53, recess - 0.035],
        [b - 0.12, head - 0.53, recess - 0.035],
        [b - 0.12, head - 0.12, recess - 0.035],
        [a + 0.12, head - 0.12, recess - 0.035],
      );
      if (door) {
        d.box(
          "院门平台",
          0xbcb4a2,
          a - 0.27,
          b + 0.27,
          0.38,
          0.8,
          -0.91,
          recess,
        );
        d.box(
          "院门石阶",
          0xccc4b2,
          a - 0.27,
          b + 0.27,
          0.38,
          0.62,
          -1.41,
          -0.91,
        );
        d.box(
          "门厅过梁",
          sill,
          a - 0.16,
          b + 0.16,
          head - 0.14,
          head + 0.18,
          -0.31,
          recess,
        );
        for (const handle of [mid - 0.2, mid + 0.2])
          d.rod(
            "院门拉手",
            0xd0c4ab,
            [handle, 1.74, recess - 0.14],
            [handle, 2.3, recess - 0.14],
            0.047,
          );
      }
    }
  }
}

function wing(group, context, f, inside, sign, thickness) {
  const local = (x, y, z) => pos(x, y, inside + sign * z);
  const d = new MeshDraft(local),
    h = 25.6;
  elevation(d, width, h, true);
  for (const [length, hasDoors, transform] of [
    [width, true, (x, y, z) => local(width - x, y, thickness - z)],
    [thickness, false, (x, y, z) => local(z, y, x)],
    [thickness, false, (x, y, z) => local(width - z, y, thickness - x)],
  ]) {
    const face = new MeshDraft(transform);
    elevation(face, length, h, hasDoors);
    face.finish(group, context, f);
  }
  d.box("翼楼屋面", 0x9a9786, 0, width, h - 0.28, h, 0, thickness);
  for (const z of [0, thickness - 0.4])
    d.box("屋顶砖色女儿墙", brick, 0, width, h, h + 1.05, z, z + 0.4);
  for (const x of [0, width - 0.4])
    d.box("屋顶砖色女儿墙", brick, x, x + 0.4, h, h + 1.05, 0, thickness);
  for (let x = 3; x < width - 1; x += 4.75)
    d.box(
      "屋面横肋",
      0xbdb196,
      x,
      x + 0.27,
      h,
      h + 0.62,
      0.42,
      thickness - 0.42,
    );
  for (const x of [5, width - 15]) {
    d.box(
      "屋顶端部小间",
      0xa79276,
      x,
      x + 10,
      h,
      h + 1.85,
      4.2,
      thickness - 4.1,
    );
    d.box(
      "小间挑檐",
      0xd0c3a7,
      x - 0.3,
      x + 10.3,
      h + 1.85,
      h + 2.06,
      3.9,
      thickness - 3.8,
    );
  }
  d.finish(group, context, f);
}

function link(d) {
  const h = 9,
    start = southFace,
    end = northFace,
    bays = 12;
  d.box("两翼连廊屋面", 0xa5957f, gallery, width, h - 0.4, h, start, end);
  for (const x of [gallery, width - 0.53]) {
    d.box("连廊砖女儿墙", brick, x, x + 0.53, h, h + 0.65, start, end);
    for (let i = 0; i < bays; i++) {
      const a = start + (i * (end - start)) / bays,
        b = start + ((i + 1) * (end - start)) / bays;
      d.box("连廊砖墩", brick, x, x + 0.53, 0.43, h, a, a + 0.7);
      const door = i === 5 || i === 6,
        base = door ? 0.43 : 1.13;
      const recess = x === gallery ? x + 0.72 : x - 0.15;
      d.quad(
        door ? "东廊庭院门" : "连廊分格玻璃",
        darkGlass,
        [recess, base, a + 0.7],
        [recess, base, b],
        [recess, h - 0.6, b],
        [recess, h - 0.6, a + 0.7],
      );
      if (!door)
        d.box("连廊窗下墙", brick, x, x + 0.53, 0.43, base, a + 0.7, b);
      d.box("连廊腰线", sill, x, x + 0.53, 4.25, 4.48, a + 0.7, b);
    }
  }
  for (let i = 0; i < bays; i++) {
    const z = start + (i * (end - start)) / bays;
    d.box(
      "连廊顶横肋",
      0xb8a992,
      gallery + 0.5,
      width - 0.5,
      h,
      h + 0.43,
      z,
      z + 0.3,
    );
  }
  const mid = (start + end) / 2;
  d.box(
    "连廊采光带",
    0x95b3b5,
    gallery + 1.1,
    width - 1.1,
    h + 0.46,
    h + 0.62,
    mid - 2,
    mid + 2,
  );
  for (let x = gallery + 2; x < width - 1; x += 1.7)
    d.box(
      "采光带细框",
      0xc9c3af,
      x,
      x + 0.12,
      h + 0.62,
      h + 0.7,
      mid - 2,
      mid + 2,
    );
}

export function buildAnzhongBuilding(f, group, context) {
  wing(group, context, f, southFace, -1, southFace);
  wing(group, context, f, northFace, 1, depth - northFace);
  const d = new MeshDraft(pos);
  link(d);
  d.finish(group, context, f);
  context.entranceViews.set(f.id, {
    center: pos(40, 9, 47),
    labelAnchor: pos(36, 25.5, northFace + 7),
    look: new T.Vector3(-0.81, 0.99, 0.59).normalize(),
    width: 156,
    minHeight: 112,
    distance: 3000,
  });
  group.userData.reference = f.photo;
}

// Non-random planting. The silhouettes and the two planted edges are visible
// on the campus illustration. Species, spacings and paving joints are indicative.
function crown(d, name, x, z, y, rx, rz, height, color, profile, phase) {
  const sides = 9;
  const rings = profile.map(([h, r, shift]) =>
    Array.from({ length: sides }, (_, i) => {
      const t = phase + (i * 2 * Math.PI) / sides + shift;
      const variation = 1 + 0.07 * Math.sin(3 * t + phase);
      return [
        x + Math.cos(t) * rx * r * variation,
        y + h * height,
        z + Math.sin(t) * rz * r * variation,
      ];
    }),
  );
  for (let j = 1; j < rings.length; j++) {
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides,
        factor =
          0.83 +
          0.15 * Math.cos(phase + (i * 2 * Math.PI) / sides - 1.3) +
          0.07 * j;
      const shade = new T.Color(color)
        .multiplyScalar(Math.round(factor * 10) / 10)
        .getHex();
      d.quad(
        name,
        shade,
        rings[j - 1][i],
        rings[j - 1][k],
        rings[j][k],
        rings[j][i],
      );
    }
  }
}
const oval = [
  [0, 0.39, 0],
  [0.28, 0.94, 0.08],
  [0.66, 0.9, 0.14],
  [0.94, 0.42, 0.23],
  [1, 0, 0],
];
const spire = [
  [0, 0.34, 0],
  [0.08, 1, 0],
  [0.58, 0.67, 0.05],
  [1, 0, 0],
];
function shadeTree(d, x, z, r, phase) {
  d.rod("铺地乔木枝干", 0x736248, [x, 0.49, z], [x, 4.4, z], 0.22);
  for (const sign of [-1, 1]) {
    const tx = x + sign * r * 0.35,
      tz = z + Math.sin(phase + sign) * r * 0.4;
    d.rod("铺地乔木枝干", 0x786745, [x, 2.25, z], [tx, 4.15, tz], 0.11);
    crown(
      d,
      "西侧树列树冠",
      tx,
      tz,
      3.05,
      r * 0.83,
      r,
      r * 1.15,
      sign < 0 ? 0x71805b : 0x819066,
      oval,
      phase + sign,
    );
  }
}
function paving(d, x0, x1, z0, z1) {
  rect(d, "院内浅石铺地", 0xd1c8b7, x0, x1, z0, z1, 0.45);
  for (let x = x0 + 2.7; x < x1; x += 2.7)
    rect(d, "铺地分缝", 0xbdb6a7, x, x + 0.06, z0, z1, 0.462);
  for (let z = z0 + 2.7; z < z1; z += 2.7)
    rect(d, "铺地分缝", 0xbdb6a7, x0, x1, z, z + 0.06, 0.469);
}
export function buildAnzhongCourt(f, context) {
  const group = new T.Group(),
    foliage = new T.Group();
  group.name = f.name;
  group.userData = { id: f.id, kind: f.kind, source: f.source };
  foliage.name = "安中内院树列";
  foliage.userData = { id: f.id, upperLayer: true };
  const d = new MeshDraft(pos),
    trees = new MeshDraft(pos);
  paving(d, -27, 0, 0.2, depth - 0.2);
  paving(d, 0, gallery, southFace, northFace);

  paving(d, 0, width + 7.7, -5.6, 0);
  paving(d, width, width + 7.7, 0, depth);
  const lawn = [
    [25.4, 45.3],
    [29.2, 42.4],
    [68, 42.4],
    [68, 64.3],
    [25.4, 64.3],
  ];
  const outer = [
    [24.9, 45.1],
    [29, 41.9],
    [68.5, 41.9],
    [68.5, 64.8],
    [24.9, 64.8],
  ];
  d.flat("庭院花境压顶石", 0xc3bca8, outer, 0.71);
  for (let i = 0; i < outer.length; i++) {
    const [x, z] = outer[i],
      [u, v] = outer[(i + 1) % outer.length];
    d.quad(
      "绿地石缘侧面",
      0x9d9788,
      [x, 0.45, z],
      [u, 0.45, v],
      [u, 0.71, v],
      [x, 0.71, z],
    );
  }
  d.flat("内院草坪", 0x95a576, lawn, 0.74);
  d.flat(
    "草坪边花灌木种植带",
    0x7d8d63,
    [
      [27.6, 45.5],
      [30, 43.6],
      [66.8, 43.6],
      [66.6, 47.6],
      [59.5, 49.5],
      [53.6, 48.1],
      [46.2, 50.6],
      [39.7, 49.9],
      [35.2, 52.1],
      [28.1, 50.6],
    ],
    0.77,
  );
  for (let k = 0; k < 5; k++) {
    const x = 29.2 + k * 8.1,
      z = 58.4 + 0.24 * Math.sin(k);
    trees.rod("尖冠树树干", 0x6e6049, [x, 0.74, z], [x, 3.1, z], 0.21);
    const h = [6.6, 7.3, 6.8, 7.4, 7.1][k];
    for (let t = 0; t < 4; t++) {
      const r = (2.21 - 0.36 * t) * (1 + 0.09 * Math.sin(k));
      const bottom = 1.32 + t * 0.19 * h;
      crown(
        trees,
        "草坪尖冠树列",
        x + 0.1 * Math.sin(k + t),
        z,
        bottom,
        r,
        r * 0.93,
        (t === 3 ? 0.43 : 0.38) * h,
        [0x416747, 0x527b51, 0x608659, 0x6b9060][t],
        spire,
        k + t * 0.3,
      );
    }
  }
  for (let i = 0; i < 17; i++) {
    const x = 29.6 + i * 2.24,
      z = 48.4 - i * 0.15 + Math.sin(i * 0.81) * 1.0;
    crown(
      d,
      "草坪低花灌木",
      x,
      z,
      0.78,
      2.14,
      1.72,
      1.29,
      i % 4 < 2 ? 0x77855d : 0x607853,
      oval,
      i,
    );
    if (i % 5 !== 1) {
      for (const t of [-1, 0, 1])
        crown(
          d,
          "花境成簇花冠",
          x + t * 0.7,
          z + Math.sin(i + t) * 0.81,
          1.47,
          0.79,
          0.65,
          0.42 + 0.24 * Math.cos(t + i),
          i % 4 ? 0xab8da0 : 0xbda7b4,
          oval,
          i + t,
        );
    }
  }
  // Two parallel lines along the hall leave a continuous paved approach into the court.
  for (const x of [-24.2, -17.5]) {
    for (let i = 0; i < 11; i++) {
      if (i === 5 || i === 6) continue;
      const z = 5.1 + i * 8.0;
      d.box(
        "铺地树池石框",
        0xb7ad98,
        x - 1.55,
        x + 1.55,
        0.45,
        0.59,
        z - 1.55,
        z + 1.55,
      );
      rect(d, "树池土面", 0x777954, x - 1.3, x + 1.3, z - 1.3, z + 1.3, 0.605);
      shadeTree(trees, x, z, 2.55 + 0.25 * Math.sin(i + x), i + x);
    }
  }
  for (const z of [southFace + 5.1, northFace - 5.1]) {
    for (const x of [-6.5, 0.5, 7.5, 14.5]) {
      d.box(
        "庭前低矮树池",
        0xb5ac97,
        x - 1.22,
        x + 1.22,
        0.45,
        0.66,
        z - 1.22,
        z + 1.22,
      );
      crown(
        d,
        "庭前修剪灌木",
        x,
        z,
        0.65,
        1.45,
        1.32,
        1.6,
        0x7a8b61,
        oval,
        x + z,
      );
    }
  }
  // The street-facing east edge and the short ends of the south façade
  // have clipped shrubs in the illustration. Break the beds at the doorways.
  for (const [z0, z1] of [
    [1, 31],
    [36, 51],
    [56, depth - 1],
  ]) {
    d.box(
      "东侧沿墙植床",
      0xa8a98a,
      width + 0.25,
      width + 2.8,
      0.42,
      0.7,
      z0,
      z1,
    );
    for (let z = z0 + 1.3; z < z1 - 0.5; z += 2.6)
      crown(
        d,
        "沿街墙脚灌木",
        width + 1.6,
        z,
        0.69,
        1.29,
        1.54,
        1.6 + 0.22 * Math.sin(z),
        0x768959,
        oval,
        z,
      );
  }
  for (const [x0, x1] of [
    [0.5, 12],
    [width - 13, width - 0.5],
  ]) {
    d.box("南翼端部植床", 0xa8a98a, x0, x1, 0.41, 0.7, -2.69, -0.28);
    for (let x = x0 + 1.15; x < x1 - 0.55; x += 2.45)
      crown(
        d,
        "沿街墙脚灌木",
        x,
        -1.58,
        0.69,
        1.5,
        1.23,
        1.63,
        0x7d905e,
        oval,
        x,
      );
  }
  d.finish(group, context, f);
  trees.finish(foliage, context, f);
  context.root.add(group, foliage);
  context.detailBounds.set(f.id, new T.Box3().setFromObject(group));
  context.entranceViews.set(f.id, {
    center: pos(40, 4, 45),
    labelAnchor: pos(23.5, 0.8, 44),
    look: new T.Vector3(-1.0, 0.82, 0.33).normalize(),
    width: 111,
    minHeight: 79,
    distance: 3000,
  });
}

// The map shows three low roofs on the road side, with a paved aisle between
// them and the hall. The upper openings on this hidden elevation are approximate.
function trialHallRoadside(d, l, eave) {
  const wall = 0xb2aea2, face = 0.6, bayCount = Math.round(l / 8);
  const pitch = l / bayCount;
  for (let i = 0; i < bayCount; i++) {
    const z = i * pitch, end = (i + 1) * pitch;
    const jamb = z + 0.76, stop = end - 0.76;
    const door = i === 2 || i === bayCount - 4;
    d.box("临路砖壁柱", brick, face, face + 0.76, 0.35, eave, z, jamb);
    d.box("临路砖壁柱", brick, face, face + 0.76, 0.35, eave, stop, end);
    if (door) {
      d.box("作业门上墙板", wall, face, face + 0.76, 4.5, 7.4, jamb, stop);
      d.box("内退双扇作业门", 0x676e69, face + 0.82, face + 1, 0.35, 4.54, jamb, stop);
      const mid = (jamb + stop) / 2;
      d.box("作业门中缝", darkGlass, face + 0.75, face + 0.82, 0.36, 4.5, mid - 0.055, mid + 0.055);
    } else {
      d.box("临路砖基座", returnBrick, face, face + 0.76, 0.35, 1.25, jamb, stop);
      d.box("试验大厅围护板", wall, face + 0.16, face + 0.76, 1.25, 7.4, jamb, stop);
    }
    d.box("高窗下沿", sill, face - 0.12, face + 0.76, 7.18, 7.42, jamb, stop);
    d.box("试验厅临路高窗", glass, face + 0.4, face + 0.52, 7.42, 10.35, jamb, stop);
    for (let j = 1; j < 3; j++) {
      const bar = jamb + (stop - jamb) * j / 3;
      d.box("高窗钢框", trim, face + 0.2, face + 0.4, 7.42, 10.35, bar - 0.07, bar + 0.07);
    }
    d.box("高窗上封板", wall, face + 0.16, face + 0.76, 10.35, eave, jamb, stop);
  }
  // Local metres from the roof corners of the three grey low service ranges.
  for (const [x0, x1, a, b] of [
    [-16.6, -9.2, 0.2, 14.2], [-17.4, -9.1, 16.2, 54.6], [-18.4, -10.1, 56.8, 91.4],
  ]) {
    const low = 3.5, high = 4.65;
    d.box("临路配房砖基", returnBrick, x0, x1, 0.35, 0.85, a, b);
    d.box("临路配房墙身", 0xb5afa2, x0, x1, 0.85, low, a, b);
    for (const z of [a, b]) {
      d.quad("配房端墙收边", 0x94958d, [x0, low, z], [x1, low, z], [x1, high, z], [x0, low, z]);
    }
    d.quad("配房步道侧檐墙", 0xa8a89e, [x1, low, a], [x1, high, a], [x1, high, b], [x1, low, b]);
    d.quad("三段独立灰色低屋面", 0xb2b4b2, [x0 - 0.24, low, a - 0.24], [x1 + 0.24, high + 0.06, a - 0.24],
      [x1 + 0.24, high + 0.06, b + 0.24], [x0 - 0.24, low, b + 0.24]);
    for (let z = a + 2; z + 2.6 < b - 1; z += 5.8) {
      d.box("配房侧窗", glass, x0 - 0.06, x0, 1.44, 2.78, z, z + 2.6);
    }
  }
}

function trialHallGable(d, w, eave, end, setback) {
  const pitch = (end - 1.1) / 5, inset = 0.17, slotWidth = 0.62;
  const panel = 0x999c9c;
  d.box("灰山墙砖基座", returnBrick, 0, end, 0.35, 1.95, 0, 0.78);
  for (let i = 0; i < 5; i++) {
    const a = 0.55 + i * pitch;
    let edge = i === 0 ? 0 : a;
    for (const t of [0.32, 0.66]) {
      const x = a + t * pitch;
      d.box("山墙竖向围护板", panel, edge, x, 1.95, eave, 0, 0.78);
      d.box("山墙窄缝采光", darkGlass, x, x + slotWidth, 1.95, eave, inset, 0.78);
      for (const y of [4.2, 7.6, 10.3]) {
        d.box("窄窗横档", trim, x, x + slotWidth, y, y + 0.13, inset - 0.08, inset);
      }
      edge = x + slotWidth;
    }
    d.box("山墙竖向围护板", panel, edge, i === 4 ? end : a + pitch, 1.95, eave, 0, 0.78);
  }
  // The brick end bay sits lower, exposing the return of the tall grey screen.
  d.box("山墙转角低跨", brick, end, w, 0.35, 4.6, 0, setback + 0.3);
  d.box("低跨浅色压顶", 0xd0cec1, end - 0.1, w + 0.16, 4.6, 4.88, -0.16, setback);
  d.box("山墙内退转角", panel, end - 0.28, end, 4.88, eave, 0, setback);
  d.box("低跨后高墙", panel, end, w, 4.88, eave, setback, setback + 0.3);
}

export function trialHall(d, w, l) {
  const eave = 12,
    ridge = 15.4,
    tiles = 0xa4a19a, end = w * 0.74, setback = 4.55;
  trialHallRoadside(d, l, eave);
  trialHallGable(d, w, eave, end, setback);
  d.box("试验厅北山墙", brick, 0, w, 0.35, eave, l - 0.55, l);
  const roofY = x => ridge - Math.abs(x - w / 2) * (ridge - eave) / (w / 2 + 0.85);
  const roofBays = Math.round(l / 4);
  for (const [a, b, front] of [[-0.85, w / 2, 0], [w / 2, end, 0], [end, w + 0.85, setback]]) {
    const ya = roofY(a), yb = roofY(b);
    d.quad("试验厅双坡挑檐", a < 0 ? tiles : 0xaba9a1,
      [a, ya, front - 0.85], [a, ya, l + 0.85], [b, yb, l + 0.85], [b, yb, front - 0.85]);
    for (const z of [front, l]) {
      const left = Math.max(0, a), right = Math.min(w, b);
      d.quad("试验厅山墙尖顶", z === l ? returnBrick : 0x969999,
        [left, eave, z], [right, eave, z], [right, roofY(right), z], [left, roofY(left), z]);
    }
    for (let i = 1; i < roofBays; i++) {
      const z = l * i / roofBays;
      if (z < front - 0.85) continue;
      d.quad("双坡屋面板接缝", 0xa09f98, [a, ya + 0.04, z], [a, ya + 0.04, z + 0.11],
        [b, yb + 0.04, z + 0.11], [b, yb + 0.04, z]);
    }
  }
  d.quad("山墙上部转角", 0x858888, [end, eave, 0], [end, eave, setback],
    [end, roofY(end), setback], [end, roofY(end), 0]);
  for (const [x, z] of [[-0.85, 0], [w + 0.85, setback]]) {
    d.box("试验厅金属封檐", 0x8c8e88, x - 0.08, x + 0.08, eave - 0.22, eave, z - 0.85, l + 0.85);
  }
  const count = Math.round((l - setback) / 7.5),
    pitch = (l - setback) / count;
  for (let i = 0; i < count; i++) {
    const start = setback + i * pitch,
      mid = start + pitch / 2,
      r = pitch * 0.38;
    d.box(
      "临院拱廊砖柱",
      brick,
      w - 0.61,
      w,
      0.35,
      6.55,
      start,
      start + pitch / 2 - r,
    );
    d.box(
      "临院拱廊砖柱",
      brick,
      w - 0.61,
      w,
      0.35,
      6.55,
      mid + r,
      start + pitch,
    );
    for (let j = 0; j < 12; j++) {
      const a = (Math.PI * j) / 12,
        b = (Math.PI * (j + 1)) / 12;
      const za = mid + r * Math.cos(a),
        zb = mid + r * Math.cos(b);
      const ya = 3.65 + 2.23 * Math.sin(a),
        yb = 3.65 + 2.23 * Math.sin(b);
      d.quad(
        "门拱上砖墙",
        brick,
        [w, ya, za],
        [w, yb, zb],
        [w, 6.55, zb],
        [w, 6.55, za],
      );
      d.quad(
        "门拱内壁",
        returnBrick,
        [w, ya, za],
        [w - 0.61, ya, za],
        [w - 0.61, yb, zb],
        [w, yb, zb],
      );
    }
    d.quad(
      "拱廊内退门窗",
      darkGlass,
      [w - 1.4, 0.42, start],
      [w - 1.4, 0.42, start + pitch],
      [w - 1.4, 6.56, start + pitch],
      [w - 1.4, 6.56, start],
    );
    d.box(
      "试验厅窗下砖带",
      brick,
      w - 0.65,
      w,
      6.55,
      7.52,
      start,
      start + pitch,
    );
    d.box(
      "试验厅檐下砖带",
      brick,
      w - 0.65,
      w,
      10.86,
      eave,
      start,
      start + pitch,
    );
    d.quad(
      "试验厅上排竖窗",
      glass,
      [w - 0.23, 7.48, start],
      [w - 0.23, 7.48, start + pitch],
      [w - 0.23, 10.88, start + pitch],
      [w - 0.23, 10.88, start],
    );
    for (let col = 0; col < 5; col++) {
      const z = start + (col * pitch) / 5;
      d.box(
        "试验厅竖窗砖肋",
        brick,
        w - 0.26,
        w,
        7.52,
        10.86,
        z,
        z + (col === 0 ? 0.78 : 0.24),
      );
    }
  }
}
