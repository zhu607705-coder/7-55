// The same canvas is used for the overview, the street and the bicycle.
// Ordinary drags and pinches belong to OrbitControls; only a drag starting on
// the rider steers. Both a two-finger tap and Escape return to the last view.
export function installMapInput(world, walk, {returnToMap, showSources, ride, walkHere}) {
  const canvas = world.renderer.domElement;
  const touches = new Map();
  let began = 0, moved = false, paired = false, steer = null, rightDown = null;
  function releaseBar() {
    if (!steer) return;
    walk.virtualSteers.delete(steer.id);
    world.controls.enableRotate = steer.rotate;
    steer = null;
  }
  function clear() {
    releaseBar();
    touches.clear();
    paired = false;
    rightDown = null;
  }
  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch") {
      rightDown = e.button === 2 ? [e.clientX,e.clientY] : null;
      return;
    }
    if (!touches.size) { began = e.timeStamp; moved = false; paired = false; }
    touches.set(e.pointerId, [e.clientX,e.clientY]);
    if (touches.size > 1) {
      paired = touches.size === 2 && !moved && e.timeStamp-began < 320;
      if (touches.size > 2) moved = true;
      releaseBar();
      return;
    }
    if (!walk.riding || walk.rideMap) return;
    world.aimAt(e);
    if (!walk.actor.controlAt(world.ray,world.mapHit()?.distance)) return;
    steer = {id:e.pointerId, rotate:world.controls.enableRotate};
    world.controls.enableRotate = false;
  }, true);
  canvas.addEventListener("pointermove", e => {
    const start = touches.get(e.pointerId);
    if (!start) return;
    const dx=e.clientX-start[0], dy=e.clientY-start[1];
    if (Math.hypot(dx,dy)>8) moved=true;
    if (steer?.id === e.pointerId && moved && walk.riding) {
      walk.virtualSteers.set(e.pointerId,Math.abs(dx)>10 ? Math.sign(dx) : 0);
      walk.wake();
    }
  });
  canvas.addEventListener("pointerup", e => {
    if (rightDown && e.button===2 && Math.hypot(e.clientX-rightDown[0],e.clientY-rightDown[1])<5) showSources();
    rightDown = null;
    const start=touches.get(e.pointerId);
    if (!start) return;
    if (Math.hypot(e.clientX-start[0],e.clientY-start[1])>8) moved=true;
    touches.delete(e.pointerId);
    if (steer?.id === e.pointerId) releaseBar();
    if (!touches.size && paired && !moved && e.timeStamp-began<320) returnToMap();
    if (!touches.size) paired = false;
  });
  canvas.addEventListener("pointercancel", clear);
  canvas.addEventListener("lostpointercapture", e => {
    if (touches.has(e.pointerId)) clear();
  });
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clear(); });
  window.addEventListener("keydown", e => {
    if (e.defaultPrevented || e.repeat || e.altKey || e.metaKey || e.ctrlKey ||
      e.target.closest?.("a,button,select,input,textarea,[contenteditable=true]")) return;
    if (e.code==="KeyB") ride();
    else if (e.code==="Enter") walkHere();
    else if (e.code==="KeyI") showSources();
    else return;
    e.preventDefault();
  });
}
