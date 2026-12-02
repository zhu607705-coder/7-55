// North-up aerial registration, in metres along the straight southern eave.
// The circular rear rises toward the lake. Heights follow the photographic silhouette.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";

const width = 186,
  radius = 99.1,
  half = width / 2;
const zCenter = -Math.sqrt(radius * radius - half * half);
const rim = (x) =>
  zCenter + Math.sqrt(Math.max(0, radius * radius - (x - half) ** 2));
const roof = (z) => 4.25 + z * 0.345;
const ivory = 0xe9e5d6,
  fascia = 0xd4d1c7,
  frame = 0xa9b4aa,
  glass = 0x71979a,
  recess = 0x485e61;
const dir = new T.Vector2(769, 105).normalize();
const position = (x, y, z) =>
  new T.Vector3(
    242 + 197 * 0.24 + dir.x * x - dir.y * z,
    y,
    -488 + 602 * 0.24 - dir.y * x - dir.x * z,
  );
const arc = Array.from({ length: 81 }, (_, i) => {
  const x = (width * i) / 80;
  return [x, rim(x)];
});
// The round lightwell meets the straight eave through a narrow mouth.
const neck = Math.acos(-9.2 / 11);
const notch = Array.from({ length: 33 }, (_, i) => {
  const a = -neck + (2 * neck * i) / 32;
  return [119 + 11 * Math.sin(a), 9.2 + 11 * Math.cos(a)];
});
const roofOutline = [
  ...arc,
  [...notch[notch.length - 1]],
  ...notch.slice(0, -1).reverse(),
];
const atrium = [
  [47, 3],
  [85, 3],
  [85, 32],
  [47, 32],
];
function surface(d, name, color, ring, holes = [], lift = 0) {
  const vec = (r) => r.map(([x, z]) => new T.Vector2(x, z));
  const points = ring
    .concat(...holes)
    .map(([x, z]) => position(x, roof(z) + lift, z));
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(
    vec(ring),
    holes.map(vec),
  ))
    d.triangle(name, color, points[a], points[b], points[c]);
}
function side(d, name, color, a, b, base, cap) {
  const h = (y, p) => (typeof y === "function" ? y(p[1]) : y);
  d.quad(
    name,
    color,
    [a[0], h(base, a), a[1]],
    [b[0], h(base, b), b[1]],
    [b[0], h(cap, b), b[1]],
    [a[0], h(cap, a), a[1]],
  );
}
function tower(d, x, z) {
  const sides = 32;
  const point = (angle, f = 1) => [
    x + 4.1 * f * Math.cos(angle),
    z + 5.0 * f * Math.sin(angle),
  ];
  const crown = (depth) => 34.4 + 0.16 * (depth - z);
  const band = (name, color, lo, hi, start = 0, end = 2 * Math.PI, r = 1) => {
    const n = Math.ceil(((end - start) * sides) / (2 * Math.PI));
    for (let i = 0; i < n; i++)
      side(
        d,
        name,
        color,
        point(start + ((end - start) * i) / n, r),
        point(start + ((end - start) * (i + 1)) / n, r),
        lo,
        hi,
      );
  };
  band("灯塔象牙白筒身", 0xe0ded3, 0.4, crown);
  const top = Array.from({ length: sides }, (_, i) =>
    point((i * 2 * Math.PI) / sides),
  );
  const centre = position(x, crown(z), z);
  top.forEach((p, i) => {
    const q = top[(i + 1) % sides];
    d.triangle(
      "灯塔斜切顶",
      0xe9e5db,
      centre,
      position(p[0], crown(p[1]), p[1]),
      position(q[0], crown(q[1]), q[1]),
    );
  });
  for (let y = 2.1; y < 30; y += 3.7)
    for (const mid of [0.5 * Math.PI, -0.5 * Math.PI])
      for (let i = -2; i <= 2; i++)
        band(
          "灯塔分层窄窗",
          0x647477,
          y,
          y + 1.5,
          mid + i * 0.255 - 0.092,
          mid + i * 0.255 + 0.092,
          1.012,
        );
  for (let y = 28.5; y < 32.5; y += 1.25)
    band(
      "灯塔横向挑檐",
      0xb6bbb4,
      y,
      y + 0.22,
      -Math.PI * 0.83,
      -Math.PI * 0.17,
      1.08,
    );
  d.rod("塔顶细杆", 0xa4aba5, [x, 34.6, z], [x, 38.5, z], 0.07);
}
function coveredWalk(d) {
  const x = 42,
    floor = 6,
    r = 2.6;
  d.box(
    "通往剧场的架空廊桥",
    0xc2bdab,
    x - r,
    x + r,
    floor - 0.48,
    floor,
    -79,
    8,
  );
  for (const z of [-56, -12])
    d.box(
      "廊桥桥墩",
      0xc8c3b4,
      x - 0.7,
      x + 0.7,
      0.3,
      floor - 0.46,
      z - 0.8,
      z + 0.8,
    );
  const pt = (a, z) => [x + r * Math.cos(a), floor + 1.25 + r * Math.sin(a), z];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 12,
      b = ((i + 1) * Math.PI) / 12;
    d.quad(
      "廊桥弧形玻璃罩",
      i < 5 ? 0x92b4b2 : 0x739a98,
      pt(a, -79),
      pt(a, 8),
      pt(b, 8),
      pt(b, -79),
    );
    for (let z = -79; z < 9; z += 4.1)
      d.rod("廊桥拱肋", 0xc0cec4, pt(a, z), pt(b, z), 0.068);
  }
  for (const u of [x - r, x + r])
    side(d, "廊桥侧窗", glass, [u, -79], [u, 8], floor, floor + 1.27);
}
export function crescent(f, group, context) {
  const d = new MeshDraft(position);
  surface(d, "北高南低的弧面屋盖", ivory, roofOutline, [atrium]);
  for (let i = 0; i < roofOutline.length; i++) {
    const a = roofOutline[i],
      b = roofOutline[(i + 1) % roofOutline.length];
    side(d, "连续薄檐", fascia, a, b, (z) => roof(z) - 0.42, roof);
  }
  for (let i=1;i<roofOutline.length;i++) {
    const a=roofOutline[i-1], b=roofOutline[i];
    const under=([x,z])=>[half+(x-half)*.979,roof(z)-.48,z*.966];
    d.quad("弧檐退进底板",0xb7b9ac,[a[0],roof(a[1])-.42,a[1]],[b[0],roof(b[1])-.42,b[1]],under(b),under(a));
  }
  // The uppermost edge stands clear of the recessed window wall.
  for (let i = 1; i < arc.length; i++) {
    const inset = ([x, z]) => [half + (x - half) * 0.979, z * 0.966];
    const a = inset(arc[i - 1]),
      b = inset(arc[i]);
    const shoreEdge = ([x, z]) => [half + (x - half) * 1.034, z * 1.046 + 0.8];
    const u = shoreEdge(arc[i - 1]),
      v = shoreEdge(arc[i]);
    d.quad(
      "临水弧形基台石面",
      0xc8c4b4,
      [a[0], 0.48, a[1]],
      [b[0], 0.48, b[1]],
      [v[0], 0.48, v[1]],
      [u[0], 0.48, u[1]],
    );
    side(d, "临水基台收边", 0xa5a397, u, v, 0.05, 0.48);
    const hi = Math.min(24, roof(Math.min(a[1], b[1])) - 1.35);
    side(d, "弧面窗墙", 0x809192, a, b, 0.4, hi);
    for (let h = 0.7; h < hi - 0.5; h += 3.7) {
      const lip = ([x, z]) => [half + (x - half) * 1.001, z * 1.002 + 0.045];
      side(
        d,
        "临水立面水平窗台",
        0xdad8c9,
        lip(a),
        lip(b),
        h,
        Math.min(h + 0.97, hi),
      );
      for (let k = 0; k < 3; k++) {
        const t = k / 3,
          x = a[0] + t * (b[0] - a[0]),
          z = a[1] + t * (b[1] - a[1]);
        d.rod(
          "临水窄窗竖梃",
          0xbbbcb2,
          [x, h, z + 0.035],
          [x, Math.min(h + 3.68, hi), z + 0.035],
          0.095,
        );
      }
    }
    if (i % 4 === 0) {
      d.rod(
        "挑檐承柱",
        fascia,
        [a[0], 0.4, a[1]],
        [a[0], roof(a[1]) - 0.35, a[1]],
        0.34,
      );
      d.rod(
        "檐底斜撑",
        frame,
        [a[0], hi - 0.2, a[1]],
        [b[0], roof(b[1]) - 0.45, b[1]],
        0.13,
      );
    }
  }
  for (let i = 1; i < notch.length; i++)
    side(
      d,
      "圆庭内壁",
      recess,
      notch[i - 1],
      notch[i],
      0.45,
      (z) => roof(z) - 0.4,
    );
  for (const [x, z] of notch.filter((_, i) => i % 2 === 0)) {
    const wx = 119 + (x - 119) * 0.985,
      wz = 9.2 + (z - 9.2) * 0.985;
    d.rod(
      "圆庭玻璃竖框",
      0x8da2a0,
      [wx, 0.47, wz],
      [wx, roof(z) - 0.43, wz],
      0.095,
    );
  }
  for (const [a, b] of [
    [0, notch[0][0]],
    [notch[notch.length - 1][0], width],
  ]) {
    side(d, "南侧入口玻璃", 0x809493, [a, 0.6], [b, 0.6], 0.35, 4.15);
    for (let x = a + 0.9; x < b - 0.3; x += 3.1)
      d.box("南侧门框", fascia, x - 0.08, x + 0.08, 0.35, 4.15, 0.45, 0.65);
  }
  d.flat("圆庭石地", 0xc3bba5, notch, 0.38);
  for (let i = 0; i < atrium.length; i++)
    side(
      d,
      "下沉露台内壁",
      0x7c8782,
      atrium[i],
      atrium[(i + 1) % 4],
      1.05,
      roof,
    );
  d.flat("开敞露台地面", 0xb2ad9b, atrium, 1.06);
  for (let z = 5; z <= 13; z += 4) {
    d.box("露台廊架", fascia, 47.2, 84.8, 4, 4.45, z, z + 0.34);
    for (let x = 48; x < 85; x += 8)
      d.rod("露台廊柱", ivory, [x, 1.1, z], [x, 4, z], 0.16);
  }
  // Tile the glazing on the same slope. Clip every sash to the glazing outline, including the lightwell.
  const glassShape = [
    [86, 0],
    notch[0],
    ...notch.slice(1),
    [140, 0],
    [140, 34],
    [110, 34],
    [110, rim(110) - 0.8],
    [96, rim(96) - 0.8],
    [96, 34],
    [86, 34],
  ];
  surface(d, "青灰玻璃采光顶", glass, glassShape, [], 0.07);
  const grid = (across, value) => {
    const crosses = [];
    for (let i = 0; i < glassShape.length; i++) {
      const a = glassShape[i],
        b = glassShape[(i + 1) % glassShape.length],
        k = across ? 0 : 1;
      if (a[k] > value === b[k] > value) continue;
      crosses.push(
        a[1 - k] + ((b[1 - k] - a[1 - k]) * (value - a[k])) / (b[k] - a[k]),
      );
    }
    crosses.sort((a, b) => a - b);
    const point = (t) =>
      across ? [value, roof(t) + 0.13, t] : [t, roof(value) + 0.13, value];
    for (let i = 1; i < crosses.length; i += 2)
      d.rod(
        "采光顶纵横分格",
        0xa4b9b5,
        point(crosses[i - 1]),
        point(crosses[i]),
        0.095,
        4,
      );
  };
  for (let x = 86.5; x < 141; x += 2.5) grid(true, x);
  for (let z = 0.9; z < 67; z += 2.5) grid(false, z);
  for (const [left, right, first, last] of [
    [48, 84, 34, 52],
    [112, 146, 36, 54],
    [144, 184, 4, 34],
  ]) {
    for (let z = first; z <= last; z += 4.5) {
      const dx = Math.sqrt(Math.max(0, radius ** 2 - (z + 3 - zCenter) ** 2));
      const a = Math.max(left, half - dx + 1),
        b = Math.min(right, half + dx - 1);
      if (b - a < 3) continue;
      const lo = roof(z) + 0.1,
        hi = roof(z + 2.6) + 1.15;
      d.quad(
        "北向锯齿天窗白色坡面",
        0xd6cfc0,
        [a, lo, z],
        [b, lo, z],
        [b, hi, z + 2.6],
        [a, hi, z + 2.6],
      );
      for (const x of [a, b]) {
        d.triangle(
          "天窗山墙",
          0xb7b5aa,
          position(x, lo, z),
          position(x, hi, z + 2.6),
          position(x, roof(z + 2.6), z + 2.6),
        );
      }
      side(
        d,
        "北向天窗玻璃",
        0x708584,
        [a, z + 2.6],
        [b, z + 2.6],
        roof(z + 2.6),
        hi,
      );
    }
  }
  for (let z = 4; z < 41; z += 4.9)
    for (let x = 5; x < 46; x += 6) {
      if (z + 1.4 > rim(x) - 2) continue;
      const y = roof(z);
      d.box(
        "西翼小采光帽",
        0xb6b6a4,
        x - 0.7,
        x + 0.7,
        y,
        y + 0.64,
        z - 0.6,
        z + 0.6,
      );
    }
  for (const x of [94, 116]) tower(d, x, rim(x) - 0.5);
  // A short glazed passage between the two tower shafts is visible from across the water.
  d.box(
    "双塔间高位连接",
    0x829b96,
    94,
    116,
    18.1,
    21.8,
    rim(105) - 3,
    rim(105),
  );
  for (let x = 97; x < 115; x += 2.1)
    d.box(
      "双塔连窗竖框",
      0xbdc7bc,
      x - 0.08,
      x + 0.08,
      18.1,
      21.8,
      rim(105) - 0.05,
      rim(105) + 0.08,
    );
  coveredWalk(d);
  d.finish(group, context, f);
  group.userData.heightBasis =
    "北高南低依建筑设计与校方照片；灯塔报道三十余米，其余尺寸估算";
  context.entranceViews.set(f.id, {
    center: position(93, 12, 28),
    labelAnchor: position(94, 31, 52),
    look: new T.Vector3(0.64, 0.75, -1).normalize(),
    width: 218,
    minHeight: 128,
    distance: 3000,
  });
}
