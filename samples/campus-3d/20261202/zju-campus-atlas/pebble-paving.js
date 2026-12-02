// A repeatable, unpatterned stone surface for the path by the historic houses.
// The campus guide identifies a pebble path but gives no species or laying motif.
export function pebblePixels(size) {
  const pixels = new Uint8Array(size * size * 4);
  let seed = 43279;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function paint(x, y, value) {
    const index = 4 * (((y + size) % size) * size + (x + size) % size);
    pixels[index] = pixels[index + 1] = pixels[index + 2] = Math.round(value);
    pixels[index + 3] = 255;
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) paint(x, y, 178 + 18 * random());

  const stones = [];
  // Pack progressively smaller stones into the gaps. Distances wrap across all
  // four edges so both spacing and colour are continuous on the next tile.
  for (const diameter of [0.045, 0.030, 0.018, 0.011]) {
    for (let i = 0; i < 600; i++) {
      const x = random(), y = random(), r = diameter * (0.38 + 0.24 * random());
      if (stones.some(s => {
        const dx = Math.abs(s.x - x), dy = Math.abs(s.y - y);
        return Math.min(dx, 1 - dx) ** 2 + Math.min(dy, 1 - dy) ** 2 <
          (0.87 * (r + s.r)) ** 2;
      })) continue;
      stones.push({ x, y, r });
      const major = r * size, minor = major * (0.70 + 0.26 * random());
      const angle = Math.PI * random(), cos = Math.cos(angle), sin = Math.sin(angle);
      const tone = 204 + 40 * random(), cx = x * size, cy = y * size;
      for (let py = Math.floor(cy - major); py <= cy + major; py++) {
        for (let px = Math.floor(cx - major); px <= cx + major; px++) {
          const dx = px + 0.5 - cx, dy = py + 0.5 - cy;
          const u = (dx * cos + dy * sin) / major, v = (dy * cos - dx * sin) / minor;
          const radius = Math.hypot(u, v);
          if (radius >= 1) continue;
          const coverage = Math.min(1, (1 - radius) * minor);
          const stone = tone - 9 * radius ** 3 + 4 * random();
          paint(px, py, 185 + (stone - 185) * coverage);
        }
      }
    }
  }
  return pixels;
}
