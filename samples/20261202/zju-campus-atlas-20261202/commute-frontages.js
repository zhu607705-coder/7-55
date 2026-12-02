// Street-scale details registered to the existing map walls. The pinned campus
// photo and IMAP illustration supply the material and bay references.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import walkways from "./details/walkways.json";

function elevation(a, b, nx, nz) {
  const width = a.distanceTo(b);
  const ux = (b.x - a.x) / width,
    uz = (b.z - a.z) / width;
  return new MeshDraft(
    (u, y, v) => new T.Vector3(a.x + u * ux + v * nx, y, a.z + u * uz + v * nz),
  );
}

export function libraryWall(
  a,
  b,
  middle,
  bottom,
  top,
  parent,
  context,
  feature,
) {
  const width = a.distanceTo(b),
    ux = (b.x - a.x) / width,
    uz = (b.z - a.z) / width;
  const side = Math.sign((a.x - middle.x) * -uz + (a.z - middle.z) * ux);
  const d = elevation(a, b, -uz * side, ux * side);
  const highWing = bottom > 2;
  const gallery = top < 14 && !highWing;
  const outside = !gallery && !highWing;
  const margin = Math.min(width * 0.08, 2.15),
    n = Math.max(2, Math.round((width - 2 * margin) / (gallery ? 3.5 : 2.9)));
  const bay = (width - 2 * margin) / n;
  // The tall, narrow glazing and projecting stone fins are visible in the library photo.
  // Keep the solid corner returns, and split the glazing at each floor slab.
  const sill = highWing ? bottom + 0.42 : 1.23;
  const head = top - 0.72;
  for (let i = 0; i < n; i++) {
    const left = margin + i * bay,
      right = left + bay;
    const pier = outside ? 0.22 * bay : 0.12 * bay;
    const start = left + pier,
      end = right - pier;
    d.box("窗洞外框", 0x77766a, start, end, sill, head, 0.018, 0.14);
    const paneLeft = start + 0.12,
      paneRight = end - 0.12;
    const floorCount = highWing
      ? Math.max(1, Math.round((head - sill) / 3.5))
      : gallery
        ? 3
        : 4;
    for (let floor = 0; floor < floorCount; floor++) {
      const y = sill + ((head - sill) * floor) / floorCount,
        h = (head - sill) / floorCount;
      // Glazing remains dark where the frame returns cast shade. Muted interior blinds
      // make the floor bays readable without baking a photographic facade onto the mesh.
      const tint =
        floor === 0
          ? [0x566665, 0x596962, 0x63706a][i % 3]
          : [0x627779, 0x768a88, 0x697f80, 0x798c88][
              (floor + Math.floor(i / 2)) % 4
            ];
      d.quad(
        "深框窗玻璃",
        tint,
        [paneLeft, y + 0.16, 0.145],
        [paneRight, y + 0.16, 0.145],
        [paneRight, y + h - 0.12, 0.145],
        [paneLeft, y + h - 0.12, 0.145],
      );
      if ((i + floor) % 5 === 2)
        d.box(
          "室内遮光帘上沿",
          0x9ea99f,
          paneLeft + 0.045,
          paneRight - 0.045,
          y + h * 0.76,
          y + h - 0.15,
          0.148,
          0.152,
        );
      d.box(
        "窗扇过梁",
        0x888d80,
        paneLeft,
        paneRight,
        y + h * 0.69,
        y + h * 0.69 + 0.067,
        0.15,
        0.22,
      );
      d.box(
        "双扇中梃",
        0x989b8d,
        (start + end) / 2 - 0.035,
        (start + end) / 2 + 0.035,
        y + 0.17,
        y + h - 0.12,
        0.15,
        0.23,
      );
      if (floor + 1 < floorCount)
        d.box(
          "楼层石横框",
          0xbeb9a8,
          start - 0.05,
          end + 0.05,
          y + h - 0.1,
          y + h + 0.12,
          0.14,
          0.36,
        );
    }
    if (!gallery) {
      d.box(
        "窗间石肋",
        0xccc6b5,
        start - 0.17,
        start + 0.03,
        sill - 0.13,
        head + 0.09,
        0.03,
        highWing ? 0.37 : 0.58,
      );
      d.box(
        "窗间肋脚",
        0xbab3a4,
        start - 0.2,
        start + 0.06,
        sill - 0.25,
        sill - 0.02,
        0.06,
        0.61,
      );
    }
  }
  d.box(
    "浅石窗台线脚",
    0xb3afa1,
    margin - 0.3,
    width - margin + 0.3,
    sill - 0.19,
    sill - 0.03,
    0.01,
    0.44,
  );
  d.box("檐下阴缝", 0x737971, 0, width, top - 0.51, top - 0.27, 0.04, 0.37);
  d.box(
    "挑檐石口",
    0xd3cfc0,
    -0.14,
    width + 0.14,
    top - 0.27,
    top + 0.03,
    -0.03,
    0.71,
  );
  if (outside) {
    d.box("首层基脚", 0xb6b0a1, 0, width, 0.66, 1.09, 0.018, 0.39);
    d.box("首层腰线阴角", 0x888679, 0, width, 4.48, 4.65, 0.02, 0.6);
    d.box("浅石腰线滴水口", 0xc6beaa, 0, width, 4.65, 4.89, 0.02, 0.78);
    for (let i = 0; i <= n; i += 2) {
      const x = margin + i * bay - 0.15;
      d.box("首层廊柱", 0xc4bcab, x - 0.23, x + 0.23, 1.03, 4.48, 0.02, 0.73);
      d.box("廊柱柱础", 0xada694, x - 0.31, x + 0.31, 0.86, 1.38, 0.02, 0.82);
    }
  }
  d.finish(parent, context, feature);
}

