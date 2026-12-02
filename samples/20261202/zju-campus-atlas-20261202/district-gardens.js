import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { drawTree } from "./planting.js";
import planting from "./details/campus-planting.json";

export const districtCanopy = planting.canopy;

// Rebuild the planted parts of the open bays using the very same local axes as
// their enclosing wings. Keep the central walks and entrance aprons continuous.
export function plantWestCourt(ctx, f, frame, w, l) {
  const [x0, x1, z0, z1] = [0.22, 0.77, 0.26, 0.71],
    d = new MeshDraft(frame),
    trees = new MeshDraft(frame);
  const planted = new T.Group(),
    canopy = new T.Group();
  planted.name = f.name + " · 院内绿化";
  canopy.name = f.name + " · 院树";
  canopy.userData.upperLayer = true;
  for (let i = 0; i < 2; i++) {
    const a = w * x0 + ((w * (x1 - x0)) / 2) * (i + 0.055),
      b = a + w * (x1 - x0) * 0.425;
    const front = l * z0 + 1,
      back = l * z1 - 1;
    if (b - a < 2 || back - front < 3) continue;
    d.box("种植带石缘", 0xbeb9a4, a, b, 0.42, 0.59, front, back);
    d.box(
      "院中草坪",
      0x8ba577,
      a + 0.28,
      b - 0.28,
      0.59,
      0.65,
      front + 0.28,
      back - 0.28,
    );
    d.box(
        "北教低篱",
        0x748d65,
        a + 0.55,
        b - 0.55,
        0.65,
        1.03,
        back - 1.05,
        back - 0.48,
      );
    const n = Math.max(1, Math.floor((back - front) / 7.4));
    for (let j = 0; j < n; j++) {
      const z = front + ((back - front) * (j + 0.5)) / n;
      drawTree(
        trees,
        (a + b) / 2,
        z,
        0.65,
        Math.min(4.8, (b - a) * 0.98),
        false,
        i * 3 + j,
      );
    }
  }
  d.finish(planted, ctx, f);
  trees.finish(canopy, ctx, f);
  ctx.root.add(planted, canopy);
}
