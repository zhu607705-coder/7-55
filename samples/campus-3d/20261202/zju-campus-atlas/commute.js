// Road dressing and traversal use exactly the same edge IDs and surveyed positions.
import * as T from "three";
import { walkways } from "./facility-walkways.js";
import route from "./details/commute-route.json";
import { createRideNetwork } from "./ride-network.js";
import { gradeBreaks, roadHeight, roadProfile } from "./road-surface.js";
import { edgeFrame, ridingPoint } from "./commute-lanes.js";
import { insideAvenue } from "./avenue-junctions.js";
import { buildDeliveryBay } from "./delivery-bay.js";
import { deliverySite, yardBounds } from "./delivery-crossing.js";
import { yangmingSpan } from "./yangming-bridge.js";
import { addBridgeEdges } from "./commute-bridges.js";
import { createRideVignettes } from "./ride-vignettes.js";
import {
  architectureKit,
  lamp,
  bench,
  streetscape,
  ginkgo,
} from "../extreme-60/src/art.js";
import { bike, person } from "../extreme-60/src/models.js";
import { riderContact } from "../extreme-60/src/riderContact.js";
import { createFever } from "../extreme-60/src/fever.js";

const { network: ridingNetwork, anchor: cycleAnchor } = createRideNetwork(walkways);
export { ridingNetwork, cycleAnchor };
export const rideStart = route.start,
  rideEnd = route.end;
