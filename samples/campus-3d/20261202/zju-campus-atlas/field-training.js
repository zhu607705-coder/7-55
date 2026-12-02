// Local +Z faces the climber. Both sides of the wall, the panel folds and the holds are solid geometry.
import * as T from "three";

const xLines = [-7.65, -5.7, -3.35, -2.6, 2.65, 3.8, 5.95, 7.65];
const levels = [0, 2.9, 5.4, 8.2, 10.8];
const relief = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0.19, 0.26, 0.62, 0.17, 0.17, 0.66, 0.35, 0.12],
  [0.39, 1.42, 0.74, 0.32, 0.32, 1.35, 2.05, 0.3],
  [0.59, 0.9, 2.0, 0.49, 0.49, 1.72, 0.76, 0.43],
  [0.78, 1.66, 1.21, 0.65, 0.65, 1.09, 1.89, 0.78],
];
const stone = [
  [0x8499ac, 0x60778e, 0x9caeb6, 0xd4cdca, 0xc3b7ad, 0xa49994, 0xcbbdaf],
  [0x7994ae, 0x425566, 0x647e96, 0xdad4d0, 0xc3b7ad, 0xd0c3b8, 0xc3b6a9],
  [0x7690aa, 0x354855, 0x8398ad, 0xd7d0cb, 0xb8aaa7, 0xcbbdb3, 0xbfb2a7],
  [0x748ba0, 0x4c6479, 0x5c7489, 0xd3cdc9, 0xc2b5ab, 0xafa3a0, 0xcdc2b7],
];

