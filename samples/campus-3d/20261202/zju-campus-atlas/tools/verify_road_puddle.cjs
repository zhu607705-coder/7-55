const assert = require("node:assert/strict");

const helpers = `
import { buildRoadPuddle as makeWaterTest } from "./road-puddle.js";
import { Group as WaterGroup } from "three";
function visibleWaterTrails() {
  const group=world.commute.delivery.group.getObjectByName("轮胎溅水");
  return group.children.filter(m=>m.visible && (m.geometry.drawRange.count>0 || m.children[0]?.count>0));
}
window.waterTrace=(until,dt)=>{
  const bay=world.commute.delivery, surface=bay.group.getObjectByName("静水面");
  surface.updateWorldMatrix(true,false);
  const ray=new YardRay(), point=new YardPoint(), down=new YardPoint(0,-1,0), matrix=new YardMatrix();
  const firstWet=[null,null], firstSpray=[null,null], peak=[0,0];
  const truckWheels=new Set(), names=["前轮拨水","后轮拨水"];
  let stoppedQuiet=false, exported=false, exportBlock=false, left=0, right=0;
  for (let i=0;i<2400;i++) {
    stepDelivery(dt);
    const s=deliveryState(), visible=visibleWaterTrails();
    const time=(i+1)*dt;
    for (let n=0;n<2;n++) {
      walk.actor.tyreContact(n,point);
      point.y+=1;
      ray.set(point,down);
      // Intersect the actual rendered water triangles, independent of the tyre's contact detector.
      if (firstWet[n]===null && ray.intersectObject(surface,false).length) firstWet[n]=time;
      const m=visible.find(o=>o.name===names[n]);
      if (!m) continue;
      if (firstSpray[n]===null) firstSpray[n]=time;
      const g=m.geometry;
      if (g.drawRange.count>g.attributes.position.count) throw Error("spray buffer overflow");
      for (let v=0;v<g.drawRange.count;v++) peak[n]=Math.max(peak[n],g.attributes.position.getY(v));
      const droplets=m.getObjectByName("飞散的水滴"), tyreX=deliverySite.roadX(point);
      for (let j=0;j<droplets.count;j++) {
        droplets.getMatrixAt(j,matrix);
        const e=matrix.elements;
        peak[n]=Math.max(peak[n],e[13]);
        left=Math.max(left,tyreX-e[12]);right=Math.max(right,e[12]-tyreX);
      }
    }
    for (const m of visible) if (m.name.startsWith("工程车轮")) truckWheels.add(m.name);
    if (s.phase==="blocked" && s.time>1.15 && !s.bypass) {
      if (visible.length) throw Error("a stopped tyre is making fresh spray");
      stoppedQuiet=true;
    }
    if (!exportBlock && visible.length && firstSpray[0]!==null) {
      const copy=bay.group.clone();
      bay.parkExport(copy);
      exported=!!copy.getObjectByName("静水面") && !copy.getObjectByName("轮胎溅水");
      exportBlock=true;
    }
    if (s.z>until) return {firstWet,firstSpray,peak,truckWheels:[...truckWheels],stoppedQuiet,exported,
      live:visible.map(m=>m.name),outcome:s.outcome,z:s.z,left,right};
  }
  throw Error("ride did not cross the requested station");
};
window.waterStill=()=>({live:visibleWaterTrails().length,water:!!world.commute.delivery.group.getObjectByName("静水面")});
window.pickWetRoad=()=>{
  world.scene.updateMatrixWorld(true);world.camera.updateMatrixWorld(true);
  const gate=world.commute.delivery.group, surface=gate.getObjectByName("静水面");
  for (const z of [.8,.55,.25,0]) for (const x of [-1.05,-.85,-.64,-.38]) {
    const wet=gate.localToWorld(new YardPoint(x,surface.position.y,z));
    const [sx,sy]=screen(wet);
    if (document.elementFromPoint(sx,sy)!==world.renderer.domElement) continue;
    world.aimAt({clientX:sx,clientY:sy});
    const hit=world.mapHit();
    if (hit && hit.point.distanceTo(wet)<.14 && world.ground.features.get(pickGround(hit))?.walkPath)
      return [sx,sy];
  }
  throw Error("Cannot click the road through the visible pool");
};
// Hold tyre speed and heading constant to compare the same piece of water in both directions.
window.waterAtSpeed=(speed,direction,fxTier=0)=>{
  const parent=new WaterGroup(), surface=makeWaterTest(parent,deliverySite,new WaterGroup(),[]);
  const dt=1/30, axle=new YardPoint(), matrix=new YardMatrix();
  const start=direction>0 ? -4.7 : 2.7;
  let z=start, rings=false, maxDrops=0, height=0;
  function at(offset,p) {
    const along=z+offset*direction, side=-1.18, s=deliverySite;
    return p.set(s.x+along*s.dx+side*s.dz,s.y,s.z+along*s.dz-side*s.dx);
  }
  const probe={figure:new WaterGroup(),tyreContact:(i,target)=>at(i ? -.5 : .5,target)};
  for (let distance=0;distance<=7.5;distance+=speed*dt) {
    z=start+direction*distance;
    probe.figure.position.copy(at(0,axle));
    surface.update(probe,dt,true,fxTier);
    const tracks=parent.getObjectByName("轮胎溅水");
    for (const track of tracks.children) if (track.visible) {
      if (track.geometry.drawRange.count) rings=true;
      const beads=track.getObjectByName("飞散的水滴");
      maxDrops=Math.max(maxDrops,beads.count);
      for (let j=0;j<beads.count;j++) {
        beads.getMatrixAt(j,matrix);
        height=Math.max(height,matrix.elements[13]);
      }
    }
  }
  surface.dispose();
  return {rings,maxDrops,height};
};
`;

