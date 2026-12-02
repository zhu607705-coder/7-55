// Registered ground contacts from the Zijingang plate. Photos supply the brick,
// projecting cream sun hoods and window bays; storey rises are illustrative.
import * as T from "three";
import data from "./details/west-teaching.json";
import { MeshDraft } from "./mesh-draft.js";
import { insideRing } from "./survey.js";
import { streetCasterLayer } from "./street-light.js";

const [left, top, step] = data.frame;
const identity = (x, y, z) => new T.Vector3(x, y, z);
const groundRings = Object.values(data.buildings).flatMap((b) =>
  b.parts.filter((p) => !p.bottom).map((p) => p.ring),
);
const source = "浙江大学校园地图紫金港图层与西一、西二、西三楼宇照片";
export const teachingNote = (f) => data.buildings[f.id]?.note;

function outline(ring, world) {
  return ring.map(([u, v]) => {
    const { x, z } = world([left + u * step, top - v * step]);
    return [x, z];
  });
}

export function clearTeachingTrees([x, y]) {
  const p = [(x - left) / step, (top - y) / step];
  if (p[0] < 65 || p[0] > 1080 || p[1] < 70 || p[1] > 940) return true;
  return (
    !data.beds.some((r) => insideRing(p, r)) &&
    !groundRings.some((r) => insideRing(p, r))
  );
}

function elevation(draft, a, b, winding) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length,
    dz = (b[1] - a[1]) / length;
  const nx = winding * dz,
    nz = -winding * dx;
  const sun = -0.8 * nx + 0.4 * nz;
  const light = sun > 0.35 ? 1 : sun > -0.12 ? 0.84 : 0.66;
  const tint = (color) => new T.Color(color).multiplyScalar(light).getHex();
  const at = (u, y, out = 0) => [
    a[0] + dx * u + nx * out,
    y,
    a[1] + dz * u + nz * out,
  ];
  const face = (name, color, l, r, low, high, out = 0) =>
    draft.quad(
      name,
      tint(color),
      at(l, low, out),
      at(r, low, out),
      at(r, high, out),
      at(l, high, out),
    );
  const shelf = (name, color, l, r, y, depth, back = 0) =>
    draft.quad(
      name,
      color,
      at(l, y, back),
      at(r, y, back),
      at(r, y, depth),
      at(l, y, depth),
    );
  const jamb = (name, color, x, low, high, depth) =>
    draft.quad(
      name,
      tint(color),
      at(x, low),
      at(x, low, depth),
      at(x, high, depth),
      at(x, high),
    );
  // Closed six-face member in this facade's own axes, also valid on a skew wing.
  function solid(name, color, l, r, lo, hi, back, front) {
    if (r <= l || hi <= lo || front <= back) return;
    face(name, color, l, r, lo, hi, front);
    face(name, color, l, r, lo, hi, back);
    shelf(name, color, l, r, hi, front, back);
    shelf(name, tint(color), l, r, lo, front, back);
    for (const x of [l, r])
      draft.quad(
        name,
        tint(color),
        at(x, lo, back),
        at(x, lo, front),
        at(x, hi, front),
        at(x, hi, back),
      );
  }
  return { length, at, face, shelf, jamb, solid, tint };
}

const brick = 0xa88e76,
  eave = 0xc7b29c,
  frame = 0xb8c0b9;
