// Local X points into the loading bay, local Z follows the library-to-canteen route.
import route from "./details/commute-route.json";
import { edgeFrame } from "./commute-lanes.js";
import { campusRoads, roadHeight, roadProfile } from "./road-surface.js";

const station = 384;
const index = route.legs.findIndex((_, i) => route.points[i + 1].metres >= station);
const [a, b, from, to] = route.legs[index];
const frame = edgeFrame(a, b, from, to);
const along = station - route.points[index].metres;
const edge = campusRoads.links[a].get(b);
const profile = roadProfile(edge.kind, edge.bridge, edge.site);
const tAt = z => from + (to - from) * (along + z) / frame.length;
const width = profile.width;
// Local bounds of the temporary yard; the near bank of the canal lies beyond X=17 m.
export const yardBounds = {front:3.62, back:15.65, start:-14.1, end:13.85};
export const deliverySite = {
  a, b, along, station, dx: frame.dx, dz: frame.dz, width,
  x: frame.x + frame.dx * along, z: frame.z + frame.dz * along,
  y: roadHeight(a, b, tAt(0), profile),
  cursor: z => [a, b, tAt(z)],
  sameEdge: cursor => cursor && ((cursor[0] === a && cursor[1] === b) || (cursor[0] === b && cursor[1] === a)),
  roadX(p) { return (p.x - this.x) * frame.dz - (p.z - this.z) * frame.dx; },
  roadZ(p) { return (p.x - this.x) * frame.dx + (p.z - this.z) * frame.dz; },
};
export function canopyOverYard(center, radius) {
  const x=deliverySite.roadX(center), z=deliverySite.roadZ(center), b=yardBounds;
  return Math.hypot(Math.max(b.front-x,0,x-b.back),Math.max(b.start-z,0,z-b.end)) <= radius;
}
// These are physical bumper positions. The white edge of the 1.10 m shoulder is at -1.80 m.
export const truckShape = { parked: width / 2 + 2.18, extended: -width / 2 + 1.20, length: 6.83, halfWidth: 1.07 };
const shoulderX = -width / 2 + .55;
const stopLine = 5.6, halfBike = .35, halfWheelbase = 1.04;
function smooth(value) {
  const t = Math.max(0, Math.min(1, value));
  return t*t*(3-2*t);
}
const durations = { warning: 1.35, backing: 3.25, blocked: 6.8, clearing: 3.05 };
const nextPhase = { warning: "backing", backing: "blocked", blocked: "clearing", clearing: "clear" };
function rearAt(phase, time) {
  const f = phase === "blocked" ? 1 : phase === "backing" ? smooth(time / durations.backing) :
    phase === "clearing" ? 1 - smooth(time / durations.clearing) : 0;
  return truckShape.parked + (truckShape.extended - truckShape.parked) * f;
}

