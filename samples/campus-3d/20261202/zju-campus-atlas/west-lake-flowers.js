// Low border planting on the bridge-side lawn. The colour drifts are illustrative.
const palettes = [
  { bloom: 0xf0e2a1, petal: 0xffedaf, light: 0xfff4d2 },
  { bloom: 0xc9b7e7, petal: 0xe0c9f6, light: 0xefdefb },
];

function distanceInside(x, z, outline) {
  let inside = false, nearest = Infinity;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [a, b] = outline[j], [c, d] = outline[i];
    if ((b > z) !== (d > z) && x < a + (z - b) * (c - a) / (d - b)) inside = !inside;
    const dx = c - a, dz = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
    nearest = Math.min(nearest, (x - a - t * dx) ** 2 + (z - b - t * dz) ** 2);
  }
  return inside ? Math.sqrt(nearest) : 0;
}

// Each four-petalled floret cups upward. Adjacent florets share a branched stem.
function floret(d, x, y, z, size, angle, tint, showHeart) {
  const center = d.frame(x, y, z);
  function at(a, radius, lift) {
    const dx = Math.cos(a) * radius, dz = Math.sin(a) * radius;
    return d.frame(x + dx, y + lift + .42 * radius * Math.cos(a - angle), z + dz);
  }
  for (let i = 0; i < 4; i++) {
    const a = angle + i * Math.PI * .5;
    const length = size * (1 + .08 * Math.sin(2 * angle + i * 1.6));
    const left = at(a - .60, length * .91, size * .13);
    const right = at(a + .61, length * .94, size * .14);
    if (showHeart) {
      const tip = at(a, length, size * .20);
      d.triangle("桥南草坪花瓣", tint, center, left, tip);
      d.triangle("桥南草坪花瓣", tint, center, tip, right);
    } else {
      d.triangle("桥南草坪花瓣", tint, center, left, right);
    }
  }
  if (showHeart)
    d.triangle("桥南草坪花心", 0xe0c887, at(angle, size * .20, .004),
      at(angle + 2.09, size * .20, .004), at(angle + 4.19, size * .20, .004));
}

function shoot(d, x, y, z, reach, angle, h, headWidth, palette, random) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const cx = x + dx * reach, cz = z + dz * reach;
  const fork = h - .055;
  d.quad("桥南草坪花梗", 0x8f9e79, [x - dz * .009, y, z + dx * .009],
    [x + dz * .009, y, z - dx * .009], [cx + dz * .006, y + fork, cz - dx * .006],
    [cx - dz * .006, y + fork, cz + dx * .006]);
  for (let k = 0; k < 2; k++) {
    const tier = .27 + .34 * k, a = angle + (k ? -.96 : 1.25);
    const lx = x + dx * reach * tier, lz = z + dz * reach * tier, ly = y + tier * fork;
    const ex = Math.cos(a), ez = Math.sin(a), len = Math.min(.21, reach * .65);
    const mid = len * .53, width = len * .095;
    d.quad("桥南花境披针叶", k ? 0x99ac87 : 0x798e71,
      [lx, ly, lz], [lx + ex * mid - ez * width, ly + .051, lz + ez * mid + ex * width],
      [lx + ex * len, ly + .075, lz + ez * len],
      [lx + ex * mid + ez * width, ly + .037, lz + ez * mid - ex * width]);
  }
  const turn = angle + random() * Math.PI;
  for (let k = 0; k < 4; k++) {
    const a = turn + k * 2.4, spread = k ? headWidth * (.72 + random() * .25) : 0;
    const u = cx + Math.cos(a) * spread, v = cz + Math.sin(a) * spread;
    const fy = y + h + (k ? -.013 + random() * .025 : .019);
    d.triangle("桥南花序分梗", 0x97a482,
      d.frame(cx - dz * .007, y + fork, cz + dx * .007),
      d.frame(cx + dz * .007, y + fork, cz - dx * .007), d.frame(u, fy, v));
    const tint = k === 0 ? palette.light : k === 1 ? palette.petal : palette.bloom;
    floret(d, u, fy, v, headWidth * (.53 + .18 * random()), a, tint, !k);
  }
}

export function drawShoreFlowerBed(d, outline, groundHeight, variant = 0, seed = 0) {
  if (outline.length < 3) return;
  const xs = outline.map(p => p[0]), zs = outline.map(p => p[1]);
  const west = Math.min(...xs), east = Math.max(...xs);
  const north = Math.min(...zs), south = Math.max(...zs);
  let area = 0;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    area += (xs[j] - west) * (zs[i] - north) - (xs[i] - west) * (zs[j] - north);
  }
  // A large bed gets broader masses of colour at the same planting height.
  const spacing = Math.max(.84, Math.sqrt(Math.abs(area) / (2 * 320)));
  const palette = palettes[variant === 1 ? 1 : 0];
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let row = 0; north + row * spacing < south; row++) {
    for (let col = 0; west + col * spacing < east; col++) {
      const x = west + (col + (row % 2) * .48 + random() * .45) * spacing;
      const z = north + (row + .17 + random() * .53) * spacing;
      const radius = Math.min(spacing * (.67 + .15 * random()), distanceInside(x, z, outline) * .98);
      if (radius < .16) continue;
      const angle = random() * Math.PI * 2;
      const y = groundHeight(x, z);
      const height = (.16 + random() * .14) * Math.min(1, radius / .39);
      // Three short basal leaves break the outline at ground level between the shoots.
      for (let k = 0; k < 3; k++) {
        const a = angle + k * 2.15, dx = Math.cos(a), dz = Math.sin(a);
        const len = Math.min(.23, radius * (.36 + .11 * random())), w = len * .14;
        d.quad("桥南花境基生叶", k ? 0x90a187 : 0x849777,
          [x, y + .009, z], [x + dx * len * .45 - dz * w, y + .036, z + dz * len * .45 + dx * w],
          [x + dx * len, y + .025, z + dz * len],
          [x + dx * len * .48 + dz * w, y + .046, z + dz * len * .48 - dx * w]);
      }
      const drift = Math.sin(.52 * (x - west) + .25 * (z - north) + seed)
        + .74 * Math.cos(.31 * (z - north) - .28 * (x - west));
      const count = drift > -.55 ? 6 : 4;
      for (let k = 0; k < count; k++) {
        const a = angle + k * 2.4 + random() * .30;
        const reach = radius * (.19 + .47 * Math.sqrt(k / count));
        const headWidth = Math.min(.155, radius * .205) * (.86 + random() * .14);
        shoot(d, x, y, z, reach, a, height * (1.11 - .34 * k / count) + random() * .052,
          headWidth, palette, random);
      }
    }
  }
}
