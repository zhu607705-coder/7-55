// Extend the surveyed campus graph at existing vertices. Retain every original
// node/edge index so saved approaches and the bicycle-only network still agree.
import yuhuCourt from "./details/yuhu-forecourt.json";
import eastDiningPlaza from "./details/east-dining-plaza.json";
import { registerTeachingStreet } from "./east-teaching-street.js";
import { addFrontagePaths } from "./frontage-paths.js";
import { registerHetongCourt } from "./hetong-court.js";
import precinct from "./details/qiushi-precinct.json";
import base from "./details/walkways.json";
import facilities from "./details/street-facilities.json";
import approaches from "./details/building-approaches.json";
import cycleLinks from "./details/campus-cycle-links.json";

export const walkways = {
  nodes: base.nodes.slice(),
  roads: base.roads.slice(),
  sharedCyclePaths: [...cycleLinks.junctions, ...cycleLinks.shared.map(path => path.nodes)],
  places: { ...base.places },
};
const nodes = new Map(walkways.nodes.map((xz, i) => [xz.join(","), i]));
// Only the cross-plaza passage is shared. The separate vestibule and stair
// approaches in the same survey stay in the pedestrian network.
const yuhuWest = nodes.get(yuhuCourt.westAnchor.join(","));
export const yuhuCrossingNodes = base.roads.find(([, , site, ids]) =>
  site === "yuhu-court" && ids[0] === yuhuWest)[3];
walkways.sharedCyclePaths.push(yuhuCrossingNodes);

function addApproach(route) {
  const key = (p) => p.join(",");
  if (
    !nodes.has(key(route.points[0])) ||
    (route.name === "gate-crossing" && !nodes.has(key(route.points[route.points.length - 1])))
  )
    throw new Error("Detached campus approach: " + route.name);
  const ids = route.points.map((p) => {
    const k = key(p);
    if (!nodes.has(k)) {
      nodes.set(k, walkways.nodes.length);
      walkways.nodes.push(p);
    }
    return nodes.get(k);
  });
  const bridge = route.type === "bridge";
  walkways.roads.push([bridge ? "footway" : route.type || "footway", bridge ? 1 : 0,
    route.building ? "building-approach" : route.name, ids]);
}
for (const route of [...facilities.routes, ...approaches.routes]) addApproach(route);
// Shared routes keep their surveyed paving. Draw only connections missing in the base map.
for (const link of cycleLinks.links) {
  const ids = [link.from];
  for (const p of link.via) {
    const k = p.join(",");
    if (!nodes.has(k)) {
      nodes.set(k, walkways.nodes.length);
      walkways.nodes.push(p);
    }
    ids.push(nodes.get(k));
  }
  ids.push(link.to);
  walkways.roads.push([link.type || "cycleway", 0, "campus-access/" + link.name, ids]);
}
// Append after registered links so older street and cycling cursors keep their node IDs.
addApproach({name:"east-dining-plaza",points:eastDiningPlaza.walk});
export function registerFacilityArrivals(network) {
  for (const site of facilities.sites) {
    const [x, z] = site.landing;
    const cursor = network.nearest(x, z, 0.16);
    if (!cursor) throw new Error("Facility needs a reachable street entrance: " + site.id);
    network.places[site.id] = cursor;
  }
}

// Apply the survey after extending the graph: original doorway/curb coordinates
// identify the same vertices while constructing it. All consumers then get the
// corrected carriageway, including walking, GLB pavement and the bicycle.
for (const {at, to, joins=[]} of cycleLinks.axes) {
  const [x,z] = walkways.nodes[at], dx=to[0]-x, dz=to[1]-z;
  for (const id of [at, ...joins]) {
    const p=walkways.nodes[id];
    walkways.nodes[id]=[p[0]+dx,p[1]+dz];
  }
}

export const teachingStreet = registerTeachingStreet(walkways);
export const streetFrontages = addFrontagePaths(walkways);
registerHetongCourt(walkways);

// The two sides of the east parterre connect just before the threshold. They
// join the public sidewalk without moving any existing street station.
for (const {name, points} of precinct.paths) addApproach({name:"qiushi-precinct/"+name, points});
function precinctArrival(path, stop) {
  const points=precinct.paths.find(route=>route.name===path).points;
  const i=points.findIndex(p=>p[0]===stop[0] && p[1]===stop[1]);
  if(i<1) throw new Error("Missing plaza landing: "+path);
  return [nodes.get(points[i-1].join(",")),nodes.get(points[i].join(",")),1];
}
for (const [id,{path,point}] of Object.entries(precinct.landmarkStops))
  walkways.places[id]=precinctArrival(path,point);

// The courtyard walk reaches Bifeng III's recessed entrance. Append at the end:
// existing ride sections and the two street-view cursors retain their addresses.
addApproach({name:"bifeng-forecourt",type:"pedestrian",points:[
  [-112.66,-682.353],[-112.94,-690.96],[-114.70,-700.29],[-115.25,-702.35],
]});

// Walk along the open stone in front of the planters. Join the shared crossing
// at both ends and the existing doorway approach midway; bicycles stay in the square.
const [west, north, step] = yuhuCourt.frameOrigin;
for (const line of [yuhuCourt.treeWalk, [yuhuCourt.photo.branch, yuhuCourt.photo.station]]) {
  const points = line.map(([u, v]) => [
    Number((west + step*u).toFixed(3)), Number((-north + step*v).toFixed(3)),
  ]);
  addApproach({name:"yuhu-court", type:"pedestrian", points});
}
