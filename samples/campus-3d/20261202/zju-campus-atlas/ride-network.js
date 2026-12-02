import { WalkNetwork } from "./walk-network.js";

const bicycleRoad = new Set([
  "minor",
  "service",
  "cycleway",
  "secondary",
  "tertiary",
]);

export const isBicycleRoad = kind => bicycleRoad.has(kind);

// Meter coordinates stay stable when the junction builder renumbers nodes or inserts a crossing.
export function createRideNetwork(data) {
  const roads = [];
  const key = (a,b) => Math.min(a,b) + ":" + Math.max(a,b);
  const shared = new Set();
  for (const ids of data.sharedCyclePaths || []) {
    for (let i = 1; i < ids.length; i++) shared.add(key(ids[i - 1], ids[i]));
  }
  for (const row of data.roads) {
    const [kind, bridge, site, ids] = row;
    if (isBicycleRoad(kind)) roads.push(row);
    else for (let i = 1; i < ids.length; i++) {
      if (shared.has(key(ids[i - 1], ids[i]))) roads.push([kind, bridge, site, [ids[i - 1], ids[i]]]);
    }
  }
  const all = new WalkNetwork({ ...data, roads });
  const track = all.nearest(116, -510, 4);
  if (!track)
    throw new Error("East athletics road missing from the cycle graph");
  const connected = new Set([track[0]]);
  for (const node of connected) {
    for (const next of all.links[node].keys()) connected.add(next);
  }
  const network = new WalkNetwork({ ...data, roads: roads.filter(row => connected.has(row[3][0])) });
  return {
    network,
    anchor: (x, z, limit = 85) =>
      network.nearest(x, z, limit),
  };
}

// Flood out from every rideable junction using walking distance. A river or an
// enclosed courtyard leads to its actual exit even if asphalt is closer in plan.
export function createBicycleAccess(foot, ride) {
  const distance = new Float64Array(foot.nodes.length).fill(Infinity);
  const curb = new Array(foot.nodes.length);
  const frontier = new Set();
  for (let node = 0; node < ride.links.length; node++) {
    let longest = 0;
    for (const [next, edge] of ride.links[node]) {
      if (edge.length <= longest) continue;
      longest = edge.length;
      curb[node] = [node, next, 0];
    }
    if (curb[node]) distance[node] = 0;
  }
  function extend(node) {
    for (const [next, edge] of foot.links[node]) {
      const via = distance[node] + edge.length;
      if (via >= distance[next]) continue;
      distance[next] = via;
      curb[next] = curb[node];
      frontier.add(next);
    }
  }
  for (let node = 0; node < distance.length; node++) if (distance[node] === 0) extend(node);
  while (frontier.size) {
    let closest, best = Infinity;
    for (const node of frontier) if (distance[node] < best) { best = distance[node]; closest = node; }
    frontier.delete(closest);
    extend(closest);
  }
  return (cursor) => {
    if (!cursor) return null;
    const [a,b,t] = cursor;
    if (ride.links[a]?.has(b)) return { curb: cursor, metres: 0 };
    const edge = foot.links[a]?.get(b);
    if (!edge) return null;
    const viaA = distance[a] + t * edge.length, viaB = distance[b] + (1 - t) * edge.length;
    const metres = Math.min(viaA, viaB);
    return Number.isFinite(metres) ? { curb: curb[viaA <= viaB ? a : b], metres } : null;
  };
}

// Plan a few junctions ahead of a held, screen-relative direction so a manual
// rider can enter a bend before reaching its graph node. Walking still steps edge by edge.
export function keyboardRideRoute(network, cursor, dx, dz, heading) {
  const [a, b, t] = cursor;
  const legs = [];
  function alignment(source, target, x, z) {
    const p = network.nodes[source], q = network.nodes[target];
    return ((q[0] - p[0]) * x + (q[1] - p[1]) * z) / network.links[source].get(target).length;
  }
  function nextRoad(at, behind) {
    let best = null, highest = .16;
    for (const node of network.links[at].keys()) {
      if (node === behind) continue;
      const score = alignment(at, node, dx, dz);
      if (score > highest) { highest = score; best = node; }
    }
    return best;
  }
  let node = t === 0 ? a : b, previous = null, distance = 0;
  if (t > 0 && t < 1) {
    const aim = alignment(a, b, dx, dz);
    let end = aim >= 0 ? 1 : 0;
    if (Math.abs(aim) < .3) {
      // A sideways press just before the junction selects the upcoming branch.
      end = alignment(a, b, -Math.sin(heading), -Math.cos(heading)) >= 0 ? 1 : 0;
      const approach = Math.abs(end - t) * network.links[a].get(b).length;
      if (approach > 15 || nextRoad(end ? b : a, end ? a : b) === null) return {legs, extend: false};
    }
    node = end ? b : a;
    previous = end ? a : b;
    legs.push([a, b, t, end]);
    distance = network.length(legs[0]);
  }
  const visited = new Set([node]);
  while (legs.length < 12) {
    const next = nextRoad(node, previous);
    if (next === null || visited.has(next)) return {legs, extend: false};
    if (legs.length >= 2 && distance >= 48) return {legs, extend: true};
    legs.push([node, next, 0, 1]);
    distance += network.links[node].get(next).length;
    visited.add(next);
    previous = node;
    node = next;
  }
  return {legs, extend: true};
}
