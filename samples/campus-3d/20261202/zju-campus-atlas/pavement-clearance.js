// Ground-level furnishings must leave the full widths of the modelled roads free.
// Building edges and roadside verges query the same surface profiles as the renderer.
import { walkways } from "./facility-walkways.js";
import { roadProfile } from "./road-surface.js";

const tile = 24;
let roadCells;
function indexRoads() {
  const cells = new Map();
  for (const [kind, bridge, site, ids] of walkways.roads) {
    if (kind === "stream") continue;
    const half = roadProfile(kind, bridge, site).width / 2;
    for (let i = 1; i < ids.length; i++) {
      const [x, z] = walkways.nodes[ids[i - 1]], [endX, endZ] = walkways.nodes[ids[i]];
      const dx = endX - x, dz = endZ - z;
      const edge = {x, z, dx, dz, length2: dx * dx + dz * dz, half, site};
      for (let a = Math.floor((Math.min(x, endX) - half) / tile); a <= Math.floor((Math.max(x, endX) + half) / tile); a++)
        for (let b = Math.floor((Math.min(z, endZ) - half) / tile); b <= Math.floor((Math.max(z, endZ) + half) / tile); b++) {
          const key = a + ":" + b;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(edge);
        }
    }
  }
  return cells;
}

export function clearsPavement(x, z, radius, ownSite) {
  roadCells ??= indexRoads();
  for (let a = Math.floor((x - radius) / tile); a <= Math.floor((x + radius) / tile); a++)
    for (let b = Math.floor((z - radius) / tile); b <= Math.floor((z + radius) / tile); b++) {
      const edges = roadCells.get(a + ":" + b);
      if (!edges) continue;
      for (const e of edges) {
        if (ownSite !== undefined && ownSite === e.site) continue;
        const t = Math.min(1, Math.max(0, ((x - e.x) * e.dx + (z - e.z) * e.dz) / (e.length2 || 1)));
        if ((x - e.x - t * e.dx) ** 2 + (z - e.z - t * e.dz) ** 2 <= (e.half + radius) ** 2) return false;
      }
    }
  return true;
}
