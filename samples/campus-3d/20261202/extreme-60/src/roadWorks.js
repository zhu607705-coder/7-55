// All dimensions are metres. The same profile cuts the road mesh and places the rim.
export const pit = { halfWidth: 1.12, halfDepth: 1.02, depth: 0.34 };
export const bumpSpacing = 1.6;
export const workSites = {
  noon: [
    ["pit", 0.1, 246],
    ["shortcut", -5.73, 455],
    ["truck", 0, 465],
    ["pit", -0.28, 578],
  ],
  morning: [
    ["pit", 0.05, 133],
    ["shortcut", -5.73, 470],
    ["truck", 0, 486],
    ["pit", 0.2, 572],
  ],
};
export function paveBlock(b, col, start, end, sites) {
  let from = start - 0.03;
  const slab = (x1, x2, a, z) => {
    if (z > a && x2 > x1)
      b(col, (x1 + x2) / 2, -0.066, start - (a + z) / 2, x2 - x1, 0.12, z - a);
  };
  for (const [type, x, mid] of sites) {
    if (
      type !== "pit" ||
      mid + pit.halfDepth <= start ||
      mid - pit.halfDepth >= end
    )
      continue;
    const front = Math.max(from, mid - pit.halfDepth),
      back = Math.min(end + 0.03, mid + pit.halfDepth);
    slab(-5.5, 5.5, from, front);
    slab(-5.5, x - pit.halfWidth, front, back);
    slab(x + pit.halfWidth, 5.5, front, back);
    from = back;
  }
  slab(-5.5, 5.5, from, end + 0.03);
}

// Bodywork shared by the timed level and the campus delivery crossing. Rear is local -X.
export function drawSupplyTruckBody(box) {
  box("#487b77", 1.93, 1.05, 0, 1.51, 1.35, 1.62);
  box("#c4e3df", 2.0, 1.92, 0, 1.23, 0.68, 1.49);
  box("#78a7ab", 2.04, 1.92, 0.765, 1.03, 0.4, 0.035);
  box("#547e83", 2.68, 1.95, 0, 0.028, 0.41, 1.4);
  box("#3d4a4e", 2.72, 0.62, 0, 0.13, 0.27, 1.68);
  box("#617276", 0, 0.81, 0, 5.1, 0.18, 1.47);
  box("#d6d9cc", -1.44, 1.86, 0, 4.84, 1.72, 1.72);
  box("#659783", -1.44, 1.43, 0.873, 4.83, 0.34, 0.03);
  for (const side of [-1, 1])
    box("#627782", -1.44, 2.75, side * 0.85, 4.92, 0.07, 0.065);
  for (const x of [-3.8, -2.68, -1.47, -0.24, 0.94])
    box("#b1bdb4", x, 1.91, 0.885, 0.045, 1.61, 0.044);
}

