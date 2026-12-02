import { workSites, paveBlock } from "./roadWorks.js";
// Campus architecture is independent of encounter geometry. Each street block is
// instanced by silhouette so the view only draws the blocks within sight.
import * as T from "three";

const V = (x, y, z) => new T.Vector3(x, y, z);
const white = "#ebe6d5",
  steel = "#566d6b",
  dark = "#40575b",
  brass = "#b99c64";
const colour = new T.Color(),
  obj = new T.Object3D(),
  up = V(0, 1, 0);
const rand = (n) => {
  const f = Math.sin(n * 19.294 + 2.235) * 4317.154;
  return f - Math.floor(f);
};

function architectureKit() {
  const geo = {
    box: new T.BoxGeometry(1, 1, 1),
    crown: new T.IcosahedronGeometry(0.5, 0),
    round: new T.IcosahedronGeometry(0.5, 1),
    trunk: new T.CylinderGeometry(0.38, 0.52, 1, 8),
    tube: new T.CylinderGeometry(0.5, 0.5, 1, 12),
    roof: new T.ConeGeometry(0.707, 1, 4),
    horn: new T.CylinderGeometry(0.52, 0.15, 1, 12),
  };
  const gradient = new T.DataTexture(
    new Uint8Array([
      130, 130, 130, 255, 153, 153, 153, 255, 244, 244, 244, 255,
    ]),
    3,
    1,
    T.RGBAFormat,
  );
  gradient.minFilter = gradient.magFilter = T.NearestFilter;
  gradient.needsUpdate = true;
  const material = new T.MeshToonMaterial({ gradientMap: gradient });
  function block(group) {
    const batches = new Map();
    function part(type, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
      if (!batches.has(type)) batches.set(type, []);
      obj.position.set(x, y, z);
      obj.scale.set(w, h, d);
      obj.rotation.set(rx, ry, rz);
      obj.updateMatrix();
      batches.get(type).push([obj.matrix.clone(), c]);
    }
    const box = (...a) => part("box", ...a);
    function rod(c, a, b, w) {
      const p = V(...a),
        q = V(...b),
        d = q.clone().sub(p);
      obj.quaternion.setFromUnitVectors(up, d.clone().normalize());
      const e = obj.rotation.clone();
      p.lerp(q, 0.5);
      part("tube", c, p.x, p.y, p.z, w, d.length(), w, e.x, e.y, e.z);
    }
    function bake() {
      for (const [type, items] of batches) {
        const mesh = new T.InstancedMesh(geo[type], material, items.length);
        for (let i = 0; i < items.length; i++) {
          mesh.setMatrixAt(i, items[i][0]);
          mesh.setColorAt(i, colour.set(items[i][1]));
        }
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        group.add(mesh);
        mesh.computeBoundingSphere();
      }
      batches.clear();
    }
    return { part, box, rod, bake };
  }
  return {
    geo,
    material,
    block,
    dispose() {
      gradient.dispose();
      material.dispose();
      for (const g of Object.values(geo)) g.dispose();
    },
  };
}
function facade(k, side, z, seed, morning, kind = "academic") {
  const rng = (i) => rand(seed * 17 + i),
    b = k.box;
  const wings = kind === "hall" ? 4 : 2 + Math.floor(rng(4) * 3);
  const x = (kind === "hall" ? 12.4 : 15.4 + rng(2) * 5) * side,
    inner = x - 4.9 * side;
  const stories = kind === "hall" ? 2 : 2 + Math.floor(rng(1) * 3),
    rowHeight = 2.44,
    h = stories * rowHeight;
  const w = 9.6,
    d = wings * 3.05 + 1.3,
    brick = morning
      ? "#b2a196"
      : ["#d4b190", "#c9aa96", "#cfa48c"][Math.floor(rng(5) * 3)];
  b(brick, x, h / 2, z, w, h, d);
  b("#bbb7a3", x, 0.34, z, w + 0.28, 0.67, d + 0.33);
  b(white, x, h + 0.09, z, w + 0.57, 0.24, d + 0.47);
  b("#70867d", x, h + 0.24, z, w + 0.18, 0.14, d + 0.17);
  b(brick, x + side * 1.1, h + 0.8, z - 2.1, 3.6, 1.15, 3.6);
  b(white, x + side * 1.1, h + 1.44, z - 2.1, 3.8, 0.13, 3.77);
  for (let f = 0; f < stories; f++) {
    b("#c5c4b5", inner, h - (f + 1) * rowHeight + 0.25, z, 0.2, 0.14, d + 0.27);
    for (let n = 0; n < wings; n++) {
      const dz = z + (n - (wings - 1) * 0.5) * 3.05,
        y = f * rowHeight + 1.48;
      const frame = morning ? "#758c94" : "#678780",
        glass = rng(f * 11 + n + 9) > 0.5 ? "#92ada7" : "#9cbeb3";
      b(frame, inner, y, dz, 0.16, 1.51, 2.5);
      b(glass, inner - 0.1 * side, y + 0.05, dz, 0.064, 1.29, 2.3);
      b(white, inner - 0.16 * side, y + 0.05, dz, 0.038, 1.31, 0.058);
      b("#cfdbcf", inner - 0.16 * side, y + 0.338, dz, 0.04, 0.055, 2.29);
      b(white, inner - 0.18 * side, y - 0.773, dz, 0.31, 0.095, 2.75);
    }
  }
  // A recessed side entrance, visible from the approaching street.
  const front = z + d / 2;
  b("#8a8c7c", x - 0.3 * side, 1.57, front + 0.006, 3.4, 3.13, 0.21);
  for (const s of [-1, 1])
    b(
      "#77958d",
      x - 0.3 * side + s * 0.74,
      1.24,
      front + 0.17,
      1.37,
      2.47,
      0.095,
    );
  b("#e9e3ce", x - 0.3 * side, 2.88, front + 0.81, 4.75, 0.22, 1.64);
  for (const s of [-1, 1])
    b(
      "#b6b4a1",
      x - 0.3 * side + s * 2.0,
      1.34,
      front + 1.06,
      0.22,
      2.68,
      0.22,
    );
  for (let j = 0; j < 3; j++)
    b(
      "#b9bdaf",
      x - 0.3 * side,
      (3 - j) * 0.079,
      front + 0.4 + j * 0.48,
      4.1,
      (3 - j) * 0.157,
      0.55,
    );
  for (let j = 0; j < Math.floor(w / 2.64); j++) {
    if (j === 1) continue;
    for (let f = 0; f < stories; f++)
      b(
        "#88a298",
        x - w / 2 + 1.23 + j * 2.78,
        f * rowHeight + 1.48,
        front + 0.008,
        1.7,
        1.28,
        0.074,
      );
  }
}
function skyHorizon(root, morning) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 448;
  const g = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, morning ? "#72a2c2" : "#78b3ca");
  sky.addColorStop(0.72, morning ? "#c0d4de" : "#dce8dc");
  sky.addColorStop(1, morning ? "#cdd9dd" : "#e6e6d2");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 34; i++) {
    const x = ((i + 0.3 * rand(i + 7)) * w) / 34,
      y = 75 + rand(i + 17) * 178,
      sw = 34 + rand(i + 4) * 107;
    g.fillStyle = morning ? "#dce3e6" : "#f3f2e3";
    g.globalAlpha = 0.39 + rand(i + 24) * 0.38;
    g.beginPath();
    g.moveTo(x - sw * 0.58, y + 5);
    g.quadraticCurveTo(x - sw * 0.52, y - 3, x - sw * 0.23, y - 4);
    g.quadraticCurveTo(x - sw * 0.12, y - 16, x + sw * 0.05, y - 14);
    g.quadraticCurveTo(x + sw * 0.24, y - 12, x + sw * 0.28, y - 5);
    g.quadraticCurveTo(x + sw * 0.44, y - 7, x + sw * 0.53, y + 2);
    g.lineTo(x + sw * 0.62, y + 4);
    g.quadraticCurveTo(x + sw * 0.08, y + 10, x - sw * 0.58, y + 5);
    g.fill();
  }
  g.globalAlpha = 1;
  for (let layer = 0; layer < 2; layer++) {
    g.fillStyle = morning
      ? ["#bbced4", "#a4bdbf"][layer]
      : ["#c1d3c9", "#acc5b1"][layer];
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= 124; i++) {
      const ang = (i / 124) * 2 * Math.PI;
      const y =
        354 +
        layer * 17 +
        Math.sin(ang * 4 + layer * 2) * 10 +
        Math.cos(ang * 7 - 1) * 11 +
        Math.sin(ang * 16 + layer) * 5;
      g.lineTo((w * i) / 124, y);
    }
    g.lineTo(w, h);
    g.fill();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  const geom = new T.CylinderGeometry(245, 245, 135, 64, 1, false);
  const mat = new T.MeshBasicMaterial({
    map: tex,
    side: T.BackSide,
    fog: false,
    depthWrite: false,
  });
  const cap = new T.MeshBasicMaterial({
    color: morning ? "#72a2c2" : "#78b3ca",
    side: T.BackSide,
    fog: false,
    depthWrite: false,
  });
  const skyMesh = new T.Mesh(geom, [mat, cap, cap]);
  skyMesh.position.y = 46;
  skyMesh.renderOrder = -100;
  root.add(skyMesh);
  return {
    mesh: skyMesh,
    dispose() {
      tex.dispose();
      geom.dispose();
      mat.dispose();
      cap.dispose();
    },
  };
}
function streetscape(k, x, z, i, side, morning) {
  const b = k.box;
  // Hedge beds give the wide avenue a clear pavement edge; gaps open toward entries.
  b("#a5a38d", x, 0.22, z, 1.25, 0.41, 5.76);
  b("#d4cfb8", x, 0.438, z, 1.32, 0.075, 5.83);
  for (let n = 0; n < 5; n++)
    k.part(
      "crown",
      n % 2 ? "#88966c" : "#9fa26f",
      x,
      0.71,
      z + (n - 2) * 1.1,
      1.54,
      0.84,
      1.63,
      0,
      n * 0.9,
      0,
    );
  if (i % 3 === 1) {
    b("#939c91", x + side * 0.89, 0.73, z - 0.4, 0.28, 1.45, 1.24);
    b("#e5debd", x + side * 0.71, 1.08, z - 0.4, 0.044, 0.44, 1.02);
    for (const s of [-1, 1])
      b("#616e64", x + side * 0.69, 1.13, z - 0.4 + s * 0.25, 0.03, 0.13, 0.32);
  } else {
    for (let j = 0; j < 5; j++) {
      const zz = z + 4 + j * 0.7;
      k.part("tube", "#a6a39a", x, 0.297, zz, 0.24, 0.59, 0.24);
      k.part("tube", "#d7d2b9", x, 0.493, zz, 0.246, 0.079, 0.246);
    }
  }
}
function ginkgo(k, x, z, scale, seed, morning) {
  k.part(
    "trunk",
    "#736e57",
    x,
    1.98 * scale,
    z,
    0.4 * scale,
    4 * scale,
    0.42 * scale,
  );
  k.box(
    "#d7d4bb",
    x,
    0.55 * scale,
    z,
    0.33 * scale,
    1.09 * scale,
    0.36 * scale,
  );
  for (const s of [-1, 1])
    k.rod(
      "#777353",
      [x, 2.32 * scale, z],
      [x + s * 0.87 * scale, 3.84 * scale, z + 0.45 * scale],
      0.155 * scale,
    );
  const greens = morning
    ? ["#617c72", "#729487", "#93aa85", "#9eaf8a"]
    : ["#819453", "#a5b361", "#c3be6a", "#dccb73"];
  for (let i = 0; i < 7; i++) {
    const a = (i + seed * 0.13) * 2.4,
      r = i === 6 ? 0 : 0.84 + rand(i + seed) * 0.28;
    k.part(
      "round",
      greens[i % 4],
      x + Math.cos(a) * r * scale,
      (3.59 + (i % 3) * 0.48 + (i === 6 ? 1.5 : 0)) * scale,
      z + Math.sin(a) * r * scale,
      2.42 * scale,
      2.32 * scale,
      2.49 * scale,
      0,
      a,
      0,
    );
  }
}
function lamp(k, x, z, side) {
  k.part("tube", dark, x, 2.55, z, 0.085, 5.1, 0.085);
  k.part("tube", "#8b9a88", x, 0.38, z, 0.17, 0.74, 0.17);
  k.rod(steel, [x, 4.98, z], [x - side * 0.8, 5.26, z], 0.087);
  k.box(steel, x - side * 0.95, 5.25, z, 0.61, 0.12, 0.29);
  k.box("#eee5b2", x - side * 0.98, 5.17, z, 0.48, 0.055, 0.24);
}
function bench(k, x, z, side) {
  k.box("#976f52", x, 0.53, z, 0.69, 0.11, 2);
  for (const dz of [-0.64, 0.64]) {
    k.box(steel, x, 0.24, z + dz, 0.56, 0.49, 0.08);
    k.box(steel, x + 0.3 * side, 0.6, z + dz, 0.07, 0.75, 0.07);
  }
  k.box("#aa8363", x + 0.31 * side, 0.88, z, 0.095, 0.21, 2);
}
function footBridge(k, z) {
  // High enough for the rideable lower passage; supports outside both lanes.
  k.box("#90a29f", 0, 4.86, z, 17.2, 0.64, 3.42);
  k.box("#526f70", 0, 6.92, z, 17.5, 0.31, 3.62);
  for (const s of [-1, 1]) {
    k.box("#83928e", s * 7.16, 2.53, z, 0.49, 5.06, 2.95);
    for (let i = -8; i <= 8; i += 2) {
      k.box("#718a85", i, 5.98, z + s * 1.47, 0.083, 1.93, 0.085);
    }
    k.box("#a4bcb1", 0, 5.41, z + s * 1.46, 16.94, 0.72, 0.073);
  }
}
function trackFinish(k, z) {
  const b = k.box;
  b("#ba7560", 0, 0.002, z - 3, 16, 0.012, 30);
  for (let i = -4; i <= 4; i++)
    b("#f0d9bf", i * 1.47, 0.015, z - 3, 0.032, 0.012, 29.8);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      b(
        i % 2 ? "#86a89d" : "#849498",
        s * (10 + i * 0.79),
        0.37 + i * 0.34,
        z - 4,
        0.78,
        0.53 + i * 0.68,
        24,
      );
    }
    for (const dz of [-8, 8])
      k.rod(steel, [s * 13, 0, z + dz], [s * 13, 5.87, z + dz], 0.11);
    b("#728e86", s * 12, 5.99, z, 5.0, 0.16, 23);
  }
}
function clockTower(k, root) {
  const b = k.box,
    c = "#c79879",
    stone = "#ead9b5",
    edge = "#596e68";
  b(c, 0, 6.83, 0, 5.05, 13.66, 4.9);
  b(stone, 0, 0.49, 0, 5.53, 1.0, 5.37);
  b(stone, 0, 9.41, 0, 5.32, 0.24, 5.09);
  for (const x of [-2.5, 2.5])
    for (const z of [-2.42, 2.42]) b(stone, x, 6.55, z, 0.24, 13.2, 0.27);
  for (const x of [-1.45, 0, 1.45])
    for (const y of [2.5, 6.12, 8.12])
      b("#62827c", x, y, 2.5, 0.67, 1.49, 0.09);
  b(stone, 0, 13.65, 0, 5.67, 0.35, 5.57);
  b(edge, 0, 13.93, 0, 5.33, 0.22, 5.24);
  b(c, 0, 15.59, 0, 4.45, 3.4, 4.4);
  for (const x of [-1.39, 0, 1.39])
    for (let i = 0; i < 7; i++)
      b(edge, x, 14.68 + i * 0.31, 2.24, 0.96, 0.13, 0.1);
  k.part("roof", "#658478", 0, 18.68, 0, 6.3, 2.67, 6.3, 0, Math.PI / 4, 0);
  k.part("tube", brass, 0, 20.29, 0, 0.09, 0.84, 0.09);
  b(brass, 0.34, 20.47, 0, 0.72, 0.12, 0.06);
  const face = new T.Group();
  root.add(face);
  face.position.set(0, 11.61, 2.57);
  const m1 = new T.MeshBasicMaterial({ color: "#f5e7bf" }),
    m2 = new T.MeshBasicMaterial({ color: "#485852" });
  const make = (g, m) => {
    const n = new T.Mesh(g, m);
    face.add(n);
    return n;
  };
  make(new T.CircleGeometry(1.73, 48), m2);
  make(new T.CircleGeometry(1.57, 48), m1).position.z = 0.018;
  const markGeo = new T.BoxGeometry(0.072, 0.19, 0.025);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      n = make(markGeo, m2);
    n.position.set(Math.sin(a) * 1.36, Math.cos(a) * 1.36, 0.04);
    n.rotation.z = -a;
  }
  const hands = [];
  for (const [w, h, z] of [
    [0.13, 0.8, 0.069],
    [0.075, 1.13, 0.091],
  ]) {
    const hinge = new T.Group();
    face.add(hinge);
    hinge.position.z = z;
    const geom = new T.BoxGeometry(w, h, 0.035);
    geom.translate(0, h * 0.36, 0);
    hinge.add(new T.Mesh(geom, m2));
    hands.push(hinge);
  }
  make(new T.CircleGeometry(0.115, 12), m2).position.z = 0.13;
  return {
    set(seconds) {
      hands[0].rotation.z = (-seconds * 2 * Math.PI) / 43200;
      hands[1].rotation.z = (-seconds * 2 * Math.PI) / 3600;
    },
    dispose() {
      m1.dispose();
      m2.dispose();
      const geometries = new Set();
      face.traverse((n) => {
        if (n.geometry) geometries.add(n.geometry);
      });
      for (const g of geometries) g.dispose();
    },
  };
}
export function createCampusArt({ scene, level, length }) {
  const root = new T.Group();
  root.name = "校园道路与实景钟楼";
  scene.add(root);
  const kit = architectureKit(),
    blocks = [],
    morning = level === "morning",
    L = length || (morning ? 610 : 780);
  const blockLength = 38,
    median = morning ? "#898e99" : "#8a8e89",
    walk = morning ? "#bdc5bd" : "#c6c4b4";
  const speakers = [];
  const sky = skyHorizon(root, morning);
  for (let i = 0; i < Math.ceil((L + 40) / blockLength); i++) {
    const chunk = new T.Group();
    chunk.name = "路段 " + i;
    root.add(chunk);
    const d = i * blockLength;
    chunk.position.z = -d;
    const k = kit.block(chunk),
      b = k.box;
    paveBlock(b, median, d, d + blockLength, workSites[level]);
    for (const side of [-1, 1]) {
      b(walk, side * 7.4, -0.02, -19, 4.35, 0.16, 38.06);
      b("#dedbc9", side * 5.27, 0.055, -19, 0.16, 0.14, 38.02);
      const lawn = morning ? "#9cae99" : "#afbd8b";
      b(lawn, side * 30, -0.125, -19, 42, 0.2, 38.1);
      b("#ced0b4", side * 4.94, 0.002, -19, 0.063, 0.016, 38.02);
      for (let j = 0; j < 5; j++)
        b("#b1b1a2", side * 7.43, 0.065, -j * 7.59, 4.29, 0.007, 0.026);
      for (const dz of [6, 22]) {
        const seed = i * 20 + dz + side * 3;
        const onWind = morning && d + dz > 160 && d + dz < 360;
        if (!onWind && d + dz < L - 14) {
          ginkgo(
            k,
            side * (6.71 + 0.55 * rand(seed)),
            -dz,
            0.82 + 0.24 * rand(seed + 9),
            seed,
            morning,
          );
          k.box(
            "#989e88",
            side * (6.71 + 0.55 * rand(seed)),
            0.084,
            -dz,
            1.5,
            0.08,
            1.47,
          );
        }
      }
      lamp(k, side * 5.96, -(side > 0 ? 7 : 25), side);
      if (i % 2 === (side > 0 ? 1 : 0))
        streetscape(k, side * 8.32, -5, i, side, morning);
      if (i % 3 === 1) {
        const dz = side > 0 ? -7 : -25;
        b("#748785", side * 5.96, 3.47, dz + 0.46, 0.07, 0.064, 1.05);
        b(
          morning ? "#7d99ae" : "#b88770",
          side * 5.96,
          2.95,
          dz + 0.62,
          0.046,
          0.93,
          0.61,
        );
        b("#d8d2b6", side * 5.96, 2.73, dz + 0.62, 0.052, 0.14, 0.63);
      }
      if (i % 3 === 2) bench(k, side * 7.47, -12, side);
      if (i % 2 === 0 && d < L - 25) {
        const cafe =
          side < 0 &&
          (morning ? Math.abs(d + 18 - 70) < 28 : Math.abs(d + 18 - 272) < 35);
        if (!morning || !(d > 130 && d < 340))
          facade(
            k,
            side,
            -19,
            103 + i * 21 + side,
            morning,
            cafe ? "hall" : "academic",
          );
      }
      if (i % 2 === 1 && i > 0) {
        const x = side * (23 + rand(i) * 8);
        b(morning ? "#a8b6b6" : "#b4b7aa", x, 6, -24, 11, 12, 18);
        b("#c5c8b9", x, 12.15, -24, 11.3, 0.32, 18.3);
        for (let j = 0; j < 4; j++) {
          b("#a2b1a8", x - 5.56 * side, 2.0 + j * 2.8, -24, 0.08, 0.92, 16);
          for (let c = 0; c < 5; c++)
            b(
              "#7d9792",
              x - 4.3 + c * 2.15,
              2.0 + j * 2.8,
              -14.91,
              1.6,
              1.03,
              0.08,
            );
        }
        for (const ex of [-1, 1])
          b("#cecbc0", x + ex * 5.5, 6, -14.9, 0.21, 12, 0.09);
        b("#71867e", x, 3.12, -14.12, 6.74, 0.18, 1.9);
      }
    }
    if (i % 4 === 1)
      for (let j = -3; j <= 3; j++)
        b("#d0d0bd", j * 1.33, 0.013, -22, 1.02, 0.012, 2.73);
    for (const side of [-1, 1]) {
      const x = side * 5.05;
      b("#656f70", x, 0.014, -13, 0.22, 0.014, 1.57);
      for (let j = 0; j < 6; j++)
        b("#929790", x, 0.027, -12.35 - j * 0.24, 0.207, 0.018, 0.047);
      for (let j = 0; j < 8; j++) {
        const z = -(2 + rand(i * 14 + j) * 34);
        k.part(
          "crown",
          j % 2 ? "#ae9d72" : "#baaa79",
          side * (4.3 + rand(i + j * 23) * 0.48),
          0.022,
          z,
          0.076,
          0.016,
          0.16,
          0,
          j * 0.94,
          0,
        );
      }
    }
    for (let m = 0; m < 4; m++) {
      const mark = 2 + m * 9.5;
      const cut = workSites[level].some(
        ([type, , at]) => type === "pit" && Math.abs(d + mark - at) < 2.6,
      );
      if (!cut) b("#e5d8aa", 0, 0.006, -mark, 0.094, 0.012, 3.1);
    }
    if (!morning && d <= 530 && d + 38 > 530) footBridge(k, -(530 - d));
    if (morning && d >= 152 && d < 350) {
      for (let j = 0; j < 4; j++) {
        const z = -j * 9.5;
        for (const x of [-5.54, 5.54]) {
          b("#67837e", x, 0.81, z, 0.103, 1.61, 0.101);
          b("#a3b4a9", x, 1.35, z - 4.69, 0.087, 0.085, 9.51);
        }
        b("#859d97", 6.85, 2.4, z - 4.69, 2.65, 0.23, 9.52);
        for (const x of [5.62, 8.05]) {
          b("#698881", x, 2.1, z, 0.106, 4.2, 0.11);
          b("#c3d4be", x, 3.41, z - 4.7, 0.062, 0.069, 9.54);
        }
      }
      b("#80998e", 6.85, 4.28, -19, 3.2, 0.19, 38.04);
    }
    if (morning && d <= L && d + 38 > L) trackFinish(k, -(L - d));
    if (!morning && d <= L && d + 38 > L) {
      const z = -(L - d);
      for (const x of [-6.5, 6.5]) {
        b("#c3b89e", x, 2.5, z - 2, 1.0, 5, 1.1);
        b("#8aa099", x, 5.08, z - 2, 1.4, 0.25, 1.4);
      }
      b("#d9cdae", 0, 5.41, z - 2, 14.25, 0.54, 1.35);
    }
    // The horn flares along +Z, toward incoming traffic.
    const speaker = new T.Group();
    chunk.add(speaker);
    speaker.position.set(5.96, 4.45, -7);
    const hk = kit.block(speaker);
    hk.part("horn", "#7d887f", 0, 0, 0, 0.39, 0.46, 0.39, Math.PI / 2);
    hk.part("tube", "#485d61", 0, 0, 0.235, 0.356, 0.02, 0.356, Math.PI / 2);
    hk.bake();
    speakers.push({ speaker, d: d + 7 });
    k.bake();
    blocks.push({ chunk, d });
  }
  const tower = new T.Group();
  tower.name = "校园机械钟楼";
  root.add(tower);
  const towerKit = kit.block(tower),
    clock = clockTower(towerKit, tower);
  towerKit.bake();
  const rings = [],
    ringMat = new T.MeshBasicMaterial({
      color: "#f5f0cf",
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: T.DoubleSide,
    });
  const ringGeo = new T.RingGeometry(0.93, 1, 40);
  for (let i = 0; i < 2; i++) {
    const n = new T.Mesh(ringGeo, ringMat);
    root.add(n);
    n.visible = false;
    rings.push(n);
  }
  function update(distance = 0, time = 0, clockSeconds, remaining) {
    if (!Number.isFinite(clockSeconds))
      clockSeconds =
        (morning ? 7 * 3600 + 50 * 60 : 12 * 3600 + 25 * 60) +
        time * (morning ? 4 : 20);
    clock.set(clockSeconds);
    sky.mesh.position.z = -distance;
    // At long range the model is a miniature perspective landmark. It becomes the
    // actual terminal tower over the final 110 metres without crossing the runner.
    tower.position.z =
      -distance - Math.min(132, Math.max(24, L + 24 - distance));
    tower.position.x = 0;
    const factor = T.MathUtils.clamp((L - distance) / 180, 0, 1);
    tower.scale.setScalar(1 + 0.2 * factor);
    for (const s of blocks)
      s.chunk.visible =
        s.d + blockLength >= distance - 19 && s.d <= distance + 158;
    const near = speakers.find(
      (s) => s.d >= distance - 2 && s.d <= distance + 34,
    );
    const ringing = near && remaining <= 30 && remaining >= 0;
    if (near)
      near.speaker.rotation.z = ringing ? Math.sin(time * 25) * 0.055 : 0;
    rings.forEach((r, i) => {
      r.visible = !!ringing;
      if (!ringing) return;
      const t = (time * 1.65 + i * 0.5) % 1;
      r.position.set(5.96, 4.45, -near.d + 0.36 + t * 1.6);
      r.scale.setScalar(0.2 + t * 0.84);
    });
  }
  function dispose() {
    root.removeFromParent();
    clock.dispose();
    sky.dispose();
    ringMat.dispose();
    ringGeo.dispose();
    root.traverse((n) => {
      if (n.isInstancedMesh) n.dispose();
    });
    kit.dispose();
  }
  update(0, 0);
  return { update, dispose };
}

// The atlas places these same street fixtures along its surveyed campus roads.
export { architectureKit, lamp, bench, ginkgo, streetscape };
