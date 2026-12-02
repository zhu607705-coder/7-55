import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WalkNetwork } from "../walk-network.js";
import { createRideNetwork } from "../ride-network.js";

function json(path) {
  return JSON.parse(
    readFileSync(new URL("../" + path, import.meta.url), "utf8"),
  );
}
const data = json("details/walkways.json"),
  graph = new WalkNetwork(data);
const ids = json("atlas.json").zjg.objects.map((f) => f.id);
assert.deepEqual(new Set(Object.keys(graph.places)), new Set(ids));
for (const cursor of Object.values(graph.places)) {
  const [a, b, t] = cursor;
  assert(graph.links[a].has(b) && t >= 0 && t <= 1);
}
function checkedRoute(start, end) {
  const legs = graph.route(start, end);
  if (!legs) return null;
  let [x, z] = graph.position(start),
    distance = 0;
  for (const [a, b, from, to] of legs) {
    const p = graph.position([a, b, from]);
    assert(Math.hypot(x - p[0], z - p[1]) < 1e-6, "discontinuous route");
    assert(from >= 0 && from <= 1 && to >= 0 && to <= 1);
    [x, z] = graph.position([a, b, to]);
    distance += graph.length([a, b, from, to]);
  }
  const p = graph.position(end);
  assert(Math.hypot(x - p[0], z - p[1]) < 1e-6, "wrong arrival");
  return distance;
}
const connected = ids.filter(
  (id) => checkedRoute(graph.places["1222"], graph.places[id]) !== null,
);
for (const id of [
  "1139", "1140", "1141", "1206", "1207", "1208", "1209", "1230", "1231",
  "741", "808", "1082", "1164", "1166", "1220", "1223", "1291",
  "742",
  "955",
  "956",
  "830",
  "712",
  "935",
  "925",
  "736",
  "zjg-nanhua-wetland",
  "zjg-lake-walk",
  "zjg-flc",
]) {
  assert(connected.includes(id), "missing campus route: " + id);
}
assert(connected.length >= 268, "public route coverage dropped");
const landscape = json("details/zijingang-landscape.json");
const wetland = landscape.sites.find(s => s.id === "zjg-nanhua-wetland");
const [gardenEast, gardenNorth, gardenSpacing] = landscape.frames[wetland.frame];
const houseWalk = wetland.walks[wetland.houseApproach.walk].map(([u,v]) =>
  [gardenEast + u*gardenSpacing, -gardenNorth + v*gardenSpacing]);
const houseArrival = graph.places[wetland.houseApproach.arrivalFor];
const [houseX,houseZ] = graph.position(houseArrival);
assert(Math.hypot(houseX-houseWalk.at(-1)[0], houseZ-houseWalk.at(-1)[1]) < 0.01,
  "Nanhua arrival belongs at the stone terrace beside the house");
const gardenStart = graph.nearest(...houseWalk[0], 0.02, edge => edge.site === wetland.id);
assert(gardenStart && connected.includes(wetland.houseApproach.arrivalFor), "the north garden path must join the campus");
const gardenLegs = graph.route(gardenStart, houseArrival);
assert(gardenLegs?.every(([a,b]) => {
  const edge = graph.links[a].get(b);
  return edge.site === wetland.id && !edge.bridge;
}), "Nanhua access follows its modeled ground path");
const drawnLength = houseWalk.slice(1).reduce((length, [x,z], i) =>
  length + Math.hypot(x-houseWalk[i][0], z-houseWalk[i][1]), 0);
const routedLength = gardenLegs.reduce((length, leg) => length + graph.length(leg), 0);
assert(Math.abs(routedLength-drawnLength) < 0.02, "Nanhua path was clipped or shortcut during routing");
const crossings = graph
  .route(graph.places["1222"], graph.places["830"])
  .filter(([a, b]) => graph.links[a].get(b).bridge);
