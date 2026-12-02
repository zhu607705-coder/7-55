import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";

// Coordinates are metres along the outside face, up, and into the building.
function wallDraft(a, b, inward) {
  const along = b.clone().sub(a).normalize();
  return new MeshDraft((s, y, z) => new T.Vector3(
    a.x + s * along.x + z * inward.x, y, a.y + s * along.y + z * inward.y,
  ));
}

const brick = 0x796254, baseStone = 0x615d58, lintel = 0x938a79;
const frames = 0x404c4f, sill = 0xb2a799;

function pane(d, name, color, lo, hi, bottom, top, depth) {
  d.quad(name, color, [lo, bottom, depth], [hi, bottom, depth],
    [hi, top, depth], [lo, top, depth]);
}

function windows(d, lo, hi, head) {
  const bottom = 0.94, top = head - 0.35, recess = 0.48;
  d.box("首层深色勒脚", baseStone, lo, hi, 0.12, bottom, 0, recess);
  d.box("石窗台及侧缘", sill, lo, hi, bottom, bottom + 0.12, -0.10, recess);
  pane(d, "首层退进的窗扇", 0x536770, lo, hi, bottom + 0.12, top, recess);
  const center = (lo + hi) / 2, transom = top - 0.57;
  pane(d, "高侧窗", 0x71838a, lo, hi, transom, top, recess - 0.012);
  d.box("首层窗横档", frames, lo, hi, transom - 0.035, transom + 0.035, recess - 0.08, recess);
  d.box("首层窗中梃", frames, center - 0.045, center + 0.045, bottom + 0.12, top, recess - 0.10, recess);
}

function porch(d, lo, hi, head) {
  const back = 1.12, top = head - 0.36, mid = (lo + hi) / 2;
  d.quad("北院门洞地面", 0xa8a499, [lo, 0.23, -0.32], [hi, 0.23, -0.32],
    [hi, 0.23, back], [lo, 0.23, back]);
  for (const x of [lo, hi]) {
    d.quad("门套内侧砖壁", brick, [x, 0.2, 0], [x, top, 0], [x, top, back], [x, 0.2, back]);
  }
  pane(d, "北院门厅双扇玻璃", 0x44595e, lo, hi, 0.21, top, back);
  pane(d, "门厅上亮窗", 0x73888a, lo, hi, 2.7, top, back - 0.025);
  d.box("门扇顶横框", frames, lo, hi, 2.63, 2.72, back - 0.1, back);
  for (const x of [lo + 0.23, mid, hi - 0.23]) {
    d.box("北院门扇立框", frames, x - 0.04, x + 0.04, 0.21, top, back - 0.10, back);
  }
  for (const x of [mid - 0.14, mid + 0.14]) {
    d.rod("门扇拉手", sill, [x, 0.94, back - 0.15], [x, 1.51, back - 0.15], 0.029);
  }
  d.box("北院入口短挑檐", 0x776b5d, lo - 0.36, hi + 0.36, top - 0.05, top + 0.20, -1.42, 0);
  d.quad("门头檐底", 0x675e55,
    [lo - 0.36, top - 0.05, -1.42], [hi + 0.36, top - 0.05, -1.42],
    [hi + 0.36, top - 0.05, back], [lo - 0.36, top - 0.05, back]);
}

