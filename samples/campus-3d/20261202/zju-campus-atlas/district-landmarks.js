import * as T from "three";
import { measuredFrame, MeshDraft } from "./mesh-draft.js";
import { memorialPavilion } from "./heritage.js";
import { drawTree } from "./planting.js";

export function drawMarineHall(d, w, l, h) {
  // The dark large-span envelope is visibly distinct from the adjacent arched trial hall.
  const eave = h + 0.75,
    doorA = w * 0.67,
    doorB = w * 0.85;
  d.box("海洋厅混凝土基座", 0xaaa99f, 0, w, 0.14, 0.7, 0, l);
  d.box("装卸口左侧墙", 0x787d80, 0, doorA, 0.7, eave, 0, 0.35);
  d.box("装卸口右侧墙", 0x787d80, doorB, w, 0.7, eave, 0, 0.35);
  d.box("装卸口上梁", 0x72787b, doorA, doorB, h * 0.55, eave, 0, 0.35);
  d.box("装卸口内退卷门", 0x576064, doorA, doorB, 0.7, h * 0.55, 0.8, 0.99);
  for (let y = 1; y < h * 0.55; y += 0.52)
    d.box("卷门横槽", 0x6c7577, doorA, doorB, y, y + 0.08, 0.72, 0.81);
  d.box(
    "大门外挑雨棚",
    0x727a79,
    doorA - 0.48,
    doorB + 0.48,
    h * 0.55,
    h * 0.55 + 0.27,
    -1.44,
    0.14,
  );
  d.box(
    "侧边人员入口",
    0x4d5f61,
    w * 0.91,
    w * 0.91 + 1.15,
    0.7,
    3.05,
    -0.12,
    0,
  );
  for (const x of [0, w - 0.32])
    d.box("海洋厅端墙", 0x82888a, x, x + 0.32, 0.7, eave, 0, l);
  d.box("厅后墙", 0x858b8d, 0, w, 0.7, eave, l - 0.34, l);
  for (let x = 1; x < w - 1; x += 3.25) {
    if (x < doorA || x > doorB)
      d.box("大跨厅立面竖缝", 0x666d71, x, x + 0.19, 0.72, eave, -0.12, 0.01);
  }
  for (const x of [0, w]) {
    const side = x === 0 ? -1 : 1;
    for (let z = 0.75; z < l - 2; z += 4.1) {
      d.quad(
        "厅侧高位采光窗",
        0x50646a,
        [x + 0.06 * side, h * 0.65, z],
        [x + 0.06 * side, h * 0.65, z + 3.28],
        [x + 0.06 * side, h * 0.83, z + 3.28],
        [x + 0.06 * side, h * 0.83, z],
      );
      d.rod(
        "端墙竖肋",
        0x747b7c,
        [x + side * 0.12, 0.7, z],
        [x + side * 0.12, eave, z],
        0.12,
        4,
      );
    }
  }
  for (const z of [-0.3, l + 0.3]) {
    d.quad(
      "海洋试验厅低坡跨屋面",
      z < 0 ? 0xb6b9bb : 0xa8adb0,
      [-0.35, eave, z],
      [w + 0.35, eave, z],
      [w + 0.35, eave + 0.85, l * 0.5],
      [-0.35, eave + 0.85, l * 0.5],
    );
    for (let x = 0.3; x < w; x += 1.8)
      d.rod(
        "纵向金属立缝",
        0xa4a8aa,
        [x, eave + 0.035, z],
        [x, eave + 0.885, l * 0.5],
        0.056,
        4,
      );
  }
}

