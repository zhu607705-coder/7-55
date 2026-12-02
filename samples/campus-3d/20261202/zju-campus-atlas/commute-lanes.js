// The commute follows intervals of real graph edges. Painting and riding share their
// orientation, including the stop partway along the last edge outside the canteen.
import { walkways as data } from "./facility-walkways.js";
import { campusRoads, gradeBreaks, roadHeight, roadProfile } from "./road-surface.js";
import { insideAvenue } from "./avenue-junctions.js";
import route from "./details/commute-route.json";

const edgeKey = (a, b) => Math.min(a, b) + ":" + Math.max(a, b);
const lanes = new Map();
const laneWidth = 1.1, paintLift = 0.008, apron = 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const edgeLine = 0.075, gutter = 0.16, taper = 2;

export function edgeFrame(a, b, from = 0, to = 1) {
  const [ax, az] = data.nodes[a], [bx, bz] = data.nodes[b];
  const dx = bx - ax, dz = bz - az, edgeLength = Math.hypot(dx, dz);
  const direction = Math.sign(to - from);
  return {
    x: ax + from * dx, z: az + from * dz,
    dx: direction * dx / edgeLength, dz: direction * dz / edgeLength,
    length: Math.abs(to - from) * edgeLength,
  };
}

const sections = route.legs.map(([a, b, from, to]) => {
  const edge = campusRoads.links[a].get(b);
  const profile = roadProfile(edge.kind, edge.bridge, edge.site);
  const lane = { ...edgeFrame(a, b, from, to), a, b, from, to, profile,
    shoulderWidth: profile.width >= 5 ? 1.1 : 0.9 };
  if (edge.bridge || lane.length < 7) return null;
  lane.run = lane.a;
  lanes.set(edgeKey(a, b), lane);
  return lane;
});
for (let i = 1; i < sections.length; i++) {
  const one = sections[i - 1], two = sections[i];
  if (!one || !two || one.b !== two.a || campusRoads.links[one.b].size !== 2 ||
      one.profile.width !== two.profile.width) continue;
  const dot = one.dx * two.dx + one.dz * two.dz;
  if (dot < .96) continue;
  // One cross section for both ends of a surveyed street split.
  one.exitJoin = two.entryJoin = [-(one.dz + two.dz) / (1 + dot), (one.dx + two.dx) / (1 + dot)];
  two.run = one.run;
}
for (const lane of lanes.values()) {
  const crossingRadius = node => {
    let radius = 2;
    for (const [next, edge] of campusRoads.links[node]) {
      if (next === lane.a || next === lane.b) continue;
      radius = Math.max(radius, roadProfile(edge.kind, edge.bridge, edge.site).width / 2 + .45);
    }
    return radius;
  };
  // The crosswalk at the start of a long section ends at 4.04 m.
  lane.start = lane.entryJoin ? 0 : Math.max(crossingRadius(lane.a), lane.length > 30 ? 4.4 : 2);
  lane.end = lane.length - (lane.exitJoin ? 0 : crossingRadius(lane.b));
}

function atStation(lane, s) {
  return lane.from + (lane.to - lane.from) * s / lane.length;
}
function stationOf(lane, a, t) {
  return ((a === lane.a ? t : 1 - t) - lane.from) * lane.length / (lane.to - lane.from);
}
function pavingWidth(lane, s) {
  if (lane.end - lane.start < 3 || s < lane.start || s > lane.end) return 0;
  return lane.shoulderWidth * clamp(Math.min(
    lane.entryJoin ? 1 : (s - lane.start) / taper,
    lane.exitJoin ? 1 : (lane.end - s) / taper,
  ), 0, 1);
}
function sectionWidth(lane, s) {
  return insideAvenue(lane.a, lane.b, atStation(lane, s)) ? 0 : pavingWidth(lane, s);
}
function laneOffset(lane, s) {
  const lead = lane.entryJoin ? 1 : s / 4;
  const tail = lane.exitJoin ? 1 : (lane.length - s) / 4;
  // Leave a separate shoulder between the riding lane and the existing curb.
  return (lane.profile.width / 2 - .62 - lane.shoulderWidth) * clamp(Math.min(lead, tail), 0, 1);
}
function sideNormal(lane, s) {
  const join = s < taper ? lane.entryJoin : s > lane.length - taper ? lane.exitJoin : null;
  if (!join) return [-lane.dz, lane.dx];
  const blend = 1 - clamp(Math.min(s, lane.length - s) / taper, 0, 1);
  return [-lane.dz + (join[0] + lane.dz) * blend, lane.dx + (join[1] - lane.dx) * blend];
}
function groundPoint(lane, s, side, lift) {
  const [nx, nz] = sideNormal(lane, s);
  return [lane.x + s * lane.dx + nx * side,
    roadHeight(lane.a, lane.b, atStation(lane, s), lane.profile) + lift,
    lane.z + s * lane.dz + nz * side];
}
// The wearing course falls 9 mm per metre to the gutter, entirely inside the road footprint.
const shoulderLift = (inset) => .004 + .009 * inset;

