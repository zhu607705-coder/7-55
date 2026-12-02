// Ride the public course through the actual movement and rendering code. Optional
// output is the unretouched map canvas: forward and the two shoulder views.
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const {pathToFileURL} = require("node:url");
const observation = `
import * as LapThree from "three";
import guide from "./details/campus-lap.json";
const sampleState = () => ({at:walk.rideStation, cursor:walk.cursor, position:walk.actor.figure.position.toArray(),
  eye:world.camera.position.toArray(), heading:walk.actor.figure.rotation.y, moving:!!walk.legs});
window.lapAudit = {
  begin() {
    if (!walk.riding || !walk.legs || walk.name!=="澄月环校一圈") throw Error("环线未启动");
    const nodes=[walk.legs[0][0]], cuts=[];
    for (const leg of walk.legs) {
      if (leg[0]!==nodes[nodes.length-1] || !walk.network.links[leg[0]].has(leg[1])) throw Error("路线不连续");
      nodes.push(leg[1]);
    }
    if (nodes.shift()!==nodes[nodes.length-1] || nodes.length!==new Set(nodes).size) throw Error("环线折返或未闭合");
    let m=0;
    for (const {name,junctions} of guide.sections) {
      cuts.push({name,from:m});
      junctions.slice(1).forEach((n,i)=>m+=walk.network.links[junctions[i]].get(n).length);
    }
    cancelAnimationFrame(walk.frame);
    return {graphMetres:m, metres:walk.rideTrack.length, sections:cuts, legs:nodes.length, start:sampleState()};
  },
  advance(m) {
    let frames=0;
    while (walk.legs && walk.rideStation<m && frames++<12000) {
      cancelAnimationFrame(walk.frame);
      walk.tick(walk.last+55);
    }
    cancelAnimationFrame(walk.frame);
    if(frames>=12000) throw Error("骑手未前进");
    return sampleState();
  },
  views(frontOnly, lossless=false) {
    const camera=world.camera, eye=camera.position.clone(), rotation=camera.quaternion.clone();
    const pivot=world.controls.target, axis=new LapThree.Vector3(0,1,0), pictures={};
    const angles=frontOnly ? [["front",0]] : [["front",0],["left",Math.PI*.34],["right",-Math.PI*.34]];
    for(const [name,angle] of angles) {
      camera.position.copy(eye).sub(pivot).applyAxisAngle(axis,angle).add(pivot);
      camera.lookAt(pivot); camera.updateMatrixWorld();
      const renderEye=world.rideArm.resolve(camera,pivot,performance.now(),true);
      world.campusInk.render(world.scene,renderEye,world.sun);
      pictures[name]=world.renderer.domElement.toDataURL(lossless?"image/png":"image/jpeg",.85).split(",")[1];
    }
    camera.position.copy(eye); camera.quaternion.copy(rotation); camera.updateMatrixWorld();
    return pictures;
  },
  ended:()=>({moving:!!walk.legs,autoDrive:walk.autoDriveEnabled,notice:document.querySelector("#walkStatus").textContent})
};`;
async function main() {
  const {chromium}=require("playwright"), {build}=require("esbuild");
  const out=process.argv[2], interval=Number(process.env.LAP_INTERVAL || 60);
  if(out) fs.mkdirSync(out,{recursive:true});
  const daylight=process.argv.includes("--daylight");
  let body;
  if(daylight) {
    const study=await import(pathToFileURL(path.join(root,"studies/daylight/build.mjs")).href);
    body=Buffer.from(await study.bundle(observation));
  } else {
    const app=fs.readFileSync(path.join(root,"app.js"),"utf8")+observation;
    const bundle=await build({stdin:{contents:app,resolveDir:root},loader:{".dat":"binary"},format:"iife",minify:true,bundle:true,write:false});
    body=Buffer.from(bundle.outputFiles[0].contents);
  }
  const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--use-angle=metal","--mute-audio"]});
  try {
    const page=await browser.newPage({viewport:{width:800,height:480},deviceScaleFactor:1});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    const asset=daylight?"study.bundle.js":"atlas.bundle.js";
    await page.route("**/"+asset+"*",r=>r.fulfill({contentType:"text/javascript",body}));
    const base=process.env.ATLAS_URL||pathToFileURL(path.join(root,daylight?"studies/daylight/index.html":"index.html")).href;
    await page.goto(base+"?activity=cycle&route=campus-loop",{timeout:120000});
    if(daylight) assert.equal(await page.locator("#finishStudy").inputValue(),"2","未选中淡彩留线");
    const course=await page.evaluate(()=>lapAudit.begin()), stations=[];
    for(let m=0;m<course.metres;m+=interval) stations.push(m);
    stations.push(course.metres+1);
    const marks=[];
    for(const [i,m] of stations.entries()) {
      const v=await page.evaluate(m=>lapAudit.advance(m),m);marks.push(v);
      if(out){
        const pictures=await page.evaluate(frontOnly=>lapAudit.views(frontOnly),process.argv.includes("--front"));
        for(const [view,jpg] of Object.entries(pictures)) fs.writeFileSync(path.join(out,String(i).padStart(3,"0")+"-"+view+".jpg"),Buffer.from(jpg,"base64"));
      }
      if(i%25===0) console.log("路程", Math.round(v.at));
    }
    const end=await page.evaluate(()=>lapAudit.ended()), last=marks[marks.length-1];
    assert(!end.moving && !end.autoDrive && end.notice.includes("回到澄月"));
    const separation=Math.hypot(last.position[0]-course.start.position[0],last.position[2]-course.start.position[2]);
    assert(separation<4,"未回到起点");assert.deepEqual(errors,[]);
    const result={...course, interval, separation, end, marks};
    if(daylight) result.finish="soft";
    if(out)fs.writeFileSync(path.join(out,"ride.json"),JSON.stringify(result));
    console.log({length:course.metres,legs:course.legs,stations:marks.length,separation,arrival:end.notice});
  } finally {await browser.close();}
}
module.exports={observation};
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});
