// Build the same Three.js feature meshes as the atlas, without a renderer. Run with
// node tools/verify_walkway_frontages.mjs [--table] beside the normal atlas toolchain.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { WalkNetwork } from "../walk-network.js";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../", import.meta.url));
const { outputFiles } = await require("esbuild").build({
  stdin: {
    resolveDir: root,
    contents: `
      export * as T from "three";
      export { CampusWorld, plan } from "./world.js";
      export { CampusWalk } from "./walking.js";
      export { buildEntranceBuilding, buildEntranceCourt } from "./entrance-courts.js";
      export { componentAtHit } from "./mesh-draft.js";
      export { expandComponents } from "./mesh-draft.js";
      export { walkSegments, reconstructGround, featureMeshes } from "./ground.js";
      export { cycleSurface, ridingNetwork } from "./commute.js";
      export { refineWest } from "./district-west-models.js";
      export { westPlates } from "./district-west-survey.js";
      export { refineMidwest } from "./district-midwest-models.js";
      export { default as midwest } from "./district-midwest-survey.json";
      export { refineMideast } from "./district-mideast-models.js";
      export { default as mideast } from "./district-mideast-wings.json";
      export { refineEast, eastTracedWings } from "./district-east-models.js";
      export { default as atlas } from "./atlas.json";
      export { walkways } from "./facility-walkways.js";
      export { default as streetViews } from "./details/building-streets.json";
      export { yuhuPoint, yuhuRoofSeam } from "./yuhu-site.js";
      export { default as yuhuCourt } from "./details/yuhu-forecourt.json";
    `,
  },
  platform: "node", bundle: true, format: "esm", write: false,
  nodePaths: require.resolve.paths("three"),
});
const {
  T, CampusWorld, CampusWalk, plan, expandComponents, walkSegments, reconstructGround, featureMeshes, cycleSurface, ridingNetwork, atlas, walkways, streetViews,
  buildEntranceBuilding, buildEntranceCourt, componentAtHit,
  westPlates, midwest, mideast, eastTracedWings, refineWest, refineMidwest, refineMideast, refineEast,
  yuhuPoint, yuhuRoofSeam, yuhuCourt,
} = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
const world = (point, y = 0) => {
  const v = plan(point);
  return new T.Vector3(v.x, y, -v.y);
};

function distanceToDoor(model, end) {
  const pos = new T.Vector3(end[0], 0, end[1]);
  let distance = Infinity;
  model.traverse(m => {
    if (!m.isMesh || !/(退入式入口玻璃门|入口夹层玻璃|内退入口门|设备入口内退门扇|后退入口双扇|后退双门|广场入口双扇门)/.test(m.name)) return;
    const g = m.geometry, p = g.attributes.position;
    for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
      const corners = [0, 1, 2].map(j =>
        new T.Vector3().fromBufferAttribute(p, g.index ? g.index.getX(i+j) : i+j).applyMatrix4(m.matrixWorld));
      for (let j = 0; j < 3; j++) {
        const a = corners[j], b = corners[(j+1)%3];
        if (a.y > 1.1 || b.y > 1.1 || a.distanceToSquared(b) < 0.0625) continue;
        const segment = new T.Line3(a.clone().setY(0), b.clone().setY(0));
        const nearest = segment.closestPointToPoint(pos, true, new T.Vector3());
        distance = Math.min(distance, pos.distanceTo(nearest));
      }
    }
  });
  return distance;
}

