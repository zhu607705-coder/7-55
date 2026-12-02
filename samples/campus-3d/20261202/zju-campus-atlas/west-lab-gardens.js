import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { leafSpray } from "./chengjun-court-planting.js";
import { insideRing } from "./survey.js";
import { streetCasterLayer } from "./street-light.js";
import traces from "./details/zijingang-campus-traces.json";

const record = traces.buildings["946"];
const [left, top, step] = traces.frames[record.frame].origin;
const perimeter = record.courtyard.mainPaving.map(([u, v]) => [left + u * step, top - v * step]);
const bounds = new T.Box2().setFromPoints(perimeter.map(([x, y]) => new T.Vector2(x, y)));
export function outsideWestLabCourt(point) {
  const [x, y] = point;
  return x < bounds.min.x || x > bounds.max.x || y < bounds.min.y || y > bounds.max.y || !insideRing(point, perimeter);
}

const floorY = 0.28;
const soilY = floorY + 0.12;
const foliage = {
  olive: [0x536a50, 0x6d8357, 0x809461, 0x91a170],
  green: [0x46674e, 0x5b7b54, 0x73905c, 0x849962],
  plum: [0x574557, 0x715368, 0x855e78, 0x9a7186],
  shrubs: [0x5c7652, 0x73895a, 0x8c9c68, 0x9daa74],
};

// The survey resolves individual crowns and their silhouettes. Trunk heights
// and branches are reconstructed at human scale, with the foliage grouped in masses.
function broadCrown(draft, point, height, radius, spin, colors) {
  const { x, z } = point;
  const crown = "内院阔叶树冠";
  const at = (dx, ht, dz) => [x + dx, soilY + ht * height, z + dz];
  draft.rod("院树主干", 0x766b5a, at(0, 0, 0), at(0.09, 0.70, 0), height * 0.024, 7);
  for (let i = 0; i < 6; i++) {
    const angle = spin + i * 2.40;
    const reach = radius * (i < 3 ? 0.57 : 0.43);
    const dx = Math.cos(angle) * reach, dz = Math.sin(angle) * reach;
    const fork = at(dx * 0.55, 0.44 + 0.032 * i, dz * 0.42);
    const tip = at(dx, 0.59 + 0.040 * i, dz);
    draft.rod("院树分杈", 0x80735e, at(0, 0.34 + i * 0.03, 0), fork, height * 0.014, 6);
    draft.rod("院树分杈", 0x877961, fork, tip, height * 0.009, 5);
    leafSpray(draft, crown, ...tip, radius * 0.58, height * 0.27, angle, colors);
  }
  leafSpray(draft, crown, ...at(0.1, 0.86, -0.1), radius * 0.57, height * 0.20, spin, colors);
}

function shrub(draft, point, radius, rise, spin) {
  const { x, z } = point;
  for (let i = 0; i < 4; i++) {
    const a = spin + 2.4 * i;
    leafSpray(draft, "院中团簇低灌", x + Math.cos(a) * radius * 0.37,
      soilY + rise * (0.39 + i * 0.052), z + Math.sin(a) * radius * 0.32,
      radius * (0.60 + i * 0.035), rise * 0.65, a, foliage.shrubs);
  }
}

function uprightCrown(draft, point, height, spin) {
  const { x, z } = point, outer = height * 0.20;
  draft.rod("门厅前窄冠树干", 0x73664f, [x, soilY, z], [x, soilY + height * 0.4, z], 0.095);
  const tiers = [[0.09, 0.34], [0.21, 0.90], [0.40, 1.0], [0.66, 0.66], [0.88, 0.30], [1, 0]];
  const rings = tiers.map(([y, spread], layer) => Array.from({ length: 9 }, (_, j) => {
    const a = spin + j * Math.PI * 2 / 9 + layer * 0.11;
    const radius = outer * spread * (1 + 0.09 * Math.cos(3 * a));
    return [x + radius * Math.cos(a), soilY + y * height, z + radius * Math.sin(a)];
  }));
  for (let t = 1; t < rings.length; t++) {
    for (let j = 0; j < 9; j++) {
      const k = (j + 1) % 9;
      const tone = Math.cos(spin + j * Math.PI * 2 / 9) > 0.1 ? 0x74825a : 0x536d51;
      draft.quad("门厅前窄冠常绿树", tone, rings[t-1][j], rings[t-1][k], rings[t][k], rings[t][j]);
    }
  }
}

