// Keep the staging on the traced water and off the canteen's planted strip.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require=createRequire(import.meta.url);
const bundle=await require("esbuild").build({
  stdin:{resolveDir:fileURLToPath(new URL("../",import.meta.url)),contents:`
    export * as T from "three";
    export {architectureKit} from "../extreme-60/src/art.js";
    export {createRideVignettes} from "./ride-vignettes.js";
    export {ridingNetwork} from "./commute.js";
    export {insideRing} from "./survey.js";
    export {default as planting} from "./details/campus-planting.json";
    export {default as ground} from "./details/ground.json";
    export {default as route} from "./details/commute-route.json";`},
  bundle:true,format:"esm",platform:"node",write:false,
});
const {T,architectureKit,createRideVignettes,ridingNetwork:graph,insideRing,planting,ground,route} =
  await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

const art=new T.Group(), kit=architectureKit(), scenes=createRideVignettes(art,kit);
const birds=scenes.entry("egrets"), food=scenes.entry("breakfast");
for(const s of [birds,food]){
  assert(graph.route(route.start,s.start) && graph.route(s.start,route.end),"Scene approach is disconnected");
  assert(route.legs.some(([a,b])=>s.start[0]===a && s.start[1]===b),"Scene is not on the ordinary commute");
}
const lead=art.getObjectByName("桥栏白鹭"), perched=lead.position.clone();
birds.update(6,.25,false);
assert(lead.position.equals(perched),"Standing at the railing flushed the bird");
const advance=(scene,distance,seconds,moving)=>{for(let i=0;i<Math.ceil(seconds*60);i++)scene.update(distance,1/60,moving);};
advance(birds,6,1.5,true);
assert(lead.position.y>perched.y+.8);
advance(birds,12,5,false);
const scale=Math.SQRT1_2,c=Math.cos(Math.PI/6);
const toWorld=([x,y])=>new T.Vector2(c*x-.5*y/scale,-.5*x-c*y/scale);
const water=ground.zjg.roads.filter(([kind])=>kind==="stream").map(row=>row[2].map(toWorld));
const landing=new T.Vector2(lead.position.x,lead.position.z);
assert(water.some(line=>line.slice(1).some((b,i)=>{
  const a=line[i],dir=b.clone().sub(a),t=T.MathUtils.clamp(landing.clone().sub(a).dot(dir)/dir.lengthSq(),0,1);
  return a.clone().addScaledVector(dir,t).distanceTo(landing)<.9;
})) && Math.abs(lead.position.y-.073)<.001,"Bird landed outside the channel");
birds.update(50,.1,false);
assert(lead.position.equals(perched),"Leaving the reach did not restore the perch");

const slabs=art.getObjectByName("路缘备餐铺地").children[0], matrix=new T.Matrix4();
slabs.updateWorldMatrix(true,false);
slabs.getMatrixAt(0,matrix); // underlying plinth spans the complete serving apron
matrix.premultiply(slabs.matrixWorld);
const beds=planting.beds.filter(([id])=>id==="711").map(([,rings])=>rings);
for(let i=0;i<=32;i++) for(let j=0;j<=32;j++){
  const {x,z}=new T.Vector3(i/32-.5,0,j/32-.5).applyMatrix4(matrix);
  const map=[c*x-.5*z,scale*(-.5*x-c*z)];
  assert(!beds.some(rings=>rings.filter(r=>insideRing(map,r)).length%2),"Serving apron cuts across a planted bed");
}
const lid=art.getObjectByName("揭起的竹笼盖");
advance(food,20,2,true);assert.equal(lid.rotation.x,0);
advance(food,8,2,true);assert(lid.rotation.x>1);
const handle=lid.localToWorld(new T.Vector3(0,.123,-.28));
assert(handle.distanceTo(art.getObjectByName("搭在竹提手上的手").getWorldPosition(new T.Vector3()))<1e-5);
advance(food,8,6,false);assert.equal(lid.rotation.x,0);
advance(food,8,2,false);assert.equal(lid.rotation.x,0,"Cart kept reopening on a parked rider");
food.update(40,.1,true);advance(food,8,1,true);assert(lid.rotation.x>.8);
scenes.reset();assert(lead.position.equals(perched));assert.equal(lid.rotation.x,0);
scenes.dispose();art.traverse(o=>{if(o.isInstancedMesh)o.dispose();});kit.dispose();
console.log("Both cycling entries connect; egret landed in the channel; the breakfast apron clears the traced beds, lid meets the hand, and both scenes reset.");
