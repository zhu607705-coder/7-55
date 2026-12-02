// Land west of the curved path and south of the FLC river crossing.
import * as T from "three";
import { fromSurvey, insideRing, surveySites } from "./survey.js";
import { drawShoreFlowerBed } from "./west-lake-flowers.js";

const garden = surveySites.get("zjg-west-lake-garden");
const lawn = garden.southLawn;
const project = point => fromSurvey(garden.frame, point);
const perimeter = garden.islands[lawn.island].map(project);
const bounds = new T.Box2().setFromPoints(perimeter.map(p => new T.Vector2(...p)));
const turfColors = [0x9aaa7c, 0xa1ad83, 0x9dad7d, 0xa3ad80, 0x90a073];

export function inWestLakeLawn(x, z) {
  return x >= bounds.min.x && x <= bounds.max.x &&
    z >= bounds.min.y && z <= bounds.max.y && insideRing([x, z], perimeter);
}

// Turf, planting beds and tree roots follow the same shallow slope.
export const lawnLevel = (x, z) => .135 + .00035 * (x + 755) + .00030 * (z - 90);

function groundPatch(draft, name, color, outline, rise) {
  const vertices = outline.map(([x, z]) => draft.frame(x, lawnLevel(x, z) + rise, z));
  const contour = outline.map(point => new T.Vector2(...point));
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(contour, [])) {
    draft.triangle(name, color, vertices[a], vertices[b], vertices[c]);
  }
}

export function westLakeLawn(draft) {
  groundPatch(draft, "桥南开敞草坪", 0xa9b886, perimeter, 0);
  for (const [index, outline] of lawn.turf.entries()) {
    const ring = outline.map(project);
    const smoothed = ring.flatMap(([x, z], i) => {
      const [nextX, nextZ] = ring[(i + 1) % ring.length];
      return [.22, .78].map(t => [x + (nextX - x) * t, z + (nextZ - z) * t]);
    });
    groundPatch(draft, "桥南草坪深浅草带", turfColors[index % turfColors.length], smoothed, .012);
  }
  for (const line of lawn.faintTracks) {
    // The pale crossing in the aerial is a worn strip of turf.
    const points = line.map(project);
    const left = [], right = [];
    for (const [i, [x, z]] of points.entries()) {
      const before = points[Math.max(0, i - 1)];
      const after = points[Math.min(points.length - 1, i + 1)];
      const dx = after[0] - before[0], dz = after[1] - before[1];
      const length = Math.hypot(dx, dz);
      const halfWidth = i === 0 || i === points.length - 1 ? .28 : .83;
      left.push([x - dz / length * halfWidth, z + dx / length * halfWidth]);
      right.push([x + dz / length * halfWidth, z - dx / length * halfWidth]);
    }
    groundPatch(draft, "草坪中浅色磨痕", 0xb4b891, [...left, ...right.reverse()], .018);
  }
}

export function westLakeLawnFlowers(draft) {
  const bedRise = .025;
  for (const [index, bed] of lawn.beds.entries()) {
    const ring = bed.outline.map(project);
    groundPatch(draft, "沿园路低花境植床", index < 2 ? 0x909776 : 0x96a27e, ring, bedRise);
    drawShoreFlowerBed(draft, ring, (x, z) => lawnLevel(x, z) + bedRise, bed.variant, 131 + index);
  }
}

