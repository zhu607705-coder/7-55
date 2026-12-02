// Court-facing elevation in the Zhejiang Daily photograph linked in the atlas.
// Coordinates run from left to right as seen from the court. Depth increases indoors.
const stone = 0xc9c9c3;
const sill = 0xabafa9;
const frame = 0x444f58;

function panel(d, name, color, a, b, bottom, top, depth) {
  d.quad(name, color, [a, bottom, depth], [b, bottom, depth], [b, top, depth], [a, top, depth]);
}

function roofRing(d, name, outer, inner, edge, ridge, colors) {
  const corners = ([x0, x1, z0, z1]) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const outside = corners(outer), inside = corners(inner);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const point = ([x, z], y) => [x, y, z];
    d.quad(name, colors[i], point(outside[i], edge), point(outside[j], edge), point(inside[j], ridge), point(inside[i], ridge));
  }
  return inside;
}

function shoulder(d, start, end, depth, length, h) {
  // Light wall at the foot; tall punched windows rise through the upper stone frame.
  const bays = Math.max(2, Math.round((end - start) / 3.45));
  const pitch = (end - start) / bays;
  d.box("侧翼石材基座", sill, start, end, 0.2, 1.0, depth, depth + 0.6);
  const split = h * 0.34;
  for (let i = 0; i < bays; i++) {
    const a = start + i * pitch, b = a + pitch;
    const left = a + 0.16 * pitch, right = b - 0.16 * pitch;
    d.box("侧翼石柱", stone, a, left, 1.0, h, depth, depth + 0.7);
    d.box("侧翼石柱", stone, right, b, 1.0, h, depth, depth + 0.7);
    d.box("侧翼宽窗台墙", stone, left, right, split - 0.7, split + 0.55, depth, depth + 0.7);
    d.box("侧翼窗楣", stone, left, right, h - 0.42, h, depth, depth + 0.7);
    panel(d, "侧翼内退高窗", i % 3 === 0 ? 0x586977 : 0x4b5b63, left, right, 1.0, h - 0.41, depth + 0.65);
    for (const y of [h * 0.57, h * 0.79])
      d.box("侧翼窗横梃", frame, left, right, y, y + 0.1, depth + 0.53, depth + 0.65);
  }
  d.box("侧翼低檐", 0x72797b, start, end, h, h + 0.26, depth - 0.42, length + 0.22);
}

function portico(d, axis, half, head) {
  const left = axis - half, right = axis + half, recess = 2.55;
  d.box("学习中心门厅平台", 0xc5c3b8, left - 1.0, right + 1.0, 0.14, 0.47, -4.15, recess + 0.12);
  d.box("门廊内顶", 0x777a76, left, right, head - 0.25, head, -0.04, recess);
  for (const x of [left, right - 0.38])
    d.box("门厅内退侧墙", 0x979c97, x, x + 0.38, 0.47, head, 0.05, recess);
  panel(d, "门厅深处玻璃", 0x35404b, left, right, 0.47, head - 0.25, recess);
  const leaf = Math.min(1.3, half / 3);
  d.box("入口上亮横框", frame, left + 0.4, right - 0.4, 3.0, 3.14, recess - 0.15, recess);
  for (let i = -2; i <= 2; i++)
    d.box("入口玻璃门梃", 0x757f83, axis + i * leaf - 0.07, axis + i * leaf + 0.07, 0.47, 3.0, recess - 0.15, recess);
  const front = -3.65;
  for (const x of [left, right]) {
    d.box("门廊前石柱", stone, x - 0.28, x + 0.28, 0.47, head - 0.28, front + 0.40, front + 1.05);
    d.box("门廊后石柱", stone, x - 0.25, x + 0.25, 0.47, head - 0.28, -0.32, 0.22);
  }
  const edge = head - 0.23, ridge = head + 0.58;
  d.box("入口雨棚暗底", 0x565b60, left - 1.0, right + 1.0, edge - 0.17, edge, front, 0.61);
  d.flat("雨棚下表面", 0x666969, [[left - 1, front], [right + 1, front], [right + 1, 0.61], [left - 1, 0.61]], edge - 0.17);
  const top = roofRing(d, "雨棚三面斜檐", [left - 1, right + 1, front, 0.61], [left, right, -0.16, 0.30], edge, ridge, [0x767b7d,0x696e73,0x848a89,0x686c70]);
  d.flat("雨棚脊盖", 0x7d8385, top, ridge);
}

