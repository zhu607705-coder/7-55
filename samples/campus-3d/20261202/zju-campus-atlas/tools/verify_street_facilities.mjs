// Check the same merged geometry and route graph used by the offline browser bundle.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url),
  root = fileURLToPath(new URL("../", import.meta.url));
const { outputFiles } = await require("esbuild").build({
  stdin: {
    resolveDir: root,
    contents: `
  export * as T from "three";
  export {walkways} from "./facility-walkways.js";
  export {default as base} from "./details/walkways.json";
  export {default as survey} from "./details/street-facilities.json";
  export {default as calibration} from "./details/campus-cycle-links.json";
  export {default as precinct} from "./details/qiushi-precinct.json";
  export {default as atlas} from "./atlas.json";
  export {campusRoads,roadProfile} from "./road-surface.js";
  export {signalPhase} from "./gate-traffic.js";
  export {climbingWall,pullUpBars} from "./field-training.js";
  export {MeshDraft,componentAtHit} from "./mesh-draft.js";
  `,
  },
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
  nodePaths: require.resolve.paths("three"),
});
const {
  T,
  walkways,
  base,
  survey,
  calibration,
  precinct,
  atlas,
  campusRoads: graph,
  roadProfile,
  signalPhase,
  climbingWall,
  pullUpBars,
  MeshDraft,
  componentAtHit,
} = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
// Check the published street axes without losing any original node or edge.
// Only the listed survey corrections may move a base node and its attached landings.
const expectedNodes = base.nodes.map(pair => [...pair]);
for (const {at, to, joins = []} of calibration.axes) {
  const displacement = to.map((v, i) => v - expectedNodes[at][i]);
  for (const id of [at, ...joins]) {
    expectedNodes[id] = expectedNodes[id].map((v, i) => v + displacement[i]);
  }
}
for (const [i, point] of expectedNodes.entries())
  assert.ok(Math.hypot(...point.map((v, axis) => v - walkways.nodes[i][axis])) < .00001, "Moved node " + i);
for (const [i, row] of base.roads.entries()) {
  const current = walkways.roads[i];
  if (current[2] !== "east-teaching-west-lane") { assert.deepEqual(current, row); continue; }
  // The east-teaching median splits one long record, not the underlying street.
  const ids=row[3], stop=current[3].at(-1), at=ids.indexOf(stop);
  assert.ok(at > 0 && at < ids.length - 1);
  assert.deepEqual(current.slice(0,2),row.slice(0,2));
  assert.deepEqual(current[3],ids.slice(0,at+1));
  assert.ok(walkways.roads.some(r=>r[0]===row[0] && r[1]===row[1] &&
      r[3].length===ids.length-at && r[3].every((n,j)=>n===ids[at+j])));
}
for (const [id, cursor] of Object.entries(base.places)) {
  const stop = precinct.landmarkStops[id];
  if (stop) assert.deepEqual(graph.position(graph.places[id]), stop.point);
  else assert.deepEqual(graph.places[id], cursor);
}

function metres(a, b) {
  const legs = graph.route(graph.places[a], graph.places[b]);
  assert.ok(legs, `No route from ${a} to ${b}`);
  return legs.reduce((sum, leg) => sum + graph.length(leg), 0);
}
function sceneFor(draw, id) {
  const d = new MeshDraft((x, y, z) => new T.Vector3(x, y, z)),
    group = new T.Group(),
    ctx = { pickables: [] };
  draw(d);
  d.finish(group, ctx, { id, name: id, kind: "sport" });
  group.updateMatrixWorld(true);
  return group;
}
const wall = sceneFor(climbingWall, "wall"),
  bars = sceneFor(pullUpBars, "bars");
const box = new T.Box3().setFromObject(wall),
  size = box.getSize(new T.Vector3());
assert.ok(size.y > 11.8 && size.y < 12.5 && size.x > 18 && size.x < 21);
const ray = new T.Raycaster(),
  outerDepths = [];