const graph = new WalkNetwork(walkways);
const ctx = Object.assign(Object.create(CampusWorld.prototype), {
  key: "zjg", buildings: new T.Group(), root: new T.Group(), pickables: [], materials: new Map(),
  approaches: walkSegments(), entranceViews: new Map(), detailBounds: new Map(), streetApproaches: new Map(),
  bands: [], shadowVertices: [], roofLines: [],
});
const corrected = new Set(["729", "828", "833", "894", "1151", "1165", "1166", "1319"]);
const tested = new Set(), report = [];
const start = graph.places["1222"], ray = new T.Raycaster();
for (const f of atlas.zjg.objects.filter(f => f.kind === "building")) {
  // The two adjoining Yuhu venues have a separate building reconstruction.
  const west = westPlates.wings[f.id] || f.id === "1150" || f.id === "1219";
  const refine = west ? refineWest : midwest.buildings[f.id]?.volumes ? refineMidwest
    : mideast[f.id] ? refineMideast : (eastTracedWings(f) || f.id === "963") ? refineEast : null;
  if (!refine) continue;
  ctx.feature(f);
  const model = ctx.buildings.children.at(-1);
  refine(f, model, ctx, world);
  expandComponents(model, ctx);
  model.updateWorldMatrix(true, true);
  const dest = graph.places[f.id], end = graph.position(dest), route = graph.route(start, dest);
  const distance = distanceToDoor(model, end);
  // An isolated courtyard may have a legitimate local stop without a route from the library.
  const [a, b, t] = dest;
  const legs = route ?? [[a, b, t < .5 ? 1 : 0, t]];
  let remaining = 10;
  for (const [a, b, from, to] of legs.slice().reverse()) {
    const p = graph.position([a, b, from]), q = graph.position([a, b, to]);
    const delta = new T.Vector3(q[0]-p[0], 0, q[1]-p[1]), length = delta.length();
    const run = Math.min(length, remaining);
    if (run < 1e-6) continue;
    delta.normalize();
    for (const eye of [0.85, 1.55]) {
      ray.set(new T.Vector3(q[0], eye, q[1]).addScaledVector(delta, -run), delta);
      ray.far = run + 0.001;
      const hits = ray.intersectObject(model, true);
      assert.equal(hits.length, 0, f.name + " approach intersects " + hits[0]?.object.name);
    }
    remaining -= run;
    if (remaining < 1e-6) break;
  }
  if (corrected.has(f.id)) {
    assert(route && Number.isFinite(distance), f.name + " lacks an arrival or a ground-floor door");
    // These eight recorded stops are on open roadside pavement. A route that
    // already starts its last ten metres indoors can miss every vertical facade.
    ray.set(new T.Vector3(end[0], 1.55, end[1]), new T.Vector3(0, 1, 0));
    ray.far = Infinity;
    assert.equal(ray.intersectObject(model, true).length, 0, f.name + " arrival is under the building");
    tested.add(f.id);
  }
  report.push([f.id, f.name, route ? "主路可达" : "独立支路", Number.isFinite(distance) ? distance.toFixed(1) : "开放廊厅"]);
  ctx.buildings.remove(model);
  ctx.pickables.length = 0;
}
assert.deepEqual(tested, corrected);

// On the aerial, two pitched roofs flank an open court. The small volume to
// their south has a separate campus ID and must stay out of 1159's mesh.
const agronomy = atlas.zjg.objects.find(f => f.id === "1159");
ctx.feature(agronomy);
const wings = ctx.buildings.children.at(-1);
expandComponents(wings, ctx);
wings.updateWorldMatrix(true,true);
const station = graph.places[agronomy.id], stop = graph.position(station);
assert(graph.route(start, station), "观通楼门前须能从主图书馆步行抵达");
const doorwayDistance = distanceToDoor(wings, stop);
assert(doorwayDistance < 6.5, "观通楼到站点离东门过远 " + doorwayDistance);
const along = new T.Vector3(282,0,-124).normalize(), across = new T.Vector3(-along.z,0,along.x);
const heightAt = (x,z) => {
  const origin = new T.Vector3(-505+430*.22,45,-605+418*.22).addScaledVector(along,x).addScaledVector(across,z);
  ray.set(origin,new T.Vector3(0,-1,0)); ray.far=55;
  return ray.intersectObject(wings,true)[0]?.point.y ?? 0;
};
assert(heightAt(26,-8)>20 && heightAt(20,28)>20, "两座高翼及独立屋脊");
assert(heightAt(4,9)>3 && heightAt(49,9)>3, "东西两端低连廊");
assert(heightAt(25,9)<.5, "内院中部应露天");
assert.equal(heightAt(8,50),0,"南侧独立建筑须与 1159 分开");
const neighbour = atlas.zjg.objects.find(f => f.id === "70000082");
ctx.feature(neighbour);
const lowRoof = ctx.root.children.find(m => m.userData.id === neighbour.id);
assert(lowRoof && lowRoof.children.length > 0 && lowRoof !== wings, "沿河低楼必须能独立点选");
lowRoof.updateWorldMatrix(true,true);
ray.set(new T.Vector3(-505+585*.22,20,-605+860*.22),new T.Vector3(0,-1,0));
ray.far=25;
assert(ray.intersectObject(lowRoof,true).some(hit=>hit.point.y>4 && hit.point.y<6), "南侧航片轮廓内须有低屋面");
ctx.root.remove(lowRoof);
ctx.buildings.remove(wings);
ctx.pickables.length=0;
console.log("观通楼两翼、低廊、露天内院与独立南楼已核对，公共路网落点距入口 " + doorwayDistance.toFixed(1) + " m");

