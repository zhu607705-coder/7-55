import avenue from "./details/qiushi-avenue.json";
import data from "./details/walkways.json";

// Only side roads sharing a surveyed intersection with the avenue rise to its
// finished level. Carry the apron across short graph edges and keep the main
// carriageway continuous where the two ribbons overlap.
const normals = new Map(), approaches = new Map();
const apron = avenue.carriageWidth / 2 + 0.65, transition = 3;
for (const [, bridge, site, ids] of data.roads) {
  if (bridge || site !== "qiushi-avenue") continue;
  for (let i = 0; i < ids.length; i++) {
    const [x, z] = data.nodes[ids[Math.max(0, i - 1)]];
    const [endX, endZ] = data.nodes[ids[Math.min(ids.length - 1, i + 1)]];
    const dx = endX - x, dz = endZ - z, length = Math.hypot(dx, dz);
    if (length) normals.set(ids[i], [-dz / length, dx / length]);
  }
}

function register(a, b, start, end) {
  const breaks = [-apron-transition, -apron, apron, apron+transition]
    .map(d => (d - start) / (end - start))
    .filter(t => t > 0 && t < 1)
    .sort((x, y) => x - y);
  if (!approaches.has(a)) approaches.set(a, new Map());
  approaches.get(a).set(b, { start, end, breaks });
}
for (const [kind, bridge, site, ids] of data.roads) {
  if (bridge || site === "qiushi-avenue" || site.startsWith("zjg-") || kind === "stream") continue;
  for (let i = 0; i < ids.length; i++) {
    const normal = normals.get(ids[i]);
    if (!normal) continue;
    const [x, z] = data.nodes[ids[i]];
    for (const step of [-1, 1]) {
      let start = 0;
      for (let j = i; ids[j + step] != null; j += step) {
        const a = ids[j], b = ids[j + step], [bx, bz] = data.nodes[b];
        const end = (bx - x) * normal[0] + (bz - z) * normal[1];
        register(a, b, start, end);
        register(b, a, end, start);
        if (Math.abs(end) >= apron + transition) break;
        start = end;
      }
    }
  }
}

export const avenueApproach = (a, b) => approaches.get(a)?.get(b);

function distance(approach, t) {
  return Math.abs(approach.start + t * (approach.end - approach.start));
}

export function insideAvenue(a, b, t) {
  const approach = avenueApproach(a, b);
  return !!approach && distance(approach, t) <= apron;
}

export function avenueGrade(approach, t) {
  return Math.min(1, Math.max(0, (apron + transition - distance(approach, t)) / transition));
}
