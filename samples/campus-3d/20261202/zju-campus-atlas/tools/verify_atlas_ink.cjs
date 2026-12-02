const assert = require("node:assert/strict");

// Read the presented canvas inside the normal on-demand frame, before the browser clears it.
const helpers = `
window.inspectCampusInk = () => new Promise((resolve,reject) => {
  const ink = world.campusInk, originalRender = ink.render, originalFrame = world.onFrame;
  let rendered = null;
  ink.render = function(scene,eye,sun) {
    rendered = eye;
    return originalRender(scene,eye,sun);
  };
  world.onFrame = () => {
    ink.render = originalRender;
    world.onFrame = originalFrame;
    try {
      originalFrame();
      const view = world.renderer.domElement;
      const copy=document.createElement("canvas");
      copy.width=224; copy.height=Math.max(48,Math.round(224*view.height/view.width));
      const ctx=copy.getContext("2d",{willReadFrequently:true});
      const read=()=>{ctx.drawImage(view,0,0,copy.width,copy.height);return ctx.getImageData(0,0,copy.width,copy.height).data;};
      const styled=read();
      world.renderer.render(world.scene,world.camera);
      const original=read();
      let changed=0; const colors=new Set();
      for(let i=0;i<styled.length;i+=4){
        const delta=Math.abs(styled[i]-original[i])+Math.abs(styled[i+1]-original[i+1])+Math.abs(styled[i+2]-original[i+2]);
        if(delta>=12) changed++;
        colors.add((styled[i]>>3)*1024+(styled[i+1]>>3)*32+(styled[i+2]>>3));
      }
      originalRender(world.scene,world.camera,world.sun);
      resolve({changed:changed/(styled.length/4),colors:colors.size,gl:world.renderer.getContext().getError(),
        correctCamera:rendered===world.camera,orthographic:!!world.camera.isOrthographicCamera,
        eyeHeight:walk.active ? world.camera.position.y-walk.actor.figure.position.y : null, ground:!!world.groundOnly,riding:!!walk.riding,onFoot:!!walk.active&&!walk.riding});
    } catch(e) {reject(e);}
  };
  world.invalidate();
});
`;
async function checkInk(enter,engine) {
  const touch=engine!=="firefox";
  const page=await enter(touch ? {viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2}
    : {viewport:{width:1280,height:800}});
  async function press(id) {const el=page.locator(id); if(touch) await el.tap(); else await el.click();}
  async function check(name, flags={}) {
    const f=await page.evaluate(()=>inspectCampusInk());
    assert(f.correctCamera && f.gl===0 && f.changed>.025 && f.colors>28,name+" "+JSON.stringify(f));
    for(const [k,v] of Object.entries(flags)) assert.equal(f[k],v,name+" "+k);
    console.log("Campus ink",engine,name,Math.round(100*f.changed)+"% visibly changed",f.colors,"color groups");
  }
  try {
    await check("campus overview",{orthographic:true});
    await press("#zoomIn"); await check("zoom",{orthographic:true});
    await press("#modeGround"); await check("independent ground",{orthographic:true,ground:true});
    const loaded=page.waitForResponse(r=>r.url().startsWith("https://map.zju.edu.cn/geowebcache/service/wms?"));
    await press("#modeMap"); assert.equal((await loaded).status(),200);
    assert(await page.locator("#paper").isVisible() && !(await page.locator("#model").isVisible()));
    await press("#mode3d"); await press("#reset"); await check("return from official map",{orthographic:true,ground:false});
    await press("#walkToggle"); await check("street on foot",{orthographic:false,onFoot:true});
    assert(Math.abs((await page.evaluate(()=>inspectCampusInk())).eyeHeight-1.64)<.025);
    await press("#walkView"); await check("walking route overview",{orthographic:true,onFoot:true});
    await press("#walkView"); await check("return to street",{orthographic:false,onFoot:true});
    await press("#walkToggle");
    await press("#rideToggle"); await check("cycling",{orthographic:false,riding:true});
    await press("#walkToggle"); await check("dismount",{orthographic:false,onFoot:true});
    await press("#walkToggle"); await check("return to model",{orthographic:true,onFoot:false,riding:false});
    await page.setViewportSize({width:1000,height:680}); await check("resize",{orthographic:true});
  } finally {await page.close();}
}
module.exports={helpers,checkInk};
