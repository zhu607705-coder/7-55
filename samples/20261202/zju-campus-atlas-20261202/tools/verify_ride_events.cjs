// Exercise production input and movement. Between gestures advance the real ride clock
// deterministically so the running browser and the tests always agree on the road position.
const assert = require("node:assert/strict");

const helpers = `
window.eventSnapshot = () => {
  const e = walk.rideEvents?.current;
  return {
    kind:e?.kind, status:e?.status, distance:e?.distance, index:e?.index,
    bellWaves:walk.actor.figure.getObjectByName("铃响的弧线")?.visible,
    speed:walk.rideSpeed, remaining:walk.remaining, riding:walk.riding,
    moving:!!walk.legs, message:walk.status.textContent
  };
};
window.approachRideEvent = ({kind, status, within = Infinity}) => {
  let frames = 0, minPitch = 0, maxPitch = 0;
  const start = walk.remaining;
  while (frames++ < 4500) {
    const e = window.eventSnapshot();
    minPitch = Math.min(minPitch, walk.actor.figure.rotation.x);
    maxPitch = Math.max(maxPitch, walk.actor.figure.rotation.x);
    if (e.kind === kind && e.status === status && e.distance <= within) {
      cancelAnimationFrame(walk.frame);
      return { ...e, minPitch, maxPitch };
    }
    if (!walk.legs) break;
    cancelAnimationFrame(walk.frame);
    walk.tick(walk.last + 40);
  }
  throw Error("No " + kind + "/" + status + " within " + within + "m from " + start + "; " + JSON.stringify(window.eventSnapshot()));
};
window.stepRideClock = frames => {
  for (let i = 0; i < frames; i++) {
    cancelAnimationFrame(walk.frame);
    walk.tick(walk.last + 40);
  }
  cancelAnimationFrame(walk.frame);
  return window.eventSnapshot();
};
window.bellScreen = () => {
  const bell = walk.actor.figure.getObjectByName("车把铃");
  return screen(bell.getWorldPosition(world.controls.target.clone()));
};
window.eventScreen = () => {
  const event = walk.rideEvents.current;
  const rect = world.host.getBoundingClientRect();
  world.scene.updateMatrixWorld(true);
  world.camera.updateMatrixWorld(true);
  for (const mesh of event.targets) {
    mesh.geometry.computeBoundingBox();
    const p = mesh.geometry.boundingBox.getCenter(world.controls.target.clone());
    mesh.localToWorld(p);
    const [x,y] = screen(p);
    if (x < rect.left+2 || x >= rect.right-2 || y < rect.top+2 || y >= rect.bottom-2) continue;
    if (document.elementFromPoint(x,y) === world.renderer.domElement) return [x,y];
  }
  throw Error("No visible target for " + event.kind + " at " + event.distance);
};
`;

async function checkRideEvents(enter) {
  const approach = (page, kind, status, within) =>
    page.evaluate(args => approachRideEvent(args), {kind, status, within});
  const step = (page, frames) => page.evaluate(n => stepRideClock(n), frames);
  const coords = page => page.evaluate(() => eventScreen());

  const desktop = await enter({viewport:{width:1280, height:800}});
  await desktop.locator("#rideToggle").click();
  const bump = await approach(desktop, "rollers", "ready", 4);
  const [x,y] = await coords(desktop);
  await desktop.mouse.move(x,y);
  await desktop.mouse.down();
  const cleared = await approach(desktop, "rollers", "success", 5);
  await desktop.mouse.up();
  assert.equal(cleared.index, bump.index, "first rubber strip should be crossed when standing");
  assert(cleared.moving && cleared.speed > 4);
  assert(cleared.minPitch < -.01 && cleared.maxPitch > .01, "front and rear wheels must climb the raised rubber in sequence");
  assert(cleared.distance >= 1.47, "award only when the rear wheel has cleared the last strip");

  await approach(desktop, "leaves", "ready", 5);
  await desktop.mouse.click(...await desktop.evaluate(() => bellScreen()));
  const wrongAction = await step(desktop, 1);
  assert.equal(wrongAction.status, "ready", "the bell should not clear a leaf pile");
  const puff = await desktop.evaluate(() => pouchScreen());
  await desktop.mouse.click(...puff);
  const blown = await step(desktop, 3);
  assert.equal(blown.status, "success", "tapping the visible pelican pouch should scatter the approaching leaf pile");
  assert(blown.moving && blown.kind === "leaves");
  if (process.env.ATLAS_ENCOUNTER_PREVIEW) {
    await step(desktop, 5);
    await desktop.screenshot({path:process.env.ATLAS_ENCOUNTER_PREVIEW});
  }

  await approach(desktop, "crossing", "ready", 5);
  await desktop.mouse.click(...await coords(desktop));
  const yielded = await step(desktop, 2);
  assert.equal(yielded.status, "success", "students should respond to a click in the street");
  assert(yielded.moving && yielded.kind === "crossing");
  const giveWay = await approach(desktop, "crossing", "miss", 5);
  assert.notEqual(giveWay.index, yielded.index);
  const waiting = await step(desktop, 27);
  assert(waiting.moving && waiting.speed < .1, "let pedestrians cross before pulling away");
  const resumed = await step(desktop, 48);
  assert(resumed.moving && resumed.speed > 2.5 && resumed.remaining < waiting.remaining);
  await desktop.evaluate(() => cycleTicks(1200));
  const arrived = await desktop.evaluate(() => eventSnapshot());
  assert(!arrived.moving && arrived.speed === 0);
  for (const receipt of ["已到达东区大食堂","离座过带","吹开落叶","响铃","停车礼让"])
    assert(arrived.message.includes(receipt), "arrival is missing the played outcome: " + receipt);
  await desktop.close();

  const mobile = await enter({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await mobile.locator("#rideToggle").tap();
  const first = await approach(mobile, "rollers", "ready", 4);
  const cdp = await mobile.context().newCDPSession(mobile);
  const [touchX,touchY] = await coords(mobile);
  await cdp.send("Input.dispatchTouchEvent", {type:"touchStart",touchPoints:[{x:touchX,y:touchY}]});
  await cdp.send("Input.dispatchTouchEvent", {type:"touchCancel",touchPoints:[]});
  const missed = await approach(mobile, "rollers", "miss", 4);
  assert.equal(first.index, missed.index);
  const afterImpact = await step(mobile, 8);
  assert(afterImpact.moving && afterImpact.speed < first.speed - 1, "missed timing should cost actual speed");
  const recovered = await approach(mobile, "leaves", "ready", 5);
  assert(recovered.speed > afterImpact.speed + 1, "a missed bump must allow recovery by the next encounter");
  await mobile.touchscreen.tap(...await coords(mobile));
  assert.equal((await step(mobile, 2)).status, "success");
  await mobile.locator("#walkToggle").tap();
  assert.equal((await mobile.evaluate(() => eventSnapshot())).riding, false);
  await mobile.locator("#rideToggle").tap();
  await approach(mobile, "crossing", "ready", 5);
  const bell = await mobile.evaluate(() => bellScreen());
  await mobile.touchscreen.tap(...bell);
  assert.equal((await step(mobile, 2)).status, "success", "tap the actual handlebar bell");
  assert((await mobile.evaluate(() => eventSnapshot())).bellWaves);
  await mobile.locator("#rideToggle").tap();
  assert.equal(await mobile.locator("#walkStick").count(), 0);
  await mobile.close();
  console.log("Road encounters: played all three on desktop; touch hold cancellation caused a missed bump and measured speed loss/recovery; tapping roadside objects and dismount/remount passed.");
}
module.exports = {helpers, checkRideEvents};
