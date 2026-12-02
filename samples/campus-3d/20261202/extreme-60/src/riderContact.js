// Pedals and grips are rigid bicycle fixtures. Solve after the vehicle's final
// steering, pitch and bank so the student's hands and shoes ride those fixtures.
import * as T from "three";
import { gripPosition, pedalPosition } from "./models.js";

export function riderContact(avatar, bike) {
  const { base, torso, head, limbs, contact } = avatar.userData;
  const shorterFit = avatar.userData.sex === "female";
  const point = new T.Vector3(),
    pedal = new T.Vector3(),
    planted = new T.Vector3(),
    saddle = new T.Vector3();
  return function pose(
    riding,
    standing = false,
    oscillation = 0,
    impact = 0,
    footDown = 0,
    fatigue = 0,
  ) {
    if (!riding) return;
    const stand = Number(standing || 0);
    const plant = T.MathUtils.clamp(Number(footDown) || 0, 0, 1);
    const load = T.MathUtils.clamp(Number(fatigue) || 0, 0, 1);
    const supportSide = bike.userData.supportSide === 1 ? 1 : -1;
    const steer = bike.userData.steeringAngle || 0;
    // Set the pelvis by the actual saddle. A deep hip hinge brings the chest
    // toward the bars while little changes in seat height keep both knees soft.
    bike.userData.parts.seat.position.y = shorterFit ? -0.064 : -0.023;
    saddle.set(
      0,
      (shorterFit ? 1.046 : 1.089) + stand * 0.026 - plant * 0.25,
      0.182 - stand * 0.145 + plant * 0.04,
    );
    bike.localToWorld(saddle);
    avatar.worldToLocal(saddle);
    base.position.y = saddle.y;
    base.position.z = saddle.z;
    torso.rotation.x = -0.91 - 0.13 * stand - Math.abs(steer) * 0.57 - load * 0.12;
    torso.rotation.y = steer * 0.82;
    torso.rotation.z += oscillation * 0.055 * stand;
    head.rotation.x = -torso.rotation.x * 0.56;
    for (const l of limbs) {
      pedalPosition(l.s, bike.userData.pedalPhase, pedal);
      // The load goes through the ball of the foot; the shoe centre trails it.
      pedal.z += 0.044;
      const support = plant > 0.001 && l.s === supportSide;
      if (support) {
        // Keep one shoe beside the rear half of the frame while the other foot
        // remains on its pedal. Blending from the pedal target avoids a snap
        // when the rider comes to rest or starts moving again.
        planted.set(l.s * 0.26, 0.04, 0.30);
        point.lerpVectors(pedal, planted, plant);
      } else point.copy(pedal);
      bike.localToWorld(point);
      avatar.worldToLocal(point);
      const angle = bike.userData.pedalPhase + (l.s < 0 ? Math.PI : 0);
      contact(l.s, "foot", point, {
        pitch: support
          ? (0.11 * Math.sin(angle) - 0.18 * (1 - Math.cos(angle))) * (1 - plant) + 0.06 * plant
          : 0.11 * Math.sin(angle) - 0.18 * (1 - Math.cos(angle)),
      });
      gripPosition(l.s, steer, point);
      bike.localToWorld(point);
      avatar.worldToLocal(point);
      contact(l.s, "hand", point, {
        pitch: 0.24 + impact * 0.04,
        yaw: steer,
        roll: l.s * 0.72,
        support: true,
        grasp: 0.84,
      });
    }
  };
}
