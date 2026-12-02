// Place walking contacts in world space so a planted shoe stays on the floor
// when a route curves or the actor faces a new direction.
import * as T from "three";
import { rollWalkingSole } from "./studentMotion.js";

const tau = Math.PI * 2;
const support = .58;
const clamp = T.MathUtils.clamp;
const ease = x => x * x * (3 - 2 * x);

export function groundWalk(actor) {
  const data = actor.userData;
  const nominal = data.sex === "female" ? 1.21 : 1.28;
  const home = new T.Vector3(), goal = new T.Vector3(), forward = new T.Vector3();
  const previousRoot = new T.Vector3(), root = new T.Vector3();
  const orientation = new T.Quaternion(), angles = new T.Euler(0, 0, 0, "YXZ");
  const feet = data.limbs.map(limb => ({
    s: limb.s, limb, at: new T.Vector3(), world: new T.Vector3(),
    footprint: new T.Vector3(), release: new T.Vector3(), settleFrom: new T.Vector3(),
    inSwing: false, releasePhase: 0, pitch: 0, yaw: 0, footHeading: 0,
  }));
  let phase = .29, strength = 0, stride = nominal, moving = false, initialized = false;
  let resting = .32, firstToClose = -1, heading = 0;

  function reset() {
    initialized = false; moving = false; resting = .32; strength = 0; phase = .29;
    data.pose("idle", 0);
  }
  function step(distance, dt) {
    if (!(dt > 0)) { if (!initialized) data.pose("idle", 0); return; }
    actor.updateWorldMatrix(true, false);
    actor.getWorldQuaternion(orientation);
    heading = angles.setFromQuaternion(orientation, "YXZ").y;
    actor.getWorldPosition(root);
    if (initialized) forward.subVectors(root, previousRoot).setY(0);
    if (!initialized || forward.lengthSq() < 1e-10) {
      forward.set(0, 0, -1).applyQuaternion(orientation).setY(0);
    }
    forward.normalize();
    previousRoot.copy(root);
    const travelled = Math.max(0, distance || 0);
    if (travelled > Math.max(.8, dt * 3.3)) { reset(); return; }
    const active = travelled > .000015;
    if (!initialized) {
      for (const foot of feet) {
        actor.localToWorld(foot.world.copy(foot.limb.footHome));
        foot.footprint.copy(foot.world);
        foot.inSwing = false; foot.footHeading = heading;
      }
      initialized = true;
    }
    if (!active && !moving && resting >= .32) return;
    if (active) {
      const speed = travelled / dt;
      // Slow servers shorten their step on the two bends of the carrying route.
      const preferredStride = nominal * clamp(Math.sqrt(speed / 1.55), .44, 1.02);
      stride = moving ? T.MathUtils.lerp(stride, preferredStride, 1-Math.exp(-dt*9)) : preferredStride;
      if (!moving) {
        // Resume from the feet's actual places, including a reversal midway
        // through closing the previous step. Move the trailing foot first.
        const [a, b] = feet;
        const gap = goal.subVectors(a.world, b.world).dot(forward);
        const swinger = gap < 0 ? a : b;
        phase = Math.floor(phase) + .77 - (swinger.s > 0 ? .5 : 0);
      }
      phase += travelled / stride;
      strength += (clamp(speed / 1.22, .28, 1) - strength) * (1-Math.exp(-dt*13));
      // About a corner, a planted foot can already be far behind the new
      // direction of travel. Bring its toe-off forward while it remains fixed.
      let catchUp = 0;
      if (moving) {
        for (const foot of feet) {
          const f = (phase + (foot.s > 0 ? .5 : 0)) % 1;
          if (foot.inSwing || f < .13 || f > support) continue;
          actor.localToWorld(home.copy(foot.limb.footHome));
          const along = goal.subVectors(foot.footprint, home).dot(forward);
          const expected = stride * (support * .5 - f) + foot.limb.leg.offset.z * strength;
          catchUp = Math.max(catchUp, (expected - along - .025) / stride);
        }
        phase += Math.min(catchUp, dt * 1.8);
      }
      resting = 0;
    } else {
      if (moving) {
        let nextFoot = feet[0], greatestGap = -1;
        for (const foot of feet) {
          foot.settleFrom.copy(foot.world);
          const gap = foot.world.distanceTo(actor.localToWorld(home.copy(foot.limb.footHome)));
          if (gap > greatestGap) { nextFoot = foot; greatestGap = gap; }
        }
        firstToClose = (feet.find(foot => foot.inSwing) || nextFoot).s;
      }
      resting = Math.min(.32, resting + dt);
      strength *= Math.exp(-dt*15);
    }
    for (const foot of feet) {
      const limb = foot.limb;
      actor.localToWorld(home.copy(limb.footHome));
      const fraction = (phase + (foot.s > 0 ? .5 : 0)) % 1;
      if (active) {
        // footHome is the forefoot landmark, forward of the ankle at rest.
        const forefoot = -limb.leg.offset.z * strength;
        const sw = fraction >= support;
        if (sw) {
          if (!foot.inSwing || !moving) {
            foot.release.copy(foot.world);
            foot.releasePhase = fraction;
          }
          const u = clamp((fraction-foot.releasePhase)/Math.max(.025,1-foot.releasePhase),0,1);
          goal.copy(home).addScaledVector(forward, stride * (1-fraction + support*.5) - forefoot);
          foot.world.lerpVectors(foot.release, goal, ease(u));
          foot.world.y += Math.sin(Math.PI*u)**2 * .082 * stride/nominal;
          foot.pitch = strength * (-.62 + .81 * T.MathUtils.smoothstep(u, 0, .82));
          foot.footHeading += Math.atan2(Math.sin(heading-foot.footHeading),Math.cos(heading-foot.footHeading))*ease(u);
        } else {
          if (foot.inSwing) {
            // Reconstruct the landing inside this frame, removing the distance
            // travelled since contact even when a frame crosses the phase edge.
            foot.footprint.copy(home).addScaledVector(forward, stride*(support*.5-fraction) - forefoot);
            foot.footHeading = heading;
          } else if (!moving) {
            foot.footprint.copy(foot.world);
            foot.footprint.y = home.y;
          }
          foot.world.copy(foot.footprint);
          const load = T.MathUtils.smoothstep(fraction, 0, .12);
          const push = T.MathUtils.smoothstep(fraction, .36, support);
          foot.pitch = strength * (.19 * (1 - load) - .62 * push);
        }
        foot.inSwing = sw;
      } else {
        const first = foot.s === firstToClose;
        const begin = first ? 0 : .12, duration = first ? .16 : .20;
        const u = clamp((resting - begin) / duration, 0, 1);
        foot.world.lerpVectors(foot.settleFrom, home, ease(u));
        foot.world.y += Math.sin(Math.PI*u)**2 * Math.min(.045,foot.settleFrom.distanceTo(home)*.20);
        foot.pitch *= Math.exp(-dt*18);
        foot.footHeading += Math.atan2(Math.sin(heading-foot.footHeading),Math.cos(heading-foot.footHeading))*ease(u);
        foot.inSwing = false;
        foot.footprint.copy(foot.world);
      }
      actor.worldToLocal(foot.at.copy(foot.world));
      foot.yaw = Math.atan2(Math.sin(foot.footHeading-heading), Math.cos(foot.footHeading-heading));
      rollWalkingSole(foot.at, foot.pitch, limb);
    }
    moving = active;
    if (!active && resting >= .32) { reset(); return; }
    data.pose("walk", phase*tau, {stride, strength, footTargets:feet});
  }
  return { step, reset, get settling() { return moving || resting < .32; } };
}
