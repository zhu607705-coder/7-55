import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import teaching from "./details/west-teaching.json";
import survey from "./details/roof-survey.json";

export const roofSurvey = (f) => survey[f.id];
const gardenPart = (kind) => kind === "court" || kind === "courtBed";
export function courtyardGround(area, world, context) {
  const layer = new T.Group();
  layer.name = "按校图描绘的楼内庭院";
  for (const f of area.objects) {
    if (teaching.buildings[f.id]) continue;
    const features = roofSurvey(f)?.features.filter((p) => gardenPart(p.kind));
    if (!features?.length) continue;
    const draft = new MeshDraft((x, y, z) => new T.Vector3(x, y, z));
    drawFeatures(features, draft, world, 0);
    draft.finish(layer, context, f);
  }
  return layer;
}
export const isGateHouse = (f) => f.id === "963";

// The frame stores registered campus coordinates. Heights above the traced eave
// are illustrative except where the source records the number of storeys.
const finishes = {
  walkway: ["架空连廊", 0x6d747a, 2.7],
  terrace: ["退台内侧屋面", 0xc5bbb0, 0.22],
  headhouse: ["屋顶抬高体量", 0xcac5bd, 1.7],
  panels: ["分格浅色顶板", 0xc6b5a7, 0.29],
  rooflight: ["带框采光带", 0x91b0b5, 0.46],
  garden: ["屋顶种植区", 0x889963, 0.28],
  ridge: ["折坡屋面", 0x9b9998, 0.28],
  glasshouse: ["温室分跨玻璃顶", 0xa2c9d0, 0.08],
  courtBed: ["院内绿地与植床", 0x87a077, 0.34],
  court: ["露天院地", 0xaea994, 0.15],
  round: ["会议中心环形屋顶花园", 0x899d65, 0.52],
};

const descriptions = {
  walkway: "院内连廊",
  terrace: "屋面退台",
  headhouse: "抬高的屋顶体量",
  panels: "分格顶板",
  rooflight: "带框采光带",
  garden: "屋顶绿地",
  ridge: "折坡屋面",
  courtBed: "院内植床",
  glasshouse: "成跨的温室玻璃顶",
  court: "向天空敞开的内院",
  round: "环形屋顶花园",
};
export function roofNote(f) {
  if (isGateHouse(f))
    return "北门门卫房的位置取自校图。檐高按单层小屋估算，立面细部待核。";
  const record = roofSurvey(f);
  if (!record) return "";
  const details = [
    ...new Set(record.features.map((p) => descriptions[p.kind])),
  ];
  if (record.front)
    details.push(
      { screen: "深格阳台", fins: "竖向窗肋", bands: "层间横带" }[
        record.front.kind
      ],
    );
  return (
    "校图可辨" + details.join("、") + "。构件高差为示意，门位按邻近通路推定。"
  );
}

function cap(draft, name, color, rings, point) {
  const loops = rings.map((r) => r.slice(0, -1).map(point));
  const xy = loops.map((loop) => loop.map((v) => new T.Vector2(v.x, v.z)));
  const vertices = loops.flat();
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(xy[0], xy.slice(1)))
    draft.triangle(name, color, vertices[a], vertices[b], vertices[c]);
}

export function buildRoofFeatures(record, draft, world, height) {
  drawFeatures(
    record.features.filter((p) => !gardenPart(p.kind)),
    draft,
    world,
    height,
  );
}

