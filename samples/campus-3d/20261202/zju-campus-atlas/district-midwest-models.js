// Upper-storey work is registered to the glazing and roof planes of the individual
// shells. East / south distances are in atlas metres (the same axes as survey.js).
import * as T from "three";
import { MeshDraft, componentAtHit } from "./mesh-draft.js";
import survey from "./district-midwest-survey.json";

const windowFinishes = {
  piers: ["窗间竖壁柱", 0xac735c, 0.35],
  brick: ["双扇砖窗套", 0xab715b, 0.28],
  balcony: ["宿舍小开间阳台", 0xac8375, 0.82],
  deep: ["高层阳台隔片", 0x955e50, 0.83],
  stripe: ["分层浅石窗眉", 0xcbb98f, 0.34],
  bands: ["带窗分层压边", 0xc8b9a8, 0.24],
  fins: ["通高窗间肋", 0xb77b61, 0.45],
  curtain: ["玻璃端厅分格", 0x73909a, 0.19],
  classroom: ["浅石深窗眉", 0xd7c5a5, 0.43],
  gallery: ["横廊挑板", 0xbdaba1, 0.74],
  blue: ["蓝色钢窗套", 0x586c95, 0.15],
  pair: ["浅灰对开窗边", 0xb9b9b0, 0.2],
  lab: ["实验室侧扇与通风上亮", 0x858e93, 0.22],
  lattice: ["檐廊格扇", 0x815a45, 0.12],
  water: ["临水厅长窗分扇", 0x92857e, 0.22],
  steel: ["钢结构高侧窗", 0x798c91, 0.24],
  library: ["阅览厅窄竖分扇", 0xc8c5b8, 0.19],
  greenhouse: ["温室端墙开窗", 0xb7ccc6, 0.12],
  slits: ["灰墙竖窗套", 0x909499, 0.22],
  archwindow: ["拱廊内窗格扇", 0x956d50, 0.14],
};

const dim = (color, factor) =>
  new T.Color(color).multiplyScalar(factor).getHex();

