// Ride to the garden, dismount, and walk through the newly modelled copper gate.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {build} = require("esbuild"), {chromium} = require("playwright");
const root = path.resolve(__dirname, "..");
const observations = `
import * as SiteT from "three";
import survey from "./details/qiushi-precinct.json";
import stops from "./details/building-streets.json";
import {componentAtHit as sitePart} from "./mesh-draft.js";
import {ridingNetwork as bikeNet} from "./commute.js";
import {campusRoads as footNet} from "./road-surface.js";
window.precinctAudit = {
  async arrive(alreadyAtCurb=false) {
    if(!walk.legs) {
      const [x,z]=footNet.position(stops["70000063"].near.edge), foot=footNet.position(walk.cursor);
      if(alreadyAtCurb && !walk.riding && walk.streetId==="70000063" && walk.streetStop==="near" &&
          Math.hypot(foot[0]-x,foot[1]-z)<.04) return {route:0,stop:"near",foot};
      throw Error("No submitted trip: "+walk.status.textContent);
    }
    const route=walk.rideTrack && walk.riding ? walk.rideTrack.length : walk.remaining;
    let ticks=0, plinth=0;
    while(walk.legs && ++ticks<24000) {
      cancelAnimationFrame(walk.frame);walk.tick(walk.last+100);
      if(!walk.riding && Math.abs(walk.actor.figure.position.z+158.7)<1.3)
        plinth=Math.max(plinth,walk.surface(walk.cursor).y);
      await Promise.resolve();
    }
    if(walk.legs)throw Error("Did not arrive at "+walk.name);
    return {route,plinth,parked:walk.parkedVisit?.id,place:walk.streetId,stop:walk.streetStop,foot:footNet.position(walk.cursor)};
  },
  geometry() {
    const gate=world.root.children.find(g=>g.userData.id==="zjg-qiushi-gate");
    const ding=world.root.children.find(g=>g.userData.id==="zjg-library-ding");
    const bounds=new SiteT.Box3().setFromObject(gate), axis=bounds.getCenter(new SiteT.Vector3());
    const at=(x,z)=>new SiteT.Vector3(axis.x+.99945*x+.03339*z,2,axis.z-.03339*x+.99945*z);
    const direction=at(0,1).sub(at(0,0)).normalize();
    const rays=[-3.99,-3.1,-2.2,0,2.2,3.1,3.99].map(u=>{
      const hits=new SiteT.Raycaster(at(u,-4),direction,0,8).intersectObject(gate,true).map(sitePart);
      return hits.includes("门楼四根方柱")?"门楼四根方柱":hits[0]||null;
    });
    const paths=survey.paths.map(({name,points})=>{
      const edges=footNet.edges.filter(e=>e.site==="qiushi-precinct/"+name);
      if(edges.length!==points.length-1 || edges.some(e=>bikeNet.links[e.a]?.has(e.b)))throw Error("Bad footpath "+name);
      if(!footNet.route(footNet.places["1222"],[edges[0].a,edges[0].b,.5]))throw Error("Detached "+name);
      return name;
    });
    const pos=new SiteT.Box3().setFromObject(ding).getCenter(new SiteT.Vector3());
    return {rays,paths,gate:axis.toArray(),height:bounds.max.y-.58,ding:pos.toArray()};
  },
  pavementAfterGate() {
    const apron=[...world.ground.features.values()].find(f=>f.site==="hall-gate-court");
    const target=walk.roadCursor(new SiteT.Vector3(-294.1,0,-115),apron,null);
    if(!target) throw Error("Unpickable square");
    const screen=walk.surface(target).project(world.camera);
    if(Math.abs(screen.x)>=1 || Math.abs(screen.y)>=1)throw Error("The far paving is off screen");
    const rect=world.renderer.domElement.getBoundingClientRect();
    return [rect.x+(1+screen.x)*rect.width/2,rect.y+(1-screen.y)*rect.height/2];
  }
};`;
(async()=>{
  const app=fs.readFileSync(path.join(root,"app.js"),"utf8")+observations;
  const result=await build({stdin:{contents:app,resolveDir:root},bundle:true,loader:{".dat":"binary"},write:false,minify:true});
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--use-angle=metal","--mute-audio"]});
  try{
    for(const mobile of [false,true]){
      const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile});
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/atlas.bundle.js*",r=>r.fulfill({contentType:"text/javascript",body:Buffer.from(result.outputFiles[0].contents)}));
      const url=process.env.ATLAS_URL||pathToFileURL(path.join(root,"index.html")).href;
      await page.goto(url+"?tools=1&activity=cycle&place=1222&to=70000063",{timeout:120000});
      const site=await page.evaluate(()=>precinctAudit.geometry());
      assert.deepEqual(site.rays,["门楼四根方柱",null,"门楼四根方柱",null,"门楼四根方柱",null,"门楼四根方柱"]);
      assert(Math.abs(site.height-9.7)<.15 && site.ding[0]-site.gate[0]>130);
      const press=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
      const arrive=()=>page.evaluate(()=>precinctAudit.arrive());
      const ride=await arrive(); assert.equal(ride.parked,"70000063");
      await press("#walkToggle");
      assert.equal((await page.evaluate(()=>precinctAudit.arrive(true))).stop,"near");
      await press("#buildingStation");
      const garden=await arrive(); assert.equal(garden.stop,"street");
      for(const name of ["主图书馆前的鼎","求是书院铜门楼"]){
        await page.locator("#search").fill(name);await press("#results button:first-child");
        const at=await arrive(); assert(at.route>4,name);
      }
      const [x,y]=await page.evaluate(()=>precinctAudit.pavementAfterGate());
      if(mobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
      const through=await arrive();
      assert(Math.abs(through.plinth-.585)<.01 && Math.abs(through.foot[1]+115)<4,JSON.stringify(through));
      assert.deepEqual(errors,[]);
      console.log(mobile?"390×844":"1280×720",Math.round(ride.route)+" m 骑至求是馆，换步行抵达南园、鼎与铜门楼；中门石径 "+Math.round(through.route)+" m，台面 "+through.plinth+" m。");
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
