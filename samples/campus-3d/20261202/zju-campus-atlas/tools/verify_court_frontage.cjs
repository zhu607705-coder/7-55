const assert = require("node:assert/strict");

const helpers = `
import courtSurvey from "./details/marine-court-walls.json";
import { campusRoads as courtNetwork } from "./road-surface.js";
const frontageEdges = courtNetwork.edges.filter(edge => edge.site === "court-frontage");
function courtSurfaceAt(x,z) {
  const p = world.controls.target.clone().set(x,36,z);
  world.ray.set(p,p.clone().set(0,-1,0));
  const hit = world.mapHit();
  const feature=hit && world.ground.features.get(pickGround(hit));
  return {feature:feature?.name || hit?.object.userData.id, y:hit?.point.y};
}
function courtSurveyPoint([u,v]){
  const [left,north,step]=courtSurvey.frontage.frame;
  return [left+u*step,v*step-north];
}
window.courtPadScreen = index => {
  const bank=courtSurvey.banks[index], [left,top,step]=courtSurvey.frame;
  const [a,b,,d]=bank.ring;
  for (const u of [.28,.72,.4,.6]) for (const v of [.27,.73,.42,.58]) {
    const row=a.map((n,i)=>n+u*(b[i]-n)+v*(d[i]-n));
    const p=plan([left+row[0]*step,top-row[1]*step]);
    const at=world.controls.target.clone().set(p.x,.56,-p.y);
    const [x,y]=screen(at);
    if(document.elementFromPoint(x,y)!==world.renderer.domElement) continue;
    world.aimAt({clientX:x,clientY:y});
    if(world.ground.features.get(world.mapHit()?.object.parent.userData.groundId)?.name===bank.label+"场坪")
      return [x,y];
  }
  throw Error("No painted court visible in "+bank.label);
};
window.inspectCourtFrontage = () => {
  world.scene.updateMatrixWorld(true);
  const points=[];
  for(const {a,b,length} of frontageEdges) {
    const [x0,z0]=courtNetwork.nodes[a], [x1,z1]=courtNetwork.nodes[b];
    const steps=Math.ceil(length/2);
    for(let i=0;i<steps;i++){
      const t=(i+.5)/steps;
      const x=x0+(x1-x0)*t, z=z0+(z1-z0)*t;
      for(const off of [-.46,0,.46]){
        const dx=off*courtSurvey.frontage.width*(z1-z0)/length;
        const dz=off*courtSurvey.frontage.width*(x0-x1)/length;
        const hit=courtSurfaceAt(x+dx,z+dz);
        points.push([Math.round(x), off, hit.feature,hit.y]);
      }
    }
  }
  const ground=world.groundOnly;
  const furniture=world.root.getObjectByName("篮球场场上设施 #958");
  const yard=[[450,654],[258,668],[475,466],[570,619]].map(p=>courtSurfaceAt(...courtSurveyPoint(p)).feature);
  return {points,yard,ground,fixtures:furniture.visible,buildings:world.buildings.visible};
};
window.frontageScreen = (zone,near=false) => {
  const canvas=world.renderer.domElement;
  const here=near ? walk.actor.figure.position : null;
  const [targetX]=courtSurveyPoint([zone,612]);
  const options=[];
  for(const {a,b,length} of frontageEdges){
    for(let i=.5;i<Math.ceil(length);i++){
      const cursor=[a,b,i/Math.ceil(length)], [x,z]=courtNetwork.position(cursor);
      const p=world.controls.target.clone().set(x,.244,z);
      const screenPoint=screen(p), [sx,sy]=screenPoint;
      if(document.elementFromPoint(sx,sy)!==canvas)continue;
      if(near && (here.distanceTo(p)<2 || here.distanceTo(p)>6))continue;
      world.aimAt({clientX:sx,clientY:sy});
      const hit=world.mapHit();
      if(!hit || world.ground.features.get(pickGround(hit))?.name!=="球场南侧通道"
          || hit.point.distanceTo(p)>.15)continue;
      options.push({point:screenPoint,surface:[x,z],score:Math.abs(x-targetX)});
    }
  }
  options.sort((a,b)=>a.score-b.score);
  if (!options.length) throw Error("No visible frontage paving at the requested camera");
  return options[0];
};
window.traverseCourtRoad = both => {
  const path=[...world.ground.features.values()].find(f=>f.name==="球场南侧通道").walkPath;
  const ends=[[path[0],path[1],0],[path[path.length-2],path[path.length-1],1]];
  const trips=[];
  for (const end of (both ? ends : [ends[0]])) {
    walk.go(end,"球场南侧通道");
    if (!walk.legs) throw Error("Cannot start traversal");
    const length=walk.remaining;
    let ticks=0, lateral=0;
    while (walk.legs && ticks++<4000) {
      cancelAnimationFrame(walk.frame);
      walk.tick(walk.last+70);
      const {x,z}=walk.actor.figure.position;
      const nearest=courtNetwork.nearest(x,z,3,edge=>edge.site==="court-frontage",frontageEdges);
      if (!nearest) throw Error("Actor left the frontage");
      const [rx,rz]=courtNetwork.position(nearest);
      lateral=Math.max(lateral,Math.hypot(x-rx,z-rz));
    }
    const destination=walk.surface(end);
    trips.push({length,lateral,ticks,arrival:walk.actor.figure.position.distanceTo(destination),done:!walk.legs});
  }
  return trips;
};
`;