export function ridePavementHeight(a, b, t, x, z, profile) {
  let y = roadHeight(a, b, t, profile);
  const lane = lanes.get(edgeKey(a, b));
  if (!lane) return y;
  const s = stationOf(lane, a, t), outer = profile.width / 2;
  if (s < 0 || s > lane.length || insideAvenue(a, b, t)) return y;
  const side = (z - lane.z) * lane.dx - (x - lane.x) * lane.dz;
  const inset = outer - side, width = sectionWidth(lane, s);
  if (width > 0 && inset >= 0 && inset <= width) y += shoulderLift(inset);
  else if (s >= (lane.entryJoin ? 0 : apron) && s <= lane.length - (lane.exitJoin ? 0 : apron) &&
      Math.abs(side - laneOffset(lane, s)) <= laneWidth / 2 + .001) y += paintLift;
  return y;
}
export function ridingPoint(edge, [a, b, t], profile) {
  const [ax, az] = data.nodes[a], [bx, bz] = data.nodes[b];
  let x = ax + (bx - ax) * t, z = az + (bz - az) * t;
  const lane = !edge.bridge && lanes.get(edgeKey(a, b));
  if (lane) {
    const s = stationOf(lane, a, t);
    if (s >= 0 && s <= lane.length) {
      const [nx, nz] = sideNormal(lane, s), side = laneOffset(lane, s);
      x += nx * side;
      z += nz * side;
    }
  }
  return [x, ridePavementHeight(a, b, t, x, z, profile) + .002, z];
}
export function shoulderAtPoint([a, b, t], x, z) {
  const lane = lanes.get(edgeKey(a, b));
  if (!lane) return null;
  const s = stationOf(lane, a, t), width = sectionWidth(lane, s);
  const outer = lane.profile.width / 2, side = (z - lane.z) * lane.dx - (x - lane.x) * lane.dz;
  if (width < .42 || side < outer - width || side > outer) return null;
  return {a: lane.a, b: lane.b, t: atStation(lane, s), side: clamp(side, outer - width + .13, outer - .21)};
}
export function shoulderSurface([a, b, t], target) {
  if (!target) return null;
  const lane = lanes.get(edgeKey(a, b));
  if (!lane || lane.run !== lanes.get(edgeKey(target.a, target.b))?.run) return null;
  const s = stationOf(lane, a, t), width = sectionWidth(lane, s);
  if (width < .42) return null;
  const outer = lane.profile.width / 2;
  const side = clamp(target.side, outer - width + .13, outer - .21);
  return groundPoint(lane, s, side, shoulderLift(outer - side) + .002);
}

