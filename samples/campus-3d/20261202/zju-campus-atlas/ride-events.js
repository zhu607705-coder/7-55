import { DeliveryCrossing } from "./delivery-crossing.js";
import { RideSound } from "./ride-sound.js";
import { RideFxBudget } from "./ride-fx-budget.js";
import route from "./details/commute-route.json";
import { createRideProp, rollerEntry, rollerHeightAt } from "./ride-encounter-art.js";

// These are temporary lunch-hour encounters on the existing road, measured from the library.
const stops = [
  [32, "rollers"],
  [72, "leaves"],
  [153, "crossing"],
  [331, "leaves"],
  [477, "rollers"],
  [639, "crossing"],
  [832, "leaves"],
  [949, "rollers"],
  [1033, "crossing"],
];
const instructions = {
  rollers: "减速带 · 按住车身或黄条，过带后松手",
  crossing: "有人过街 · 点车铃提醒，或慢行让路",
  leaves: "一堆银杏叶 · 点鹈鹕喉囊吹开",
};
const outcomes = {
  rollers: ["稳稳越过，顺势蹬一脚", "颠了一下，重新起速"],
  crossing: ["同学招了招手，让出车道", "收住车，等同学先过"],
  leaves: ["叶子分开了，顺风滑行", "车轮碾过叶堆，滑行减速"],
};

const segmentKey = (a, b) => Math.min(a, b) + ":" + Math.max(a, b);
const segments = route.legs.map(([a, b, from, to], i) => ({
  a,
  b,
  from,
  to,
  start: route.points[i].metres,
  end: route.points[i + 1].metres,
}));
const byEdge = new Map(segments.map((s) => [segmentKey(s.a, s.b), s]));
// Horizontal extents in the same local frame used to draw the rubber ridges and leaf pile.
const rollerInside = across => across >= -.49 && across <= 2.21;
const standRange = 18, standBuffer = .100;
const offsetAcross = (e, p) => (p.x - e.pos.x) * Math.cos(e.yaw) - (p.z - e.pos.z) * Math.sin(e.yaw);

function stationOnRoute([a, b, t]) {
  const s = byEdge.get(segmentKey(a, b));
  if (!s) return null;
  const fraction = ((a === s.a ? t : 1 - t) - s.from) / (s.to - s.from);
  if (fraction < 0 || fraction > 1) return null;
  return s.start + (s.end - s.start) * fraction;
}

