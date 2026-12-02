const assert = require("node:assert/strict");
const path = require("node:path");
const { buildSync } = require("esbuild");
const root = path.resolve(__dirname, "..");

// Reconstruct the same Three.js vertex buffers used in the viewer and GLB.
const output = buildSync({ stdin: { resolveDir: root, contents: `
  export * as T from "three";
  export { reconstructGround, featureMeshes } from "./ground.js";
  export { roadProfile } from "./road-surface.js";
  export { connectPaving, pavingFrame } from "./paving-runs.js";
  export { pavingRepeatDepth } from "./street-paving.js";
  export { CampusWorld, plan } from "./world.js";
  export { walkways as walks } from "./facility-walkways.js";
  export { default as atlas } from "./atlas.json";
` }, nodePaths: require.resolve.paths("three"), platform: "node", format: "cjs",
  bundle: true, write: false, loader: { ".dat": "binary" } });
const runtime = { exports: {} };
new Function("module", "exports", "require", output.outputFiles[0].text)(runtime, runtime.exports, require);
const { T, CampusWorld, reconstructGround, featureMeshes, roadProfile, plan, atlas, walks, connectPaving, pavingFrame, pavingRepeatDepth } = runtime.exports;
const at = (p, y = 0) => {
  const v = plan(p);
  return new T.Vector3(v.x, y, -v.y);
};
const plane = rings => {
  const shape = new T.Shape(rings[0].map(plan));
  for (const hole of rings.slice(1)) shape.holes.push(new T.Path(hole.map(plan)));
  return new T.ShapeGeometry(shape).rotateX(-Math.PI / 2);
};
const ground = reconstructGround({ mat: CampusWorld.prototype.mat, materials: new Map(), pickables: [] },
  "zjg", atlas.zjg, at, plane);
const groups = new Map();
const paths = new Map(walks.roads.map(([kind, bridge, site, ids]) =>
  [ids, roadProfile(kind, bridge, site)]));
for (const feature of ground.features.values()) {
  const ids = feature.walkPath;
  if (!ids) continue;
  const profile = paths.get(ids);
  // Junction and plaza picking surfaces may reference several graph paths.
  if (!profile) {
    assert(!feature.batchParts.some(([batch]) => String(batch).endsWith(":brick")), "Brick strip has no source road");
    continue;
  }
  if (profile.finish !== "brick") continue;
  const mesh = featureMeshes(feature, ground).children.find(m => m.material.map?.name === "步道错缝砖");
  assert.ok(mesh, "Missing brick mesh: " + JSON.stringify([feature.site, ids, profile, feature.batchParts]));
  const { position, uv } = mesh.geometry.attributes;
  assert.equal(position.count, uv.count);
  for (const side of [0, 1]) {
    const node = ids.at(side ? -1 : 0);
    const [x,z] = walks.nodes[node], [nx,nz] = walks.nodes[ids.at(side ? -2 : 1)];
    const indices = side ? [position.count - 1, position.count - 2] : [0,1];
    const points = indices.map(i => new T.Vector3().fromBufferAttribute(position, i));
    const coords = indices.map(i => new T.Vector2().fromBufferAttribute(uv, i));
    const end = { points, coords, profile, side, tangent: new T.Vector2(nx-x,nz-z).normalize(),
      y: (points[0].y + points[1].y) / 2 };
    if (!groups.has(node)) groups.set(node, []);
    groups.get(node).push(end);
  }
}
const repeat = pavingRepeatDepth("brick");
// Match the surveyed T junction after regenerated street data renumber its nodes.
const referenceNode = walks.nodes.findIndex(([x,z]) => Math.hypot(x-127.731, z-528.437) < 0.01);
assert.notEqual(referenceNode, -1, "Missing surveyed T junction");
let closures = 0;
let joints = 0, reverse = 0, reference = false, maxUVGap = 0, maxEdgeGap = 0;
for (const [node, group] of groups) {
  const candidates = a => group.filter(b => b !== a && b.profile.width === a.profile.width &&
    b.profile.color === a.profile.color && Math.abs(b.y-a.y) < .0001 &&
    a.tangent.dot(b.tangent) <= -Math.cos(12 * Math.PI / 180));
  for (const [i, a] of group.entries()) {
    const matches = candidates(a), b = matches[0];
    if (matches.length !== 1 || candidates(b).length !== 1 || group.indexOf(b) <= i) continue;
    joints++;
    if (a.side === b.side) reverse++;
    if (node === referenceNode) reference = true;
    for (let j = 0; j < 2; j++) {
      const k = a.side === b.side ? 1-j : j;
      const gap = a.points[j].distanceTo(b.points[k]);
      const du = a.coords[j].x - b.coords[k].x;
      const dv = a.coords[j].y - b.coords[k].y;
      if (j === 0 && Math.abs(dv) > .5) closures++;
      const uvGap = Math.hypot(du, dv-Math.round(dv));
      assert.ok(gap < .0003 && uvGap < .0003, `Node ${node}: edge gap ${gap} m, UV gap ${uvGap}`);
      maxUVGap = Math.max(maxUVGap, uvGap);
      maxEdgeGap = Math.max(maxEdgeGap, gap);
    }
  }
}
assert.ok(reference && reverse > 0 && joints > 30);
// The outside of the bend by Haina had grass visible between two square caps.
// Probe the actual upper pavement, not the wider, lower road shoulder.
const bend = new T.Raycaster(new T.Vector3(-637.932, 1.5, 361.838), new T.Vector3(0, -1, 0));
ground.root.updateMatrixWorld(true);
const hit = bend.intersectObject(ground.root, true)[0];
assert.ok(hit && Math.abs(hit.point.y - roadProfile("minor", false, "").height) < .001, "Haina bend exposes grass through the asphalt");