function lawn(draft, name, ring, green) {
  draft.flat(name, green, ring, soilY);
  for (let i = 0; i < ring.length; i++) {
    const [x, z] = ring[i], [u, v] = ring[(i + 1) % ring.length];
    draft.quad("低矮草坪收边", 0xaca78f,
      [x, floorY, z], [u, floorY, v], [u, soilY, v], [x, soilY, z]);
  }
}

export function buildWestLabGardens(f, ctx, map, garden) {
  const base = new T.Group(), canopy = new T.Group();
  base.name = "西四教学楼 · 双院地面";
  canopy.name = "西四教学楼 · 院内树丛";
  base.userData = { id: f.id, kind: "substructure", reference: garden.source };
  canopy.userData = { id: f.id, kind: "substructure", upperLayer: true };
  const frame = (x, y, z) => new T.Vector3(x, y, z);
  const ring = (points) => points.map(p => { const { x, z } = map(p); return [x, z]; });
  const pavingAxis = map(garden.mainPaving[1]).sub(map(garden.mainPaving[0])).normalize();
  const paving = new MeshDraft(frame, pavingAxis);
  paving.paved("北口至双院的方石铺面", 0xcac8b9, ring(garden.mainPaving), floorY, "courtStone");
  paving.finish(base, ctx, f);
  for (const mesh of base.children) mesh.userData.walkSite = "zjg-west-lab-court";

  const ground = new MeshDraft(frame), plants = new MeshDraft(frame);
  lawn(ground, "西院乔木草床", ring(garden.westBed), 0x809362);
  lawn(ground, "东院乔灌草床", ring(garden.eastBed), 0x899965);
  lawn(ground, "中轴西树岛", ring(garden.westIsland), 0x93a375);
  lawn(ground, "中轴东树岛", ring(garden.eastIsland), 0x8b9f70);
  lawn(ground, "门厅前小草岛", ring(garden.smallIsland), 0x839967);
  lawn(ground, "门厅前窄冠树列草带", ring(garden.lobbyStrip), 0x849461);
  const heights = [7.9, 7.0, 7.6, 5.7, 6.5, 5.9];
  garden.westTrees.forEach((p, i) => broadCrown(plants, map(p), heights[i], heights[i] * 0.50,
    i * 1.7, i % 3 === 0 ? foliage.olive : foliage.green));
  garden.eastTrees.forEach((p, i) => broadCrown(plants, map(p), [4.9, 6.3, 4.6][i],
    [2.6, 3.1, 2.15][i], 2.2 + i, i === 0 ? foliage.plum : foliage.green));
  garden.eastShrubs.forEach((p, i) => shrub(plants, map(p), 1.48 + i * 0.13, 1.27, i));
  garden.islandTrees.forEach((p, i) => broadCrown(plants, map(p), 6.7 + i * 0.55, 3.47, i + 0.6, foliage.olive));
  const center = garden.smallIsland.reduce((v, p) => v.add(map(p)), new T.Vector3()).divideScalar(garden.smallIsland.length);
  shrub(plants, center, 1.46, 1.35, 1.6);
  garden.lobbyConifers.forEach((p, i) => uprightCrown(plants, map(p), [5.6, 6.4, 5.8, 5.1][i], i));
  ground.finish(base, ctx, f);
  plants.finish(canopy, ctx, f);
  for (const mesh of canopy.children) mesh.layers.enable(streetCasterLayer);
  ctx.root.add(base, canopy);
}
