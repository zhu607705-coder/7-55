const assert = require("node:assert/strict");

const helpers = `
window.mapGestureState=()=>({steer:[...walk.virtualSteers.values()], orbit:world.controls.enableRotate, auto:walk.autoDriveEnabled, active:!!walk.active});
window.campusHeightInView=()=>{
  const projected=area.outline.map(raw=>{
    const p=plan(raw);
    return world.controls.target.clone().set(p.x,0,-p.y).project(world.camera).y;
  });
  return (Math.max(...projected)-Math.min(...projected))/2;
};
window.mapBodyPixel=()=>{
  world.scene.updateMatrixWorld(true);
  const pos=walk.actor.figure.position, h=world.camera.position.clone();
  for (const y of [1.25,.85,.58,1.5]) for(const dx of [0,.12,-.12]) {
    const [x,v]=screen(h.copy(pos).add({x:dx,y,z:0}));
    world.aimAt({clientX:x,clientY:v});
    if (walk.actor.controlAt(world.ray,world.mapHit()?.distance)==="stand") return [x,v];
  }
  throw Error("No visible bike frame or rider to touch");
};
window.mapRoofPixel=(id)=>{
  const c=world.renderer.domElement;
  for (const y of [.48,.52,.4,.6,.67,.32]) for(const x of [.5,.45,.55,.40,.6,.32,.7]) {
    const px=x*c.clientWidth, py=y*c.clientHeight;
    world.aimAt({clientX:px,clientY:py});
    if(world.mapHit()?.object.userData.id===id) return [px,py];
  }
  throw Error("No visible roof for "+id);
};
`;
async function bare(page) {
  const result=await page.evaluate(()=>{
    const canvas=document.querySelector("#model canvas"), rect=canvas.getBoundingClientRect();
    const corners=[[2,2],[innerWidth-2,2],[innerWidth-2,innerHeight-2],[2,innerHeight-2]];
    return {size:[rect.x,rect.y,rect.width,rect.height],viewport:[0,0,innerWidth,innerHeight],
      overflow:document.documentElement.scrollWidth>innerWidth || document.documentElement.scrollHeight>innerHeight,
      tools:[...document.querySelectorAll("[data-atlas-tools] button,[data-atlas-tools] select,[data-atlas-tools] input,.maplabel")]
        .filter(el=>el.getClientRects().length).map(el=>el.id),
      hit:corners.every(([x,y])=>document.elementFromPoint(x,y)===canvas)};
  });
  assert.deepEqual(result.size,result.viewport);
  assert.deepEqual(result.tools,[]);
  assert(result.hit && !result.overflow, JSON.stringify(result));
}
async function checkMapOnly(enter, engine) {
  const desktop=await enter({viewport:{width:1280,height:720}},"",false);
  try {
    await bare(desktop);
    await desktop.mouse.click(...await desktop.evaluate(()=>parkedBikeScreen()));
    assert((await desktop.evaluate(()=>cycleRead())).riding);
    await desktop.keyboard.down("Space");
    await desktop.waitForFunction(()=>cycleRead().form==="pelican");
    await desktop.keyboard.up("Space");
    await bare(desktop);
    await desktop.mouse.click(...await desktop.evaluate(()=>mapBodyPixel()));
    assert((await desktop.evaluate(()=>cycleRead())).active && !(await desktop.evaluate(()=>cycleRead())).riding);
    await desktop.keyboard.press("Escape");
    assert(!(await desktop.evaluate(()=>cycleRead())).active);
    await desktop.goto(new URL("?place=830",desktop.url()).href);
    await desktop.mouse.click(...await desktop.evaluate(()=>mapRoofPixel("830")));
    assert((await desktop.evaluate(()=>cycleRead())).active);
    await bare(desktop);
    await desktop.keyboard.press("Escape");
    await desktop.locator("#credit").waitFor({state:"hidden"});
    await desktop.keyboard.press("i");
    assert(await desktop.locator('#credit a[href*="openstreetmap.org/copyright"]').isVisible());
  } finally { await desktop.close(); }
  if (engine==="chromium") {
    const phone=await enter({viewport:{width:390,height:844},isMobile:true,hasTouch:true},"?activity=cycle&encounter=egrets&style=illustrated",false);
    try {
      const cdp=await phone.context().newCDPSession(phone);
      const send=(type,points)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points.map(([x,y],id)=>({id,x,y}))});
      await bare(phone);
      assert((await phone.evaluate(()=>mapGestureState())).auto);
      const [x,y]=await phone.evaluate(()=>mapBodyPixel());
      await send("touchStart",[[x,y]]); await send("touchMove",[[x+34,y]]);
      assert.deepEqual((await phone.evaluate(()=>mapGestureState())).steer,[1]);
      await send("touchCancel",[]);
      const cancelled=await phone.evaluate(()=>mapGestureState());
      assert(cancelled.active && cancelled.orbit && !cancelled.steer.length);
      await send("touchStart",[[80,200],[200,200]]);
      await send("touchMove",[[65,200],[215,200]]); await send("touchEnd",[]);
      assert((await phone.evaluate(()=>mapGestureState())).active,"Pinch exited the ride");
      await send("touchStart",[[80,200],[200,200]]); await send("touchEnd",[]);
      assert(!(await phone.evaluate(()=>mapGestureState())).active,"Two-finger tap did not return to the map");
      await bare(phone);
      assert(await phone.evaluate(()=>campusHeightInView())>.85,"Portrait opens on a tiny campus surrounded by empty margins");
    } finally { await phone.close(); }
  }
  console.log("Edge-to-edge map, rack to bicycle, dismount, building to street and return passed. Touch steering, pinch and two-finger return exercised on Chromium.");
}
module.exports={helpers,checkMapOnly};
