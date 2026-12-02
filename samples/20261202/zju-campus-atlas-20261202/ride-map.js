import * as T from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { gradeBreaks } from "./road-surface.js";

// A temporary atlas layer for choosing a ride. These lines never participate in
// picking or export: a tap must still land on a real road or building underneath.
export function makeRideMap(network, surface, itinerary) {
  const vertices = [];
  for (const {a, b} of network.edges) {
    let previous = surface([a,b,0]);
    for (const t of [...gradeBreaks(a,b), 1]) {
      const next = surface([a,b,t]);
      vertices.push(previous.x, previous.y + .16, previous.z, next.x, next.y + .16, next.z);
      previous = next;
    }
  }
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(vertices);
  const lines = new LineSegments2(geometry, new LineMaterial({ color: 0x17675d, linewidth:1.7 }));
  const shape = new T.Shape();
  shape.moveTo(0,1);
  shape.lineTo(-.66,-.72);
  shape.lineTo(0,-.48);
  shape.lineTo(.66,-.72);
  shape.closePath();
  const markerGeometry = new T.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const marker = new T.Group();
  for (const [scale, color, order] of [[1.24,0xfffae9,8],[1,0xa84028,9]]) {
    const face = new T.Mesh(markerGeometry,new T.MeshBasicMaterial({ color, depthTest:false, depthWrite:false }));
    face.scale.setScalar(scale);
    face.renderOrder = order;
    marker.add(face);
  }
  const layer = new T.Group();
  layer.add(lines, marker);
  let trip, flag;
  const bounds = new T.Box3();
  const routePoints = [];
  for (const [a,b,from,to] of itinerary) {
    for (const t of [from,to]) {
      const p = surface([a,b,t]);
      routePoints.push(p.x, p.y + .27, p.z);
      bounds.expandByPoint(p);
    }
  }
  if (routePoints.length >= 6) {
    const routeGeometry = new LineGeometry();
    routeGeometry.setPositions(routePoints);
    trip = new Line2(routeGeometry, new LineMaterial({color:0xac492e, linewidth:3, depthTest:false, depthWrite:false}));
    trip.renderOrder = 7;
    layer.add(trip);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const pen = canvas.getContext("2d");
    pen.beginPath();
    pen.moveTo(16,58); pen.lineTo(16,8); pen.lineTo(51,8); pen.lineTo(44,20); pen.lineTo(51,31); pen.lineTo(16,31);
    pen.lineJoin = pen.lineCap = "round";
    pen.fillStyle = "#a84028"; pen.fill();
    pen.strokeStyle = "#fff8e6"; pen.lineWidth = 7; pen.stroke();
    pen.strokeStyle = "#873820"; pen.lineWidth = 3; pen.stroke();
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    flag = new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:false,depthWrite:false}));
    flag.center.set(.25,.09);
    flag.position.fromArray(routePoints,routePoints.length-3);
    flag.renderOrder = 8;
    layer.add(flag);
  }
  function clearTrip() {
    if (!trip) return;
    trip.removeFromParent();
    trip.geometry.dispose();
    trip.material.dispose();
    trip = null;
    flag.removeFromParent();
    flag.material.map.dispose();
    flag.material.dispose();
    flag = null;
  }
  return {
    layer, bounds, clearTrip,
    update(world, figure) {
      marker.position.copy(figure.position);
      marker.position.y += .24;
      marker.rotation.y = figure.rotation.y;
      const metresPerPixel = world.size / (world.camera.zoom * Math.max(1,world.host.clientHeight));
      marker.scale.setScalar(10 * metresPerPixel);
      flag?.scale.setScalar(29 * metresPerPixel);
    },
    dispose() {
      clearTrip();
      layer.removeFromParent();
      geometry.dispose();
      lines.material.dispose();
      markerGeometry.dispose();
      for (const face of marker.children) face.material.dispose();
    },
  };
}