// The doorway spans a real gap in the masonry. The two glass leaves stand at
// the back of the recess, where they can be seen through either side reveal.
function doors(d, e, mid, width, base = 0, wall = 0) {
  const l = mid - width / 2,
    r = mid + width / 2,
    back = wall - 0.82;
  e.solid(
    "入口左侧门套",
    brick,
    l - 0.19,
    l,
    base,
    base + 2.83,
    back - 0.06,
    wall + 0.04,
  );
  e.solid(
    "入口右侧门套",
    brick,
    r,
    r + 0.19,
    base,
    base + 2.83,
    back - 0.06,
    wall + 0.04,
  );
  e.solid(
    "入口门楣",
    eave,
    l,
    r,
    base + 2.62,
    base + 2.83,
    back - 0.06,
    wall + 0.04,
  );
  e.shelf(
    "凹入门厅地面",
    0xb7ad99,
    l,
    r,
    base + 0.145,
    wall + 0.06,
    back - 0.09,
  );
  for (const x of [l, mid, r])
    e.solid(
      "院门金属框",
      frame,
      x - 0.041,
      x + 0.041,
      base + 0.14,
      base + 2.62,
      back - 0.025,
      back + 0.084,
    );
  for (const [a, b] of [
    [l + 0.041, mid - 0.041],
    [mid + 0.041, r - 0.041],
  ]) {
    e.face("院门双扇玻璃", 0x4c6876, a, b, base + 0.14, base + 2.18, back);
    e.face("玻璃门上亮", 0x889d9f, a, b, base + 2.24, base + 2.62, back);
  }
  e.solid(
    "门扇上框",
    frame,
    l,
    r,
    base + 2.18,
    base + 2.24,
    back - 0.02,
    back + 0.084,
  );
  for (const x of [mid - 0.16, mid + 0.16])
    d.rod(
      "玻璃门把手",
      0xcec4a9,
      e.at(x, base + 0.94, back + 0.14),
      e.at(x, base + 1.36, back + 0.14),
      0.033,
      5,
    );
  if (base > 0) return;
  e.solid(
    "门厅悬挑雨篷",
    0xbda990,
    l - 0.34,
    r + 0.34,
    2.82,
    3.0,
    wall - 0.06,
    wall + 1.25,
  );
  e.shelf("入口石门槛", 0xbcb8a8, l - 0.23, r + 0.23, 0.245, 3.35, wall + 0.04);
}

// One masonry course around a large opening. Its sill and header stop at
// the jambs, leaving the full width and depth of the entrance clear.
function piercedWall(e, name, color, l, r, lo, hi, opening, plane = 0) {
  if (
    !opening ||
    opening.top <= lo ||
    opening.base >= hi ||
    opening.l >= r ||
    opening.r <= l
  ) {
    e.face(name, color, l, r, lo, hi, plane);
    return;
  }
  if (opening.l > l) e.face(name, color, l, opening.l, lo, hi, plane);
  if (opening.r < r) e.face(name, color, opening.r, r, lo, hi, plane);
  if (opening.base > lo)
    e.face(
      name,
      color,
      Math.max(l, opening.l),
      Math.min(r, opening.r),
      lo,
      opening.base,
      plane,
    );
  if (opening.top < hi)
    e.face(
      name,
      color,
      Math.max(l, opening.l),
      Math.min(r, opening.r),
      opening.top,
      hi,
      plane,
    );
}

