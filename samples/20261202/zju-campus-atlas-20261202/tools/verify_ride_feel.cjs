// The gestures are ordinary browser input; only travel between them is stepped.
const assert = require("node:assert/strict");

const helpers = `
window.feelStep = (metres, hz = 60) => {
  const events = walk.rideEvents;
  for (let i = 0; i < 6000 && walk.legs; i++) {
    cancelAnimationFrame(walk.frame);
    if (events.lastStation >= metres) break;
    walk.tick(walk.last + 1000/hz);
  }
  cancelAnimationFrame(walk.frame);
  return window.feelState();
};
window.feelState = () => {
  const events = walk.rideEvents, e = events.current;
  return {id:e?.index, status:e?.status, distance:e?.distance, station:events.lastStation,
    held:events.held, sources:events.presses.size, streak:events.streak,
    tyres:e?.tyres?.map(p=>!!p.struck), space:walk.keys.has("Space"),
    pitch:walk.actor.figure.rotation.x, cameraY:world.controls.target.y,
    crankPhase:walk.actor.figure.children[0].userData.pedalPhase,
    moving:!!walk.legs, audioState:events.sound.context?.state,
    bellWaves:walk.actor.figure.getObjectByName("铃响的弧线").visible, notes:window.feelNotes};
};
window.watchRideFeel = () => {
  const events = walk.rideEvents, sound = events.sound;
  window.feelNotes = [];
  for (const key of ["action","tyre"]) {
    const play = sound[key].bind(sound);
    sound[key] = (value,accent) => {
      window.feelNotes.push({key,value,accent,station:events.lastStation, cameraY:world.controls.target.y});
      return play(value,accent);
    };
  }
  // Measure the actual audio graph upstream of the muted test browser's speakers.
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (destination,...args) {
    const result = connect.call(this,destination,...args);
    if (destination === this.context.destination && events.sound.context === this.context) {
      window.feelMeter ??= this.context.createAnalyser();
      connect.call(this,window.feelMeter);
    }
    return result;
  };
};
window.feelHalfFrames = () => {
  const frames=[];
  for (let i=0;i<8;i++) {
    const before=walk.actor.figure.position.clone(), station=walk.rideStation;
    cancelAnimationFrame(walk.frame);
    walk.tick(walk.last+1000/120);
    const here=walk.actor.figure.position;
    frames.push({advance:walk.rideStation-station,shown:Math.hypot(here.x-before.x,here.z-before.z)});
  }
  cancelAnimationFrame(walk.frame);
  return frames;
};
window.feelGrip = () => {
  const actor=walk.actor, bounds=world.host.getBoundingClientRect(), q=actor.figure.position.clone();
  for(const y of [.94,.80,.68,.58]) {
    const xy=screen(q.copy(actor.figure.position).addScaledVector(q.clone().set(0,1,0),y));
    if (xy[0]<bounds.left||xy[0]>bounds.right||xy[1]<bounds.top||xy[1]>bounds.bottom)continue;
    world.aimAt({clientX:xy[0],clientY:xy[1]});
    if(actor.controlAt(world.ray,world.mapHit()?.distance)==="stand")return xy;
  }
  return eventScreen();
};
window.feelSignal = () => {
  if (!window.feelMeter) return 0;
  const a = new Float32Array(feelMeter.fftSize);
  feelMeter.getFloatTimeDomainData(a);
  let max=0;
  for (const x of a) max=Math.max(max,Math.abs(x));
  return max;
};
window.feelBudget = () => {
  const q=walk.rideEvents.quality;
  const start=q.tier;
  for(let n=0;n<72;n++) q.sample(1/30);
  const mid=q.tier;
  for(let n=0;n<35;n++) q.sample(1/20);
  const low=q.tier;
  for(let n=0;n<750;n++) q.sample(1/60);
  return [start,mid,low,q.tier];
};
`;

