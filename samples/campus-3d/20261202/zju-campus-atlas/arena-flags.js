import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { fromSurvey } from "./survey.js";

// Cut the stars out of the cloth and fill the openings with gold triangles.
// Shared edges keep the pattern legible on both faces and at every zoom.
function nationalFlag(d, top) {
  const step = 0.096; // 30 by 20 construction grid, for a 2.88 m flag
  const onCloth = ({ x, y }) => {
    const t = x / 30;
    const ripple =
      x <= 14 ? 0 : (Math.sin(((x - 14) * Math.PI) / 10) * (x - 14)) / 65;
    return d.frame(
      0.13 + x * step * 0.945,
      top - y * step - t * 0.28,
      0.94 * t + ripple,
    );
  };
  const v = (x, y) => new T.Vector2(x, y);
  const stars = [
    [5, 5, 3],
    [10, 2, 1],
    [12, 4, 1],
    [12, 7, 1],
    [10, 9, 1],
  ].map(([x, y, r], i) => {
    const direction = i ? Math.atan2(5 - y, 5 - x) : -Math.PI / 2;
    return Array.from({ length: 10 }, (_, k) => {
      const angle = direction + (k * Math.PI) / 5;
      const radius =
        k % 2 ? (r * Math.sin(Math.PI / 10)) / Math.cos(Math.PI / 5) : r;
      return v(x + radius * Math.cos(angle), y + radius * Math.sin(angle));
    });
  });
  const panel = (name, color, edge, holes = []) => {
    const vertices = [...edge, ...holes.flat()].map(onCloth);
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(edge, holes))
      d.triangle(name, color, vertices[a], vertices[b], vertices[c]);
  };
  const red = 0xde2910;
  panel("国旗红色旗面", red, [v(0, 0), v(14, 0), v(14, 20), v(0, 20)], stars);
  for (const [i, star] of stars.entries())
    panel("国旗金星" + (i + 1), 0xffde00, star);
  for (let x = 14; x < 30; x++)
    panel("国旗红色旗面", x >= 21 && x <= 26 ? 0xc72413 : red, [
      v(x, 0),
      v(x + 1, 0),
      v(x + 1, 20),
      v(x, 20),
    ]);
}

export function arenaFlagCourt(site, f, ctx, baseGroup, ground) {
  ground.flat("比赛馆南侧旗台铺地", 0xd6d1c4, site.outline, 0.42);
  const [a, b] = site.poleEnds.map(
    (p) => new T.Vector2(...fromSurvey(site.frame, p)),
  );
  const center = a.clone().lerp(b, 0.5),
    length = a.distanceTo(b);
  const along = b.clone().sub(a).normalize();
  const frame = (x, y, z) =>
    new T.Vector3(
      center.x + along.x * x - along.y * z,
      y,
      center.y + along.y * x + along.x * z,
    );
  const stone = new MeshDraft(frame);
  stone.box(
    "旗台条石基座",
    0xb6aaa0,
    -length / 2 - 0.65,
    length / 2 + 0.65,
    0.42,
    0.68,
    -0.64,
    0.64,
  );
  stone.finish(baseGroup, ctx, f);
  const group = new T.Group();
  group.name = f.name + " · 旗杆与国旗";
  group.userData = { id: f.id, upperLayer: true, source: f.source };
  const d = new MeshDraft(frame);
  for (let i = 0; i < 5; i++) {
    const x = (i / 4 - 0.5) * length,
      top = i === 2 ? 15.2 : 14.7;
    d.rod("旗杆底座", 0x999e9b, [x, 0.68, 0], [x, 1.08, 0], 0.26, 12);
    d.rod("不锈钢旗杆下节", 0x899595, [x, 1.08, 0], [x, 9, 0], 0.135, 12);
    d.rod("不锈钢旗杆上节", 0xa8b1af, [x, 9, 0], [x, top, 0], 0.105, 12);
    d.rod("旗杆顶饰", 0xc4c4af, [x, top, 0], [x, top + 0.16, 0], 0.14, 12);
    if (i === 2) {
      for (const y of [top - 0.13, top - 2.05])
        d.rod("旗面系扣", 0xc8c6b5, [0.08, y, 0], [0.14, y, 0], 0.025);
      nationalFlag(d, top - 0.13);
    }
  }
  d.finish(group, ctx, f);
  ctx.root.add(group);
  ctx.entranceViews.set(f.id, {
    center: frame(0, 8, 0),
    look: new T.Vector3(-0.2, 0.38, 1).normalize(),
    width: 36,
    minHeight: 23,
    distance: 600,
  });
}
