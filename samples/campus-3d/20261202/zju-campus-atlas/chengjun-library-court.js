// The front square, circular opening and pavilion are registered to the same
// aerial as the planting. Elevations use the landscape architect's ground views.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { streetCasterLayer } from "./street-light.js";

const brick = 0xaa6a49,
  steel = 0x464d4a;
const deck = 0xc6bead,
  timber = 0x774936;
const tile = [0x51595d, 0x606568, 0x575f62, 0x62696a, 0x535c60, 0x606769];
const floorY = 0.27,
  wallTop = 3.76;

function wallFrame(a, b, toward) {
  const u = b.clone().sub(a).normalize(),
    v = new T.Vector2(-u.y, u.x);
  if (v.dot(toward.clone().sub(a)) < 0) v.negate();
  return (x, y, z) => new T.Vector3(a.x + x * u.x + z * v.x, y, a.y + x * u.y + z * v.y);
}

// Bonded brick courses leave real sight lines through the steel-framed panels.
// x is measured outwards from the centre of the gate on each half of the wall.
function opening(y) {
  const dy = y - 1.99;
  return Math.max(y < 1.99 ? 1.31 : 0.78, Math.sqrt(Math.max(0, 1.92 ** 2 - dy ** 2)));
}
function moonScreen(d, width) {
  const rows = 15,
    course = (wallTop - floorY) / rows;
  const bays = Math.max(2, Math.round((width - 3.05) / 3.12));
  const boundaries = [
    0,
    ...Array.from({ length: bays + 1 }, (_, i) => 3.05 + ((width - 3.05) * i) / bays),
  ];
  for (let j = 0; j < boundaries.length - 1; j++) {
    const lo = boundaries[j] + 0.09,
      hi = boundaries[j + 1] - 0.09;
    for (let row = 0; row < rows; row++) {
      const y = floorY + row * course,
        top = y + course;
      const lip = Math.max(opening(y), opening(y + course / 2), opening(top));
      const start = Math.max(lo, lip);
      if (start >= hi) continue;
      d.box("景墙连皮砖", brick, start, hi, y, y + 0.1, -0.125, 0.125);
      const pitch = (hi - lo) / Math.max(1, Math.round((hi - lo) / 0.44));
      for (let x = lo - ((row % 2) * pitch) / 2; x < hi; x += pitch) {
        d.box(
          "景墙错缝花砖",
          row % 3 === 0 ? 0xa36447 : brick,
          Math.max(x, start),
          Math.min(hi, x + pitch * 0.66),
          y + 0.1,
          top,
          -0.125,
          0.125,
        );
      }
    }
  }
  for (const x of boundaries.slice(1)) {
    d.box("景墙立钢框", steel, x - 0.085, x + 0.085, floorY, wallTop + 0.07, -0.18, 0.18);
  }
  d.box("景墙顶压条", steel, opening(wallTop), width + 0.085, wallTop, wallTop + 0.07, -0.17, 0.17);
  // A rolled edge follows the moon opening all the way through the masonry.
  for (let j = 0; j < 32; j++) {
    const a = floorY + (j * (wallTop - floorY)) / 32,
      b = floorY + ((j + 1) * (wallTop - floorY)) / 32;
    const p = opening(a),
      q = opening(b);
    for (const z of [-0.15, 0.15]) {
      d.quad("月洞弧形钢包边", steel, [p, a, z], [p + 0.17, a, z], [q + 0.17, b, z], [q, b, z]);
    }
    d.quad("月洞内弧", 0x656861, [p, a, -0.15], [p, a, 0.15], [q, b, 0.15], [q, b, -0.15]);
  }
}

