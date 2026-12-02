const assert = require("node:assert/strict");

const helpers = `
import { DeliveryCrossing, truckShape } from "./delivery-crossing.js";
import { Box3 as YardBox, Matrix4 as YardMatrix, Raycaster as YardRay, Vector3 as YardPoint } from "three";
window.constructionGeometry = () => {
  const bay=world.commute.delivery, yard=bay.group.getObjectByName("河岸施工场地");
  const local=bay.group.clone();
  local.position.set(0,0,0); local.rotation.set(0,0,0); local.updateMatrixWorld(true);
  const grounds=local.getObjectByName(yard.name), bounds=new YardBox();
  // An AABB around a rotated batch can stick out beyond all its actual vertices.
  const matrix=new YardMatrix(), point=new YardPoint();
  grounds.traverse(o=>{
    if(!o.isMesh) return;
    const vertices=o.geometry.attributes.position;
    for(let i=0;i<(o.isInstancedMesh?o.count:1);i++) {
      if(o.isInstancedMesh){o.getMatrixAt(i,matrix);matrix.premultiply(o.matrixWorld);}
      else matrix.copy(o.matrixWorld);
      for(let j=0;j<vertices.count;j++) bounds.expandByPoint(point.fromBufferAttribute(vertices,j).applyMatrix4(matrix));
    }
  });
  const load=local.getObjectByName("敞斗内的砂石");
  const gravel=new YardBox().setFromBufferAttribute(load.geometry.attributes.position).applyMatrix4(load.matrix);
  // The sweeper used for collisions is rectangular. Sample across the full truck at cab and bed heights.
  let gateOpen=true;
  for(const z of [-1.07,0,1.07]) for(const y of [.47,1.5,2.38]) {
    const across=new YardRay(new YardPoint(0,y,z),new YardPoint(1,0,0),2.85,13);
    if(across.intersectObject(grounds,true).length) gateOpen=false;
  }
  const canalAt=x=>{
    const start=bay.group.localToWorld(new YardPoint(x,12,0));
    const down=new YardRay(start,new YardPoint(0,-1,0));
    return down.intersectObject(world.ground.root,true).some(hit=>world.ground.features.get(pickGround(hit))?.name==="水道");
  };
  const stems=world.root.getObjectByName("绿地 · 树干");
  let treesInside=0;
  for(let i=0;i<stems.count;i++) {
    stems.getMatrixAt(i,matrix);
    point.setFromMatrixPosition(matrix).applyMatrix4(stems.matrixWorld);
    bay.group.worldToLocal(point);
    if(point.x>3.62 && point.x<15.65 && point.z> -14.1 && point.z<13.85) treesInside++;
  }
  const arm=yard.getObjectByName("挖机动臂主销"), flag=yard.getObjectByName("指挥手旗");
  const actual=[arm.rotation.x,flag.rotation.z,yard.getObjectByName("伸缩活塞杆").scale.y];
  bay.parkExport(local);
  const parked=[grounds.getObjectByName(arm.name).rotation.x,grounds.getObjectByName(flag.name).rotation.z,
    grounds.getObjectByName("伸缩活塞杆").scale.y];
  const projected=["履带挖掘机","在建混凝土框架与脚手架","成垛的预制排水管","便门前的挖土警示牌"].map(name=>{
    const obj=yard.getObjectByName(name);
    const center=new YardBox().setFromObject(obj).getCenter(new YardPoint()).project(world.camera);
    return [center.x,center.y,center.z];
  });
  return {min:bounds.min.toArray(),max:bounds.max.toArray(),gravelWidth:[gravel.min.z,gravel.max.z],
    gateOpen,treesInside,canalOutside:canalAt(19)&&!canalAt(15.9),actual,parked,projected};
};
function stepDelivery(dt=1/40) {
  cancelAnimationFrame(walk.frame);
  walk.tick(walk.last+dt*1000);
  cancelAnimationFrame(walk.frame);
  walk.frame=0;
}
function deliveryState() {
  const truck = walk.rideEvents.truck, pos = walk.actor.figure.position;
  return {phase:truck.phase, z:deliverySite.roadZ(pos), x:deliverySite.roadX(pos), rear:truck.rear,
    time:truck.time, clock:truck.clock, speed:walk.rideSpeed, remaining:walk.remaining,
    waited:!!truck.waited, bypass:!!truck.detour, outcome:truck.outcome, target:walk.name,
    status:walk.status.textContent, ink:!!world.campusInk};
}
window.prepareDelivery=() => {
  // May start at the library or at the ordinary direct entry, both use the same destination.
  for(let i=0;i<1800;i++) {
    stepDelivery(.07);
    const s=deliveryState();
    if(s.phase==="blocked" && s.waited && s.speed<.05) {
      world.scene.updateMatrixWorld(true); world.camera.updateMatrixWorld(true);
      return s;
    }
  }
  throw Error("Bike did not stop for the truck: "+JSON.stringify(deliveryState()));
};
window.advanceDelivery=(frames,dt) => {
  for(let i=0;i<frames;i++) stepDelivery(dt);
  return deliveryState();
};
window.deliveryPick=kind => {
  const r=world.host.getBoundingClientRect();
  world.scene.updateMatrixWorld(true); world.camera.updateMatrixWorld(true);
  function test(p, expected) {
    const [x,y] = screen(p);
    if(x<r.left||x>r.right||y<r.top||y>r.bottom||document.elementFromPoint(x,y)!==world.renderer.domElement) return null;
    world.aimAt({clientX:x,clientY:y});
    const hit=world.mapHit();
    return expected(hit) ? [x,y] : null;
  }
  if(kind==="truck") {
    const vehicle=world.commute.delivery.truck;
    for(const x of [-2.65,-1,0,-3.80,-3.93,1.9]) for(const h of [1.88,2.35,1.23,.8]) for(const z of [-.89,.89,0]) {
      const pt=vehicle.localToWorld(world.controls.target.clone().set(x,h,z));
      const pick=test(pt,hit=>hit?.object.userData.id==="ride-delivery-truck");
      if(pick) return pick;
    }
  } else {
    for(const z of [-3.7,-2.8,-2.1,-1,.5,2.8,4,6,-4.5]) for(const side of [2.35,2.47,2.16,2.60]) {
      const hit=shoulderDeck(shoulderSection(deliverySite.station+z,side));
      if(shoulderColor(hit)!==shoulderGray) continue;
      const pick=test(hit.point,h=>h?.point.distanceTo(hit.point)<.05 && world.ground.features.get(pickGround(h))?.walkPath);
      if(pick) return pick;
    }
  }
  throw Error("No visible "+kind+" in the street-level camera: "+JSON.stringify(deliveryState()));
};
window.finishDelivery=() => {
  let clearance=Infinity, samples=0, onGray=0, gap=0, minBodyClear=Infinity, resumedAt=null;
  const phases = new Set();
  for(let i=0;i<800;i++) {
    stepDelivery(1/40);
    const s=deliveryState();
    phases.add(s.phase);
    if (s.speed>.35 && resumedAt===null) resumedAt=s.phase;
    if (Math.abs(s.z)<1.13 && s.rear<-.82) {
      clearance=Math.min(clearance,s.rear-(s.x+.35)); samples++;
      for (const t of tyreContacts()) {
        if(t.color===shoulderGray) onGray++;
        gap=Math.max(gap,Math.abs(t.gap));
      }
    }
    if (Math.abs(s.z)<1.98) minBodyClear=Math.min(minBodyClear,s.rear-(s.x+.35));
    if (s.z>13) return {...s,clearance,samples,onGray,gap,minBodyClear,resumedAt, phases:[...phases]};
  }
  throw Error("Bike never passed the delivery bay: "+JSON.stringify(deliveryState()));
};
window.deliveryInkFrame = async () => {
  cancelAnimationFrame(walk.frame); walk.frame=0;
  world.invalidate();
  await new Promise(requestAnimationFrame);
  return {error:world.renderer.getContext().getError(),ink:!!world.campusInk};
};
window.deliveryLive=deliveryState;
window.resumeDeliveryClock=()=>walk.wake();
window.parkedAfterExit=()=>({
  cycling:walk.riding, ink:!!world.campusInk, rear:world.commute.delivery.truck.position.x-4.04,
  reversing:world.commute.delivery.truck.getObjectByName("白色倒车灯").visible,
});
window.deliveryLampTrace=()=>{
  const bay=world.commute.delivery, t=bay.truck;
  const amber=t.getObjectByName("同步闪烁的琥珀色双闪"), white=t.getObjectByName("白色倒车灯");
  const previous=walk.rideEvents.truck.phase, trace=new Map();
  if(previous!=="parked") throw Error("did not enter at the approach");
  for(let i=0; i<240; i++){
    stepDelivery(.125);
    const s=deliveryState();
    if (!trace.has(s.phase)) trace.set(s.phase,{amber:new Set(),white:new Set(),min:Infinity,max:-Infinity});
    const phase=trace.get(s.phase), rear=t.position.x-4.04;
    phase.amber.add(amber.visible);phase.white.add(white.visible);
    phase.min=Math.min(phase.min,rear);phase.max=Math.max(phase.max,rear);
    if(Math.abs(rear-s.rear)>.0001) throw Error("render and collision have different rear bumper positions");
    if(s.phase==="clear") break;
  }
  return [...trace].map(([name,s])=>({name, min:s.min,max:s.max,amber:[...s.amber],white:[...s.white]}));
};
window.deliverySafety=()=>{
  const cursor=deliverySite.cursor(0), w=world.controls.target.clone();
  function point(x,z) {
    return w.clone().set(deliverySite.x+x*deliverySite.dz+z*deliverySite.dx, deliverySite.y,
      deliverySite.z-x*deliverySite.dx+z*deliverySite.dz);
  }
  const truck=new DeliveryCrossing({pose(){}});
  const under=point(-1.18,0), up=point(-1.18,14);
  truck.update(cursor,0,up);
  for(let i=0; i<70;i++) truck.update(cursor,.25,under);
  const stalled=truck.rear;
  for(let i=0;i<12;i++) truck.update(cursor,.25,up);
  const laneFraction=truck.travelFraction(cursor,point(-1.18,8),point(-1.18,-8));
  const outsideFraction=truck.travelFraction(cursor,point(-2.35,8),point(-2.35,-8));
  const reverse=truck.limits(cursor,point(-1.18,8),point(-1.18,7.75));
  const away=truck.limits(cursor,point(-1.18,8),point(-1.18,8.5));
  const divertedAway=truck.chooseShoulder(cursor,point(-1.18,8),deliverySite.cursor(20));
  truck.chooseShoulder(cursor,point(-1.18,8),cursor);
  const mid=point(-1.18,0); truck.offset(cursor,mid);
  return {stalled, minRear:truckShape.extended, final:truck.rear,laneFraction,outsideFraction, reverse,away,divertedAway,
    reverseDetour:deliverySite.roadX(mid),direction:truck.direction};
};
`;

