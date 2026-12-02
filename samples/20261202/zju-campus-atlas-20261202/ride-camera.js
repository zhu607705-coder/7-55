import * as T from "three";

// OrbitControls keeps the rider's requested distance. Only the rendered eye
// retracts when the segment from the rider crosses a real building surface.
export class RideCameraArm {
  constructor(buildings) {
    buildings.updateWorldMatrix(true,true);
    this.buildings = buildings.children.map(model => ({model, box:new T.Box3().setFromObject(model)}));
    this.ray = new T.Raycaster();
    this.delta = new T.Vector3();
    this.bounds = new T.Box3();
    this.eye = new T.PerspectiveCamera();
    this.reset();
  }
  reset() { this.radius = Infinity; this.last = 0; this.clipped = false; }
  resolve(camera,target,now,instant=false) {
    const delta=this.delta.subVectors(camera.position,target), requested=delta.length();
    if(requested<.2)return camera;
    this.bounds.set(target,target).expandByPoint(camera.position);
    this.ray.set(target,delta.divideScalar(requested));
    this.ray.near=.02;this.ray.far=requested+.32;
    let limit=requested;
    for(const {model,box} of this.buildings) {
      if(!this.bounds.intersectsBox(box) || !this.ray.ray.intersectsBox(box))continue;
      const hit=this.ray.intersectObject(model,true).find(h=>h.object.isMesh &&
        h.object.visible && h.object.material.visible!==false);
      if(hit) limit=Math.min(limit,Math.max(.14,hit.distance-.32));
    }
    let radius=limit;
    if(!instant) {
      const dt=Math.min(.12, Math.max(0,(now-this.last)/1000));
      if(this.clipped && this.radius<limit-.015)radius=T.MathUtils.damp(this.radius,limit,7,dt);
      this.radius=radius; this.last=now; this.clipped=radius<requested-.015;
    }
    if(radius>=requested-.015)return camera;
    this.eye.copy(camera,false);
    this.eye.position.copy(target).addScaledVector(delta,radius);
    this.eye.updateMatrixWorld();
    return this.eye;
  }
}
