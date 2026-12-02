import * as T from "three";
import { MeshDraft, measuredFrame } from "./mesh-draft.js";

// Register the two blue-grey gallery roofs in IMAP to the actual inward faces
// of their respective teaching wings. IMAP's oblique eaves stop well short of
// the back wall if the original low rectangles are simply extruded.
export function westLabCourts(spec, map) {
  const parts = new Map(spec.parts.map(p => [p.role, p]));
  const layout = new Map();
  for (const side of ["西", "东"]) {
    const gallery = parts.get(side + "院低连廊");
    const [a, b, c] = gallery.axes.map(map);
    const mid = a.clone().lerp(b, 0.5);
    const axis = c.clone().sub(a).normalize();
    const width = a.distanceTo(b);
    const contacts = [];
    const gable = parts.get(side + "山墙");
    const gableFrame = measuredFrame(map, ...gable.axes);
    const gableX = side === "西" ? map(gable.axes[0]).distanceTo(map(gable.axes[1])) : 0;
    const gableStart = gableFrame(gableX, 0, 0);
    const gableAlong = gableFrame(gableX, 0, 1).sub(gableStart);
    const returns = [];
    for (const role of ["前排", "后排"]) {
      const wing = parts.get(side + "院" + role);
      const [origin, across, back] = wing.axes.map(map);
      const local = measuredFrame(map, ...wing.axes);
      const w = origin.distanceTo(across), l = origin.distanceTo(back);
      const z = role === "前排" ? l : 0;
      const start = local(0, 0, z);
      const normal = local(0, 0, 1).sub(origin);
      returns.push(start.clone().sub(gableStart).dot(normal) / gableAlong.dot(normal));
      const along = across.sub(origin).normalize();
      const t = start.clone().sub(mid).dot(normal) / axis.dot(normal);
      const offset = mid.clone().addScaledVector(axis, t).sub(start).dot(along);
      // The west gallery lands near a wing end. Keep both jambs and the
      // gallery head within its bearing wall, even on the oblique trace.
      const setback = width / 2 + 0.65;
      const door = T.MathUtils.clamp(offset, setback, w - setback);
      contacts.push(local(door, 0, z));
      layout.set(wing, { door, z, inside: role === "前排" ? -1 : 1 });
    }
    layout.set(gallery, { contacts, width });
    layout.set(gable, { gableX, from: returns[0], to: returns[1] });
  }
  return layout;
}

const beam = 0xa79b8d;
const rail = 0xbbbdb3;
const glass = 0x53636a;

// The IMAP photograph shows recessed window ribbons, deep concrete sills and
// light horizontal rails. Continue those bands around the exposed gable wall
// between each pair of wings; the road-facing elevations keep their own treatment.
export function drawWestLabCourtFace(d, w, rows, { door, z, inside }, start = 0) {
  const box = (name, color, x0, x1, y0, y1, depth0, depth1) => {
    const a = z + inside * depth0, b = z + inside * depth1;
    d.box(name, color, x0 + start, x1 + start, y0, y1, Math.min(a, b), Math.max(a, b));
  };
  const opening = 1.56;
  const piers = (from, to) => {
    const bays = Math.max(1, Math.round((to - from) / 3.8));
    box("西四院侧首层玻璃窗", glass, from, to, 0.68, 2.88, 0.49, 0.55);
    box("西四院侧窗台", beam, from, to, 0.06, 0.68, 0, 0.56);
    for (let j = 0; j <= bays; j++) {
      const x = from + (to - from) * j / bays;
      box("西四院侧落地窗柱", 0x918c80, Math.max(from, x - 0.21), Math.min(to, x + 0.21), 0.66, 2.95, 0.0, 0.56);
    }
  };
  box("西四院侧首层横梁", beam, 0, w, 2.86, 3.22, -0.23, 1.18);
  if (door === undefined) {
    piers(0, w);
  } else {
    piers(0, door - opening);
    piers(door + opening, w);
    for (const edge of [-opening, opening]) {
      const x = door + edge;
      box("西四入口侧壁", 0x9f9586, x - 0.11, x + 0.11, 0.4, 2.86, 0, 1.15);
    }
    box("西四门厅内退双扇门", 0x42555b, door - opening, door + opening, 0.43, 2.86, 1.13, 1.18);
    box("西四门厅上亮", glass, door - opening, door + opening, 2.31, 2.78, 1.07, 1.12);
    box("西四门厅门梃", rail, door - 0.046, door + 0.046, 0.43, 2.85, 1.04, 1.11);
    box("西四门厅地坪", 0xc1b7a4, door - opening, door + opening, 0.34, 0.46, -0.08, 1.18);
  }
  const deckStart = door === undefined ? 1.0 : 0;
  const bays = Math.round(w / 3.8);
  for (let row = 1; row < rows; row++) {
    const y = row * 3.2;
    box("西四院侧内退横窗", glass, 0, w, y + 0.32, y + 3.01, 0.65, 0.72);
    box("西四院侧连续廊板", beam, deckStart, w - deckStart, y - 0.16, y + 0.10, -1.02, 0.75);
    box("西四院侧混凝土栏板", 0xa99b8c, deckStart, w - deckStart, y + 0.1, y + 0.68, -1.02, -0.83);
    box("西四院侧水平扶手", rail, deckStart, w - deckStart, y + 1.03, y + 1.11, -1.00, -0.87);
    box("西四院廊顶部横梁", 0x8b857b, 0, w, y + 2.87, y + 3.22, 0.42, 0.76);
    for (let j = 0; j <= bays; j++) {
      const x = w * j / bays;
      box("西四院侧分窗框", 0x94958c, Math.max(0, x - 0.10), Math.min(w, x + 0.10), y + 0.28, y + 2.89, 0.51, 0.69);
      box("西四院廊扶手立脚", rail, Math.max(0, x - 0.06), Math.min(w, x + 0.06), y + 0.67, y + 1.05, -0.98, -0.89);
    }
  }
}

export function drawWestLabBridge(d, { contacts: [a, b], width }) {
  const length = a.distanceTo(b);
  const axis = b.clone().sub(a).normalize();
  const cross = new T.Vector3(-axis.z, 0, axis.x);
  const span = new MeshDraft((x, y, z) =>
    a.clone().addScaledVector(cross, x).addScaledVector(axis, z).setY(y));
  span.batches = d.batches;
  const edge = width / 2;
  span.box("西四短廊通行地坪", 0xbdb9a9, -edge, edge, 0.32, 0.46, -0.04, length + 0.04);
  span.box("西四内院灰蓝色廊顶", 0x8d9ba0, -edge, edge, 3.25, 3.47, 0, length);
  const bays = Math.max(2, Math.round(length / 5.8));
  for (const sign of [-1, 1]) {
    const x = sign * (edge - 0.35);
    span.box("西四短廊檐梁", 0x958e82, x - 0.16, x + 0.16, 2.96, 3.27, 0.05, length - 0.05);
    for (let i = 0; i <= bays; i++) {
      const z = 0.8 + (length - 1.6) * i / bays;
      span.box("西四透空步廊方柱", beam, x - 0.14, x + 0.14, 0.46, 3.25, z - 0.16, z + 0.16);
    }
  }
}
