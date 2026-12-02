// Baked, wheel-scale geometry for parked bicycles; riding keeps its animated model.
const steel = 0x657675,
  rubber = 0x343f42,
  alloy = 0xc0c6be;
const privatePaints = [0x586d79, 0x965f55, 0x748b76, 0x655e69, 0xae9580];
const glyphRuns = new Map();

function glyphRows(text) {
  if (glyphRuns.has(text)) return glyphRuns.get(text);
  const canvas = document.createElement("canvas"),
    w = 24 * Array.from(text).length + 4,
    h = 26;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.font = 'bold 23px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2);
  const pixels = ctx.getImageData(0, 0, w, h).data,
    rows = [];
  for (let y = 0; y < h; y++) {
    let start = -1;
    for (let x = 0; x <= w; x++) {
      const filled = x < w && pixels[4 * (y * w + x) + 3] >= 108;
      if (filled && start < 0) start = x;
      else if (!filled && start >= 0) {
        rows.push([start, x, y]);
        start = -1;
      }
    }
  }
  const glyph = { rows, w, h };
  glyphRuns.set(text, glyph);
  return glyph;
}
// Actual geometry exports the Chinese characters with the sign, without an external font or image dependency.
function lettering(d, text, cx, cy, z, width, height, reverse = false) {
  const glyph = glyphRows(text),
    scale = Math.min(width / glyph.w, height / glyph.h);
  for (const [a, b, row] of glyph.rows) {
    const x1 = cx + (a - glyph.w / 2) * scale * (reverse ? -1 : 1),
      x2 = cx + (b - glyph.w / 2) * scale * (reverse ? -1 : 1);
    const hi = cy + (glyph.h / 2 - row) * scale;
    d.quad(
      "导向牌字面 · " + text,
      0xf2ebcf,
      [x1, hi, z],
      [x2, hi, z],
      [x2, hi - scale, z],
      [x1, hi - scale, z],
    );
  }
}
export function directions(d, spec, x, z) {
  d.box("指路牌柱脚", 0xaca99a, x - 0.18, x + 0.18, 0, 0.14, z - 0.18, z + 0.18);
  d.rod("方向牌立柱", steel, [x, 0.13, z], [x, 3.05, z], 0.065, 8);
  const a = (spec.heading * Math.PI) / 180,
    ca = Math.cos(a),
    sa = Math.sin(a);
  const poleX = spec.origin[0] + ca * x - sa * z,
    poleZ = spec.origin[1] + sa * x + ca * z;
  spec.directions.forEach(([name, dx, dz], i) => {
    const ang = Math.atan2(dz - poleZ, dx - poleX) - a,
      c = Math.cos(ang),
      s = Math.sin(ang);
    const arm = d.local((u, y, v) => [x + c * u - s * v, y, z + s * u + c * v]);
    const base = 2.57 - i * 0.42,
      top = base + 0.36;
    arm.box("搪瓷路牌 · " + name, 0x305d58, 0.04, 1.55, base, top, -0.033, 0.033);
    for (const front of [-1, 1]) {
      const face = front * 0.034;
      arm.triangle(
        "指向箭头",
        0x305d58,
        arm.frame(1.54, base, face),
        arm.frame(1.82, (base + top) / 2, face),
        arm.frame(1.54, top, face),
      );
      arm.quad(
        "导向牌下缘",
        0xabb6a0,
        [0.12, base + 0.025, face],
        [1.48, base + 0.025, face],
        [1.48, base + 0.04, face],
        [0.12, base + 0.04, face],
      );
      lettering(arm, name, 0.81, (base + top) / 2, front * 0.039, 1.32, 0.268, front < 0);
      arm.triangle(
        "白色箭尖",
        0xe1dcbf,
        arm.frame(1.49, base + 0.1, face * 1.15),
        arm.frame(1.64, base + 0.18, face * 1.15),
        arm.frame(1.49, base + 0.26, face * 1.15),
      );
    }
  });
}

