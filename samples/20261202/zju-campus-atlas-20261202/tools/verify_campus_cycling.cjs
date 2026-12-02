// Compile ordinary offline atlas entry points with test-only observation of moving actors.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {build} = require("esbuild");
const {chromium} = require("playwright");

const root = path.resolve(__dirname, "..");
const diagnostics = `
import {ridingNetwork as rideGraph} from "./commute.js";
import {campusRoads as footGraph} from "./road-surface.js";
import {createBicycleAccess} from "./ride-network.js";
import {pickGround as pickedGround} from "./ground.js";
import cycleStations from "./details/building-streets.json";
import cycleLinks from "./details/campus-cycle-links.json";
import commuteRoute from "./details/commute-route.json";
const accessForBike = createBicycleAccess(footGraph,rideGraph);
const lengthOf = (graph, legs) => legs.reduce((n,leg) => n + graph.length(leg),0);
window.checkBicycleGraph = () => {
  const rows = [], roadIds = new Set(rideGraph.edges.flatMap(e=>[e.a,e.b]));
  for (const f of area.objects.filter(f => f.kind === "building")) {
    const views = cycleStations[f.id];
    for(const side of ["near","street"]) {
      const gate = views[side].edge, access = accessForBike(gate);
      if(!access) throw Error("Unreachable " + f.name);
      const ride = rideGraph.route(commuteRoute.start,access.curb), walk = footGraph.route(access.curb,gate);
      if (!ride || !walk || Math.abs(access.metres-lengthOf(footGraph,walk))>.005) throw Error("Bad transfer at "+f.name);
      let last=rideGraph.position(commuteRoute.start);
      for(const [a,b,t,u] of ride) {
        const start=rideGraph.position([a,b,t]);
        if(Math.hypot(last[0]-start[0],last[1]-start[1])>.003) throw Error("Disconnected ride at "+a);
        last=rideGraph.position([a,b,u]);
      }
      if(side === "near") rows.push({id:f.id,metres:access.metres});
    }
  }
  for (const def of cycleLinks.links) {
    const site="campus-access/"+def.name;
    const ground=footGraph.edges.filter(e=>e.site===site);
    if(ground.length!==def.via.length+1)throw Error("Disconnected new surface " + site);
    for(const e of ground) {
      if(!!rideGraph.links[e.a].get(e.b) === (def.type === "footway")) throw Error("Incorrect travel mode " + site);
      const shown=[...world.ground.features.values()].some(f=>f.site===site && f.walkPath?.includes(e.a) && f.walkPath?.includes(e.b));
      if(!shown) throw Error("Missing visible paving " + site);
    }
  }
  for(const e of rideGraph.edges) if(e.kind==="steps" || e.kind==="passage") throw Error("Invalid cycling surface");
  const [a,b] = commuteRoute.shortcut.nodes;
  if(rideGraph.links[a].has(b))throw Error("Bicycle cut through the pedestrian shortcut");
  const connections=new Set([commuteRoute.start[0]]);
  for(const n of connections)for(const next of rideGraph.links[n].keys())connections.add(next);
  if(connections.size!==roadIds.size)throw Error("Isolated bike lane");
  rows.sort((a,b)=>a.metres-b.metres);
  return {buildings:rows.length,stations:rows.length*2,metres:rideGraph.edges.reduce((sum,e)=>sum+e.length,0),
    edges:rideGraph.edges.length,bridgeEdges:rideGraph.edges.filter(e=>e.bridge).length,
    medianWalk:(rows[rows.length/2-1].metres+rows[rows.length/2].metres)/2,
    within100:rows.filter(r=>r.metres<=100).length,maxWalk:rows.at(-1), chemical:rows.find(r=>r.id==="950")};
};
window.bikeRead = () => ({riding:walk.riding, active:walk.active, map:!!walk.rideMap, status:walk.status.textContent,
  automatic:walk.autoForward && walk.autoDriveEnabled,
  moving:!!walk.legs, parked:walk.parkedVisit?.id, street:walk.streetId, stop:walk.streetStop, walkingView:world.eyeLevel,
  cursor:[...walk.cursor], pos:walk.actor.figure.position.toArray(), ground:walk.network.position(walk.cursor), remaining:walk.remaining,
  bikeButton:document.getElementById("rideToggle").getAttribute("aria-pressed")});
window.bikeExpected = id => {
  const edge=cycleStations[id]?.near.edge || footGraph.places[id], access=accessForBike(edge);
  const trip=walk.riding&&rideGraph.route(walk.cursor,access.curb);
  return {curb:footGraph.position(access.curb), foot:footGraph.position(edge), lastMetres:access.metres,
    rideMetres:trip&&lengthOf(rideGraph,trip), bridgeSections:trip&&trip.filter(([a,b])=>rideGraph.links[a].get(b).bridge).length};
};
window.visibleBikeMapRoad = () => {
  const canvas=world.renderer.domElement, rect=canvas.getBoundingClientRect();
  const origin=walk.surface(walk.cursor);
  for(const edge of rideGraph.edges) {
    if(edge.length<18) continue;
    const middle=walk.surface([edge.a,edge.b,.5]);
    if(middle.distanceTo(origin)<25) continue;
    const point=middle.clone().project(world.camera);
    if(Math.abs(point.x)>.84 || Math.abs(point.y)>.75) continue;
    const x=Math.round(rect.left+(1+point.x)*rect.width/2);
    const y=Math.round(rect.top+(1-point.y)*rect.height/2);
    if(document.elementFromPoint(x,y)!==canvas) continue;
    world.aimAt({clientX:x,clientY:y});
    const hit=world.mapHit(), feature=hit && world.ground.features.get(pickedGround(hit));
    if(!feature?.walkPath || !walk.roadCursor(hit.point,feature,hit)) continue;
    return [x,y];
  }
  throw Error("No pickable cycling road in the map viewport");
};
window.tickTravel = async (seconds, untilArrival=false) => {
  let count=0;
  while(walk.active && walk.legs && count++<seconds*8) {
    cancelAnimationFrame(walk.frame);
    walk.tick(walk.last+125);
    await Promise.resolve();
  }
  if(untilArrival && walk.legs) throw Error("Did not reach "+walk.name+" ("+walk.remaining+" m)");
  return window.bikeRead();
};
`;

