import * as T from "three";
import survey from "./details/street-facilities.json";
import { insideRing } from "./survey.js";
import { MeshDraft } from "./mesh-draft.js";
import { climbingWall, pullUpBars, ropeFrame } from "./field-training.js";
import { bicycleBay, directions } from "./roadside-parking.js";
import { gateCrossing } from "./gate-traffic.js";
import { streetCasterLayer } from "./street-light.js";

const mapPoint = (x, z) => [
  Math.cos(Math.PI / 6) * x - z * 0.5,
  Math.SQRT1_2 * (-x * 0.5 - Math.cos(Math.PI / 6) * z),
];
const sites = new Map(
  survey.sites.map((site) => {
    const theta = (site.heading * Math.PI) / 180,
      c = Math.cos(theta),
      s = Math.sin(theta);
    const [east, south] = site.origin;
    const point = (x, y, z) => new T.Vector3(east + c * x - s * z, y, south + s * x + c * z);
    const local = (x, z) => [c * (x - east) + s * (z - south), -s * (x - east) + c * (z - south)];
    return [site.id, { ...site, point, local }];
  }),
);
export const facilityFeatures = [...sites.values()].map((site) => {
  const [w, l] = site.size;
  const ring = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ].map(([a, b]) => {
    const p = site.point((a * w) / 2, 0, (b * l) / 2);
    return mapPoint(p.x, p.z);
  });
  return {
    id: site.id,
    name: site.name,
    alias: site.alias,
    note: site.note,
    source: survey.sources[site.source],
    kind: ["climb", "bars"].includes(site.type) ? "sport" : "landmark",
    survey: true,
    facility: true,
    at: mapPoint(...site.origin),
    polys: [[ring]],
  };
});

export function treeClearOfFacility(x, z, r) {
  if (
    insideRing([x, z], survey.sportsAprons.climbingCourt) ||
    insideRing([x, z], survey.sportsAprons.barCourt)
  )
    return false;
  for (const site of sites.values()) {
    if (Math.abs(x - site.origin[0]) + Math.abs(z - site.origin[1]) > 65) continue;
    const [u, v] = site.local(x, z);
    if (Math.abs(u) < site.size[0] / 2 + 0.65 * r && Math.abs(v) < site.size[1] / 2 + 0.65 * r)
      return false;
    if (site.trees?.some(([tx, tz]) => (u - tx) ** 2 + (v - tz) ** 2 < (r * 0.8 + 1.65) ** 2)) return false;
  }
  return true;
}
export const roadsideTrees = [...sites.values()].flatMap((site, i) =>
  (site.trees || []).map(([x, z, r, leafType], j) => ({
    base: site.point(x, 0, z),
    seed: 5983 + i * 21 + j * 7,
    r,
    leafType,
  })),
);

function drawTrainingGround(d, site, ring, color) {
  const local = ring.map(([x, z]) => site.local(x, z));
  d.flat("训练场硬质铺地", color, local, 0.026);
  // The trail remains on top of the training surface and shares its own network geometry.
}
export function buildStreetFacility(f, context, toWorld) {
  const site = sites.get(f.id),
    group = new T.Group();
  const signed = site.directions && {
    ...site,
    directions: site.directions.map(([label, id]) => {
      const destination = context.area.objects.find((record) => record.id === id);
      const { x, z } = toWorld(destination.at);
      return [label, x, z];
    }),
  };
  const d = new MeshDraft((x, y, z) => site.point(x, y + (site.type === "crossing" ? 0 : 0.12), z));
  group.name = f.name;
  group.userData = { id: f.id, name: f.name, kind: f.kind, source: f.source, upperLayer: true };
  let look,
    span,
    center = site.point(0, 1, 0);
  if (site.type === "climb") {
    drawTrainingGround(d, site, survey.sportsAprons.climbingCourt, 0x8faeb0);
    ropeFrame(
      d,
      survey.ropeFrame.map(([x, z]) => site.local(x, z)),
    );
    climbingWall(d);
    look = [1, 0.52, 0.47];
    span = 33;
    center.y = 4.4;
  } else if (site.type === "bars") {
    drawTrainingGround(d, site, survey.sportsAprons.barCourt, 0xc4bdab);
    pullUpBars(d);
    const wall = sites.get("zjg-field-climb");
    directions(d, { ...site, directions: [["单杠区", ...site.origin], ["攀岩墙", ...wall.origin]] }, 22.4, -2.2);
    look = [0.39, 0.91, 1];
    span = 50;
    center.y = 1;
  } else if (site.type === "parking") {
    bicycleBay(d, signed);
    look = site.overviewFrom;
    span = 28;
  } else {
    context.gateLampUpdate = gateCrossing(d, signed, group, context, f);
    context.gateLocation = site.point(0, 0, 0);
    look = [-0.82, 0.76, 0.72];
    span = 33;
  }
  d.finish(group, context, f);
  group.traverse((o) => {
    if (o.isMesh) o.layers.enable(streetCasterLayer);
  });
  context.root.add(group);
  context.detailBounds.set(f.id, new T.Box3().setFromObject(group));
  context.entranceViews.set(f.id, {
    center,
    look: new T.Vector3(...look).normalize(),
    width: span,
    minHeight: span * 0.62,
    distance: 180,
    labelAnchor: center.clone().setY(site.type === "climb" ? 13.8 : site.type === "bars" ? 3.3 : 4),
  });
}