// The roof turns across the east end of the square. A roof seam may meet,
// but the open pedestrian passage below it must not become a solid facade.
const halls = ["1150", "1219"].map(id => {
  const feature = atlas.zjg.objects.find(f => f.id === id);
  ctx.feature(feature);
  const group = ctx.buildings.children.at(-1);
  expandComponents(group, ctx);
  group.updateWorldMatrix(true, true);
  return group;
});
const [seamStart, seamEnd] = yuhuRoofSeam.map(uv => yuhuPoint(uv));
const downward = new T.Vector3(0, -1, 0);
const normal = seamEnd.clone().sub(seamStart).normalize();
normal.set(-normal.z, 0, normal.x);
for (const fraction of [.18, .43, .73, .9]) {
  const middle = seamStart.clone().lerp(seamEnd, fraction);
  const elevations = halls.map((hall, i) => {
    const sample = middle.clone().addScaledVector(normal, i === 0 ? -.07 : .07);
    ray.set(sample.setY(16), downward);
    ray.far = 16;
    const hit = ray.intersectObject(hall, true)[0];
    assert(hit && hit.point.y > 9, "missing roof at the shared eastern eaves");
    return hit.point.y;
  });
  assert(Math.abs(elevations[0] - elevations[1]) < .12, "roof ridges step apart at the street passage");
}
ray.set(yuhuPoint(yuhuCourt.courtCenter, 1.6), new T.Vector3(0, 1, 0));
ray.far = 25;
assert.equal(ray.intersectObjects(halls, true).length, 0, "the shared plaza must be open to the sky");
const courtPaths = graph.edges.filter(edge => edge.site === "yuhu-court");
assert(courtPaths.length > 0, "the two venues must share a connected pedestrian approach");
const through = walkways.sharedCyclePaths.find(ids => walkways.nodes[ids[0]].join(",") === yuhuCourt.westAnchor.join(","));
assert(through, "west mouth must open onto the shared crossing");
const crossNodes = new Set(through);
for (const edge of courtPaths) {
  assert.equal(ridingNetwork.links[edge.a].has(edge.b), crossNodes.has(edge.a) && crossNodes.has(edge.b),
    "riders may cross the plaza, but the door and stair spurs are pedestrian only");
}
const doorGlass=halls[0].getObjectByName("广场入口双扇玻璃门");
assert(doorGlass?.material.transparent && !doorGlass.material.depthWrite, "public door needs a view into the lobby");
for (const edge of courtPaths) {
  const [start, end] = [0,1].map(t => graph.position([edge.a, edge.b, t]));
  for(const [u,v,hw,hd] of yuhuCourt.treePits) {
    const lo=yuhuPoint([u-hw,v-hd]), hi=yuhuPoint([u+hw,v+hd]);
    const margin=.40; // body clearance outside the raised stone rim
    const bounds=new T.Box3(new T.Vector3(lo.x-margin,-1,lo.z-margin),new T.Vector3(hi.x+margin,1,hi.z+margin));
    const a=new T.Vector3(start[0],0,start[1]), b=new T.Vector3(end[0],0,end[1]);
    const direction=b.clone().sub(a).normalize();
    const hit=new T.Ray(a,direction).intersectBox(bounds,new T.Vector3());
    assert(!bounds.containsPoint(a) && (!hit || hit.distanceTo(a)>a.distanceTo(b)),
      "plaza route enters the raised tree bed at "+[u,v]+" on "+start+" → "+end);
  }
  for (const height of [.85, 1.65]) {
    const a = new T.Vector3(start[0], height, start[1]), b = new T.Vector3(end[0], height, end[1]);
    ray.far = a.distanceTo(b);
    ray.set(a, b.sub(a).normalize());
    const hit = ray.intersectObjects(halls, true)[0];
    assert(!hit, "plaza path meets facade: " + hit?.object.name + " at " + start + " → " + end);
  }
}
console.log("Both Yuhu roofs meet above the street passage. The plaza and its walking approaches are open.");
if (process.argv.includes("--table")) for (const row of report) console.log(row.join("\t"));
console.log(report.length + " building frontages checked against the final 10 m of their rendered approach.");
const buildings = atlas.zjg.objects.filter(f => f.kind === "building");
for (const f of buildings) {
  const {near, street} = streetViews[f.id];
  assert(graph.route(start, near.edge) && graph.route(near.edge, street.edge), f.name + " lacks a public street approach");
}
console.log(buildings.length + "/" + buildings.length + " building street views reachable from the main library.");