function teachingWall(d, e, part, edge) {
  const n = part.levels,
    roof = n * 3.2,
    length = e.length;
  // At a tier joint only the storey above the next roof is exposed.
  const hidden = part.ends
    ? edge === 1
      ? part.ends[1]
      : edge === 3
        ? part.ends[0]
        : 0
    : 0;
  if (hidden >= n) return;
  const low = part.style === "pavilion";
  const bays = Math.max(1, Math.round(length / (low ? 3.7 : 3.5)));
  const pitch = length / bays;
  const entrance =
    part.door?.edge === edge
      ? Math.min(bays - 1, Math.floor(part.door.fraction * bays))
      : -1;
  const landing = part.upperDoors?.find(([i]) => i === edge);
  const bridgeBay = landing ? Math.floor(landing[1] * bays) : -1;
  const setback = low ? 0.38 : 0.67;
  for (let floor = hidden; floor < n; floor++) {
    const y = floor * 3.2,
      sill = y + (low ? 0.79 : 0.85),
      head = y + 2.66;
    const doorBay = floor === 0 ? entrance : floor === 1 ? bridgeBay : -1;
    const center = (doorBay + 0.5) * pitch,
      doorWidth = Math.min(2.8, pitch - 0.45);
    const base = floor ? (low ? 3.32 : 4.02) : 0;
    const opening =
      doorBay < 0
        ? null
        : {
            l: center - doorWidth / 2,
            r: center + doorWidth / 2,
            base,
            top: base + 2.83,
          };
    const spans = opening
      ? [
          [0, opening.l],
          [opening.r, length],
        ]
      : [[0, length]];
    const previousBay =
      floor === 2 && bridgeBay >= 0 && !low
        ? {
            l: (bridgeBay + 0.5) * pitch - doorWidth / 2,
            r: (bridgeBay + 0.5) * pitch + doorWidth / 2,
            base: 4.02,
            top: 6.85,
          }
        : null;
    piercedWall(
      e,
      "茶褐色外墙窗下带",
      brick,
      0,
      length,
      y,
      sill,
      opening || previousBay,
    );
    for (const [a, b] of spans) {
      e.face("砖色窗楣与楼板", brick, a, b, head, y + 3.2);
      e.shelf("窗带凹口上壁", 0x827461, a, b, head, 0.02, -setback);
      e.shelf("窗下压顶石", 0xbaac97, a, b, sill, 0.095, -setback);
      if (!low)
        e.solid(
          "教室窗外浅色遮阳板",
          0xded3c1,
          a,
          b,
          head - 0.37,
          head - 0.25,
          0.16,
          0.63,
        );
    }
    if (opening && opening.top < y + 3.2)
      e.face("门上砖墙", brick, opening.l, opening.r, opening.top, y + 3.2);
    for (let j = 0; j < bays; j++) {
      const l = j * pitch,
        r = (j + 1) * pitch;
      if (j === doorBay) {
        e.face("门旁砖面", brick, l, opening.l, sill, head);
        e.face("门旁砖面", brick, opening.r, r, sill, head);
        doors(d, e, center, doorWidth, base);
        continue;
      }
      const pier = Math.min(pitch * 0.15, 0.42);
      e.face("窗间砖柱", brick, l, l + pier, sill, head);
      e.jamb("深窗侧壁", 0x847766, l + pier, sill, head, -setback);
      e.jamb("深窗侧壁", 0x847766, r, sill, head, -setback);
      e.face(
        "内退连续教室窗带",
        low ? 0x546b6a : 0x4e626a,
        l + pier,
        r,
        sill,
        head,
        -setback,
      );
      const mullion = (l + pier + r) * 0.5;
      e.face(
        "窗上亮天光",
        0x83969a,
        l + pier + 0.03,
        r - 0.04,
        head - 0.34,
        head - 0.07,
        -setback + 0.035,
      );
      e.solid(
        "铝窗中梃",
        0x9daaaa,
        mullion - 0.046,
        mullion + 0.046,
        sill,
        head,
        -setback - 0.02,
        -setback + 0.13,
      );
      e.solid(
        "上悬窗横框",
        frame,
        l + pier,
        r,
        head - 0.39,
        head - 0.33,
        -setback,
        -setback + 0.13,
      );
      // The characteristic pale sun-breaker is held off the dark glazing.
      if (!low) {
        const x = l + pier + 0.16;
        d.quad(
          "遮阳板支架",
          0xc4bfb2,
          e.at(x, head - 0.34, -setback + 0.08),
          e.at(x, head - 0.34, 0.43),
          e.at(x, head - 0.23, 0.43),
          e.at(x, head - 0.13, -setback + 0.08),
        );
      }
    }
  }
  e.face("屋檐砖压顶", brick, 0, length, roof - 0.16, roof + 0.35, 0.085);
  e.shelf("退台女儿墙顶石", 0xd7c8ae, 0, length, roof + 0.35, 0.095, -0.23);
  e.face("屋顶女儿墙内壁", eave, 0, length, roof, roof + 0.35, -0.23);
  if (low && edge === 0) {
    for (let x = 0.5; x < length; x += 1.5)
      d.rod(
        "低楼屋沿立杆",
        0x766d5e,
        e.at(x, roof + 0.35, -0.26),
        e.at(x, roof + 0.94, -0.26),
        0.047,
        4,
      );
    d.rod(
      "低楼屋沿轻栏",
      0x6d675c,
      e.at(0, roof + 0.94, -0.26),
      e.at(length, roof + 0.94, -0.26),
      0.055,
      5,
    );
  }
}

