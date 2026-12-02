import * as T from "three";

const tau = Math.PI * 2,
  { clamp } = T.MathUtils;
const smooth = (t) => t * t * (3 - 2 * t);
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

// Fit the support points to the visible outsole in the rig's bind pose.
// The two pairs of shoes have different heel profiles and sole thicknesses.
function shoeContacts(vertices, side, ankle, sole) {
  const heel = 0.19, push = -0.45;
  const ch = Math.cos(heel), sh = Math.sin(heel);
  const cp = Math.cos(push), sp = Math.sin(push);
  let floor = Infinity, atHeel = Infinity, atPush = Infinity;
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getX(i) * side < 0) continue;
    const y = vertices.getY(i), z = vertices.getZ(i);
    floor = Math.min(floor, y);
    atHeel = Math.min(atHeel, y * ch - z * sh);
    atPush = Math.min(atPush, y * cp - z * sp);
  }
  const soleZ = ankle.z + sole.z;
  sole.y = floor - ankle.y;
  return {
    heelZ: (floor * ch - atHeel) / sh - soleZ,
    ballZ: (floor * cp - atPush) / sp - soleZ,
  };
}

// Rotate the shoe about the heel on contact and the ball on departure.
// The supplied point describes the flat footprint. Its contact edge stays put.
export function rollWalkingSole(at, pitch, limb) {
  const pivot = pitch > 0 ? limb.heelZ : limb.ballZ;
  at.y += pivot * Math.sin(pitch);
  at.z += pivot * (1 - Math.cos(pitch));
}

