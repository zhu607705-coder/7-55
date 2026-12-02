import * as T from "three";
import { directions } from "./roadside-parking.js";

// Vehicle and pedestrian groups share one local clock. Amber and both clearance
// intervals explicitly keep the pedestrian indicator red.
const sequence = [
  [11, "green", "red"],
  [3, "amber", "red"],
  [2, "red", "red"],
  [8, "red", "green"],
  [2, "red", "red"],
];
const cycleSeconds = sequence.reduce((total, phase) => total + phase[0], 0);
export function signalPhase(ms) {
  let t = (ms / 1000) % cycleSeconds;
  for (const [duration, vehicle, pedestrian] of sequence) {
    if (t < duration) return { vehicle, pedestrian, nextMs: Math.ceil((duration - t) * 1000) };
    t -= duration;
  }
}

function trafficOfficer(d) {
  const coat = 0x3c5262,
    vest = 0xc4cf62,
    navy = 0x344553,
    white = 0xe1e1cc,
    skin = 0xc99676;
  const tube = (color, a, b, r) => d.rod("交警 · 交通引导", color, a, b, r, 8);
  for (const side of [-1, 1]) {
    const x = side * 0.12;
    tube(navy, [x, 0.92, 0], [x * 1.16, 0.48, side * 0.039], 0.089);
    tube(navy, [x * 1.16, 0.5, side * 0.039], [x * 1.53, 0.12, side * 0.069], 0.065);
    d.box(
      "交警 · 皮鞋",
      0x334043,
      x * 1.53 - 0.071,
      x * 1.53 + 0.071,
      0,
      0.123,
      side * 0.069 - 0.08,
      side * 0.069 + 0.14,
    );
  }
  d.box("交警 · 制服", coat, -0.178, 0.178, 0.875, 1.44, -0.095, 0.111);
  d.box("交警 · 反光背心", vest, -0.183, 0.183, 1.03, 1.41, -0.103, 0.119);
  for (const y of [1.075, 1.19]) d.box("交警 · 反光带", white, -0.186, 0.186, y, y + 0.033, -0.106, 0.122);
  d.box("交警 · 衣领", navy, -0.084, 0.084, 1.365, 1.472, -0.075, 0.125);
  tube(skin, [0, 1.41, 0], [0, 1.53, 0], 0.066);
  d.rod("交警 · 脸部", skin, [0, 1.51, -0.005], [0, 1.697, -0.005], 0.105, 10);
  tube(skin, [0, 1.577, 0.072], [0, 1.574, 0.125], 0.027);
  d.rod("交警 · 白色大檐帽", navy, [0, 1.674, -0.008], [0, 1.71, -0.008], 0.124, 12);
  d.rod("交警 · 白色大檐帽", white, [0, 1.709, -0.013], [0, 1.766, -0.013], 0.139, 12);
  d.box("交警 · 帽檐", navy, -0.094, 0.094, 1.682, 1.706, 0.052, 0.17);
  tube(coat, [-0.17, 1.38, 0], [-0.26, 1.13, 0.052], 0.07);
  tube(coat, [-0.26, 1.13, 0.052], [-0.235, 0.968, 0.105], 0.056);
  tube(white, [-0.235, 0.985, 0.105], [-0.218, 0.91, 0.125], 0.044);
  tube(coat, [0.17, 1.38, 0], [0.333, 1.269, 0.052], 0.068);
  tube(coat, [0.333, 1.269, 0.052], [0.545, 1.335, 0.094], 0.054);
  tube(white, [0.54, 1.335, 0.094], [0.633, 1.37, 0.096], 0.045);
}
const bright = { red: 0xed6650, amber: 0xf1c15a, green: 0x69cf9b };
const dark = { red: 0x493e40, amber: 0x494a40, green: 0x304b46 };