function elevation(d, item) {
  const { type, at, axis, normal, bays, levels } = item;
  const [name, brick, depth] = windowFinishes[type];
  const shade = dim(brick, 0.67);
  const p = (x, y, offset) => [
    at[0] + axis[0] * x + normal[0] * offset,
    y,
    at[1] + axis[1] * x + normal[1] * offset,
  ];
  // Three faces of a projecting section: its face, return to the glass plane,
  // and the visible edge. No slab extends into a doorway or to an adjacent wing.
  function sill(x, X, y, height, depth, color = brick, label = name) {
    d.quad(
      label,
      color,
      p(x, y, depth),
      p(X, y, depth),
      p(X, y + height, depth),
      p(x, y + height, depth),
    );
    d.quad(
      label + "上沿",
      dim(color, 1.12),
      p(x, y + height, 0),
      p(x, y + height, depth),
      p(X, y + height, depth),
      p(X, y + height, 0),
    );
    d.quad(
      label + "端面",
      shade,
      p(x, y, 0),
      p(x, y, depth),
      p(x, y + height, depth),
      p(x, y + height, 0),
    );
  }
  function fin(x, width, y, Y, depth, color = brick, label = name) {
    d.quad(
      label,
      color,
      p(x, y, depth),
      p(x + width, y, depth),
      p(x + width, Y, depth),
      p(x, Y, depth),
    );
    d.quad(
      label + "窗洞侧缘",
      shade,
      p(x, y, 0),
      p(x, y, depth),
      p(x, Y, depth),
      p(x, Y, 0),
    );
    d.quad(
      label + "窗洞侧缘",
      dim(color, 0.81),
      p(x + width, y, 0),
      p(x + width, y, depth),
      p(x + width, Y, depth),
      p(x + width, Y, 0),
    );
  }
  for (const [x, width, pattern] of bays) {
    const X = x + width;
    for (const [y, Y] of levels[pattern]) {
      const h = Y - y,
        jamb = Math.min(0.24, width * 0.085);
      // Levels are the measured existing clear aperture. A continuous glazed end
      // screen may have a single very tall opening; articulate it in storeys.
      if (type === "curtain") {
        const columns = Math.max(2, Math.round(width / 2.5));
        for (let i = 1; i < columns; i++)
          fin(x + (width * i) / columns, 0.07, y, Y, depth);
        const transoms = Math.max(1, Math.round(h / 3.1));
        for (let i = 1; i < transoms; i++)
          sill(x, X, y + (h * i) / transoms, 0.12, depth + 0.1);
      } else if (type === "lattice" || type === "archwindow") {
        const columns = Math.max(2, Math.round(width / 0.68));
        for (let i = 1; i < columns; i++)
          fin(x + (width * i) / columns, 0.045, y, Y, depth);
        for (const t of [0.57, 0.78, 0.9]) sill(x, X, y + h * t, 0.055, depth);
      } else if (type === "balcony" || type === "deep" || type === "gallery") {
        sill(x - 0.11, X + 0.11, y - 0.12, 0.17, depth);
        fin(x - 0.07, 0.13, y, y + Math.min(h * 0.95, 1.58), depth);
        const rail = type === "gallery" ? 0xa79c8e : 0x776c66;
        sill(x, X, y + Math.min(0.57, h * 0.37), 0.1, depth, rail, "外沿扶栏");
        fin(
          x + width * 0.52,
          0.056,
          y + 0.02,
          y + Math.min(0.63, h * 0.42),
          depth,
          rail,
          "阳台栏杆竖档",
        );
      } else if (type === "piers" || type === "fins" || type === "brick") {
        fin(x - jamb * 0.4, jamb, y - 0.22, Y + 0.22, depth);
        if (type !== "fins")
          fin(X - jamb * 0.6, jamb, y - 0.22, Y + 0.22, depth);
        if (type === "brick")
          sill(
            x - 0.06,
            X + 0.06,
            y - 0.09,
            0.13,
            depth + 0.11,
            0xc8b5a4,
            "成对砖窗石沿",
          );
      } else if (
        type === "classroom" ||
        type === "stripe" ||
        type === "bands"
      ) {
        sill(x - 0.12, X + 0.12, Y - 0.055, 0.18, depth);
        if (type !== "bands")
          sill(x - 0.06, X + 0.06, y - 0.065, 0.1, depth * 0.74);
        if (type === "classroom")
          fin(x - 0.08, 0.11, y - 0.065, Y + 0.03, depth * 0.75);
      } else if (type === "slits") {
        const side = Math.min(0.55, width * 0.24);
        fin(x, side, y - 0.15, Y + 0.15, depth);
        fin(X - side, side, y - 0.15, Y + 0.15, depth);
        fin(
          x + width * 0.49,
          0.075,
          y,
          Y,
          depth * 0.57,
          0xb4b8b4,
          "浅色竖窗中框",
        );
      } else {
        const t = type === "lab" ? 0.73 : 0.5;
        fin(x + width * t, 0.07, y, Y, depth);
        sill(x, X, Y - Math.min(0.52, h * 0.29), 0.065, depth);
        if (type === "blue" || type === "pair" || type === "library") {
          fin(x - 0.035, 0.09, y, Y, depth);
          sill(x - 0.05, X + 0.05, y - 0.055, 0.1, depth + 0.08);
        }
        if (type === "steel" || type === "greenhouse")
          sill(x, X, y + h * 0.45, 0.055, depth);
      }
    }
  }
}

// Slice the sampled roof triangles to the surviving footprint of each marked
// element. Courtyards, overlap between roofs and neighbouring buildings are
// removed during registration. The low edge always sits on that wing's plane.
function clip(poly, axis, offset, positive) {
  const result = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const da = (a[axis] - offset) * positive,
      db = (b[axis] - offset) * positive;
    if (da >= -1e-8) result.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return result;
}

