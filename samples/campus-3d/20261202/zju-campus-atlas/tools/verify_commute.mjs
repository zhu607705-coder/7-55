import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRideNetwork } from "../ride-network.js";
import { WalkNetwork } from "../walk-network.js";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL("../details/" + name + ".json", import.meta.url)),
  );
const data = read("walkways"),
  route = read("commute-route");
const foot = new WalkNetwork(data),
  { network: ride, anchor } = createRideNetwork(data);
assert.deepEqual(anchor(...foot.position(foot.places["1222"])), route.start);
assert.deepEqual(anchor(...foot.position(foot.places["711"])), route.end);
assert.deepEqual(ride.route(route.start, route.end), route.legs);
let length = 0,
  last = ride.position(route.start),
  bridges = 0;
for (const [i, [a, b, from, to]] of route.legs.entries()) {
  const edge = ride.links[a].get(b),
    at = ride.position([a, b, from]);
  assert(
    Math.hypot(last[0] - at[0], last[1] - at[1]) < 0.001,
    "Disconnected turn",
  );
  assert(Math.abs(route.points[i].metres - length) < 0.001);
  assert(
    Math.hypot(route.points[i].x - at[0], route.points[i].z - at[1]) < 0.001,
  );
  assert.equal(!!edge.bridge, route.points[i].bridge);
  if (edge.bridge) bridges++;
  length += ride.length([a, b, from, to]);
  last = ride.position([a, b, to]);
}
assert(length > 1000 && length < 1300 && bridges >= 2);
const [a, b] = route.shortcut.nodes;
assert.equal(foot.links[a].get(b).kind, "footway");
assert(!ride.links[a].has(b));
assert(route.shortcut.footLength < 8 && route.shortcut.rideLength > 150);
console.log(
  `主图书馆 → 东区大食堂 ${length.toFixed(1)} m, ${route.legs.length} sections, ${bridges} bridge decks; pedestrian link ${route.shortcut.footLength.toFixed(1)} m, bicycle detour ${route.shortcut.rideLength.toFixed(1)} m.`,
);
