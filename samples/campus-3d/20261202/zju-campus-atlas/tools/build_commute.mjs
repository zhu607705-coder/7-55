// Turn two real atlas destinations into a compact, reproducible route without duplicating the street network.
import fs from "node:fs";
import { createRideNetwork } from "../ride-network.js";
import { WalkNetwork } from "../walk-network.js";

const folder = new URL("../details/", import.meta.url);
const data = JSON.parse(fs.readFileSync(new URL("walkways.json", folder)));
const all = new WalkNetwork(data);
const { network: roads, anchor: roadside } = createRideNetwork(data);
const anchor = (id) => roadside(...all.position(data.places[id]));
const start = anchor("1222"),
  end = anchor("711");
const legs = roads.route(start, end);
if (!legs?.length)
  throw new Error("No through route between the library and canteen");
let metres = 0;
const points = legs.map(([a, b, from, to]) => {
  const [x, z] = roads.position([a, b, from]),
    e = roads.links[a].get(b);
  const point = {
    x,
    z,
    metres: +metres.toFixed(3),
    kind: e.kind,
    bridge: !!e.bridge,
    node: from === 0 ? a : from === 1 ? b : null,
  };
  metres += roads.length([a, b, from, to]);
  return point;
});
const [x, z] = roads.position(end);
const finalEdge = roads.links[end[0]].get(end[1]);
points.push({
  x: +x.toFixed(4),
  z: +z.toFixed(4),
  metres: +metres.toFixed(3),
  kind: finalEdge.kind,
  bridge: !!finalEdge.bridge,
  node: end[2] === 1 ? end[1] : end[2] === 0 ? end[0] : null,
});
const near = all.nearest(
  -150.075,
  -228.575,
  1,
  (e) => e.kind === "footway" && roads.links[e.a].size && roads.links[e.b].size,
);
if (!near)
  throw new Error("Missing pedestrian connector beside the track road");
const edge = all.links[near[0]].get(near[1]);
const nodes = [near[0], near[1]];
const shortcut = { nodes, footLength: edge.length };
const atNode = (n) => [n, [...roads.links[n].keys()][0], 0];
const detour = roads.route(...nodes.map(atNode));
shortcut.rideLength = detour.reduce((n, leg) => n + roads.length(leg), 0);
shortcut.detour = detour.map(([a, b]) => [a, b]);
fs.writeFileSync(
  new URL("commute-route.json", folder),
  JSON.stringify({ start, end, legs, points, shortcut }, null, 2) + "\n",
);