// The canopy covers a genuine raised landing. Check the same surface resolver
// used by the actor, including the small join between the north sidewalk and the steps.
const plazaId = "zjg-basic-library-plaza";
const library = buildings.find(f => f.id === "830");
const forecourt = atlas.zjg.objects.find(f => f.id === plazaId);
const libraryModel = new T.Group();
buildEntranceBuilding(library, libraryModel, ctx);
buildEntranceCourt(forecourt, ctx);
libraryModel.updateWorldMatrix(true, true);
ctx.root.updateWorldMatrix(true, true);
const mesh = ctx.pickables.filter(m => m.userData.id === library.id || m.userData.id === plazaId);
const walker = Object.assign(Object.create(CampusWalk.prototype), {
  network: graph, ray: new T.Raycaster(), down: new T.Vector3(0,-1,0), surfaces: new Map([[plazaId, mesh]]),
});
const treadHeights = new Set();
let probes = 0;
for (const edge of graph.edges.filter(e => e.site === plazaId)) {
  const count = Math.ceil(edge.length / .30);
  let previous;
  for (let i = 0; i <= count; i++) {
    const pos = walker.surface([edge.a, edge.b, i / count]);
    ray.set(new T.Vector3(pos.x, 3.8, pos.z), walker.down);
    ray.far = 4;
    const floor = ray.intersectObjects(mesh, false).find(h => Math.abs(h.point.y-pos.y)<.003);
    assert(floor, "walking route leaves the modeled forecourt paving");
    const name = componentAtHit(floor);
    const place = floor.object.userData.id === library.id ? library : forecourt;
    const pick = walker.roadCursor(floor.point, place, floor, name);
    assert(pick, "cannot tap the walkable floor: " + name);
    const [px,pz] = graph.position(pick);
    assert(Math.hypot(pos.x-px, pos.z-pz) < .02, "forecourt pick snapped to another path");
    if (name === "图书馆门前大台阶踏面") treadHeights.add(pos.y.toFixed(3));
    if (previous) {
      const delta = pos.clone().sub(previous), distance = delta.length();
      ray.set(previous.clone().addScaledVector(walker.down, -1.35), delta.normalize());
      ray.far = distance;
      assert(!ray.intersectObjects(mesh, false).length, "approach crosses a solid in the forecourt");
    }
    previous = pos;
    probes++;
  }
}
assert.equal(treadHeights.size, 10, "both approaches must follow the stair treads");
assert(Math.abs(walker.surface(graph.places[library.id]).y-1.96) < .01);
assert(Math.abs(walker.surface(graph.places[plazaId]).y-.32) < .01);
console.log(probes + " Basic Library pavement, stair and doorway samples passed.");

