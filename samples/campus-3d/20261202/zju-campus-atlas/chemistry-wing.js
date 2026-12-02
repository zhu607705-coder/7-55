// Zhou Houfu Building. The school illustration shows the turquoise end bay
// and staggered roof heights. The street photograph resolves the perforated screen.
const pale = 0xc4c2b6;
const dark = 0x555851;

function perforatedBay(d, left, right, bottom, top) {
  const cols = 4, rows = 8;
  const dx = (right - left) / cols, dy = (top - bottom) / rows;
  const thickness = Math.min(dx * 0.38, 0.48);
  const depth = 0.42, back = 0.82;
  // The glazing is continuous behind the screen. Gaps between the stone bars
  // expose it from the front and reveal the side of the openings at an angle.
  d.quad("格栅后深窗玻璃", 0x38474c, [left, bottom, 1.12], [right, bottom, 1.12], [right, top, 1.12], [left, top, 1.12]);
  for (let i = 0; i <= cols; i++) {
    const x = left + dx * i;
    d.box("镂空灰砖竖肋", dark, Math.max(left, x - thickness / 2), Math.min(right, x + thickness / 2), bottom, top, depth, back);
  }
  for (let i = 0; i < cols; i++) {
    const a = left + i * dx + thickness / 2, b = a + dx - thickness;
    for (let j = 0; j <= rows; j++) {
      const y = bottom + dy * j;
      d.box("镂空灰砖横肋", 0x62645b, a, b, Math.max(bottom, y - dy * 0.19), Math.min(top, y + dy * 0.19), depth, back);
    }
  }
}

export function drawChemistryWing(d, w, l, h, entrance) {
  const turn = w * 0.185, crown = h - 1.65, band = l * 0.43;
  const bays = Math.max(5, Math.round((w - turn) / 7.6));
  const pitch = (w - turn) / bays;
  const color = [0x3d6b6b, 0x4c7c79, 0x49726e];
  // The glazed stair end continues above the lower bays across the long roof.
  const columns = 5;
  for (let i = 0; i < columns; i++) {
    const a = turn * i / columns, b = turn * (i + 1) / columns;
    const isDoor = entrance && (i === 2 || i === 3);
    const foot = isDoor ? 3.15 : 0.27;
    d.quad("青绿玻璃端厅", color[i % 3], [a, foot, 0.53], [b, foot, 0.53], [b, crown, 0.53], [a, crown, 0.53]);
    d.box("端厅幕墙竖梃", 0x81918b, a, a + 0.11, 0.27, crown, 0.38, 0.54);
    for (let y = 3.16; y < crown; y += 3.07)
      d.box("端厅玻璃横梃", 0x788883, a, b, y, y + 0.12, 0.39, 0.54);
    if (isDoor) {
      d.quad("端厅深处入口", 0x344348, [a,0.27,1.2],[b,0.27,1.2],[b,3.15,1.2],[a,3.15,1.2]);
      d.box("端厅门框", 0x89928a, a, a + 0.11, 0.27, 3.15, 1.03, 1.21);
    }
  }
  for (let i = 0; i < bays; i++) {
    const a = turn + i * pitch, b = a + pitch;
    d.box("跨层浅石框柱", pale, a, a + 0.53, 0.25, crown + 0.28, 0.0, band + 0.12);
    perforatedBay(d, a + 0.53, b, 0.46, crown - 0.37);
    for (const y of [h / 3, 2 * h / 3])
      d.box("双层窗间石梁", pale, a + 0.53, b, y - 0.15, y + 0.16, 0.12, 0.84);
  }
  d.box("端面侧缘石框", pale, w - 0.38, w, 0.25, crown + 0.22, -0.06, 1.12);
  d.box("下跨屋面", 0xa8a69a, 0, w, crown - 0.37, crown - 0.13, 0.15, band);
  d.box("分跨屋面前缘", pale, 0, w, crown - 0.38, crown + 0.02, -0.08, 0.24);
  d.box("高跨青绿玻璃带", 0x407772, 0, w, crown - 0.15, h, band, l);
  for (let x = 0.15; x < w; x += 2.1)
    d.box("青绿带细分格", 0x768e85, x, x + 0.08, crown - 0.06, h, band - 0.09, band);
  d.box("后跨浅色屋盖", 0xd5d0bb, -0.18, w + 0.18, h - 0.06, h + 0.24, band - 0.22, l + 0.18);
}