function projectingFloors(d, part, ring, winding) {
  const edges = ring.map((a, i) => elevation(d, a, ring[(i + 1) % 4], winding));
  const exposed = (i, floor) =>
    !part.ends ||
    floor >= (i === 1 ? part.ends[1] : i === 3 ? part.ends[0] : 0);
  for (let floor = 0; floor < part.levels; floor++) {
    const y = (floor + 1) * 3.2,
      low = y - 0.49,
      high = y + 0.13;
    for (let i = 0; i < 4; i++) {
      if (!exposed(i, floor)) continue;
      const e = edges[i],
        projection = part.style === "class" ? 0.79 : 0.37;
      // Intersect the offset lines so the band turns cleanly on all four corners.
      const corner = (index, adj, shift) => {
        if (!exposed(adj, floor)) return e.at(shift, 0, projection);
        const a = ring[index],
          b = ring[(index + 3) % 4],
          c = ring[(index + 1) % 4];
        const u = new T.Vector2(a[0] - b[0], a[1] - b[1]).normalize();
        const v = new T.Vector2(c[0] - a[0], c[1] - a[1]).normalize();
        const normal = new T.Vector2(
          winding * (u.y + v.y),
          -winding * (u.x + v.x),
        ).multiplyScalar(projection / (1 + u.dot(v)));
        return [a[0] + normal.x, 0, a[1] + normal.y];
      };
      const a = corner(i, (i + 3) % 4, 0),
        b = corner((i + 1) % 4, (i + 1) % 4, e.length);
      const atHeight = (p, h) => [p[0], h, p[2]];
      const landing = part.upperDoors?.find(([edge]) => edge === i);
      // Above the walkway the next storey's band must clear the top of its door.
      const cuts = [[0, 1]];
      if (landing && low < 6.85 && high > 4.02) {
        const pitch = e.length / Math.max(1, Math.round(e.length / 3.5));
        const center =
          (Math.floor((landing[1] * e.length) / pitch) + 0.5) * pitch;
        cuts.splice(
          0,
          1,
          [0, Math.max(0, (center - 1.55) / e.length)],
          [Math.min(1, (center + 1.55) / e.length), 1],
        );
      }
      for (const [t1, t2] of cuts) {
        if (t2 <= t1) continue;
        const p = a.map((v, k) => v + (b[k] - v) * t1),
          q = a.map((v, k) => v + (b[k] - v) * t2);
        const l = t1 * e.length,
          r = t2 * e.length;
        d.quad(
          "悬挑砖带外缘",
          e.tint(brick),
          atHeight(p, low),
          atHeight(q, low),
          atHeight(q, high),
          atHeight(p, high),
        );
        d.quad(
          "悬挑楼板底面",
          0x877869,
          e.at(l, low, -0.02),
          e.at(r, low, -0.02),
          atHeight(q, low),
          atHeight(p, low),
        );
        d.quad(
          "砖带压顶",
          0xbcae98,
          e.at(l, high, -0.02),
          e.at(r, high, -0.02),
          atHeight(q, high),
          atHeight(p, high),
        );
      }
    }
  }
}