// Ground contacts traced from the ZJU West Creek Road plate. The roadside row,
// the two groups set back in the lawn, and the far bank leave three open sightlines.
const westCreekRow = [[-656,311],[-663,293],[-670,276],[-676,263],[-682,248],[-691,229],[-698,213],[-706,198],[-713,184]];
const lawnGroves = [
  [[-634,301],[-625,300],[-638,280],[-629,268],[-631,259],[-618,255],[-619,239],[-616,231],[-640,244],[-651,236],[-636,228]],
  [[-630,212],[-646,204],[-656,201],[-666,205],[-671,191],[-665,181],[-651,170],[-646,160],[-632,158],[-623,152],[-635,177]],
  [[-588,305],[-580,301],[-578,290],[-568,276],[-557,262],[-552,253]],
];
const mixedBorders = [
  {ring:[[-668,228],[-657,211],[-647,206],[-653,220],[-665,235]], colors:[0x798054,0x91a364,0xa7b671]},
  {ring:[[-646,231],[-645,216],[-642,210],[-637,213],[-638,224],[-639,238]],colors:[0x727652,0x8b8c60,0xa0a370]},
  {ring:[[-559,284],[-560,264],[-554,251],[-550,242],[-548,255],[-553,274]],colors:[0x667b59,0x7e956b,0x97a876]},
  {ring:[[-639,285],[-641,271],[-635,263],[-633,276],[-632,286]],colors:[0x79854e,0x8b9c5f,0xa0aa6b]},
  {ring:[[-665,196],[-665,181],[-656,170],[-651,173],[-658,183],[-656,197]],colors:[0x626f5b,0x788861,0x859768]},
];
function clippedBed(d,ring,colors,h) {
  const center=ring.reduce(([x,z],[u,v])=>[x+u/ring.length,z+v/ring.length],[0,0]);
  const rim=ring.flatMap(([x,z],i)=>{
    const [u,v]=ring[(i+1)%ring.length];return [.13,.69].map(t=>[x+(u-x)*t,z+(v-z)*t]);
  });
  const loop=(scale,rise)=>rim.map(([x,z],i)=>{
    x=center[0]+(x-center[0])*scale; z=center[1]+(z-center[1])*scale;
    return [x,lawnLevel(x,z)+rise*(1+.08*Math.sin(i*1.3)),z];
  });
  const layers=[loop(1,.065),loop(.98,h*.67),loop(.84,h),loop(.48,h*1.08)];
  for(let k=1;k<layers.length;k++)for(let i=0;i<rim.length;i++){
    const j=(i+1)%rim.length;
    d.quad("林缘混植灌丛",colors[k-1],layers[k-1][i],layers[k-1][j],layers[k][j],layers[k][i]);
  }
  const cap=layers.at(-1);
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(cap.map(([x,,z])=>new T.Vector2(x,z)),[]))
    d.triangle("林缘叶冠",colors[2],...([a,b,c].map(i=>d.frame(...cap[i]))));
}

export function westCreekBorders(d) {
  for(const [i,{ring,colors}] of mixedBorders.entries()) clippedBed(d,ring,colors,.66+.15*(i%3));
  // The two low bands inside the bend are purple and pale in the campus plate.
  // Their underlying mass carries across the lawn; single blossoms only read nearby.
  clippedBed(d,[[-682.2,230.7],[-681.5,226.4],[-678.1,222.8],[-674.5,219.9],[-676.6,224.1],[-679.1,228.7]],
    [0x626b57,0x7b706b,0x94818b],.44);
  clippedBed(d,[[-676,220.7],[-673.2,217.8],[-668.0,216.2],[-670.9,219.6],[-674.1,222.1]],
    [0x778454,0xa7a76d,0xc9c38a],.51);
}
export function westCreekTrees() {
  const trees=[];
  for(const [j,group] of [westCreekRow,...lawnGroves].entries())for(const [i,[x,z]] of group.entries()){
    if(!inWestLakeLawn(x,z) || lawn.trees.some(t=>{
      const p=project(t);return Math.hypot(p[0]-x,p[1]-z)<4.1;
    })) continue;
    trees.push({base:new T.Vector3(x,0,z),r:j===0?3.6+.5*(i%3):4.14+(i*3%5)*.39,
      seed:5107+j*83+i*13,leafType:j===1 && i%5===3?"deciduous":j===2 && i%6===2?"sweetgum":"broadleaf"});
  }
  return trees;
}
