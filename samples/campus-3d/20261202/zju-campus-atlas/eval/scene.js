// Observers for the eval build only. Positions and images come from the live ride controller.
import {Raycaster, Vector2, Vector3} from "three";
import {pickGround} from "../ground.js";
import {componentAtHit} from "../mesh-draft.js";

export function streetProbe(world, walk) {
  const meshes = [], ray = new Raycaster(), down = new Vector3(0,-1,0);
  const porch = new Vector3(-114.92,.337,-701.12);
  world.root.traverse(o => { if (o.isMesh) meshes.push(o); });
  function surfaces(x, y, z) {
    ray.set(new Vector3(x,y,z),down);
    return ray.intersectObjects(meshes,false).filter(h => {
      for (let o=h.object;o;o=o.parent) {
        if (!o.visible || o===walk.actor.figure || o===walk.preview) return false;
      }
      const mat = Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material;
      return mat.visible && mat.opacity>0 && Math.abs(h.face.normal.clone().transformDirection(h.object.matrixWorld).y)>.52;
    }).map(h => {
      const o=h.object, id=o.userData.id || pickGround(h);
      const f=world.ground.features.get(id), path=f?.walkPath || [];
      const [a,b]=walk.cursor;
      const onEdge=path.some((n,i)=>i>0 && ((n===b && path[i-1]===a)||(n===a && path[i-1]===b)));
      const part=componentAtHit(h) || o.name;
      return {id,part,y:+h.point.y.toFixed(4),onEdge,
        name:f?.name || world.area.objects.find(b=>b.id===id)?.name || o.name,
        namedDeck:id==="993" && /桥面/.test(part)};
    });
  }
  return {
    libraryAsphalt(from, to) {
      // Same lens and left-hand patch as the flagged 960 × 540 library ride.
      const source = world.renderer.domElement, patch = document.createElement("canvas");
      patch.width=181; patch.height=51;
      const ctx=patch.getContext("2d",{willReadFrequently:true});
      const center=new Vector2(2*(92+181/2)/960-1,1-2*(352+51/2)/540);
      const advance=dt=>{cancelAnimationFrame(walk.frame);walk.tick(walk.last+dt);};
      for (let i=0; walk.rideStation<from && i<2000; i++) advance(1000/60);
      const rows=[];
      let previous=null;
      for (let frame=0; frame<120; frame++) {
        cancelAnimationFrame(walk.frame); cancelAnimationFrame(world.queued); world.queued=0;
        world.updateContactShadow();
        const eye=world.rideArm.resolve(world.camera,world.controls.target,performance.now());
        world.campusInk.render(world.scene,eye,world.sun);
        ctx.drawImage(source,92*source.width/960,352*source.height/540,181*source.width/960,51*source.height/540,0,0,181,51);
        const rgba=ctx.getImageData(0,0,181,51).data, luma=new Float32Array(rgba.length/4);
        let delta=0;
        for (let i=0; i<luma.length; i++) {
          luma[i]=.2126*rgba[4*i]+.7152*rgba[4*i+1]+.0722*rgba[4*i+2];
          if (previous) delta+=Math.abs(luma[i]-previous[i]);
        }
        ray.setFromCamera(center,eye);
        const hits=ray.intersectObject(world.ground.root,true);
        const sites=[...new Set(hits.filter(h=>h.distance-hits[0].distance<.002 &&
          h.object.material.map?.name==="连续路面细骨料").map(h=>world.ground.features.get(pickGround(h))?.site))];
        rows.push({at:walk.rideStation,delta:previous ? delta/luma.length : null,sites});
        if (walk.rideStation>=to) break;
        previous=luma; advance(1000/30);
      }
      return {rows,image:source.toDataURL("image/png").split(",")[1]};
    },
    porchPoint() {
      // Pick the visible stone under the canopy, not the building or graph ID.
      const p=porch.clone().project(world.streetEye || world.camera);
      if(Math.abs(p.x)>=1 || Math.abs(p.y)>=1 || Math.abs(p.z)>=1) return null;
      const r=world.renderer.domElement.getBoundingClientRect();
      return [r.left+(p.x+1)*r.width/2,r.top+(1-p.y)*r.height/2];
    },
    finishPorchWalk() {
      let ticks=0;
      while(walk.legs && ticks++<800) {
        cancelAnimationFrame(walk.frame); walk.tick(walk.last+100);
      }
      const [x,z]=walk.network.position(walk.cursor);
      return {stopped:!walk.legs,site:walk.network.links[walk.cursor[0]].get(walk.cursor[1]).site,
        distanceToPaving:Math.hypot(x-porch.x,z-porch.z)};
    },
    crossSection(bridge) {
      world.root.updateMatrixWorld(true);
      const p=walk.actor.figure.position, heading=walk.actor.figure.rotation.y;
      const axis=surfaces(p.x,p.y+20,p.z);
      const road=axis.find(h=>h.onEdge) || null;
      const top=axis.find(h=>h.y<p.y+.8) || null;
      const deck=bridge ? axis.find(h=>h.namedDeck) || null : null;
      let nearby=null;
      if (bridge && !deck) {
        for (const shift of [-3,3,-6,6,-10,10,-16,16,-24,24]) {
          const hit=surfaces(p.x+Math.cos(heading)*shift,p.y+20,p.z-Math.sin(heading)*shift).find(h=>h.namedDeck);
          if (hit) { nearby={offset:shift,y:hit.y,part:hit.part}; break; }
        }
      }
      return {at:walk.rideStation,foot:p.y,road,top,deck,nearby};
    }
  };
}
