// 水杉叶枝秋季转铜褐色。分层的羽状枝簇向外展开，越靠近梢头越短。
function drawDawnRedwood(d, x, z, base, h, phase) {
  d.rod("水杉通直主干", 0x806953, [x, base, z], [x, base + h * 0.92, z], h * 0.024, 6);
  const tones = [0x986e4a, 0xa87a51, 0xb58a60];
  for (let tier = 0; tier < 5; tier++) {
    const y = base + h * (0.26 + tier * 0.15);
    const radius = h * (0.255 - tier * 0.046);
    for (let arm = 0; arm < 7; arm++) {
      const a = phase + tier * 0.41 + arm * Math.PI * 2 / 7;
      const dx = Math.cos(a), dz = Math.sin(a);
      const spread = radius * (0.93 + 0.08 * Math.sin(phase + arm));
      const edge = [
        x + dx * spread,
        y + h * (0.02 + 0.013 * Math.sin(arm + tier)),
        z + dz * spread,
      ];
      const left = [x + (dx * 0.52 - dz * 0.3) * spread, y + h * 0.065,
        z + (dz * 0.52 + dx * 0.3) * spread];
      const right = [x + (dx * 0.52 + dz * 0.3) * spread, left[1],
        z + (dz * 0.52 - dx * 0.3) * spread];
      const ridge = [x + dx * spread * 0.42, y + h * 0.113, z + dz * spread * 0.42];
      const crown = [x, y + h * 0.155, z];
      const tone = Math.min(2, Math.floor((tier + 1) / 2));
      d.quad("水杉羽状秋枝", tones[tone], crown, left, edge, ridge);
      d.quad("水杉羽状秋枝", tones[Math.max(0, tone - 1)], crown, ridge, edge, right);
    }
  }
}

export function drawTree(d, x, z, base, h, form, i) {
  if (form === "dawnRedwood") {
    drawDawnRedwood(d, x, z, base, h, i);
    return;
  }
  // Existing callers pass a boolean for the established green canopy.
  const willow = form === true || form === "autumnWillow";
  const r = h * (willow ? 0.44 : 0.4);
  d.rod(
    "滨岸乔木枝干",
    0x7a6c50,
    [x, base, z],
    [x, base + h * 0.62, z],
    h * 0.034,
    6,
  );
  const n = 8,
    shade = form === "autumnWillow"
      ? [0x829065, 0x9ba671, 0xb6b47c]
      : form === "deciduous"
      ? [0x8b805b, 0xa29265, 0xb5a276]
      : willow
      ? [0x69875c, 0x789464, 0x88a273]
      : [0x627954, 0x768861, 0x87946a];
  const rings = [
    [0.33, 0.45],
    [0.48, 1],
    [0.78, 0.88],
    [0.94, 0.51],
    [1, 0],
  ].map(([ht, rr], layer) =>
    Array.from({ length: n }, (_, k) => {
      const angle = i + (k * 2 * Math.PI) / n + layer * 0.1,
        edge = (1 + 0.1 * Math.sin(angle * 3 + i)) * rr * r;
      const drop =
        willow && layer === 0 ? h * (0.13 + 0.08 * Math.sin(angle * 3)) : 0;
      return [
        x + edge * Math.cos(angle),
        base + h * ht - drop,
        z + edge * Math.sin(angle),
      ];
    }),
  );
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    for (let t = 1; t < rings.length; t++)
      d.quad(
        willow ? "垂枝水岸树冠" : "林岛阔叶树冠",
        shade[
          Math.max(
            0,
            Math.min(
              2,
              Math.floor(
                1.1 + Math.cos(i + (k * 2 * Math.PI) / n) + (t - 2) * 0.35,
              ),
            ),
          )
        ],
        rings[t - 1][k],
        rings[t - 1][j],
        rings[t][j],
        rings[t][k],
      );
    if (form === "autumnWillow") {
      const a = rings[1][k], b = rings[1][j];
      for (let strand = 0; strand < 2; strand++) {
        const t = 0.20 + strand * 0.50;
        const px = a[0] + (b[0] - a[0]) * t, pz = a[2] + (b[2] - a[2]) * t;
        const spreadX = (b[0] - a[0]) * 0.12, spreadZ = (b[2] - a[2]) * 0.12;
        const outX = (px - x) * 0.07, outZ = (pz - z) * 0.07;
        const reach = h * (0.18 + 0.09 * Math.sin(i + k * 2.3 + strand));
        const mid = a[1] - reach * 0.53, end = a[1] - reach;
        const left = [px + outX - spreadX * 0.62, mid, pz + outZ - spreadZ * 0.62];
        const right = [px + outX + spreadX * 0.62, mid, pz + outZ + spreadZ * 0.62];
        const tone = shade[(k + strand) % shade.length];
        d.quad("湖岸秋柳枝梢", tone,
          [px - spreadX, a[1], pz - spreadZ], [px + spreadX, a[1], pz + spreadZ], right, left);
        const tip = d.frame(px + outX * 0.8, end, pz + outZ * 0.8);
        d.triangle("湖岸秋柳枝梢", tone, d.frame(...left), d.frame(...right), tip);
      }
    } else if (willow && k % 2 === 0) {
      const a = rings[1][k],
        b = rings[1][j];
      d.quad(
        "下垂枝帘",
        shade[k % 3],
        a,
        b,
        [b[0] - 0.2, base + h * 0.17, b[2]],
        [a[0] + 0.2, base + h * 0.24, a[2]],
      );
    }
  }
}