// The public-affairs block has a second readable entrance on its glazed gable.
// Keep it as a shallow, walk-up vestibule so the street camera sees a door
// plane instead of reading the whole gable as one dark window.
function publicAffairsGablePortal(d, width, head) {
  const portal = Math.min(4.8, width * 0.42),
    lo = (width - portal) / 2,
    hi = lo + portal,
    // The street station is on the outside of this gable. Pull the vestibule
    // out of the wall plane so the door reads from the approach camera.
    back = -0.42,
    doorHead = Math.min(head - 0.34, 3.44),
    step = 0.34;
  d.quad(
    "公管山墙门厅地坪",
    0xb6ac9d,
    [lo - 0.44, step, -0.28], [hi + 0.44, step, -0.28],
    [hi + 0.44, step, back], [lo - 0.44, step, back],
  );
  for (const x of [lo, hi]) {
    d.quad(
      "公管山墙门厅侧墙",
      brick,
      [x, 0.38, 0], [x, doorHead, 0],
      [x, doorHead, back], [x, 0.38, back],
    );
  }
  d.quad(
    "公管山墙双扇玻璃门",
    0x30484d,
    [lo, 0.38, back], [hi, 0.38, back],
    [hi, doorHead, back], [lo, doorHead, back],
  );
  d.box("公管门厅中梃", frames, (lo + hi) / 2 - 0.045, (lo + hi) / 2 + 0.045,
    0.38, doorHead, back - 0.08, back);
  d.box("公管门厅上亮窗", 0x789094, lo + 0.08, hi - 0.08,
    doorHead - 0.23, doorHead, back - 0.06, back);
  for (const x of [lo + portal * 0.28, lo + portal * 0.72])
    d.rod("公管门厅竖向拉手", 0xb8b7a8,
      [x, 0.92, back - 0.13], [x, 1.56, back - 0.13], 0.028);
  for (const y of [0.18, 0.3]) {
    d.quad(
      "公管门厅台阶",
      y === 0.18 ? 0xc6c0b3 : 0xd1c9bb,
      [lo - 0.58, y, -0.72], [hi + 0.58, y, -0.72],
      [hi + 0.58, y, -0.24], [lo - 0.58, y, -0.24],
    );
  }
  d.quad(
    "公管山墙入口雨棚",
    0x78665d,
    [lo - 0.42, doorHead + 0.12, 0.08], [hi + 0.42, doorHead + 0.12, 0.08],
    [hi + 0.42, doorHead + 0.02, back + 0.24], [lo - 0.42, doorHead + 0.02, back + 0.24],
  );
  d.box("公管入口门厅压顶", 0x9d765f, lo - 0.52, hi + 0.52,
    doorHead + 0.08, doorHead + 0.23, 0.02, back + 0.3);
}

function plinthWall(d, width, head, porchAt) {
  const count = Math.max(2, Math.round(width / 4.1)), pitch = width / count;
  const halfPier = pitch * 0.125;
  // The taller first row interrupts the red-brick window grid above it.
  d.box("首层压顶砖带", brick, 0, width, head - 0.35, head, 0, 0.56);
  d.box("墙基水平收口", lintel, 0, width, head - 0.13, head, -0.13, 0);
  for (let i = 0; i <= count; i++) {
    const start = Math.max(0, i * pitch - halfPier);
    const end = Math.min(width, i * pitch + halfPier);
    d.box("首层窗间砖墩", brick, start, end, 0.12, head - 0.35, 0, 0.55);
    d.box("砖墩石基脚", baseStone, start, end, 0.12, 0.62, -0.07, 0);
  }
  for (let i = 0; i < count; i++) {
    const lo = i * pitch + halfPier, hi = (i + 1) * pitch - halfPier;
    if (porchAt !== undefined && i === Math.floor(count * porchAt)) porch(d, lo, hi, head);
    else windows(d, lo, hi, head);
  }
}

// A recessed red-brick screen, using the bonded openwork visible in the
// landscape architect's courtyard photos as the detail for this court face.
function screenWall(d, width, top) {
  const margin = 0.63, count = 3, pitch = (width - 2 * margin) / count;
  d.box("低翼砖窗台墙", 0xa46e59, 0, width, 0.15, 1.08, 0, 0.27);
  d.box("低翼过梁", 0xa46e59, 0, width, 2.51, top, 0, 0.27);
  for (let i = 0; i <= count; i++) {
    const x = margin + i * pitch;
    d.box("低翼格墙实砖垛", 0xa46e59, i === 0 ? 0 : x - 0.22,
      i === count ? width : x + 0.22, 1.08, 2.51, 0, 0.29);
  }
  for (let i = 0; i < count; i++) {
    const lo = margin + i * pitch + 0.22, hi = margin + (i + 1) * pitch - 0.22;
    const modules = Math.round((hi - lo) / 0.62), step = (hi - lo) / modules;
    pane(d, "砖格后阴影墙", 0x594e49, lo, hi, 1.08, 2.51, 0.51);
    for (let row = 0; row < 5; row++) {
      const y = 1.08 + row * 0.286;
      d.box("花格水平砖层", 0xa06e58, lo, hi, y, y + 0.108, 0.09, 0.24);
      for (let j = -1; j < modules; j++) {
        const x = lo + (j + (row % 2) * 0.5) * step;
        d.box("错缝透空砖", 0xa87560, Math.max(lo, x), Math.min(hi, x + 0.53 * step),
          y + 0.108, y + 0.286, 0.09, 0.24);
      }
    }
  }
}