function roofDetail(d, source, id, local) {
  const { type, a, u, v, planes } = source;
  const coolDorm = ["1160", "1161", "1162", "1163"].includes(id);
  const metal = coolDorm ? 0x535b70 : id === "952" ? 0x80b8d3 : 0x979799;
  const deck = coolDorm ? 0x424b5e : 0x7d7d81;
  const cells = [];
  function rect(name, color, left, right, near, far, base, top) {
    cells.push({ name, color, left, right, near, far, base, top });
  }
  const flat = (h) => () => h;
  const breadth = Math.hypot(...v);
  const length = Math.hypot(...u);
  if (type === "gable" || type === "hip") {
    const rise = Math.min(1.8, breadth * 0.18);
    const lift = (x, z) =>
      0.12 +
      rise *
        Math.min(
          1,
          2 * z,
          2 - 2 * z,
          ...(type === "hip"
            ? [(x * length) / rise, ((1 - x) * length) / rise]
            : []),
        );
    const n =
      type === "hip" ? Math.max(2, Math.min(12, Math.ceil(length / 5))) : 1;
    for (let i = 0; i < n; i++)
      for (let side = 0; side < 2; side++)
        rect(
          "分翼折坡屋盖",
          side ? dim(metal, 0.77) : metal,
          i / n,
          (i + 1) / n,
          side * 0.5,
          (side + 1) * 0.5,
          flat(0),
          lift,
        );
  } else if (type === "seams" || type === "louver" || type === "pergola") {
    const count = Math.max(
      3,
      Math.min(30, Math.round(length / (type === "seams" ? 1.9 : 2.5))),
    );
    const span = Math.min(0.042, (type === "seams" ? 0.115 : 0.22) / length);
    if (type === "louver")
      rect("百叶下部凹槽", 0x5d6262, 0, 1, 0, 1, flat(0), flat(0.12));
    for (let i = 0; i <= count; i++) {
      const x = i / count,
        lo = Math.max(x - span, 0),
        hi = Math.min(1, x + span);
      if (type === "pergola") {
        rect("屋顶白色横梁", 0xd0d0c4, lo, hi, 0, 1, flat(0.85), flat(1.01));
        for (const z of [0, 0.94])
          rect(
            "横梁端部支座",
            0xb2b5aa,
            lo,
            hi,
            z,
            z + 0.06,
            flat(0),
            flat(0.85),
          );
      } else if (type === "louver")
        rect(
          "倾斜采光百叶",
          0xa0a5a8,
          lo,
          Math.min(1, hi + 0.37 / count),
          0.02,
          0.98,
          flat(0.12),
          (s) => 0.2 + 0.17 * (s - lo) * count,
        );
      else
        rect(
          "金属板屋面立缝",
          id === "952" ? 0xa0c6d6 : 0x777d82,
          lo,
          hi,
          0,
          1,
          flat(0),
          flat(0.13),
        );
    }
  } else if (type === "monitor") {
    rect("凸起采光带基座", 0xb8b4a7, 0, 1, 0, 1, flat(0), flat(0.35));
    const count = Math.max(2, Math.min(9, Math.round(length / 3.8)));
    for (let i = 0; i < count; i++) {
      rect(
        "采光带高侧窗",
        0x82949b,
        (i + 0.05) / count,
        (i + 0.94) / count,
        0.055,
        0.95,
        flat(0.35),
        (s, z) => 0.66 + 0.42 * z,
      );
      rect(
        "窗格间屋脊压条",
        0xd0cdc1,
        i / count,
        (i + 0.05) / count,
        0,
        1,
        flat(0.35),
        (s, z) => 0.76 + 0.42 * z,
      );
    }
  } else {
    const blade = type === "blade";
    rect(
      blade ? "实验翼屋顶竖壁" : "屋面女儿墙压顶",
      blade ? 0xc7beb3 : 0xc5c0b3,
      0,
      1,
      0,
      1,
      flat(0),
      flat(blade ? 1.65 : 0.32),
    );
  }
  for (const [xx, zz, k, rings] of planes) {
    const loops = rings.map((r) => r.map(([x, z]) => new T.Vector2(x, z)));
    const verts = rings.flat();
    const tris = T.ShapeUtils.triangulateShape(loops[0], loops.slice(1)).map(
      (t) => t.map((i) => verts[i]),
    );
    const point = ([s, t], h) => {
      const x = a[0] + u[0] * s + v[0] * t,
        z = a[1] + u[1] * s + v[1] * t;
      return local(x, xx * x + zz * z + k + h, z);
    };
    for (const cell of cells) {
      const { name, color, left, right, near, far, base, top } = cell;
      const boundaries = new Map();
      for (const triangle of tris) {
        let poly = clip(triangle, 0, left, 1);
        poly = clip(poly, 0, right, -1);
        poly = clip(poly, 1, near, 1);
        poly = clip(poly, 1, far, -1);
        if (poly.length < 3) continue;
        const area = Math.abs(
          poly.reduce((s, p, i) => {
            const q = poly[(i + 1) % poly.length];
            return s + p[0] * q[1] - p[1] * q[0];
          }, 0),
        );
        if (area < 1e-8) continue;
        const points = poly.map((p) => point(p, top(...p)));
        for (let i = 1; i < points.length - 1; i++)
          d.triangle(name, color, points[0], points[i], points[i + 1]);
        for (let i = 0; i < poly.length; i++) {
          const p = poly[i],
            q = poly[(i + 1) % poly.length];
          const ends = [p, q].map((v) =>
            v.map((n) => Math.round(n * 1e5)).join(","),
          );
          if (ends[0] === ends[1]) continue;
          const key = ends.sort().join("/");
          if (boundaries.has(key)) boundaries.delete(key);
          else boundaries.set(key, [p, q]);
        }
      }
      // Adjacent subdivisions in the same continuous hip are not internal walls.
      for (const [p, q] of boundaries.values()) {
        if (
          (type === "hip" || type === "gable") &&
          [0, 1].some(
            (axis) =>
              Math.abs(p[axis] - q[axis]) < 1e-6 &&
              p[axis] > 0.0001 &&
              p[axis] < 0.9999,
          )
        )
          continue;
        const A = point(p, base(...p)),
          B = point(q, base(...q)),
          C = point(q, top(...q)),
          D = point(p, top(...p));
        d.triangle(name + "侧缘", deck, A, B, C);
        d.triangle(name + "侧缘", deck, A, C, D);
      }
    }
  }
}