export function libraryWestWalk(a, b, dx, dz, parent, context, feature) {
  const length = a.distanceTo(b);
  const d = elevation(a, b, dx, dz);
  // This walk fits on the paved apron inside the existing west-side planting
  // beds. The route and the entrance at the south steps stay in their map positions.
  d.box("西翼步道铺石", 0xbab3a2, 0, length, 0.22, 0.28, 1.7, 4.85);
  d.box("临馆步道镶边", 0x908f85, 0, length, 0.28, 0.31, 4.68, 4.85);
  for (let i = 1.6; i < length; i += 1.8)
    d.flat(
      "铺面伸缩缝",
      0x9d9b90,
      [
        [i, 1.7],
        [i + 0.034, 1.7],
        [i + 0.034, 4.67],
        [i, 4.67],
      ],
      0.284,
    );
  for (const fraction of [0.18, 0.43, 0.73]) {
    const x = length * fraction;
    for (const u of [x - 1, x + 0.85])
      d.box("石凳脚", 0x968c7f, u, u + 0.19, 0.29, 0.64, 3.8, 4.33);
    d.box("临馆长凳", 0xbdb3a2, x - 1.22, x + 1.22, 0.63, 0.77, 3.76, 4.38);
  }
  const courtStart = length * 0.365,
    courtEnd = length * 0.619;
  for (let i = 0; i < 5; i++) {
    const reach = 1.61 - i * 0.32;
    const tread = 0.43 + i * 0.143;
    d.box(
      "西庭铺石踏步",
      i % 2 ? 0xbab5a7 : 0xc5bfaf,
      courtStart,
      courtEnd,
      0.28,
      tread,
      -0.15,
      reach,
    );
    d.box(
      "踏步边线",
      0x9e9688,
      courtStart,
      courtEnd,
      tread - 0.055,
      tread,
      reach - 0.011,
      reach + 0.014,
    );
  }
  // The west link is recessed behind the two wings. Low beds flank the broad
  // landing on the existing one-metre podium; their sizes are illustrative.
  for (const u of [courtStart + 2.7, courtEnd - 4.8]) {
    d.box("西庭花池石边", 0xb7b09e, u, u + 2.25, 1.001, 1.39, -7.9, -1.7);
    d.box(
      "西庭花池土面",
      0x837c65,
      u + 0.13,
      u + 2.12,
      1.38,
      1.41,
      -7.76,
      -1.84,
    );
    for (let j = 0; j < 4; j++) {
      const centerZ = -2.58 - 1.3 * j,
        centerX = u + 1.1;
      const lower = [],
        upper = [];
      for (let k = 0; k < 7; k++) {
        const a = (k * Math.PI * 2) / 7 + 0.35 * j;
        lower.push([
          centerX + Math.cos(a) * 0.96,
          centerZ + Math.sin(a) * 0.88,
        ]);
        upper.push([centerX + Math.cos(a) * 0.65, centerZ + Math.sin(a) * 0.6]);
      }
      for (let k = 0; k < 7; k++) {
        const n = (k + 1) % 7;
        d.quad(
          "片植灌丛",
          k < 3 ? 0x899676 : 0x738265,
          [lower[k][0], 1.41, lower[k][1]],
          [lower[n][0], 1.41, lower[n][1]],
          [upper[n][0], 1.93, upper[n][1]],
          [upper[k][0], 1.93, upper[k][1]],
        );
      }
      d.flat("灌丛冠面", j % 2 ? 0x9ca785 : 0xa3ac8d, upper, 1.93);
    }
  }
  d.finish(parent, context, feature);
}