// The north court photograph resolves the divided red roof. Its height and
// the brickwork below are approximate. Keep it clear of the main wall.
function courtWing(group, context, f, ring) {
  const d = new MeshDraft((x, y, z) => new T.Vector3(x, y, z));
  const at = (p, y) => [p.x, y, p.y];
  const high = 3.06, top = high + 0.13;
  d.flat("北院东侧低翼红屋面", 0x8d544e, ring.map(p => p.toArray()), high);
  const center = ring.reduce((c, p) => c.add(p), new T.Vector2()).multiplyScalar(0.25);
  const inner = ring.map(p => p.clone().lerp(center, 0.025));
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length, a = ring[i], b = ring[j];
    d.quad("低翼压顶外缘", 0x8c665b, at(a, high), at(b, high), at(b, top), at(a, top));
    d.quad("屋面压顶", 0xb3a497, at(a, top), at(b, top), at(inner[j], top), at(inner[i], top));
    d.quad("低翼压顶内缘", 0x806b63, at(inner[i], top), at(inner[j], top), at(inner[j], high), at(inner[i], high));
    const normal = center.clone().sub(a);
    const axis = b.clone().sub(a).normalize();
    normal.addScaledVector(axis, -normal.dot(axis)).normalize();
    const wall = wallDraft(a, b, normal);
    const width = a.distanceTo(b);
    if (i === 3) screenWall(wall, width, high);
    else d.quad("低翼砖墙", 0xa46e59, at(a, 0.15), at(b, 0.15), at(b, high), at(a, high));
    wall.box("低翼石勒脚", baseStone, 0, width, 0.14, 0.48, -0.065, 0);
    wall.box("低翼檐下砖线", 0xbd8971, 0, width, high - 0.27, high - 0.16, -0.07, 0);
    wall.finish(group, context, f);
  }
  // Two light strips divide the plane into four roof panels in the aerial view.
  for (const i of [0, 1]) {
    const a = inner[i].clone().lerp(inner[i + 1], 0.49);
    const b = inner[(i + 3) % 4].clone().lerp(inner[i + 2], 0.49);
    const strip = b.clone().sub(a).normalize();
    const n = new T.Vector2(-strip.y, strip.x).multiplyScalar(0.085);
    const h = high + 0.018 + i * 0.009;
    d.quad("低翼红屋面浅色分缝", 0xb4a092, at(a.clone().sub(n), h), at(b.clone().sub(n), h),
      at(b.clone().add(n), h), at(a.clone().add(n), h));
  }
  d.finish(group, context, f);
}

export function drawAdministrationBase(group, context, f, spec, ring, normals, ground, gables) {
  for (let i = 0; i < ring.length; i++) {
    if (gables.includes(i)) continue;
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const d = wallDraft(a, b, normals[i]);
    plinthWall(d, a.distanceTo(b), spec.head, i === spec.northEdge ? spec.porchAt : undefined);
    d.finish(group, context, f);
  }
  if (f.id === "1230") {
    const gable = gables.find((i) => i === 5) ?? gables[0];
    if (gable !== undefined) {
      const a = ring[gable], b = ring[(gable + 1) % ring.length];
      const d = wallDraft(a, b, normals[gable]);
      publicAffairsGablePortal(d, a.distanceTo(b), spec.head);
      d.finish(group, context, f);
    }
  }
  courtWing(group, context, f, spec.eastRoof.map(ground));
  const i = spec.northEdge, a = ring[i], b = ring[(i + 1) % ring.length];
  const outward = normals[i].clone().negate(), along = b.clone().sub(a).normalize();
  const center = a.clone().lerp(b, 0.5).addScaledVector(outward, 8);
  const approach = outward.clone().addScaledVector(along, -0.09);
  context.entranceViews.set(f.id, {
    center: new T.Vector3(center.x, 6.2, center.y),
    width: a.distanceTo(b) * 1.48, minHeight: 63, distance: 230,
    look: new T.Vector3(approach.x, 0.67, approach.y).normalize(),
  });
  group.userData.northCourtReference = spec.source;
}