async function checkCourt(enter, touch) {
  const modes=[{viewport:{width:1380,height:830}}];
  if (touch) modes.push({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  for (const options of modes) {
    const page=await enter(options,"?view=court-road&layer=ground");
    const click=async locator=>options.hasTouch?locator.tap():locator.click();
    const tap=async ([x,y])=>options.hasTouch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
    for (const ground of [true,false]) {
      if (!ground) await click(page.locator("#mode3d"));
      const state=await page.evaluate(()=>inspectCourtFrontage());
      assert.equal(state.ground,ground);
      assert.equal(state.buildings,!ground);
      assert.equal(state.fixtures,!ground);
      const other=state.points.filter(([, ,name])=>name!=="球场南侧通道");
      const conflicts=other.filter(([, ,name])=>!["校园道路","支路","小径"].includes(name));
      assert.deepEqual(conflicts,[],"paving obscured in "+(ground?"ground":"model"));
      assert(other.length < state.points.length*.09, "other roads cover the marked corridor: "+JSON.stringify(other.slice(0,7)));
      if (ground) {
        assert.deepEqual(state.yard.slice(0,3),["海洋与计算中心楼 · 建筑基底","海洋与计算中心楼 · 建筑基底","两片篮球场间绿地"]);
        for (const [index,name] of ["篮球场西区场坪","篮球场东区场坪"].entries()) {
          await tap(await page.evaluate(i=>courtPadScreen(i),index));
          await page.waitForFunction(name=>document.getElementById("detailName").textContent===name,name);
          await click(page.locator("#close"));
        }
        const target=await page.evaluate(()=>frontageScreen(500));
        await tap(target.point);
        await page.waitForFunction(()=>document.getElementById("detailName").textContent==="球场南侧通道");
      }
      console.log(ground?"独立地表":"完整模型",state.points.length+" 个横断面采样",JSON.stringify(state.yard));
    }
    await click(page.locator("#walkToggle"));
    await page.waitForFunction(()=>cycleRead().active && !cycleRead().riding);
    const next=await page.evaluate(()=>frontageScreen(550,true));
    await tap(next.point);
    await page.waitForFunction(([x,z])=>{const p=cycleRead().location;return Math.hypot(p[0]-x,p[1]-z)<.55;},next.surface,{timeout:18000});
    const onFoot=await page.evaluate(()=>traverseCourtRoad(true));
    assert(onFoot[1].length>139 && onFoot[1].length<142);
    assert(onFoot.every(trip=>trip.done && trip.arrival<.02 && trip.lateral<.04),JSON.stringify(onFoot));
    await click(page.locator("#rideToggle"));
    await page.waitForFunction(()=>cycleRead().riding);
    const [ride]=await page.evaluate(()=>traverseCourtRoad(false));
    assert(ride.length>139 && ride.length<143 && ride.done && ride.arrival<1 && ride.lateral<1.7, JSON.stringify(ride));
    await click(page.locator("#rideToggle"));
    assert(!(await page.evaluate(()=>cycleRead())).active);
    await page.close();
  }
}
module.exports={helpers,checkCourt};
