// Reference frames are local east/north metres on a north-up aerial view.
import data from "./details/zijingang-landscape.json";
export const surveySites = new Map(data.sites.map((site) => [site.id, site]));
export function fromSurvey(frame, [u, v]) {
  const [left, top, step] = data.frames[frame];
  return [left + u * step, -top + v * step];
}
export function mapPoint(frame, point) {
  const [east, south] = fromSurvey(frame, point);
  return [
    Math.cos(Math.PI / 6) * east - 0.5 * south,
    Math.SQRT1_2 * (-0.5 * east - Math.cos(Math.PI / 6) * south),
  ];
}
export function toSurvey(frame, x, z) {
  const [left, top, step] = data.frames[frame];
  return [(x - left) / step, (z + top) / step];
}

export function insideRing([x, z], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