assert(crossings.length, "library-to-library journey must use a crossing");
// A campus-wide detour can mask a break in the drawn avenue. Test each side on its own.
for (const site of ["qiushi-avenue", "qiushi-sidewalk"]) {
  const roads = data.roads.filter(([, , tag]) => tag === site);
  const local = new WalkNetwork({ ...data, roads });
  const first = roads[0][3][0];
  const reachable = new Set([first]);
  for (const node of reachable)
    for (const next of local.links[node].keys()) reachable.add(next);
  const pathNodes = new Set(roads.flatMap(([, , , ids]) => ids));
  assert.deepEqual(reachable, pathNodes, site + " breaks at a bridge or bend");
  const junctions = data.roads.filter(([type, , tag]) => type === "minor" && !tag)
    .flatMap(([, , , ids]) => ids.filter(node => reachable.has(node)));
  const distance = (a, b) => Math.hypot(...data.nodes[a].map((x, i) => x - data.nodes[b][i]));
  const ends = [...reachable].filter(node => local.links[node].size === 1);
  assert.equal(ends.length, 2, site + " must run continuously between two junctions");
  for (const end of ends)
    assert(junctions.some(node => distance(node, end) < 10), site + " ends short of a cross street");
  assert(roads.some(([, bridge]) => bridge), site + " missing bridge crossing");
}
const stepsToSidewalk = graph.route(graph.places["1222"], graph.places["1321"]);
const frontageTurn = data.roads.filter(([, , site]) => site === "library-north-turn");
assert.equal(frontageTurn.length,1);
const [turnKind, , , turnNodes] = frontageTurn[0];
assert.equal(turnKind,"pedestrian");
const incidences = n => new Set([...graph.links[n].values()].map(e => e.site));
assert(incidences(turnNodes[0]).has("library-frontage"), "frontage corner starts off the north road");
const corner = incidences(turnNodes.at(-1));
assert(corner.has("qiushi-sidewalk") && corner.has("library-north"), "frontage corner ends short of the avenue junction");
assert(stepsToSidewalk.some(([a,b]) => graph.links[a].get(b).site === "qiushi-approach"));
assert(stepsToSidewalk.reduce((sum, leg) => sum + graph.length(leg), 0) < 240,
  "the main entrance must reach the avenue without circling the library");
for (const id of ["1315", "910"]) {
  const start = graph.places["1316"], end = graph.places[id];
  const distance = checkedRoute(start, end);
  assert(distance > 50 && distance < 200, "medical courtyard entrance takes an exterior detour: " + id);
  assert(graph.route(start, end).some(([a,b]) => graph.links[a].get(b).site === "medical-court"));
  assert(connected.includes(id), "isolated medical courtyard");
}
// Keep the openings between the teaching wings available at ground level.
for (const [id, minimum, maximum] of [["838", 65, 125], ["823", 100, 175], ["zjg-qizhen-shore", 0, 650]]) {
  const from = graph.places["943"], to = graph.places[id];
  const distance = checkedRoute(from, to);
  assert(distance > minimum && distance < maximum, "west teaching court route: " + id);
  assert(graph.route(from, to).some(([a,b]) => graph.links[a].get(b).site === "west-teaching"));
}
// From the West IV north service entrance, the player can reach every
// courtyard branch, including both covered walks and the named wing entrance.
const westLab = graph.edges.filter(edge => edge.site === "zjg-west-lab-court");
const northGate = graph.nearest(240.559, 138.2, 0.05, edge => edge.kind === "service");
assert(northGate && westLab.length, "West IV lost its north approach");
for (const edge of westLab) {
  const length = checkedRoute(northGate, [edge.a, edge.b, 0.5]);
  assert(length < 80, "West IV courtyard route detours outside the teaching group");
}
assert(Math.hypot(...graph.position(graph.places["946"]).map((v, i) => v - [225.87, 157.68][i])) < 0.15,
  "West IV entrance is outside its covered walk");
