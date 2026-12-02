// Real rAF intervals for two short windows on the normal library ride.
// Nothing steps the simulation, pauses the rider, or injects input.
const fs = require("node:fs/promises");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright");
const root = path.resolve(__dirname, "..");

async function main() {
  const {bundle} = await import(pathToFileURL(path.join(root, "tools/build.mjs")).href);
  const code = await bundle(`
    import timingRoute from "./details/commute-route.json";
    window.rideTiming = {rows:[], turn:timingRoute.points[1].metres};
    const timing = window.rideTiming, bird = walk.actor.figure.getObjectByName("鹈鹕骑手");
    const started = performance.now(); let previous;
    function sample(t) {
      const station=walk.rideStation, programs=world.renderer.info.programs.length;
      timing.rows.push({t:t-started, dt:previous===undefined?0:t-previous, station, bird:bird.visible, programs});
      previous=t;
      if(station>timing.turn+12) timing.done=true; else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  `);
  const browser = await chromium.launch({channel:"chrome",args:["--mute-audio","--enable-unsafe-swiftshader","--use-angle=metal"]});
  try {
    const page = await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/atlas.bundle.js*",r=>r.fulfill({contentType:"application/javascript",body:Buffer.from(code)}));
    await page.goto(process.env.ATLAS_RIDE_URL || "http://127.0.0.1:8794/index.html?activity=ride&place=1222");
    await page.waitForFunction(()=>window.rideTiming?.done,null,{timeout:100000});
    if (errors.length) throw Error(errors.join("\n"));
    const {rows,turn} = await page.evaluate(()=>rideTiming);
    const change = rows.find(r=>r.bird);
    if(!change) throw Error("The pelican never appeared");
    const report = samples => {
      const intervals=samples.map(r=>r.dt).filter(Boolean).sort((a,b)=>a-b);
      if (intervals.length<2) throw Error("Not enough presented frames");
      const ms = x=>Number(x.toFixed(2));
      return {frames:intervals.length,p50Ms:ms(intervals[Math.floor(intervals.length*.5)]),
        p95Ms:ms(intervals[Math.ceil(intervals.length*.95)-1]),maxMs:ms(intervals.at(-1)),
        programs:[samples[0].programs,samples.at(-1).programs]};
    };
    const result={browser:browser.version(),viewport:[960,540],transform:report(rows.filter(r=>r.t>=change.t-320&&r.t<=change.t+520)),
      turn:report(rows.filter(r=>r.station>=Math.floor(turn-9)&&r.station<=Math.ceil(turn+9)))};
    if(process.argv[2]) await fs.writeFile(process.argv[2],JSON.stringify({result,rows}));
    console.log(JSON.stringify(result,null,2));
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