export function remainingCommute([a,b,t]) {
  for (const [i,leg] of route.legs.entries()) {
    const [u,v,from,to] = leg;
    if ((a !== u || b !== v) && (a !== v || b !== u)) continue;
    const along = a === u ? t : 1 - t;
    if (along < Math.min(from,to) || along > Math.max(from,to)) continue;
    return [[u,v,along,to], ...route.legs.slice(i + 1)];
  }
}
export function cycleSurface(cursor) {
  const [a, b] = cursor;
  const edge = ridingNetwork.links[a].get(b);
  const profile = roadProfile(edge.kind, edge.bridge, edge.site);
  return new T.Vector3(...ridingPoint(edge, cursor, profile));
}
export function cyclingActor(world, studentSex, mounted = false) {
  const figure = new T.Group(),
    cycle = bike("#b94e3c", { hero: true }),
    rider = person("#b95a45", { hero: true, sex: studentSex });
  cycle.userData.supportSide = 1;
  figure.name = "鹈鹕骑行 · 紫金港";
  figure.rotation.order = "YXZ"; // Pitch around the axle after heading the bike down the street.
  figure.add(cycle, rider);
  const fever = createFever(figure, rider, undefined, { freeRide: true, mounted });
  const placeHandsAndFeet = riderContact(rider, cycle);
  const pelican = figure.getObjectByName("鹈鹕骑手");
  // Use the existing bell mount so the dome, thumb lever and hit area steer with the fork.
  const mount = new T.Group();
  mount.position.set(-0.215, 1.145, 0.107);
  cycle.userData.parts.bar.add(mount);
  const brass = new T.MeshStandardMaterial({ color: 0xe8b44e, roughness: 0.42 });
  const bell = new T.Mesh(new T.SphereGeometry(0.081, 16, 8), brass);
  bell.name = "车把铃";
  bell.scale.y = 0.7;
  bell.position.y = 0.028;
  mount.add(bell);
  const lever = new T.Mesh(new T.BoxGeometry(0.08, 0.024, 0.028), new T.MeshBasicMaterial({color: 0x35494c}));
  lever.position.set(-0.064, 0.014, 0.046);
  mount.add(lever);
  const waves = new T.Group();
  waves.name = "铃响的弧线";
  mount.add(waves);
  const waveMaterial = new T.MeshBasicMaterial({
    color: 0xffe1a1, side: T.DoubleSide, transparent: true, depthWrite: false,
  });
  for (const r of [0.27, 0.42]) {
    const arc = new T.Mesh(new T.RingGeometry(r, r + 0.018, 20, 1, Math.PI * 0.1, Math.PI * 0.8), waveMaterial);
    arc.position.y = 0.09;
    waves.add(arc);
  }
  waves.visible = false;
  const bellTarget = new T.Mesh(new T.SphereGeometry(0.19, 12, 8), new T.MeshBasicMaterial({ visible: false }));
  mount.add(bellTarget);
  const handholds = [cycle.userData.parts.frame, cycle.userData.parts.seat];
  function controlAt(ray, mapDistance = Infinity) {
    figure.updateWorldMatrix(true, true);
    const bellHit = ray.intersectObject(bellTarget, false)[0];
    if (bellHit && bellHit.distance < mapDistance) return "bell";
    if (fever.pick(ray, mapDistance)) return "gust";
    const body = rider.visible ? rider : pelican;
    const bodyHit = body.visible && ray.intersectObject(body, true)
      .find(hit => hit.object.material.visible && hit.distance < mapDistance);
    const frameHit = ray.intersectObjects(handholds, false)[0];
    return bodyHit || (frameHit && frameHit.distance < mapDistance) ? "stand" : null;
  }
  const tyres = ["前轮","后轮"].map(name=>cycle.getObjectByName(name));
  const [frontAxle,rearAxle] = tyres.map(wheel=>cycle.worldToLocal(wheel.getWorldPosition(new T.Vector3())));
  const tyreAxis = new T.Vector3();
  const wheelbase = rearAxle.z - frontAxle.z;
  const radius = frontAxle.y; // Both tyres meet the rig's local y=0 plane.
  // A round tyre first touches a casting on its leading arc, before the axle is over it.
  const tread = [];
  for (let degrees = -48; degrees <= 48; degrees += 2) {
    const angle = degrees * Math.PI / 180;
    tread.push([radius * Math.sin(angle), radius * (1 - Math.cos(angle))]);
  }
  let roadLift = 0;
  const shadow = world.followContactShadow(figure, () => roadLift);
  function fitRoad(basePos, sampleLift) {
    roadLift = 0;
    figure.rotation.x = 0;
    figure.position.y = basePos.y;
    // A turned front tyre leans less than the frame. Its projected rolling
    // radius is slightly larger than the rear tyre's on a banked bike.
    const bank = figure.rotation.z;
    const frontNormalY = Math.sin(bank) * Math.cos(cycle.userData.steeringAngle);
    const frontRise = radius * (Math.sqrt(1 - frontNormalY * frontNormalY) - Math.cos(bank));
    if (!sampleLift && frontRise < 0.00001) {
      return;
    }
    const sin = Math.sin(figure.rotation.y), cos = Math.cos(figure.rotation.y);
    function wheelLift(z) {
      let lift = 0;
      if (!sampleLift) return lift;
      for (const [tangent, clearance] of tread) {
        const s = z + tangent;
        lift = Math.max(lift, sampleLift(basePos.x + sin * s, basePos.z + cos * s) - clearance);
      }
      return lift;
    }
    let front = wheelLift(frontAxle.z) + frontRise, rear = wheelLift(rearAxle.z);
    if (front > 0 || rear > 0) {
      // Pitch moves the axles a few centimetres horizontally. Sample those positions
      // again before fitting a rigid frame through the two supported hub heights.
      for (let i = 0; sampleLift && i < 3; i++) {
        const estimate = Math.asin(T.MathUtils.clamp((front - rear) / wheelbase, -1, 1));
        const shift = radius * Math.sin(estimate), scale = Math.cos(estimate);
        front = wheelLift(frontAxle.z * scale + shift) + frontRise;
        rear = wheelLift(rearAxle.z * scale + shift);
      }
      const pitch = Math.asin(T.MathUtils.clamp((front - rear) / wheelbase, -1, 1));
      roadLift = front + frontAxle.z * Math.sin(pitch) + radius * (1 - Math.cos(pitch));
      figure.rotation.x = pitch;
    }
    figure.position.y = basePos.y + roadLift;
  }
  let held = false, standTime = 0, stand = 0, bellTime = 0, bellAccent = 0, blastTime = 0;
  let idleTime = 0, footDown = 0, balancePhase = 0, climbLoad = 0;
  const impacts = [{age: 1, span: .16, strength: 0}, {age: 1, span: .21, strength: 0}];
  let plantingFoot = false;
  let gazeYaw = 0, gazePitch = 0, gazeSettling = false;
  function react(action, phrase = 0) {
    switch (action) {
      case "stand": standTime = 1.4; break;
      case "bell":
        bellTime = 0.56;
        bellAccent = Math.max(0, Math.min(3, phrase - 1));
        break;
      case "gust":
        if (!fever.fire()) return false;
        blastTime = 1.55; // Continue the air refill while parked.
        break;
      default: return false;
    }
    return true;
  }
  return {
    figure, controlAt, react, fitRoad,
    tyreImpact(axle, standing) {
      const hit = impacts[axle];
      hit.age = 0;
      // Elbows give on the front knock, hips compress on the deeper rear knock.
      hit.strength = (axle ? 1 : -.63) * (standing ? .30 : 1);
    },
    // Only the bird's neck follows the passing scene; steering and the camera
    // still follow the road, even when the two birds fly away from each other.
    watchScenery(point, dt) {
      let yaw = 0, pitch = 0;
      if (point) {
        const dx = point.x - figure.position.x, dz = point.z - figure.position.z;
        const s = Math.sin(figure.rotation.y), c = Math.cos(figure.rotation.y);
        const distance = Math.hypot(dx,dz), ahead = -s*dx-c*dz;
        const interest = (1-T.MathUtils.smoothstep(distance,14,24)) *
          T.MathUtils.smoothstep(ahead / Math.max(.01,distance),-.38,.12);
        yaw = interest * T.MathUtils.clamp(Math.atan2(s*dz-c*dx,ahead),-.78,.78);
        pitch = interest * T.MathUtils.clamp(Math.atan2(point.y-figure.position.y-1.66,distance),-.19,.23);
      }
      gazeYaw = T.MathUtils.damp(gazeYaw,yaw,5,dt);
      gazePitch = T.MathUtils.damp(gazePitch,pitch,5,dt);
      gazeSettling = Math.abs(gazeYaw-yaw)+Math.abs(gazePitch-pitch) > .002;
    },
    tyreContact(index,target) {
      const wheel=tyres[index];
      wheel.updateWorldMatrix(true,false);
      target.setFromMatrixPosition(wheel.matrixWorld);
      // Project down into the rolling plane. Steer and bank move the contact to the side of the hub.
      tyreAxis.setFromMatrixColumn(wheel.matrixWorld,0).normalize();
      const drop=radius / Math.sqrt(Math.max(.01,1-tyreAxis.y*tyreAxis.y));
      target.addScaledVector(tyreAxis,drop*tyreAxis.y);
      target.y-=drop;
      return target;
    },
    setStanding(pressed) { held = pressed; },
    get movingEffects() {
      return blastTime > 0 || bellTime > 0 || impacts.some(h => h.age < h.span) || standTime > 0 ||
        Math.abs(Number(held) - stand) > 0.001 || fever.transitioning ||
        Math.abs(figure.rotation.z) > 0.001 || Math.abs(cycle.userData.steeringAngle) > 0.001 ||
        (plantingFoot ? footDown < .999 : footDown > .001) || gazeSettling;
    },
    get form() {
      return fever.form;
    },
    blow(ray) {
      return fever.pick(ray) && react("gust");
    },
    animate(phase, dt = 0, speed = 0, curvature = 0, grade = 0) {
      // The bike faces local -Z. Positive yaw and roll both carry it into a left turn.
      const forkTarget = speed > 0.05
        ? T.MathUtils.clamp(Math.atan(wheelbase * curvature), -0.52, 0.52)
        : 0;
      const steer = T.MathUtils.damp(cycle.userData.steeringAngle, forkTarget, 14, dt);
      cycle.userData.motion(speed, dt, steer, held);
      const pedalPhase = cycle.userData.pedalPhase;
      standTime = Math.max(0, standTime - dt);
      const lifted = held || standTime > 0;
      stand = T.MathUtils.damp(stand, Number(lifted), lifted ? 10 : 7, dt);
      let jolt = 0;
      for (const hit of impacts) {
        if (hit.age >= hit.span) continue;
        hit.age += dt;
        const t = Math.min(1, hit.age / hit.span);
        jolt += hit.strength * Math.sin(Math.PI * t) * (1 - t*t);
      }
      bellTime = Math.max(0, bellTime - dt);
      const chime = 1 - bellTime / 0.56;
      const wobble = (1 - chime) * Math.sin(chime * Math.PI * 7);
      bell.rotation.z = wobble * 0.3;
      lever.rotation.y = wobble * 0.45;
      waves.visible = bellTime > 0;
      if (waves.visible) {
        waves.scale.setScalar(0.6 + (1.45 + .19 * bellAccent) * chime);
        waveMaterial.opacity = 1 - chime;
        waves.lookAt(world.camera.position);
      }
      // Balance centrifugal acceleration around the two tyre patches. Cadence is
      // visible on straights but should not shake the bike sideways at the apex.
      const uphill = T.MathUtils.clamp(Number(grade) || 0, 0, 0.16);
      climbLoad = T.MathUtils.damp(climbLoad, T.MathUtils.clamp(uphill * 8.5, 0, 1), 5, dt);
      const stopped = speed < 0.18 && !held && standTime <= 0;
      plantingFoot = stopped;
      idleTime = stopped ? Math.min(1.8, idleTime + dt) : Math.max(0, idleTime - dt * 4);
      const footTarget = stopped && idleTime > 0.22
        ? T.MathUtils.smoothstep(idleTime, 0.22, 0.72)
        : 0;
      footDown = T.MathUtils.damp(footDown, footTarget, stopped ? 5.5 : 10, dt);
      if (stopped) balancePhase += dt * 3.4;
      const balance = stopped ? Math.sin(balancePhase) * 0.014 * (1 - footDown) : 0;
      const effort = Math.min(1, speed / 5 + climbLoad * 0.28);
      const lean = T.MathUtils.clamp(Math.atan2(speed * speed * curvature, 9.81), -0.44, 0.44);
      const pedalRock = effort * (1 - T.MathUtils.smoothstep(Math.abs(lean), 0.03, 0.24));
      const bank = lean + Math.sin(pedalPhase) * 0.021 * pedalRock + balance;
      figure.rotation.z = T.MathUtils.damp(figure.rotation.z, bank, 8, dt);
      fever.update(dt, { mode: "ride", speed, pedalPhase, steer, stand, jolt, gazeYaw, gazePitch, footDown });
      if (rider.visible) {
        rider.userData.pose("ride", pedalPhase, { lean: figure.rotation.z, stand, fatigue: climbLoad });
        const {base, torso, head} = rider.userData;
        base.position.x += Math.sin(pedalPhase) * 0.026 * pedalRock;
        base.position.z -= stand * 0.145;
        base.position.y -= jolt * 0.075;
        // Lead the outside shoulder toward the turning grip before solving the
        // arms. A square upright torso cannot reach the far grip at full lock.
        torso.rotation.y = steer;
        torso.rotation.x -= 0.13 + Math.abs(steer) * 0.58 + stand * 0.32 + climbLoad * 0.12 - jolt * 0.17;
        torso.rotation.z += balance * 1.7;
        head.rotation.x = -torso.rotation.x * 0.7 - jolt * 0.16;
        head.rotation.y = steer * 0.18;
        placeHandsAndFeet(true, stand, balance, jolt, footDown, climbLoad);
      }
      blastTime = Math.max(0, blastTime - dt);
    },
    dispose() {
      shadow.dispose();
      fever.dispose();
      mount.removeFromParent();
      mount.traverse(part => part.geometry?.dispose());
      for (const material of [brass, lever.material, waveMaterial, bellTarget.material]) material.dispose();
      cycle.userData.dispose();
      rider.userData.dispose();
    },
  };
}

