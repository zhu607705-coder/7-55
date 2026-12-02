// The two venues and their shared plaza use one north-up survey frame.
import { Vector3 } from "three";
import court from "./details/yuhu-forecourt.json";

export const yuhuRoofSeam = court.seam;

export function yuhuPoint([u, v], height = 0) {
  const [west, north, step] = court.frameOrigin;
  return new Vector3(west + u * step, height, -north + v * step);
}
