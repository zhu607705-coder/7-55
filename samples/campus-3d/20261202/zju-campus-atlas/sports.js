// Ground anchors traced on the official Zijingang illustration; all playing lines are constructed in metres.
import * as T from "three";
import { courtPaint } from "./court-paint.js";
import { MeshDraft, measuredFrame } from "./mesh-draft.js";
import { surveySites, mapPoint, insideRing } from "./survey.js";
import marineCourts from "./details/marine-court-walls.json";
const layouts = {
  // Map crop origin, metres per pixel, near-left corner, across, and far-left corner of each bank.
  1233: [
    [-366.6853, 749.9978, 0.7408348],
    ["football", 2, 1, [108, 246], [302, 254], [118, 143]],
  ],
  1258: [
    [116.5573, 448.5364, 0.3704174],
    ["tennis", 4, 2, [119, 220], [266, 261], [170, 125]],
  ],
  1262: [
    [114.9373, 165.6014, 0.3704174],
    ["tennis", 4, 2, [91, 230], [242, 281], [176, 106]],
  ],
  959: [
    [36.2273, 184.0214, 0.3704174],
    ["badminton", 4, 2, [119, 196], [255, 242], [161, 142]],
  ],
  957: [
    [141.1897, 483.1678, 0.7408348],
    ["basket", 7, 2, [118, 192], [263, 232], [143, 133]],
    ["basket", 4, 1, [145, 220], [234, 245], [156, 202]],
  ],
  958: [
    marineCourts.frame,
    ...marineCourts.banks.map(({grid,ring}) => ["basket",...grid,ring[0],ring[1],ring[3]]),
  ],
  1234: [
    [-206.2138, 574.7107, 0.1852087],
    ["basket", 3, 1, [72, 193], [344, 204], [84, 93]],
    ["basket", 2, 1, [151, 320], [330, 327], [163, 216]],
  ],
};
const white = 0xf5f1dc,
  grass = 0x689363,
  chalk = 0.23;
const rect = (x, z, w, l) => [
  [x - w / 2, z - l / 2],
  [x + w / 2, z - l / 2],
  [x + w / 2, z + l / 2],
  [x - w / 2, z + l / 2],
];
function stroke(
  d,
  name,
  pts,
  width = chalk,
  y = 0.74,
  col = white,
  loop = false,
) {
  if (loop) pts = [...pts, pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x, z] = pts[i - 1],
      [u, v] = pts[i],
      l = Math.hypot(u - x, v - z);
    if (!l) continue;
    const a = (-(v - z) * width) / (2 * l),
      b = ((u - x) * width) / (2 * l);
    d.quad(
      name,
      col,
      [x + a, y, z + b],
      [u + a, y, v + b],
      [u - a, y, v - b],
      [x - a, y, z - b],
    );
  }
}
const arc = (x, z, r, from = 0, to = Math.PI * 2, n = 48) =>
  Array.from({ length: n + 1 }, (_, i) => [
    x + r * Math.cos(from + ((to - from) * i) / n),
    z + r * Math.sin(from + ((to - from) * i) / n),
  ]);
