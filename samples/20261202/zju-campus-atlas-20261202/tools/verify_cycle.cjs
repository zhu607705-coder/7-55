const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium, firefox, webkit } = require("playwright");
const { build } = require("esbuild");
const ink = require("./verify_atlas_ink.cjs");
const rideEvents = require("./verify_ride_events.cjs");
const rideFeel = require("./verify_ride_feel.cjs");
const delivery = require("./verify_delivery.cjs");
const puddle = require("./verify_road_puddle.cjs");
const northAvenue = require("./verify_qiushi_north.cjs");
const courtFrontage = require("./verify_court_frontage.cjs");
const rideShoulder = require("./verify_ride_shoulder.cjs");
const rideTurns = require("./verify_ride_turn.cjs");
const mapOnlyChecks = require("./verify_map_only.cjs");

const root = path.resolve(__dirname, "..");
const helpers = `
import { pickGround } from "./ground.js";
import commuteRoute from "./details/commute-route.json";
function screen(p) {
  const r=world.host.getBoundingClientRect(), ndc=p.clone().project(world.camera);
  return [r.left+(ndc.x+1)*r.width/2, r.top+(1-ndc.y)*r.height/2];
}
window.cycleRead = () => ({
  active:!!walk.active, riding:!!walk.riding, location:walk.cursor && walk.network.position(walk.cursor),
  actor:walk.actor.figure.position.toArray(), target:world.controls.target.toArray(), eye:world.camera.position.toArray(),
  pan:world.controls.enablePan, zoom:world.camera.zoom, size:world.size, remaining:walk.remaining,
  effects:!!walk.actor.movingEffects, form:walk.actor.form, phase:walk.riding && walk.actor.figure.children[0].userData.pedalPhase, status:walk.status.textContent
});
window.pouchScreen = () => {
  const target=walk.actor.figure.getObjectByName("触碰念头或喉囊");
  return screen(target.getWorldPosition(world.controls.target.clone()));
};
// Sample the rider's initial view, including the building and the road in front of it.
// A close orthographic side shot once passed the full route without showing the library.
window.libraryInStreetView = () => {
  if (!world.camera.isPerspectiveCamera) return 0;
  world.scene.updateMatrixWorld(true);
  world.camera.updateMatrixWorld(true);
  let hits = 0;
  for (const y of [.15,.38,.62,.85]) {
    for (const x of [-.85,-.6,-.35,-.1,.15,.4,.65,.85]) {
      world.ray.setFromCamera({x,y}, world.camera);
      const hit = world.ray.intersectObjects(world.pickables, false)[0];
      if (hit?.object.userData.id === "1222") hits++;
    }
  }
  return hits;
};
window.parkedBikeScreen = () => {
  const center=world.commute.pickables[0].getWorldPosition(world.controls.target.clone());
  world.viewAt(center,4,world.camera.position.clone().set(.6,.3,.74).normalize(),8);
  world.scene.updateMatrixWorld(true);
  world.camera.updateMatrixWorld(true);
  for(const part of world.commute.pickables) {
    const geom=part.geometry,vertices=geom.attributes.position;
    for(let i=0;i<vertices.count;i+=33){
      const p=center.clone().fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld);
      world.ray.setFromCamera(p.clone().project(world.camera),world.camera);
      const hit=world.ray.intersectObjects(world.pickables,false)[0];
      if(hit?.object.userData.id==="campus-hire-bicycle")return screen(p);
    }
  }
  throw Error("No pickable frame of parked bicycle is visible");
};
window.visibleRoad = () => {
  const [a,b,t] = walk.cursor;
  const len=walk.network.links[a].get(b).length;
  const canvas=world.renderer.domElement, origin=walk.surface(walk.cursor);
  const rect=canvas.getBoundingClientRect();
  // A surface behind the dismounted pedestrian can project onto a perfectly valid screen pixel.
  // Prefer a visible patch on the current road, clear of the rider and screen controls.
  for(const distance of [3,5,8,2,12]) for(const sign of [t>.8 ? -1:1,t>.8 ? 1:-1]) {
    const p=walk.surface([a,b,Math.max(0,Math.min(1,t+sign*distance/len))]);
    if(origin.distanceTo(p)<1) continue;
    const [x,y]=screen(p);
    if(x<=rect.left || x>=rect.right || y<=rect.top || y>=rect.bottom || document.elementFromPoint(x,y)!==canvas) continue;
    world.aimAt({clientX:x,clientY:y});
    const hit=world.mapHit();
    if(hit && hit.point.distanceTo(p)<.18 && world.ground.features.get(pickGround(hit))?.walkPath) return [x,y];
  }
  // At the canteen the pedestrian can face a connecting path across the kerb.
  for(const v of [.85,.78,.68,.91,.58]) for(const u of [.50,.39,.61,.27,.73]) {
    const x=rect.left+u*rect.width, y=rect.top+v*rect.height;
    if(document.elementFromPoint(x,y)!==canvas) continue;
    world.aimAt({clientX:x,clientY:y});
    const hit=world.mapHit(), f=hit && world.ground.features.get(pickGround(hit));
    if(!f?.walkPath) continue;
    const target=walk.roadCursor(hit.point,f,hit), dist=origin.distanceTo(hit.point);
    if(target && dist>1.4 && dist<15 && walk.network.route(walk.cursor,target)?.length) return [x,y];
  }
  throw Error("No reachable road surface visible in the current view");
};
// Compare gameplay contact against the actual selectable triangles in the scene.
// Sampling only the rendered surface also catches paint accidentally left in the scenery layer.
function roadBelow(cursor) {
  const pos = walk.surface(cursor);
  world.ray.set(pos.clone().setY(pos.y + 5), pos.clone().set(0, -1, 0));
  const hits = world.ray.intersectObjects([...world.ground.batches.values()], false);
  for (const hit of hits) {
    const f = world.ground.features.get(pickGround(hit));
    const ids = f?.walkPath;
    if (!ids?.some((id,i) => i > 0 && (
      (id === cursor[0] && ids[i-1] === cursor[1]) || (id === cursor[1] && ids[i-1] === cursor[0])
    ))) continue;
    return {
      gap: pos.y - hit.point.y,
      visibleGap: pos.y - hits[0].point.y,
      color: hit.object.material.color.getHex(),
    };
  }
  throw Error("No rendered road below " + cursor.join(", "));
}
window.checkCycleGround = () => {
  const last = commuteRoute.legs.at(-1);
  const [a,b,,to] = last;
  const outside = [a,b,(to+1)/2];
  const [x,z] = walk.network.position(outside);
  const off = walk.surface(outside);
  const samples = commuteRoute.legs.map(([a,b,from,to]) => {
    const t = (from+to)/2, forward = walk.surface([a,b,t]);
    if (forward.distanceTo(walk.surface([b,a,1-t])) > .001)
      throw Error("Cycling backwards changed the road contact point");
    return roadBelow([a,b,t]);
  });
  const approach = samples.at(-1), beyond = roadBelow(outside);
  const avenueNodes = new Set(walk.network.edges.filter(e => e.site === "qiushi-avenue").flatMap(e => [e.a,e.b]));
  let junctionGap = 0, junctionApproaches = 0;
  for (const [u,v,from,to] of commuteRoute.legs) {
    if (walk.network.links[u].get(v).site === "qiushi-avenue") continue;
    for (const [node, end, sign] of [[u,0,1],[v,1,-1]]) {
      if (!avenueNodes.has(node)) continue;
      junctionApproaches++;
      const length = walk.network.links[u].get(v).length;
      for (let m = .1; m < Math.min(15,length); m += .5) {
        const t = end + sign * m / length;
        if (t < from || t > to) continue;
        junctionGap = Math.max(junctionGap, Math.abs(roadBelow([u,v,t]).visibleGap));
      }
    }
  }
  let bridgeSeams = 0, largestStep = 0, rampGap = 0;
  for (let i = 1; i < commuteRoute.legs.length - 1; i++) {
    const [a,b,from,to] = commuteRoute.legs[i];
    if (!walk.network.links[a].get(b).bridge) continue;
    for (const [neighbor, atEnd, surface] of [
      [commuteRoute.legs[i - 1], true, [a,b,from]],
      [commuteRoute.legs[i + 1], false, [a,b,to]],
    ]) {
      const [u,v,start,end] = neighbor;
      const distance = walk.network.links[u].get(v).length;
      const towardRoad = (atEnd ? -1 : 1) * Math.sign(end - start);
      const edgeT = atEnd ? end : start;
      let previousHeight = walk.surface(surface).y;
      for (let m = .25; m < Math.min(3.1, distance); m += .25) {
        const cursor = [u,v, edgeT + towardRoad * m / distance];
        const height = walk.surface(cursor).y;
        largestStep = Math.max(largestStep, Math.abs(previousHeight - height));
        rampGap = Math.max(rampGap, Math.abs(roadBelow(cursor).gap));
        previousHeight = height;
      }
      bridgeSeams++;
    }
  }
  return {
    maxGap: Math.max(...samples.map(s => Math.abs(s.gap)), Math.abs(beyond.gap)),
    offsetBeyondEnd: Math.hypot(off.x-x, off.z-z),
    distinctSurfaces: approach.color !== beyond.color,
    bridgeSeams, largestStep, rampGap, junctionApproaches, junctionGap,
  };
};
window.checkWalkingGround = () => {
  return ["qiushi-avenue", "qiushi-sidewalk", "court-aisle"].map(site => {
    const edge = walk.network.edges.find(e => e.site === site && !e.bridge && e.length > 6);
    return {site, gap: roadBelow([edge.a,edge.b,.47]).gap};
  });
};
// Repeat the regular movement tick with a deterministic clock; exercise every deck, turn and the final arrival.
window.cycleTicks = metres => {
  const cutoff=Math.max(0,walk.remaining-metres), bridges=new Set();
  const azimuth = () => {
    const arm=world.camera.position.clone().sub(world.controls.target);
    return Math.atan2(arm.x,arm.z);
  };
  const angle = (a,b) => Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  const initialHeading = walk.actor.figure.rotation.y;
  // The camera eases toward the rider. Its own heading fixes the reference even during launch.
  const sideAngle = azimuth()-walk.cameraHeading;
  let ticks=0, previous=azimuth(), turn=0, stayedOnEdge=0, lastStep=walk.step, maxFrameTurn=0;
  while(walk.legs && walk.remaining>cutoff && ticks++<6000) {
    cancelAnimationFrame(walk.frame);
    walk.tick(walk.last + 70);
    const c=walk.cursor, edge=walk.network.links[c[0]].get(c[1]);
    if(edge.bridge) {bridges.add([c[0],c[1]].sort().join("-")); if(walk.actor.figure.position.y<.43)throw Error("under bridge");}
    if(walk.actor.figure.position.distanceTo(world.controls.target)>3)throw Error("camera lost actor");
    const current=azimuth();
    maxFrameTurn=Math.max(maxFrameTurn,angle(current,previous));
    previous=current;
    stayedOnEdge = walk.step===lastStep ? stayedOnEdge+.07 : 0;
    lastStep=walk.step;
    const heading=walk.actor.figure.rotation.y;
    // After a bend the cyclist and camera must regain their original side-on relation.
    if(stayedOnEdge>2 && angle(current-heading,sideAngle)<.17)
      turn=Math.max(turn,angle(heading,initialHeading));
  }
  return {bridges:[...bridges],followedTurn:turn,maxFrameTurn};
};
`;
async function run() {
  const out = await build({
    stdin: {
      contents: fs.readFileSync(path.join(root, "app.js"), "utf8") + helpers + rideEvents.helpers + rideFeel.helpers + rideTurns.helpers + rideShoulder.helpers + delivery.helpers + puddle.helpers + ink.helpers + northAvenue.helpers + courtFrontage.helpers + mapOnlyChecks.helpers,
      resolveDir: root,
    },
    nodePaths: require.resolve.paths("three"),
    bundle: true,
    write: false,
    format: "iife",
    loader: { ".dat": "binary" },
  });
  const files = new Map([
    ["/", "index.html"],
    ["/style.css", "style.css"],
    ["/maps/zjg.webp", "maps/zjg.webp"],
  ]);
  const server = http.createServer((req, res) => {
    const url = req.url.split("?")[0];
    if (url === "/atlas.bundle.js") {
      res.setHeader("Content-Type", "text/javascript");
      res.end(out.outputFiles[0].contents);
      return;
    }
    if (files.has(url)) {
      res.setHeader(
        "Content-Type",
        url === "/" ? "text/html; charset=utf-8" : url.endsWith(".webp") ? "image/webp" : "text/css",
      );
      res.end(fs.readFileSync(path.join(root, files.get(url))));
      return;
    }
    res.writeHead(url === "/favicon.ico" ? 204 : 404);
    res.end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const engine = process.env.ATLAS_RIDE_BROWSER || "chromium";
  const browsers = {chromium, firefox, webkit};
  if (!browsers[engine]) throw new Error("Unknown Playwright browser: " + engine);
  const browser = await browsers[engine].launch(engine === "chromium" ? {
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader","--use-angle=metal","--allow-file-access-from-files","--mute-audio"],
  } : {});
  try {
    const errors = [];
    async function enter(options = {}, query = "", tools = true) {
      const page = await browser.newPage(options);
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", msg => { if (/shader error|framebuffer is incomplete/i.test(msg.text())) errors.push(msg.text()); });
      const url = new URL("/"+query, "http://127.0.0.1:"+server.address().port);
      if (tools) url.searchParams.set("tools","1");
      await page.goto(url.href);
      await page.locator(!tools ? "#model canvas" : query.includes("layer=ground") ? "#modeGround[aria-pressed=true]" : "#rideToggle").waitFor({ state: "visible" });
      return page;
    }
    if (process.argv.includes("--map-only")) {
      await mapOnlyChecks.checkMapOnly(enter, engine);
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes("--ink")) {
      await ink.checkInk(enter, engine);
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes("--delivery")) {
      await delivery.checkDelivery(enter, engine !== "firefox");
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes("--ride-feel")) {
      await rideFeel.checkRideFeel(enter, {touch:engine === "chromium"});
      await rideEvents.checkRideEvents(enter);
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes("--ride-motion")) {
      await rideTurns.checkRideTurns(enter);
      const wet = await enter({}, "?activity=ride&encounter=truck");
      const tiers = await wet.evaluate(()=>[0,1,2].map(tier=>waterAtSpeed(7.2,-1,tier)));
      assert(tiers.every(t=>t.rings && t.height>.4));
      assert(tiers[0].maxDrops > tiers[1].maxDrops && tiers[1].maxDrops > tiers[2].maxDrops);
      const wetRide = await wet.evaluate(()=>waterTrace(12,1/60));
      assert(wetRide.firstSpray[0]!==null && wetRide.firstSpray[1]>wetRide.firstSpray[0]);
      assert(wetRide.stoppedQuiet && wetRide.outcome==="停车等货车");
      await wet.close();
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes("--puddle")) {
      await puddle.checkPuddle(enter, engine !== "firefox");
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes("--court-road")) {
      await courtFrontage.checkCourt(enter, engine !== "firefox");
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes("--qiushi-north")) {
      await northAvenue.checkNorth(enter, engine !== "firefox");
      assert.deepEqual(errors, []);
      return;
    }
    const page = await enter({ viewport: { width: 1280, height: 800 } });
    const initial = await page.evaluate(() => cycleRead());
    await page.locator("#rideToggle").click();
    await page.waitForFunction(() => cycleRead().phase > 0.01);
    const started = await page.evaluate(() => cycleRead());
    assert(started.active && started.riding && started.remaining > 1000);
    const contact = await page.evaluate(() => checkCycleGround());
    assert(contact.offsetBeyondEnd < .001, "Bike followed an invisible lane beyond the canteen arrival");
    assert(contact.maxGap < .009, "Wheel height disagrees with the atlas road: " + contact.maxGap);
    assert(contact.distinctSurfaces, "The visible approach and plain road beyond must have distinct ground finishes");
    assert.equal(contact.bridgeSeams, 4, "Both ends of both bridges should be sampled");
    assert(contact.largestStep < .045, "Abrupt step at a bridge approach: " + contact.largestStep);
    assert(contact.rampGap < .018, "The approach mesh and wheel disagree: " + contact.rampGap);
    assert(contact.junctionApproaches >= 2, "The commute must enter and leave the avenue crossing");
    assert(contact.junctionGap < .018, "The visible avenue crosses above the wheel: " + contact.junctionGap);
    assert(await page.evaluate(() => libraryInStreetView()) >= 3, "The library is missing from the street-level starting view");
    const route = await page.evaluate(() => cycleTicks(1200));
    assert.equal(route.bridges.length, 2);
    assert(route.followedTurn > Math.PI / 3, "camera did not follow a pronounced bend");
    assert(route.maxFrameTurn < 0.15, "camera snapped through a bend");
    assert.equal((await page.evaluate(() => cycleRead())).form, "pelican");
    assert(
      (await page.locator("#walkStatus").textContent()).includes(
        "已到达东区大食堂",
      ),
    );
    await page.locator("#walkToggle").click();
    const dismounted = await page.evaluate(() => cycleRead());
    assert(dismounted.active && !dismounted.riding);
    for (const {site, gap} of await page.evaluate(() => checkWalkingGround()))
      assert(Math.abs(gap) < .018, site + " walking elevation disagrees with rendered pavement: " + gap);
    const tap = await page.evaluate(() => visibleRoad());
    await page.mouse.click(...tap);
    await page.waitForFunction(() => cycleRead().status.includes("所选路面"));
    await page.locator("#walkToggle").click();
    const restored = await page.evaluate(() => cycleRead());
    assert(
      restored.pan &&
        !restored.active &&
        restored.size === initial.size &&
        restored.zoom === initial.zoom,
    );
    for (const key of ["eye", "target"])
      assert(
        Math.hypot(...restored[key].map((v, i) => v - initial[key][i])) < 1e-5,
      );
    await page.locator("#walkToggle").click();
    assert(!(await page.evaluate(() => cycleRead())).riding);
    await page.keyboard.press("Escape");
    await page.locator("#modeGround").click();
    assert(await page.locator("#rideToggle").isHidden());
    await page.locator("#mode3d").click();
    assert(await page.locator("#rideToggle").isVisible());
    const rack = await page.evaluate(() => parkedBikeScreen());
    await page.mouse.click(...rack);
    await page.waitForFunction(() => cycleRead().active && cycleRead().riding);
    await page.evaluate(() => cycleTicks(23));
    await page.locator("#walkStop").click();
    await page.waitForFunction(() => cycleRead().form === "pelican");
    const parked = await page.evaluate(() => cycleRead());
    await page.waitForTimeout(250);
    const still = await page.evaluate(() => cycleRead());
    assert.deepEqual(still.location, parked.location, "stopped bike drifted");
    assert.equal(still.phase, parked.phase, "stopped pedals continued cycling");
    const pouch = await page.evaluate(() => pouchScreen());
    await page.mouse.click(...pouch);
    await page.waitForFunction(() => cycleRead().effects);
    await page.waitForFunction(() => !cycleRead().effects);
    if (process.env.ATLAS_RIDE_PREVIEW)
      await page.screenshot({ path: process.env.ATLAS_RIDE_PREVIEW });
    // The street runs across the view here. A keyboard rider can still take over without a pointer.
    const keyboardStart = await page.evaluate(() => cycleRead().location);
    await page.keyboard.down("ArrowRight");
    await page.waitForFunction((start) => {
      const pos = cycleRead().location;
      return Math.hypot(pos[0] - start[0], pos[1] - start[1]) > 0.18;
    }, keyboardStart);
    await page.keyboard.up("ArrowRight");
    await page.close();
    const mobile = await enter({
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
    });
    assert.equal(await mobile.locator("#walkStick").count(), 0, "removed steering overlay returned");
    await mobile.locator("#rideToggle").tap();
    await mobile.locator("#walkStop").tap();
    async function tapRoadAndTravel() {
      const before = await mobile.evaluate(() => cycleRead().location);
      const road = await mobile.evaluate(() => visibleRoad());
      await mobile.touchscreen.tap(...road);
      await mobile.waitForFunction(() => cycleRead().status.includes("所选路面"));
      await mobile.waitForFunction((start) => {
        const pos = cycleRead().location;
        return Math.hypot(pos[0] - start[0], pos[1] - start[1]) > 0.18;
      }, before);
    }
    await tapRoadAndTravel();
    await mobile.locator("#walkStop").tap();
    const parkedMobile = await mobile.evaluate(() => cycleRead());
    const canvas = await mobile.locator("#model canvas").boundingBox();
    const x = canvas.x + canvas.width * 0.4, y = canvas.y + canvas.height * 0.45;
    const cdp = await mobile.context().newCDPSession(mobile);
    await cdp.send("Input.dispatchTouchEvent", {type:"touchStart",touchPoints:[{x,y}]});
    await cdp.send("Input.dispatchTouchEvent", {type:"touchMove",touchPoints:[{x:x+48,y:y+10}]});
    await cdp.send("Input.dispatchTouchEvent", {type:"touchCancel",touchPoints:[]});
    const rotated = await mobile.evaluate(() => cycleRead());
    assert.deepEqual(rotated.location, parkedMobile.location, "camera drag selected a destination");
    assert(rotated.status.includes("已停在路上"));
    assert(Math.hypot(...rotated.eye.map((value,i) => value-parkedMobile.eye[i])) > 0.05,
      "dragging the scene did not orbit the parked bike");
    await mobile.locator("#walkToggle").tap();
    assert(!(await mobile.evaluate(() => cycleRead())).riding);
    await tapRoadAndTravel();
    await mobile.locator("#rideToggle").tap();
    assert((await mobile.evaluate(() => cycleRead())).riding);
    await mobile.locator("#rideToggle").tap();
    assert(!(await mobile.evaluate(() => cycleRead())).active);
    assert.equal(
      await mobile.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await delivery.checkDelivery(enter, engine !== "firefox");
    await puddle.checkPuddle(enter, engine !== "firefox");
    await ink.checkInk(enter, engine);
    await rideShoulder.checkShoulder(enter);
    await rideEvents.checkRideEvents(enter);
    await rideFeel.checkRideFeel(enter, {touch:engine === "chromium"});
    await rideTurns.checkRideTurns(enter);
    assert.deepEqual(errors, []);
    console.log("Wheel/rendered surface check:", contact);
    console.log(
      "Desktop: ride entry, pedal phase, full 1.09 km with both bridges, arrival, physical bike rack and pelican air puff, walking road pick, exact original camera and layer switches. Touch: taps move the bike and walker, a cancelled drag only orbits the view, dismount, remount and exit passed.",
    );
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
