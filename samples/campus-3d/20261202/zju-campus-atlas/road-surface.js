import { yuhuSurfaceHeight } from "./yuhu-site.js";
import { yangmingLevel, yangmingSpan } from "./yangming-bridge.js";
import { teachingLane } from "./east-teaching-street.js";
import { flcFootHeight } from "./flc-road-height.js";
import flcRiver from "./details/flc-river-road.json";
import avenue from "./details/qiushi-avenue.json";
import courts from "./details/marine-court-walls.json";
import { walkways, streetFrontages, registerFacilityArrivals } from "./facility-walkways.js";
import { WalkNetwork } from "./walk-network.js";
import { isBicycleRoad } from "./ride-network.js";
import { avenueApproach, avenueGrade } from "./avenue-junctions.js";

const deckHeight = 0.44, transitionLength = 4;

const styles = {
  passage: [.86, 0xa7afaa, "场边通道"],
  track: [3, 0xd6c9af, "便道"],
  motorway: [15, 0x777c7d, "快速路"],
  trunk: [13, 0x808485, "主干路"],
  primary: [11, 0x858a8a, "主干路"],
  secondary: [9, 0x898f8e, "道路"],
  tertiary: [7.4, 0x929796, "道路"],
  minor: [5.8, 0x989c99, "校园道路"],
  residential: [5.6, 0x989c99, "道路"],
  service: [4.5, 0xa0a39f, "支路"],
  footway: [2.3, 0xa7afaa, "步道"],
  path: [1.8, 0xb7b4a4, "小径"],
  steps: [2.15, 0xccbea4, "阶梯"],
  cycleway: [2.7, 0xad9c88, "自行车道"],
  pedestrian: [3.4, 0xb0b8b2, "步行道"],
  stream: [3.3, 0x83acb1, "水道"],
};

const frontages = new Map(streetFrontages.map(f => [f.site, f]));
// The position and width are traced. These wearing surfaces distinguish the
// use of the adjoining site; they are not a survey of its paving material.
const frontageSurfaces = {
  residence: [0xb3a18e, "brick"],
  quad: [0xbdb9a9, "slab"],
  terrace: [0xc4b79f, "slab"],
  grove: [0xb4ae95, null],
  nursery: [0xaea184, null],
  court: [0x999f98, "asphalt"],
  "playing-field": [0xa6a79b, "asphalt"],
  "avenue-trees": [0xb2ad9d, "brick"],
};
const motorRoads = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "residential", "service", "cycleway"]);
const hillWalks = new Set(["footway", "pedestrian", "steps", "path"]);

// Dimensions are model metres. Surveyed site widths override the generic road class.
export function roadProfile(kind, bridge, site = "", surveyWidth) {
  const [defaultWidth, defaultColor, defaultName] = styles[kind] || styles.minor;
  const avenueRoad = site === "qiushi-avenue", sidewalk = site === "qiushi-sidewalk";
  const frontage = frontages.get(site);
  const width = surveyWidth ?? frontage?.width ?? flcRiver.modelWidths[site] ?? (teachingLane(site) ? 5.9 : avenueRoad ? avenue.carriageWidth : sidewalk ? avenue.sidewalkWidth :
    site === "court-frontage" ? courts.frontage.width : defaultWidth);
  let height = 0.23 + Math.min(width, 16) * 0.004;
  let name = defaultName;
  if (site.startsWith("campus-access/")) name = site.slice("campus-access/".length);
  if (frontage) { name = frontage.name; height = .32; }
  if (teachingLane(site)) name = "东教学区主街";
  if (kind === "stream") height = 0.073;
  if (bridge) { height = deckHeight; name = "桥面"; }
  if (site === "court-aisle") { height = 0.54; name = "场间步道"; }
  if (site === "court-frontage") name = "球场南侧通道";
  if (avenueRoad) name = "求是大道";
  if (sidewalk) name = "求是大道人行道";
  if (site.startsWith("qiushi-precinct/")) name = site.slice("qiushi-precinct/".length);
  if (site === "library-north") name = "主馆北侧路";
  if (site === "west-teaching") name = "西教学组团庭院步道";
  if (site === "east-dining-plaza") name = "东区大食堂南广场";
  if (site === "field-training") name = "攀岩场与单杠区通道";
  if (site === "bifeng-forecourt") { name = "碧峰三幢庭前步道"; height = .329; }
  if (site === "gate-crossing") name = "东二门过街线";
  if (site === "physics-garden") name = "海纳苑8幢南侧园路";
  if (site === "library-frontage") name = "主馆北侧临馆路面";
  if (site === "library-north-turn") name = "主馆北侧人行转角";
  let color = site.startsWith("qiushi-precinct/") ? 0xc3bfb1 : teachingLane(site) || site==="east-teaching-crossing" ? 0x737b80 : avenueRoad ? 0x656973 : site === "library-north" ? 0x818489 :
    site === "library-frontage" ? 0x989b94 : site === "court-frontage" ? 0xaab1ac :
    site === "chengjun" ? 0xbc8d76 : defaultColor;
  let finish = null;
  if (site === "flc-forecourt" || site.startsWith("qiushi-precinct/")) finish = "slab";
  else if (site === "court-frontage" || site === "pavement" || (!bridge && site !== "connection" && (kind === "footway" || kind === "pedestrian"))) finish = "brick";
  else if (motorRoads.has(kind)) finish = "asphalt";
  if (frontage) [color, finish] = frontageSurfaces[frontage.edge];
  return { width, height, name, color, finish, site, followsHill: !bridge && site !== "court-aisle" && hillWalks.has(kind) };
}