function pavilionWall(d, e, part, edge) {
  if (edge !== 2 && edge !== 3) return teachingWall(d, e, part, edge);
  const length = e.length,
    depth = 1.65,
    end = edge === 3;
  const bays = Math.max(2, Math.round(length / 4.1));
  const mid = end ? length * part.door.fraction : 0;
  const opening = end
    ? { l: mid - 1.2, r: mid + 1.2, base: 0, top: 2.83 }
    : null;
  piercedWall(e, "柱廊后墙", 0x907b68, 0, length, 0, 6.28, opening, -depth);
  for (let j = 0; j < bays; j++) {
    const l = (length * j) / bays,
      r = (length * (j + 1)) / bays;
    for (const y of [0, 3.23]) {
      piercedWall(
        e,
        "低楼廊内窗",
        0x526664,
        l + 0.32,
        r - 0.32,
        y + 0.73,
        y + 2.65,
        opening,
        -depth + 0.04,
      );
      if (!end || y > 2.83 || Math.abs((l + r) / 2 - mid) > 1.24)
        e.face(
          "廊内竖窗框",
          frame,
          (l + r) / 2 - 0.04,
          (l + r) / 2 + 0.04,
          y + 0.73,
          y + 2.65,
          -depth + 0.08,
        );
    }
    if (!end || Math.abs(l + 0.17 - mid) > 1.45)
      e.solid("外廊方柱", 0xa7937c, l, l + 0.34, 0, 6.22, -0.38, 0);
  }
  const stairStart = 0.5,
    stairEnd = 6.65;
  if (end)
    e.solid("架空外廊楼板", 0xbcaf9d, 0, length, 3.06, 3.32, -depth, 0.08);
  else {
    // Leave an actual stairwell from the first riser to the upper landing.
    e.solid("架空外廊楼板", 0xbcaf9d, 0, stairStart, 3.06, 3.32, -depth, 0.08);
    e.solid(
      "上层出梯平台",
      0xbcaf9d,
      stairEnd,
      length,
      3.06,
      3.32,
      -depth,
      0.08,
    );
    e.solid(
      "梯井外缘梁",
      0xb8a994,
      stairStart,
      stairEnd,
      3.06,
      3.32,
      -0.1,
      0.08,
    );
    e.solid(
      "梯井内缘梁",
      0xb8a994,
      stairStart,
      stairEnd,
      3.06,
      3.32,
      -depth,
      -1.52,
    );
  }
  e.shelf("临湖屋盖下的廊顶", 0x8d8170, 0, length, 6.23, 0.48, -depth);
  e.face("低楼横挑檐", 0xb59e87, 0, length, 6.22, 6.77, 0.48);
  e.shelf("临湖低楼檐顶石", 0xd2c5ae, 0, length, 6.77, 0.49, -0.2);
  const bridgeLanding = part.upperDoors?.find(([i]) => i === edge);
  const center = length * (bridgeLanding?.[1] ?? 0);
  for (const [from, to] of bridgeLanding
    ? [
        [0, center - 2.2],
        [center + 2.2, length],
      ]
    : [[0, length]]) {
    for (const y of [3.65, 3.98, 4.32])
      d.rod(
        "临湖外廊栏杆",
        0x766e5e,
        e.at(from, y, 0.04),
        e.at(to, y, 0.04),
        0.058,
        5,
      );
    const count = Math.ceil((to - from) / 1.6);
    for (let j = 0; j <= count; j++) {
      const u = from + ((to - from) * j) / count;
      d.rod(
        "外廊栏柱",
        0x726b61,
        e.at(u, 3.32, 0.04),
        e.at(u, 4.32, 0.04),
        0.065,
        4,
      );
    }
  }
  if (end) doors(d, e, mid, 2.4, 0, -depth);
  // A straight stair climbs under the colonnade, visible from the garden.
  if (!end) {
    const start = 0.5,
      run = 6.15,
      count = 20;
    for (let i = 0; i < count; i++) {
      const u = start + (run * i) / count,
        v = start + (run * (i + 1)) / count,
        y = (3.32 * (i + 1)) / count;
      e.shelf("外廊楼梯踏面", 0xb5a99a, u, v, y, -0.1, -1.52);
      d.quad(
        "外廊楼梯踢面",
        0x9c8f81,
        e.at(u, y, -0.1),
        e.at(u, y, -1.52),
        e.at(u, y - 3.32 / count, -1.52),
        e.at(u, y - 3.32 / count, -0.1),
      );
    }
    const slope = (x) => 0.166 + ((x - start) * 3.154) / run;
    for (const out of [-1.52, -0.1]) {
      const a = start,
        b = start + run;
      d.quad(
        "斜梯侧梁",
        0x9e9385,
        e.at(a, 0.07, out),
        e.at(b, 3.04, out),
        e.at(b, 3.32, out),
        e.at(a, 0.166, out),
      );
      for (let k = 0; k <= 5; k++) {
        const x = start + (run * k) / 5;
        d.rod(
          "斜梯栏柱",
          0x746a5b,
          e.at(x, slope(x), out),
          e.at(x, 0.96 + (3.32 * k) / 5, out),
          0.045,
          5,
        );
      }
    }
    d.quad(
      "外梯底面",
      0x877f73,
      e.at(start, 0.07, -1.52),
      e.at(start + run, 3.04, -1.52),
      e.at(start + run, 3.04, -0.1),
      e.at(start, 0.07, -0.1),
    );
    d.rod(
      "楼梯斜扶手",
      0x655f54,
      e.at(start, 0.96, -0.12),
      e.at(start + run, 4.28, -0.12),
      0.068,
      6,
    );
  }
}

