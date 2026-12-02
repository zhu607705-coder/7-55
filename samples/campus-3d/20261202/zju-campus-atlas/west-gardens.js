import * as T from "three";
import { libraryPlazaAxis } from "./landmarks.js";
import { MeshDraft } from "./mesh-draft.js";
import { drawTree } from "./planting.js";
import yuhuCourt from "./details/yuhu-forecourt.json";
import { yuhuPoint } from "./yuhu-site.js";

// Stone forecourt and garden circuit located on the same official 0.740835 m/pixel
// tile crop as the hall. Separate meshes keep the garden independent of its buildings.
export function westGardens(context, world) {
  const group = new T.Group();
  group.name = "西区中心湖与求是园";
  const draw = new MeshDraft((x, y, z) =>
    world([-343.8053 + x * 0.740834815, 266.1678 - z * 0.740834815], y), libraryPlazaAxis(world),
  );
  draw.flat(
    "求是园绿地",
    0x9caf82,
    [
      [114, 127],
      [153, 134],
      [192, 154],
      [213, 172],
      [278, 192],
      [335, 214],
      [310, 248],
      [292, 277],
      [269, 280],
      [244, 254],
      [222, 242],
      [171, 228],
      [137, 220],
      [111, 201],
      [98, 177],
    ],
    0.18,
  );
  draw.paved(
    "主殿前院石铺地",
    0xb5b5a9,
    [
      [130, 127],
      [207, 153],
      [172, 207],
      [150, 220],
      [107, 200],
      [104, 178],
    ],
    0.27,
  );
  // The northern portion overlaps the more detailed main-library forecourt (.21 m)
  // and its planted beds (.25 m); keep both visible above this broader garden survey.
  draw.paved(
    "书院广场",
    0xb0b8b4,
    [
      [199, 139],
      [315, 178],
      [301, 198],
      [179, 156],
    ],
    0.195,
  );
  function path(name, points, width, col, h) {
    const curve = new T.CatmullRomCurve3(
      points.map(([x, z]) => new T.Vector3(x, 0, z)),
      false,
      "centripetal",
    );
    const left = [],
      right = [];
    for (let i = 0; i <= 60; i++) {
      const p = curve.getPoint(i / 60),
        v = curve.getTangent(i / 60);
      left.push([p.x - (v.z * width) / 2, h, p.z + (v.x * width) / 2]);
      right.push([p.x + (v.z * width) / 2, h, p.z - (v.x * width) / 2]);
      if (i) draw.quad(name, col, left[i - 1], right[i - 1], right[i], left[i]);
    }
  }
  path(
    "环园步道",
    [
      [113, 135],
      [98, 144],
      [85, 165],
      [89, 194],
      [111, 211],
      [151, 222],
      [179, 225],
      [214, 238],
      [249, 253],
      [294, 264],
      [308, 252],
      [334, 210],
    ],
    4.0,
    0xbfb8a8,
    0.34,
  );
  path(
    "入园步道",
    [
      [334, 210],
      [310, 206],
      [282, 196],
      [247, 188],
      [200, 166],
      [182, 162],
    ],
    4.3,
    0xa9afa5,
    0.35,
  );
  path(
    "临水支径",
    [
      [111, 211],
      [97, 210],
      [78, 202],
      [70, 191],
    ],
    2.4,
    0xd1c8b1,
    0.35,
  );
  const treeBeds = new MeshDraft((x, y, z) => new T.Vector3(x, y, z));
  const trees = new MeshDraft(treeBeds.frame);
  for (const [i, [u, v, halfWidth, halfDepth]] of yuhuCourt.treePits.entries()) {
    const center = yuhuPoint([u, v]);
    const outline = inset => {
      const w = halfWidth * yuhuCourt.frameOrigin[2] - inset;
      const h = halfDepth * yuhuCourt.frameOrigin[2] - inset;
      const corner = .42;
      return [[-w+corner,-h],[w-corner,-h],[w,-h+corner],[w,h-corner],
        [w-corner,h],[-w+corner,h],[-w,h-corner],[-w,-h+corner]].map(([x,z])=>[center.x+x,center.z+z]);
    };
    const rim = outline(0);
    treeBeds.flat("树池浅灰石缘", 0xbab8a8, rim, .49);
    for (const [j, [x, z]] of rim.entries()) {
      const [nx, nz] = rim[(j+1) % rim.length];
      treeBeds.quad("树池侧石", 0x9b9b91, [x,.25,z], [nx,.25,nz], [nx,.49,nz], [x,.49,z]);
    }
    treeBeds.flat("树池种植土", 0x8e906e, outline(.2), .50);
    const offsets = i === 0 ? [-1.9, 1.9] : [0];
    for (const dx of offsets) {
      drawTree(trees, center.x+dx, center.z, .50, i === 0 ? 3.4 : 4.2, false, i+dx+7);
    }
  }
  const planting = {id: "yuhu-court-beds", name: "玉湖广场树池", kind: "green"};
  treeBeds.finish(group, {...context, pickables: []}, planting);
  const crowns = new T.Group();
  crowns.name = "玉湖广场庭树";
  crowns.userData.upperLayer = true;
  trees.finish(crowns, {...context, pickables: []}, planting);
  context.root.add(crowns);
  draw.finish(
    group,
    { ...context, mat: context.mat.bind(context), pickables: [] },
    { id: "west-garden", name: "求是园", kind: "green" },
  );
  return group;
}