export function gateCrossing(d, spec, group, ctx, feature) {
  directions(d, spec, -6.25, 11.5);
  const controllers = [];
  const lights = {};
  // Each optical colour/state has one shared material, for all approaches.
  for (const type of ["vehicle", "pedestrian"]) {
    lights[type] = {};
    for (const col of type === "vehicle" ? ["red", "amber", "green"] : ["red", "green"])
      lights[type][col] = new T.MeshBasicMaterial({ color: dark[col], side: T.DoubleSide });
  }
  function bulb(part, kind, color, x, y, z, r) {
    // Assemble both round traffic lenses and the standing/walking pictograms in front of the dark backing.
    const light = lights[kind][color];
    function addShape(shape, name) {
      const mesh = new T.Mesh(new T.ShapeGeometry(shape), light);
      const right = part
        .frame(x + 1, y, z)
        .sub(part.frame(x, y, z))
        .normalize();
      const up = new T.Vector3(0, 1, 0),
        normal = new T.Vector3().crossVectors(right, up);
      mesh.matrix.makeBasis(right, up, normal).setPosition(part.frame(x, y, z));
      mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.name = name;
      mesh.userData = { id: feature.id, kind: feature.kind };
      group.add(mesh);
      ctx.pickables.push(mesh);
    }
    function disc(cx, cy, rad) {
      const sh = new T.Shape();
      sh.absarc(cx, cy, rad, 0, Math.PI * 2, false);
      return sh;
    }
    if (kind === "vehicle") {
      addShape(disc(0, 0, r), "车行信号灯面 · " + color);
      return;
    }
    addShape(disc(0, r * 0.65, r * 0.235), "行人信号灯头 · " + color);
    const shape = new T.Shape();
    const points =
      color === "red"
        ? [
            [-0.22, 0.33],
            [0.22, 0.33],
            [0.3, -0.22],
            [0.17, -0.24],
            [0.13, -0.02],
            [0.15, -0.87],
            [-0.05, -0.87],
            [-0.06, -0.34],
            [-0.13, -0.87],
            [-0.29, -0.87],
            [-0.18, -0.09],
            [-0.27, -0.25],
            [-0.37, -0.19],
          ]
        : [
            [-0.11, 0.38],
            [0.14, 0.3],
            [0.34, 0.05],
            [0.65, -0.02],
            [0.61, -0.19],
            [0.24, -0.12],
            [0.08, 0.02],
            [0.02, -0.18],
            [0.27, -0.42],
            [0.54, -0.75],
            [0.36, -0.85],
            [0.05, -0.55],
            [-0.18, -0.42],
            [-0.32, -0.63],
            [-0.63, -0.84],
            [-0.76, -0.68],
            [-0.46, -0.45],
            [-0.31, -0.12],
            [-0.25, 0.1],
            [-0.4, -0.08],
            [-0.63, -0.17],
            [-0.68, 0.02],
            [-0.47, 0.11],
            [-0.33, 0.33],
          ];
    points.forEach(([u, v], i) => (i ? shape.lineTo(u * r, v * r) : shape.moveTo(u * r, v * r)));
    shape.closePath();
    addShape(shape, "行人信号灯身 · " + color);
  }
  function head(part, type, top, face) {
    const traffic = type === "vehicle",
      cols = traffic ? ["red", "amber", "green"] : ["red", "green"],
      pitch = traffic ? 0.353 : 0.3;
    const width = traffic ? 0.24 : 0.19,
      bottom = top - cols.length * pitch;
    part.box("遮光信号箱", 0x34413e, -width, width, bottom, top, face - 0.18, face);
    cols.forEach((color, i) => {
      const y = top - pitch * (i + 0.5);
      bulb(part, type, color, 0, y, face + 0.007, pitch * 0.36);
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 8,
          b = ((j + 1) * Math.PI) / 8;
        const v = (angle, z) => [Math.cos(angle) * pitch * 0.45, y + Math.sin(angle) * pitch * 0.43, z];
        part.quad("灯面遮阳罩", 0x3d4c47, v(a, face), v(b, face), v(b, face + 0.163), v(a, face + 0.163));
      }
    });
  }
  const partAt = (x, z, angle) =>
    d.local((u, y, v) => [
      x + Math.cos(angle) * u - Math.sin(angle) * v,
      y,
      z + Math.sin(angle) * u + Math.cos(angle) * v,
    ]);
  for (const side of [-1, 1]) {
    const poleX = side * 4.45,
      poleZ = side * 10.05;
    d.box("灯杆基础", 0xa4a99d, poleX - 0.24, poleX + 0.24, 0, 0.3, poleZ - 0.24, poleZ + 0.24);
    d.rod("车行灯立杆", 0x849294, [poleX, 0.3, poleZ], [poleX, 4.91, poleZ], 0.087, 10);
    const armZ = side * 6;
    d.rod("车灯悬臂", 0x8e9b9c, [poleX, 4.82, poleZ], [poleX, 4.82, armZ], 0.063, 8);
    d.rod("悬臂拉撑", 0x8e9b9c, [poleX, 4.05, poleZ], [poleX, 4.78, side * 7.4], 0.038, 6);
    head(partAt(poleX, armZ, (side * Math.PI) / 2), "vehicle", 4.86, 0.105);
    // A pedestrian on the opposite kerb sees this face.
    head(partAt(poleX, poleZ, side === 1 ? Math.PI : 0), "pedestrian", 2.58, 0.125);
    // Paint only the two roadways. The central refuge stays clear.
    for (let s = -2.3; s <= 2.31; s += 0.79) {
      const z = side * 5.75 + s,
        x = z * 0.247;
      d.flat(
        "车道斑马线",
        0xe3dfcb,
        [
          [x - 1.37, z],
          [x + 1.37, z],
          [x + 1.48, z + 0.39],
          [x - 1.26, z + 0.39],
        ],
        0.277,
      );
    }
    const stopX = -side * 4.65,
      z = side * 5.75;
    d.flat(
      "车行停止线",
      0xe3dfcb,
      [
        [stopX - 0.15, z - 2.48],
        [stopX + 0.15, z - 2.48],
        [stopX + 0.15, z + 2.48],
        [stopX - 0.15, z + 2.48],
      ],
      0.277,
    );
  }
  trafficOfficer(partAt(-0.6, 10.15, Math.PI * 0.85));
  for (const [type, materials] of Object.entries(lights)) controllers.push([type, materials]);
  return (ms) => {
    const phase = signalPhase(ms);
    for (const [type, materials] of controllers)
      for (const [color, mat] of Object.entries(materials))
        mat.color.setHex(phase[type] === color ? bright[color] : dark[color]);
    return phase.nextMs;
  };
}
