// Local metres: +Z follows the road, X runs across it. These moving props
// belong to the live ride, beside the rider and its temporary route preview.
import * as T from "three";
import { person } from "../extreme-60/src/models.js";

const ease = (v, a, b) => T.MathUtils.smoothstep(v, a, b);
const clamp = T.MathUtils.clamp;

function hitBox(parent, targets, size, centre, name) {
  const mesh = new T.Mesh(new T.BoxGeometry(...size), new T.MeshBasicMaterial({ visible: false }));
  mesh.name = name;
  mesh.position.set(...centre);
  parent.add(mesh);
  targets.push(mesh);
}

// Collect small mouldings and inset colours in one draw call per rigid part.
function solid(parent, name, draw) {
  const positions = [],
    colors = [],
    tint = new T.Color();
  function triangle(color, a, b, c) {
    tint.set(color);
    for (const p of [a, b, c]) {
      positions.push(...p);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  function quad(color, a, b, c, d) {
    triangle(color, a, b, d);
    triangle(color, b, c, d);
  }
  draw(triangle, quad);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(
    geometry,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

const rollerCentres = [-0.69, 0, 0.69];
const rollerProfile = [
  [-0.2, 0.008],
  [-0.145, 0.052],
  [-0.066, 0.074],
  [0.066, 0.074],
  [0.145, 0.052],
  [0.2, 0.008],
];
export const rollerEntry = rollerCentres[0] + rollerProfile[0][0];

// Height above pavement along the bike's wheel track, in encounter-local metres.
export function rollerHeightAt(localZ) {
  for (const centre of rollerCentres) {
    const z = localZ - centre;
    if (z < rollerProfile[0][0]) continue;
    for (let i = 1; i < rollerProfile.length; i++) {
      const [end, endHeight] = rollerProfile[i];
      if (z > end) continue;
      const [start, startHeight] = rollerProfile[i - 1];
      return T.MathUtils.lerp(startHeight, endHeight, (z - start) / (end - start));
    }
  }
  return 0;
}

function rollers(root, targets) {
  for (const [row, centre] of rollerCentres.entries()) {
    const ridge = solid(root, "橡胶弧面减速带", (tri, quad) => {
      for (let segment = 0; segment < 9; segment++) {
        const x = -1.35 + segment * 0.3,
          left = x + 0.004,
          right = x + 0.296;
        const rubber = (segment + row) % 2 ? "#414b49" : "#e4ae38";
        for (let i = 1; i < rollerProfile.length; i++) {
          const [za, ya] = rollerProfile[i - 1],
            [zb, yb] = rollerProfile[i];
          quad(rubber, [left, ya, za], [left, yb, zb], [right, yb, zb], [right, ya, za]);
          for (const side of [left, right])
            quad("#515552", [side, ya, za], [side, yb, zb], [side, 0.004, zb], [side, 0.004, za]);
        }
        if ((segment + row) % 2) {
          quad(
            "#ede8bd",
            [x + 0.084, 0.055, -0.145],
            [x + 0.084, 0.072, -0.085],
            [x + 0.216, 0.072, -0.085],
            [x + 0.216, 0.055, -0.145],
          );
        } else {
          // Steel anchor on the flat crest of each yellow casting.
          tri(
            "#796c4c",
            [x + 0.123, 0.075, -0.013],
            [x + 0.151, 0.075, 0.021],
            [x + 0.175, 0.075, -0.016],
          );
        }
      }
    });
    // The ridges cover the red riding lane, leaving the outer shoulder clear.
    ridge.position.set(0.86, 0, centre);
  }
  const post = solid(root, "路肩反光减速标志", (tri, quad) => {
    const r = 0.024,
      h = 0.99;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3,
        b = ((i + 1) * Math.PI) / 3;
      const x = r * Math.cos(a),
        z = r * Math.sin(a),
        u = r * Math.cos(b),
        v = r * Math.sin(b);
      quad("#757e79", [x, 0.01, z], [x, h, z], [u, h, v], [u, 0.01, v]);
    }
    for (const sign of [-1, 1]) {
      const z = sign * 0.035,
        face = sign * 0.04,
        ink = sign * 0.046;
      tri("#384541", [-0.35, 0.83, z], [0.35, 0.83, z], [0, 1.41, z]);
      tri("#f0c150", [-0.297, 0.86, face], [0.297, 0.86, face], [0, 1.35, face]);
      const outline = [
        [-0.21, 0.935],
        [-0.13, 0.94],
        [-0.088, 1.007],
        [-0.055, 1.025],
        [0.055, 1.025],
        [0.088, 1.007],
        [0.13, 0.94],
        [0.21, 0.935],
      ];
      for (let j = 1; j < outline.length; j++) {
        const [x, y] = outline[j - 1],
          [u, v] = outline[j];
        quad("#3a4541", [x, 0.911, ink], [x, y, ink], [u, v, ink], [u, 0.911, ink]);
      }
    }
  });
  post.position.set(-2.08, 0, -0.88);
  hitBox(root, targets, [2.85, 0.32, 2.05], [0.86, 0.16, 0], "减速带触碰范围");
  hitBox(post, targets, [0.85, 1.04, 0.26], [0, 0.92, 0], "减速标志触碰范围");
  return () => {};
}

function leafBlade() {
  // A small V-shaped notch divides the two lobes, with a folded midrib
  // and a narrow stem projecting beyond the blade.
  const positions = [],
    colors = [],
    tint = new T.Color();
  const rim = [
    [-0.1, -0.03],
    [-0.47, 0.17],
    [-0.56, 0.42],
    [-0.42, 0.61],
    [-0.23, 0.68],
    [0, 0.51],
    [0.19, 0.67],
    [0.405, 0.62],
    [0.56, 0.43],
    [0.48, 0.23],
    [0.12, -0.03],
  ];
  const folds = [0.84, 0.93, 1, 0.88, 1, 0.88, 1, 0.95, 0.84, 0.96];
  for (let i = 1; i < rim.length; i++) {
    const [a, z] = rim[i - 1],
      [b, w] = rim[i];
    positions.push(0, 0, -0.23, a, 0.035 + Math.abs(a) * 0.11, z, b, 0.035 + Math.abs(b) * 0.11, w);
    tint.setRGB(folds[i - 1], folds[i - 1], folds[i - 1]);
    for (let j = 0; j < 3; j++) colors.push(tint.r, tint.g, tint.b);
  }
  positions.push(-0.024, 0, -0.16, 0.023, 0, -0.16, 0.105, 0.018, -0.58);
  colors.push(0.55, 0.56, 0.46, 0.55, 0.56, 0.46, 0.42, 0.44, 0.33);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function leaves(root, targets) {
  const count = 58;
  const blades = new T.InstancedMesh(
    leafBlade(),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    count,
  );
  blades.name = "银杏扇叶";
  blades.instanceMatrix.setUsage(T.DynamicDrawUsage);
  // Leaves can fly beyond the original pile in two directions.
  blades.boundingSphere = new T.Sphere(new T.Vector3(0, 0.7, 0.4), 4);
  root.add(blades);
  const leafColors = ["#dbad3e", "#b78a36", "#d5a348", "#e4c458", "#ba9243"];
  const seeds = [];
  for (let i = 0; i < count; i++) {
    const angle = i * 2.399963,
      radius = Math.sqrt((i + 0.4) / count);
    const x = Math.cos(angle) * radius * 0.97,
      z = Math.sin(angle) * radius * 0.67;
    seeds.push({
      x,
      z,
      turn: angle,
      scale: 0.19 + (0.08 * ((i * 13) % 19)) / 19,
      delay: Math.abs(z) * 0.25,
    });
    blades.setColorAt(i, new T.Color(leafColors[i % leafColors.length]));
  }
  const transform = new T.Object3D();
  hitBox(root, targets, [2.16, 0.52, 1.64], [0, 0.26, 0], "落叶触碰范围");
  let lastSettledEffect, lastCount;
  return (_dt, proximity, effect, age, tier = 0, streak = 0) => {
    // Thin the distant pile evenly across its footprint. At the handlebar it is always complete.
    const stride = proximity > .35 || effect !== "idle" ? 1 : 1 + tier;
    blades.count = Math.ceil(count / stride);
    const still = effect === "idle" || age > 1.48;
    if (still && lastSettledEffect === effect && lastCount === blades.count) return;
    lastSettledEffect = still ? effect : undefined;
    lastCount = blades.count;
    for (let i = 0; i < count; i += stride) {
      const { x, z, turn, scale, delay } = seeds[i];
      const split = effect === "success";
      const t = effect === "idle" ? 0 : clamp((age - delay) / (split ? 1.18 : 0.65), 0, 1);
      const carry = t * (2 - t),
        arc = Math.sin(t * Math.PI);
      const side = x < 0 ? -1 : 1;
      const drift = split ? 1.45 + 0.3 * Math.cos(turn) : 0.19 + 0.19 * Math.abs(x);
      const lift = split ? 1.08 + 0.32 * Math.sin(turn) + .09 * Math.min(3, Math.max(0, streak - 1)) : 0.16 + 0.14 * Math.abs(z);
      const top = 0.024 + Math.max(0, 1 - Math.hypot(x, z) * 1.3) * (0.075 + 0.028 * (i % 4));
      transform.position.set(
        x + side * carry * drift,
        top * (1 - t) + t * 0.03 + lift * arc,
        z + carry * (split ? 0.52 + 0.27 * Math.sin(turn) : 0.17),
      );
      transform.rotation.set(
        0.17 * Math.cos(turn) + arc * 1.3,
        turn + side * t * 3.9,
        0.16 * Math.sin(turn) + arc * Math.sin(turn) * 1.9,
      );
      transform.scale.setScalar(scale);
      transform.updateMatrix();
      blades.setMatrixAt(i / stride, transform.matrix);
    }
    blades.instanceMatrix.needsUpdate = true;
  };
}

function crossing(root, targets) {
  const students = ["#689ba3", "#c98364"].map((color, i) => {
    const student = person(color, { bag: true, hair: i ? "#4e3730" : "#332f32" });
    student.name = i ? "背包结伴同学" : "过街同学";
    student.scale.setScalar(i ? 1.06 : 1.13);
    student.rotation.y = -Math.PI / 2;
    // Keep the originals' articulated shoes, head, collar and shoulder straps.
    // Street props use contact shadows; only the player's rig enters the local shadow pass.
    student.traverse((part) => {
      part.castShadow = false;
      part.receiveShadow = false;
    });
    root.add(student);
    hitBox(student, targets, [0.68, 1.55, 0.65], [0, 0.83, 0], "过街学生触碰范围");
    return student;
  });
  const disc = new T.CircleGeometry(1, 14);
  disc.rotateX(-Math.PI / 2);
  const shadow = new T.MeshBasicMaterial({
    color: "#605f50",
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
  });
  const shadows = students.map(() => {
    const mesh = new T.Mesh(disc, shadow);
    mesh.scale.set(0.29, 1, 0.21);
    root.add(mesh);
    return mesh;
  });
  let phase = 0,
    previous = "idle";
  const origin = [-1.65, -2.07],
    destination = [1.45, 1.72];
  return (dt, proximity, effect, age) => {
    phase += dt;
    for (let i = 0; i < students.length; i++) {
      const student = students[i];
      let x;
      if (effect === "idle") {
        const crossingPart = ease(proximity, 0.2 + i * 0.09, 0.85 + i * 0.09);
        x = -1.73 - 0.19 * i + crossingPart * (2.04 - i * 0.22);
      } else {
        if (previous !== effect) {
          origin[i] = student.position.x;
          // First walker finishes crossing; the other can step back to their own curb.
          destination[i] =
            effect === "success" && origin[i] < -0.38 ? -1.7 - 0.2 * i : 1.48 + 0.2 * i;
        }
        x = T.MathUtils.lerp(
          origin[i],
          destination[i],
          ease(age, 0, effect === "success" ? 0.8 : 1.28),
        );
      }
      const vx = dt > 0 ? Math.abs(x - student.position.x) / dt : 0;
      const stepping = Math.min(1, vx / 0.7);
      student.position.set(x, 0, (i - 0.5) * 0.98);
      student.rotation.y =
        destination[i] < origin[i] && effect !== "idle" ? Math.PI / 2 : -Math.PI / 2;
      student.userData.pose("idle", phase);
      const { limbs, head, base } = student.userData;
      const acknowledge =
        effect === "success" ? ease(age, 0, 0.22) * (1 - ease(age, 0.82, 1.22)) : 0;
      for (const { s, hip, knee, shoulder, elbow } of limbs) {
        const swing = Math.sin(phase * 6.5 + i * 0.8) * s * stepping;
        hip.rotation.x += swing * 0.46;
        knee.rotation.x -= Math.max(0, -swing) * 0.44;
        shoulder.rotation.x -= swing * 0.34;
        if (i === 0 && s === -1) {
          shoulder.rotation.z -= acknowledge * 1.35;
          elbow.rotation.z = -acknowledge * (1.26 + 0.2 * Math.sin(age * 13));
          elbow.rotation.x += acknowledge * 0.34;
        }
      }
      base.position.y += stepping * 0.02 * Math.abs(Math.sin(phase * 6.5 + i * 0.8));
      head.rotation.y = 0.6 * ease(proximity, 0.3, 0.85) * (student.rotation.y < 0 ? 1 : -1);
      if (i === 1) head.rotation.x += acknowledge * 0.16;
      shadows[i].position.set(x + 0.05, 0.016, student.position.z + 0.035);
    }
    previous = effect;
  };
}

export function createRideProp(kind) {
  const root = new T.Group(),
    targets = [];
  const make = { rollers, leaves, crossing }[kind];
  if (!make) throw new Error("Unknown campus ride prop: " + kind);
  const update = make(root, targets);
  root.name = { rollers: "校园橡胶减速带", leaves: "银杏落叶堆", crossing: "同学横过车道" }[kind];
  update(0, 0, "idle", 0);
  return {
    root,
    targets,
    update,
    dispose() {
      const materials = new Set(),
        geometries = new Set();
      root.traverse((part) => {
        if (part.isInstancedMesh) part.dispose();
        if (part.geometry) geometries.add(part.geometry);
        if (part.material) materials.add(part.material);
      });
      for (const m of materials) m.dispose();
      for (const g of geometries) g.dispose();
      root.removeFromParent();
    },
  };
}
