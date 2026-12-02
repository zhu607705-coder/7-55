import * as T from "three";
import avenue from "./details/qiushi-avenue.json";
import paths from "./details/walkways.json";
import { MeshDraft } from "./mesh-draft.js";
import { campusRoads, roadProfile } from "./road-surface.js";
import { insideRing } from "./survey.js";

const reach = avenue.northReach;
const [left, top, step] = avenue.frame;
const raw = ([u, v]) => [left + u * step, top - v * step];
const waterRing = [...reach.fieldBank, ...reach.libraryBank.slice().reverse()].map(raw);
const bounds = new T.Box2().setFromPoints(waterRing.map(p => new T.Vector2(...p)));

export function onNorthWater([x, y]) {
  return x >= bounds.min.x && x <= bounds.max.x && y >= bounds.min.y && y <= bounds.max.y
    && insideRing([x,y], waterRing);
}

export function northAvenueView(at) {
  const center = at(raw(reach.bridgeCenter));
  const crossing = campusRoads.nearest(center.x, center.z, avenue.carriageWidth,
    e => e.bridge && e.site === "qiushi-sidewalk");
  return { overview: at(raw(reach.overviewCenter), 2), crossing, gaze: at(raw([448,236])) };
}

function bank(draft, shore, opposite, isField) {
  const name = isField ? "试验田一侧护岸" : "主馆一侧草坡";
  const rows = shore.slice(0, 13).map((p, i) => {
    const tangent = shore[Math.min(i+1, shore.length-1)].clone().sub(shore[Math.max(0, i-1)]);
    const normal = new T.Vector3(-tangent.z, 0, tangent.x).normalize();
    if (normal.dot(p.clone().sub(opposite[i])) < 0) normal.negate();
    const offset = (width, h) => p.clone().addScaledVector(normal, width).setY(h).toArray();
    const rise = isField ? .48 : .37 + .14 * Math.sin(i*.9);
    return [offset(-.1,.076), offset(.38,.25), offset(1.15,rise), offset(2.35,.11), offset(3.15,-.02)];
  });
  // The western ends join the existing, wider river. Leave the mouth open.
  for (let i = isField ? 2 : 3; i < rows.length; i++) {
    const a = rows[i-1], b = rows[i];
    const colors = [0x75918c, isField ? 0xbbbaa7 : 0x9faa82, 0x96aa80, 0xa3b68b];
    colors.forEach((color, j) => draft.quad(name,color,a[j],b[j],b[j+1],a[j+1]));
  }
}

function waterMarks(draft, fieldSide, librarySide) {
  // Small, broken highlights follow the current and leave broad areas of open water.
  for (let i=3; i<13; i++) {
    const along = fieldSide[i+1].clone().sub(fieldSide[i-1]).normalize();
    const across = new T.Vector3(-along.z, 0, along.x);
    const fractions = i%3===0 ? [.29,.69] : [i%2 ? .42 : .74];
    for (const t of fractions) {
      const p = fieldSide[i].clone().lerp(librarySide[i],t);
      const point = (s,w) => p.clone().addScaledVector(along,s).addScaledVector(across,w).setY(.091).toArray();
      const length = 2.1 + (i%4)*.83;
      draft.quad("河面流纹", i%3===0 ? 0xa8c7c4 : 0x93b9b7,
        point(-length/2,0),point(-length/6,.21),point(length/2,.05),point(0,-.12));
    }
  }
}

function outerParapet(edge, neighbor, height) {
  const {a, b, width} = edge, along = b.clone().sub(a).normalize();
  const across = new T.Vector3(-along.z, 0, along.x);
  if (across.dot(a.clone().lerp(b,.5).sub(neighbor)) < 0) across.negate();
  const base = a.clone().addScaledVector(across,width/2+.20);
  const draft = new MeshDraft((x,y,z) => base.clone().addScaledVector(across,x).addScaledVector(along,z).setY(y));
  const length = a.distanceTo(b), deck = "求是大道桥梁边跨", rail = "求是大道桥栏";
  // Only the abutments reach the bed. The slab and its fascia clear the water.
  draft.box(deck,0xadada3,-width-.42,.31,height-.22,height-.085,-.22,length+.22);
  draft.box(deck,0xa7aaa2,-.39,.32,height-.22,height-.018,-.28,length+.28);
  for (const z of [0,length]) draft.box(deck,0x8e968f,-.62,.40,-.6,height+.05,z-.50,z+.50);
  draft.box(rail,0xc4c6b9,-.22,.18,height-.01,height+.15,-.31,length+.31);
  const panels = Math.ceil(length/2.45);
  for (let i=0; i<=panels; i++) {
    const z = i*length/panels;
    if (i===0 || i===panels) {
      draft.box(rail,0xb4b7aa,-.18,.19,height+.15,height+1.02,z-.20,z+.20);
      draft.box(rail,0xd9d8c8,-.23,.24,height+1.02,height+1.09,z-.24,z+.24);
    } else draft.box(rail,0x737f7c,-.055,.055,height+.15,height+1.03,z-.055,z+.055);
  }
  for (const y of [.44,.70]) draft.box(rail,0x909d96,-.035,.035,height+y-.023,height+y+.023,0,length);
  draft.box(rail,0xd2d2c4,-.073,.073,height+.97,height+1.04,0,length);
  return draft;
}

export function addNorthWaterfront(at, register, add) {
  const fieldSide = reach.fieldBank.map(p => at(raw(p)));
  const librarySide = reach.libraryBank.map(p => at(raw(p)));
  const shores = new MeshDraft((x,y,z) => new T.Vector3(x,y,z));
  bank(shores,fieldSide,librarySide,true);
  bank(shores,librarySide,fieldSide,false);
  waterMarks(shores,fieldSide,librarySide);
  const features = new Map();
  function flush(draft, anchor) {
    for (const {name,color,coords} of draft.batches.values()) {
      if (!features.has(name)) features.set(name,register("cover",name,raw(anchor),reach.source));
      add(features.get(name),color,coords);
    }
  }
  flush(shores,reach.fieldBank[8]);
  const target = at(raw(reach.bridgeCenter)), edges = new Map();
  for (const [kind,bridge,site,ids] of paths.roads) {
    if (!bridge || (site !== "qiushi-avenue" && site !== "qiushi-sidewalk")) continue;
    const position = id => new T.Vector3(paths.nodes[id][0],0,paths.nodes[id][1]);
    const a = position(ids[0]), b = position(ids[ids.length-1]), mid = a.clone().lerp(b,.5);
    if (mid.distanceTo(target) < avenue.carriageWidth) edges.set(site,{a,b,mid,...roadProfile(kind,bridge,site)});
  }
  const road = edges.get("qiushi-avenue"), walk = edges.get("qiushi-sidewalk");
  if (!road || !walk) throw new Error("Missing surveyed Qiushi north bridge decks");
  flush(outerParapet(road,walk.mid,road.height),reach.bridgeCenter);
  flush(outerParapet(walk,road.mid,walk.height),reach.bridgeCenter);
}