// The two waterside classrooms are single-storey in IMAP's illustration.
// Keep their exact ground-floor opening, sill, pavement and overhang. Only the
// old three-storey fallback above the first floor is cut off; move the roof
// with its original setback and coping intact. The other two sites keep their
// recorded storeys and get the grey cladding visible in their reference.
const surveyedShells = {
  881: { wall: 0xbbbbb9, glass: 0x506994, single: true },
  873: { wall: 0xbab9b3, glass: 0x556a8c, single: true },
  70000030: { wall: 0xc8c8bd, glass: 0x686d70 },
  840: { wall: 0x87888c, glass: 0x5e6774 },
};
const wallNames = new Set(["实体外墙", "墙垛", "窗下墙", "过梁"]);
function calibratedShell(f, group, context, finish) {
  const top = 3.56,
    reduction = 6.4;
  for (const mesh of [...group.children]) {
    if (mesh.name === "屋面" && finish.single) {
      mesh.position.y -= reduction;
      mesh.material = context.mat(f.id === "881" ? 0xc4c3c0 : 0xc9c5b7, false);
      continue;
    }
    const geometry = mesh.geometry;
    if (!geometry?.index || !componentAtHit({ object: mesh, faceIndex: 0 }))
      continue;
    const result = new MeshDraft((x, y, z) => new T.Vector3(x, y, z));
    const { position, color } = geometry.attributes,
      indices = geometry.index.array;
    const rgb = new T.Color();
    for (let i = 0; i < indices.length; i += 3) {
      const name = componentAtHit({ object: mesh, faceIndex: i / 3 });
      let vertices = Array.from(indices.subarray(i, i + 3), (j) =>
        new T.Vector3().fromBufferAttribute(position, j),
      );
      let tint = rgb.fromBufferAttribute(color, indices[i]).getHex();
      if (wallNames.has(name)) {
        const normal = vertices[1]
          .clone()
          .sub(vertices[0])
          .cross(vertices[2].clone().sub(vertices[0]))
          .normalize();
        tint = dim(finish.wall, 0.9 + 0.075 * normal.x + 0.05 * normal.z);
      } else if (name === "窗玻璃") tint = finish.glass;
      if (finish.single) {
        if (name.startsWith("退台")) {
          for (const p of vertices) p.y -= reduction;
        } else {
          // The fallback mesh stores Float32 coordinates. Snap its existing
          // storey seam to the clipping height before creating intersections.
          for (const p of vertices)
            if (Math.abs(p.y - top) < 1e-5) p.y = top;
          const clipped = [];
          for (let j = 0; j < vertices.length; j++) {
            const a = vertices[j],
              b = vertices[(j + 1) % vertices.length];
            if (a.y <= top) clipped.push(a);
            if ((a.y < top && b.y > top) || (a.y > top && b.y < top))
              clipped.push(a.clone().lerp(b, (top - a.y) / (b.y - a.y)));
          }
          vertices = clipped;
        }
      }
      for (let j = 1; j + 1 < vertices.length; j++)
        result.triangle(name, tint, vertices[0], vertices[j], vertices[j + 1]);
    }
    const index = context.pickables.indexOf(mesh);
    if (index >= 0) context.pickables.splice(index, 1);
    group.remove(mesh);
    geometry.dispose();
    mesh.material.dispose();
    result.finish(group, context, f);
  }
  if (finish.single)
    group.userData.heightBasis = "single_storey_visible_on_zju_imap";
}

