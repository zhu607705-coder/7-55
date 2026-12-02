const assert = require("node:assert/strict");

// Use the instantiated ground meshes and the ordinary click/touch handler.
// Checking only the path graph would miss the former thin stream surface.
const helpers = `
import northAvenue from "./details/qiushi-avenue.json";
import northPaths from "./details/walkways.json";
window.inspectNorthWater = () => {
  const [left,top,scale] = northAvenue.frame;
  const reach = northAvenue.northReach;
  const sample = ([u,v]) => {
    const p = plan([left+u*scale,top-v*scale]);
    const at = world.controls.target.clone().set(p.x,5,-p.y);
    world.ray.set(at,at.clone().set(0,-1,0));
    const hit = world.ray.intersectObjects([...world.ground.batches.values()],false)[0];
    return hit && world.ground.features.get(pickGround(hit)).name;
  };
  const channel = [4,6,8,10].flatMap(i => [.25,.5,.75].map(t => {
    const a=reach.fieldBank[i], b=reach.libraryBank[i];
    return sample(a.map((n,j)=>n+(b[j]-n)*t));
  }));
  const bridge = walk.network.links[walk.cursor[0]].get(walk.cursor[1]);
  // The old library apron once drew a second slab across the western river.
  const probe=world.controls.target.clone().set(-352,5,-218);
  world.ray.set(probe,probe.clone().set(0,-1,0));
  const first=world.ray.intersectObjects(world.root.children,true)[0];
  const westernRiver=first && world.ground.features.get(pickGround(first))?.name;
  return {channel, westernRiver, banks:[[421,223],[463,198]].map(sample),
    bridge:[bridge.site,!!bridge.bridge],footHeight:walk.actor.figure.position.y};
};
window.northDeckEnds = () => {
  const here=walk.cursor;
  const deck=northPaths.roads.find(([,bridge,tag,ids]) => bridge && tag==="qiushi-sidewalk" &&
    ids.includes(here[0]) && ids.includes(here[1]));
  return [deck[3][0],deck[3][deck[3].length-1]].map(head => {
    const [adjacent] = [...walk.network.links[head]].find(([,e])=>!e.bridge && e.site==="qiushi-sidewalk");
    const length=walk.network.links[head].get(adjacent).length;
    return [head,adjacent,Math.min(.45,1.65/length)];
  });
};
window.northTapPoint = target => {
  const at=walk.surface(target), point=screen(at), direction=at.clone().project(world.camera);
  world.ray.setFromCamera(direction,world.camera);
  const hit=world.ray.intersectObjects(world.pickables,false)[0];
  const f=hit && world.ground.features.get(pickGround(hit));
  return {point,worldPoint:[at.x,at.z],road:f?.name};
};
`;

async function checkNorth(enter, touch) {
  const sizes = [{viewport:{width:1380,height:830}}];
  if (touch) sizes.push({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  for (const options of sizes) {
    const page = await enter(options,options.hasTouch ? "?view=qiushi-north" : "?view=qiushi-north&activity=street");
    if (options.hasTouch) await page.locator("#walkToggle").tap();
    const survey = await page.evaluate(() => inspectNorthWater());
    assert(survey.channel.every(name => ["水域","河面流纹"].includes(name)), JSON.stringify(survey));
    assert.deepEqual(survey.banks,["主馆北侧滨水绿地","主馆北侧滨水绿地"]);
    assert.equal(survey.westernRiver,"水域");
    assert.deepEqual(survey.bridge,["qiushi-sidewalk",true]);
    assert(Math.abs(survey.footHeight-.44)<.015);
    await page.locator("#walkView").click();
    if (options.hasTouch) await page.locator("#zoomOut").tap();
    const targets = await page.evaluate(() => northDeckEnds());
    for (const target of targets) {
      const {point,worldPoint,road}=await page.evaluate(t=>northTapPoint(t),target);
      assert.equal(road,"求是大道人行道","bridgehead blocked in the real camera");
      if (options.hasTouch) await page.touchscreen.tap(...point);
      else await page.mouse.click(...point);
      await page.waitForFunction(([x,z]) => {
        const {active,riding,location}=cycleRead();
        return active && !riding && Math.hypot(location[0]-x,location[1]-z)<.4;
      }, worldPoint,{timeout:22000});
    }
    await page.locator("#walkToggle").click();
    assert(!(await page.evaluate(()=>cycleRead())).active);
    await page.close();
  }
  console.log("主馆北侧两岸、十二处水面和桥面高度通过检查，点选两侧桥头可步行过桥。");
}
module.exports = {helpers,checkNorth};