const refs = {
  1320: [393.7812, 233.2557, 0.18520870375],
  1152: [-1160.9453, 184.7928, 0.740834815],
  934: [327.6673, 115.9314, 0.3704174075],
};
function crop(id, world) {
  const [left, top, step] = refs[id];
  return ([x, z]) => world([left + x * step, top - z * step]);
}
function block(ctx, f, group, map, a, b, c, build) {
  const frame = measuredFrame(map, a, b, c),
    d = new MeshDraft(frame);
  build(d, map(a).distanceTo(map(b)), map(a).distanceTo(map(c)));
  d.finish(group, ctx, f);
}
function plannedArts(f, parent, ctx, map) {
  const plaza = new T.Group(),
    canopy = new T.Group();
  plaza.name = "文化艺术中心 · 规划广场";
  canopy.name = "规划广场植栽";
  canopy.userData.upperLayer = true;
  const ground = new MeshDraft((x, y, z) => new T.Vector3(x, y, z)),
    trees = new MeshDraft(ground.frame);
  const ring = (path) => path.map(map).map((v) => [v.x, v.z]);
  ground.flat(
    "规划中心浅色铺地",
    0xd3cebb,
    ring([
      [104, 198],
      [163, 117],
      [218, 134],
      [248, 119],
      [308, 130],
      [324, 156],
      [304, 209],
      [242, 282],
      [176, 251],
      [190, 230],
    ]),
    0.27,
  );
  for (const border of [
    [
      [209, 196],
      [270, 218],
      [265, 226],
      [204, 206],
    ],
    [
      [249, 258],
      [271, 228],
      [277, 232],
      [256, 262],
    ],
    [
      [150, 166],
      [175, 132],
      [190, 137],
      [165, 173],
    ],
  ])
    ground.flat("规划广场种植带", 0x98a87c, ring(border), 0.34);
  for (const [a, b, n] of [
    [[181, 189], [211, 145], 7],
    [[201, 207], [259, 227], 7],
    [[184, 258], [220, 272], 6],
  ]) {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        p = map([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      drawTree(trees, p.x, p.z, 0.34, 4.4, false, i);
    }
  }
  ground.finish(plaza, ctx, f);
  trees.finish(canopy, ctx, f);
  ctx.root.add(plaza, canopy);
  block(ctx, f, parent, map, [225, 187], [292, 212], [254, 146], (d, w, l) => {
    const ellipse = (t, s, y, shift = 0) => [
      w * (0.5 + s * 0.5 * Math.cos(t)) + shift,
      y,
      l * (0.5 + s * 0.5 * Math.sin(t)),
    ];
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI) / 32,
        b = ((i + 1) * Math.PI) / 32;
      const lip = (t) => 12.5 + 2.2 * Math.cos(t);
      if (i % 3 === 0)
        d.rod(
          "圆厅外壳竖向分格",
          0xa9a294,
          ellipse(a, 0.944, 0.55),
          ellipse(a, 1.004, lip(a) - 0.16),
          0.14,
          5,
        );
      d.quad(
        "圆厅下部环窗",
        0x8e9b97,
        ellipse(a, 0.948, 0.52),
        ellipse(b, 0.948, 0.52),
        ellipse(b, 0.963, 3.9),
        ellipse(a, 0.963, 3.9),
      );
      d.quad(
        "规划圆厅弧墙",
        0xb5aea0,
        ellipse(a, 0.94, 0.35),
        ellipse(b, 0.94, 0.35),
        ellipse(b, 1, lip(b)),
        ellipse(a, 1, lip(a)),
      );
      d.quad(
        "环形外壳",
        0xdad4c7,
        ellipse(a, 1, lip(a)),
        ellipse(b, 1, lip(b)),
        ellipse(b, 0.86, lip(b) + 1),
        ellipse(a, 0.86, lip(a) + 1),
      );
      d.quad(
        "圆厅浅拱盖",
        0xe5e1d6,
        ellipse(a, 0.86, lip(a) + 1),
        ellipse(b, 0.86, lip(b) + 1),
        ellipse(b, 0.7, 15.8),
        ellipse(a, 0.7, 15.8),
      );
    }
    d.flat(
      "圆厅顶面",
      0xddd8cc,
      Array.from({ length: 64 }, (_, i) => {
        const p = ellipse((i * Math.PI) / 32, 0.7, 0);
        return [p[0], p[2]];
      }),
      15.8,
    );
  });
  for (const [a, b, c, court] of [
    [[128, 182], [158, 193], [166, 139], false],
    [[108, 201], [173, 229], [121, 183], false],
    [[181, 248], [218, 265], [209, 215], true],
  ])
    block(ctx, f, parent, map, a, b, c, (d, w, l) => {
      const wings = court
        ? [
            [0, w, 0, l * 0.22],
            [0, w, l * 0.76, l],
            [0, w * 0.24, l * 0.22, l * 0.76],
            [w * 0.76, w, l * 0.22, l * 0.76],
          ]
        : [[0, w, 0, l]];
      for (const [x, u, z, v] of wings) {
        d.box("文化中心规划配楼", 0xb7a28d, x, u, 0.36, 5.8, z, v);
        d.box(
          "配楼浅色檐口",
          0xd5c7ae,
          x - 0.22,
          u + 0.22,
          5.8,
          6.14,
          z - 0.22,
          v + 0.22,
        );
      }
    });
}
export function districtLandmark(f, parent, ctx, world) {
  if (f.id === "1320") {
    const map = crop(1320, world),
      center = map([209, 232]);
    const frame = (x, y, z) => center.clone().add(new T.Vector3(x, y, z));
    const d = new MeshDraft(frame);
    memorialPavilion(d);
    d.finish(parent, ctx, f);
    const steps = new MeshDraft((x, y, z) => new T.Vector3(x, y, z));
    for (let i = 0; i < 17; i++) {
      const t = i / 16,
        pt = map([207 + 93 * (t * t * (3 - 2 * t)), 241 + 94 * t]);
      steps.box(
        "纪念亭石径踏步",
        0xc4c5b8,
        pt.x - 0.72,
        pt.x + 0.72,
        0.12,
        0.24,
        pt.z - 0.22,
        pt.z + 0.22,
      );
    }
    const path = new T.Group();
    path.name = "西迁纪念亭前石径";
    steps.finish(path, ctx, f);
    ctx.root.add(path);
    ctx.entranceViews.set(f.id, {
      center: frame(0, 3.6, 0),
      look: new T.Vector3(0.5, 0.44, 0.9).normalize(),
      width: 19,
      minHeight: 14,
      distance: 2300,
    });
  } else if (f.id === "1152") {
    parent.name = "文化艺术中心 · 校图规划 #1152";
    plannedArts(f, parent, ctx, crop(1152, world));
    parent.userData.upperLayer = true;
  } else return false;
  parent.userData.reference = f.source;
  return true;
}