async function checkPuddle(enter, mobile) {
  const entry="?activity=ride&encounter=truck";
  const p=await enter({viewport:{width:1280,height:800}},entry);
  try {
    const [slow,fast]=await p.evaluate(()=>[waterAtSpeed(.45,1),waterAtSpeed(7.2,-1)]);
    assert(slow.rings && slow.maxDrops===0);
    assert(fast.rings && fast.maxDrops>0 && fast.height>.4);
    for (const dt of [1/60,.20]) {
      if (dt>.1) await p.reload();
      const pass=await p.evaluate(step=>waterTrace(12,step),dt);
      for (const i of [0,1]) {
        assert(pass.firstWet[i]!==null && pass.firstSpray[i]!==null,JSON.stringify(pass));
        assert(Math.abs(pass.firstWet[i]-pass.firstSpray[i])<=dt+.001);
        assert(pass.peak[i]>.25 && pass.peak[i]<.95);
      }
      assert(pass.firstSpray[1]>pass.firstSpray[0],"front and rear must displace water separately");
      assert(pass.truckWheels.length===2 && pass.stoppedQuiet && pass.exported,JSON.stringify(pass));
      assert(pass.left>.40 && pass.right>.40,"droplets must travel out on both sides");
      assert.deepEqual(pass.live,[]);
      assert.equal(pass.outcome,"停车等货车");
      console.log("Tyre contacts, spray and dry-out",dt,pass);
    }
    await p.reload();
    await p.evaluate(()=>waterTrace(-1.6,.025));
    await p.locator("#walkStop").click();
    const rested=await p.evaluate(()=>{
      const z=deliveryLive().z;
      advanceDelivery(60,.025);
      return {drift:Math.abs(deliveryLive().z-z),...waterStill()};
    });
    assert(rested.drift<.015 && rested.live===0 && rested.water,JSON.stringify(rested));
    const before=await p.evaluate(()=>deliveryLive().z);
    const wetPixel=await p.evaluate(()=>pickWetRoad());
    await p.mouse.click(...wetPixel);
    const after=await p.evaluate(()=>advanceDelivery(90,1/40).z);
    assert(after>before+.8,"clicking the water should take the bicycle onto the wet road");
    await p.locator("#rideToggle").click();
    assert.deepEqual(await p.evaluate(()=>waterStill()),{water:true,live:0});
    // Re-enter on the same map after a stop in the water.
    await p.locator("#rideToggle").click();
    assert.equal((await p.evaluate(()=>waterTrace(5,.04))).peak.filter(h=>h>.25).length,2);
    assert.deepEqual(await p.evaluate(()=>deliveryInkFrame()),{error:0,ink:true});
  } finally { await p.close(); }

  const q=await enter(mobile ? {viewport:{width:844,height:390},hasTouch:true,isMobile:true}
    : {viewport:{width:1024,height:768}},entry);
  try {
    await q.evaluate(()=>prepareDelivery());
    const pick=await q.evaluate(()=>deliveryPick("shoulder"));
    if (mobile) await q.touchscreen.tap(...pick); else await q.mouse.click(...pick);
    const dry=await q.evaluate(()=>waterTrace(12,1/40));
    assert.deepEqual(dry.firstWet,[null,null],"the bypass must miss the rendered water");
    assert.deepEqual(dry.peak,[0,0],"the dry shoulder made bicycle spray");
    assert.equal(dry.outcome,"路肩绕车");
    if (mobile) {
      const button=q.locator("#rideToggle");
      await button.tap();
      await button.tap();
      const splash=await q.evaluate(()=>waterTrace(-.5,.035));
      assert(splash.peak.every(h=>h>.25) && splash.live.includes("后轮拨水"));
    }
    assert.deepEqual(await q.evaluate(()=>deliveryInkFrame()),{error:0,ink:true});
    console.log("Stopped in water, exit/re-entry and dry shoulder passed",mobile?"with touch":"with mouse");
  } finally { await q.close(); }
}
module.exports={helpers,checkPuddle};