export function buildCommuteDetail() {
  const group = new T.Group();
  group.name = "主图书馆至东区食堂 · 骑行层";
  const kit = architectureKit(),
    builder = kit.block(group);
  const vignettes = createRideVignettes(group,kit);
  const delivery = buildDeliveryBay(kit);
  group.add(delivery.group);
  const cones = [],
    leaves = [];
  // Bridge edges belong to the deck, including streets outside the delivery trip.
  // FLC and the divided avenue already model complete parapets in their own cross-sections.
  for (const edge of ridingNetwork.edges) {
    if (!edge.bridge || yangmingSpan(edge.a,edge.b) || ["flc-west-road","flc-east-bridge","qiushi-avenue"].includes(edge.site)) continue;
    const p = edgeFrame(edge.a,edge.b);
    const profile = roadProfile(edge.kind,true,edge.site);
    addBridgeEdges(builder,p,p.length,profile.width/2,profile.height);
  }
  let i = 0;
  for (const [a, b, from, to] of route.legs) {
    const edge = ridingNetwork.links[a].get(b),
      p = edgeFrame(a, b, from, to),
      { length } = p,
      profile = roadProfile(edge.kind, edge.bridge, edge.site),
      half = profile.width / 2, y = profile.height;
    if (edge.bridge) continue;
    if (length < 7) continue;
    const yaw = Math.atan2(p.dx, p.dz);
    const surfaceAt = s => roadHeight(a, b, from + s / length * (to - from), profile);
    const inCrossing = s => insideAvenue(a, b, from + s / length * (to - from));
    const slopeChanges = gradeBreaks(a, b)
      .map(t => (t - from) * length / (to - from))
      .sort((a, b) => a - b);
    // Local s runs along the verified edge, side points to its bike shoulder.
    function frame(s, side) {
      return [p.x + p.dx * s - p.dz * side, p.z + p.dz * s + p.dx * side];
    }
    function box(c, s, side, w, h, len, dy, heading = 0, rx = 0) {
      if (inCrossing(s)) return;
      const [x, z] = frame(s, side);
      builder.box(c, x, surfaceAt(s) + dy, z, w, h, len, rx, yaw + heading, 0);
    }
    function curb(color, start, end, side, w, h, lift) {
      const stations = [start, ...slopeChanges.filter(s => s > start && s < end), end];
      for (let j = 1; j < stations.length; j++) {
        const lo = stations[j - 1], hi = stations[j], mid = (lo + hi) / 2;
        if (inCrossing(mid)) continue;
        const [x, z] = frame(mid, side), rise = surfaceAt(hi) - surfaceAt(lo);
        const angles = new T.Euler(-Math.atan2(rise, hi - lo), yaw, 0, "YXZ").reorder("XYZ");
        builder.box(color, x, surfaceAt(mid) + lift, z, w, h, Math.hypot(hi - lo, rise),
          angles.x, angles.y, angles.z);
      }
    }
    const fixtures = new T.Group();
    fixtures.position.set(p.x, 0, p.z);
    fixtures.rotation.y = yaw;
    const alongRoad = kit.block(fixtures);
    const gateStation = deliverySite.sameEdge([a,b]) ? deliverySite.along : Infinity;
    const atYard = (s, radius) => s+radius>=gateStation+yardBounds.start && s-radius<=gateStation+yardBounds.end;
    for (let s = 8; s < length - 5; s += 18) {
      if (inCrossing(s) || inCrossing(s + 2.8)) continue;
      if (!atYard(s,2)) ginkgo(
        alongRoad,
        half + 2.7,
        s,
        0.8 + 0.12 * Math.abs(Math.sin(s * 0.3)),
        a + s,
        s % 3 !== 0,
      );
      if (!atYard(s+4.8,5.2))
        streetscape(alongRoad, half + 1.36, s + 2.8, Math.floor(s / 18), 1, true);
    }
    for (let s = 5; s < length - 3; s += 5) {
      const len = Math.min(4.97, length - 2 - s);
      if (len < 0.1) continue;
      curb("#aaaca6", s, s + len, half + 0.15, 0.28, 0.12, 0.044);
      for (const [lo,hi] of [[s,Math.min(s+len,gateStation-2.18)], [Math.max(s,gateStation+2.18),s+len]]) {
        if (hi>lo) curb("#c7c5b4", lo, hi, -half - 0.13, 0.25, 0.11, 0.033);
      }
      if (s < 8) {
        box("#d4b582", s - 0.6, half + 0.1, 0.37, 0.1, 1.4, 0.016, 0, -0.065);
      }
    }
    if (length > 30) {
      const [x, z] = frame(length * 0.53, -half * 0.43);
      builder.part("tube", "#69746e", x, y + 0.037, z, 0.58, 0.026, 0.58);
      for (let n = -1; n <= 1; n++)
        box(
          "#a7b1a3",
          length * 0.53 + n * 0.1,
          -half * 0.43,
          0.31,
          0.017,
          0.026,
          0.056,
        );
      for (let s = 12; s < length - 3; s += 31) {
        if (inCrossing(s) || inCrossing(s + 2)) continue;
        const atLoadingBay = Math.abs(s - gateStation + 6) < 2;
        lamp(alongRoad, -half - 0.92, atLoadingBay ? s - 10 : s, -1);
        if (i % 3 === 1) bench(alongRoad, half + 0.85, s + 2, 1);
        i++;
      }
    }
    if (length > 45 && !Number.isFinite(gateStation)) {
      const s = length * 0.71,
        [x, z] = frame(s, -half * 0.54);
      builder.part(
        "crown",
        "#686f69",
        x,
        y + 0.02,
        z,
        0.91,
        0.033,
        1.22,
        0,
        yaw,
        0,
      );
      builder.part(
        "crown",
        "#a6b8b3",
        x + 0.04,
        y + 0.042,
        z,
        0.69,
        0.014,
        0.86,
        0,
        yaw,
        0,
      );
      for (let n = 0; n < 3; n++)
        box(
          "#5d6661",
          s + 0.46 + n * 0.085,
          -half * 0.54 + 0.13 + n * 0.083,
          0.028,
          0.017,
          0.195,
          0.039,
          (n % 2 ? 1 : -1) * 0.53,
        );
      for (let n = 0; n < 3; n++)
        box(
          "#e2ac58",
          s - 1.3 + n * 0.21,
          -half + 0.3,
          0.43,
          0.013,
          0.07,
          0.031,
          0.21,
        );
    }
    if (length > 45) {
      const s = length * .71;
      const [lx, ly, lz] = ridingPoint(edge, [a, b, from + ((to - from) * s * .51) / length], profile);
      const ridingSide = (lz - p.z) * p.dx - (lx - p.x) * p.dz;
      const [cx, cz] = frame(
        s - 1.1,
        cones.length % 2 ? ridingSide + 0.35 : -half + 0.19,
      );
      cones.push({ x: cx, y: surfaceAt(s - 1.1) + 0.012, z: cz });
      leaves.push({ x: lx, y: ly + 0.035, z: lz });
    }
    alongRoad.bake();
    if (fixtures.children.length) group.add(fixtures);
  }
  const start = route.points[0],
    p2 = route.points[1],
    d = Math.hypot(p2.x - start.x, p2.z - start.z),
    dx = (p2.x - start.x) / d,
    dz = (p2.z - start.z) / d;
  const shedX = start.x + dz * 4.1 + dx * 6,
    shedZ = start.z - dx * 4.1 + dz * 6;
  const yaw = Math.atan2(dx, dz);
  function bay(x, y, z, w, h, l, c) {
    builder.box(
      c,
      shedX + dz * x + dx * z,
      y,
      shedZ - dx * x + dz * z,
      w,
      h,
      l,
      0,
      yaw,
      0,
    );
  }
  for (const zz of [-2.16, 0, 2.16]) {
    bay(-0.84, 1.5, zz, 0.092, 2.53, 0.09, "#536e66");
    bay(0.88, 1.5, zz, 0.088, 2.53, 0.09, "#536e66");
    bay(0, 2.74, zz, 2.17, 0.1, 0.09, "#536e66");
  }
  bay(0, 2.83, 0, 2.24, 0.1, 4.74, "#748d7c");
  for (let z = -2; z <= 2; z += 0.61) {
    bay(-0.55, 0.52, z, 0.074, 0.52, 0.075, "#687e78");
    bay(-0.28, 0.765, z, 0.61, 0.071, 0.071, "#758780");
    bay(0, 0.52, z, 0.074, 0.52, 0.075, "#687e78");
  }
  // Only the existing pedestrian connector is marked, keeping the nearby 176 m bicycle detour available.
  const [a, b] = route.shortcut.nodes;
  const foot = edgeFrame(a, b);
  for (let t = 1.35; t < foot.length - 1; t += 0.9) {
    const side = Math.sin(t * 3) * 0.17;
    const x = foot.x + t * foot.dx - foot.dz * side,
      z = foot.z + t * foot.dz + foot.dx * side;
    builder.part(
      "round",
      "#e5b44b",
      x,
      0.278,
      z,
      0.16,
      0.015,
      0.29,
      0,
      Math.atan2(foot.dx, foot.dz),
      0,
    );
  }
  builder.bake();
  const parked = bike("#b94e3c"),
    bikes = [];
  // Parked wheels stay editable in the campus GLB, including their six spokes.
  const spokes = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const x = Math.cos(angle),
      y = Math.sin(angle);
    const a = [-y * 0.004, x * 0.004, 0],
      b = [y * 0.004, -x * 0.004, 0];
    const c = [x * 0.282 + b[0], y * 0.282 + b[1], 0];
    const d = [x * 0.282 + a[0], y * 0.282 + a[1], 0];
    spokes.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const spokeGeometry = new T.BufferGeometry();
  spokeGeometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(spokes, 3),
  );
  const spokePaint = new T.MeshBasicMaterial({
    color: 0x49636b,
    side: T.DoubleSide,
  });
  parked.traverse((part) => {
    if (part.geometry?.type !== "PlaneGeometry" || !part.material?.map) return;
    part.geometry.dispose();
    part.geometry = spokeGeometry;
    part.material = spokePaint;
    part.name = "停车架自行车辐条";
  });
  for (const zz of [-1.25, 0.05, 1.35]) {
    const copy = bikes.length ? parked.clone() : parked;
    copy.position.set(shedX + dx * zz, 0.22, shedZ + dz * zz);
    copy.rotation.y = yaw + Math.PI / 2;
    copy.rotation.z = 0.065;
    group.add(copy);
    bikes.push(copy);
  }
  const pickables = [];
  for (const item of bikes)
    item.traverse((o) => {
      if (o.isMesh) {
        o.userData.id = "campus-hire-bicycle";
        pickables.push(o);
      }
    });

  // These are separate movable objects on top of the atlas ground, never painted into its source map.
  const coneGeo = new T.ConeGeometry(0.17, 0.47, 9),
    baseGeo = new T.BoxGeometry(0.37, 0.046, 0.37);
  const shell = new T.MeshLambertMaterial({ color: "#c56a3e" }),
    matBase = new T.MeshLambertMaterial({ color: "#4e5750" });
  const leafGeo = new T.IcosahedronGeometry(1, 0),
    leafMat = new T.MeshLambertMaterial({ color: "#c9a76c" });
  for (const prop of cones) {
    const object = new T.Group();
    object.position.set(prop.x, prop.y, prop.z);
    const b = new T.Mesh(baseGeo, matBase),
      c = new T.Mesh(coneGeo, shell);
    b.position.y = 0.025;
    c.position.y = 0.27;
    object.add(b, c);
    group.add(object);
    prop.object = object;
  }
  for (const prop of leaves) {
    const object = new T.Group();
    object.position.set(prop.x, prop.y, prop.z);
    for (let j = 0; j < 5; j++) {
      const leaf = new T.Mesh(leafGeo, leafMat);
      leaf.scale.set(0.083, 0.012, 0.16);
      leaf.position.set(Math.sin(j * 3) * 0.14, 0, Math.cos(j * 2) * 0.2);
      leaf.rotation.y = j;
      object.add(leaf);
    }
    group.add(object);
    prop.object = object;
  }
  const props = [...cones, ...leaves];
  // Street furniture belongs to the atlas lighting pass. Only the moving cycle casts onto its local receiver.
  group.traverse((part) => {
    part.castShadow = false;
    part.receiveShadow = false;
  });
  return {
    group,
    pickables: pickables.concat(delivery.pickables),
    delivery,
    vignettes,
    start: rideStart,
    animate(actor, dt, riderMoving, fxTier = 0) {
      const pos=actor.figure.position;
      let moving = delivery.puddle.update(actor,dt,riderMoving,fxTier);
      if (vignettes.update(actor,dt,riderMoving)) moving = true;
      for (const prop of props) {
        const dist = Math.hypot(prop.x - pos.x, prop.z - pos.z);
        if (dist < 0.98 && !prop.touched) {
          prop.age = 0;
          prop.touched = true;
        }
        if (dist > 2.2) prop.touched = false;
        if (prop.age === undefined) continue;
        prop.age += dt;
        const f = Math.min(1, prop.age / 0.7);
        prop.object.rotation.x = Math.sin(Math.PI * f) * 0.83;
        prop.object.position.y = prop.y + Math.sin(Math.PI * f) * 0.31;
        if (f === 1) prop.age = undefined;
        else moving = true;
      }
      return moving;
    },
    reset() {
      vignettes.reset();
      delivery.puddle.reset();
      for (const p of props) {
        p.touched = false;
        p.age = undefined;
        p.object.rotation.x = 0;
        p.object.position.y = p.y;
      }
    },
    dispose() {
      vignettes.dispose();
      delivery.dispose();
      parked.userData.dispose();
      group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
      });
      kit.dispose();
      [coneGeo, baseGeo, leafGeo, shell, matBase, leafMat].forEach((r) =>
        r.dispose(),
      );
    },
  };
}