export class DeliveryCrossing {
  constructor(vehicle) {
    this.vehicle = vehicle;
    this.stopDistance = stopLine;
    this.stillTime = 0;
    this.phase = "parked";
    this.time = this.clock = 0;
    this.rear = truckShape.parked;
    this.detour = null;
    this.outcome = "";
  }
  get animating() { return durations[this.phase] !== undefined; }
  get yielding() {
    // Keep a rider who chose to wait stopped until the rear bumper is past the red lane.
    return this.animating && (this.phase !== "clearing" || this.rear < -.15);
  }
  update(cursor, dt, pos) {
    const here = pos && deliverySite.sameEdge(cursor);
    const z = here ? deliverySite.roadZ(pos) : Infinity;
    const x = here ? deliverySite.roadX(pos) : Infinity;
    this.near = Math.abs(z) < 30;
    if (this.phase === "parked" && this.near) {
      this.phase = "warning";
      this.direction = z > 0 ? -1 : 1;
    }
    if (this.animating) {
      this.clock += dt;
      const time = Math.min(this.time + dt, durations[this.phase]);
      const rear = rearAt(this.phase, time);
      // The driver gives way if the bicycle is already in the mouth of the bay.
      if (!(rear < this.rear && Math.abs(z) < truckShape.halfWidth + halfWheelbase &&
          x + halfBike >= rear && x - halfBike <= this.rear + truckShape.length)) {
        this.time = time;
        this.rear = rear;
        if (time >= durations[this.phase]) {
          this.phase = nextPhase[this.phase];
          this.time = 0;
        }
      }
      this.vehicle.pose(this.rear, this.phase, this.clock);
    }
    if (here && this.yielding && z*this.direction < -2.8 && Math.abs(z) < 23 &&
        Math.abs(z-this.lastZ) < .09*dt && x > truckShape.extended-halfBike) {
      this.stillTime += dt;
      if (this.stillTime > .35) this.waited = true;
    } else this.stillTime = 0;
    this.lastZ = z;
    if (!here) return;
    if (Math.abs(z) < 1 && this.rear < -.82 && x <= -width / 2 + 1.1) this.passedOutside = true;
    if (this.detour && z * this.detour.direction > 11.5) this.detour = null;
    if (!this.outcome && this.direction * z > 3.2 && this.direction * z < 20) {
      if (this.passedOutside) this.outcome = "路肩绕车";
      else if (this.waited && !this.yielding) this.outcome = "停车等货车";
    }
  }
  chooseWait(cursor, pos, speed) {
    if (!this.yielding || !deliverySite.sameEdge(cursor)) return;
    const distance = -deliverySite.roadZ(pos)*this.direction;
    this.stopDistance = Math.max(stopLine, distance - speed*speed/(2*3.7));
    this.detour = null;
  }
  chooseShoulder(cursor, pos, target) {
    if (!this.animating || !deliverySite.sameEdge(cursor) || !deliverySite.sameEdge(target)) return false;
    const z = deliverySite.roadZ(pos), distance = z * this.direction;
    const targetT = target[0] === a ? target[2] : 1 - target[2];
    const targetDistance = (targetT - tAt(0)) * frame.length / (to-from) * this.direction;
    // A rider can still select the road behind them to turn back instead of bypassing.
    if (Math.abs(targetDistance) > 32 || targetDistance < distance - .9 || distance > -2.65 || distance < -32) return false;
    this.detour = { direction: this.direction, start: Math.max(-15, distance) };
    return true;
  }
  affects(cursor, pos) {
    if (!this.detour || !deliverySite.sameEdge(cursor)) return false;
    const z = deliverySite.roadZ(pos) * this.detour.direction;
    return z >= this.detour.start - .15 && z <= 11.5;
  }
  offset(cursor, p) {
    if (!this.affects(cursor, p)) return;
    const z = deliverySite.roadZ(p) * this.detour.direction;
    const blend = smooth((z - this.detour.start) / (-2.55 - this.detour.start)) * (1 - smooth((z - 3.2) / 7.9));
    const shift = (shoulderX - deliverySite.roadX(p)) * blend;
    p.x += deliverySite.dz * shift;
    p.z -= deliverySite.dx * shift;
  }
  limits(cursor, p, ahead) {
    if (!this.animating || !deliverySite.sameEdge(cursor)) return null;
    const z = deliverySite.roadZ(p), next = deliverySite.roadZ(ahead);
    if (Math.abs(z) > 33 || Math.abs(next) >= Math.abs(z) || this.detour ||
        deliverySite.roadX(p) < truckShape.extended - halfBike || !this.yielding) return null;
    const room = Math.max(0, Math.abs(z) - this.stopDistance);
    if (room < .08) this.waited = true;
    return { speed: Math.sqrt(2 * 3.7 * room), room };
  }
  // Sweep the complete bike footprint against the moving body, including during an about-turn.
  travelFraction(cursor, p, q) {
    if (!this.animating || !deliverySite.sameEdge(cursor)) return 1;
    const x = deliverySite.roadX(p), z = deliverySite.roadZ(p);
    let entry = 0, exit = 1;
    for (const [start, end, min, max] of [
      [x, deliverySite.roadX(q), this.rear-halfBike, this.rear+truckShape.length+halfBike],
      [z, deliverySite.roadZ(q), -truckShape.halfWidth-halfWheelbase, truckShape.halfWidth+halfWheelbase],
    ]) {
      const delta = end - start;
      if (Math.abs(delta) < 1e-6) {
        if (start <= min || start >= max) return 1;
      } else {
        const lo = (min-start)/delta, hi = (max-start)/delta;
        entry = Math.max(entry, Math.min(lo,hi));
        exit = Math.min(exit, Math.max(lo,hi));
      }
    }
    return exit > entry ? Math.max(0, entry - .001) : 1;
  }
  get message() {
    if (!this.near || !this.animating) return "";
    if (this.detour) return "沿灰色硬路肩绕行";
    return this.yielding ? "工地工程车倒车 · 稍候放行，或点白线外的灰色路肩" : "工程车已让出骑行带";
  }
  dispose() { this.vehicle.pose(truckShape.parked, "parked", 0); }
}