export class RideEvents {
  constructor(parent, surface, actor, delivery) {
    this.truck = new DeliveryCrossing(delivery);
    this.actor = actor;
    this.parent = parent;
    this.held = false;
    this.presses = new Map();
    this.sound = new RideSound();
    this.quality = new RideFxBudget();
    this.streak = 0;
    this.lastStation = null;
    this.current = null;
    this.speedTime = 0;
    this.props = new Map();
    this.passages = new Map();
    this.liftAt = this.liftAt.bind(this);
    this.encounters = stops.map(([station, kind], index) => {
      const s = segments.find((s) => s.end >= station);
      const t =
        s.from + ((s.to - s.from) * (station - s.start)) / (s.end - s.start);
      const pos = surface([s.a, s.b, t]);
      const forward = surface([
        s.a,
        s.b,
        t + Math.sign(s.to - s.from) * 0.0001,
      ]).sub(pos);
      return {
        index,
        kind,
        station,
        pos,
        yaw: Math.atan2(forward.x, forward.z),
        distance: Infinity,
        status: "upcoming",
        age: 0,
        passed: false,
      };
    });
  }
  select(next) {
    if (next === this.current) return;
    if (this.current) this.current.root.visible = false;
    this.hold(false);
    this.current = next;
    if (!next) return;
    const prop = this.prop(next.kind);
    Object.assign(next, { root: prop.root, targets: prop.targets });
    prop.root.position.copy(next.pos);
    prop.root.rotation.y = next.yaw;
    prop.root.visible = true;
    prop.root.updateMatrixWorld(true);
  }
  prop(kind) {
    let prop = this.props.get(kind);
    if (!prop) {
      prop = createRideProp(kind);
      prop.root.visible = false;
      this.props.set(kind, prop);
      this.parent.add(prop.root);
    }
    return prop;
  }
  warm(compile) {
    const jobs = ["脑海中的自行车", "鹈鹕骑手"].map(name => () => this.actor.figure.getObjectByName(name));
    if (this.lastStation !== null)
      for (const kind of ["leaves", "crossing"]) jobs.push(() => this.prop(kind).root);
    const idle = !!window.requestIdleCallback;
    const run = () => {
      compile(jobs.shift()());
      if (jobs.length) schedule();
    };
    const schedule = () => {
      this.warmJob = idle ? requestIdleCallback(run, {timeout: 160}) : requestAnimationFrame(run);
    };
    this.cancelWarm = () => idle ? cancelIdleCallback(this.warmJob) : cancelAnimationFrame(this.warmJob);
    schedule();
  }
  update(cursor, dt, position) {
    this.truck.update(cursor, dt, position);
    this.speedTime = Math.max(0, this.speedTime - dt);
    const station = stationOnRoute(cursor);
    const previous = this.lastStation;
    if (station === null) this.streak = 0;
    const lastPosition = this.lastPosition;
    this.lastStation = station;
    this.lastPosition = position;
    let nearest = null;
    for (const e of this.encounters) {
      e.distance = station === null ? Infinity : Math.abs(station - e.station);
      if (e.distance > 46) {
        e.status = "upcoming";
        e.passed = false;
        e.touched = false;
        e.tyres = undefined;
        e.seatedContact = false;
        e.age = 0;
      } else if (!nearest || e.distance < nearest.distance) nearest = e;
    }
    this.select(nearest);
    const e = this.current;
    if (!e) return;
    const readyRange =
      e.kind === "crossing" ? 23 : e.kind === "rollers" ? standRange : 14;
    if (e.status === "upcoming" || e.status === "ready")
      e.status = e.distance <= readyRange ? "ready" : "upcoming";
    if (this.presses.size && e.kind === "rollers") {
      const before = previous === null ? Infinity : Math.abs(previous - e.station);
      const entryTime = before > standRange && before > e.distance
        ? dt * (before - standRange) / (before - e.distance) : 0;
      for (const [source, left] of this.presses) {
        if (left === Infinity) continue;
        if (e.status === "ready" && entryTime <= left) this.hold(true, source);
        else if (left <= dt) this.presses.delete(source);
        else this.presses.set(source, left - dt);
      }
    }
    const moving =
      previous !== null &&
      previous !== station &&
      Math.abs(previous - station) < 7;
    // The last rubber strip and the rear tyre must both clear the hazard.
    const finish =
      e.station +
      (e.kind === "rollers" ? 1.48 * Math.sign(station - previous) : 0);
    const crossed = moving && (previous - finish) * (station - finish) <= 0;
    if (moving && position && e.kind !== "crossing" && !e.passed) {
      // Sample the part of this step nearest the obstacle. A long frame may
      // cross the whole pile, and a shoulder rider can pass beside all three strips.
      const t = Math.max(0, Math.min(1, (e.station - previous) / (station - previous)));
      const distance = Math.abs(previous + t * (station - previous) - e.station);
      if (distance <= (e.kind === "rollers" ? .9 : .67)) {
        const start = offsetAcross(e, lastPosition ?? position);
        const across = start + (offsetAcross(e, position) - start) * t;
        e.touched ||= e.kind === "rollers" ? rollerInside(across) : Math.abs(across) <= 1.03;
      }
    }
    if (
      moving &&
      e.kind === "crossing" &&
      e.status === "ready" &&
      e.distance <= 4.3 &&
      e.distance < Math.abs(previous - e.station)
    )
      this.resolve(false);
    if (!e.passed && crossed) {
      e.passed = true;
      if (e.status === "ready") {
        if (position && e.kind !== "crossing" && !e.touched) {
          e.status = "bypassed";
          e.age = 0;
          this.streak = 0;
        } else if (e.kind === "rollers" && this.held && !e.seatedContact) {
          this.resolve(true);
        } else {
          this.resolve(false);
        }
      }
      this.passages.set(e.index, {
        kind: e.kind,
        success: e.status === "success",
        bypassed: e.status === "bypassed",
      });
    }
    if (e.passed || e.status === "success" || e.status === "miss") e.age += dt;
    this.props
      .get(e.kind)
      .update(
        dt,
        Math.max(0, 1 - e.distance / readyRange),
        e.status === "success" || e.status === "miss" ? e.status : "idle",
        e.age,
        this.quality.tier,
        this.streak,
      );
  }
  resolve(success) {
    const e = this.current;
    e.status = success ? "success" : "miss";
    e.age = 0;
    this.streak = success ? this.streak + 1 : 0;
    if (e.kind === "crossing" && success) return;
    this.speedTime = success ? 2.6 : 1.8;
    this.speedLimit = success
      ? e.kind === "leaves"
        ? 11.4
        : 10.2
      : e.kind === "rollers"
        ? 2.8
        : e.kind === "leaves"
          ? 4.3
          : 0;
  }
  get canPrepareStand() {
    const e = this.current;
    return e?.kind === "rollers" && (e.status === "ready" ||
      (e.status === "upcoming" && e.distance <= standRange + 1.3));
  }
  hold(on, source, sinceFrame = 0) {
    if (on) {
      if (!this.canPrepareStand) return false;
      if (this.current.status === "ready") this.presses.set(source, Infinity);
      else if (!this.presses.has(source)) this.presses.set(source, standBuffer + sinceFrame);
    } else if (source === undefined) this.presses.clear();
    else if (!this.presses.delete(source)) return false;
    const standing = [...this.presses.values()].includes(Infinity);
    if (standing !== this.held) {
      this.held = standing;
      this.actor.setStanding(standing);
    }
    return true;
  }
  act(action) {
    if (action !== "bell" && action !== "gust") return false;
    const e = this.current;
    const matches = e?.status === "ready" &&
      ((e.kind === "crossing" && action === "bell") ||
        (e.kind === "leaves" && action === "gust"));
    const phrase = matches ? this.streak + 1 : 0;
    if (!this.actor.react(action, phrase)) return false;
    if (matches) this.resolve(true);
    this.sound.action(action, phrase);
    return true;
  }
  hit(ray, limit = Infinity) {
    const e = this.current;
    if (e?.status !== "ready" && !this.canPrepareStand) return false;
    e.root.updateWorldMatrix(true, true);
    const hit = ray.intersectObjects(e.targets, false)[0];
    return !!hit && hit.distance <= limit + 0.12;
  }
  liftAt(x, z) {
    const e = this.current;
    if (e?.kind !== "rollers" || e.distance > 3) return 0;
    const dx = x - e.pos.x,
      dz = z - e.pos.z;
    const sin = Math.sin(e.yaw),
      cos = Math.cos(e.yaw);
    const across = dx * cos - dz * sin;
    return rollerInside(across)
      ? rollerHeightAt(dx * sin + dz * cos)
      : 0;
  }
  readTyres() {
    const e = this.current;
    if (e?.kind !== "rollers" || e.distance > 5) return;
    if (!e.tyres) e.tyres = [{}, {}];
    const sin = Math.sin(e.yaw), cos = Math.cos(e.yaw);
    this.contact ??= e.pos.clone();
    for (let axle = 0; axle < 2; axle++) {
      const tyre = e.tyres[axle];
      if (tyre.struck) continue;
      const p = this.actor.tyreContact(axle, this.contact);
      const z = (p.x - e.pos.x)*sin + (p.z - e.pos.z)*cos;
      const x = offsetAcross(e, p);
      const face = z >= tyre.z ? rollerEntry : -rollerEntry;
      const t = (face - tyre.z) / (z - tyre.z);
      if (t >= 0 && t <= 1 && rollerInside(tyre.x + (x - tyre.x)*t)) {
        tyre.struck = true;
        if (!this.held) e.seatedContact = true;
        this.actor.tyreImpact(axle, this.held);
        this.sound.tyre(axle, this.held);
      }
      tyre.z = z;
      tyre.x = x;
    }
  }
  speed(cruise) {
    if (this.speedTime > 0) return this.speedLimit;
    const e = this.current;
    if (e?.status !== "ready") return cruise;
    // Ease down within sight of the zebra crossing. A bell gives pedestrians time to step aside.
    if (e.kind === "crossing") return Math.min(cruise, 2 + e.distance * 0.36);
    if (e.kind === "rollers") return Math.min(cruise, 4.6 + e.distance * 0.24);
    return cruise;
  }
  get message() {
    if (this.truck.message) return this.truck.message;
    const e = this.current;
    if (!e) return "";
    if (e.status === "bypassed" && e.age < 2.4) return e.kind === "rollers" ? "绕过减速带" : "绕过落叶";
    if (e.status === "ready") {
      if (e.kind === "rollers" && this.held) return "已经离座 · 保持到后轮过带";
      return instructions[e.kind];
    }
    return e.age < 2.4 && (e.status === "miss" || e.status === "success")
      ? outcomes[e.kind][e.status === "success" ? 0 : 1]
      : "";
  }
  get rideNote() {
    const counts = new Map();
    for (const { kind, success, bypassed } of this.passages.values()) {
      let label;
      if (bypassed) label = "绕行";
      else if (kind === "crossing") label = success ? "响铃" : "停车礼让";
      else if (success) label = kind === "rollers" ? "离座过带" : "吹开落叶";
      if (label) counts.set(label, (counts.get(label) || 0) + 1);
    }
    if (this.truck.outcome) counts.set(this.truck.outcome, 1);
    return [...counts].map(([label, count]) => label + count + "次").join("、");
  }
  dispose() {
    this.cancelWarm?.();
    this.sound.dispose();
    this.truck.dispose();
    this.hold(false);
    for (const prop of this.props.values()) {
      prop.root.removeFromParent();
      prop.dispose();
    }
    this.props.clear();
    this.current = null;
  }
}