async function checkDelivery(enter, mobile = true) {
  const direct = "?tools=1&activity=ride&encounter=truck";
  const cases = [[false,"truck"],[false,"shoulder"]];
  if (mobile) cases.push([true,"truck"],[true,"shoulder"]);
  for (const [touch,choice] of cases) {
    const options = touch ? {viewport:{width:844,height:390},isMobile:true,hasTouch:true} : {viewport:{width:1280,height:800}};
    const fromLibrary=!touch && choice==="truck";
    const page=await enter(options,fromLibrary ? "?activity=ride" : direct);
    try {
      const stopped=await page.evaluate(()=>prepareDelivery());
      assert(stopped.ink && stopped.target==="东区大食堂" && Math.abs(stopped.z+5.6)<.12,JSON.stringify(stopped));
      const hold=await page.evaluate(()=>advanceDelivery(15,1/40));
      assert(Math.abs(hold.z-stopped.z)<.015 && Math.abs(hold.remaining-stopped.remaining)<.015 && hold.time>stopped.time);
      const xy=await page.evaluate(c=>deliveryPick(c),choice);
      if(touch) await page.touchscreen.tap(...xy); else await page.mouse.click(...xy);
      const selected=await page.evaluate(()=>deliveryLive());
      assert.equal(selected.bypass,choice==="shoulder");
      const passed=await page.evaluate(()=>finishDelivery());
      assert(passed.minBodyClear>=-.012 && passed.target==="东区大食堂",JSON.stringify(passed));
      if(choice==="shoulder") {
        assert(passed.samples>=6 && passed.onGray===2*passed.samples && passed.gap<.03,JSON.stringify(passed));
        assert(passed.clearance>.15 && passed.outcome==="路肩绕车" && passed.resumedAt==="blocked",JSON.stringify(passed));
      } else {
        assert.equal(passed.outcome,"停车等货车");
        assert(["clearing","clear"].includes(passed.resumedAt));
      }
      const gl=await page.evaluate(()=>deliveryInkFrame());
      assert.deepEqual(gl,{error:0,ink:true});
      const arrival=await page.evaluate(()=>{cycleTicks(2000); return cycleRead().status;});
      assert(arrival.includes("已到达东区大食堂") && arrival.includes(passed.outcome+"1次"),arrival);
      console.log("Delivery",touch?"touch":"mouse",choice,{stop:stopped.z, release:passed.resumedAt, tyreSamples:passed.onGray, clearance:passed.clearance, gap:passed.gap,arrival});
    } finally {await page.close();}
  }
  const page=await enter({viewport:{width:1280,height:800}},direct);
  try {
    await page.goto(new URL("?tools=1&view=worksite",page.url()).href);
    const site=await page.evaluate(()=>constructionGeometry());
    assert(site.min[0]>=2.90 && site.max[0]<16.1 && site.gateOpen && site.canalOutside,JSON.stringify(site));
    assert.equal(site.treesInside,0,"Street tree inside the fenced worksite");
    assert(site.gravelWidth[0]>-.834 && site.gravelWidth[1]<.834);
    assert(site.projected.every(([x,y,z])=>Math.abs(x)<.97 && Math.abs(y)<.97 && Math.abs(z)<1));
    assert.deepEqual(site.actual,site.parked);
    await page.locator("#rideToggle").click();
    assert((await page.evaluate(()=>deliveryLive())).z < -27);
    await page.evaluate(()=>prepareDelivery());
    const backing=await page.evaluate(()=>constructionGeometry());
    assert(backing.actual[0]<-.19 && backing.actual[1]<-1.5 && Math.abs(backing.actual[2]-site.parked[2])>.03);
    assert.deepEqual(backing.parked,site.parked);
    assert(backing.gateOpen);
    console.log("Construction gate, canal, aggregate, signal flag, excavator ram and parked export passed.");
    await page.goto(new URL(direct,page.url()).href);
    const lamps=await page.evaluate(()=>deliveryLampTrace());
    for (const phase of ["warning","backing","blocked","clearing"]) {
      const light=lamps.find(f=>f.name===phase);
      assert.equal(light.amber.length,2,phase);
      assert.deepEqual(light.white,[phase!=="clearing"],phase);
    }
    const parked=lamps.find(p=>p.name==="clear"), blocked=lamps.find(p=>p.name==="blocked");
    assert(parked.min>2.9 && blocked.min<-.8 && blocked.min> -1.8 && blocked.max===blocked.min);
    const safety=await page.evaluate(()=>deliverySafety());
    assert(safety.stalled>-1.18+.35 && safety.direction===-1 && Math.abs(safety.final-safety.minRear)<.0001,JSON.stringify(safety));
    assert(safety.laneFraction>0 && safety.laneFraction<.5 && safety.outsideFraction===1);
    assert(safety.reverse.speed<5 && !safety.away && !safety.divertedAway && Math.abs(safety.reverseDetour+2.35)<.005);
    await page.reload();
    const incoming=await page.evaluate(()=>{
      let s=deliveryLive();
      while(s.z < -18) s=advanceDelivery(1,.05);
      return s;
    });
    const earlyTruck=await page.evaluate(()=>deliveryPick("truck"));
    await page.mouse.click(...earlyTruck);
    const earlyStop=await page.evaluate(()=>{
      let s=deliveryLive();
      for(let i=0;i<400 && (!s.waited || s.speed>.01);i++) s=advanceDelivery(1,.025);
      return s;
    });
    assert(earlyStop.waited && earlyStop.z < -6.2 && earlyStop.z > incoming.z,JSON.stringify(earlyStop));
    assert.equal((await page.evaluate(()=>finishDelivery())).outcome,"停车等货车");
    await page.reload();
    const held=await page.evaluate(()=>prepareDelivery());
    // Put the real animation clock back before clicking Stop.
    await page.evaluate(()=>resumeDeliveryClock());
    await page.locator("#walkStop").click();
    await page.waitForFunction(clock=>deliveryLive().clock>clock+.15,held.clock);
    const cleared=await page.evaluate(()=>advanceDelivery(100,.125));
    assert(cleared.phase==="clear" && Math.abs(cleared.z-held.z)<.03 && !cleared.outcome);
    const truckPixel=await page.evaluate(()=>deliveryPick("truck"));
    await page.mouse.click(...truckPixel);
    assert.equal((await page.evaluate(()=>finishDelivery())).outcome,"停车等货车");
    await page.locator("#rideToggle").click();
    const exit=await page.evaluate(()=>parkedAfterExit());
    assert(!exit.cycling && exit.ink && exit.rear>2.9 && !exit.reversing);
    console.log("Delivery lamps, backing yield, swept contact from the reverse approach, manual Stop, resume and exit passed.");
  } finally {await page.close();}
}
module.exports={helpers,checkDelivery};