const distance = (a,b) => Math.hypot(...a.map((value,i) => value-b[i]));

async function check(browser, pageURL, mobile) {
  const page = await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1320,height:800},
    isMobile:mobile,hasTouch:mobile,offline:true});
  const errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  const press=async(selector)=> mobile? page.locator(selector).tap() : page.locator(selector).click();
  async function selectPlace(query) {
    await page.locator("#search").fill(query);
    await page.locator("#results button").first().waitFor();
    if(mobile) await page.locator("#results button").first().tap();
    else await page.locator("#results button").first().click();
  }
  try {
    await page.goto(pageURL+"?tools=1&place=1230",{timeout:120000});
    if(!mobile) {
      const graph=await page.evaluate(()=>checkBicycleGraph());
      assert.equal(graph.buildings,192);
      assert(graph.metres>33000 && graph.medianWalk<35 && graph.chemical.metres<100);
      console.log("Campus",graph);
    }
    await press("#rideToggle");
    const entry=await page.evaluate(()=>bikeRead());
    const origin=await page.evaluate(()=>bikeExpected("1230"));
    assert(entry.riding && !entry.moving);
    if(mobile) {
      assert(entry.automatic);
      await page.waitForFunction(([x,z])=>{const p=bikeRead().ground;return Math.hypot(p[0]-x,p[1]-z)>.15;},origin.curb);
    } else assert(distance(entry.ground,origin.curb)<.01);
    await press("#walkView");
    assert((await page.evaluate(()=>bikeRead())).map);
    await selectPlace("化学实验中心");
    assert(!(await page.evaluate(()=>bikeRead())).map);
    const pedalled=await page.evaluate(()=>tickTravel(4));
    assert(pedalled.riding && pedalled.moving && distance(entry.pos,pedalled.pos)>1);
    await press("#walkStop");
    const stopped=await page.evaluate(()=>bikeRead());
    assert(!stopped.moving && !stopped.parked);
    await selectPlace("基础图书馆");
    const dest=await page.evaluate(()=>bikeExpected("830"));
    assert(dest.rideMetres>700 && dest.bridgeSections>0 && dest.lastMetres>0);
    await press("#walkView");
    assert((await page.evaluate(()=>bikeRead())).map);
    await page.waitForTimeout(200);
    if(!mobile && process.env.ATLAS_CYCLE_PREVIEW) {
      await page.screenshot({path:process.env.ATLAS_CYCLE_PREVIEW,type:"jpeg",quality:89});
    }
    await press("#walkView");
    const parked=await page.evaluate(()=>tickTravel(1800,true));
    assert(parked.parked==="830" && distance(parked.ground,dest.curb)<.04,JSON.stringify(parked));
    await press("#walkToggle");
    const atDoor=await page.evaluate(()=>tickTravel(450,true));
    assert(!atDoor.riding && atDoor.street==="830" && atDoor.stop==="near" && atDoor.walkingView);
    assert(distance(atDoor.ground,dest.foot)<.04);
    await press("#buildingStation");
    const farView=await page.evaluate(()=>tickTravel(450,true));
    assert(farView.stop==="street");
    await press("#rideToggle");
    if((await page.evaluate(()=>bikeRead())).moving) await press("#walkStop");
    const cancel=await page.evaluate(()=>bikeRead());
    if(!cancel.riding) {
      assert(!cancel.moving);
      await press("#rideToggle");
      await page.evaluate(()=>tickTravel(450,true));
    }
    const boarded=await page.evaluate(()=>bikeRead());
    assert(boarded.riding && !boarded.moving && boarded.bikeButton==="true",JSON.stringify(boarded));
    await press("#walkView");
    const mapStop=await page.evaluate(()=>bikeRead());
    const road=await page.evaluate(()=>visibleBikeMapRoad());
    if(mobile) await page.touchscreen.tap(...road);
    else await page.mouse.click(...road);
    const chosenRoad=await page.evaluate(()=>bikeRead());
    // Tapping a road is not a cycling throttle. Inspecting the network must
    // leave this parked bicycle at the same kerb, including on touch screens.
    assert(chosenRoad.riding && !chosenRoad.moving && chosenRoad.map &&
      distance(chosenRoad.pos,mapStop.pos)<.04,JSON.stringify(chosenRoad));
    await press("#walkView");
    await press("#rideToggle");
    assert(!(await page.evaluate(()=>bikeRead())).active);
    await page.goto(pageURL+"?tools=1&activity=cycle&place=1159&to=935");
    const tour=await page.evaluate(()=>bikeRead());
    assert(tour.riding && tour.moving && tour.status.includes("月牙楼"),JSON.stringify(tour));
    assert.equal((await page.evaluate(()=>tickTravel(1800,true))).parked,"935");
    await page.goto(pageURL+"?tools=1&activity=cycle&place=zjg-west-one-bikes&to=zjg-field-climb");
    const climbing=await page.evaluate(()=>bikeExpected("zjg-field-climb"));
    assert.equal((await page.evaluate(()=>tickTravel(1800,true))).parked,"zjg-field-climb");
    await press("#walkToggle");
    const wall=await page.evaluate(()=>tickTravel(450,true));
    assert.equal(wall.street,"zjg-field-climb");
    assert(distance(wall.ground,climbing.foot)<.04);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);
    console.log(mobile?"Touch portrait":"Desktop","跨区骑行",Math.round(dest.rideMetres),"米，桥面",dest.bridgeSections,"段，换步行",Math.round(dest.lastMetres),"米");
  } finally { await page.close(); }
}

(async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"zju-campus-cycling-"));
  let browser;
  try {
    await build({stdin:{contents:fs.readFileSync(path.join(root,"app.js"),"utf8")+diagnostics,resolveDir:root},
      nodePaths:require.resolve.paths("three"),outfile:path.join(tmp,"atlas.bundle.js"),bundle:true,minify:true,
      format:"iife",loader:{".dat":"binary"}});
    for(const file of ["index.html","style.css"])fs.copyFileSync(path.join(root,file),path.join(tmp,file));
    browser=await chromium.launch({channel:"chrome",args:["--mute-audio","--enable-unsafe-swiftshader","--use-angle=metal"]});
    const url=pathToFileURL(path.join(tmp,"index.html")).href;
    for(const mobile of [false,true])await check(browser,url,mobile);
  } finally {await browser?.close();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
