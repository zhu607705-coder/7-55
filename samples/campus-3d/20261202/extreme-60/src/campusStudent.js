// Both actors are self-contained so the game and the atlas can also open from file://.
import * as T from "three";
import { unzlibSync } from "three/addons/libs/fflate.module.js";
import { male, female } from "./campusStudentData.js";

const prepared = new Map();
const text = new TextDecoder();
const component = {
  5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array,
};
const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const gradient = new T.DataTexture(new Uint8Array([107, 130, 158, 196, 226, 248]), 6, 1, T.RedFormat);
gradient.minFilter = gradient.magFilter = T.NearestFilter;
gradient.unpackAlignment = 1;
gradient.needsUpdate = true;

// The asset exporter writes RGBA8 PNGs using PNG filter 0. Decode these locally so
// mesh construction is synchronous and deterministic, even on a file URL.
function readColorMap(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = data.getUint32(16), h = data.getUint32(20);
  let offset = 8, packed;
  while (offset < bytes.length) {
    const length = data.getUint32(offset);
    if (data.getUint32(offset + 4) === 0x49444154) {
      packed = unzlibSync(bytes.subarray(offset + 8, offset + 8 + length));
      break;
    }
    offset += 12 + length;
  }
  if (!packed || packed.length !== (4 * w + 1) * h) throw new Error("Unsupported campus color map");
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = y * (w * 4 + 1);
    if (packed[from] !== 0) throw new Error("Unexpected campus PNG filter");
    rgba.set(packed.subarray(from + 1, from + 1 + w * 4), y * w * 4);
  }
  const map = new T.DataTexture(rgba, w, h, T.RGBAFormat);
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function prepare(sex) {
  if (prepared.has(sex)) return prepared.get(sex);
  const encoded = sex === "female" ? female : male;
  const input = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  const glb = unzlibSync(input);
  const header = new DataView(glb.buffer, glb.byteOffset);
  const jsonLength = header.getUint32(12, true);
  const json = JSON.parse(text.decode(glb.subarray(20, 20 + jsonLength)));
  const start = 28 + jsonLength;
  function view(i) {
    const v = json.bufferViews[i], begin = start + v.byteOffset;
    return glb.subarray(begin, begin + v.byteLength);
  }
  function attribute(i) {
    const item = json.accessors[i];
    const buf = view(item.bufferView), C = component[item.componentType];
    const values = new C(buf.buffer, buf.byteOffset, item.count * width[item.type]);
    return new T.BufferAttribute(values, width[item.type], !!item.normalized);
  }
  const maps = json.images.map(image => readColorMap(view(image.bufferView)));
  const materials = json.materials.map(m => {
    const p = m.pbrMetallicRoughness;
    const mat = new T.MeshToonMaterial({
      color: new T.Color(...p.baseColorFactor.slice(0, 3)),
      map: p.baseColorTexture ? maps[json.textures[p.baseColorTexture.index].source] : null,
      gradientMap: gradient,
      alphaTest: m.alphaMode === "MASK" ? m.alphaCutoff : 0,
      side: m.doubleSided ? T.DoubleSide : T.FrontSide,
    });
    mat.name = m.name;
    return mat;
  });
  const semantic = { POSITION: "position", NORMAL: "normal", TEXCOORD_0: "uv", JOINTS_0: "skinIndex", WEIGHTS_0: "skinWeight" };
  const geometries = json.meshes.map(m => {
    const p = m.primitives[0], geometry = new T.BufferGeometry();
    for (const [k, i] of Object.entries(p.attributes)) geometry.setAttribute(semantic[k], attribute(i));
    geometry.setIndex(attribute(p.indices));
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    return { name: m.name, geometry, materialIndex: p.material };
  });
  const data = { json, materials, geometries };
  prepared.set(sex, data);
  return data;
}

/** Metres, upright +Y, facing -Z. Identity rest quaternions on every anatomical joint. */
export function createCampusStudent(sex = "male") {
  sex = sex === "female" ? "female" : "male";
  const { json, materials, geometries } = prepare(sex);
  const root = new T.Group();
  root.name = "CampusStudent-" + sex;
  const nodes = json.nodes, skin = json.skins[0], byIndex = new Map(), bones = {}, rest = {};
  for (const index of skin.joints) {
    const n = nodes[index], b = new T.Bone();
    b.name = n.name; b.position.fromArray(n.translation);
    bones[b.name] = b; rest[b.name] = b.position.clone(); byIndex.set(index, b);
  }
  for (const [i, b] of byIndex) for (const c of nodes[i].children || []) b.add(byIndex.get(c));
  root.add(byIndex.get(skin.skeleton));
  root.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(skin.joints.map(i => byIndex.get(i)));
  const localMaterials = materials.map(m => m.clone());
  let disposed = false;
  for (const part of geometries) {
    const mesh = new T.SkinnedMesh(part.geometry, localMaterials[part.materialIndex]);
    mesh.name = part.name;
    mesh.frustumCulled = false;
    mesh.bind(skeleton, new T.Matrix4());
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  Object.assign(root.userData, {
    sex, bones, rest, skeleton, restWorld: json.extras.restWorld,
    contactOffsets: json.extras.contactOffsets,
    clothes: Object.fromEntries(localMaterials.map(m => [m.name, m])),
    dispose() {
      if (disposed) return;
      disposed = true;
      skeleton.dispose();
      for (const material of localMaterials) material.dispose();
    },
  });
  return root;
}