function addShoulder(lane, changes, add) {
  const { start, end } = lane;
  if (end - start < 3) return;
  const outer = lane.profile.width / 2;
  const cuts = [...new Set([start, end, Math.min(end, start + taper), Math.max(start, end - taper),
    ...changes.filter(s => s > start && s < end)])].sort((a,b) => a - b);
  // Insets are measured from the curb. The gutter, white edge and asphalt share one sloping top.
  const point = (s, inset, extra = 0) => groundPoint(lane, s, outer - inset, shoulderLift(inset) + extra);
  function quad(color, a, b, c, d) { add(color, [...a, ...b, ...c, ...b, ...d, ...c]); }
  for (let i = 1; i < cuts.length; i++) {
    const s = cuts[i - 1], t = cuts[i];
    if (!sectionWidth(lane, (s+t)/2)) continue;
    const ws = pavingWidth(lane, s), wt = pavingWidth(lane, t);
    const gs = Math.min(ws * .32, gutter), gt = Math.min(wt * .32, gutter);
    const lineS = Math.max(gs, ws - edgeLine), lineT = Math.max(gt, wt - edgeLine);
    quad(0xb9bdb5, point(s,0), point(s,gs), point(t,0), point(t,gt));
    quad(0x939b99, point(s,gs), point(s,lineS), point(t,gt), point(t,lineT));
    quad(0xebe8da, point(s,lineS), point(s,ws), point(t,lineT), point(t,wt));
  }
  // Shallow cast-in gutters have expansion joints and flush grated inlets.
  for (let s = start + 3.2; s + .42 < end; s += 4.2) {
    const width = sectionWidth(lane, s);
    if (width < .6 || sectionWidth(lane, s+.42) < .6) continue;
    quad(0x808982, point(s,0,.002), point(s,gutter,.002), point(s+.022,0,.002), point(s+.022,gutter,.002));
  }
  for (let s = start + 8; s + .60 < end; s += 26) {
    if (sectionWidth(lane,s) < .65 || sectionWidth(lane,s+.60) < .65) continue;
    quad(0x677270, point(s,.016,.003), point(s,.25,.003), point(s+.60,.016,.003), point(s+.60,.25,.003));
    for (let d = .045; d < .55; d += .082) {
      quad(0x374341, point(s+d,.045,.005), point(s+d,.223,.005), point(s+d+.035,.045,.005), point(s+d+.035,.223,.005));
    }
  }
}
export function addCommutePaint(a, b, bridge, profile, add) {
  const lane = !bridge && lanes.get(edgeKey(a, b));
  if (!lane) return;
  const { width } = profile, { length } = lane;
  const insideCrossing = s => insideAvenue(lane.a, lane.b, lane.from + s / length * (lane.to - lane.from));
  const slopeChanges = gradeBreaks(lane.a, lane.b)
    .map(t => (t - lane.from) * length / (lane.to - lane.from))
    .filter(s => s > 0 && s < length)
    .sort((a, b) => a - b);
  addShoulder(lane, slopeChanges, add);
  const offset = (s) => laneOffset(lane, s);
  const point = (s, side, lift) => groundPoint(lane, s, side, lift);
  function band(color, start, end, sideAt, half, lift) {
    const stations = [start, ...slopeChanges.filter(s => s > start && s < end), end];
    for (let i = 1; i < stations.length; i++) {
      const s = stations[i - 1], t = stations[i], lo = sideAt(s), hi = sideAt(t);
      if (insideCrossing((s + t) / 2)) continue;
      const p = point(s, lo - half, lift), q = point(s, lo + half, lift);
      const r = point(t, hi - half, lift), u = point(t, hi + half, lift);
      add(color, [...p, ...q, ...r, ...q, ...u, ...r]);
    }
  }
  // Piecewise-linear tangents are sampled at the exact shoulder taper changes.
  const taper = Math.min(4, length / 2);
  const stations = [...new Set([lane.entryJoin ? 0 : apron, taper, length - taper, lane.exitJoin ? length : length - apron])];
  for (let i = 1; i < stations.length; i++) {
    band(0xbb9681, stations[i - 1], stations[i], offset, laneWidth / 2, paintLift);
  }
  const markingLift = paintLift + 0.006;
  for (let s = 5; s < length - 3; s += 5) {
    const end = Math.min(s + 4.97, length - apron);
    band(0xe4e2c6, s, end, d => offset(d) - 0.63, 0.045, markingLift);
  }
  for (let s = 11; s < length - 3; s += 29) {
    band(0xf7e8b5, s - 0.38, s + 0.38, offset, 0.038, markingLift);
    if (insideCrossing(s + 0.12) || insideCrossing(s + 0.43)) continue;
    const tip = point(s + 0.43, offset(s), markingLift);
    const left = point(s + 0.12, offset(s) + 0.16, markingLift);
    const right = point(s + 0.12, offset(s) - 0.16, markingLift);
    add(0xf7e8b5, [...tip, ...right, ...left]);
  }
  if (length > 30 && !lane.entryJoin) {
    for (let side = -width / 2 + 0.42; side < width / 2 - 0.24; side += 0.65) {
      band(0xe6e2ce, 2.36, 4.04, () => side, 0.155, markingLift);
    }
  }
}
