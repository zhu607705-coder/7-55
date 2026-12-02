import { bifengLongWalls } from "./bifeng-hall.js";
import { drawMarineHall, fieldRooms } from "./district-landmarks.js";
import { nanhuaCourtHeight, nanhuaHouse, nanhuaQuay } from "./heritage.js";
import { drawChemistryWing } from "./chemistry-wing.js";
import { drawLearningCenter, shoulderSetback, shoulderDrop } from "./learning-center.js";
import { drawTree } from "./planting.js";
import { buildWestLabGardens } from "./west-lab-gardens.js";
import { drawWestLabBridge, drawWestLabCourtFace, westLabCourts } from "./west-lab-court.js";
// Each span has three contacts measured at the ground, not at its roof corners.
import * as T from "three";
import { MeshDraft, measuredFrame } from "./mesh-draft.js";
import traces from "./details/zijingang-campus-traces.json";

function surveyPoint(frame, [u, v], world) {
  const [a, b, step] = frame.origin;
  if (frame.type === "illustration") return world([a + step * u, b - step * v]);
  return new T.Vector3(a + step * u, 0, -b + step * v);
}
const materials = {
  westlab: [0xb8ae99, 0x566066, 0xa69f90],
  marine: [0x8c9293, 0x445963, 0xb7babe],
  computing: [0xb28e87, 0x526873, 0xbba9bb],
  chemistry: [0xbfbcb0, 0x555e64, 0xdbd4c3],
  workshop: [0xa8a8a0, 0x53676b, 0x71a6b5],
  physics: [0xaa735d, 0x485e67, 0x646c70],
  faculty: [0xb69b78, 0x51656d, 0x8c8e8c],
  learning: [0xc8cbcb, 0x596c76, 0x5a6067],
  research: [0xb4a498, 0x526367, 0x777b7e],
  dorm: [0xb19680, 0x52636a, 0x9c9187],
  annex: [0xb0ada2, 0x56666a, 0xa7a294],
  garden: [0xd5d0bf, 0x5f5245, 0x555b5a],
};
function frontage(d, start, end, z, sign, h, rows, style, entry) {
  const [wall, pane] = materials[style],
    n = Math.max(
      2,
      Math.round((end - start) / (style === "workshop" ? 5.6 : 3.9)),
    );
  const pitch = (end - start) / n,
    base = 0.33,
    dy = (h - base) / rows;
  const face = (name, col, x0, x1, y0, y1, zz) =>
    d.quad(name, col, [x0, y0, zz], [x1, y0, zz], [x1, y1, zz], [x0, y1, zz]);
  const deep = style === "chemistry" || style === "physics",
    continuous = style === "dorm" || style === "workshop";
  for (let i = 0; i < n; i++) {
    const x = start + i * pitch,
      a = x + pitch * (continuous ? 0.09 : 0.19),
      b = x + pitch * (continuous ? 0.91 : 0.81);
    const portal = entry && i === Math.floor(n / 2);
    face("立面竖柱", wall, x, a, base, h, z);
    face("立面竖柱", wall, b, x + pitch, base, h, z);
    for (let floor = 0; floor < rows; floor++) {
      const foot = base + floor * dy,
        top = foot + dy,
        door = portal && floor === 0;
      const bottom = foot + (door ? 0 : dy * 0.2),
        head = top - 0.28;
      const zz = z + sign * (door ? 1.05 : deep ? 0.52 : 0.19);
      if (!door) face("窗下墙", wall, a, b, foot, bottom, z);
      face("层间梁", deep ? 0xb2a69a : wall, a, b, head, top, z);
      face(
        door ? "内退双扇门" : "竖向窗玻璃",
        door ? 0x354b4d : pane,
        a,
        b,
        bottom,
        head,
        zz,
      );
      for (const t of [a, b])
        d.quad(
          "窗洞侧壁",
          0x8f8575,
          [t, bottom, z],
          [t, bottom, zz],
          [t, head, zz],
          [t, head, z],
        );
      face(
        "门窗中梃",
        0x91978e,
        (a + b) / 2 - 0.045,
        (a + b) / 2 + 0.045,
        bottom,
        head,
        zz - sign * 0.06,
      );
      if (deep || door)
        face(
          "窗扇上亮",
          0x74868b,
          a + 0.11,
          b - 0.11,
          head - 0.5,
          head - 0.11,
          zz - sign * 0.035,
        );
    }
  }
  face("墙脚台基", 0x998f7c, start, end, 0.05, base, z);
}
function flatRoof(d, w, l, h, style) {
  const color = materials[style][2];
  d.box("分翼屋面", color, -0.2, w + 0.2, h - 0.15, h + 0.15, -0.2, l + 0.2);
  for (const z of [0, l - 0.3])
    d.box("屋面矮墙", color, 0, w, h + 0.15, h + 0.48, z, z + 0.3);
  if (style === "workshop") {
    d.box(
      "车间抬高采光跨",
      0x779da5,
      0.7,
      w - 0.7,
      h + 0.15,
      h + 1.95,
      l * 0.17,
      l - 0.7,
    );
    for (let i = l * 0.17 + 1; i < l - 1; i += 2.3)
      d.box(
        "金属屋面顺肋",
        0x98bdc5,
        0.55,
        w - 0.55,
        h + 1.95,
        h + 2.09,
        Math.max(i, l * 0.17),
        Math.max(i, l * 0.17) + 0.1,
      );
  } else if (style === "physics" || style === "chemistry") {
    for (let x = 1.7; x < w - 1; x += 3.9)
      d.box(
        "屋顶横格",
        0xb0af9e,
        x,
        x + 0.24,
        h + 0.16,
        h + 0.79,
        0.55,
        l - 0.55,
      );
    if (style === "physics")
      d.box(
        "屋顶浅色采光带",
        0x9baaa9,
        w * 0.12,
        w * 0.88,
        h + 0.81,
        h + 1.1,
        l * 0.46,
        l * 0.6,
      );
  } else if (style === "dorm") {
    d.box(
      "宿舍梯间出屋面",
      0x928c80,
      w * 0.2,
      w * 0.77,
      h + 0.15,
      h + 0.9,
      l * 0.36,
      l * 0.6,
    );
  }
}