export function stadiumBeds(f, ctx, world) {
  const [a,b,,c] = f.groundFootprint[0];
  const frame = measuredFrame(world,a,b,c);
  const width = world(a).distanceTo(world(b)), length = world(a).distanceTo(world(c));
  const group = new T.Group(), d = new MeshDraft(frame);
  group.name = "看台两段绿化带";
  for (const [start,end] of [[0.04,0.35],[0.66,0.97]]) {
    const lo = length*start, hi = length*end;
    d.box("看台绿篱植床",0x8da16d,width+0.8,width+4.9,0.16,0.33,lo,hi);
    for (let z=lo+1.4;z<hi-1;z+=2.8)
      d.box("修剪绿篱",0x658055,width+1.4,width+4.3,0.33,1.12,z-0.85,z+0.85);
  }
  d.finish(group,ctx,f);
  ctx.root.add(group);
}

export function theatreGarden(f, ctx, world) {
  const map = crop(934, world),
    group = new T.Group();
  group.name = "剧场与月牙楼之间的庭园";
  const d = new MeshDraft((x, y, z) => new T.Vector3(x, y, z)),
    plants = new MeshDraft(d.frame),
    treeGroup = new T.Group();
  treeGroup.name = "剧场庭园树冠";
  treeGroup.userData.upperLayer = true;
  // Court across the entrance, including the curved clipped hedges in the IMAP illustration.
  const plots = [
    [
      [267, 69],
      [343, 88],
      [323, 132],
      [260, 119],
    ],
    [
      [65, 290],
      [79, 286],
      [89, 307],
      [77, 313],
    ],
    [
      [125, 354],
      [136, 345],
      [150, 358],
      [140, 364],
    ],
  ];
  for (const loop of plots) {
    const r = loop.map(map).map((p) => [p.x, p.z]);
    d.flat("剧场植床石缘", 0xc2b89f, r, 0.42);
    const mid = r.reduce(
      ([a, b], [x, z]) => [a + x / r.length, b + z / r.length],
      [0, 0],
    );
    d.flat(
      "剧场草坪",
      0x92a879,
      r.map(([x, z]) => [x * 0.94 + mid[0] * 0.06, z * 0.94 + mid[1] * 0.06]),
      0.49,
    );
  }
  for (const [cx, cy, rx, ry] of [
    [290, 93, 11, 9],
    [315, 108, 12, 7],
  ]) {
    const path = Array.from({ length: 21 }, (_, i) =>
      map([
        cx + rx * Math.cos((i * Math.PI) / 10),
        cy + ry * Math.sin((i * Math.PI) / 10),
      ]),
    );
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      d.rod("庭园曲线矮篱", 0x667c52, [a.x, 0.83, a.z], [b.x, 0.83, b.z], 0.45);
    }
  }
  for (const [x, z] of [
    [152, 66],
    [169, 63],
    [190, 64],
    [204, 76],
  ]) {
    const p = map([x, z]);
    drawTree(plants, p.x, p.z, 0.41, 3.3, false, x);
  }
  d.finish(group, ctx, f);
  plants.finish(treeGroup, ctx, f);
  ctx.root.add(group, treeGroup);
}

