// UVs are measured on the model, so paths and courtyards keep their joint size
// at street level. The same mipmapped image travels with the editable glTF.
import * as T from "three";
import { pebblePixels } from "./pebble-paving.js";

const layouts = {
  // One image contains four courses. Course offsets and stone tones repeat at the image edges.
  brick: { width: 1.2, depth: .6, columns: 4, rows: 4, joint: .005 },
  slab: { width: 3.6, depth: 1.8, columns: 4, rows: 4, joint: .008 },
  plazaGranite: { width: 4.8, depth: 2.4, columns: 4, rows: 4, joint: .006, toneRange: .35 },
  courtStone: { width: 3.2, depth: 3.2, columns: 4, rows: 4, joint: .014, aligned: true },
  asphalt: { width: 1.6, depth: 1.6 },
  pebble: { width: .8, depth: .8 },
};
export const pavingRepeatDepth = style => layouts[style].depth;
const textures = new Map();
const materials = new WeakMap();
const swatches = [
  241, 249, 236, 243,
  233, 241, 247, 238,
  246, 235, 241, 249,
  242, 249, 238, 234,
];

function pavingPixels(layout, size) {
  const pixels = new Uint8Array(size * size * 4);
  let seed = 23717;
  for (let y = 0; y < size; y++) {
    const row = Math.floor((y + .5) * (layout.rows || 1) / size);
    const rowHeight = size / (layout.rows || 1);
    const v = (y + .5) % rowHeight;
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const grain = (seed / 4294967296 - .5);
      // Keep joints readable at street height while suppressing fine per-pixel
      // noise. Broad stone value blocks should carry the surface language.
      let value = 244 + grain * 5;
      if (layout.columns) {
        const cell = size / layout.columns;
        const staged = x + .5 + (layout.aligned ? 0 : (row % 2) * cell / 2);
        const u = staged % cell;
        const stone = swatches[row * layout.columns + Math.floor(staged / cell) % layout.columns];
        // Distance to the nearest joint in world metres. Blend its pixel coverage
        // so a narrow grout line survives oblique views without a dark outline.
        const du = Math.min(u, cell-u) * layout.width / size;
        const dv = Math.min(v, rowHeight-v) * layout.depth / size;
        const distance = Math.min(du, dv);
        const pixel = (du < dv ? layout.width : layout.depth) / size;
        const coverage = Math.min(1, Math.max(0, .5 + (layout.joint / 2 - distance) / pixel));
        const bevel = Math.max(0, 1 - distance / (layout.joint + .003));
        value = 242 + (stone - 242) * (layout.toneRange ?? 1) + grain * 3 - 38 * coverage - 5 * bevel;
      }
      const i = (y * size + x) * 4;
      pixels[i] = pixels[i+1] = pixels[i+2] = Math.round(value);
      pixels[i+3] = 255;
    }
  }
  return pixels;
}

export function pavingTexture(style) {
  if (textures.has(style)) return textures.get(style);
  const size = 256;
  const pixels = style === "pebble" ? pebblePixels(size) : pavingPixels(layouts[style], size);
  const texture = new T.DataTexture(pixels, size, size);
  texture.name = { brick: "步道错缝砖", slab: "广场花岗岩板", plazaGranite: "玉湖广场灰石铺面", courtStone: "西四内院方石铺地", asphalt: "连续路面细骨料", pebble: "南华园自然石子路" }[style];
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  textures.set(style, texture);
  return texture;
}

export function pavingMaterial(base, style) {
  if (!materials.has(base)) materials.set(base, new Map());
  const styles = materials.get(base);
  if (!styles.has(style)) {
    const material = base.clone();
    material.map = pavingTexture(style);
    material.name = material.map.name;
    styles.set(style, material);
  }
  return styles.get(style);
}

export function pavingUVs(geometry, style, pathMeters = null, axis = null) {
  const { width, depth } = layouts[style];
  const position = geometry.getAttribute("position");
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    let u = position.getX(i), v = position.getZ(i);
    if (pathMeters) {
      u = pathMeters[2*i];
      v = pathMeters[2*i+1];
    } else if (axis) {
      const x = u, z = v;
      u = x * axis.x + z * axis.z;
      v = z * axis.x - x * axis.z;
    }
    uv[2*i] = u / width;
    uv[2*i+1] = v / depth;
  }
  geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
}