// Public bridge geometry is a property of the campus graph, independent of any journey.
export const campusRoads = new WalkNetwork(walkways);
registerFacilityArrivals(campusRoads);
const privateWalk = edge => edge.site.startsWith("zjg-");
function bridgeApproaches(network, accepts, run) {
  const distances = new Map(), queue = [];
  for (const edge of network.edges) {
    if (!edge.bridge || privateWalk(edge) ||
      !accepts(edge)) continue;
    for (const node of [edge.a, edge.b]) {
      if (distances.has(node)) continue;
      distances.set(node, 0);
      queue.push(node);
    }
  }

  // A 1 m connector can split a 4 m approach into two graph edges. Carry the
  // remaining ramp distance through its junction rather than dropping to grade.
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    for (const [next, edge] of network.links[node]) {
      if (edge.bridge || privateWalk(edge)) continue;
      const distance = distances.get(node) + edge.length;
      if (distance >= run || distance >= (distances.get(next) ?? Infinity)) continue;
      distances.set(next, distance);
      queue.push(next);
    }
  }

  const grades = new Map();
  function add(a, b, length) {
    const start = distances.get(a) ?? Infinity, end = distances.get(b) ?? Infinity;
    const flatDeck = start === 0 && end === 0 && length <= 2 * run;
    const toeA = (run - start) / length;
    const toeB = 1 - (run - end) / length;
    const breaks = flatDeck ? [] : (toeA < toeB ? [toeA, toeB] : [(end + length - start) / (2 * length)])
      .filter(t => t > 0 && t < 1);
    if (!grades.has(a)) grades.set(a, new Map());
    grades.get(a).set(b, { start, end, length, flatDeck, breaks });
  }
  for (const edge of network.edges) {
    if (edge.bridge || privateWalk(edge) || (!distances.has(edge.a) && !distances.has(edge.b))) continue;
    add(edge.a, edge.b, edge.length);
    add(edge.b, edge.a, edge.length);
  }
  return grades;
}
const grades = bridgeApproaches(campusRoads,
  e => !yangmingSpan(e.a,e.b) && (isBicycleRoad(e.kind) || e.site === "qiushi-sidewalk"), transitionLength);
const yangmingRun = 44;
const yangmingGrades = bridgeApproaches(campusRoads, e => yangmingSpan(e.a,e.b), yangmingRun);
const noBreaks = [];
// The side-road mesh tucks just below the avenue to prevent coplanar flicker.
const avenueUnderlap = roadProfile("secondary", false, "qiushi-avenue").height - 0.002;

export function gradeBreaks(a, b) {
  const bridge = (yangmingGrades.get(a)?.get(b) || grades.get(a)?.get(b))?.breaks, crossing = avenueApproach(a, b)?.breaks;
  return bridge && crossing ? [...new Set([...bridge, ...crossing])].sort((x, y) => x - y)
    : bridge || crossing || noBreaks;
}

export function roadHeight(a, b, t, profile) {
  if (profile.site === "qiushi-precinct/铜门楼中轴石径") {
    const northDistance = Math.abs(campusRoads.position([a,b,t])[1]+158.7);
    // Two stone courses on either side of the open central bay.
    return northDistance <= 1.73 ? .585 : northDistance <= 2.01 ? .395 : profile.height;
  }
  if (profile.site === "yuhu-court") return yuhuSurfaceHeight(...campusRoads.position([a, b, t]));
  if (profile.site === "flc-forecourt") return flcFootHeight(...campusRoads.position([a, b, t]));
  const crossing = profile.site !== "qiushi-avenue" && avenueApproach(a, b);
  const atCrossing = crossing ? profile.height + (avenueUnderlap - profile.height) * avenueGrade(crossing, t) : profile.height;
  if (yangmingSpan(a,b)) return yangmingLevel;
  const approach = yangmingGrades.get(a)?.get(b);
  const grade = approach || grades.get(a)?.get(b);
  if (!grade) return atCrossing;
  const deck = approach ? yangmingLevel : deckHeight;
  if (grade.flatDeck) return deck;
  const distance = Math.min(grade.start + t * grade.length, grade.end + (1 - t) * grade.length);
  return Math.max(atCrossing, profile.height + (deck - profile.height) * Math.max(0, 1 - distance / (approach ? yangmingRun : transitionLength)));
}