function glazedBay(d, pos, group, f, context, w, h) {
  const a = w * 0.08,
    b = w * 0.92,
    bottom = 0.48,
    head = h - 0.48;
  const front = -3.15,
    toe = -1.36,
    pts = [],
    geom = new T.BufferGeometry();
  const panel = (A, B, C, D) => {
    for (const p of [A, B, C, A, C, D]) pts.push(...pos(...p).toArray());
  };
  panel([a, bottom, toe], [b, bottom, toe], [b, head, front], [a, head, front]);
  for (const x of [a, b])
    panel([x, bottom, 0], [x, bottom, toe], [x, head, front], [x, head, 0]);
  geom.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  const mesh = new T.Mesh(
    geom,
    new T.MeshBasicMaterial({
      color: 0x79a6af,
      transparent: true,
      opacity: 0.5,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  mesh.name = "金工外挑折面玻璃";
  mesh.userData = { id: f.id, kind: f.kind };
  group.add(mesh);
  context.pickables.push(mesh);
  d.box(
    "玻璃挑檐压边",
    0xb8c5c0,
    a - 0.18,
    b + 0.18,
    head,
    head + 0.4,
    front - 0.18,
    0.2,
  );
  const n = Math.ceil((b - a) / 2.8);
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n;
    d.rod("外挑幕墙竖梃", 0x879793, [x, bottom, toe], [x, head, front], 0.11);
    if (i % 2 === 0)
      d.rod(
        "外挑玻璃撑臂",
        0x969f92,
        [x, head - 1.3, 0.05],
        [x, head, front],
        0.09,
      );
  }
  for (const t of [0, 0.35, 0.7, 1]) {
    const y = bottom + t * (head - bottom),
      z = toe + t * (front - toe);
    d.rod("幕墙横框", 0x9aa8a2, [a, y, z], [b, y, z], 0.075);
  }
}
// Project the actual vertices to fit both the forward portico and the farthest wing.
function frameElevation(group, look) {
  const right = new T.Vector3(0, 1, 0).cross(look).normalize();
  const up = look.clone().cross(right);
  const bounds = new T.Box3();
  const vertex = new T.Vector3(), projected = new T.Vector3();
  group.updateWorldMatrix(true, true);
  group.traverse((mesh) => {
    const positions = mesh.geometry?.getAttribute("position");
    if (!positions) return;
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      bounds.expandByPoint(projected.set(vertex.dot(right), vertex.dot(up), vertex.dot(look)));
    }
  });
  const mid = bounds.getCenter(new T.Vector3()), size = bounds.getSize(new T.Vector3());
  const center = right.multiplyScalar(mid.x).addScaledVector(up, mid.y - size.y * 0.04).addScaledVector(look, mid.z);
  return {center, look, width: size.x * 1.18, minHeight: size.y * 1.35, distance: 3000};
}

export function buildTracedBuilding(f, group, context, world) {
  const spec = traces.buildings[f.id];
  if (!spec) return false;
  const ref = traces.frames[spec.frame],
    map = (p) => surveyPoint(ref, p, world);
  const labCourts = spec.style === "westlab" ? westLabCourts(spec, map) : null;
  let focus, elevationLook;
  for (const part of spec.parts) {
    const [a, b, c] = part.axes,
      w = map(a).distanceTo(map(b)),
      l = map(a).distanceTo(map(c)),
      pos = measuredFrame(map, a, b, c);
    const low = part.role.includes("低"),
      style = spec.style,
      rows = low ? 1 : part.role === "院侧连翼" ? spec.rows - 1 : spec.rows;
    const h =
      style === "workshop"
        ? part.role === "主车间"
          ? 9.3
          : 5.4
        : rows * (style === "learning" ? 4.05 : 3.2);
    const turnGallery = style === "garden" && low && l > w;
    const d = new MeshDraft(turnGallery ? (x, y, z) => pos(w - z, y, x) : pos);
    const courtPart = labCourts?.get(part);
    if (courtPart?.contacts) drawWestLabBridge(d, courtPart);
    else if (f.id === "813") fieldRooms(d,w,l);
    else if (style === "marine") {
      drawMarineHall(d,w,l,h);
      elevationLook = pos(34,12,-12).sub(pos(0,0,0)).normalize();
    }
    else if (style === "garden") {
      nanhuaHouse(d, turnGallery ? l : w, turnGallery ? w : l, part.role);
      if (part.role === "临水民居")
        elevationLook = pos(24,18,-38).sub(pos(0,0,0)).normalize();
    }
    else {
      const lab = style === "chemistry" && part.role === "实验翼";
      const learning = style === "learning";
      const sideHeight = learning ? h - shoulderDrop : h;
      // The two photographed buildings each own the complete landmark frontage.
      // The remaining elevations use the ordinary window builder.
      if (f.id === "927") bifengLongWalls(d,w,l,h,rows);
      else if (!lab && courtPart?.inside !== 1) frontage(d, 0, w, 0, 1, sideHeight, rows, style, !learning);
      if (f.id !== "927" && !learning && courtPart?.inside !== -1) frontage(d, 0, w, l, -1, lab ? h - 1.8 : h, rows, style, false);
      if (courtPart?.door !== undefined) drawWestLabCourtFace(d, w, rows, courtPart);
      for (const x of [0, w]) {
        const face = new MeshDraft((u, y, v) =>
          pos(x + (x === 0 ? v : -v), y, u),
        );
        if (x === courtPart?.gableX) {
          const { from, to } = courtPart;
          if (from > 0) frontage(face, 0, from, 0, 1, h, rows, style, false);
          drawWestLabCourtFace(face, to - from, rows, { z: 0, inside: 1 }, from);
          if (to < l) frontage(face, to, l, 0, 1, h, rows, style, false);
        } else if(style==="dorm") {
          // The group's photo shows a closed brick gable, not the rows of
          // gallery windows on the long elevation turned around the corner.
          const a=l*.38,b=a+Math.min(1.95,l*.17),brick=0xac806f;
          face.box("宿舍山墙整跨砖面",brick,0,a,.33,h,0,.28);
          face.box("宿舍山墙整跨砖面",brick,b,l,.33,h,0,.28);
          face.box("楼梯细长采光缝",0x485961,a,b,.33,h,.41,.54);
          for(let y=.33;y<h-.2;y+=3.2) {
            face.box("梯间窗间墙",0xa57e6d,a,b,y,y+.86,0,.53);
            face.box("山墙窗洞压边",0xc7b5a1,a,b,y+.82,y+.97,-.16,.48);
          }
        } else {
          frontage(face, 0, learning ? l - shoulderSetback : l, 0, 1, lab ? h - 1.8 : sideHeight, rows, style, false);
        }
        face.finish(group, context, f);
      }
      if (learning) {
        const court = new MeshDraft((x, y, forward) =>
          pos(w - x, y, l - forward),
        );
        const courtAxis = map(spec.courtAxis);
        const along = court.frame(1, 0, 0).sub(court.frame(0, 0, 0));
        const axis = courtAxis.sub(court.frame(0, 0, 0)).dot(along);
        drawLearningCenter(court, w, l, h, axis);
        court.finish(group, context, f);
        elevationLook = court.frame(14, 16, -38).sub(court.frame(0, 0, 0)).normalize();
      } else if (lab) {
        const frontWing = part === spec.parts[0];
        drawChemistryWing(d, w, l, h, frontWing);
        if (frontWing)
          elevationLook = pos(23, 44, -47).sub(pos(0, 0, 0)).normalize();
      } else flatRoof(d, w, l, h, style);
      if (style === "computing" && part.role === "临场长翼") {
        for (const x of [w*.08,w*.88])
          d.box("楼梯出屋面",0xb3a3ad,x,x+3.5,h+.15,h+1.66,l*.24,l*.24+3.6);
      }
      if (style === "workshop" && part.role === "主车间") {
        glazedBay(d, pos, group, f, context, w, h);
        focus = {
          center: pos(w * 0.5, 3.8, 0),
          look: pos(w * 0.5 + 23, 15, -32)
            .sub(pos(w * 0.5, 0, 0))
            .normalize(),
          width: 64,
          minHeight: 43,
          distance: 3000,
        };
      }
    }
    if (style === "garden") {
      const house = new T.Group();
      house.name = "南华园 · " + (low ? (turnGallery ? "纵向折廊" : "横向折廊") : part.role);
      house.userData = { id: f.id, kind: f.kind };
      group.add(house);
      d.finish(house, context, f);
    } else d.finish(group, context, f);
  }
  if (spec.courtyard) {
    buildWestLabGardens(f, context, map, spec.courtyard);
    // Look through the opening between the north wings so both beds and the
    // thresholds under the low galleries remain legible when selecting West IV.
    elevationLook = new T.Vector3(-0.29, 1.20, -0.66).normalize();
  }
  if (spec.gardens) {
    const plaza = new T.Group(),
      d = new MeshDraft((x, y, z) => new T.Vector3(x, y, z));
    const planting = new T.Group(),
      trees = new MeshDraft(d.frame);
    planting.name = f.name + " · 院内乔木";
    planting.userData = { upperLayer: true, id: f.id };
    plaza.name = f.name + " · 院地";
    plaza.userData = { id: f.id, kind: spec.stoneQuay ? "substructure" : "pave" };
    for (const ring of spec.gardens) {
      const points = ring.map((p) => map(p)).map((p) => [p.x, p.z]);
      const historic = spec.style === "garden";
      const y = historic ? nanhuaCourtHeight : 0.44;
      if (historic) {
        d.paved("古宅间石院及折角水台",0xc2c2b5,points,y,"slab");
        if (spec.stoneQuay) nanhuaQuay(d,points,spec.stoneQuay);
      } else d.flat("分翼间庭院铺地",0xd0c5ae,points,y);
      if (["chemistry", "research", "dorm"].includes(spec.style)) {
        const mid = points.reduce(
          ([x, z], [u, v]) => [x + u / points.length, z + v / points.length],
          [0, 0],
        );
        for (const t of [0.25, 0.75]) {
          const center = points[0].map(
            (v, i) => mid[i] + (points[1][i] - points[0][i]) * (t - 0.5),
          );
          const rim = points.map(([x, z]) => [
            center[0] + (x - mid[0]) * 0.32,
            center[1] + (z - mid[1]) * 0.57,
          ]);
          d.flat("院内种植池石边", 0xb1ab94, rim, y + 0.14);
          d.flat(
            "院中绿地",
            0x91a579,
            rim.map(([x, z]) => [
              center[0] + (x - center[0]) * 0.92,
              center[1] + (z - center[1]) * 0.94,
            ]),
            y + 0.18,
          );
          for (const direction of [-1, 1]) {
            const span = (spec.style === "dorm" ? 0.19 : 0.24) * direction;
            const x = center[0] + (rim[2][0] - rim[1][0]) * span;
            const z = center[1] + (rim[2][1] - rim[1][1]) * span;
            drawTree(
              trees,
              x,
              z,
              y + 0.19,
              spec.style === "research" ? 5.35 : 3.8,
              false,
              t + direction,
            );
          }
          const edge = rim[0],
            next = rim[1];
          for (let k = 1; k <= 4; k++) {
            const u = k / 5,
              x = (1 - u) * edge[0] + u * next[0],
              z = (1 - u) * edge[1] + u * next[1];
            drawTree(
              trees,
              x * 0.84 + center[0] * 0.16,
              z * 0.84 + center[1] * 0.16,
              y + 0.16,
              1.6,
              false,
              k,
            );
          }
        }
      }
    }
    d.finish(plaza, context, f);
    trees.finish(planting, context, f);
    context.root.add(plaza, planting);
  }
  if (spec.connection) {
    const [a, b] = spec.connection.map(map),
      l = a.distanceTo(b),
      along = b.clone().sub(a).normalize();
    const normal = new T.Vector3(-along.z, 0, along.x);
    const frame = (x, y, z) =>
      a.clone().addScaledVector(normal, x).addScaledVector(along, z).setY(y);
    const d = new MeshDraft(frame);
    d.box("宿舍间步廊屋面", 0x94b8b7, -1.52, 1.52, 3.15, 3.39, 0, l);
    for (let i = 0; i <= Math.ceil(l / 4); i++)
      for (const x of [-1.32, 1.32]) {
        const z = (l * i) / Math.ceil(l / 4);
        d.rod("步廊细柱", 0xa19683, [x, 0.4, z], [x, 3.18, z], 0.1);
      }
    d.finish(group, context, f);
    focus = {
      center: map([459, 476]).setY(5.5),
      labelAnchor: map([551, 570]).setY(18.5),
      look: new T.Vector3(0.54, 1.05, 0.72).normalize(),
      width: 165,
      minHeight: 117,
      distance: 3200,
    };
  }
  group.userData.reference =
    f.source || f.photo || "https://map.zju.edu.cn/index";
  const bounds = new T.Box3().setFromObject(group),
    size = bounds.getSize(new T.Vector3());
  if (elevationLook) focus = frameElevation(group, elevationLook);
  if (!focus) {
    const center = bounds.getCenter(new T.Vector3());
    focus = {
      center,
      look: new T.Vector3(0.46, 1.02, 0.85).normalize(),
      width: Math.max(34, Math.hypot(size.x, size.z) * 1.15),
      minHeight: Math.max(33, Math.max(size.x, size.z) * 0.81),
      distance: 3000,
    };
  }
  context.entranceViews.set(f.id, focus);
  return true;
}
