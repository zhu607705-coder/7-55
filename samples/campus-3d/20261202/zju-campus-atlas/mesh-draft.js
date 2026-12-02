// Measure in local metres. Batch equal materials within each named, editable component.
import * as T from "three";
import { pavingMaterial, pavingTexture, pavingUVs } from "./street-paving.js";

const components = new WeakMap();

export function componentAtHit(hit) {
  const index = hit.faceIndex * 3;
  return components.get(hit.object.geometry)?.find(p => index >= p.indexStart && index < p.indexStart + p.indexCount)?.name;
}

export function measuredFrame(toWorld, origin, across, back) {
  const u = toWorld(across).sub(toWorld(origin)).normalize();
  const depth = toWorld(back).sub(toWorld(origin));
  const v = new T.Vector3(-u.z, 0, u.x);
  if (v.dot(depth) < 0) v.negate();
  const base = toWorld(origin);
  return (x, y, z) =>
    base.clone().addScaledVector(u, x).addScaledVector(v, z).setY(y);
}

export class MeshDraft {
  constructor(frame, pavingAxis = null) {
    this.frame = frame;
    this.pavingAxis = pavingAxis;
    this.batches = new Map();
  }
  local(transform) {
    const part = new MeshDraft((...point) => this.frame(...transform(...point)));
    part.batches = this.batches;
    return part;
  }
  triangle(name, color, a, b, c) {
    const ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z,
      vx = c.x - a.x,
      vy = c.y - a.y,
      vz = c.z - a.z;
    if (
      (uy * vz - uz * vy) ** 2 +
        (uz * vx - ux * vz) ** 2 +
        (ux * vy - uy * vx) ** 2 <
      1e-16
    )
      return;
    const key = name + ":" + color;
    if (!this.batches.has(key))
      this.batches.set(key, { name, color, coords: [] });
    const coords = this.batches.get(key).coords;
    for (const p of [a, b, c]) coords.push(p.x, p.y, p.z);
  }
  quad(name, color, ...points) {
    const [a, b, c, d] = points.map((p) => this.frame(...p));
    this.triangle(name, color, a, b, c);
    this.triangle(name, color, a, c, d);
  }
  flat(name, color, ring, y) {
    const pts = ring.map(([x, z]) => new T.Vector2(x, z));
    const verts = ring.map(([x, z]) => this.frame(x, y, z));
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(pts, []))
      this.triangle(name, color, verts[a], verts[b], verts[c]);
  }
  paved(name, color, ring, y, style = "slab") {
    this.flat(name, color, ring, y);
    const batch = this.batches.get(name + ":" + color);
    if (batch) batch.finish = style;
  }
  pavedQuad(name, color, corners, style) {
    this.quad(name, color, ...corners);
    const batch = this.batches.get(name + ":" + color);
    if (batch) batch.finish = style;
  }
  box(name, color, x0, x1, y0, y1, z0, z1) {
    if (x1 <= x0 || y1 <= y0 || z1 <= z0) return;
    this.flat(
      name,
      color,
      [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ],
      y1,
    );
    const corners = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ];
    for (let i = 0; i < 4; i++) {
      const [x, z] = corners[i],
        [u, v] = corners[(i + 1) % 4];
      this.quad(
        name,
        new T.Color(color).multiplyScalar([0.81, 0.68, 0.76, 0.88][i]).getHex(),
        [x, y0, z],
        [u, y0, v],
        [u, y1, v],
        [x, y1, z],
      );
    }
  }
  rod(name, color, start, end, radius, sides = 6) {
    const a = this.frame(...start),
      b = this.frame(...end),
      axis = b.clone().sub(a);
    if (axis.lengthSq() < 1e-10) return;
    axis.normalize();
    const u = new T.Vector3()
        .crossVectors(
          axis,
          Math.abs(axis.y) > 0.9
            ? new T.Vector3(1, 0, 0)
            : new T.Vector3(0, 1, 0),
        )
        .normalize(),
      v = new T.Vector3().crossVectors(axis, u);
    const offset = (i) =>
      u
        .clone()
        .multiplyScalar(radius * Math.cos((i * 2 * Math.PI) / sides))
        .addScaledVector(v, radius * Math.sin((i * 2 * Math.PI) / sides));
    for (let i = 0; i < sides; i++) {
      const p = offset(i),
        q = offset(i + 1);
      const A = a.clone().add(p),
        B = a.clone().add(q),
        C = b.clone().add(q),
        D = b.clone().add(p);
      this.triangle(name, color, A, B, C);
      this.triangle(name, color, A, C, D);
    }
  }
  finish(group, context, f) {
    const finishes = new Map();
    for (const batch of this.batches.values()) {
      if (!finishes.has(batch.finish)) finishes.set(batch.finish, []);
      finishes.get(batch.finish).push(batch);
    }
    for (const [style, batches] of finishes) this.finishMesh(group, context, f, batches, style);
  }
  finishMesh(group, context, f, batches, style) {
    const positions = [],
      colors = [],
      indices = [],
      parts = [];
    for (const { name, color, coords } of batches) {
      const vertexStart = positions.length / 3,
        indexStart = indices.length;
      const vertices = new Map(),
        swatch = new T.Color(color);
      for (let i = 0; i < coords.length; i += 3) {
        const x = Math.fround(coords[i]),
          y = Math.fround(coords[i + 1]),
          z = Math.fround(coords[i + 2]);
        const key = x + "," + y + "," + z;
        let index = vertices.get(key);
        if (index === undefined) {
          index = positions.length / 3;
          vertices.set(key, index);
          positions.push(x, y, z);
          colors.push(swatch.r, swatch.g, swatch.b);
        }
        indices.push(index);
      }
      parts.push({
        name,
        color,
        style,
        vertexStart,
        vertexCount: vertices.size,
        indexStart,
        indexCount: indices.length - indexStart,
      });
    }
    if (!indices.length) return;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    const m = new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
    });
    if (style) {
      const axis = this.pavingAxis || this.frame(1, 0, 0).sub(this.frame(0, 0, 0)).setY(0).normalize();
      pavingUVs(geometry, style, null, axis);
      m.map = pavingTexture(style);
      m.name = m.map.name;
    }
    const mesh = new T.Mesh(geometry, m);
    mesh.name = f.name + " · 构件";
    mesh.userData = { id: f.id, name: f.name, kind: f.kind };
    components.set(geometry, parts);
    group.add(mesh);
    context.pickables.push(mesh);
  }
}