function sideScreen(d, width) {
  const count = Math.max(2, Math.round(width / 3.45));
  for (let i = 0; i < count; i++) {
    const a = (width * i) / count,
      b = (width * (i + 1)) / count;
    d.box("侧墙砖面", 0xae7155, a + 0.09, b - 0.09, floorY, 2.42, -0.14, 0.14);
    for (let row = 0; row < 4; row++) {
      const y = 2.42 + row * 0.22;
      d.box("侧墙花格横砖", brick, a + 0.09, b - 0.09, y, y + 0.09, -0.14, 0.14);
      const span = b - a - 0.18,
        pitch = span / Math.round(span / 0.43);
      for (let x = a + 0.09 - ((row % 2) * pitch) / 2; x < b - 0.09; x += pitch)
        d.box(
          "侧墙透空花格",
          brick,
          Math.max(x, a + 0.09),
          Math.min(b - 0.09, x + pitch * 0.6),
          y + 0.09,
          y + 0.22,
          -0.14,
          0.14,
        );
    }
    if (i === 0) d.box("侧墙钢柱", steel, -0.09, 0.09, floorY, 3.37, -0.19, 0.19);
    d.box("侧墙钢柱", steel, b - 0.09, b + 0.09, floorY, 3.37, -0.19, 0.19);
    d.box("侧墙钢框压顶", steel, a + 0.09, b - 0.09, 3.3, 3.37, -0.17, 0.17);
  }
  // Long, pale granite slabs are staggered in relief against each side wall.
  for (const [fraction, lengths] of [
    [0.28, [4.2, 3.8, 2.6, 1.4]],
    [0.7, [5.1, 4.6, 3.35, 1.9, 0.85]],
  ]) {
    for (const [i, length] of lengths.entries()) {
      const x = fraction * width + i * 0.25,
        y = floorY + i * 0.17;
      d.box(
        "条石叠山",
        i % 2 ? 0xbfbbaa : 0xcfc9b7,
        x - length / 2,
        x + length / 2,
        y,
        y + 0.17,
        0.17,
        0.76 - i * 0.09,
      );
    }
  }
}

const sides = 6;
const polar = (theta, r, y) => [r * Math.cos(theta), y, r * Math.sin(theta)];
const corner = (i, r, y) => polar((i * 2 * Math.PI) / sides, r, y);
function collar(d, name, color, lower, upper, low, high) {
  for (let i = 0; i < sides; i++) {
    d.quad(
      name,
      color,
      corner(i, lower, low),
      corner(i + 1, lower, low),
      corner(i + 1, upper, high),
      corner(i, upper, high),
    );
  }
  d.flat(
    name,
    color,
    Array.from({ length: sides }, (_, i) => {
      const [x, , z] = corner(i, upper, high);
      return [x, z];
    }),
    high,
  );
}
function pavilion(d, approachAngle) {
  collar(d, "亭台底层石座", 0xaaa799, 1.84, 1.84, 0.19, 0.64);
  collar(d, "亭台浅石围边", 0xd0cabe, 1.73, 1.73, 0.64, 0.93);
  collar(d, "亭台地栿", deck, 1.83, 1.83, 0.93, 1.01);
  // The open side faces the garden path. The other bays carry a low timber rail.
  const entry = ((Math.round((approachAngle * sides) / (2 * Math.PI) - 0.5) % sides) + sides) % sides;
  for (let i = 0; i < sides; i++) {
    const a = corner(i, 1.54, 1.01),
      b = corner(i + 1, 1.54, 1.01);
    const between = (t, h) => [a[0] + t * (b[0] - a[0]), h, a[2] + t * (b[2] - a[2])];
    d.rod("亭木圆柱", timber, a, corner(i, 1.54, 3.06), 0.126, 10);
    d.rod("亭柱脚石", 0xb1aca0, a, corner(i, 1.54, 1.17), 0.16, 10);
    d.rod("亭檐枋", 0x704531, between(0, 2.95), between(1, 2.95), 0.14, 6);
    for (const t of [0.08, 0.92])
      d.rod(
        "木柱檐下撑拱",
        0x885a40,
        between(t < 0.5 ? 0 : 1, 2.57),
        between(t < 0.5 ? t + 0.16 : t - 0.16, 2.96),
        0.075,
      );
    if (i !== entry) {
      for (const h of [1.12, 1.39, 1.62])
        d.rod("亭围栏横枋", timber, between(0, h), between(1, h), h === 1.62 ? 0.063 : 0.044);
      for (let j = 1; j < 7; j++)
        d.rod("木作围栏窗格", 0x8b6146, between(j / 7, 1.13), between((j + 0.22) / 7, 1.61), 0.029);
    } else {
      const ux = (b[0] - a[0]) / Math.hypot(b[0] - a[0], b[2] - a[2]),
        uz = (b[2] - a[2]) / Math.hypot(b[0] - a[0], b[2] - a[2]);
      const at = (x, y, z) => [
        (a[0] + b[0]) / 2 + ux * x + uz * z,
        y,
        (a[2] + b[2]) / 2 + uz * x - ux * z,
      ];
      for (let j = 0; j < 4; j++) {
        const y = 0.43 + j * 0.145,
          back = 0.2 + (3 - j) * 0.25,
          front = back + 0.25;
        d.quad(
          "亭阶踏面",
          deck,
          at(-0.63, y, front),
          at(0.63, y, front),
          at(0.63, y, back),
          at(-0.63, y, back),
        );
        d.quad(
          "亭阶踢面",
          0xaaa799,
          at(-0.63, y, front),
          at(0.63, y, front),
          at(0.63, y - 0.145, front),
          at(-0.63, y - 0.145, front),
        );
        for (const x of [-0.63, 0.63])
          d.quad(
            "亭阶侧面",
            0xb1ac9e,
            at(x, y, front),
            at(x, y, back),
            at(x, 0.24, back),
            at(x, 0.24, front),
          );
      }
    }
  }
  for (let side = 0; side < sides; side++) {
    const roofPoint = (s, t, drop = 0) => {
      const a = corner(side, 2.48, 0),
        b = corner(side + 1, 2.48, 0);
      const lifted = Math.abs(2 * t - 1) ** 3;
      const y = 2.88 + 1.94 * (1 - s) ** 1.75 + (0.13 + 0.46 * lifted) * s ** 3;
      return [s * (a[0] + t * (b[0] - a[0])), y + drop, s * (a[2] + t * (b[2] - a[2]))];
    };
    for (let j = 0; j < 8; j++) {
      const t = j / 8,
        next = (j + 1) / 8;
      for (let k = 0; k < 5; k++) {
        const s = k / 5,
          end = (k + 1) / 5;
        d.quad(
          "古亭起翘瓦坡",
          tile[side],
          roofPoint(s, t),
          roofPoint(end, t),
          roofPoint(end, next),
          roofPoint(s, next),
        );
        if (j === 0 || j % 2 === 0)
          d.rod(
            j === 0 ? "古亭翼角脊" : "亭瓦垄",
            j === 0 ? 0x505657 : 0x687073,
            roofPoint(s, t, 0.015),
            roofPoint(end, t, 0.015),
            j === 0 ? 0.065 : 0.026,
          );
      }
      d.quad(
        "亭檐滴水",
        0x505450,
        roofPoint(1, t),
        roofPoint(1, next),
        roofPoint(1, next, -0.13),
        roofPoint(1, t, -0.13),
      );
      d.quad(
        "出檐底板",
        0x83583f,
        roofPoint(1, t, -0.13),
        roofPoint(1, next, -0.13),
        roofPoint(0.55, next, -0.19),
        roofPoint(0.55, t, -0.19),
      );
    }
  }
  collar(d, "亭顶宝刹底座", 0x454a48, 0.22, 0.17, 4.8, 4.97);
  collar(d, "亭顶宝刹", 0x5c6260, 0.13, 0.2, 4.97, 5.19);
  collar(d, "亭顶宝刹收尖", 0x626763, 0.2, 0.045, 5.19, 5.36);
}