function clearFallback(group, context) {
  for (const mesh of [...group.children]) {
    const i = context.pickables.indexOf(mesh);
    if (i >= 0) context.pickables.splice(i, 1);
    group.remove(mesh);
    mesh.geometry?.dispose();
    // MeshDraft owns its vertex-colour batch material; plain roofs use the
    // campus material cache and may still belong to another building.
    if (mesh.material?.vertexColors) mesh.material.dispose();
  }
}

function surveyedVolume(d, volume, id, local, existingDoor) {
  const { ring, roofVertices, roofTriangles, height, rows, wall, roof, style } =
    volume;
  const footprint = ring.map(([x, z]) => new T.Vector2(x, z));
  const sign = Math.sign(T.ShapeUtils.area(footprint));
  const flat = ["70000037", "1168", "1172"].includes(id);
  const roofPoint = ([x, rise, z]) =>
    local(x, height + 0.24 + (flat ? 0 : rise), z);
  for (const tri of roofTriangles) {
    const [a, b, c] = tri.map((i) => roofPoint(roofVertices[i]));
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (n.y < 0) n.negate();
    d.triangle(
      flat ? "浅色平顶" : "分翼相交坡面",
      dim(roof, 1 + n.x * 0.36 + n.z * 0.22),
      a,
      b,
      c,
    );
  }
  // Keep the existing inferred door if the nearest path changes in a later
  // ground survey. Pick the edge opposite its threshold, not a whole new bay.
  const [, D0, D1, doorY, doorTop] = existingDoor ?? volume.door;
  const mid = new T.Vector2(...D0).lerp(new T.Vector2(...D1), 0.5);
  const thresholdAxis = new T.Vector2(...D1)
    .sub(new T.Vector2(...D0))
    .normalize();
  let doorEdge = -1,
    nearest = Infinity;
  footprint.forEach((a, i) => {
    const delta = footprint[(i + 1) % ring.length].clone().sub(a),
      len = delta.length();
    const axis = delta.divideScalar(len);
    const distance = a
      .clone()
      .addScaledVector(
        axis,
        T.MathUtils.clamp(mid.clone().sub(a).dot(axis), 0, len),
      )
      .distanceTo(mid);
    const cost = distance + 8 * (1 - Math.abs(axis.dot(thresholdAxis)));
    if (cost < nearest) {
      nearest = cost;
      doorEdge = i;
    }
  });
  for (const [i, start] of footprint.entries()) {
    const delta = footprint[(i + 1) % ring.length].clone().sub(start),
      len = delta.length();
    const axis = delta.divideScalar(len),
      normal = new T.Vector2(sign * axis.y, -sign * axis.x);
    const wallColor = dim(wall, 0.87 + normal.x * 0.11 + normal.y * 0.065);
    const at = (s, y, n = 0) => [
      start.x + s * axis.x + n * normal.x,
      y,
      start.y + s * axis.y + n * normal.y,
    ];
    const panel = (name, col, l, r, lo, hi, n = 0) =>
      d.quad(name, col, at(l, lo, n), at(r, lo, n), at(r, hi, n), at(l, hi, n));
    const horizontal = (name, col, l, r, y, n, N) =>
      d.quad(name, col, at(l, y, n), at(r, y, n), at(r, y, N), at(l, y, N));
    const side = (name, col, s, lo, hi, n, N) =>
      d.quad(name, col, at(s, lo, n), at(s, lo, N), at(s, hi, N), at(s, hi, n));
    const amount = volume.bays[i] || Math.max(1, Math.round(len / 4));
    const hasDoor = volume.portal && i === doorEdge;
    const distance = mid.clone().sub(start).dot(axis);
    const half = Math.min(
      0.5 + new T.Vector2(...D0).distanceTo(new T.Vector2(...D1)) * 0.5,
      len * 0.44,
    );
    const center = T.MathUtils.clamp(distance, half, len - half);
    const left = center - half,
      right = center + half;
    const runs = hasDoor
      ? [
          [0, left],
          [right, len],
        ]
      : [[0, len]];
    for (const [l, r] of runs) {
      if (r - l < 0.07) continue;
      const count = Math.max(1, Math.round(((r - l) / len) * amount));
      for (let j = 0; j < count; j++) {
        const w = (r - l) / count,
          x = l + j * w,
          X = x + w;
        if (w < 1.1) {
          panel("端墙短砖垛", wallColor, x, X, 0.12, height);
          continue;
        }
        const a = x + w * (flat ? 0.14 : 0.17),
          b = X - w * (flat ? 0.14 : 0.17);
        panel("楼翼通高窗间垛", wallColor, x, a, 0.12, height);
        panel("楼翼通高窗间垛", wallColor, b, X, 0.12, height);
        for (let row = 0; row < rows; row++) {
          const floor = 0.12 + ((height - 0.12) * row) / rows,
            ceiling = 0.12 + ((height - 0.12) * (row + 1)) / rows;
          const sill = floor + (flat ? 1.27 : 0.86),
            head = ceiling - (flat ? 0.63 : 0.49);
          panel("实墙窗下裙板", wallColor, a, b, floor, sill);
          panel("窗眉下挂梁", wallColor, a, b, head, ceiling);
          side("深窗侧壁", dim(wall, 0.65), a, sill, head, 0, -0.32);
          side("深窗侧壁", dim(wall, 0.76), b, sill, head, 0, -0.32);
          horizontal(
            "楼翼窗台石",
            flat ? 0xb9b7ad : 0xbca993,
            a,
            b,
            sill,
            -0.32,
            0.13,
          );
          panel(
            "内退分扇玻璃",
            flat ? 0x637073 : 0x57686d,
            a,
            b,
            sill,
            head,
            -0.32,
          );
          panel(
            "窄窗钢梃",
            0x929187,
            (a + b) * 0.5 - 0.055,
            (a + b) * 0.5 + 0.055,
            sill,
            head,
            -0.27,
          );
          if (style === "balcony" && row > 0) {
            horizontal(
              "宿舍阳台挑板",
              0xa39387,
              a - 0.15,
              b + 0.15,
              sill - 0.15,
              -0.15,
              0.77,
            );
            panel(
              "挑板前口",
              0x8c8179,
              a - 0.15,
              b + 0.15,
              sill - 0.3,
              sill - 0.15,
              0.77,
            );
            panel(
              "宿舍阳台扶栏",
              0x6e6766,
              a - 0.12,
              b + 0.12,
              sill + 0.55,
              sill + 0.65,
              0.74,
            );
            side(
              "阳台短隔墙",
              dim(wall, 0.78),
              a,
              sill - 0.15,
              sill + 0.65,
              0,
              0.77,
            );
            panel(
              "阳台栏杆",
              0x7d7672,
              (a + b) * 0.5 - 0.045,
              (a + b) * 0.5 + 0.045,
              sill - 0.15,
              sill + 0.6,
              0.72,
            );
          } else if (style === "stripe") {
            horizontal(
              "石色窗眉上沿",
              0xc4ad77,
              a - 0.13,
              b + 0.13,
              head + 0.19,
              -0.03,
              0.28,
            );
            panel(
              "石色窗楣",
              0xb79d68,
              a - 0.13,
              b + 0.13,
              head,
              head + 0.19,
              0.28,
            );
          }
        }
      }
    }
    if (hasDoor) {
      const back = [D0, D1].sort(
        (a, b) => (a[0] - b[0]) * axis.x + (a[1] - b[1]) * axis.y,
      );
      const q = (j, y) => [back[j][0], y, back[j][1]];
      for (const [j, s] of [
        [0, left],
        [1, right],
      ])
        d.quad(
          "原入口门洞侧壁",
          dim(wall, 0.76),
          at(s, doorY),
          q(j, doorY),
          q(j, doorTop),
          at(s, doorTop),
        );
      d.quad(
        "入口上壁",
        dim(wall, 0.7),
        at(left, doorTop),
        at(right, doorTop),
        q(1, doorTop),
        q(0, doorTop),
      );
      d.quad(
        "门槛及进深",
        0xc3b8a3,
        at(left, doorY),
        q(0, doorY),
        q(1, doorY),
        at(right, doorY),
      );
      d.quad(
        "内退入口门",
        0x4d6062,
        q(0, doorY),
        q(1, doorY),
        q(1, doorTop),
        q(0, doorTop),
      );
      panel("门厅上墙", wallColor, left, right, doorTop, height);
      horizontal(
        "原通路入口雨棚",
        0xaaa69c,
        left - 0.2,
        right + 0.2,
        doorTop + 0.25,
        -0.18,
        1.25,
      );
    }
    panel(
      "檐口封边",
      flat ? 0xb9b2a3 : dim(roof, 0.8),
      0,
      len,
      height,
      height + 0.24,
    );
    if (id === "70000037" && i >= 3 && i <= 5)
      panel("屋顶短墙", 0xc8c9ba, 0, len, height + 0.24, height + 0.91);
  }
}