// Expand only the export clone, preserving individually editable posts, glass and pitches.
export function expandComponents(root, context) {
  const batches = [];
  root.traverse((mesh) => {
    if (components.has(mesh.geometry)) batches.push(mesh);
  });
  for (const mesh of batches) {
    const g = mesh.geometry,
      group = mesh.parent;
    for (const p of components.get(g)) {
      const sub = new T.BufferGeometry();
      sub.setAttribute(
        "position",
        new T.BufferAttribute(
          g.attributes.position.array.subarray(
            p.vertexStart * 3,
            (p.vertexStart + p.vertexCount) * 3,
          ),
          3,
        ),
      );
      sub.setIndex(
        Array.from(
          g.index.array.subarray(p.indexStart, p.indexStart + p.indexCount),
          (i) => i - p.vertexStart,
        ),
      );
      let material = context.mat(p.color, false);
      if (p.style) {
        const uv = g.getAttribute("uv");
        sub.setAttribute("uv", new T.BufferAttribute(uv.array.subarray(p.vertexStart * 2, (p.vertexStart + p.vertexCount) * 2), 2));
        material = pavingMaterial(material, p.style);
      }
      const obj = new T.Mesh(sub, material);
      obj.name = p.name;
      obj.userData = { ...mesh.userData };
      group.add(obj);
    }
    group.remove(mesh);
  }
}