function panel(x, y) {
  const col = Math.max(0, xLines.findIndex((end, i) => i > 0 && x <= end) - 1);
  const row = Math.max(0, levels.findIndex((end, i) => i > 0 && y <= end) - 1);
  const u = (x - xLines[col]) / (xLines[col + 1] - xLines[col]);
  const v = (y - levels[row]) / (levels[row + 1] - levels[row]);
  const [p, q] = relief[row].slice(col, col + 2),
    [s, r] = relief[row + 1].slice(col, col + 2);
  return v < u ? p + (q - p) * u + (r - q) * v : p + (r - s) * u + (s - p) * v;
}
function hold(d, x, y, size, angle, color) {
  const name = "立体岩点",
    shell = [];
  for (let i = 0; i < 6; i++) {
    const a = angle + (i * Math.PI) / 3,
      dx = Math.cos(a) * size * (i === 1 ? 1.2 : 1);
    const dy = Math.sin(a) * size * 0.72;
    shell.push([x + dx, y + dy, panel(x + dx, y + dy) + 0.017]);
  }
  const peak = d.frame(x + size * 0.14, y + size * 0.12, panel(x, y) + size * 0.91);
  for (let i = 0; i < 6; i++) {
    const tone = new T.Color(color).multiplyScalar([0.72, 0.92, 1, 0.93, 0.8, 0.66][i]);
    d.triangle(name, tone.getHex(), d.frame(...shell[i]), d.frame(...shell[(i + 1) % 6]), peak);
  }
}
export function climbingWall(d) {
  d.box("蓝灰训练地面", 0x7d9d9e, -9.6, 9.6, 0, 0.085, -3.5, 6.5);
  for (let i = 0; i < 6; i++)
    d.box(
      "分片落地区",
      i % 2 ? 0xbdbdba : 0xc7c7c2,
      -7.85 + i * 2.62,
      -5.25 + i * 2.62,
      0.085,
      0.121,
      -0.12,
      4.4,
    );
  for (let j = 0; j < levels.length - 1; j++)
    for (let i = 0; i < xLines.length - 1; i++) {
      const x = xLines[i],
        X = xLines[i + 1],
        y = levels[j],
        Y = levels[j + 1];
      const face = [
        [x, y, relief[j][i]],
        [X, y, relief[j][i + 1]],
        [X, Y, relief[j + 1][i + 1]],
        [x, Y, relief[j + 1][i]],
      ].map((p) => d.frame(...p));
      const color = stone[j][i],
        speed = i === 3;
      d.triangle(speed ? "速度线浅灰岩板" : "难度线切面岩板", color, face[0], face[1], face[2]);
      d.triangle(
        speed ? "速度线浅灰岩板" : "难度线切面岩板",
        speed ? color : new T.Color(color).multiplyScalar(0.91).getHex(),
        face[0],
        face[2],
        face[3],
      );
    }
  // The pink line follows the right-hand dihedral in the venue photograph.
  const corners = [
    [7.1, 0.22],
    [5.95, 5.4],
    [3.8, 5.6],
    [5.95, 8.2],
    [3.9, 10.7],
  ];
  for (let i = 1; i < corners.length; i++) {
    const [a, b] = corners[i - 1],
      [c, e] = corners[i];
    for (let s = 0; s < 10; s++) {
      const band = (t, k) => {
        const x = a + (c - a) * t + k,
          y = b + (e - b) * t;
        return [x, y, panel(x, y) + 0.032];
      };
      d.quad(
        "玫红折面边带",
        0xbc497c,
        band(s / 10, -0.1),
        band(s / 10, 0.1),
        band((s + 1) / 10, 0.1),
        band((s + 1) / 10, -0.1),
      );
    }
  }
  const colors = [0xb95445, 0xeabb45, 0x6c9d74, 0x548fa9, 0xcb7192, 0x855977];
  let seed = 6081;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const lane of [-1.25, 1.34])
    for (let k = 0; k < 22; k++)
      hold(
        d,
        lane + 0.48 * Math.sin(k * 2.08),
        0.5 + k * 0.465,
        0.135 + (k % 3) * 0.026,
        k * 0.9,
        0xad5149,
      );
  for (let i = 0; i < 205; i++) {
    const x = (next() - 0.5) * 14.8,
      low = i < 95;
    const y = low ? 0.3 + next() * 2.15 : 2.5 + next() * 8.0;
    if (!low && x > -2.65 && x < 2.68) continue;
    hold(d, x, y, 0.077 + next() * 0.113, next() * 6.28, colors[Math.floor(next() * colors.length)]);
  }
  for (const side of [-1, 1]) {
    const outer = side * 8.95,
      inner = side * 7.75;
    for (const [x, z] of [
      [outer, -2.45],
      [outer, 1.7],
      [inner, -2.45],
    ]) {
      d.box("钢架独立柱脚", 0x90918b, x - 0.29, x + 0.29, 0, 0.19, z - 0.29, z + 0.29);
      d.rod("两侧钢管立柱", 0x868e8f, [x, 0.19, z], [x, 11.9, z], 0.092, 8);
    }
    for (let i = 0; i < 3; i++) {
      const a = 0.22 + i * 3.84,
        b = a + 3.84;
      for (const [z, Z] of [
        [-2.45, 1.7],
        [1.7, -2.45],
      ])
        d.rod("侧架交叉撑", 0x859090, [outer, a, z], [outer, b, Z], 0.056);
      if (side === 1) d.rod("背架水平系杆", 0x737d80, [outer, b, -2.45], [-outer, b, -2.45], 0.07);
      d.rod("背架斜撑", 0x76848a, [inner, a, -2.45], [0, b, -2.45], 0.06);
    }
    d.quad(
      "岩壁侧封边",
      0x788184,
      [side * 7.65, 0.1, -0.25],
      [side * 7.65, 0.1, 0],
      [side * 7.65, 10.8, 0.78],
      [side * 7.65, 10.8, -0.25],
    );
  }
  for (let i = 0; i < 13; i++) {
    const x = -9.35 + i * 1.44;
    d.quad(
      "折边金属雨棚",
      i % 2 ? 0xc0bbb0 : 0xcac4b8,
      [x, 11.98, -3.2],
      [x + 1.44, 11.98, -3.2],
      [x + 1.44, 12.18, 2.9],
      [x, 12.18, 2.9],
    );
    d.rod("雨棚底部椽条", 0x987d58, [x, 11.83, -3.2], [x, 12.03, 2.9], 0.065);
  }
  d.rod("棚前横梁", 0x9a967f, [-9.35, 12.07, 2.8], [9.35, 12.07, 2.8], 0.12, 8);
  for (const x of [-5.8, -1.3, 1.4, 5.7]) {
    const high = [x, 10.91, panel(x, 10.8) + 0.32],
      mid = [x + 0.095, 5.7, 2.16];
    d.rod("顶部保护锚与绳索", 0xb8a671, high, mid, 0.022);
    d.rod("顶部保护锚与绳索", 0xb8a671, mid, [x + 0.13, 0.24, 2.32], 0.022);
  }
}

