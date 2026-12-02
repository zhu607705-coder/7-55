import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = fs.readFileSync(new URL('../web/scene_orientation.js', import.meta.url), 'utf8');
const settle = () => new Promise(setImmediate);
function fixture({coarse = true, prefix = false, standalone = false, supported = true} = {}) {
  const calls = {enter: 0, exit: 0, lock: 0, unlock: 0}, events = new Map(), sizes = new Map();
  const doc = { documentElement: {style: {setProperty: (k,v) => sizes.set(k,v)}},
    addEventListener: (name, fn) => events.set(name,fn), removeEventListener: name => events.delete(name) };
  const prop = prefix ? 'webkitFullscreenElement' : 'fullscreenElement', change = prefix ? 'webkitfullscreenchange' : 'fullscreenchange';
  const screen = {orientation: {lock: async mode => { assert.equal(mode, 'landscape'); calls.lock++; }, unlock: () => calls.unlock++ }};
  const win = {document:doc, screen, navigator:{standalone, maxTouchPoints:coarse?5:0}, innerHeight:844,
    addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name),
    matchMedia:q=>({matches:q.includes('coarse')?coarse:q.includes('fine')?!coarse:false})};
  const set = el => { doc[prop]=el; events.get(change)?.(); };
  if (supported) {
    if (prefix) {
      doc.documentElement.webkitRequestFullscreen = () => { calls.enter++; queueMicrotask(()=>set(doc.documentElement)); };
      doc.webkitExitFullscreen = () => { calls.exit++; set(null); };
    } else {
      doc.documentElement.requestFullscreen = async opt => { assert.equal(opt.navigationUI, 'hide'); calls.enter++; set(doc.documentElement); };
      doc.exitFullscreen = async () => { calls.exit++; set(null); };
    }
  }
  vm.runInNewContext(source,{window:win});
  return {calls,doc,win,screen,set,sizes,events,api:win.install755SceneOrientation()};
}
for (const prefix of [false,true]) {
  const f=fixture({prefix});
  assert.equal(f.api.entryMode(),'fullscreen');
  f.api.update({portraitRequired:true}); assert.equal(f.calls.enter,0,'No fullscreen until Start');
  f.api.start({pointerType:'touch'}); await settle();
  assert.equal(f.calls.enter,1); assert(f.api.snapshot().ownedFullscreen);
  f.api.update({landscapePreferred:true}); await settle();
  assert.equal(f.calls.lock,1);
  f.api.update({portraitRequired:true});
  assert(f.api.snapshot().portraitRequired && f.api.snapshot().ownedFullscreen);
  assert.equal(f.calls.unlock,1); assert.equal(f.calls.exit,0,'Returning to the phone only unlocks landscape');
  f.set(null); f.api.update({landscapePreferred:true}); f.api.start({pointerType:'touch'});
  assert.equal(f.calls.enter,1,'No re-entry after the browser or player exits');
  await f.api.toggleFullscreen(assert.fail); await settle();
  assert.equal(f.calls.enter,2,'Explicit re-entry is allowed');
  await f.api.toggleFullscreen(assert.fail); assert.equal(f.calls.exit,1);
  f.win.innerHeight=596; f.events.get('resize')(); assert.equal(f.sizes.get('--game-window-height'),'596px');
  f.api.dispose(); assert.equal(f.events.size,0);
}
{
  const f=fixture({coarse:false});
  assert.equal(f.api.entryMode(),'window'); f.api.start({pointerType:'mouse'}); f.api.update({landscapePreferred:true});
  assert.equal(f.calls.enter,0); await f.api.toggleFullscreen(assert.fail); assert.equal(f.calls.enter,1);
  assert.equal(f.calls.lock,0,'Never lock a keyboard-and-mouse desktop sideways');
}
for (const mode of ['missing','disabled','rejected']) {
  const f=fixture({supported:mode!=='missing'});
  if (mode==='disabled') f.doc.fullscreenEnabled=false;
  if (mode==='rejected') f.doc.documentElement.requestFullscreen=()=>Promise.reject(Error('NotAllowed'));
  assert.equal(f.api.entryMode(),mode==='rejected'?'fullscreen':'home-screen');
  f.api.start({pointerType:'touch'}); await settle();
  assert(!f.api.snapshot().ownedFullscreen); assert(!f.api.snapshot().busy);
  let notice; await f.api.toggleFullscreen(text=>{notice=text;});
  assert.match(notice,/主屏幕/);
  f.api.update({landscapePreferred:true}); assert.equal(f.calls.lock,0);
}
{
  const f=fixture({standalone:true});
  assert.equal(f.api.entryMode(),'window'); f.api.start({pointerType:'touch'});
  f.api.update({landscapePreferred:true}); await settle(); f.api.update({portraitRequired:true});
  assert.deepEqual(f.calls,{enter:0,exit:0,lock:1,unlock:1});
}
{
  const f=fixture(); let complete;
  f.doc.documentElement.requestFullscreen=()=>new Promise(resolve=>{complete=()=>{f.set(f.doc.documentElement);resolve();};});
  f.api.start({pointerType:'touch'}); f.api.dispose(); complete(); await settle();
  assert.equal(f.calls.exit,1,'Release a request that resolved after disposal');
  assert.notEqual(f.win.install755SceneOrientation(),f.api);
}
{
  const f=fixture(); let complete;
  f.screen.orientation.lock=()=>new Promise(resolve=>{complete=resolve;});
  f.api.start({pointerType:'touch'}); await settle(); f.api.update({landscapePreferred:true});
  f.api.update({portraitRequired:true}); complete(); await settle();
  assert.equal(f.calls.unlock,1); assert(f.api.snapshot().ownedFullscreen);
}
{
  const f=fixture({prefix:true});
  f.doc.documentElement.webkitRequestFullscreen=()=>queueMicrotask(()=>f.events.get('webkitfullscreenerror')());
  let notice; await f.api.toggleFullscreen(text=>{notice=text;}); await settle();
  assert.match(notice,/主屏幕/); assert(!f.api.snapshot().ownedFullscreen);
}
console.log('Web player fullscreen lifecycle: PASS');
