const assert = require("node:assert/strict");

const helpers = `
window.tickTowardLibraryJunction = offset => {
  const total = commuteRoute.points.at(-1).metres;
  const stop = commuteRoute.points[1].metres + offset;
  for(let frames=0; walk.legs && total - walk.remaining < stop && frames<4000; frames++) {
    cancelAnimationFrame(walk.frame);
    walk.tick(walk.last + 1000/60);
  }
  cancelAnimationFrame(walk.frame);
};
window.turnCameraState = () => {
  const arm = world.camera.position.clone().sub(world.controls.target);
  return {azimuth:Math.atan2(arm.x,arm.z), pitch:arm.angleTo(arm.clone().set(0,1,0)),
    radius:arm.length(), heading:walk.cameraHeading, orbiting:walk.orbiting, moving:!!walk.legs};
};
window.turnRoadTarget = () => {
  world.scene.updateMatrixWorld(true);
  world.camera.updateMatrixWorld(true);
  const r = world.host.getBoundingClientRect();
  for (const ahead of [10,8,6,5,4,12,14,16,18]) {
    const point = walk.ridePose(walk.rideStation + ahead).position;
    const [x,y] = screen(point);
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    world.aimAt({clientX:x,clientY:y});
    const hit = world.mapHit();
    if (document.elementFromPoint(x,y) === world.renderer.domElement && !walk.actor.controlAt(world.ray,hit?.distance) && hit?.point.distanceTo(point) < .15 && world.ground.features.get(pickGround(hit))?.walkPath)
      return [x,y];
  }
  throw Error("No exposed road ahead through the bend");
};
window.turnKey = (offset = 16) => {
  const delta = walk.ridePose(walk.rideStation + offset).position.sub(walk.actor.figure.position);
  const directions = [["ArrowRight",1,0],["ArrowLeft",-1,0],["ArrowUp",0,1],["ArrowDown",0,-1]];
  return directions.map(([key,right,forward]) => {
    const [dx,dz] = walk.screenDirection(right,forward,1);
    return [key,dx*delta.x+dz*delta.z];
  }).sort((a,b) => b[1] - a[1])[0][0];
};
window.turnHandoverTrace = (frames, finishTurnaround = false) => {
  const actor = walk.actor.figure;
  const start = actor.position.clone();
  const previous = actor.position.clone();
  let heading = actor.rotation.y, maxStep = 0, maxYawStep = 0, reverseMetres = 0, sawTurnaround = false;
  let lateralSpan = 0;
  const initialHeading = heading;
  for (let i=0; i<frames; i++) {
    cancelAnimationFrame(walk.frame);
    walk.tick(walk.last + 1000/60);
    const turn = actor.rotation.y - heading;
    const dx = actor.position.x - previous.x, dz = actor.position.z - previous.z;
    reverseMetres += Math.max(0, dx*Math.sin(heading) + dz*Math.cos(heading));
    sawTurnaround ||= !!walk.reversal;
    lateralSpan = Math.max(lateralSpan, Math.abs((actor.position.x-start.x)*Math.cos(initialHeading) -
      (actor.position.z-start.z)*Math.sin(initialHeading)));
    maxStep = Math.max(maxStep, previous.distanceTo(actor.position));
    maxYawStep = Math.max(maxYawStep, Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn))));
    previous.copy(actor.position);
    heading = actor.rotation.y;
    if (finishTurnaround && sawTurnaround && !walk.reversal && walk.rideStation > 2) break;
  }
  cancelAnimationFrame(walk.frame);
  return {distance:start.distanceTo(actor.position), manual:walk.manualDrive?.movable ?? false,
    remaining:walk.remaining, position:actor.position.toArray(), maxStep,maxYawStep,reverseMetres,sawTurnaround,lateralSpan,
    netYaw:Math.abs(Math.atan2(Math.sin(heading-initialHeading),Math.cos(heading-initialHeading)))};
};
window.readRideBend = (markIndex = 1) => {
  // Sample actual transforms at 60 Hz through the selected junction.
  const marks = commuteRoute.points, apex = marks[markIndex].metres, total = marks.at(-1).metres;
  const angle = (a,b) => Math.atan2(Math.sin(a-b), Math.cos(a-b));
  const deg = r => r * 180 / Math.PI;
  const samples = [];
  const rear = walk.actor.figure.getObjectByName("后轮");
  const surfaces = [...world.ground.batches.values()];
  let previous, offRoad = 0, frameCount = 0;
  while (walk.legs && total - walk.remaining < apex + 22 && ++frameCount < 30000) {
    cancelAnimationFrame(walk.frame);
    walk.tick(walk.last + 1000 / 60);
    const d = total - walk.remaining;
    if (d < apex - 12) continue;

    const position = walk.actor.figure.position;
    const wheel = rear.getWorldPosition(position.clone());
    const arm = world.camera.position.clone().sub(world.controls.target);
    const bike = walk.actor.figure.children[0];
    const row = {
      d, x:position.x,z:position.z, rearX:wheel.x,rearZ:wheel.z,
      body:walk.actor.figure.rotation.y, camera:Math.atan2(arm.x,arm.z),
      steer:bike.userData.steeringAngle, lean:walk.actor.figure.rotation.z,
      speed:walk.rideSpeed,
    };
    // Limit the raycast to a wheel-height band: roofs, trees and overpasses above
    // the road do not count as pavement supporting the rear tyre.
    if (samples.length % 6 === 0) {
      world.ray.set(wheel.clone().setY(position.y + .15), position.clone().set(0,-1,0));
      const deck = world.ray.intersectObjects(surfaces,false).some(hit =>
        Math.abs(position.y - hit.point.y) < .08 && world.ground.features.get(pickGround(hit))?.walkPath);
      if (!deck) offRoad++;
    }
    if (previous) {
      row.path = Math.atan2(row.x - previous.x,row.z - previous.z);
      row.rearPath = Math.atan2(row.rearX - previous.rearX,row.rearZ - previous.rearZ);
      row.rearSpeed = Math.hypot(row.rearX-previous.rearX,row.rearZ-previous.rearZ) * 60;
    }
    samples.push(row);
    previous = row;
  }
  cancelAnimationFrame(walk.frame);
  const maximumRate = field => {
    let peak = 0;
    for (let i=2;i<samples.length;i++)
      peak = Math.max(peak,Math.abs(deg(angle(samples[i][field],samples[i-1][field]))) * 60);
    return peak;
  };
  const nearest = offset => samples.reduce((a,b) =>
    Math.abs(a.d-apex-offset)<Math.abs(b.d-apex-offset)?a:b);
  const inBend = samples.filter(p => Math.abs(p.d-apex)<5);
  const middleMetre = samples.filter(p => Math.abs(p.d-apex) <= .5);
  const exit = nearest(18), entry = nearest(-10), midpoint = nearest(0);
  return {
    apex, entrySpeed:entry.speed, midpointSpeed:midpoint.speed, exitSpeed:exit.speed,
    entryRearSpeed:entry.rearSpeed, midpointRearSpeed:midpoint.rearSpeed, exitRearSpeed:exit.rearSpeed,
    midpointMetreRearSpeed:middleMetre.reduce((sum,p) => sum+p.rearSpeed,0) / middleMetre.length,
    midpointPeakRearSpeed:Math.max(...middleMetre.map(p => p.rearSpeed)),
    maxBodyYaw:maximumRate("body"), maxCameraYaw:maximumRate("camera"),
    maxPathYaw:maximumRate("path"), maxRearYaw:maximumRate("rearPath"),
    steerDegrees:Math.max(...inBend.map(r=>Math.abs(deg(r.steer)))),
    exitSteer:Math.abs(deg(exit.steer)), turnDegrees:Math.abs(deg(angle(exit.body,entry.body))),
    exitViewError:Math.abs(deg(angle(exit.camera-exit.body,entry.camera-entry.body))),
    samples:samples.length, offRoad,
  };
};
`;
async function checkRideTurns(enter) {
  const page = await enter({ viewport: { width: 1280, height: 800 } });
  await page.locator("#rideToggle").click();
  // The first turn exits the library street, the second turns toward the bridge,
  // and the third turns onto the canteen approach. Exercise both steering directions.
  const bends = await page.evaluate(() => [1,12,18].map(index => readRideBend(index)));
  for (const b of bends) {
    assert(b.samples > 120, "missing ride samples at " + b.apex);
    assert.equal(b.offRoad, 0, "rear wheel left the visible road at " + b.apex);
    assert(b.midpointSpeed < 6.4, "a near-right-angle turn was taken at full straight-line speed");
    assert(b.turnDegrees > 65 && b.turnDegrees < 115, "rider did not follow the junction");
    assert(b.maxBodyYaw < 100, "rider pivoted too far in one simulation step: " + b.maxBodyYaw);
    assert(b.maxPathYaw < 120, "path direction snapped at the road node: " + b.maxPathYaw);
    assert(b.maxRearYaw < 150, "rear wheel slid abruptly sideways: " + b.maxRearYaw);
    assert(b.maxCameraYaw < 85 && b.exitViewError < 4, "camera overshot the junction or stayed behind");
    assert(b.steerDegrees > 3 && b.exitSteer < 4, "front wheel did not steer and unwind");
  }
  assert(bends[0].exitSpeed > bends[0].midpointSpeed + 1, "bike did not regain speed on exit");
  console.log("Campus turns (60 Hz):", bends);
  await page.locator("#rideToggle").click();
  await page.locator("#rideToggle").click();
  await page.evaluate(() => tickTowardLibraryJunction(-2));
  const canvas = await page.locator("#model canvas").boundingBox();
  const x = canvas.x + canvas.width*.7, y = canvas.y + canvas.height*.32;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 46, y + 12, {steps:3});
  const grabbed = await page.evaluate(() => turnCameraState());
  assert(grabbed.orbiting && grabbed.moving, "camera drag must keep the bicycle moving");
  await page.evaluate(() => tickTowardLibraryJunction(2));
  const held = await page.evaluate(() => turnCameraState());
  const diff = (a,b) => Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  assert(diff(held.azimuth,grabbed.azimuth) < .025, "automatic follow fought the drag");
  assert(Math.abs(held.pitch-grabbed.pitch) < .01 && Math.abs(held.radius-grabbed.radius) < .02);
  await page.mouse.up();
  await page.evaluate(() => tickTowardLibraryJunction(18));
  const released = await page.evaluate(() => turnCameraState());
  assert(released.moving && !released.orbiting, "releasing camera drag picked a road");
  assert(diff(released.azimuth-released.heading,held.azimuth-held.heading) < .12,
    "follow discarded the chosen camera angle on release");

  await page.locator("#rideToggle").click();
  await page.locator("#rideToggle").click();
  await page.evaluate(() => tickTowardLibraryJunction(-2));
  const beforeTap = await page.evaluate(() => cycleRead());
  const target = await page.evaluate(() => turnRoadTarget());
  await page.mouse.click(...target);
  const continued = await page.evaluate(() => turnHandoverTrace(8));
  assert(continued.remaining > 990 && continued.remaining < beforeTap.remaining && !continued.manual,
    "a tap on asphalt commandeered the guided ride");
  assert(continued.maxStep < .15 && Math.hypot(...beforeTap.actor.map((v,i) => v-continued.position[i])) < 1,
    "tapping the asphalt moved the rider off the bend");
  await page.locator("#walkStop").click();
  const stopped = await page.evaluate(() => turnHandoverTrace(30));
  assert(stopped.distance < .001 && stopped.maxYawStep < .001, "stopped bicycle kept steering");

  await page.locator("#rideToggle").click();
  await page.locator("#rideToggle").click();
  await page.evaluate(() => tickTowardLibraryJunction(-2));
  const key = await page.evaluate(() => turnKey());
  await page.keyboard.down(key);
  const driven = await page.evaluate(() => turnHandoverTrace(75));
  await page.keyboard.up(key);
  assert(driven.manual && driven.distance > 2 && driven.maxStep < .18 && driven.maxYawStep < .05,
    "keyboard takeover jumped at the corner or stalled: " + JSON.stringify(driven));
  const parked = await page.evaluate(() => turnHandoverTrace(30));
  assert(!parked.manual && parked.distance < .001 && parked.maxYawStep < .001, "released key still controlled the bicycle");

  await page.locator("#rideToggle").click();
  await page.locator("#rideToggle").click();
  await page.evaluate(() => tickTowardLibraryJunction(-40));
  const reverseKey = await page.evaluate(() => turnKey(-18));
  await page.keyboard.down(reverseKey);
  const turnaround = await page.evaluate(() => turnHandoverTrace(1200,true));
  await page.keyboard.up(reverseKey);
  assert(turnaround.sawTurnaround && turnaround.lateralSpan > 1 && turnaround.netYaw > 2.8 && turnaround.reverseMetres < .2 &&
    turnaround.maxStep < .19 && turnaround.maxYawStep < .05, "turnaround rolled backwards or snapped: " + JSON.stringify(turnaround));
  console.log("Mid-corner road tap, camera drag and keyboard takeover passed. Reverse-key U-turn:", turnaround);
  await page.close();
}
module.exports = { helpers, checkRideTurns };