export function fieldRooms(d, w, l) {
  const height = 3.05,
    bays = Math.max(3, Math.round(w / 3.4)),
    pitch = w / bays;
  d.box("场边小房墙身", 0xb8b6a8, 0, w, 0.24, height, 0, l);
  for (let i = 0; i < bays; i++) {
    const x = i * pitch;
    d.box("各间独立门", 0x626e6c, x + 0.25, x + 1.11, 0.31, 2.42, -0.085, 0);
    d.box(
      "小房沿路窗",
      0x647e82,
      x + pitch * 0.52,
      x + pitch * 0.9,
      1.2,
      2.27,
      -0.085,
      0,
    );
  }
  d.quad(
    "看台后浅蓝单坡屋顶",
    0x8cb4be,
    [-0.35, height + 0.14, -0.42],
    [w + 0.35, height + 0.14, -0.42],
    [w + 0.35, height + 0.54, l + 0.24],
    [-0.35, height + 0.54, l + 0.24],
  );
  for (let x = 0.2; x < w; x += 1.2)
    d.rod(
      "小房屋面立缝",
      0x9cbfc6,
      [x, height + 0.17, -0.42],
      [x, height + 0.57, l + 0.24],
      0.045,
      4,
    );
}
export function constructionBoundary(f, ctx, world) {
  const group = new T.Group(),
    d = new MeshDraft((x, y, z) => new T.Vector3(x, y, z));
  group.name = f.name + " · 工程边界示意";
  for (const [ring] of f.polys) {
    for (let i = 1; i < ring.length; i++) {
      const a = world(ring[i - 1]),
        b = world(ring[i]),
        n = Math.ceil(a.distanceTo(b) / 4);
      for (let j = 0; j < n; j++) {
        if (i === 1 && j === 0) continue;
        const p = a.clone().lerp(b, j / n),
          q = a.clone().lerp(b, (j + 1) / n);
        d.quad(
          "工程范围围挡",
          j % 3 === 0 ? 0x949c93 : 0xacb3a7,
          [p.x, 0.26, p.z],
          [q.x, 0.26, q.z],
          [q.x, 1.91, q.z],
          [p.x, 1.91, p.z],
        );
      }
    }
  }
  d.finish(group, ctx, f);
  ctx.root.add(group);
}


export function marineSideGarden(f,ctx,world){
  const map=([x,y])=>world([41.3662+x*.18520870375,113.4357-y*.18520870375]);
  const d=new MeshDraft((x,y,z)=>new T.Vector3(x,y,z)), plants=new MeshDraft(d.frame);
  const ground=new T.Group(),canopy=new T.Group();
  ground.name="海洋试验厅与球场间草带";canopy.name="场边行道树";canopy.userData.upperLayer=true;
  const ring=[[177,267],[310,37],[350,54],[203,292]];
  d.flat("场边长条绿地",0x92a875,ring.map(map).map(p=>[p.x,p.z]),.22);
  for(const [i,xy] of [[201,253],[220,211],[247,167],[270,126],[293,81],[320,42]].entries()){
    const p=map(xy);drawTree(plants,p.x,p.z,.22,6.3+(i%3)*.49,false,i);
  }
  d.finish(ground,ctx,f);plants.finish(canopy,ctx,f);ctx.root.add(ground,canopy);
}
