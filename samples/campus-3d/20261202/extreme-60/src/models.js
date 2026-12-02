import { roadPedestrian } from "./roadPedestrian.js";
import { createCampusStudent } from "./campusStudent.js";
import { prepareStudent } from "./studentMotion.js";
import { chosenStudent } from "./studentChoice.js";
// Original low-poly actors; each rigid part is one vertex-colour draw.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const unit = {
  box: new T.BoxGeometry(1, 1, 1),
  rod: new T.CylinderGeometry(0.5, 0.5, 1, 9),
  pill: new T.SphereGeometry(0.5, 12, 8),
  stone: new T.IcosahedronGeometry(0.5, 1),
};
const rings = new Map();
let detailedModels = true;
const liveFinishes = new Set();
export function setModelQuality(high) {
  detailedModels = !!high;
  for (const update of liveFinishes) update();
}
const up = new T.Vector3(0, 1, 0);
const point = (x, y, z) => new T.Vector3(x, y, z);
function gradient() {
  const t = new T.DataTexture(
    new Uint8Array([88, 88, 88, 255, 110, 110, 110, 255, 245, 245, 245, 255]),
    3,
    1,
    T.RGBAFormat,
  );
  t.minFilter = t.magFilter = T.NearestFilter;
  t.needsUpdate = true;
  return t;
}
const ramp = gradient();
function paint() {
  const m = new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  const sat = { value: 1 },
    rim = { value: 0.25 };
  m.userData.sat = sat;
  m.userData.rim = rim;
  m.onBeforeCompile = (s) => {
    s.uniforms.actorSat = sat;
    s.uniforms.actorRim = rim;
    s.fragmentShader =
      "uniform float actorSat;uniform float actorRim;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      float gleam=smoothstep(.65,.96,1.-abs(dot(normalize(vViewPosition),normal)));
      outgoingLight=mix(vec3(dot(outgoingLight,vec3(.25,.62,.13))),outgoingLight,actorSat);
      outgoingLight=mix(outgoingLight,vec3(.93,.95,.78),gleam*actorRim);
      #include <opaque_fragment>`,
      );
  };
  return m;
}
const scratch = new T.Object3D();
function builder() {
  const bits = [];
  function put(shape, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, quat) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone();
    g.deleteAttribute("uv");
    const a = new Float32Array(g.getAttribute("position").count * 3),
      c = new T.Color(color);
    for (let i = 0; i < a.length; i += 3) {
      a[i] = c.r;
      a[i + 1] = c.g;
      a[i + 2] = c.b;
    }
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    scratch.position.set(x, y, z);
    scratch.scale.set(w, h, d);
    scratch.rotation.set(rx, ry, rz);
    if (quat) scratch.quaternion.copy(quat);
    scratch.updateMatrix();
    g.applyMatrix4(scratch.matrix);
    bits.push(g);
  }
  function box(...args) {
    put(unit.box, ...args);
  }
  function round(...args) {
    put(unit.pill, ...args);
  }
  function stone(...args) {
    put(unit.stone, ...args);
  }
  function tube(c, a, b, diam) {
    const p = point(...a),
      q = point(...b),
      v = q.clone().sub(p);
    const rot = new T.Quaternion().setFromUnitVectors(
      up,
      v.clone().normalize(),
    );
    p.lerp(q, 0.5);
    put(unit.rod, c, p.x, p.y, p.z, diam, v.length(), diam, 0, 0, 0, rot);
  }
  function loop(c, x, y, z, r, tube, arc = Math.PI * 2) {
    const key = [r, tube, arc].join("-");
    if (!rings.has(key))
      rings.set(key, new T.TorusGeometry(r, tube, 6, 32, arc));
    put(rings.get(key), c, x, y, z, 1, 1, 1, 0, Math.PI / 2, 0);
  }
  function mesh(parent, material, name) {
    const geometry = mergeGeometries(bits);
    for (const b of bits) b.dispose();
    bits.length = 0;
    const o = new T.Mesh(geometry, material);
    o.name = name;
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  return { box, round, stone, tube, loop, mesh };
}
// Bike-local coordinates are metres. The front wheel points down -Z.
const wheelRadius = 0.339;
const crankY = 0.33,
  crankZ = 0.012,
  crankRadius = 0.139;
