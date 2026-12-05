// The two venues and their shared plaza use one north-up survey frame.
import { Vector3 } from "three";
import court from "./details/yuhu-forecourt.json";

export const yuhuRoofSeam = court.seam;

export function yuhuPoint([u, v], height = 0) {
  const [west, north, step] = court.frameOrigin;
  return new Vector3(west + u * step, height, -north + v * step);
}

export const courtFloor = .255, galleryFloor = .36;
export const galleryFront = [[592,348],[493,370],[332,343]];
export const galleryApron = .92;
const galleryLines = galleryFront.slice(1).map((end, i) => {
  const a = yuhuPoint(galleryFront[i]), delta = yuhuPoint(end).sub(a);
  const length = delta.length();
  return {a, length, ux:delta.x/length, uz:delta.z/length};
});

// The shallow apron and the colonnade floor share a section with the walking surface.
export function yuhuSurfaceHeight(x, z) {
  for (const {a, length, ux, uz} of galleryLines) {
    const along = (x-a.x)*ux + (z-a.z)*uz, depth = (z-a.z)*ux - (x-a.x)*uz;
    if (along >= 0 && along <= length && depth >= -galleryApron && depth <= 5)
      return courtFloor + (galleryFloor-courtFloor) * Math.min(1,(depth+galleryApron)/galleryApron);
  }
  return courtFloor;
}
