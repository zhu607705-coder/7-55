const assert = require("node:assert/strict");

const helpers = `
const shoulderGray = 0x939b99, gutterGray = 0xb9bdb5, outerLine = 0xebe8da, cycleRed = 0xbb9681;
function shoulderSection(station, side) {
  let i = commuteRoute.legs.findIndex((_, j) => station <= commuteRoute.points[j + 1].metres);
  if (i < 0) i = commuteRoute.legs.length - 1;
  const [a,b,from,to] = commuteRoute.legs[i];
  const [ax,az] = walk.network.position([a,b,from]), [bx,bz] = walk.network.position([a,b,to]);
  const length = Math.hypot(bx-ax, bz-az), dx = (bx-ax)/length, dz = (bz-az)/length;
  const s = station - commuteRoute.points[i].metres;
  return world.controls.target.clone().set(ax+dx*s-dz*side, 1, az+dz*s+dx*side);
}
function shoulderDeck(point) {
  world.ray.set(point.clone().setY(2), point.clone().set(0,-1,0));
  return world.ray.intersectObjects([...world.ground.batches.values()], false)[0];
}
function shoulderColor(hit) { return hit?.object.material.color.getHex(); }
window.measureShoulder = (station, halfWidth) => {
  const samples = [];
  for (let side = .01; side < halfWidth + .32; side += .04) {
    const hit = shoulderDeck(shoulderSection(station,side));
    samples.push({side, y:hit?.point.y, color:shoulderColor(hit), owner:hit && pickGround(hit)});
  }
  const paving = samples.filter(s => s.color === shoulderGray || s.color === gutterGray || s.color === outerLine);
  const red = samples.filter(s => s.color === cycleRed);
  const lane = red.at(-1);
  return {width: paving.length ? paving.at(-1).side - paving[0].side + .04 : 0,
    edge:paving.at(-1)?.side ?? 0, inner:paving[0]?.side, maxLane:lane?.side,
    gray:paving.some(s=>s.color===shoulderGray), gutter:paving.some(s=>s.color===gutterGray), line:paving.some(s=>s.color===outerLine),
    sameOwner:!!lane && paving.every(s=>s.owner===lane.owner && world.ground.features.get(s.owner)?.walkPath),
    maxRise:samples.reduce((peak,s,i) => !i || s.side > halfWidth-.05 ? peak :
      Math.max(peak, Math.abs(s.y - samples[i-1].y)), 0)};
};
window.openShoulderWidths = () => [89.01, 248.33, 268.0, 270.6, 273.3, 543.95, 546.25, 548.6, commuteRoute.points.at(-1).metres+2]
  .map(s => window.measureShoulder(s, 2.9).width);
window.openShoulderSample = () => {
  // Advance from the ordinary campus ride entry onto the library straightaway.
  cycleTicks(16);
  cancelAnimationFrame(walk.frame);
};
window.findShoulderClick = (wantShoulder, alongside = false, stations = []) => {
  const actor = walk.actor.figure;
  world.scene.updateMatrixWorld(true);
  world.camera.updateMatrixWorld(true);
  const a = commuteRoute.points[0];
  const b = commuteRoute.points[1];
  const at = ((actor.position.x-a.x)*(b.x-a.x) + (actor.position.z-a.z)*(b.z-a.z)) / Math.hypot(b.x-a.x,b.z-a.z);
  const candidates = stations.length ? stations : (alongside ? [0,.03,-.03] : [6.4,7.6,5,4.1,9]).map(s => at+s);
  for (const station of candidates) {
    for (const side of (wantShoulder ? [1.76,1.67,1.86] : [.76,.86,.66])) {
      const dest = shoulderDeck(shoulderSection(station, side));
      if (shoulderColor(dest)!==(wantShoulder ? shoulderGray : cycleRed)) continue;
      const [x,y] = screen(dest.point);
      if (document.elementFromPoint(x,y) !== world.renderer.domElement) continue;
      world.aimAt({clientX:x, clientY:y});
      const visible = world.mapHit();
      if (visible?.point.distanceTo(dest.point) < .05 && world.ground.features.get(pickGround(visible))?.walkPath)
        return {screen:[x,y], world:dest.point.toArray()};
    }
  }
  throw Error("No exposed " + (wantShoulder ? "gray shoulder" : "red cycle lane") + " in rider's view");
};
function tyreContacts() {
  const actor = walk.actor.figure;
  actor.updateMatrixWorld(true);
  return ["前轮","后轮"].map(name => {
    const tread = actor.getObjectByName(name).getObjectByName("轮胎、辐条与反光片");
    const vertices = tread.geometry.attributes.position;
    const p = actor.position.clone(), lowest = actor.position.clone().setY(Infinity);
    for (let i=0; i<vertices.count; i++) {
      p.fromBufferAttribute(vertices,i).applyMatrix4(tread.matrixWorld);
      if (p.y < lowest.y) lowest.copy(p);
    }
    const hit = shoulderDeck(lowest);
    return {color:shoulderColor(hit), gap:hit && lowest.y-hit.point.y,
      owned:!!(hit && world.ground.features.get(pickGround(hit))?.walkPath)};
  });
}
window.finishShoulderTrip = (checkBypass = false) => {
  let frames = 0, checked = 0, maxGap = 0, offShoulder = 0, penaltyFrames = 0;
  while (walk.legs && frames++ < 600) {
    cancelAnimationFrame(walk.frame);
    walk.tick(walk.last+1000/60);
    if (!checkBypass) continue;
    if (walk.rideEvents.speedTime > 0) penaltyFrames++;
    if (frames%4 === 1) {
      for (const tyre of tyreContacts()) {
        checked++;
        maxGap = Math.max(maxGap, Math.abs(tyre.gap));
        if (!tyre.owned || tyre.color !== shoulderGray) offShoulder++;
      }
    }
  }
  cancelAnimationFrame(walk.frame);
  return {position:walk.actor.figure.position.toArray(), finished:!walk.legs, tyres:tyreContacts(),
    status:walk.status.textContent, checked,maxGap,offShoulder,penaltyFrames, passage:walk.rideEvents.passages.get(0)};
};
`;
async function checkShoulder(enter) {
  for (const touch of [false,true]) {
    const options = touch ? {viewport:{width:844,height:390}, isMobile:true, hasTouch:true}
      : {viewport:{width:1280,height:800}};
    const p = await enter(options);
    try {
      const ride = p.locator("#rideToggle");
      if (touch) await ride.tap();
      else await ride.click();
      if (!touch) {
        const sections = await p.evaluate(() => [measureShoulder(17.81,2.25), measureShoulder(106.2,2.9)]);
        for (const [i,section] of sections.entries()) {
          const width = i ? 1.1 : .9, outer = i ? 2.9 : 2.25;
          assert(section.gray && section.gutter && section.line, "missing gray paving, outside gutter or white edge line");
          assert(Math.abs(section.width-width) < .09 && Math.abs(section.edge-outer) < .12,
            "shoulder width or road boundary changed: " + JSON.stringify(section));
          assert(section.inner > section.maxLane && section.sameOwner, "shoulder must sit outside the red lane and pick its road");
          assert(section.maxRise < .035, "step between shoulder and pavement: " + section.maxRise);
        }
        const open = await p.evaluate(() => openShoulderWidths());
        assert(open.every(width=>width===0), "shoulder ran across a junction, bridge deck or past the canteen arrival");
        const joined = await p.evaluate(() => [198.77,198.97].map(s => measureShoulder(s,2.9).width));
        assert(joined.every(width=>width>.8), "a survey node cut a gap in a continuous shoulder");
        console.log("Rendered shoulder cross-sections (metres):", sections);
      }
      await p.evaluate(() => openShoulderSample());
      if (touch) await p.locator("#walkStop").tap();
      else await p.locator("#walkStop").click();
      for (const [shoulder,alongside] of [[true,true],[false,true],[true,false],[false,false]]) {
        const dest = await p.evaluate(([gray, near]) => findShoulderClick(gray,near), [shoulder,alongside]);
        if (touch) await p.touchscreen.tap(...dest.screen);
        else await p.mouse.click(...dest.screen);
        const stop = await p.evaluate(() => finishShoulderTrip());
        assert(stop.finished && /已到达/.test(stop.status), "tap did not complete a road trip: " + stop.status);
        assert(Math.hypot(stop.position[0]-dest.world[0],stop.position[2]-dest.world[2])<.42,
          "rider did not reach the tapped surface");
        for (const tyre of stop.tyres) {
          assert(tyre.owned && Math.abs(tyre.gap)<.025, "tyre not supported by a pickable road: " + JSON.stringify(tyre));
          assert.equal(tyre.color, shoulder ? 0x939b99 : 0xbb9681, "both wheels must stand on the selected surface");
        }
        console.log(touch ? "Touch" : "Mouse", shoulder ? "shoulder" : "lane", "tyre gaps (m)", alongside ? "beside" : "ahead", stop.tyres.map(t=>t.gap));
      }
      async function clickGrayAt(stations, trace) {
        const dest = await p.evaluate(s => findShoulderClick(true,false,s), stations);
        if (touch) await p.touchscreen.tap(...dest.screen);
        else await p.mouse.click(...dest.screen);
        const trip = await p.evaluate(trace => finishShoulderTrip(trace), trace);
        assert(trip.finished && /已到达硬路肩/.test(trip.status));
        assert(Math.hypot(trip.position[0]-dest.world[0], trip.position[2]-dest.world[2]) < .42);
        return trip;
      }
      // Start afresh so even a previous lateral manoeuvre has no bearing on the view.
      if (touch) { await ride.tap(); await ride.tap(); }
      else { await ride.click(); await ride.click(); }
      await p.evaluate(() => openShoulderSample());
      const start = await clickGrayAt([25,24,26,23], false);
      assert(start.tyres.every(t => t.color === 0x939b99) && !start.passage, "bypass must start on gray before the rollers");
      const bypass = await clickGrayAt([36,37,35.5,38,35,34.5], true);
      assert(bypass.checked >= 32 && bypass.offShoulder === 0, "bike left the shoulder to follow the red lane: " + JSON.stringify(bypass));
      assert(bypass.maxGap < .025, "wheel rose over a roller while on the shoulder: " + bypass.maxGap);
      assert.equal(bypass.penaltyFrames, 0, "passing beside the physical rollers caused a speed effect");
      assert(bypass.passage?.bypassed && !bypass.passage.success, "roller bypass did not reach the ride record");
      console.log(touch ? "Touch" : "Mouse", "shoulder past rollers", bypass.checked, "tyre checks, max gap (m)", bypass.maxGap);
    } finally {
      await p.close();
    }
  }
}
module.exports = {helpers, checkShoulder};