// Targets are in actor space so they can also come from a moving handle, pedal or tray.
export function prepareStudent(actor) {
  const data = actor.userData,
    b = data.bones;
  const base = b.Hips,
    torso = b.Spine,
    head = b.Head;
  const restHips = base.position.clone();
  const rootQ = new T.Quaternion(),
    invQ = new T.Quaternion(),
    endQ = new T.Quaternion(),
    parentQ = new T.Quaternion();
  const axis = vec(),
    pole = vec(),
    joint = vec(),
    dir = vec(),
    targetWorld = vec(),
    target = vec(),
    temp = vec();
  const euler = new T.Euler(),
    limbs = [];
  function localRest(bone) {
    return actor.worldToLocal(bone.getWorldPosition(vec()));
  }
  function offset(key, side, fallback) {
    const offsets = data.contactOffsets;
    const v =
      offsets?.[key]?.[side] || offsets?.[side]?.[key] || offsets?.[key];
    if (v?.isVector3) return v.clone();
    if (Array.isArray(v) && typeof v[0] === "number") return vec(...v);
    return fallback;
  }
  for (const [prefix, s] of [
    ["Right", -1],
    ["Left", 1],
  ]) {
    const hip = b[prefix + "UpperLeg"],
      knee = b[prefix + "LowerLeg"],
      foot = b[prefix + "Foot"];
    const shoulder = b[prefix + "UpperArm"],
      elbow = b[prefix + "LowerArm"],
      hand = b[prefix + "Hand"];
    const footAt = localRest(foot),
      hipAt = localRest(hip),
      shoulderAt = localRest(shoulder);
    const sole = offset("sole", prefix, vec(0, -footAt.y, -0.053));
    const outsole = shoeContacts(actor.getObjectByName("Shoes").geometry.attributes.position, s, footAt, sole);
    const palm = offset("palm", prefix, vec(0.038 * s, -0.035, -0.006));
    const footHome = footAt.clone().add(sole);
    footHome.x = hipAt.x * 0.91;
    footHome.y = 0.004;
    const gaitTarget = vec();
    const wristAt = localRest(hand),
      indexAt = localRest(b[prefix + "Index1"]),
      pinkyAt = localRest(b[prefix + "Pinky1"]);
    const intoPalm = indexAt
      .clone()
      .sub(wristAt)
      .cross(pinkyAt.clone().sub(wristAt))
      .multiplyScalar(s)
      .normalize();
    const knuckles = [];
    for (const finger of ["Index", "Middle", "Ring", "Pinky", "Thumb"]) {
      const thumb = finger === "Thumb";
      const toward = thumb
        ? localRest(b[prefix + "Middle1"])
            .sub(indexAt)
            .normalize()
        : intoPalm;
      for (let j = 1; j <= 3; j++) {
        const jointBone = b[prefix + finger + j];
        const distal =
          b[prefix + finger + (j + 1)]?.position || jointBone.position;
        const axis = distal.clone().normalize().cross(toward).normalize();
        const flex = thumb
          ? [0.29, 0.42, 0.27][j - 1]
          : [0.92, 1.21, 0.68][j - 1];
        knuckles.push({ bone: jointBone, axis, flex });
      }
    }
    const leg = {
      upper: hip,
      lower: knee,
      end: foot,
      one: knee.position.clone().normalize(),
      two: foot.position.clone().normalize(),
      length: knee.position.length(),
      tail: foot.position.length(),
      offset: sole,
    };
    const arm = {
      upper: shoulder,
      lower: elbow,
      end: hand,
      one: elbow.position.clone().normalize(),
      two: hand.position.clone().normalize(),
      length: elbow.position.length(),
      tail: hand.position.length(),
      offset: palm,
    };
    limbs.push({
      s,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      hand,
      leg,
      arm,
      footHome,
      ...outsole,
      hipAt,
      shoulderAt,
      gaitTarget,
      knuckles,
    });
  }
  function contact(s, kind, at, o = {}) {
    const limb = limbs[s > 0 ? 1 : 0],
      hand = kind === "hand",
      chain = hand ? limb.arm : limb.leg;
    // The lower joint and its effector keep their actual bind lengths. The plane
    // pole is expressed in actor coordinates: knees flex toward the toes, while
    // elbows clear the rib cage on their own side.
    const { upper, lower, end, one, two, length, tail } = chain;
    actor.getWorldQuaternion(rootQ);
    endQ.setFromEuler(euler.set(o.pitch || 0, o.yaw || 0, o.roll || 0, "YXZ"));
    target.copy(at).sub(temp.copy(chain.offset).applyQuaternion(endQ));
    actor.localToWorld(targetWorld.copy(target));
    upper.parent.worldToLocal(targetWorld).sub(upper.position);
    const distance = targetWorld.length();
    axis.copy(targetWorld).multiplyScalar(1 / Math.max(1e-8, distance));
    upper.parent.getWorldQuaternion(parentQ);
    invQ.copy(parentQ).invert();
    if (hand && o.support) pole.set(s * 0.22, -0.84, 0.49);
    else if (hand) pole.set(s * 0.2, -0.5, 0.93);
    else pole.set(0, -0.06, -1);
    pole.applyQuaternion(rootQ).applyQuaternion(invQ);
    pole.addScaledVector(axis, -pole.dot(axis));
    if (pole.lengthSq() < 1e-8)
      pole.set(s, 0, 0).addScaledVector(axis, -s * axis.x);
    pole.normalize();
    const span = clamp(
      distance,
      Math.abs(length - tail) + 0.00001,
      length + tail - 0.00001,
    );
    const along = (length * length - tail * tail + span * span) / (2 * span);
    joint
      .copy(axis)
      .multiplyScalar(along)
      .addScaledVector(
        pole,
        Math.sqrt(Math.max(0, length * length - along * along)),
      );
    upper.quaternion.setFromUnitVectors(one, dir.copy(joint).normalize());
    lower.quaternion.setFromUnitVectors(
      two,
      dir
        .copy(axis)
        .multiplyScalar(span)
        .sub(joint)
        .normalize()
        .applyQuaternion(invQ.copy(upper.quaternion).invert()),
    );
    end.quaternion
      .copy(invQ.copy(lower.getWorldQuaternion(parentQ)).invert())
      .multiply(rootQ)
      .multiply(endQ);
    if (hand && o.grasp !== undefined) grasp(s, o.grasp);
    return Math.max(0, distance - span);
  }
  function grasp(s, amount) {
    for (const joint of limbs[s > 0 ? 1 : 0].knuckles)
      joint.bone.quaternion.setFromAxisAngle(
        joint.axis,
        joint.flex * clamp(amount, 0, 1),
      );
  }
  function plantFeet(width = 0) {
    for (const l of limbs) {
      target.copy(l.footHome);
      target.x += l.s * width;
      contact(l.s, "foot", target);
    }
  }
  function pose(mode = "idle", t = 0, p = {}) {
    const walking = mode === "walk",
      running = mode === "run",
      moving = walking || running,
      riding = mode === "ride";
    const duck = clamp(Number(p.duck) || 0, 0, 1),
      jump = clamp(Number(p.jump) || 0, 0, 1);
    const tired = clamp(Number(p.fatigue) || 0, 0, 1),
      stand = clamp(Number(p.stand) || 0, 0, 1);
    const stride = p.stride ?? (walking ? 1.36 : 2.25),
      duty = walking ? 0.62 : clamp(0.72 / stride, 0.21, 0.36);
    const strength = walking ? clamp(p.strength ?? 1, 0, 1) : Number(running);
    base.rotation.set(0, 0, 0);
    base.position.copy(restHips);
    if (riding) {
      base.position.set(0, 0.997 + 0.075 * stand, 0.18 - 0.12 * stand);
      torso.rotation.set(-0.59 - 0.15 * stand, 0, (p.lean || 0) * 0.08);
    } else {
      const lift = walking
        ? -Math.cos(2 * (t - 0.24)) * 0.019 * strength
        : running ? Math.cos(2 * t) * 0.029 : 0;
      base.position.y +=
        lift -
        (running ? 0.085 : 0.018 + 0.008 * strength) -
        0.16 * duck -
        0.06 * jump;
      base.position.x += walking ? -Math.sin(t - 0.32) * 0.021 * strength
        : running ? Math.sin(t) * 0.012 : 0;
      base.position.z += 0.045 * duck;
      base.rotation.y = walking ? -Math.cos(t - 0.12) * 0.072 * strength
        : running ? Math.sin(t) * 0.065 : 0;
      torso.rotation.set(
        -(running ? 0.105 : 0.02) - 0.46 * duck - 0.08 * tired,
        -base.rotation.y * 1.6,
        (p.lean || 0) * 0.11,
      );
    }
    b.Chest.rotation.set(0, walking ? -base.rotation.y * 0.28 : running ? -0.045 * Math.sin(t) : 0, 0);
    b.Neck.rotation.set(-torso.rotation.x * 0.24, 0, 0);
    head.rotation.set(-torso.rotation.x * 0.43, 0, 0);
    // Lower the pelvis by the amount needed for both fitted legs to reach
    // their actual soles. This preserves ground contact without stretching
    // the shorter rig or locking the leading knee at heel strike.
    let lowerBy = 0;
    for (const l of limbs) {
      const phase = (((t / tau + (l.s > 0 ? 0.5 : 0)) % 1) + 1) % 1;
      l.phase = phase;
      if (riding) continue;
      const swing = clamp((phase - duty) / (1 - duty), 0, 1);
      const footTravel = stride * duty;
      const stepEase = swing ** 3 * (10 + swing * (-15 + swing * 6));
      const z =
        phase < duty
          ? footTravel * (phase / duty - 0.5)
          : walking
            ? footTravel * 0.5 + stride * ((1 - duty) * swing - stepEase)
            : footTravel * (0.5 - smooth(swing));
      const height = running
        ? 0.19 + 0.021 * clamp((stride - 2.25) / 1.1, 0, 1)
        : 0.095;
      const rise =
        Math.sin(Math.PI * swing) ** 2 * height * (1.13 - 0.26 * swing);
      const at = l.gaitTarget.copy(l.footHome);
      if (moving) {
        at.z += z;
        // A footprint is measured at the forefoot. At heel strike the heel
        // leads, so leave the shoe's own length in the stride calculation.
        if (walking) at.z += -l.leg.offset.z;
        at.y += rise;
      }
      if (jump) {
        at.y += jump * (l.s > 0 ? 0.16 : 0.24);
        at.z += jump * (l.s > 0 ? -0.12 : 0.1);
      }
      l.footPitch = moving
        ? -Math.sin(Math.PI * 2 * swing) * (0.11 + Number(running) * 0.13)
        : 0;
      l.footYaw = 0;
      if (walking) {
        if (phase < duty) {
          const loading = smooth(clamp(phase / 0.12, 0, 1));
          const push = smooth(clamp((phase - 0.36) / (duty - 0.36), 0, 1));
          l.footPitch = 0.19 * (1 - loading) - 0.62 * push;
        } else {
          l.footPitch = -0.62 + 0.81 * smooth(clamp(swing / 0.82, 0, 1));
        }
        rollWalkingSole(at, l.footPitch, l);
      }
      const anchor = p.footTargets?.find((foot) => foot.s === l.s);
      if (anchor) {
        at.copy(anchor.at);
        l.footPitch = anchor.pitch ?? 0;
        l.footYaw = anchor.yaw ?? 0;
      }
      target
        .copy(at)
        .sub(temp.copy(l.leg.offset).applyEuler(euler.set(l.footPitch, l.footYaw, 0, "YXZ")));
      actor.worldToLocal(l.hip.getWorldPosition(temp)).sub(target);
      const reach = running ? 0.981 : walking ? 0.99 + strength * 0.007 : 0.99;
      const radius = (l.leg.length + l.leg.tail) * reach;
      const reachableY = Math.sqrt(
        Math.max(0, radius * radius - temp.x * temp.x - temp.z * temp.z),
      );
      lowerBy = Math.max(lowerBy, temp.y - reachableY);
    }
    base.position.y -= lowerBy;
    for (const l of limbs) {
      const phase = l.phase;
      if (!riding) contact(l.s, "foot", l.gaitTarget, { pitch: l.footPitch, yaw: l.footYaw });
      // Swing the hands opposite the ipsilateral foot; upper and lower arm
      // solve through the same anatomical elbow plane as riding and reaching.
      const swingArm = Math.cos(phase * tau - 0.28) * strength;
      target.set(
        l.shoulderAt.x + l.s * 0.012,
        l.shoulderAt.y -
          (running ? 0.34 : 0.5 + (walking ? 0.028 * strength : 0)) -
          duck * 0.17 -
          (moving ? swingArm * (running ? 0.079 : 0.016) : 0),
        moving
          ? (running ? -0.038 : -0.055) + (running ? 0.222 : 0.165) * swingArm
          : -0.055,
      );
      if (riding) target.set(l.s * 0.29, 1.13, -0.34);
      contact(l.s, "hand", target, {
        roll: l.s * (running ? -0.37 : -0.43),
        pitch: running ? 0.5 : 0.08,
        grasp: riding ? 0.76 : running ? 0.52 : 0.27,
      });
    }
    data.motionMode = mode;
  }
  Object.assign(data, {
    base,
    torso,
    head,
    limbs,
    contact,
    grasp,
    plantFeet,
    pose,
  });
  data.jacket = data.clothes?.Shirt;
  if (!data.jacket?.isMaterial)
    actor.traverse((o) => {
      if (o.isSkinnedMesh && !data.jacket?.isMaterial)
        data.jacket = Array.isArray(o.material) ? o.material[0] : o.material;
    });
  pose();
  return actor;
}