// Compare both moving actors with actual triangles on Tianmu Road and its two bridges.
const terrain = reconstructGround(ctx, "zjg", atlas.zjg, world, rings => {
  const shape = new T.Shape(rings[0].map(plan));
  shape.holes = rings.slice(1).map(ring => new T.Path(ring.map(plan)));
  return new T.ShapeGeometry(shape).rotateX(-Math.PI / 2);
});
const motorSites = new Set(["flc-west-road", "flc-riverbank", "flc-east-bridge"]);
const pavement = [...terrain.features.values()].filter(f => motorSites.has(f.site))
  .flatMap(f => featureMeshes(f, terrain).children.map(m => {
    m.userData.feature = f;
    return m;
  }));
const bridges = new Set();
let roadSamples = 0;
for (const edge of graph.edges.filter(e => motorSites.has(e.site))) {
  const spans = Math.ceil(edge.length / 1.25);
  for (let i = 0; i < spans; i++) {
    const cursor = [edge.a, edge.b, (i + .5) / spans];
    const foot = walker.surface(cursor), bike = cycleSurface(cursor);
    // The bicycle runner leaves 2 mm of clearance over the striping.
    assert(foot.distanceTo(bike) < .006, edge.site + " walking and riding surfaces diverge");
    ray.set(new T.Vector3(foot.x, 1.5, foot.z), walker.down);
    ray.far = 2;
    const hit = ray.intersectObjects(pavement, false).find(h => Math.abs(h.point.y - foot.y) < .022);
    assert(hit, edge.site + " has a hole or a step above the road at " + cursor);
    const chosen = walker.roadCursor(hit.point, hit.object.userData.feature, hit);
    assert(chosen && Math.hypot(...graph.position(chosen).map((n,j) => n - [foot.x,foot.z][j])) < .25,
      edge.site + " road click jumps away from the visible centerline");
    if (edge.bridge) {
      assert(Math.abs(foot.y - .44) < .001);
      bridges.add(edge.site);
    }
    roadSamples++;
  }
}
assert.deepEqual(bridges, new Set(["flc-west-road", "flc-east-bridge"]));
for (const site of ["flc-forecourt", "flc-shore-path"]) {
  const f = [...terrain.features.values()].find(f => f.site === site && f.walkPath);
  const edge = graph.edges.find(e => e.site === site);
  const point = walker.surface([edge.a, edge.b, .5]);
  assert(walker.roadCursor(point, f), "pedestrian ground tap missing on " + site);
  assert.equal(CampusWalk.prototype.roadCursor.call({riding: true}, point, f), null,
    "pedestrian ground tap must not start a ride on " + site);
}
console.log(roadSamples + " Tianmu Road and bridge samples match the walk and cycle surfaces.");

const physicsPaths = [...terrain.features.values()].filter(f => f.site === "physics-garden" && f.walkPath);
const physicsBeds = [...terrain.features.values()].filter(f => f.site === "physics-garden" && f.kind === "green");
assert(physicsPaths.length >= 2 && physicsBeds.length > 0, "physics garden ground survey missing");
const bedMeshes = physicsBeds.flatMap(f => featureMeshes(f, terrain).children);
let gardenProbes = 0;
for (const path of physicsPaths) {
  const paving = featureMeshes(path, terrain).children;
  for (let i=1; i<path.walkPath.length; i++) {
    const a = path.walkPath[i-1], b = path.walkPath[i], count = Math.ceil(graph.length([a,b,0,1]));
    assert(graph.route(graph.places["1145"], [a,b,.5]), "physics garden walk disconnected from building");
    for (let j=0; j<count; j++) {
      const p = walker.surface([a,b,(j+.5)/count]);
      ray.set(p.clone().setY(2), walker.down);
      ray.far = 2;
      const hit = ray.intersectObjects(paving, false)[0];
      assert(hit && Math.abs(hit.point.y-p.y)<.016, "physics walk leaves paving");
      assert.equal(ray.intersectObjects(bedMeshes, false).length, 0, "garden bed covers walking route");
      const cursor = walker.roadCursor(hit.point,path);
      assert(cursor && Math.hypot(graph.position(cursor)[0]-p.x, graph.position(cursor)[1]-p.z)<.01);
      gardenProbes++;
    }
  }
}
assert(gardenProbes > 0);
console.log(gardenProbes + " physics garden pavement, reachability and picking samples passed.");