// Capture the threshold in the actual running scene. Ordinary façades infer
// their entrance from the active footpath network; the render's door overrides
// the recorded fallback if those routes have since changed.
function currentThreshold(group) {
  const corners = [];
  for (const mesh of group.children) {
    const g = mesh.geometry;
    if (!g?.index || !componentAtHit({ object: mesh, faceIndex: 0 })) continue;
    for (let i = 0; i < g.index.count; i += 3) {
      if (componentAtHit({ object: mesh, faceIndex: i / 3 }) !== "内退入口门")
        continue;
      for (let j = i; j < i + 3; j++)
        corners.push(
          new T.Vector3()
            .fromBufferAttribute(g.attributes.position, g.index.getX(j))
            .applyMatrix4(mesh.matrixWorld),
        );
    }
  }
  if (!corners.length) return null;
  const low = Math.min(...corners.map((p) => p.y)),
    high = Math.max(...corners.map((p) => p.y));
  const first = corners.find((p) => p.y === low),
    last = corners.find(
      (p) => p.y === low && p.distanceToSquared(first) > 0.01,
    );
  return last ? [0, [first.x, first.z], [last.x, last.z], low, high] : null;
}

export function refineMidwest(f, group, context, world) {
  const record = survey.buildings[f.id];
  if (!record || f.kind !== "building") return null;
  if (surveyedShells[f.id])
    calibratedShell(f, group, context, surveyedShells[f.id]);
  group.updateWorldMatrix(true, false);
  const inverse = group.matrixWorld.clone().invert();
  const local = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(inverse);
  const draft = new MeshDraft(local);
  if (record.volumes) {
    group.updateWorldMatrix(true, true);
    const threshold = currentThreshold(group);
    clearFallback(group, context);
    for (const volume of record.volumes)
      surveyedVolume(draft, volume, f.id, local, threshold);
    delete group.userData.roofSurvey;
    delete group.userData.roofFeatures;
    group.userData.footprint =
      "ZJU IMAP individually traced wing eaves at grade";
    group.userData.heightBasis = f.floors
      ? "map_floors_x_3.2"
      : "unrecorded_storeys_schematic_from_zju_imap";
  }
  for (const face of record.elevations) elevation(draft, face);
  for (const roof of record.roofs) roofDetail(draft, roof, f.id, local);
  const layer = new T.Group();
  layer.name = f.name + " · 校图分翼与立面";
  layer.userData = { id: f.id, source: "ZJU IMAP zjg / hotmap_221027." + f.id };
  draft.finish(layer, context, f);
  if (!layer.children.length) return null;
  group.add(layer);
  return record.note;
}