export function libraryCourtStructures(context, f, site, ground) {
  const group = new T.Group();
  group.name = "古籍馆 · 前庭景墙与古亭";
  group.userData = { id: f.id, kind: "substructure", upperLayer: true, reference: site.plazaSource };
  const [west, gate, east] = site.moonWall.map(ground),
    center = ground(site.shelter);
  for (const end of [west, east]) {
    const d = new MeshDraft(wallFrame(gate, end, center));
    moonScreen(d, gate.distanceTo(end));
    d.finish(group, context, f);
  }
  for (const pair of site.sideWalls) {
    const [a, b] = pair.map(ground);
    const d = new MeshDraft(wallFrame(a, b, gate));
    sideScreen(d, a.distanceTo(b));
    d.finish(group, context, f);
  }
  const axis = east.clone().sub(west).normalize(),
    across = new T.Vector2(-axis.y, axis.x);
  const pos = (x, y, z) =>
    new T.Vector3(center.x + x * axis.x + z * across.x, y, center.y + x * axis.y + z * across.y);
  const d = new MeshDraft(pos),
    approach = gate.clone().sub(center);
  pavilion(d, Math.atan2(approach.dot(across), approach.dot(axis)));
  d.finish(group, context, f);
  group.traverse((o) => {
    if (o.isMesh) o.layers.enable(streetCasterLayer);
  });
  context.root.add(group);
  const front = gate
    .clone()
    .sub(center)
    .sub(axis.clone().multiplyScalar(approach.dot(axis)))
    .normalize();
  context.entranceViews.set(f.id, {
    center: new T.Vector3(gate.x, 3.4, gate.y),
    look: new T.Vector3(front.x + axis.x * 0.36, 0.88, front.y + axis.y * 0.36).normalize(),
    width: 111,
    minHeight: 75,
    distance: 290,
  });
}