// Low entrance volumes project past the long street wing on the campus plate.
function porchWall(d, e, edge) {
  const width = e.length;
  if (edge === 0) return;
  const mid = width / 2;
  const openingWidth = Math.min(3.2, width * 0.43);
  const hole =
    edge === 2
      ? {
          l: mid - openingWidth / 2,
          r: mid + openingWidth / 2,
          base: 0,
          top: 2.83,
        }
      : null;
  piercedWall(e, "临街门厅砖墙", brick, 0, width, 0, 6.4, hole);
  if (edge === 2) {
    piercedWall(
      e,
      "门厅侧窗",
      0x536871,
      0.36,
      width - 0.36,
      0.7,
      2.7,
      hole,
      0.035,
    );
    doors(d, e, mid, Math.min(3.2, width * 0.43));
    for (const u of [0.22, width - 0.22]) {
      d.rod(
        "门厅方柱",
        0x9b8d7e,
        e.at(u, 0.16, 0.83),
        e.at(u, 3.13, 0.83),
        0.18,
        4,
      );
    }
    e.shelf("临街入口顶板", 0xc4b39e, 0, width, 3.15, 1.05);
  }
  e.face("门厅上层高窗", 0x546a70, 0.32, width - 0.32, 4.05, 5.79, 0.035);
  for (let x = 1.48; x < width - 0.4; x += 1.6)
    e.face("高窗竖框", frame, x - 0.04, x + 0.04, 4.05, 5.79, 0.075);
  e.shelf("临街雨篷挑檐", 0xcfc0a9, -0.07, width + 0.07, 6.4, 0.32);
  e.face("临街门厅檐缘", 0xae9b87, 0, width, 6.1, 6.4, 0.32);
}

function roofFrame(e, length, roof, isLow) {
  const start = isLow ? length * 0.095 : length * 0.13,
    end = length * (isLow ? 0.73 : 0.88);
  const inner = isLow ? -2.65 : -1.43,
    outer = isLow ? -0.46 : -0.34;
  const count = Math.max(3, Math.round((end - start) / (isLow ? 1.68 : 0.67)));
  const base = roof + (isLow ? 0.95 : 0.49);
  for (const z of [inner, outer]) {
    e.solid(
      "屋顶格架纵梁",
      0x968673,
      start - 0.12,
      end + 0.12,
      base,
      base + 0.18,
      z - 0.085,
      z + 0.085,
    );
    const posts = Math.max(2, Math.ceil((end - start) / 4));
    for (let i = 0; i <= posts; i++) {
      const x = start + ((end - start) * i) / posts;
      e.solid(
        "屋顶格架支脚",
        0x93836f,
        x - 0.1,
        x + 0.1,
        roof,
        base,
        z - 0.1,
        z + 0.1,
      );
    }
  }
  for (let i = 0; i <= count; i++) {
    const x = start + ((end - start) * i) / count;
    e.solid(
      "透空格架横梁",
      0xcdbe9f,
      x - 0.09,
      x + 0.09,
      base + 0.18,
      base + 0.37,
      inner - 0.26,
      outer + 0.25,
    );
  }
  if (isLow) {
    // The three small west-end housings are visible above the roof in the plate.
    const x = length * 0.048,
      w = Math.min(3.55, length * 0.095);
    e.solid("屋面凸起小间", 0xaf9c87, x, x + w, roof, roof + 2.32, -4.9, -1.6);
    e.solid(
      "凸起小间压顶",
      0xcdbfa9,
      x - 0.14,
      x + w + 0.14,
      roof + 2.32,
      roof + 2.5,
      -5.04,
      -1.46,
    );
  }
}

function shell(d, part, ring) {
  const bridge = part.style === "bridge",
    stair = part.style === "stair";
  const height = bridge ? part.bottom + 0.42 : part.rise || part.levels * 3.2;
  d.flat(
    part.name + (bridge ? "桥面" : "屋面"),
    bridge ? 0xb5b7bd : stair ? 0xcfc2ac : 0xd4c8b4,
    ring,
    height,
  );
  const winding = Math.sign(
    T.ShapeUtils.area(ring.map(([x, z]) => new T.Vector2(x, z))),
  );
  if (part.style === "class" || part.style === "spine")
    projectingFloors(d, part, ring, winding);
  if (bridge) d.flat("架空步廊底面", 0x797c7d, ring, part.bottom);
  ring.forEach((a, i) => {
    const e = elevation(d, a, ring[(i + 1) % ring.length], winding);
    if (i === 0 && (part.style === "pavilion" || stair))
      roofFrame(e, e.length, height, part.style === "pavilion");
    if (bridge) {
      e.face("架空步廊边梁", 0x888687, 0, e.length, part.bottom, height);
      if (i % 2 === 1) {
        for (const y of [0.48, 0.98])
          d.rod(
            "连廊横向护栏",
            0x6a706e,
            e.at(0, height + y),
            e.at(e.length, height + y),
            y > 0.5 ? 0.07 : 0.04,
            5,
          );
        const spans = Math.ceil(e.length / 1.55);
        for (let k = 0; k <= spans; k++) {
          const u = (e.length * k) / spans;
          d.rod(
            "连廊金属栏柱",
            0x757771,
            e.at(u, height),
            e.at(u, height + 0.98),
            0.055,
            5,
          );
        }
      }
    } else if (stair) {
      const width = Math.min(2.8, e.length - 0.3);
      const hole =
        part.door?.edge === i
          ? {
              l: (e.length - width) / 2,
              r: (e.length + width) / 2,
              base: 0,
              top: 2.83,
            }
          : null;
      piercedWall(e, "通高楼梯间砖墙", 0x998575, 0, e.length, 0, height, hole);
      e.face(
        "楼梯间石材顶边",
        0xd0c4ac,
        0,
        e.length,
        height - 0.22,
        height,
        0.09,
      );
      if (i === 2 || i === 0) {
        for (let y = 2.95; y < height - 0.5; y += 3.2)
          e.face(
            "楼梯间高侧窗",
            0x57676a,
            e.length * 0.27,
            e.length * 0.72,
            y,
            y + 0.5,
            0.04,
          );
      }
      if (part.door?.edge === i)
        doors(d, e, e.length * 0.5, Math.min(2.8, e.length - 0.3));
    } else if (part.style === "porch") porchWall(d, e, i);
    else if (part.style === "pavilion") pavilionWall(d, e, part, i);
    else teachingWall(d, e, part, i);
  });
}