function wheel(d, z, name) {
  const rings = 20,
    y = 0.342;
  function at(i, r, x) {
    const a = (i * 2 * Math.PI) / rings;
    return [x, y + r * Math.sin(a), z + r * Math.cos(a)];
  }
  for (let i = 0; i < rings; i++) {
    for (const x of [-0.029, 0.029]) {
      d.quad(name, rubber, at(i, 0.341, x), at(i + 1, 0.341, x), at(i + 1, 0.296, x), at(i, 0.296, x));
      d.quad(name, alloy, at(i, 0.296, x), at(i + 1, 0.296, x), at(i + 1, 0.28, x), at(i, 0.28, x));
    }
    d.quad(
      name,
      rubber,
      at(i, 0.341, -0.029),
      at(i, 0.341, 0.029),
      at(i + 1, 0.341, 0.029),
      at(i + 1, 0.341, -0.029),
    );
    if (i % 2 === 0) d.rod(name, 0x829291, [i % 4 ? 0.019 : -0.019, y, z], at(i + 1, 0.285, 0), 0.006, 4);
  }
  d.rod(name, steel, [-0.08, y, z], [0.08, y, z], 0.036, 8);
}
function bicycle(d, station, shared, index) {
  const yaw = shared ? 0.016 * Math.sin(index * 2) : 0.11 * Math.sin(index * 4 + 0.5);
  const lean = shared ? 0.035 : 0.09,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  const b = d.local((x, y, z) => [station + x * c + z * s + lean * y, 0.174 + y, -x * s + z * c]);
  const item = (shared ? "共享车" : "私人车") + " " + String(index + 1) + " · ";
  const paint = shared ? 0x5a9fba : privatePaints[index % privatePaints.length];
  const tube = (p, q, r = 0.031, col = paint) => b.rod(item + "车架", col, p, q, r, 6);
  const rear = [0, 0.342, -0.525],
    crank = [0, 0.303, -0.05],
    seat = [0, 0.792, -0.218],
    head = [0, 0.847, 0.36];
  wheel(b, rear[2], item + "后轮");
  wheel(b, 0.52, item + "前轮");
  tube(crank, seat, 0.044);
  tube(crank, rear);
  tube(rear, seat, 0.024);
  if (shared || index % 3 === 1) {
    tube(seat, [0, 0.448, -0.07], 0.04);
    tube([0, 0.448, -0.07], [0, 0.48, 0.125], 0.046);
    tube([0, 0.48, 0.125], head, 0.05);
  } else {
    tube(seat, head, 0.029);
    tube(crank, head, 0.044);
  }
  for (const x of [-0.056, 0.056]) {
    tube([x, 0.342, 0.52], [x, 0.59, 0.46], 0.02);
    tube([x, 0.59, 0.46], head, 0.023);
    tube([x, 0.342, -0.525], crank, 0.021);
  }
  tube(seat, [0, 0.904, -0.25], 0.021, alloy);
  b.box(item + "鞍座", rubber, -0.093, 0.093, 0.903, 0.958, -0.395, -0.155);
  tube(head, [0, 1.01, 0.395], 0.021, alloy);
  for (const side of [-1, 1]) {
    const bend = [0.19 * side, 1.066, 0.39],
      grip = [0.286 * side, 1.07, 0.335];
    tube([0, 1.015, 0.395], bend, 0.018, alloy);
    tube(bend, grip, 0.024, rubber);
    const y = 0.302 + 0.101 * side;
    tube([0.045 * side, 0.302, -0.05], [0.092 * side, y, -0.091], 0.017, steel);
    b.box(
      item + "脚踏",
      rubber,
      0.13 * side - 0.047,
      0.13 * side + 0.047,
      y - 0.022,
      y + 0.022,
      -0.139,
      -0.065,
    );
  }
  tube([0, 0.32, -0.09], [-0.195, 0.015, -0.22], 0.015, steel);
  if (shared) {
    b.box(item + "后轮锁盒", 0xd6c98b, -0.07, 0.07, 0.579, 0.68, -0.61, -0.434);
    b.box(item + "前篮底", 0x61767a, -0.175, 0.175, 0.718, 0.753, 0.455, 0.711);
    for (const xx of [-0.19, 0.19])
      for (const zz of [0.43, 0.73]) {
        const top = [xx, 0.956, zz];
        b.rod(item + "车篮", steel, [xx * 0.86, 0.744, 0.585 + (zz - 0.585) * 0.75], top, 0.013, 5);
        b.rod(item + "车篮", steel, top, [-xx, 0.956, zz], 0.015, 5);
      }
    for (const xx of [-0.19, 0.19]) {
      b.rod(item + "车篮", steel, [xx, 0.956, 0.43], [xx, 0.956, 0.73], 0.015, 5);
      b.rod(item + "车篮", steel, [xx * 0.94, 0.845, 0.45], [xx * 0.94, 0.845, 0.71], 0.011, 5);
    }
    b.box(item + "后挡泥板", paint, -0.056, 0.056, 0.668, 0.706, -0.718, -0.375);
  } else {
    b.box(item + "后货架", steel, -0.1, 0.1, 0.67, 0.694, -0.74, -0.417);
    tube([0.065, 0.342, -0.525], [0.09, 0.673, -0.69], 0.013, steel);
  }
}
const stripes = 0xe3dcc0;
export function bicycleBay(d, spec) {
  const [w, l] = spec.size;
  d.paved(
    "非机动车停放硬地",
    0xafa99b,
    [
      [-w / 2, -l / 2],
      [w / 2, -l / 2],
      [w / 2, l / 2],
      [-w / 2, l / 2],
    ],
    0.164,
    "slab",
  );
  for (const rack of spec.racks) {
    const shared = rack.type === "shared",
      pitch = shared ? 0.9 : 1.03;
    const lo = rack.at - 0.48,
      hi = rack.at + (rack.spaces - 1) * pitch + 0.48;
    for (const z of [-1.08, 1.1]) d.box("停车区划线", stripes, lo, hi, 0.165, 0.174, z - 0.045, z + 0.045);
    for (const x of [lo, hi]) d.box("停车区划线", stripes, x - 0.045, x + 0.045, 0.165, 0.174, -1.12, 1.14);
    for (let i = 0; i < rack.spaces; i++) {
      const x = rack.at + i * pitch;
      if (shared) {
        if (i % 4 === 0) d.rod("共享车定位道钉", 0xc6b268, [x, 0.166, 1.24], [x, 0.182, 1.24], 0.066, 8);
      } else if (i % 2 === 0) {
        const rackX = x - 0.33;
        for (const z of [-0.52, 0.32])
          d.rod("倒U形停车架", alloy, [rackX, 0.166, z], [rackX, 0.79, z], 0.032, 8);
        d.rod("倒U形停车架", alloy, [rackX, 0.79, -0.52], [rackX, 0.79, 0.32], 0.034, 8);
      }
      if (!rack.empty.includes(i)) bicycle(d, x, shared, i);
    }
    const x = lo + 0.18,
      z = -1.42;
    d.rod("停车标识杆", steel, [x, 0.16, z], [x, 1.86, z], 0.035, 8);
    d.box("停车牌", shared ? 0x347887 : 0x415f65, x - 0.35, x + 0.35, 1.38, 1.88, z - 0.024, z + 0.024);
    for (const side of [-1, 1])
      lettering(d, shared ? "共享" : "停车", x, 1.63, z + side * 0.027, 0.58, 0.31, side < 0);
  }
  for (const [x, z] of spec.trees) {
    d.box("路侧树池石边", 0xa19f8c, x - 0.83, x + 0.83, 0, 0.18, z - 0.83, z + 0.83);
    d.flat(
      "透水树池",
      0x827c65,
      [
        [x - 0.69, z - 0.69],
        [x + 0.69, z - 0.69],
        [x + 0.69, z + 0.69],
        [x - 0.69, z + 0.69],
      ],
      0.19,
    );
  }
  directions(d, spec, w / 2 + 0.46, 1.25);
}