// North of the main library two surveyed axes meet obliquely and separate on
// opposite sides. The paved union must have neither a hole nor two top faces
// from different records. Include the outer frontage on both sides of the join.
const library = ["library-north", "library-frontage"].map(site => {
  const [, , , axis] = walks.roads.find(([,bridge,tag])=>tag===site && !bridge);
  const f = [...ground.features.values()].find(f => f.walkPath === axis);
  const top = featureMeshes(f,ground).children.find(m => m.material.map?.name === "连续路面细骨料");
  return {top, path: f.walkPath.map(i=>walks.nodes[i])};
});
for (const x of [-311.5,-292.5,-270.5,-252.5,-237.5,-217.5,-196.5,-172.5,-160.5]) {
  const centres = library.map(({path})=>{
    const i=path.findIndex((p,i)=>i>0 && (p[0]-x)*(path[i-1][0]-x)<=0), [a,b]=path.slice(i-1,i+1);
    return a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0]);
  });
  for (let z=Math.min(...centres)-3.5; z<Math.max(...centres)+3.5; z+=.23) {
    const distances=centres.map(c=>Math.abs(z-c));
    if (distances.some(d=>Math.abs(d-2.9)<.12)) continue; // outside a bend's mitre tolerance
    const expected=distances[0]<2.9 ? [0] : distances[1]<2.9 ? [1] : [];
    const ray=new T.Raycaster(new T.Vector3(x,1.5,z),new T.Vector3(0,-1,0));
    const owners=library.flatMap(({top},i)=>ray.intersectObject(top,false).length ? [i] : []);
    assert.deepEqual(owners,expected,`Library asphalt gap or overlap at (${x}, ${z})`);
  }
}

const depths = groups.get(referenceNode).map(end => end.y).sort((a,b) => a-b);
assert.equal(depths.length, 3);
assert.ok(Math.abs(depths[1] - depths[0] - .002) < 1e-6, "T arm must underlap main walk");
assert.equal(depths[1], depths[2]);

// A closed, clockwise circular walk must put any unavoidable cut at one
// reproducible end. Sloped runs keep their 3D lengths and actual elevations.
const profile = { width: 2.3, height: 0, color: 10, finish: "brick" };
function record(ids, points, terrainHeight) {
  return { ids, points, profile, paving: pavingFrame(points, terrainHeight), terrainHeight };
}
const ramp = [new T.Vector3(), new T.Vector3(3,0,0)];
assert.equal(pavingFrame(ramp,(x,z) => x*4/3).stations[1], 5);
const count = 48;
const circle = Array.from({ length: count }, (_, i) =>
  new T.Vector3(Math.cos(i*2*Math.PI/count),0,Math.sin(i*2*Math.PI/count)));
const loop = circle.map((p, i) => record([i,(i+1)%count],[p,circle[(i+1)%count]]));
connectPaving(loop, repeat);
assert.ok(loop.every(r => r.paving.neighbours.every(Boolean)));
for (let i = 1; i < loop.length; i++)
  assert.equal(loop[i].paving.offset, loop[i-1].paving.offset + loop[i-1].paving.stations.at(-1));
assert.equal(loop[0].paving.offset, 0);
assert.ok(loop.every(r => r.paving.scale === 1), "short loop must retain its brick size");
const shifted = record([1,2], [new T.Vector3(3,0,0), new T.Vector3(4,0,0)], () => 3);
const flat = record([0,1], ramp);
connectPaving([flat, shifted], repeat);
assert.ok(flat.paving.neighbours.every(p => !p));
console.log(JSON.stringify({ joints, reverse, reference: referenceNode, closures, maxUVGap, maxEdgeGap }));