export function buildWestTeaching(f, group, context, world) {
  const b = data.buildings[f.id];
  if (!b) return false;
  group.userData.district = "west-teaching";
  const footprint = new T.Box3();
  for (const part of b.parts) {
    const wing = new T.Group(),
      d = new MeshDraft(identity);
    wing.name = part.name;
    wing.userData = { kind: part.style, levels: part.levels };
    const ring = outline(part.ring, world);
    const pivot = new T.Vector3();
    for (const [x, z] of ring) {
      const corner = new T.Vector3(x, 0, z);
      footprint.expandByPoint(corner);
      pivot.add(corner);
    }
    pivot.divideScalar(ring.length);
    pivot.y = part.bottom || 0;
    shell(d, part, ring);
    d.finish(wing, context, f);
    for (const mesh of wing.children)
      mesh.geometry.translate(-pivot.x, -pivot.y, -pivot.z);
    wing.position.copy(pivot);
    group.add(wing);
  }
  // Per-wing and per-building pivots stay inside their own footprint on export.
  footprint.getCenter(group.position);
  for (const wing of group.children) wing.position.sub(group.position);
  const [walk, stop] = data.streetViews[f.id];
  const [u, v] = data.walks[walk][stop];
  context.streetApproaches.set(f.id, world([left + u * step, top - v * step]));
  group.userData.source = source;
  return true;
}

// The reference crowns meet above the planting beds but leave the path open at eye height.
function courtTree(d, x, z, h, seed) {
  const wood = 0x79634c,
    crownY = h * 0.78;
  d.rod("树庭乔木主干", wood, [x, 0.25, z], [x, crownY, z], h * 0.031, 7);
  for (let n = 0; n < 4; n++) {
    const a = seed + n * 2.4,
      reach = n === 3 ? 0 : h * 0.23;
    const cx = x + Math.cos(a) * reach,
      cz = z + Math.sin(a) * reach;
    const cy = crownY + (n === 3 ? h * 0.16 : Math.sin(a) * 0.38),
      radius = h * (n === 3 ? 0.28 : 0.25);
    d.rod("向上分生的树枝", wood, [x, h * 0.39, z], [cx, cy, cz], h * 0.018, 5);
    const swatches = [0x506d4c, 0x66855a, 0x799568, 0x8fa475];
    const loops = [
      [-0.79, 0.36],
      [-0.34, 0.91],
      [0.21, 1],
      [0.73, 0.67],
      [0.97, 0.13],
    ].map(([level, r], j) =>
      Array.from({ length: 8 }, (_, k) => {
        const ang = (k * Math.PI) / 4 + a + 0.11 * j,
          span = radius * r * (1 + 0.09 * Math.sin(3 * ang));
        return [
          cx + span * Math.cos(ang),
          cy + level * radius,
          cz + span * Math.sin(ang),
        ];
      }),
    );
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 8; k++) {
        const next = (k + 1) % 8;
        const shade = Math.min(
          3,
          Math.max(0, j - 1 + Number(Math.cos((k * Math.PI) / 4 + a) > 0.1)),
        );
        d.quad(
          "庭树分枝树冠",
          swatches[shade],
          loops[j][k],
          loops[j][next],
          loops[j + 1][next],
          loops[j + 1][k],
        );
      }
  }
}

