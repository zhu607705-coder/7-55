// Rays originate on the actual sides the cyclist passes, not in an isolated model viewer.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require=createRequire(import.meta.url);
const {outputFiles}=await require("esbuild").build({stdin:{
  resolveDir:fileURLToPath(new URL("../",import.meta.url)), contents:`
    export * as T from "three";
    export { CampusWorld, plan } from "./world.js";
    export { expandComponents } from "./mesh-draft.js";
    export { refineWest } from "./district-west-models.js";
    export { walkSegments } from "./ground.js";
    export { campusRoads } from "./road-surface.js";
    export { ridingNetwork } from "./commute.js";
    export { default as atlas } from "./atlas.json";
    export { default as plaza } from "./details/east-dining-plaza.json";
    export { default as survey } from "./details/roof-survey.json";
  `},platform:"node",bundle:true,format:"esm",write:false});
const {T,CampusWorld,plan,expandComponents,refineWest,walkSegments,campusRoads,ridingNetwork,atlas,plaza,survey}=
  await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
const world = (p,y=0)=>{const v=plan(p);return new T.Vector3(v.x,y,-v.y);};
const ctx=Object.assign(Object.create(CampusWorld.prototype),{
  key:"zjg",buildings:new T.Group(),root:new T.Group(),pickables:[],materials:new Map(),
  approaches:walkSegments(),entranceViews:new Map(),detailBounds:new Map(),streetApproaches:new Map(),
  bands:[],shadowVertices:[],roofLines:[],
});
function build(id) {
  const f=atlas.zjg.objects.find(f=>f.id===id);
  ctx.feature(f);
  const model=ctx.buildings.children.at(-1);
  if (id!=="711") refineWest(f,model,ctx,world);
  expandComponents(model,ctx);
  model.updateWorldMatrix(true,true);
  return model;
}
const hall=build("711"), meshes=hall.children.filter(o=>o.isMesh), ray=new T.Raycaster();
const outer=survey["711"].footprints[0][0].map(p=>world(p));
const visibleThrough=hall.getObjectByName("北侧临窗餐位玻璃");
assert(visibleThrough?.material.transparent && !visibleThrough.material.depthWrite);
assert(hall.getObjectByName("南广场青玻璃雨篷")?.material.transparent);
function cast(edge,u,y,dir,objects,shift=-.9){
  const a=outer[edge],b=outer[edge+1],origin=a.clone().lerp(b,u).addScaledVector(dir,shift).setY(y);
  ray.set(origin,dir);ray.far=9;return ray.intersectObjects(objects,false)[0];
}
const inn=(edge,side)=>{
  const delta=outer[edge+1].clone().sub(outer[edge]).normalize();
  return new T.Vector3(-delta.z,0,delta.x).multiplyScalar(side);
};
const north=inn(2,1), opaque=meshes.filter(o=>!o.material.transparent);
const seen=new Set();
for(let u=.015;u<1;u+=.003)for(const y of [.79,.92,1.13,1.75]) {
  const window=cast(2,u,y,north,[visibleThrough]);
  if(!window)continue;
  const solid=cast(2,u,y,north,opaque);
  if(solid && solid.distance-window.distance>.7)seen.add(solid.object.name);
}
for (const part of ["餐桌台面","弯背餐椅","餐厅内墙护板"])
  assert(seen.has(part),"A clear north sash must actually see "+part);
const south=inn(6,1);
const layers=new Set();
for(let u=.51;u<.97;u+=.006) {
  const hit=cast(6,u,1.65,south,opaque);
  if(hit && hit.distance>5) layers.add(hit.object.name);
}
assert(layers.has("广场双扇玻璃门") && layers.has("南侧后退玻璃厅"),"Southern colonnade has no recessed interior view");
const path=campusRoads.nearest(...plaza.lookFrom,.1,e=>e.site==="east-dining-plaza");
assert(path && campusRoads.route(campusRoads.places["711"],path));
assert(!ridingNetwork.edges.some(e=>e.site==="east-dining-plaza"),"Pedestrian plaza must not become a cycle shortcut");
for(const [id,feature] of [["1217","双窄窗间砖芯"],["1213","方院环廊挑梁"]]){
  const model=build(id), parts=model.children.map(o=>o.name);
  assert(parts.includes(feature));
  assert(parts.some(n=>n.includes("退入式入口玻璃门")));
  assert(parts.includes("路边港湾停车铺地"));
}
console.log("澄月宿舍和食堂分栋识别；东区北侧窗外可见桌面、椅背和内墙，南廊可见后退的门；南广场接步行路网且不纳入骑行。");