function stadium(r, halfStraight) {
  return [
    ...arc(0, halfStraight, r, 0, Math.PI, 56),
    ...arc(0, -halfStraight, r, Math.PI, Math.PI * 2, 56),
  ];
}
function pitch(d, width, length, artificial, fixtures) {
  d.flat(
    "足球草坪",
    artificial ? 0x64947a : grass,
    rect(0, 0, width, length),
    0.63,
  );
  for (let i = 0; i < 10; i += 2)
    d.flat(
      "草坪修剪条带",
      artificial ? 0x6c9a7b : 0x749b68,
      rect(0, -length / 2 + ((i + 0.5) * length) / 10, width, length / 10),
      0.66,
    );
  const name = "足球边线及禁区";
  stroke(d, name, rect(0, 0, width, length), chalk, 0.74, white, true);
  stroke(d, name, [
    [-width / 2, 0],
    [width / 2, 0],
  ]);
  stroke(d, name, arc(0, 0, 9.15));
  d.flat(name, white, arc(0, 0, 0.27), 0.75);
  for (const sign of [-1, 1]) {
    const z = (sign * length) / 2;
    for (const [w, reach] of [
      [40.32, 16.5],
      [18.32, 5.5],
    ])
      stroke(d, name, [
        [-w / 2, z],
        [-w / 2, z - sign * reach],
        [w / 2, z - sign * reach],
        [w / 2, z],
      ]);
    d.flat(name, white, arc(0, z - sign * 11, 0.23), 0.75);
    const theta = Math.asin(5.5 / 9.15);
    stroke(
      d,
      name,
      arc(
        0,
        z - sign * 11,
        9.15,
        sign === 1 ? Math.PI + theta : theta,
        sign === 1 ? 2 * Math.PI - theta : Math.PI - theta,
      ),
    );
    for (const x of [-3.66, 3.66]) {
      fixtures.rod("球门", white, [x, 0.63, z], [x, 3.07, z], 0.12);
      fixtures.rod("球门后撑", 0x8faca1, [x, 3.07, z], [x, 0.65, z + sign * 2], 0.075);
    }
    fixtures.rod("球门", white, [-3.66, 3.07, z], [3.66, 3.07, z], 0.12);
    for (const side of [-1, 1]) {
      const x = (side * width) / 2;
      stroke(
        d,
        name,
        arc(
          x,
          z,
          1,
          Math.atan2(-sign, 0),
          Math.atan2(0, -side) + (side === 1 && sign === 1 ? -2 * Math.PI : 0),
          10,
        ),
      );
    }
  }
}
function futsal(d, w, l, fixtures) {
  const key = "五人制场线";
  const ends = [-1, 1];
  d.flat("人工草面", 0x488161, rect(0, 0, w + 1.5, l + 1.5), 0.63);
  for (let i = 0; i < 8; i += 2)
    d.flat("草面拼幅", 0x538c65, rect(0, ((i - 3.5) * l) / 8, w, l / 8), 0.66);
  stroke(d, key, rect(0, 0, w, l), 0.16, 0.75, white, true);
  stroke(
    d,
    key,
    [
      [-w / 2, 0],
      [w / 2, 0],
    ],
    0.16,
  );
  stroke(d, key, arc(0, 0, 3), 0.16);
  const halfGoal = 1.5,
    radius = 6;
  for (const sign of ends) {
    const z = (sign * l) / 2;
    const penalty = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i * Math.PI) / 32;
      penalty.push([
        -halfGoal - radius * Math.cos(a),
        z - sign * radius * Math.sin(a),
      ]);
    }
    for (let i = 16; i >= 0; i--) {
      const a = (i * Math.PI) / 32;
      penalty.push([
        halfGoal + radius * Math.cos(a),
        z - sign * radius * Math.sin(a),
      ]);
    }
    stroke(d, key, penalty, 0.16);
    for (const dist of [6, 10])
      d.flat(key, white, arc(0, z - sign * dist, 0.13), 0.77);
    for (const side of ends) {
      const x = side * halfGoal;
      fixtures.rod("五人制球门立柱", white, [x, 0.65, z], [x, 2.65, z], 0.075);
      fixtures.rod("球门后框", 0x91a89b, [x, 2.65, z], [x, 0.65, z + sign * 1], 0.055);
    }
    fixtures.rod(
      "五人制球门横梁",
      white,
      [-halfGoal, 2.65, z],
      [halfGoal, 2.65, z],
      0.075,
    );
    for (let i = 0; i <= 8; i++) {
      const x = -halfGoal + (2 * halfGoal * i) / 8;
      fixtures.rod("球门网绳", 0xabc0ad, [x, 2.62, z], [x, 0.68, z + sign], 0.026, 4);
    }
    for (let i = 1; i <= 3; i++)
      fixtures.rod(
        "球门网绳",
        0xabc0ad,
        [-halfGoal, 0.65 + i * 0.5, z + sign * (1 - i / 4)],
        [halfGoal, 0.65 + i * 0.5, z + sign * (1 - i / 4)],
        0.026,
        4,
      );
  }
}
function track(d, artificial, fixtures) {
  const r = 36.5,
    half = 42.195;
  d.flat("跑道缓冲区", 0xc4ac90, stadium(r + 10.6, half), 0.45);
  d.flat("塑胶环形跑道", 0xb96b53, stadium(r + 9.76, half), 0.51);
  d.flat("内场端区", 0x82a48a, stadium(r, half), 0.56);
  for (let lane = 0; lane <= 8; lane++)
    stroke(
      d,
      "八道分道线",
      stadium(r + lane * 1.22, half),
      0.16,
      0.7,
      white,
      true,
    );
  stroke(
    d,
    "终点线",
    [
      [r, half],
      [r + 9.76, half],
    ],
    0.24,
    0.72,
  );
  // Stagger advances by one full lap's added circumference at each lane.
  for (let lane = 0; lane < 8; lane++) {
    const angle =
      (lane === 0 ? 0 : (lane * 1.22 - 0.1) * Math.PI * 2) /
      (r + lane * 1.22 + 0.2);
    stroke(
      d,
      "分道起跑线",
      [
        [
          (r + lane * 1.22) * Math.cos(angle),
          half + (r + lane * 1.22) * Math.sin(angle),
        ],
        [
          (r + (lane + 1) * 1.22) * Math.cos(angle),
          half + (r + (lane + 1) * 1.22) * Math.sin(angle),
        ],
      ],
      0.21,
      0.72,
    );
  }
  pitch(d, 68, 105, artificial, fixtures);
}
function court(d, type, fixtures) {
  const [w, l] = {
      tennis: [10.97, 23.77],
      basket: [15, 28],
      badminton: [6.1, 13.4],
      pickle: [6.1, 13.41],
    }[type],
    paint =
      type === "tennis"
        ? 0x52859a
        : type === "basket"
          ? 0x699692
          : type === "pickle"
            ? 0x589e83
            : 0xb98464;
  d.flat("球场面层", paint, rect(0, 0, w + 1.6, l + 2.6), 0.56);
  const lines=courtPaint(d,type,w+1.6,l+2.6,paint);
  stroke(lines, "场地边线", rect(0, 0, w, l), 0.17, 0.71, white, true);
  if (type === "basket") {
    stroke(lines, "篮球中线", [
      [-w / 2, 0],
      [w / 2, 0],
    ]);
    stroke(lines, "中圈", arc(0, 0, 1.8));
    for (const s of [-1, 1]) {
      stroke(
        lines,
        "限制区",
        rect(0, s * (l / 2 - 2.9), 4.9, 5.8),
        0.16,
        0.72,
        white,
        true,
      );
      stroke(
        lines,
        "罚球弧",
        arc(
          0,
          s * (l / 2 - 5.8),
          1.8,
          s === 1 ? Math.PI : 0,
          s === 1 ? 2 * Math.PI : Math.PI,
        ),
      );
      const z = s * (l / 2 - 1.575),
        edge = 6.6,
        theta = Math.acos(edge / 6.75);
      const a = arc(
        0,
        z,
        6.75,
        s === 1 ? Math.PI + theta : theta,
        s === 1 ? 2 * Math.PI - theta : Math.PI - theta,
      );
      stroke(
        lines,
        "三分线",
        [[a[0][0], (s * l) / 2], ...a, [a.at(-1)[0], (s * l) / 2]],
        0.17,
      );
      fixtures.rod(
        "篮架",
        0x59716f,
        [0, 0.56, s * (l / 2 + 1)],
        [0, 3.7, s * (l / 2 + 0.8)],
        0.13,
      );
      fixtures.rod(
        "篮架",
        0x59716f,
        [0, 3.7, s * (l / 2 + 0.8)],
        [0, 3.7, s * (l / 2 - 1.2)],
        0.1,
      );
      fixtures.box(
        "篮板",
        0xd8ddd1,
        -0.91,
        0.91,
        3.45,
        4.5,
        s * (l / 2 - 1.2) - 0.06,
        s * (l / 2 - 1.2) + 0.06,
      );
      stroke(fixtures, "篮圈", arc(0, z, 0.26), 0.075, 3.61, 0xae603f);
    }
  } else {
    const h = type === "badminton" ? 1.55 : type === "pickle" ? 0.91 : 1.07;
    const singles = type === "tennis" ? 8.23 : type === "badminton" ? 5.18 : w,
      service = type === "tennis" ? 6.4 : type === "badminton" ? 1.98 : 2.13;
    for (const s of [-1, 1]) {
      if (singles < w)
        stroke(
          lines,
          "单打边线",
          [
            [(s * singles) / 2, -l / 2],
            [(s * singles) / 2, l / 2],
          ],
          0.14,
        );
      stroke(
        lines,
        "发球线",
        [
          [-(type === "tennis" ? singles : w) / 2, s * service],
          [(type === "tennis" ? singles : w) / 2, s * service],
        ],
        0.15,
      );
      stroke(
        lines,
        "中线",
        [
          [0, s * service],
          [0, type === "tennis" ? 0 : (s * l) / 2],
        ],
        0.14,
      );
      if (type === "badminton")
        stroke(
          lines,
          "双打后发球线",
          [
            [-w / 2, s * (l / 2 - 0.76)],
            [w / 2, s * (l / 2 - 0.76)],
          ],
          0.14,
        );
      fixtures.rod(
        "网柱",
        0x52645d,
        [s * (w / 2 + 0.5), 0.55, 0],
        [s * (w / 2 + 0.5), 0.56 + h, 0],
        0.08,
      );
    }
    const x = w / 2 + 0.48;
    fixtures.quad(
      "球网",
      0x667d73,
      [-x, 0.74, 0],
      [x, 0.74, 0],
      [x, 0.56 + h, 0],
      [-x, 0.56 + h, 0],
    );
    fixtures.rod("网带", white, [-x, 0.56 + h, 0], [x, 0.56 + h, 0], 0.053);
  }
  return lines;
}
const courtBoundaries = marineCourts.courts.map(c => c.runs.flat());
export function onMarineCourt([x, y]) {
  const [left, top, step] = marineCourts.frame;
  const point = [(x - left) / step, (top - y) / step];
  return courtBoundaries.some(ring => insideRing(point, ring));
}
function addCourtWalls(f, group, context, toWorld) {
  const [left, top, step] = marineCourts.frame;
  const position = ([x, y]) => toWorld([left + x * step, top - y * step]);
  for (const court of marineCourts.courts.filter(c => c.id === f.id)) {
    for (const [runIndex, points] of court.runs.entries()) {
      for (let i = 1; i < points.length; i++) {
        const a = position(points[i - 1]), b = position(points[i]);
        const length = a.distanceTo(b), axis = b.clone().sub(a).normalize();
        const draft = new MeshDraft((x, y, z) => new T.Vector3(
          a.x + x * axis.x - z * axis.z, y, a.z + x * axis.z + z * axis.x,
        ));
        draft.box("球场围墙墙基", 0xb6a88e, 0, length, 0.15, 1.18, -0.21, 0.21);
        draft.box("球场围墙压顶", 0xd0c4ac, 0, length, 1.18, 1.29, -0.25, 0.25);
        for (const y of [1.64, 2.09, 2.55, 3.02])
          draft.box("围栏横杆", 0x506b61, 0, length, y, y + 0.055, -0.04, 0.04);
        const bays = Math.ceil(length / 3);
        for (let k = 0; k <= bays; k++) {
          const x = length * k / bays;
          draft.box("球场围栏立柱", 0x456558, x - 0.068, x + 0.068, 1.28, 3.14, -0.068, 0.068);
          if (k < bays) {
            const mid = x + length / bays / 2;
            draft.box("球场围栏竖杆", 0x688473, mid - 0.025, mid + 0.025, 1.28, 3.02, -0.025, 0.025);
          }
        }
        const ends = [];
        if (i === 1 && runIndex === 0) ends.push(0);
        if (i === points.length - 1 && runIndex === court.runs.length - 1) ends.push(length);
        for (const x of ends) {
          draft.box("球场入口门柱", 0xa98e76, x - 0.25, x + 0.25, 0.25, 2.95, -0.25, 0.25);
          draft.box("门柱石帽", 0xd9cfb7, x - 0.30, x + 0.30, 2.95, 3.11, -0.30, 0.30);
        }
        draft.finish(group, context, f);
      }
    }
  }
}
export function buildSports(f, context, toWorld, plane) {
  const measured = surveySites.get(f.id);
  const layout = f.pitchAnchors ? [null, ["track", 1, 1, ...f.pitchAnchors]] : layouts[f.id];
  if (!layout && !measured?.banks) return false;
  const group = new T.Group();
  group.name = f.name + " #" + f.id;
  const equipment = new T.Group();
  equipment.name = f.name + "场上设施 #" + f.id;
  equipment.userData.upperLayer = true;
  group.userData = {
    id: f.id,
    kind: "sport",
    source: "浙江大学校园地图与场馆资料",
  };
  const [crop, ...legacyBanks] = layout || [];
  const banks = measured
    ? measured.banks.map((b) => [
        f.id === "70000058" ? "pickle" : "futsal",
        ...b,
      ])
    : legacyBanks;
  const raw = measured
    ? (p) => mapPoint(measured.frame, p)
    : crop ? ([x, y]) => [crop[0] + x * crop[2], crop[1] - y * crop[2]] : p => p;
  // The independent ground owns both coloured pads of #958, including their setbacks.
  for (const rings of f.id === "958" ? [] : f.pitchAnchors ? [f.groundFootprint] : f.polys) {
    const obj = new T.Mesh(plane(rings), context.mat(0xb0ba98, false));
    obj.name = "场地边缘";
    obj.position.y = 0.38;
    obj.userData = { id: f.id };
    group.add(obj);
    context.pickables.push(obj);
  }
  for (const [bankIndex, [type, cols, rows, A, B, C]] of banks.entries()) {
    const a = raw(A),
      b = raw(B),
      c = raw(C),
      frame = measuredFrame(toWorld, a, b, c);
    const width = toWorld(a).distanceTo(toWorld(b)),
      depth = toWorld(a).distanceTo(toWorld(c));
    let playingSurface = group;
    if (f.id === "958") {
      const bank = marineCourts.banks[bankIndex];
      const pad = [...context.ground.features.values()].find(surface => surface.name === bank.label + "场坪");
      playingSurface = new T.Group();
      playingSurface.name = bank.label + " · 场地与划线";
      playingSurface.userData.groundId = pad.id;
      group.add(playingSurface);
    }
    const base = new MeshDraft(frame);
    if (type !== "track" && f.id !== "958")
      base.flat(
        "围场铺装",
        type === "basket" ? 0xc58469 : 0x839f80,
        [
          [0, 0],
          [width, 0],
          [width, depth],
          [0, depth],
        ],
        0.49,
      );
    base.finish(group, context, f);
    const [w, l] = {
      futsal: [20, 40],
      track: [68, 105],
      football: [68, 105],
      tennis: [12.7, 27],
      basket: [16.7, 30.8],
      badminton: [7.7, 16],
      pickle: [7.7, 16],
    }[type];
    for (let col = 0; col < cols; col++)
      for (let row = 0; row < rows; row++) {
        const scale = type === "futsal" ? 1 : Math.min(width / cols / w, depth / rows / l);
        const field = new MeshDraft((x, y, z) =>
          frame(
            ((col + 0.5) * width) / cols + x * scale,
            y,
            ((row + 0.5) * depth) / rows + z * scale,
          ),
        );
        const fixtures = new MeshDraft(field.frame);
        let lines;
        if (type === "futsal") futsal(field, width / cols - 2.8, depth / rows - 3.4, fixtures);
        else if (type === "track") track(field, f.id === "956", fixtures);
        else if (type === "football") pitch(field, 64, 100, true, fixtures);
        else lines=court(field, type, fixtures);
        fixtures.finish(equipment, context, f);
        field.finish(playingSurface, context, f);
        lines?.finish(playingSurface.children.at(-1));
      }
  }
  addCourtWalls(f, equipment, context, toWorld);
  if (equipment.children.length) context.root.add(equipment);
  context.root.add(group);
  if (measured)
    context.detailBounds.set(f.id, new T.Box3().setFromObject(group));
  return true;
}