function drawFeatures(features, draft, world, height) {
  for (const feature of features) {
    const { kind, rings } = feature;
    const [name, fallback, rise] = finishes[kind];
    const color = feature.color ?? fallback;
    const base = gardenPart(kind)
      ? 0.12
      : kind === "walkway"
        ? height * 0.42
        : height + 0.36;
    const top = base + rise;
    const point = (p, y) => world(p, y).toArray();
    if (feature.faces) {
      for (const face of feature.faces) {
        const ring = [...face, face[0]];
        const tone = new T.Color(color);
        // Give adjacent pitched planes distinct values in the unlit atlas.
        const a = world(face[0], face[0][2]),
          b = world(face[1], face[1][2]);
        const c = world(face[2], face[2][2]);
        const normal = b.sub(a).cross(c.sub(a)).normalize();
        if (normal.y < 0) normal.negate();
        tone.multiplyScalar(1 + 0.36 * normal.x + 0.19 * normal.z);
        cap(draft, name, tone.getHex(), [ring], (p) => world(p, top + p[2]));
        for (let i = 1; i < ring.length; i++) {
          const p = ring[i - 1],
            q = ring[i];
          // The ends are closed only on the outline. Adjacent folds meet directly.
          if (!(p[2] || q[2])) continue;
          if (
            !rings.some((r) =>
              r
                .slice(1)
                .some((v, j) => onEdge(p, r[j], v) && onEdge(q, r[j], v)),
            )
          )
            continue;
          draft.quad(
            "屋面端封板",
            color,
            point(p, top),
            point(q, top),
            point(q, top + q[2]),
            point(p, top + p[2]),
          );
        }
      }
    } else {
      cap(draft, name, color, rings, (p) => world(p, top));
    }
    const fascia = new T.Color(color).multiplyScalar(0.72).getHex();
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        const p = ring[i - 1],
          q = ring[i];
        draft.quad(
          name + "侧缘",
          fascia,
          point(p, base),
          point(q, base),
          point(q, top),
          point(p, top),
        );
        if (kind === "walkway") {
          const a = world(p),
            b = world(q);
          const count = Math.floor(a.distanceTo(b) / 2.6);
          for (let j = 0; j < count; j++) {
            const left = a.clone().lerp(b, (j + 0.12) / count),
              right = a.clone().lerp(b, (j + 0.88) / count);
            const n = b
              .clone()
              .sub(a)
              .cross(new T.Vector3(0, 1, 0))
              .normalize()
              .multiplyScalar(0.035);
            for (const sign of [-1, 1]) {
              const lift = (v, y) =>
                v.clone().addScaledVector(n, sign).setY(y).toArray();
              draft.quad(
                "连廊侧窗",
                0x82999a,
                lift(left, base + 0.62),
                lift(right, base + 0.62),
                lift(right, top - 0.28),
                lift(left, top - 0.28),
              );
            }
          }
        }
        if (
          kind === "garden" ||
          kind === "courtBed" ||
          kind === "round" ||
          kind === "terrace"
        )
          draft.rod(
            kind === "terrace" ? "退台压边" : "种植池边缘",
            0xc6bcaa,
            point(p, top + 0.07),
            point(q, top + 0.07),
            0.12,
            4,
          );
      }
    for (const [p, q] of feature.bars || []) {
      const frame = kind === "glasshouse" ? "温室框架" : "屋顶分格框";
      draft.rod(
        frame,
        kind === "glasshouse" ? 0xd6ded8 : 0x716f69,
        point(p, top + p[2] + 0.045),
        point(q, top + q[2] + 0.045),
        kind === "glasshouse" ? 0.075 : 0.1,
        4,
      );
    }
    if (kind === "round") {
      const outer = rings[0].slice(0, -1).map((p) => world(p, top + 0.08));
      const center = outer
        .reduce((acc, p) => acc.add(p), new T.Vector3())
        .divideScalar(outer.length);
      for (const fraction of [0.65, 0.73, 0.91]) {
        const rim = outer.map((p) => center.clone().lerp(p, fraction));
        rim.forEach((p, i) =>
          draft.rod(
            "环形园路石边",
            0xe3cfad,
            p.toArray(),
            rim[(i + 1) % rim.length].toArray(),
            fraction === 0.73 ? 0.47 : 0.22,
          ),
        );
      }
    }
  }
}

function onEdge([x, y], [a, b], [c, d]) {
  const dx = c - a,
    dy = d - b,
    len = Math.hypot(dx, dy);
  if (!len) return false;
  const t = ((x - a) * dx + (y - b) * dy) / (len * len);
  return (
    t >= -0.002 &&
    t <= 1.002 &&
    Math.abs((x - a) * dy - (y - b) * dx) / len < 0.035
  );
}
