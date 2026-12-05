// Exercise the public controls; the probe reads poses and projects the actual doorway onto the canvas.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const {chromium} = require("playwright");
const base = process.argv[2] || "http://127.0.0.1:8794/";
const output = process.argv[3];
const probe = `
import {componentAtHit as courtPart} from "./mesh-draft.js";
import {yuhuPoint as surveyPoint} from "./yuhu-site.js";
import {campusRoads as feet} from "./road-surface.js";
import {ridingNetwork as bike} from "./commute.js";
import courtSurvey from "./details/yuhu-forecourt.json";
window.photoLandmarks=()=>{
  const film=(point,y)=>{const p=surveyPoint(point,y).project(world.camera); return [(1+p.x)/2,(1-p.y)/2]};
  const pick=(u,v)=>{
    const rect=world.renderer.domElement.getBoundingClientRect();
    world.aimAt({clientX:rect.left+u*rect.width,clientY:rect.top+v*rect.height});
    return world.mapHit()?.object.userData.id;
  };
  return {
    nearTree:film(courtSurvey.treePits.find(([u,v])=>u===402 && v===467),.48),
    stripeEnd:film(courtSurvey.redBands[0][courtSurvey.redBands[0].length-1],.26),
    leftFacade:pick(.06,.49), rightFacade:pick(.92,.40),
    cameraOffset:world.camera.position.distanceTo(surveyPoint(courtSurvey.photo.station,1.64+.255)),
  };
};
window.courtState=()=>{
  const [a,b]=walk.cursor, p=walk.actor.figure.position, edge=walk.network.links[a].get(b);
  const dest=walk.network.places["1150"];
  const [x,z]=walk.network.position(dest);
  return {x:p.x,z:p.z,h:p.y,riding:walk.riding,street:world.eyeLevel,site:edge.site,
    moving:!!walk.legs,speed:walk.rideSpeed,doorDistance:Math.hypot(x-p.x,z-p.z)};
};
window.courtAim=(uv=[415.7,337.4])=>{
  const door=surveyPoint(uv,1.82);
  const cam=world.camera, dir=cam.getWorldDirection(door.clone()), to=door.clone().sub(cam.position);
  const delta=Math.atan2(to.x,to.z)-Math.atan2(dir.x,dir.z);
  const rect=world.renderer.domElement.getBoundingClientRect();
  const dx=-Math.atan2(Math.sin(delta),Math.cos(delta))*rect.height/(2*Math.PI);
  const ndc=door.clone().project(cam);
  const x=rect.left+(ndc.x+1)*rect.width/2,y=rect.top+(1-ndc.y)*rect.height/2;
  world.aimAt({clientX:x,clientY:y});
  const hit=world.mapHit();
  return {dx,x,y,part:hit && (courtPart(hit)||hit.object.name),id:hit?.object?.userData?.id};
};
window.treeWalkPoint=uv=>{
  const target=surveyPoint(uv,.255), cam=world.camera;
  const rect=world.renderer.domElement.getBoundingClientRect(), ndc=target.clone().project(cam);
  const x=rect.left+(ndc.x+1)*rect.width/2,y=rect.top+(1-ndc.y)*rect.height/2;
  world.aimAt({clientX:x,clientY:y});
  const hit=world.mapHit();
  const actor=walk.actor.figure.position;
  function snapDistance(net) {
    const c=net.nearest(target.x,target.z,30); if(!c) return null;
    const [px,pz]=net.position(c);return Math.hypot(px-target.x,pz-target.z);
  }
  return {x,y,gap:hit?.point.distanceTo(target),feet:snapDistance(feet),bike:snapDistance(bike),
    remaining:Math.hypot(actor.x-target.x,actor.z-target.z),moving:!!walk.legs};
};
`;
(async()=>{
  const bundle=Buffer.from(await (await import("./build.mjs")).bundle(probe));
  const browser=await chromium.launch({channel:"chrome",args:["--mute-audio","--use-angle=metal","--enable-unsafe-swiftshader"]});
  try {
    if(output) await fs.mkdir(output,{recursive:true});
    const p=await browser.newPage({viewport:{width:1040,height:620}});
    const errors=[]; p.on("pageerror",e=>errors.push(e.message));
    await p.route(/atlas\.bundle\.js/,r=>r.fulfill({contentType:"text/javascript",body:bundle}));
    const read=()=>p.evaluate(()=>window.courtState());
    const snapshot=async name=>{if(output) await p.screenshot({path:path.join(output,name+".jpg"),quality:88})};
    async function face(uv) {
      const {dx}=await p.evaluate(uv=>window.courtAim(uv),uv);
      await p.mouse.move(520,325);await p.mouse.down();
      await p.mouse.move(520+dx,325,{steps:16});await p.mouse.up();
      return p.evaluate(uv=>window.courtAim(uv),uv);
    }
    const url=new URL(base);
    // 350 × 120 is the native crop of the university photograph X38n_b(1).
    await p.setViewportSize({width:1050,height:360});
    url.search="?view=yuhu-photo&activity=street";
    await p.goto(url.href);
    await p.waitForFunction(()=>window.courtState?.().street);
    const photo=await p.evaluate(()=>window.photoLandmarks());
    assert(photo.cameraOffset<.25,"the photo station must be reachable at pedestrian eye height");
    assert.equal(photo.leftFacade,"1219","Yaokun must face the viewer on the left");
    assert.equal(photo.rightFacade,"1150","the gallery must face the viewer on the right");
    const near=(a,b,t)=>Math.hypot(a[0]-b[0],a[1]-b[1])<t;
    assert(near(photo.nearTree,[.15,.72],.055),"left foreground tree no longer matches the university photograph: "+photo.nearTree);
    assert(near(photo.stripeEnd,[.93,.64],.05),"red paving does not reach the colonnade on the right: "+photo.stripeEnd);
    console.log("University photo, normalized frame: nearest trunk "+photo.nearTree.map(n=>n.toFixed(3))+", red band at gallery "+photo.stripeEnd.map(n=>n.toFixed(3))+".");
    await snapshot("photo-station");
    await p.setViewportSize({width:1040,height:620});
    url.search="?view=yuhu-court&activity=street";
    await p.goto(url.href);
    await p.waitForFunction(()=>window.courtState?.().street);
    if (output) await p.evaluate(()=>{
      const stream=document.querySelector("#model canvas").captureStream(24);
      const recorder=new MediaRecorder(stream,{mimeType:"video/webm;codecs=vp9",videoBitsPerSecond:2600000});
      const chunks=[];
      recorder.ondataavailable=e=>chunks.push(e.data);
      window.endCourtFilm=()=>new Promise(resolve=>{
        recorder.onstop=async()=>{
          stream.getTracks().forEach(track=>track.stop());
          const reader=new FileReader(); reader.onload=()=>resolve(reader.result.split(",")[1]);
          reader.readAsDataURL(new Blob(chunks,{type:"video/webm"}));
        };
        recorder.stop();
      });
      recorder.start();
    });
    await snapshot("west-entry");
    // Get on at the west mouth, hold the pedal, then get off at the gallery approach.
    await p.keyboard.press("b");
    await p.waitForFunction(()=>window.courtState().riding);
    const start=await read();
    assert.equal(start.site,"yuhu-court");
    await p.keyboard.down("Space");
    await p.waitForFunction(x=>window.courtState().x>x+12,start.x,{timeout:75000});
    await snapshot("cycle-into-court");
    await p.waitForFunction(()=>window.courtState().x>-1007,null,{timeout:90000});
    await p.keyboard.up("Space");
    const parked=await read();
    assert.equal(parked.site,"yuhu-court"); assert(parked.speed <= 3.21);
    await p.keyboard.press("Enter");
    await p.waitForFunction(()=>!window.courtState().riding && window.courtState().street);
    const onFoot=await read();
    assert(Math.hypot(parked.x-onFoot.x,parked.z-onFoot.z)<1.2,"dismount moved the player");
    const target=await face();
    assert.equal(target.id,"1150",JSON.stringify(target));
    assert(/门扇|拉手|玻璃门/.test(target.part),JSON.stringify(target));
    await snapshot("gallery-approach");
    await p.mouse.click(target.x,target.y);
    await p.waitForFunction(()=>{const s=window.courtState();return !s.moving && s.doorDistance < .55},null,{timeout:60000});
    const arrival=await read();
    assert(Math.abs(arrival.h-.36)<.02,"feet did not meet gallery floor");
    await snapshot("gallery-door");
    await face([249,418]);
    await snapshot("looking-out");
    if(output) {
      const clip=await p.evaluate(()=>window.endCourtFilm());
      await fs.writeFile(path.join(output,"west-to-gallery.webm"),Buffer.from(clip,"base64"));
    }
    // Enter the same map on a portrait phone. Tap the stone in front of the
    // planters, not a toolbar or a destination injected by the test.
    const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    phone.on("pageerror",e=>errors.push(e.message));
    await phone.route(/atlas\.bundle\.js/,r=>r.fulfill({contentType:"text/javascript",body:bundle}));
    url.search="?view=yuhu-photo&activity=street";
    await phone.goto(url.href);
    await phone.waitForFunction(()=>window.courtState?.().street);
    const cdp=await phone.context().newCDPSession(phone);
    const sendTouch=(type,points)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points});
    const landings=[];
    for(const uv of [[420,450],[386,449],[330,449]]) {
      // Rotate with the same one-finger gesture used on the map, if necessary.
      const yaw=await phone.evaluate(p=>window.courtAim(p).dx,uv);
      if(Math.abs(yaw)>2) {
        const steps=Math.ceil(Math.abs(yaw)/120), delta=yaw/steps;
        for(let i=0;i<steps;i++) {
          await sendTouch("touchStart",[{x:190,y:420}]);
          for(let j=1;j<=8;j++) await sendTouch("touchMove",[{x:190+delta*j/8,y:420}]);
          await sendTouch("touchEnd",[]);
        }
      }
      const f=await phone.evaluate(p=>window.treeWalkPoint(p),uv);
      assert(f.x>0&&f.x<390&&f.y>0&&f.y<844&&f.gap<.15, "paving not visible: "+JSON.stringify({uv,f}));
      assert(f.feet<.03, "walkable point snapped to another lane");
      assert(f.bike>7, "pedestrian-only tree walk leaked into the bicycle network");
      await phone.touchscreen.tap(f.x,f.y);
      await phone.waitForFunction(p=>{const f=window.treeWalkPoint(p);return !f.moving&&f.remaining<.35},uv,{timeout:40000});
      const landed=await phone.evaluate(p=>window.treeWalkPoint(p).remaining,uv);
      landings.push({survey:uv,pixel:[f.x,f.y],initialMetres:f.remaining,arrivalErrorMetres:landed,bicycleOffsetMetres:f.bike});
    }
    if(output) {
      await phone.screenshot({path:path.join(output,"phone-tree-walk.jpg"),quality:90});
      await fs.writeFile(path.join(output,"observed.json"),JSON.stringify({photo,start,parked,onFoot,arrival,landings,errors},null,2)+"\n");
    }
    console.log("Portrait touch landings (metres):", JSON.stringify(landings));
    await phone.close();
    assert.deepEqual(errors,[]);
    console.log("West entrance → "+(parked.x-start.x).toFixed(1)+" m cycled → same-position dismount → recessed door; floor "+arrival.h.toFixed(2)+" m.");
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