const basicPlaza = landscape.sites.find(site => site.id === "zjg-basic-library-plaza");
const gardenSurvey = json("details/basic-library-garden.json");
const [basicEast, basicNorth, basicScale] = landscape.frames[basicPlaza.frame];
function atBasicLibrary([u, z]) {
  const [ox, oz] = basicPlaza.routeOrigin;
  return [basicEast + ox * basicScale + u, -basicNorth + oz * basicScale + z];
}
const publicNorth = graph.nearest(...atBasicLibrary(gardenSurvey.eastAccess[0]), .04, edge => edge.kind === "footway");
const publicEast = graph.nearest(...atBasicLibrary(basicPlaza.accessRoutes.eastSteps[0]), .04, edge => edge.kind === "service");
assert(publicNorth && publicEast, "Basic Library lost a public approach");
for (const [id, point] of [["830", basicPlaza.accessRoutes.door.at(-1)], [basicPlaza.id, gardenSurvey.eastAccess.at(-1)]]) {
  assert(connected.includes(id), "Basic Library destination disconnected: " + id);
  const [x, z] = atBasicLibrary(point), [gx, gz] = graph.position(graph.places[id]);
  assert(Math.hypot(x - gx, z - gz) < .02, "wrong forecourt or entrance: " + id);
  for (const start of [publicNorth, publicEast]) {
    const length = checkedRoute(start, graph.places[id]);
    assert(length !== null && length < 150, "Basic Library approach requires an external detour");
  }
}
for (const edge of graph.edges.filter(edge => edge.site === basicPlaza.id)) {
  const length = checkedRoute(publicNorth, [edge.a, edge.b, .5]);
  assert(length !== null && length < 140, "isolated forecourt route");
}
const courtPaths = data.roads.filter(([, , site]) => site === "court-aisle");
const [aisle, ...gates] = courtPaths.map(([, , , ids]) => ids);
assert.equal(gates.length, 4);
for (const ids of gates) {
  assert(aisle.includes(ids[0]), "gate must join the public aisle");
  assert(checkedRoute(graph.places["1222"], [ids.at(-2), ids.at(-1), 1]) !== null);
}
for (const id of ["1321", "958", "959", "1262"]) {
  const [a, b] = graph.places[id];
  assert.equal(graph.links[a].get(b).site, id === "1321" ? "qiushi-sidewalk" : "court-aisle");
}
const frontage = data.roads.filter(([, , site]) => site === "court-frontage");
assert.equal(frontage.length, 1);
const [kind, bridge, , path] = frontage[0];
assert.equal(kind, "service");
assert.equal(bridge, 0);
const endRoads = node => [...graph.links[node].values()].filter(e => e.site !== "court-frontage");
assert(endRoads(path[0]).some(e => e.kind === "service"), "west junction must join the service road");
assert(endRoads(path.at(-1)).some(e => e.kind === "minor"), "east junction must join the existing street");
const start = [path[0], path[1], 0], end = [path.at(-2), path.at(-1), 1];
const cross = graph.route(start, end);
assert(cross?.every(([a,b]) => graph.links[a].get(b).site === "court-frontage"), "detour between the frontage junctions");
const metres = checkedRoute(start, end);
assert(metres > 135 && metres < 145);
const bike = createRideNetwork(data).network;
const riverRoad = json("details/flc-river-road.json");
const [riverX, riverNorth, riverScale] = riverRoad.frameOrigin;
function riverNode([u,v]) {
  const n = data.nodes.findIndex(([x,z]) => Math.hypot(x-riverX-u*riverScale, z+riverNorth-v*riverScale) < .002);
  assert(n >= 0, "missing surveyed river road junction");
  return n;
}
const crossed = riverNode(riverRoad.westCross), tee = riverNode(riverRoad.eastT);
const cycleStop = riverNode(riverRoad.vehicleEnd);
const walkEnd = riverNode(riverRoad.eastFootpath.at(-1));
const flcDoor = riverNode(riverRoad.doorWalk.at(-1));
assert.equal(bike.links[crossed].size, 4, "Tianmu's western crossroads must have four cycle arms");
assert.equal(bike.links[tee].size, 3, "Yishan is a T-junction with a pedestrian-only north plaza");
assert.equal(bike.links[cycleStop].size, 1, "the east asphalt must end before the waterfront footpath");
assert.equal(bike.links[walkEnd].size, 0);
assert.equal(bike.links[flcDoor].size, 0);
assert.equal(graph.places["zjg-flc"][0], flcDoor);
const fromNode = (net,n) => [n, net.links[n].keys().next().value, 0];
for (const [net,mode] of [[graph,"walk"], [bike,"ride"]]) {
  const at = n => fromNode(net,n);
  const along = net.route(at(crossed),at(cycleStop));
  assert(along?.length && along.every(([a,b]) => net.links[a].get(b).site === "flc-riverbank"),
    "Tianmu Road detours in " + mode + " mode");
  for (const [site,deck] of [["flc-west-road",riverRoad.youzhiDeck], ["flc-east-bridge",riverRoad.yishanDeck]]) {
    const across = net.route(at(riverNode(deck[0])), at(riverNode(deck.at(-1))));
    assert(across?.length && across.every(([a,b]) => {
      const edge = net.links[a].get(b);
      return edge.site === site && edge.bridge;
    }), "bridge traffic leaves the surveyed deck in " + mode + " mode");
  }
}
assert(connected.includes("zjg-flc"));
assert(graph.route(fromNode(graph,tee),fromNode(graph,walkEnd))?.length, "the walking route stops at the asphalt end");
const toFLC = graph.route(fromNode(graph,tee),graph.places["zjg-flc"])?.map(([a,b]) => graph.links[a].get(b).site);
const entersCourt = toFLC?.indexOf("flc-forecourt") ?? -1;
assert(entersCourt >= 0 && toFLC.slice(0,entersCourt).every(s => s === "flc-riverbank")
  && toFLC.slice(entersCourt).every(s => s === "flc-forecourt"),
  "the FLC door should be reached from Tianmu Road through the inner court");