export function buildWorkSite(data, mesh, group, level) {
  const { g, type } = data;
  const m = (p, shape, c, x, y, z, w, h, d, rz = 0, rx = 0) =>
    mesh(p, shape, c, x, y, z, w, h, d, rz, rx);
  const b = (p, ...args) => m(p, "box", ...args);
  const amber = "#f7c947",
    metal = "#627782",
    red = "#d35648",
    white = "#f1eddd",
    ink = "#273743";
  if (type === "pit") {
    const { halfWidth: w, halfDepth: z, depth: h } = pit;
    b(g, "#343c44", 0, -h, 0, w * 2, 0.065, z * 2);
    for (const s of [-1, 1]) {
      b(
        g,
        "#50555a",
        s * (w - 0.14),
        -h * 0.46,
        0,
        0.52,
        0.056,
        z * 2,
        -s * 0.63,
      );
      b(
        g,
        "#54595c",
        0,
        -h * 0.46,
        s * (z - 0.14),
        w * 2,
        0.05,
        0.51,
        0,
        s * 0.64,
      );
    }
    m(g, "cyl", "#607e87", 0.07, -h + 0.046, 0.08, w * 1.48, 0.015, z * 1.27);
    b(g, "#bad0cb", -0.2, -h + 0.058, 0.24, 0.48, 0.016, 0.042);
    data.seams = group(g);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const q = b(
          data.seams,
          ink,
          s * (w + 0.04 + (i % 2) * 0.18),
          0.006,
          -0.73 + i * 0.45,
          0.033,
          0.013,
          0.46,
        );
        q.rotation.y = s * (i % 2 ? 0.54 : -0.23);
      }
    data.patch = m(g, "cyl", "#6a8088", 0, 0.011, 0, 2 * w, 0.021, 2 * z);
  }
  if (type === "truck") {
    // Supplied from the kitchen yard on camera-right. Rear tail points towards -X.
    const truck = group(g, 8, 0, 0);
    data.truck = truck;
    drawSupplyTruckBody((...args) => b(truck, ...args));
    for (const x of [-2.85, 1.98])
      for (const z of [-0.79, 0.79]) {
        m(truck, "cyl", ink, x, 0.46, z, 0.89, 0.24, 0.89, 0, Math.PI / 2);
        m(
          truck,
          "cyl",
          "#a4aca8",
          x,
          0.46,
          z + Math.sign(z) * 0.13,
          0.44,
          0.025,
          0.44,
          0,
          Math.PI / 2,
        );
      }
    // The separate cantilevered unloading rack leaves a marked low passage.
    b(truck, metal, -4.46, 1.13, 0, 1.31, 0.12, 1.52);
    b(truck, amber, -5.08, 1.21, 0, 0.12, 0.22, 1.58);
    data.beacons = [-0.64, 0.64].map((z) =>
      m(truck, "ball", "#ffca38", -3.88, 1.25, z, 0.15, 0.18, 0.18),
    );
    data.zone = group(g, 4.8, 0.025, 0);
    for (let i = 0; i < 12; i++) {
      b(
        data.zone,
        i % 2 ? white : red,
        -(i + 0.5) / 12,
        0.009,
        0,
        0.075,
        0.013,
        2.02,
      );
    }
    const ramp = group(g, -4.94, 0, 2.04);
    ramp.rotation.y = 0.37;
    b(ramp, "#b0966c", 0, 0.245, 0, 1.11, 0.12, 4.71, 0, 0.106);
    b(ramp, amber, 0, 0.5, -2.15, 1.11, 0.073, 0.27);
    b(g, "#b0a584", -5.83, 0.22, -1.76, 1.28, 0.44, 3.5);
    b(g, "#7d8d72", -3.53, 0.4, 1.9, 0.64, 0.8, 0.67);
    b(g, amber, -3.53, 0.825, 1.9, 0.68, 0.06, 0.7);
    for (const x of [3.35, 4.15, 4.95]) {
      m(g, "cone", red, x, 0.25, -0.44, 0.33, 0.5, 0.33);
      b(g, white, x, 0.27, -0.44, 0.19, 0.08, 0.17);
      b(g, ink, x, 0.039, -0.44, 0.39, 0.075, 0.41);
    }
    // Dock opening, striped jambs and a cold-room door at the origin of the truck.
    b(g, "#91a491", 8.9, 1.66, 0, 0.42, 3.41, 5.8);
    b(g, "#566b70", 8.58, 1.38, 0, 0.28, 2.76, 3.18);
    for (const z of [-1.79, 1.79]) b(g, amber, 8.33, 1.25, z, 0.25, 2.5, 0.18);
  }
  if (type === "shortcut") {
    // Narrow raised portico on the left. Kerb, tiled floor, branch bar and exit are visible.
    const span = level === "morning" ? 33 : 26;
    b(g, "#bac2ac", 0, 0.104, 2 - span / 2, 1.3, 0.2, span);
    for (const dz of [2.15 - span, 1.74])
      b(g, amber, 0, 0.22, dz, 1.28, 0.044, 0.18);
    for (const dz of [1, -4, -10.7])
      b(g, metal, -0.79, 1.4, dz, 0.12, 2.8, 0.13);
    b(g, "#a9b5a2", -0.09, 2.84, -5.2, 1.83, 0.14, 14);
    data.low = level === "morning";
    if (data.low) {
      b(g, "#808d82", 0, 1.06, -4.8, 1.38, 0.17, 0.15);
      b(g, amber, 0, 0.96, -4.8, 1.38, 0.054, 0.16);
    } else {
      for (let j = 0; j < 5; j++)
        b(
          g,
          "#aaa997",
          0,
          0.22 + j * 0.045,
          1 - j * 0.57,
          1.32,
          0.1 + j * 0.09,
          0.58,
        );
      b(g, "#606e70", 0, 0.52, -4.8, 1.3, 0.2, 0.11);
      b(g, amber, 0, 0.64, -4.8, 1.32, 0.05, 0.12);
    }
  }
}