async function checkRideFeel(enter, {touch = true} = {}) {
  const start = async options => {
    const page=await enter({viewport:{width:960,height:600},...options}, "?activity=ride&place=1222", false);
    await page.evaluate(()=>watchRideFeel());
    return page;
  };
  const step=(p,metres,hz=60)=>p.evaluate(([m,h])=>feelStep(m,h),[metres,hz]);
  const key=(p,down)=>down?p.keyboard.down("Space"):p.keyboard.up("Space");
  const scenarios=[];
  for (const hz of [30,60,120]) {
    const p=await start();
    if (hz === 60) assert.deepEqual(await p.evaluate(()=>feelBudget()),[0,1,2,0]);
    const before=await step(p,13.60,hz); // ~18.4 m from the first rubber.
    assert(before.distance>18 && before.distance<18.5);
    await key(p,true);
    const inside=await step(p,14.15,hz);
    assert(inside.space && inside.held && inside.status==="ready");
    const cleared=await step(p,34,hz);
    assert(cleared.status==="success" && cleared.streak===1);
    assert(Math.abs(Math.cos(cleared.crankPhase))<.001,"the rider's pedals stay level through the crossing");
    const hits=cleared.notes.filter(n=>n.key==="tyre");
    assert.deepEqual(hits.map(n=>[n.value,n.accent]),[[0,true],[1,true]]);
    assert(hits[1].station-hits[0].station>.65 && hits[1].station-hits[0].station<1.8);
    await key(p,false);
    if (hz===120) {
      const frames=await p.evaluate(()=>feelHalfFrames());
      assert.equal(frames.filter(f=>f.advance>.001).length,4,"60 Hz physics on a 120 Hz display");
      assert(frames.every(f=>f.shown>.005),"visible motion continues between physics samples");
    }
    if (hz === 60) {
      await step(p,67);
      await key(p,true);
      let leaf=await p.evaluate(()=>feelState());
      assert(leaf.status==="success" && leaf.streak===2);
      await p.waitForFunction(()=>feelSignal()>.003,null,{timeout:1800,polling:10});
      assert.equal(await p.evaluate(()=>feelState().audioState),"running");
      await key(p,false);
      await step(p,70);
      assert((await p.evaluate(()=>feelState())).streak===2);
      await step(p,140);
      await key(p,true);
      const people=await p.evaluate(()=>feelState());
      assert(people.moving && people.status==="success" && people.streak===3);
      assert.deepEqual(people.notes.filter(n=>n.key==="action").map(n=>[n.value,n.accent]),[["gust",2],["bell",3]]);
      assert((await step(p,141)).bellWaves);
      await key(p,false);
      await step(p,346); // Skip the next pile; the following phrase starts fresh.
      assert.equal((await p.evaluate(()=>feelState())).streak,0);
    }
    scenarios.push({hz,early:before.distance,standing:inside.distance,axleStations:hits.map(n=>n.station)});
    await p.close();
  }
  for (const variant of ["from-start","expired","released","blur"]) {
    const p=await start();
    await step(p,variant==="from-start"?2:variant==="expired"?12.86:13.62);
    await key(p,true);
    if (variant==="blur") {
      await p.evaluate(()=>window.dispatchEvent(new Event("blur")));
      const s=await p.evaluate(()=>feelState());
      assert(!s.held && !s.sources && !s.space && !s.moving);
    } else {
      if (variant==="released") await key(p,false);
      const s=await step(p,14.34);
      assert(!s.held && !s.sources, variant+" must not arm stand");
      const seated=await step(p,34);
      assert.equal(seated.status,"miss");
      assert.deepEqual(seated.notes.filter(n=>n.key==="tyre").map(n=>[n.value,n.accent]),[[0,false],[1,false]]);
    }
    await p.close();
  }
  {
    const p=await start();
    const between=await step(p,31.12);
    assert.deepEqual(between.notes.filter(n=>n.key==="tyre").map(n=>[n.value,n.accent]),[[0,false]]);
    await key(p,true);
    const past=await step(p,34);
    assert.deepEqual(past.notes.filter(n=>n.key==="tyre").map(n=>[n.value,n.accent]),[[0,false],[1,true]]);
    assert.equal(past.status,"miss","standing just for the rear wheel cannot undo the front impact");
    await p.close();
  }
  if (touch) for (const cancel of [true,false]) {
    const p=await start({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
    const cdp=await p.context().newCDPSession(p);
    await step(p,13.61);
    // Touch the rider, not the thin strip 18 m away. This follows the same ray pick as a player.
    const [x,y]=await p.evaluate(()=>feelGrip());
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    assert.equal((await p.evaluate(()=>feelState())).sources,1,"early physical contact must register");
    if (cancel) await cdp.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]});
    const s=await step(p,14.3);
    assert.equal(s.held,!cancel,"touch cancellation vs keeping the grip");
    if (!cancel) {
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      assert.equal((await p.evaluate(()=>feelState())).held,false);
    }
    await p.close();
  }
  console.log("Ride feel:",JSON.stringify(scenarios));
}
module.exports={helpers,checkRideFeel};
