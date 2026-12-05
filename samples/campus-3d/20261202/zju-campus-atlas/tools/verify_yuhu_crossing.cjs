// Ride from Yushi Road through the square, trying both pedestrian turnoffs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");
const [base = "http://127.0.0.1:8000/", output] = process.argv.slice(2);
const observer = `
import { yuhuCrossingNodes as passage } from "./facility-walkways.js";
import { campusRoads as footpaths } from "./road-surface.js";
function edgeKey(a,b){return a<b?a+":"+b:b+":"+a}
const permitted=new Set(passage.slice(1).map((b,i)=>edgeKey(passage[i],b)));
const pedestrian=new Set(footpaths.edges.filter(e=>e.site==="yuhu-court"&&!permitted.has(edgeKey(e.a,e.b))).map(e=>edgeKey(e.a,e.b)));
const east=footpaths.nodes[passage.at(-1)], west=footpaths.nodes[passage[0]];
const crossed=[], positions=[];let previous=null,enteredFootpaths=0,leftPassage=0;
window.eastRide=()=>{
 const p=walk.actor.figure.position;
 return {riding:walk.riding,x:p.x,z:p.z,fromEast:Math.hypot(p.x-east[0],p.z-east[1]),
   toWest:Math.hypot(p.x-west[0],p.z-west[1]),expected:permitted.size,enteredFootpaths,leftPassage,crossed,positions};
};
function observeRide(){
 if(walk.riding && walk.cursor) {
   const [a,b]=walk.cursor, edge=edgeKey(a,b);
   if(edge!==previous){
     crossed.push(edge);
     if(pedestrian.has(edge)) enteredFootpaths++;
     if(!permitted.has(edge)) leftPassage++;
     const p=walk.actor.figure.position;
     positions.push({edge,x:p.x,z:p.z,held:[...walk.keys]});
     previous=edge;
   }
 }
 requestAnimationFrame(observeRide);
}
requestAnimationFrame(observeRide);`;

(async()=>{
  const bytes=Buffer.from(await (await import("./build.mjs")).bundle(observer));
  const browser=await chromium.launch({channel:"chrome",args:["--mute-audio","--use-angle=metal","--enable-unsafe-swiftshader"]});
  try {
    const page=await browser.newPage({viewport:{width:1040,height:620}});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.route(/atlas\.bundle\.js/,r=>r.fulfill({contentType:"text/javascript",body:bytes}));
    const url=new URL(base);url.search="?view=yuhu-east&activity=cycle";
    await page.goto(url.href);
    await page.waitForFunction(()=>window.eastRide?.().riding);
    const read=()=>page.evaluate(()=>window.eastRide());
    const start=await read();assert(start.fromEast<.45,"must start at the shared Yushi Road junction");
    if(output) {await fs.mkdir(output,{recursive:true});await page.screenshot({path:path.join(output,"east-start.jpg"),quality:87})}
    const inputs=[];
    await page.keyboard.down("Space");
    for(const [key,enterX,leaveX] of [["ArrowRight",-929,-943],["ArrowLeft",-945,-956],["ArrowRight",-994,-1006]]) {
      await page.waitForFunction(x=>window.eastRide().x<x,enterX,{timeout:50000});
      const from=await read();await page.keyboard.down(key);
      await page.waitForFunction(x=>window.eastRide().x<x,leaveX,{timeout:24000});
      await page.keyboard.up(key);const to=await read();inputs.push({key,fromX:from.x,toX:to.x});
    }
    await page.waitForFunction(()=>window.eastRide().toWest<.85,null,{timeout:75000,polling:"raf"});
    await page.keyboard.up("Space");
    const end=await read();
    assert.equal(end.enteredFootpaths,0,"rider escaped onto a pedestrian approach");
    assert.equal(end.leftPassage,0,"rider left the crossing before reaching the west opening");
    assert.equal(new Set(end.crossed).size,end.expected,"the ride must actually traverse every link");
    assert(end.toWest<1.5,"must stop at the west connection: "+end.toWest);
    assert.deepEqual(errors,[]);
    if(output) {
      await fs.writeFile(path.join(output,"east-to-west.json"),JSON.stringify({start,end,inputs,errors},null,2)+"\n");
      await page.screenshot({path:path.join(output,"west-finish.jpg"),quality:87});
    }
    console.log("East → west:",end.expected,"edges,",end.enteredFootpaths,"pedestrian entries,",end.toWest.toFixed(2),"m from the west connection.");
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
