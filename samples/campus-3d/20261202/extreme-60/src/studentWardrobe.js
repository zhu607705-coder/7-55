import * as T from "three";

const undyedTextures = new WeakMap();

// Keep the shirt's original seams, collar and knit shading in a neutral albedo.
// The image is shared per original outfit, while each actor owns its material.
function undyedTexture(source) {
  if (!source?.image?.data) return null;
  if (undyedTextures.has(source)) return undyedTextures.get(source);
  const { data, width, height } = source.image;
  const pixels = width * height;
  const levels = new Uint8Array(pixels), histogram = new Uint32Array(256);
  let opaque = 0;
  for (let i = 0; i < pixels; i++) {
    const p = i * 4;
    const level = Math.round(.30 * data[p] + .58 * data[p + 1] + .12 * data[p + 2]);
    levels[i] = level;
    if (level > 4 && data[p + 3] > 128) { histogram[level]++; opaque++; }
  }
  let mid = 1, sum = 0;
  while (mid < 255 && sum + histogram[mid] < opaque * .62) sum += histogram[mid++];
  const shade = Uint8Array.from({ length: 256 }, (_, value) =>
    Math.max(118, Math.min(255, Math.round(204 + 43 * Math.log2(Math.max(1, value) / mid)))),
  );
  const grey = new Uint8Array(data.length);
  for (let i = 0; i < pixels; i++) {
    const p = i * 4;
    grey[p] = grey[p + 1] = grey[p + 2] = shade[levels[i]];
    grey[p + 3] = data[p + 3];
  }
  const map = source.clone();
  map.source = new T.Source({ data: grey, width, height });
  map.needsUpdate = true;
  undyedTextures.set(source, map);
  undyedTextures.set(map, map);
  return map;
}

export function dressCampusNpc(actor, color, { bag = false, role = "bystander" } = {}) {
  const materials = actor.userData.clothes;
  if (!materials?.Shirt) return actor;
  const shirt = materials.Shirt;
  shirt.map = undyedTexture(shirt.map);
  shirt.color.set(color);
  shirt.needsUpdate = true;
  for (const [name, material] of Object.entries(materials)) {
    if (/bag|strap|satchel|backpack|carryhandle/i.test(name)) material.visible = bag;
  }
  actor.userData.wardrobeRole = role;
  return actor;
}
