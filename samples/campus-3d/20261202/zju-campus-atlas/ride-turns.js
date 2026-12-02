// The graph cursor remains the authority for routing and encounters. Only the contact
// line, steering and advisable riding speed are rounded on the available pavement.
import { Vector3 } from "three";
import { ridePavementHeight } from "./commute-lanes.js";
import { roadProfile } from "./road-surface.js";

const clamp01 = (n) => Math.max(0, Math.min(1, n));
const ramp = (t) => t * t * (3 - 2 * t);
const spacing = 0.5;
const braking = 2.8; // m/s²
const lateralAcceleration = 2.7; // m/s²

export function createRideTurns(network, legs, surface) {
  const spans = [];
  let length = 0;
  for (const [index, [a, b, from, to]] of legs.entries()) {
    const edge = network.links[a].get(b);
    const metres = Math.abs(to - from) * edge.length;
    if (metres < 1e-8) continue;
    const start = network.position([a, b, from]),
      end = network.position([a, b, to]);
    const dx = (end[0] - start[0]) / metres,
      dz = (end[1] - start[1]) / metres;
    const profile = roadProfile(edge.kind, edge.bridge, edge.site);
    const mid = surface([a, b, (from + to) / 2]);
    const side =
      (mid.z - (end[1] + start[1]) / 2) * dx -
      (mid.x - (end[0] + start[0]) / 2) * dz;
    spans.push({
      a,
      b,
      from,
      to,
      index,
      edge,
      profile,
      start,
      dx,
      dz,
      side,
      metres,
      at: length,
      end: length + metres,
    });
    length += metres;
  }
  if (!spans.length) {
    const cursor = legs.length ? legs[0].slice(0, 3) : null;
    return {
      length: 0,
      speedLimit: () => Infinity,
      sample: () => ({
        cursor,
        legIndex: 0,
        position: cursor ? surface(cursor) : new Vector3(),
        heading: 0,
        curvature: 0,
      }),
    };
  }

  const turnsBack = [];
  const corners = [];
  for (let i = 1; i < spans.length; i++) {
    const prev = spans[i - 1],
      next = spans[i];
    const dot = prev.dx * next.dx + prev.dz * next.dz;
    if (dot < 0.87) corners.push(next.at);
    if (dot > 0.96) {
      // At a shallow bend the two edges of the rendered ribbon meet at a miter.
      prev.exitMiter = next.entryMiter = Math.sqrt(
        Math.max(0, (1 - dot) / (1 + dot)),
      );
    }
    if (
      dot > 0.96 &&
      !prev.edge.bridge &&
      !next.edge.bridge &&
      prev.side * next.side > 0 &&
      Math.abs(prev.side - next.side) < 0.7
    ) {
      // A survey split on one straight street tapers its paint, but doesn't
      // require a bicycle to weave into the middle and back every few metres.
      prev.exitSide = next.entrySide = (prev.side + next.side) / 2;
    }
    if (dot < -0.92) {
      const sign = Math.sign(prev.dz * next.dx - prev.dx * next.dz) || 1;
      const radius = Math.min(6.5, prev.metres, next.metres);
      turnsBack.push({
        at: next.at,
        radius,
        x: prev.dz * sign,
        z: -prev.dx * sign,
      });
    }
  }
  function spanAt(s) {
    let lo = 0,
      hi = spans.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >>> 1;
      if (s >= spans[m].end) lo = m + 1;
      else hi = m;
    }
    return lo;
  }
  function cursorAt(span, d) {
    return [
      span.a,
      span.b,
      span.from + (span.to - span.from) * clamp01(d / span.metres),
    ];
  }
  const count = Math.max(
    turnsBack.length ? 32 : 1,
    Math.ceil(length / spacing),
  );
  const step = length / count;
  const reference = [];
  const local = [];
  for (let i = 0; i <= count; i++) {
    const s = i * step,
      j = spanAt(s),
      span = spans[j];
    const d = s - span.at;
    const p = surface(cursorAt(span, d));
    const x = span.start[0] + d * span.dx,
      z = span.start[1] + d * span.dz;
    const originalSide = (p.z - z) * span.dx - (p.x - x) * span.dz;
    let side = originalSide;
    const reach = Math.min(4, span.metres / 2);
    if (span.entrySide !== undefined && d < reach)
      side += (span.entrySide - side) * ramp(1 - d / reach);
    if (span.exitSide !== undefined && span.metres - d < reach)
      side += (span.exitSide - side) * ramp(1 - (span.metres - d) / reach);
    // On the inside of a sharp junction the shoulder runs out of turning room.
    // Briefly use the open apron, then rejoin the painted shoulder on the exit.
    for (const corner of corners)
      if (Math.abs(corner - s) < 15)
        side *= ramp(clamp01((Math.abs(corner - s) - 2) / 13));
    // Changing destination halfway through a bend still preserves the requested
    // first and last wheel positions; blending out the adjustment avoids a snap.
    const farFromEnds = ramp(clamp01(Math.min(s, length - s) / 4));
    side = originalSide + (side - originalSide) * farFromEnds;
    reference.push({ x: x - side * span.dz, z: z + side * span.dx });
    local.push(j);
  }
  function withinPavement(x, z, j) {
    for (
      let n = Math.max(0, j - 1);
      n <= Math.min(spans.length - 1, j + 1);
      n++
    ) {
      const span = spans[n],
        px = x - span.start[0],
        pz = z - span.start[1];
      const along = px * span.dx + pz * span.dz;
      if (
        along >= -1e-5 - ((span.entryMiter || 0) * span.profile.width) / 2 &&
        along <=
          span.metres +
            1e-5 +
            ((span.exitMiter || 0) * span.profile.width) / 2 &&
        Math.abs(pz * span.dx - px * span.dz) <= span.profile.width / 2 - 0.17
      )
        return true;
    }
    return false;
  }

  // A symmetric, finite kernel rounds closely spaced bends together. Reflection
  // about either endpoint preserves partial-edge destinations exactly.
  const kernel = [];
  const sigma = Math.min(4.35, length / 8);
  const extent = Math.min(count, Math.floor((3 * sigma) / step));
  for (let k = 1; k <= extent; k++)
    kernel.push(Math.exp(-0.5 * ((k * step) / sigma) ** 2));
  const sum = 1 + 2 * kernel.reduce((a, b) => a + b, 0);
  const knots = reference.map((p, i) => {
    if (i === 0 || i === count) return { ...p };
    let x = p.x,
      z = p.z;
    for (let k = 1; k <= extent; k++) {
      const left = i - k,
        right = i + k,
        w = kernel[k - 1];
      const a = reference[Math.abs(left)];
      const b = reference[right > count ? 2 * count - right : right];
      x +=
        w *
        ((left < 0 ? 2 * reference[0].x - a.x : a.x) +
          (right > count ? 2 * reference[count].x - b.x : b.x));
      z +=
        w *
        ((left < 0 ? 2 * reference[0].z - a.z : a.z) +
          (right > count ? 2 * reference[count].z - b.z : b.z));
    }
    x /= sum;
    z /= sum;
    for (const back of turnsBack) {
      const u = (i * step - back.at) / back.radius;
      if (Math.abs(u) >= 1) continue;
      // Offset the two sides of a hairpin so its tangent never collapses into a stationary pivot.
      const offset =
        Math.min(0.85, back.radius * 0.35) * 3 * u * (1 - u * u) ** 3;
      x += back.x * offset;
      z += back.z * offset;
    }
    if (!withinPavement(x, z, local[i])) {
      let lo = 0,
        hi = 1;
      for (let n = 0; n < 12; n++) {
        const m = (lo + hi) / 2;
        if (withinPavement(p.x + (x - p.x) * m, p.z + (z - p.z) * m, local[i]))
          lo = m;
        else hi = m;
      }
      x = p.x + (x - p.x) * lo;
      z = p.z + (z - p.z) * lo;
    }
    return { x, z };
  });
  // Cubic Hermite between the stations supplies a common tangent on both sides.
  for (let i = 0; i <= count; i++) {
    const l = Math.max(0, i - 1),
      r = Math.min(count, i + 1);
    knots[i].vx = (knots[r].x - knots[l].x) / (r - l);
    knots[i].vz = (knots[r].z - knots[l].z) / (r - l);
  }
  const speeds = new Float64Array(count + 1);
  for (let i = count; i >= 0; i--) {
    const l = knots[Math.max(0, i - 1)],
      r = knots[Math.min(count, i + 1)],
      p = knots[i];
    const angle = Math.atan2(
      l.vz * r.vx - l.vx * r.vz,
      l.vz * r.vz + l.vx * r.vx,
    );
    p.curvature =
      angle /
      Math.max(
        0.01,
        Math.hypot(p.x - l.x, p.z - l.z) + Math.hypot(r.x - p.x, r.z - p.z),
      );
    const cap = Math.min(
      16,
      Math.sqrt(lateralAcceleration / Math.max(0.0001, Math.abs(p.curvature))),
    );
    speeds[i] =
      i === count
        ? cap
        : Math.min(cap, Math.sqrt(speeds[i + 1] ** 2 + 2 * braking * step));
  }
  function station(s) {
    return Math.max(0, Math.min(length, s));
  }
  function speedLimit(distance) {
    const f = station(distance) / step,
      i = Math.min(count - 1, Math.floor(f));
    const value = speeds[i] + (speeds[i + 1] - speeds[i]) * (f - i);
    return value >= 15.999 ? Infinity : value;
  }
  function sample(distance) {
    const s = station(distance),
      f = s / step,
      i = Math.min(count - 1, Math.floor(f)),
      t = f - i;
    const a = knots[i],
      b = knots[i + 1],
      h = ramp(t),
      left = t * (1 - t) ** 2,
      right = t * t * (t - 1);
    const x = a.x + (b.x - a.x) * h + a.vx * left + b.vx * right;
    const z = a.z + (b.z - a.z) * h + a.vz * left + b.vz * right;
    const dh = 6 * t * (1 - t),
      dl = (1 - t) * (1 - 3 * t),
      dr = t * (3 * t - 2);
    const vx = (b.x - a.x) * dh + a.vx * dl + b.vx * dr,
      vz = (b.z - a.z) * dh + a.vz * dl + b.vz * dr;
    const span = spans[spanAt(s)],
      cursor = cursorAt(span, s - span.at);
    // Sample both the longitudinal grade and the actual lateral wearing surface.
    const along = (x - span.start[0]) * span.dx + (z - span.start[1]) * span.dz;
    const groundCursor = cursorAt(span, along);
    const y = ridePavementHeight(span.a, span.b, groundCursor[2], x, z, span.profile) + .002;
    return {
      position: new Vector3(x, y, z),
      heading: Math.atan2(-vx, -vz),
      curvature: a.curvature + (b.curvature - a.curvature) * t,
      cursor,
      legIndex: span.index,
    };
  }
  return { length, sample, speedLimit };
}