export function teachingGarden(context, world, area) {
  const group = new T.Group();
  group.name = "西教学组团 · 教学翼之间的树庭";
  group.userData.district = "west-teaching";
  const objects = new Map(area.objects.map((f) => [f.id, f]));
  for (const [i, quad] of data.courtPaving.entries()) {
    const paving = new MeshDraft(identity);
    paving.paved("院门与廊下铺地", 0xabb2ac, outline(quad, world), 0.19);
    paving.finish(group, context, objects.get(i === 0 ? "823" : "943"));
  }
  for (const [i, bed] of data.beds.entries()) {
    const d = new MeshDraft(identity),
      ring = outline(bed, world);
    d.flat("庭院草地", 0x90a278, ring, 0.26);
    for (let j = 0; j < 4; j++) {
      const [x, z] = ring[j],
        [u, v] = ring[(j + 1) % 4];
      d.quad(
        "草地石缘",
        0xb6b19b,
        [x, 0.18, z],
        [u, 0.18, v],
        [u, 0.3, v],
        [x, 0.3, z],
      );
    }
    const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
    // Low flowering drifts follow the garden edge, below the view from the path.
    for (let k = 0; k < 9; k++) {
      const t = (0.7 + k * 0.94) / 9,
        inset = 0.16 + 0.055 * Math.sin(t * 5);
      const [cx, cz] = mix(
        mix(ring[0], ring[1], t),
        mix(ring[3], ring[2], t),
        inset,
      );
      const radius = 0.8 + 0.18 * Math.cos(k * 1.3 + i);
      const colors = [0x657653, 0x788b61, 0x90a073];
      for (let lobe = 0; lobe < 4; lobe++) {
        const ang = k * 2.2 + lobe * 2.1,
          high = lobe === 3;
        const x = cx + Math.cos(ang) * radius * (high ? 0.11 : 0.53);
        const z = cz + Math.sin(ang) * radius * (high ? 0.11 : 0.44);
        const h = high ? 0.91 : 0.68,
          r = radius * (high ? 0.65 : 0.57);
        const loops = [
          [0.3, 0.65],
          [h - 0.18, 1],
          [h, 0.57],
        ].map(([y, span]) =>
          Array.from({ length: 6 }, (_, j) => {
            const angle = (j * Math.PI) / 3 + ang;
            return [
              x + span * r * Math.cos(angle),
              y,
              z + span * r * Math.sin(angle),
            ];
          }),
        );
        for (let j = 0; j < 6; j++)
          for (let l = 0; l < 2; l++) {
            const n = (j + 1) % 6;
            d.quad(
              "树下低花灌木",
              colors[l + Number(Math.cos(j + ang) > 0.4)],
              loops[l][j],
              loops[l][n],
              loops[l + 1][n],
              loops[l + 1][j],
            );
          }
        d.flat(
          "低灌木冠面",
          colors[2],
          loops[2].map(([x, , z]) => [x, z]),
          h,
        );
        if ((i === 3 || i === 5) && !high && lobe === k % 3) {
          for (let j = 0; j < 3; j++) {
            const px = x + 0.11 * Math.cos(j * 2.1),
              pz = z + 0.11 * Math.sin(j * 2.1);
            d.flat(
              "庭院花丛",
              0xbe94a0,
              Array.from({ length: 6 }, (_, n) => [
                px + 0.096 * Math.cos((n * Math.PI) / 3),
                pz + 0.084 * Math.sin((n * Math.PI) / 3),
              ]),
              h + 0.017,
            );
          }
        }
      }
    }
    for (const [n, s, t] of [
      [0, 0.22, 0.45],
      [1, 0.54, 0.62],
      [2, 0.82, 0.41],
    ]) {
      const [x, z] = mix(mix(ring[0], ring[1], s), mix(ring[3], ring[2], s), t);
      courtTree(d, x, z, 6.1 + ((i * 3 + n * 2) % 4), i * 3 + n);
    }
    d.finish(
      group,
      context,
      objects.get(i < 2 ? "823" : i < 6 ? "943" : "838"),
    );
  }
  group.traverse((o) => {
    if (o.isMesh) o.layers.enable(streetCasterLayer);
  });
  return group;
}