const pedalX = 0.145,
  pedalThickness = 0.035;
const chainRatio = 42 / 16;
const frontAxleZ = -0.57,
  rearAxleZ = 0.57;
const gripStart = point(0.279, 1.109, 0.151),
  gripEnd = point(0.37, 1.116, 0.227);
const gripCentre = gripStart.clone().lerp(gripEnd, 0.5);

export function pedalPosition(side, phase, target) {
  const a = phase + (side < 0 ? Math.PI : 0);
  return target.set(
    side * pedalX,
    crankY + crankRadius * Math.cos(a) + pedalThickness / 2,
    crankZ + crankRadius * Math.sin(a),
  );
}

export function gripPosition(side, steer, target) {
  const c = Math.cos(steer),
    s = Math.sin(steer);
  return target.set(
    side * gripCentre.x * c + gripCentre.z * s,
    gripCentre.y,
    frontAxleZ + gripCentre.z * c - side * gripCentre.x * s,
  );
}

const tyre = "#2b3c46",
  bright = "#d7e0d9",
  iron = "#526772",
  rubber = "#34464e",
  leather = "#654a40";
export function bike(color = "#b44e3d", options = {}) {
  const root = new T.Group();
  const mats = [paint(), paint(), paint()];
  const [frameMat, barMat, seatMat] = mats;
  const mounts = {};
  function mark(key, parent, x, y, z) {
    const node = new T.Object3D();
    node.name = "shed-mount-" + key;
    node.position.set(x, y, z);
    parent.add(node);
    mounts[key] = node;
  }
  const body = builder();
  const shell = options.delivery ? "#596e6d" : color;
  body.tube(shell, [0, 0.85, 0.22], [0, 0.34, 0], 0.086);
  body.tube(shell, [0, 0.34, 0], [0, 0.81, -0.43], 0.089);
  if (options.shed && (options.hero || options.variant % 3 === 0)) {
    body.tube(shell, [0, 0.63, 0.13], [0, 0.46, -0.06], 0.059);
    body.tube(shell, [0, 0.46, -0.06], [0, 0.79, -0.43], 0.059);
  } else if (options.shed && options.variant % 3 === 1)
    body.tube(shell, [0, 0.8, 0.12], [0, 0.86, -0.44], 0.052);
  else body.tube(shell, [0, 0.48, 0.036], [0, 0.86, -0.44], 0.05);
  if (options.shed) {
    body.loop(shell, 0, 0.339, 0.57, 0.354, 0.022, Math.PI);
    body.tube(iron, [0.125, 0.7, 0.76], [0.125, 0.83, 0.65], 0.021);
    body.tube(iron, [0.125, 0.83, 0.65], [0.125, 0.8, 0.48], 0.021);
    mark("rack", root, 0.125, 0.83, 0.65);
  }
  body.tube(bright, [0, 0.71, -0.335], [0, 0.78, -0.392], 0.09);
  body.tube("#e3b644", [0, 0.79, -0.397], [0, 0.82, -0.421], 0.089);
  body.tube(shell, [0, 0.77, -0.44], [0, 0.95, -0.47], 0.082);
  for (const x of [-0.076, 0.076]) {
    body.tube(shell, [x, 0.344, 0.56], [x, 0.78, 0.2], 0.045);
    body.tube(shell, [x, 0.344, 0.56], [x, 0.34, 0], 0.047);
    body.tube(iron, [x, 0.35, 0.56], [x, 0.695, 0.625], 0.027);
  }
  const chainX = 0.104,
    chainringRadius = 0.101,
    rearSprocketRadius = chainringRadius / chainRatio;
  for (const sign of [-1, 1]) {
    body.tube(
      "#38484a",
      [chainX, crankY + sign * chainringRadius, crankZ],
      [chainX, wheelRadius + sign * rearSprocketRadius, rearAxleZ],
      0.014,
    );
  }
  const pedalArms = [];
  for (const side of [-1, 1]) {
    const arm = new T.Group();
    arm.position.set(side * pedalX, crankY, crankZ);
    arm.rotation.x = side < 0 ? Math.PI : 0;
    root.add(arm);
    const cr = builder();
    cr.tube("#b0b9b2", [0, 0, 0], [0, crankRadius, 0], 0.035);
    cr.tube(iron, [-0.014, 0, 0], [0.014, 0, 0], 0.055);
    if (side > 0) {
      const x = chainX - pedalX;
      cr.loop("#36474b", x, 0, 0, chainringRadius, 0.012);
      cr.loop("#acb5ae", x + 0.004, 0, 0, chainringRadius - 0.009, 0.008);
      for (let i = 0; i < 5; i++) {
        const angle = (i * Math.PI * 2) / 5;
        cr.tube(
          "#879899",
          [x, 0, 0],
          [
            x,
            Math.cos(angle) * chainringRadius,
            Math.sin(angle) * chainringRadius,
          ],
          0.023,
        );
      }
    }
    cr.mesh(arm, frameMat, "曲柄");
    const pad = new T.Group();
    pad.position.y = crankRadius;
    pad.rotation.x = -arm.rotation.x;
    arm.add(pad);
    const platform = builder();
    platform.box(rubber, 0, 0, 0, 0.116, pedalThickness, 0.096);
    for (const z of [-0.048, 0.048])
      platform.box("#e9aa4e", 0, 0.001, z, 0.076, 0.014, 0.006);
    platform.mesh(pad, frameMat, "脚踏板");
    if (options.shed && side === 1) mark("pedal", pad, 0.04, 0, 0);
    pedalArms.push({ arm, pad, side });
  }
  root.userData.pedalPhase = 0;
  root.userData.steeringAngle = 0;
  body.tube(bright, [0, 0.81, 0.2], [0, 0.934, 0.232], 0.04);
  body.box(iron, 0, 0.7, 0.6, 0.2, 0.031, 0.39);
  body.box("#dd4c38", 0, 0.69, 0.806, 0.108, 0.049, 0.028);
  let kickstand;
  if (options.stand !== false) {
    kickstand = new T.Group();
    kickstand.position.set(0.04, 0.34, 0.1);
    root.add(kickstand);
    const strut = builder();
    strut.tube(rubber, [0, 0, 0], [0.15, -0.315, 0.15], 0.028);
    strut.mesh(kickstand, frameMat, "停车支架");
  }
  if (options.locked) {
    body.loop(
      options.shed ? "#864c41" : "#d33232",
      0.061,
      0.372,
      0.528,
      0.146,
      0.026,
      Math.PI * 1.65,
    );
    body.box("#f5d9c2", 0.105, 0.44, 0.52, 0.025, 0.086, 0.11);
    body.tube(
      options.shed ? "#87524b" : "#d93934",
      [0.1, 0.52, 0.48],
      [0.12, 0.38, 0.581],
      0.04,
    );
  }
  if (options.delivery) {
    body.box("#3a4f52", 0, 0.793, 0.57, 0.593, 0.17, 0.596);
    body.box(
      options.shed ? "#9b896c" : "#e6a52b",
      0,
      1.054,
      0.565,
      0.695,
      0.454,
      0.638,
    );
    body.box(
      options.shed ? "#ac9b7b" : "#f7c44a",
      0,
      1.287,
      0.565,
      0.712,
      0.044,
      0.657,
    );
    for (const x of [-0.255, 0.255])
      body.box("#4c5152", x, 1.1, 0.889, 0.043, 0.4, 0.016);
    body.box("#fce8ab", 0, 1.09, 0.891, 0.266, 0.073, 0.014);
  }
  const frame = body.mesh(root, frameMat, "车架主梁");
  const steering = new T.Group();
  steering.position.z = frontAxleZ;
  root.add(steering);
  const bars = builder();
  for (const x of [-0.07, 0.07])
    bars.tube(shell, [x, 0.34, 0], [0, 0.85, 0.125], 0.048);
  bars.tube(bright, [0, 0.85, 0.12], [0, 1.084, 0.098], 0.046);
  bars.tube(bright, [-0.236, 1.105, 0.098], [0.236, 1.105, 0.098], 0.028);
  for (const s of [-1, 1]) {
    bars.tube(
      bright,
      [s * 0.211, 1.105, 0.098],
      [s * 0.32, 1.109, 0.19],
      0.031,
    );
    bars.tube(
      rubber,
      [s * gripStart.x, gripStart.y, gripStart.z],
      [s * gripEnd.x, gripEnd.y, gripEnd.z],
      0.045,
    );
  }
  bars.round(
    options.shed ? "#827f6e" : "#ebc163",
    -0.215,
    1.145,
    0.107,
    0.081,
    0.048,
    0.079,
  );
  bars.round(
    options.shed ? "#c5c9b8" : "#f9ecb5",
    0,
    0.824,
    -0.133,
    0.091,
    0.093,
    0.11,
  );
  if (options.basket !== false) {
    bars.box("#728780", 0, 0.79, -0.13, 0.34, 0.032, 0.228);
    for (const s of [-1, 1]) {
      bars.tube(
        iron,
        [s * 0.193, 0.987, -0.286],
        [s * 0.19, 0.987, 0.009],
        0.026,
      );
      bars.tube(
        iron,
        [s * 0.194, 0.987, -0.285],
        [s * 0.155, 0.8, -0.24],
        0.024,
      );
      bars.tube(iron, [s * 0.19, 0.987, 0], [s * 0.15, 0.8, -0.027], 0.024);
    }
    for (const z of [-0.282, 0.004])
      bars.tube(iron, [-0.19, 0.987, z], [0.19, 0.987, z], 0.024);
    for (const x of [-0.085, 0, 0.085])
      bars.tube("#889c97", [x, 0.8, -0.24], [x, 0.985, -0.284], 0.015);
  }
  if (options.shed) {
    for (const sign of [-1, 1]) {
      const lever = [
        [0.321, 1.1, 0.196],
        [0.351, 1.069, 0.17],
        [0.376, 1.029, 0.139],
      ];
      const loop = [
        [0.351, 1.069, 0.17],
        [0.394, 1.096, 0.252],
        [0.46, 1.055, 0.278],
        [0.455, 0.988, 0.242],
        [0.373, 0.951, 0.179],
        [0.204, 0.933, 0.096],
        [0.064, 0.738, 0.065],
        [0.046, 0.481, 0.008],
      ];
      for (const [points, diam, metal] of [
        [lever, 0.028, "#666e67"],
        [loop, 0.019, "#3b413c"],
      ]) {
        for (let i = 1; i < points.length; i++) {
          const aa = points[i - 1],
            bb = points[i];
          bars.tube(
            metal,
            [sign * aa[0], aa[1], aa[2]],
            [sign * bb[0], bb[1], bb[2]],
            diam,
          );
        }
      }
    }
    mark("hose", steering, 0.394, 1.096, 0.252);
    mark("lever", steering, -0.376, 1.029, 0.139);
    if (options.basket !== false)
      mark("basket", steering, -0.16, 0.813, -0.246);
    if (options.hero) {
      bars.box("#9e433b", 0.237, 1.115, 0.112, 0.066, 0.048, 0.067);
      bars.tube("#a65043", [0.25, 1.105, 0.11], [0.268, 0.984, 0.133], 0.037);
      bars.tube("#9d453e", [0.268, 0.984, 0.133], [0.238, 0.934, 0.154], 0.043);
      bars.tube("#b97161", [0.24, 1.1, 0.124], [0.211, 1.005, 0.174], 0.031);
    }
    bars.loop(shell, 0, 0.339, 0, 0.354, 0.02, Math.PI);
  }
  const bar = bars.mesh(steering, barMat, "握把与车叉");
  const seats = builder();
  seats.round(
    options.shared ? (options.shed ? "#745b4b" : "#efbf39") : leather,
    0,
    0.961,
    0.224,
    0.243,
    0.096,
    0.305,
  );
  seats.round(
    options.shared ? (options.shed ? "#93755b" : "#edd258") : "#927463",
    0,
    0.979,
    0.239,
    0.216,
    0.05,
    0.248,
  );
  const seat = seats.mesh(root, seatMat, "后座鞍");
  const wheels = [];
  for (const [parent, z] of [
    [steering, 0],
    [root, rearAxleZ],
  ]) {
    const w = new T.Group();
    const rear = parent === root;
    w.name = rear ? "后轮" : "前轮";
    w.position.set(0, wheelRadius, z);
    parent.add(w);
    const wheel = builder();
    wheel.loop(tyre, 0, 0, 0, 0.314, 0.025);
    wheel.loop(bright, 0, 0, 0, 0.284, 0.011);
    wheel.tube(iron, [-0.081, 0, 0], [0.081, 0, 0], 0.054);
    if (rear) wheel.loop("#50615e", chainX, 0, 0, rearSprocketRadius, 0.009);
    const offset = rear ? 0.72 : 0.03;
    // Alternating hub flanges and tangential lacing keep both faces open.
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5 + offset;
      const sign = i % 2 === 0 ? 1 : -1;
      const inner = angle + sign * 0.84;
      wheel.tube(
        sign > 0 ? "#677c82" : "#869498",
        [sign * 0.029, 0.03 * Math.cos(inner), 0.03 * Math.sin(inner)],
        [0, 0.283 * Math.cos(angle), 0.283 * Math.sin(angle)],
        0.0065,
      );
    }
    // One amber spoke reflector gives each revolution a single readable landmark.
    const angle = 0.43 + offset;
    wheel.box(
      "#e7a53e",
      0,
      0.214 * Math.cos(angle),
      0.214 * Math.sin(angle),
      0.022,
      0.042,
      0.085,
      angle,
    );
    wheel.box(
      "#ffe7a0",
      0,
      0.224 * Math.cos(angle),
      0.224 * Math.sin(angle),
      0.024,
      0.008,
      0.064,
      angle,
    );
    wheel.mesh(w, frameMat, "轮胎、辐条与反光片");
    if (options.shed && !rear) mark("spoke", w, 0, 0.131, -0.094);
    wheels.push(w);
  }
  let duck = null,
    age = 0,
    focused = "neutral",
    lit = null,
    viewDistance = 7;
  if (options.hero && !options.shed) {
    const piece = builder();
    piece.round("#ffd139", 0, 0, 0, 0.12, 0.086, 0.137);
    piece.round("#ffdc50", 0, 0.051, -0.037, 0.08, 0.08, 0.082);
    piece.box("#ee862c", 0, 0.044, -0.088, 0.041, 0.02, 0.04);
    for (const x of [-0.032, 0.032])
      piece.round("#242d38", x, 0.064, -0.055, 0.012, 0.012, 0.012);
    duck = piece.mesh(steering, frameMat, "迎风黄鸭");
    duck.position.set(0, 1.009, -0.12);
  }
  // Expand the three large silhouettes only. The wheels keep their own tyre
  // rims; outlining spokes or wire details would obscure the packing puzzle.
  const ink = new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: {
      strokeWidth: { value: 0.006 },
      stroke: { value: new T.Color("#31424a") },
    },
    vertexShader: `uniform float strokeWidth;
      void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normalize(normal)*strokeWidth,1.0);}`,
    fragmentShader: `uniform vec3 stroke;
      void main(){gl_FragColor=vec4(stroke,1.);
      #include <colorspace_fragment>
      }`,
  });
  const lines = [frame, bar, seat].map((part) => {
    const line = new T.Mesh(part.geometry, ink);
    line.name = "车身外轮廓";
    line.raycast = () => {};
    part.add(line);
    return line;
  });
  function finish() {
    const dim = focused === "dim";
    const width = dim ? 0.0025 : focused === "selected" ? 0.009 : 0.0055;
    ink.uniforms.strokeWidth.value = width * (detailedModels ? 1 : 0.54);
    ink.uniforms.stroke.value.set(dim ? "#5a6c71" : "#31424a");
    for (const line of lines)
      line.visible = !dim || (detailedModels && viewDistance < 10);
    for (const [i, m] of mats.entries()) {
      const isLit = lit === ["frame", "bar", "seat"][i];
      m.userData.sat.value = focused === "dim" ? 0.48 : 1;
      m.userData.rim.value =
        (dim ? 0.1 : isLit ? 0.62 : 0.3) *
        (detailedModels ? 1 : 0.55) *
        (options.shed ? 0.37 : 1);
      m.color.set(focused === "dim" ? "#d0d4ce" : "#ffffff");
      m.emissive.set(
        isLit ? "#584726" : focused === "selected" ? "#190f05" : "#000000",
      );
    }
  }
  liveFinishes.add(finish);
  finish();
  root.userData.parts = { frame, bar, seat };
  root.userData.mounts = mounts;
  root.userData.highlight = (key) => {
    lit = key;
    finish();
  };
  root.userData.setFocus = (state, distance = 7) => {
    focused = state;
    viewDistance = distance;
    finish();
  };
  root.userData.motion = (speed = 0, dt = 0, steer = 0, levelPedals = false) => {
    age += dt;
    if (kickstand && Math.abs(speed) > 0.25) kickstand.rotation.x = -1.12;
    const wheelAngle = (speed * dt) / wheelRadius;
    // The tyre crown and leading pedal travel towards -Z at the top of their circle.
    let crankAngle = Math.max(0, wheelAngle) / chainRatio;
    if (levelPedals) {
      const phase = root.userData.pedalPhase;
      const toLevel = T.MathUtils.euclideanModulo(phase - Math.PI / 2, Math.PI);
      crankAngle = Math.abs(Math.cos(phase)) < .0001 ? 0 : Math.min(crankAngle, toLevel);
    }
    root.userData.pedalPhase = T.MathUtils.euclideanModulo(
      root.userData.pedalPhase - crankAngle,
      Math.PI * 2,
    );
    for (const { arm, pad, side } of pedalArms) {
      arm.rotation.x = root.userData.pedalPhase + (side < 0 ? Math.PI : 0);
      pad.rotation.x = -arm.rotation.x;
    }
    steering.rotation.y = steer;
    root.userData.steeringAngle = steer;
    for (const w of wheels) w.rotation.x -= wheelAngle;
    if (duck) {
      duck.rotation.x =
        -Math.min(0.39, speed * 0.025) +
        Math.sin(age * 31) * Math.min(0.14, speed * 0.012);
      duck.rotation.z = Math.sin(age * 43) * Math.min(0.12, speed * 0.01);
    }
  };
  root.userData.dispose = () => {
    liveFinishes.delete(finish);
    ink.dispose();
    for (const m of mats) m.dispose();
    root.traverse((o) => {
      if (o.isMesh && mats.includes(o.material)) o.geometry.dispose();
    });
  };
  return root;
}

export function person(color = "#b55d49", opts = {}) {
  if (opts.hero)
    return prepareStudent(createCampusStudent(opts.sex || chosenStudent()));
  return roadPedestrian(color, opts);
}