// A destination behind the rider needs space for a turn before progress along its
// graph route can start. Try both sides of the road, including a turn off the
// shoulder and a curved return to it. All distances here are wheel travel.
export function createRideReversal(
  network,
  cursor,
  surface,
  position,
  oldHeading,
  newHeading,
) {
  const change = Math.atan2(
    Math.sin(newHeading - oldHeading),
    Math.cos(newHeading - oldHeading),
  );
  if (Math.abs(change) < (Math.PI * 2) / 3) return null;
  // The caller may reuse its input vector when attaching the next route.
  const origin = position.clone();
  const [a, b] = cursor;
  const forward = new Vector3(-Math.sin(oldHeading), 0, -Math.cos(oldHeading));
  const left = new Vector3(-forward.z, 0, forward.x);
  const exit = new Vector3(-Math.sin(newHeading), 0, -Math.cos(newHeading));
  const exitLeft = new Vector3(-exit.z, 0, exit.x);
  const adjacent = new Set([
    network.links[a].get(b),
    ...network.links[a].values(),
    ...network.links[b].values(),
  ]);
  const roads = [...adjacent].map((edge) => {
    const [x, z] = network.nodes[edge.a],
      [u, v] = network.nodes[edge.b];
    return {
      edge,
      x,
      z,
      dx: (u - x) / edge.length,
      dz: (v - z) / edge.length,
      profile: roadProfile(edge.kind, edge.bridge, edge.site),
    };
  });
  function pavement(x, z) {
    for (const road of roads) {
      const { edge, profile, dx, dz } = road;
      const offsetX = x - road.x,
        offsetZ = z - road.z;
      const along = offsetX * dx + offsetZ * dz;
      if (along < -0.001 || along > edge.length + 0.001) continue;
      if (Math.abs(offsetZ * dx - offsetX * dz) <= profile.width / 2 - 0.16)
        return { road, t: clamp01(along / edge.length) };
    }
    return null;
  }

  // Three tangent circular arcs can reverse both the wheels and the frame at
  // the original contact point. Unequal entry and exit radii put the middle
  // circle farther inside the pavement when starting at the shoulder.
  function curvedTurn(r1, rm, r3, side, branch) {
    const c1 = origin.clone().addScaledVector(left, side * r1);
    const c3 = origin.clone().addScaledVector(exitLeft, side * r3);
    const axis = c3.clone().sub(c1),
      gap = axis.length();
    if (gap < 1e-6) return null;
    axis.divideScalar(gap);
    const normal = new Vector3(-axis.z, 0, axis.x);
    const d1 = r1 + rm,
      d3 = r3 + rm;
    if (gap > d1 + d3 || gap < Math.abs(d1 - d3)) return null;
    const along = (gap * gap + d1 * d1 - d3 * d3) / (2 * gap);
    const rmHeight = Math.sqrt(Math.max(0, d1 * d1 - along * along));
    const cm = c1
      .clone()
      .addScaledVector(axis, along)
      .addScaledVector(normal, branch * rmHeight);
    const firstTouch = c1.clone().lerp(cm, r1 / d1),
      lastTouch = c3.clone().lerp(cm, r3 / d3);
    function arc(center, radius, sign, from, to) {
      const angle = (p) => Math.atan2(p.z - center.z, p.x - center.x);
      const start = angle(from);
      const sweep = (sign * (angle(to) - start) + Math.PI * 2) % (Math.PI * 2);
      return { center, radius, sign, start, length: sweep * radius };
    }
    const arcs = [
      arc(c1, r1, side, origin, firstTouch),
      arc(cm, rm, -side, firstTouch, lastTouch),
      arc(c3, r3, side, lastTouch, origin),
    ];
    const length = arcs.reduce((total, a) => total + a.length, 0);
    if (length > 9.5) return null;
    function geometry(metres) {
      let local = Math.max(0, Math.min(length, metres)),
        a = arcs[0];
      for (const part of arcs) {
        a = part;
        if (part === arcs[2] || local <= part.length) break;
        local -= part.length;
      }
      const angle = a.start + (local * a.sign) / a.radius;
      const x = Math.cos(angle),
        z = Math.sin(angle);
      return {
        position: new Vector3(
          a.center.x + a.radius * x,
          origin.y,
          a.center.z + a.radius * z,
        ),
        heading: Math.atan2(a.sign * z, -a.sign * x),
        curvature: -a.sign / a.radius,
      };
    }
    return { length, geometry };
  }
  for (const radius of [1.15, 0.95, 0.75]) {
    const candidates = [];
    for (const [r1, r3] of [
      [1, 1],
      [0.75, 2.8],
      [2.8, 0.75],
      [0.62, 4.4],
      [4.4, 0.62],
    ]) {
      for (const side of [-1, 1]) {
        for (const branch of [-1, 1]) {
          const turn = curvedTurn(
            radius * r1,
            radius,
            radius * r3,
            side,
            branch,
          );
          if (turn) candidates.push(turn);
        }
      }
    }
    candidates.sort((a, b) => a.length - b.length);
    for (const { length, geometry } of candidates) {
      // Validate both wheel contact points as well as the frame over the whole
      // manoeuvre. The neighbouring connected road may receive a wheel at a junction.
      const checks = Math.ceil(length / 0.12);
      let fits = true;
      for (let i = 0; i <= checks && fits; i++) {
        const { position: p, heading } = geometry((length * i) / checks);
        fits = [-0.55, 0, 0.55].every((w) =>
          pavement(p.x - w * Math.sin(heading), p.z - w * Math.cos(heading)),
        );
      }
      if (!fits) continue;
      function sample(metres) {
        const pose = geometry(metres);
        if (metres <= 0 || metres >= length) {
          pose.position.copy(origin);
          return pose;
        }
        const hit = pavement(pose.position.x, pose.position.z);
        if (hit) {
          const { edge, profile } = hit.road;
          pose.position.y = ridePavementHeight(edge.a, edge.b, hit.t, pose.position.x, pose.position.z, profile) + .002;
        }
        return pose;
      }
      return { length, sample, pivot: false };
    }
  }
  // A dead end or a narrow bridge can lack forward clearance. Turn at walking
  // pace on the spot and keep both the contact point and the graph cursor fixed.
  const length = 1.25 * Math.abs(change);
  return {
    length,
    pivot: true,
    sample: (metres) => {
      const t = clamp01(metres / length);
      return {
        position: origin.clone(),
        heading: oldHeading + change * ramp(t),
        curvature: (change * 6 * t * (1 - t)) / length,
      };
    },
  };
}