export function pullUpBars(d) {
  for (const [row, side] of [
    [0, -1],
    [1, 1],
  ]) {
    const z = side * 3.92;
    d.box("单杠下缓冲地面", row ? 0xb6a88d : 0xb4a78f, -18.4, 18.4, 0, 0.075, z - 1.55, z + 1.5);
    for (let unit = 0; unit < 5; unit++) {
      const x = -16.1 + unit * 7.05 + (row ? 0.65 : 0);
      const heights = row ? [1.62, 1.94] : [2.18, 2.44];
      for (let p = 0; p < 3; p++) {
        const X = x + p * 1.71,
          top = heights[Math.min(p, 1)] + 0.065;
        d.rod("海蓝单杠立柱", 0x456b84, [X, 0.08, z], [X, top, z], 0.063, 10);
        d.rod("圆柱帽", 0x8aa9ad, [X, top, z], [X, top + 0.035, z], 0.066, 10);
        d.box("立柱锚板", 0x7f8278, X - 0.145, X + 0.145, 0.075, 0.113, z - 0.145, z + 0.145);
        if (p < 2) {
          const h = heights[p];
          d.rod("横向握杠", 0xa4a38b, [X, h, z], [X + 1.71, h, z], 0.029, 10);
          for (const end of [X, X + 1.71])
            d.rod("杠端夹箍", 0xd7ae54, [end - 0.082, h, z], [end + 0.082, h, z], 0.047, 8);
        }
      }
    }
  }
}

// One net and suspended ladder in the adjacent blue training court. The
// venue photographs identify this equipment; the bay dimensions are approximate.
export function ropeFrame(d, corners) {
  const at = (i, h) => [corners[i][0], h, corners[i][1]];
  const along = (a, b, t, y) => [
    corners[a][0] + (corners[b][0] - corners[a][0]) * t,
    y,
    corners[a][1] + (corners[b][1] - corners[a][1]) * t,
  ];
  for (let i = 0; i < 4; i++) {
    const [x, z] = corners[i];
    d.box("拓展架柱脚", 0x999988, x - 0.23, x + 0.23, 0.025, 0.17, z - 0.23, z + 0.23);
    d.rod("拓展架钢柱", 0x465d6a, at(i, 0.17), at(i, 7.8), 0.093, 8);
    d.rod("拓展架顶梁", 0x546c78, at(i, 7.67), at((i + 1) % 4, 7.67), 0.09, 8);
  }
  for (let j = 0; j <= 12; j++) {
    const t = 0.035 + j * 0.04;
    d.rod("垂直攀网", 0xb39e78, along(0, 1, t, 0.55), along(0, 1, t, 7.62), 0.021, 4);
  }
  for (let j = 0; j < 15; j++) {
    const y = 0.55 + j * 0.49;
    d.rod("垂直攀网", 0xb39e78, along(0, 1, 0.035, y), along(0, 1, 0.515, y), 0.021, 4);
  }
  for (const t of [0.72, 0.88])
    d.rod("悬梯边绳", 0x8c8a79, along(0, 1, t, 0.65), along(0, 1, t, 7.65), 0.032);
  for (let i = 0; i < 7; i++) {
    const y = 0.73 + i * 0.96;
    d.rod("悬梯横档", 0xad8756, along(0, 1, 0.72, y), along(0, 1, 0.88, y), 0.052, 8);
  }
}