assert(createRideNetwork(data).anchor(...data.nodes[tee], .01), "both bridge roads must join the campus cycle network");
assert(bike.route(start,end)?.every(([a,b]) => bike.links[a].get(b).site === "court-frontage"),
  "the east-west service road must work in cycle mode as well");
assert(connected.includes("834") && connected.includes("958"), "building and courts must reach the campus");
console.log("球场南侧通道 " + metres.toFixed(1) + " m，东西两端已接路。");
const isolated = ids.find((id) => !connected.includes(id));
if (isolated)
  assert.equal(graph.route(graph.places[isolated], graph.places["1222"]), null);
const sample = new WalkNetwork({
  nodes: [
    [0, 0],
    [10, 0],
    [20, 0],
    [10, 8],
    [30, 8],
  ],
  places: {},
  roads: [
    ["path", 0, "", [0, 1, 2]],
    ["footway", 0, "", [1, 3]],
    ["footway", 0, "", [3, 4]],
  ],
});
const turn = sample.steer([0, 1, 0.8], 1, 0, 4);
assert.deepEqual(turn.slice(0, 2), [1, 2]);
assert(Math.abs(turn[2] - 0.2) < 1e-8);
assert.deepEqual(sample.steer([0, 1, 1], 0, 1, 4), [1, 3, 0.5]);
assert.deepEqual(sample.steer([1, 3, 1], 0, 1, 4), [1, 3, 1]);
assert.deepEqual(sample.route([1, 0, 0.7], [0, 1, 0.9]), [
  [1, 0, 0.7, 1 - 0.9],
]);
assert.equal(sample.nearest(10, 35, 2), null);
// A different street can connect two nodes of a selected bend. Only consecutive
// nodes describe its visible surface, even when the shortcut is closer to the tap.
const bend = new WalkNetwork({
  nodes: [[0, 0], [0, 4], [4, 4], [4, 0]],
  places: {},
  roads: [["service", 0, "", [0, 1, 2, 3]], ["footway", 0, "", [3, 0]]],
});
assert.equal(bend.nearestOnPath(2, 0, 1, [0, 1, 2, 3]), null);
assert.deepEqual(bend.nearestOnPath(2, 0, 1, [0, 3]), [3, 0, 0.5]);
assert.deepEqual(bend.nearestOnPath(0, 1, 1, [3, 2, 1, 0]), [0, 1, 0.25]);
console.log(
  connected.length +
    "/" +
    ids.length +
    " roadside arrivals reachable from the main library; joins, bridge crossings, manual turns, dead ends and fractional arrivals passed.",
);