for (const x of [-6.15, -4.1, -0.2, 4.45, 6.4]) {
  ray.set(new T.Vector3(x, 5.1, 12), new T.Vector3(0, 0, -1));
  const face = ray.intersectObject(wall, true).find((hit) => /岩板/.test(componentAtHit(hit)));
  assert.ok(face);
  outerDepths.push(face.point.z);
}
assert.ok(
  Math.max(...outerDepths) - Math.min(...outerDepths) > 0.95,
  "Climbing face collapsed to one plane",
);
for (let row = 0; row < 2; row++)
  for (let unit = 0; unit < 5; unit++)
    for (let span = 0; span < 2; span++) {
      const x = -16.1 + unit * 7.05 + (row ? 0.65 : 0) + span * 1.71 + 0.85,
        z = (row ? 1 : -1) * 3.92;
      const h = (row ? [1.62, 1.94] : [2.18, 2.44])[span];
      ray.set(new T.Vector3(x, h, z + 0.72), new T.Vector3(0, 0, -1));
      assert.ok(ray.intersectObject(bars, true).some((hit) => componentAtHit(hit) === "横向握杠"));
    }

// Local distance between a parking rectangle and the actual (finite) road segment.
function clearance(site, edge) {
  const theta = (site.heading * Math.PI) / 180,
    c = Math.cos(theta),
    s = Math.sin(theta),
    [x, z] = site.origin;
  const local = ([u, v]) => new T.Vector3(c * (u - x) + s * (v - z), 0, -s * (u - x) + c * (v - z));
  const a = local(graph.nodes[edge.a]),
    b = local(graph.nodes[edge.b]);
  const half = new T.Vector3(site.size[0] / 2, 1, site.size[1] / 2),
    bounds = new T.Box3(half.clone().negate(), half);
  const direction = b.clone().sub(a),
    length = direction.length();
  const hit = new T.Ray(a, direction.normalize()).intersectBox(bounds, new T.Vector3());
  if (hit && hit.distanceTo(a) <= length) return 0;
  const seg = new T.Line3(a, b),
    p = new T.Vector3();
  let distance = Math.min(bounds.distanceToPoint(a), bounds.distanceToPoint(b));
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const corner = new T.Vector3(i * half.x, 0, j * half.z);
      distance = Math.min(distance, seg.closestPointToPoint(corner, true, p).distanceTo(corner));
    }
  return distance - roadProfile(edge.kind, edge.bridge, edge.site).width / 2;
}
let ordinary = 0,
  shared = 0,
  minClearance = Infinity,
  trees = 0,
  signs = 0;
for (const f of survey.sites) {
  assert.ok(metres("1222", f.id) > 0);
  assert.ok(Math.hypot(...graph.position(graph.places[f.id]).map((val, i) => val - f.landing[i])) < 0.16);
  for (const [, id] of f.directions || []) assert.ok(atlas.zjg.objects.some((place) => place.id === id));
  signs += (f.directions || []).length;
  if (f.type !== "parking") continue;
  for (const rack of f.racks) {
    const n = rack.spaces - rack.empty.length;
    if (rack.type === "private") ordinary += n;
    else shared += n;
  }
  minClearance = Math.min(minClearance, ...graph.edges.map((e) => clearance(f, e)));
  trees += f.trees.length;
}
assert.ok(minClearance > 1.7, `Parking intrudes on a road: ${minClearance}`);
assert.deepEqual([ordinary, shared, trees, signs], [14, 15, 6, 8]);
for (let t = 0; t < 52_000; t += 50) {
  const p = signalPhase(t);
  assert.ok(p.nextMs > 0);
  if (p.pedestrian === "green") assert.equal(p.vehicle, "red");
  if (p.vehicle !== "red") assert.equal(p.pedestrian, "red");
}
for (const [sec, vehicle, pedestrian] of [
  [0, "green", "red"],
  [11, "amber", "red"],
  [14, "red", "red"],
  [16, "red", "green"],
  [24, "red", "red"],
  [26, "green", "red"],
]) {
  const p = signalPhase(sec * 1000);
  assert.equal(p.vehicle, vehicle);
  assert.equal(p.pedestrian, pedestrian);
}
console.log(
  `813 → 单杠 ${metres("813", "zjg-field-bars").toFixed(1)} m，单杠 → 岩场 ${metres("zjg-field-bars", "zjg-field-climb").toFixed(1)} m。20 根握杠均可射线拾取；岩壁实测网格高 ${size.y.toFixed(2)} m。`,
);
console.log(
  `6 处设施均从主图可达。私人车 ${ordinary}、共享车 ${shared}、树池 ${trees}、方向牌叶片 ${signs}。停车区与模型路面最小净距 ${minClearance.toFixed(2)} m；两轮完整信号周期互锁通过。`,
);