function curtain(d, left, right, h, axis) {
  const count = 10, pitch = (right - left) / count;
  const lobbyHeight = h * 0.275, half = pitch * 2;
  const levels = [0.42, lobbyHeight, h * 0.51, h * 0.755, h - 0.52];
  const glass = [
    [0x465963, 0x506470, 0x485c69],
    [0x546976, 0x677b86, 0x526775],
    [0x708693, 0x899ba7, 0x657c8a],
    [0x8d9eaa, 0x9eafb7, 0x798f9c],
  ];
  for (let i = 0; i < count; i++) {
    const a = left + i * pitch, b = a + pitch;
    const doorway = i >= 3 && i < 7;
    const start = doorway ? lobbyHeight : levels[0];
    for (let level = doorway ? 1 : 0; level < 4; level++) {
      const y0 = levels[level], y1 = levels[level + 1];
      for (let j = 0; j < 3; j++) {
        const x = a + pitch * j / 3, next = a + pitch * (j + 1) / 3;
        panel(d, "学习中心通高幕墙", glass[level][(i + j) % 3], x, next, y0, y1, 0.57);
        if (j > 0) d.box("幕墙窄竖梃", frame, x - 0.045, x + 0.045, y0, y1, 0.42, 0.58);
      }
      d.box("幕墙玻璃横框", frame, a, b, y1 - 0.12, y1, 0.38, 0.58);
    }
    if (i > 0) {
      const foot = (i === 3 || i === 7) ? 0.45 : start;
      d.box("跨层浅石竖框", stone, a - 0.16, a + 0.16, foot, h - 0.37, -0.30, 0.57);
    }
  }
  for (const x of [left, right - 0.56])
    d.box("幕墙外沿石框", stone, x, x + 0.56, 0.32, h, -0.32, 0.65);
  d.box("幕墙通长石楣", stone, left, right, h - 0.52, h, -0.32, 0.65);
  d.box("入口过梁", 0x979996, axis - half, axis + half, lobbyHeight - 0.18, lobbyHeight + 0.14, -0.04, 0.62);
  portico(d, axis, half, lobbyHeight);
}

function crown(d, left, right, length, h) {
  // A setback dark neck separates the thin projecting eave from the stone lintel.
  const edge = h + 1.48;
  d.box("檐下退入暗层", 0x444a51, left + 0.73, right - 0.73, h, edge, 0.79, length - 0.75);
  for (let x = left + 0.97; x < right - 0.82; x += 0.6)
    d.box("檐下竖格", 0x555b60, x, x + 0.12, h + 0.12, edge - 0.1, 0.72, 0.81);
  const outer = [left - 1.45, right + 1.45, -1.55, length + 1.22];
  const upper = [left + 2.0, right - 2.0, 2.35, length - 2.03];
  const eaves = roofRing(d, "学习中心四面深灰挑檐", outer, upper, edge, edge + 0.32, [0x565e65,0x62696e,0x727a7d,0x4e565b]);
  d.flat("宽檐暗色檐底", 0x4a4e53, [[outer[0], outer[2]], [outer[1], outer[2]], [outer[1], outer[3]], [outer[0], outer[3]]], edge - 0.16);
  d.box("外挑薄封檐", 0x515960, ...outer.slice(0, 2), edge - 0.16, edge, ...outer.slice(2));
  d.flat("退台屋面", 0x686e71, eaves, edge + 0.32);
  d.box("上层屋冠暗边", 0x525960, ...upper.slice(0, 2), edge + 0.32, edge + 0.67, ...upper.slice(2));
  const top = roofRing(d, "内收低坡屋冠", upper, [left + 3.9, right - 3.9, 4.4, length - 4.0], edge + 0.67, edge + 1.58, [0x838b92,0x788086,0x939b9e,0x6a737b]);
  d.flat("上层浅灰屋面", 0x899197, top, edge + 1.58);
}

export const shoulderSetback = 2.45;
export const shoulderDrop = 0.76;

export function drawLearningCenter(d, width, length, height, axis) {
  // The road-side footprint spans the whole block. Only the courtyard pavilion
  // carries the tall glass front. Its width/height is taken from the frontal photo.
  const half = Math.min(height * 1.01, width * 0.31);
  const left = axis - half, right = axis + half;
  const low = height - shoulderDrop;
  for (const [a,b] of [[0, left],[right, width]])
    shoulder(d, a, b, shoulderSetback, length, low);
  for (const x of [left, right]) {
    d.quad("中央玻璃厅侧返墙", 0xb2b6b3, [x, 0.3, 0], [x, 0.3, shoulderSetback], [x, height, shoulderSetback], [x, height, 0]);
    d.quad("屋冠侧面收口", 0x9fa6a6, [x, low, shoulderSetback], [x, low, length], [x, height, length], [x, height, shoulderSetback]);
  }
  panel(d, "主厅后侧屋面收口", 0xa4aaa6, left, right, low, height, length);
  d.box("主厅屋面压顶", 0xa7adae, left, right, height - 0.12, height, 0, length);
  curtain(d, left, right, height, axis);
  crown(d, left, right, length, height);
}