// Register the public-facing door to the same arrival point used by campus walking.
export function diningDoor(edges) {
  const [a, b, t] = walkways.places["711"],
    from = walkways.nodes[a],
    to = walkways.nodes[b];
  const x = from[0] + (to[0] - from[0]) * t,
    z = from[1] + (to[1] - from[1]) * t;
  let nearest;
  for (const [index, e] of edges.entries()) {
    if (!e.outer) continue;
    const dx = e.b.x - e.a.x,
      dz = e.b.z - e.a.z,
      length = Math.hypot(dx, dz);
    if (length < 3.4) continue;
    const station = T.MathUtils.clamp(
      ((x - e.a.x) * dx + (z - e.a.z) * dz) / length,
      0,
      length,
    );
    const distance = Math.hypot(
      x - e.a.x - (dx * station) / length,
      z - e.a.z - (dz * station) / length,
    );
    if (!nearest || distance < nearest.distance)
      nearest = { index, station, distance };
  }
  return nearest;
}

export function diningPorch(d, pt, middle, width) {
  const span = Math.min(4.2, width * 0.76),
    y = 3.65;
  // The shallow metal canopy and glazing echo the atlas photo. The roof size is schematic.
  d.quad(
    "食堂入口挑篷",
    0xb3bdb8,
    pt(middle - span, y, 0),
    pt(middle + span, y, 0),
    pt(middle + span, y, 2.85),
    pt(middle - span, y, 2.85),
  );
  d.quad(
    "挑篷深色前缘",
    0x626e6b,
    pt(middle - span, y - 0.24, 2.85),
    pt(middle + span, y - 0.24, 2.85),
    pt(middle + span, y, 2.85),
    pt(middle - span, y, 2.85),
  );
  for (const side of [-1, 1]) {
    const x = middle + side * (span - 0.24);
    d.rod(
      "门厅金属立柱",
      0x9caa9f,
      pt(x, 0.39, 2.56),
      pt(x, y, 2.56),
      0.095,
      8,
    );
    d.rod("雨棚后拉撑", 0x737c75, pt(x, y + 0.86, 0.13), pt(x, y, 2.48), 0.04);
  }
  for (let i = 0; i < 3; i++) {
    const front = 3.76 - i * 0.39,
      height = 0.247 + i * 0.065;
    d.quad(
      "门厅花岗石平台",
      0xbab5a7,
      pt(middle - span - 0.5, height, 0),
      pt(middle + span + 0.5, height, 0),
      pt(middle + span + 0.5, height, front),
      pt(middle - span - 0.5, height, front),
    );
  }
}

const housing = new Set(["714", "922"]);
// Add only to long outward-facing bays, preserving the ordinary builder's
// measured openings, walls and registered entrance rather than replacing them.
export function campusStreetBay(d, f, edge, cut, floor, base, top, door) {
  if (!edge.outer || edge.a.distanceTo(edge.b) < 12) return;
  const [l, r] = cut,
    width = r - l;
  if (width < 1.25) return;
  const length = edge.a.distanceTo(edge.b),
    ux = (edge.b.x - edge.a.x) / length,
    uz = (edge.b.z - edge.a.z) / length;
  const pt = (x, y, z) => [
    edge.a.x + ux * x + edge.nx * z,
    y,
    edge.a.z + uz * x + edge.nz * z,
  ];
  const face = (name, c, L, R, B, T, Z) =>
    d.quad(name, c, pt(L, B, Z), pt(R, B, Z), pt(R, T, Z), pt(L, T, Z));
  const slab = (name, c, L, R, y, depth) => {
    face(name, c, L, R, y - 0.13, y, depth);
    d.quad(
      name,
      c,
      pt(L, y, 0.015),
      pt(R, y, 0.015),
      pt(R, y, depth),
      pt(L, y, depth),
    );
  };
  if (f.id === "711") {
    // White panels and long mullioned dining-room windows in the campus photo.
    face("食堂浅色石材墙垛", 0xd1cfc4, l - 0.24, l - 0.02, base, top, 0.037);
    slab("食堂层间压顶", 0xbcbcb2, l - 0.35, r + 0.35, top - 0.03, 0.34);
  } else if (housing.has(f.id) && !door && edge.nz > 0.2 && edge.nx < 0.72) {
    // Purple Cloud 3 and 4 have enclosed paired windows. A neighboring dorm's
    // balcony photo is shared by the directory, not evidence of a balcony here.
    const m = (l+r)/2;
    const local = d.local(pt);
    local.box("紫云并窗中央砖柱",0xae8875,m-.20,m+.20,base+.22,top-.28,-.19,.055);
    slab("并窗外挑窗台",0xc4b8a6,l-.09,r+.09,base+.98,.25);
  }
}
