import * as T from "three";
import { createCampusStudent } from "./campusStudent.js";
import { prepareStudent } from "./studentMotion.js";
import { dressCampusNpc } from "./studentWardrobe.js";

const stillGeometry = new Map();

function standingGeometry(actor) {
  let geometries = stillGeometry.get(actor.userData.sex);
  if (geometries) return geometries;
  geometries = new Map();
  actor.updateMatrixWorld(true);
  const point = new T.Vector3();
  for (const mesh of actor.children.filter((o) => o.isSkinnedMesh)) {
    const geometry = mesh.geometry.clone();
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      mesh.getVertexPosition(i, point);
      position.setXYZ(i, point.x, point.y, point.z);
    }
    geometry.deleteAttribute("skinIndex");
    geometry.deleteAttribute("skinWeight");
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    geometries.set(mesh.name, geometry);
  }
  stillGeometry.set(actor.userData.sex, geometries);
  return geometries;
}

export function roadPedestrian(
  color,
  { sex = "male", bag = true, role = "pedestrian", still = false } = {},
) {
  const actor = prepareStudent(createCampusStudent(sex));
  dressCampusNpc(actor, color, { bag, role });
  actor.name = role;
  actor.userData.role = role;
  if (!still) {
    for (const mesh of actor.children.filter((o) => o.isSkinnedMesh)) {
      mesh.frustumCulled = true;
      mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.93, 0), 1.22);
    }
    return actor;
  }
  // The desk attendant, teacher and queue use this exact resolved standing
  // pose. Share its unskinned vertices between identical anatomies; each
  // instance retains its own wardrobe and draw distance.
  const geometries = standingGeometry(actor);
  const figure = new T.Group();
  figure.name = role;
  for (const original of actor.children.filter(
    (o) => o.isSkinnedMesh && o.visible && o.material.visible,
  )) {
    const mesh = new T.Mesh(geometries.get(original.name), original.material);
    mesh.name = original.name;
    mesh.castShadow = mesh.receiveShadow = true;
    figure.add(mesh);
  }
  figure.userData = { role, sex, still: true, dispose: actor.userData.dispose };
  return figure;
}
