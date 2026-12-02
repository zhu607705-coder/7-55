import * as T from "three";

// Metres in the construction gate's road frame. The narrow end drains from the
// wash apron. The broad end crosses the red paving, inside the shoulder line.
const bank = [
  [-1.63,-2.34],[-1.40,-3.02],[-.97,-3.46],[-.54,-3.30],[-.28,-2.87],
  [.12,-2.72],[.47,-2.45],[.60,-1.85],[.44,-1.26],[.72,-.98],
  [1.45,-.94],[2.20,-.68],[2.53,-.37],[3.52,-.20],[3.57,.16],
  [2.78,.25],[2.36,.57],[1.62,.56],[1.18,.81],[.73,.79],
  [.35,1.23],[-.25,1.41],[-.89,1.22],[-1.41,.87],[-1.62,.36],
  [-1.54,-.19],[-1.32,-.62],[-1.40,-1.07],[-1.71,-1.58],
];
const shore = bank.flatMap(([x,z], i) => {
  const [nx,nz] = bank[(i+1)%bank.length];
  return [[.78*x+.22*nx,.78*z+.22*nz],[.22*x+.78*nx,.22*z+.78*nz]];
});
const waterY = .024;

function inWater(x,z) {
  if (x < -1.72 || x > 3.57 || z < -3.47 || z > 1.42) return false;
  let inside = false;
  for (let i=0, j=shore.length-1; i<shore.length; j=i++) {
    const [a,b]=shore[i], [c,d]=shore[j];
    if ((b>z)!==(d>z) && x < a+(z-b)*(c-a)/(d-b)) inside=!inside;
  }
  return inside;
}

function waterSurface() {
  const group = new T.Group();
  group.name = "施工便门 · 冲洗水坑";
  function paint(name, patches, y, opacity) {
    const pos=[], rgb=[];
    for (const [color, outline] of patches) {
      const dye=new T.Color(color);
      const contour=outline.map(([x,z])=>new T.Vector2(x,-z));
      for (const tri of T.ShapeUtils.triangulateShape(contour, [])) {
        for (const i of tri) { pos.push(outline[i][0],0,outline[i][1]); rgb.push(dye.r,dye.g,dye.b); }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
    geometry.computeVertexNormals();
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
      opacity,depthWrite:false,forceSinglePass:true});
    const mesh=new T.Mesh(geometry,material);
    mesh.name=name; mesh.position.y=y; mesh.renderOrder=group.children.length-4; group.add(mesh);
  }
  const dampEdge=shore.map(([x,z],i)=>{
    const before=shore[(i+shore.length-1)%shore.length], after=shore[(i+1)%shore.length];
    const dx=after[0]-before[0], dz=after[1]-before[1], length=Math.hypot(dx,dz);
    const width=.053+.027*Math.cos(z*3+x);
    return [x+dz*width/length,z-dx*width/length];
  });
  const rim=shore.map((p,i)=>{
    const next=(i+1)%shore.length;
    return ["#596669",[dampEdge[i],dampEdge[next],shore[next],p]];
  });
  paint("潮湿沥青边", rim, waterY-.004,.52);
  paint("静水面", [["#99b1bc",shore]], waterY,.65);
  // Broad reflections of the hoarding and pale sky break up the water at riding scale.
  paint("青色围挡与天光的倒影", [
    ["#849897",[[-1.42,-2.43],[-1.16,-2.91],[-.89,-3.17],[-.66,-3.09],[-.48,-2.75],[-.80,-2.78],[-.94,-2.60],[-1.17,-2.56]]],
    ["#7d969b",[[.16,-1.45],[.33,-1.87],[.14,-2.19],[-.19,-2.42],[-.28,-2.56],[-.51,-2.57],[-.37,-2.36],[-.49,-2.40],[-.36,-2.16],[-.19,-1.95]]],
    ["#7a9194",[[-1.23,.48],[-1.04,.86],[-.41,1.17],[.05,1.14],[.36,.82],[.13,.88],[-.02,.78],[-.28,.83],[-.55,.69],[-.88,.67]]],
    ["#b9d2d0",[[-1.40,-1.80],[-1.04,-1.55],[-.63,-1.32],[-.43,-1.29],[-.78,-1.55],[-1.23,-1.81]]],
    ["#cbdcda",[[-1.16,-1.89],[-.85,-1.77],[-.65,-1.63],[-.88,-1.72]]],
    ["#c4d7d4",[[-.95,.14],[-.55,.25],[-.18,.42],[-.40,.40],[-.72,.26]]],
    ["#b6cfcd",[[.90,-.48],[1.51,-.54],[2,-.35],[1.48,-.43]]],
    ["#d1dfd9",[[2.36,.08],[2.67,.02],[3.13,.08],[2.70,.11]]],
  ], waterY+.003,.53);
  paint("水沿的断续反光", [[3,7],[35,38],[48,51]].flatMap(([start,end])=>
    shore.slice(start,end).map((p,k)=>{
      const q=shore[start+k+1], center=[-.5,-.65];
      const inset=([x,z])=>[x+(center[0]-x)*.028,z+(center[1]-z)*.028];
      return ["#e1e4da",[p,q,inset(q),inset(p)]];
    })), waterY+.005,.65);
  return group;
}

const lifetime = .84, capacity = 8;
// Fore/aft, spread and crest of a tyre's curling bow wave, from the nose to the trailing lip.
const fanEdge = [[.22,.035,.04],[.14,.12,.20],[.05,.23,.40],[-.05,.35,.46],
  [-.16,.46,.41],[-.27,.59,.63],[-.38,.73,.91],[-.47,.80,.80],
  [-.56,.86,.53],[-.65,.92,.61],[-.75,.96,.67],[-.84,.94,.40],[-.94,.84,.025]];
const colors = ["#81a7ac","#b2d2d4","#edf4ed","#c5d9d7"].map(c=>new T.Color(c));
// Lateral launch, upward launch, forward carry, radius. The four paths open into a fan.
const drops = [[1.38,1.06,.61,1.12],[.80,1.18,1,.71],[1.66,.77,-.22,.82],[1.13,.92,.12,.55]];
const arc = Array.from({length:25},(_,i)=>[Math.cos(i*Math.PI/12), Math.sin(i*Math.PI/12)]);
const upAxis = new T.Vector3(0,1,0);

function dropShape() {
  const profile=[[0,-2.1],[.31,-1.43],[.66,-.76],[.92,-.19],[.93,.20],[.75,.62],[.37,.90],[0,1]];
  const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),10);
  const p=g.attributes.position, tint=new T.Color(), rgb=[];
  for (let i=0;i<p.count;i++) {
    const across=p.getX(i)*.8+p.getZ(i)*.57;
    tint.copy(colors[0]).lerp(colors[1],.48+.42*across);
    tint.lerp(colors[2],T.MathUtils.smoothstep(across+.18*p.getY(i),.40,.85));
    rgb.push(tint.r,tint.g,tint.b);
  }
  g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  return g;
}

// One re-used mesh per tyre. Only wheels which actually cross water allocate a buffer.
class TyreWake {
  constructor(parent, material, dropGeometry, name, heavy=false) {
    this.parent=parent; this.material=material; this.name=name; this.heavy=heavy;
    this.dropGeometry=dropGeometry; this.transform=new T.Object3D(); this.flight=new T.Vector3();
    this.wakes=[]; this.reset();
  }
  reset() {
    this.lastX=NaN; this.wet=false; this.travel=0; this.sequence=0;
    this.plume=null;
    this.wakes.length=0;
    if (this.mesh) { this.mesh.visible=false; this.mesh.geometry.setDrawRange(0,0); this.droplets.count=0; }
  }
  follow(x,z,dt,moving) {
    const dx=x-this.lastX, dz=z-this.lastZ, length=Math.hypot(dx,dz);
    const speed=dt>0 ? length/dt : 0;
    if (moving && speed>.08 && length<=Math.max(2.5,dt*14)) {
      // Substep the tyre path, including at low refresh rates and on glancing crossings.
      const steps=Math.ceil(length/.085);
      for (let n=1;n<=steps;n++) {
        const t=n/steps, px=this.lastX+t*dx, pz=this.lastZ+t*dz;
        const wet=inWater(px,pz);
        if (wet) {
          this.travel+=length/steps;
          if (!this.wet || this.travel >= (this.heavy ? 1.12 : 1.36)) {
            this.wakes.push({x:px,z:pz,dx:dx/length,dz:dz/length, age:dt*(1-t),
              strength:T.MathUtils.clamp(speed/(this.heavy ? 4.2 : 7.4),0,1),
              entry:!this.wet, seed:++this.sequence});
            if (this.wakes.length>capacity) this.wakes.shift();
            this.travel=0;
          }
        } else this.travel=0;
        this.wet=wet;
      }
      if (this.wet && speed>.70) {
        this.plume={x,z,dx:dx/length,dz:dz/length,speed,age:0,
          phase:(this.plume?.phase??0)+length*6,
          power:T.MathUtils.clamp(speed/(this.heavy ? 4.2 : 7.4),0,1)};
      }
    } else {
      this.wet=inWater(x,z);
      if (!this.wet) this.travel=0;
    }
    this.lastX=x; this.lastZ=z;
  }
  age(dt) {
    for (const w of this.wakes) w.age+=dt;
    while (this.wakes.length && this.wakes[0].age>=lifetime) this.wakes.shift();
    if (this.plume && (this.plume.age+=dt)>=.22) this.plume=null;
  }
  draw(fxTier) {
    if (!this.wakes.length && !this.plume) {
      if (this.mesh?.visible) { this.mesh.visible=false; this.mesh.geometry.setDrawRange(0,0); this.droplets.count=0; }
      return false;
    }
    if (!this.mesh) {
      const g=new T.BufferGeometry();
      for (const key of ["position","color"]) {
        g.setAttribute(key,new T.BufferAttribute(new Float32Array((capacity*24*6+fanEdge.length*24)*3),3).setUsage(T.DynamicDrawUsage));
      }
      // All vertices are in gate coordinates, including droplets landing past the bank.
      g.boundingSphere=new T.Sphere(new T.Vector3(.6,.5,-1),5.9);
      this.mesh=new T.Mesh(g,this.material); this.mesh.name=this.name; this.mesh.renderOrder=3; this.parent.add(this.mesh);
      this.droplets=new T.InstancedMesh(this.dropGeometry,this.material,capacity*drops.length*2);
      this.droplets.name="飞散的水滴"; this.droplets.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.droplets.boundingSphere=g.boundingSphere; this.droplets.renderOrder=4; this.mesh.add(this.droplets);
    }
    this.mesh.visible=true;
    const geometry=this.mesh.geometry, pos=geometry.attributes.position, rgb=geometry.attributes.color;
    let count=0, dropCount=0;
    const dropStride = 2 ** fxTier;
    const point=(w,side,h,fore)=>[w.x+side*w.dz+fore*w.dx,waterY+h,w.z-side*w.dx+fore*w.dz];
    const vertex=(p,c)=>{
      pos.setXYZ(count,p[0],p[1],p[2]); rgb.setXYZ(count,c.r,c.g,c.b); count++;
    };
    const tri=(a,b,c,dye)=>{vertex(a,dye);vertex(b,dye);vertex(c,dye);};
    const quad=(a,b,c,d,dye)=>{tri(a,b,c,dye);tri(a,c,d,dye);};
    const plume=this.plume;
    if (plume) {
      const fade=1-plume.age/.22, power=plume.power*fade;
      for (const side of [-1,1]) {
        let base, lip, tip;
        for (const [fore,spread,crest] of fanEdge) {
          const trail=fore*(.52+.62*power)+plume.speed*plume.age*.30;
          const ripple=Math.sin(plume.phase+fore*8+side*.9);
          const reach=(.12+.73*power)*spread*(1+.09*ripple);
          const height=(.045+.46*power)*crest*(1+.17*ripple);
          const low=point(plume,side*(.018+reach*.53),.012,trail);
          const mid=point(plume,side*(reach*.89),height*.75+.012,trail-.025*spread);
          const top=point(plume,side*reach,height+.012,trail-.052*spread);
          if (base) {
            quad(base,low,mid,lip,colors[0]);
            const edge=crest>.38 ? colors[2] : colors[1];
            vertex(lip,colors[1]);vertex(mid,colors[1]);vertex(top,edge);
            vertex(lip,colors[1]);vertex(top,edge);vertex(tip,edge);
          }
          base=low; lip=mid; tip=top;
        }
      }
    }
    for (const w of this.wakes) {
      const age=w.age, power=w.strength*(w.entry ? 1 : .65);
      const rad=.08+age*(.48+power*.73), width=.031*(1-age/lifetime)+.005;
      let prev;
      for (let i=0;i<arc.length;i++) {
        const [cos,sin]=arc[i], along=1.12;
        const outer=point(w,rad*cos,.010,rad*sin*along);
        const inner=point(w,(rad-width)*cos,.010,(rad-width)*sin*along);
        const valid=inWater(outer[0],outer[2]) && inWater(inner[0],inner[2]);
        if (valid && prev?.valid && (i+w.seed)%12>1) quad(prev.outer,outer,inner,prev.inner,colors[3]);
        prev={outer,inner,valid};
      }
      if (power<.12) continue;
      for (const side of [-1,1]) {
        const skew=1+.085*side*(w.seed%2 ? 1 : -1);
        for (let j=0;j<drops.length;j+=dropStride) {
          const [out,up,carry,size]=drops[j];
          const time=age-.016-j*.031;
          const vy=(1.32+power*2.02)*up*skew;
          const y=time*vy-4.9*time*time;
          if (time<0 || y<=0) continue;
          const across=side*out*(.70+power*1.58), vertical=vy-9.8*time;
          const forward=carry*(.4+1.8*w.strength);
          const s=side*(.07+j*.024)+across*time, f=(j-1)*.095+forward*time;
          this.transform.position.fromArray(point(w,s,y,f));
          this.flight.set(across*w.dz+forward*w.dx,vertical,-across*w.dx+forward*w.dz).normalize();
          this.transform.quaternion.setFromUnitVectors(upAxis,this.flight);
          this.transform.scale.setScalar((.036+.044*power)*size);
          this.transform.updateMatrix();
          this.droplets.setMatrixAt(dropCount++,this.transform.matrix);
        }
      }
    }
    for (const attribute of [pos,rgb]) {
      attribute.clearUpdateRanges(); attribute.addUpdateRange(0,count*3); attribute.needsUpdate=true;
    }
    geometry.setDrawRange(0,count);
    this.droplets.count=dropCount;
    this.droplets.instanceMatrix.needsUpdate=dropCount>0;
    return true;
  }
}

export function buildRoadPuddle(group,site,truck,wheels) {
  const surface=waterSurface(), spray=new T.Group();
  spray.name="轮胎溅水"; group.add(surface,spray);
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    opacity:.87,depthWrite:false,forceSinglePass:true});
  const dropGeometry=dropShape();
  const bikeTracks=["前轮拨水","后轮拨水"].map(name=>new TyreWake(spray,material,dropGeometry,name));
  const truckTracks=wheels.map((_,i)=>new TyreWake(spray,material,dropGeometry,`工程车轮溅水 ${i+1}`,true));
  const tracks=[...bikeTracks,...truckTracks], contact=new T.Vector3();
  let nearby=false;
  function reset() { for (const track of tracks) track.reset(); nearby=false; }
  return {
    update(actor,dt,riderMoving,fxTier = 0) {
      const position=actor.figure.position;
      if (Math.abs(site.roadZ(position))>42 || Math.abs(site.roadX(position))>18) {
        if (nearby) reset();
        return false;
      }
      nearby=true;
      for (const track of tracks) track.age(dt);
      for (let i=0;i<bikeTracks.length;i++) {
        actor.tyreContact(i,contact);
        bikeTracks[i].follow(site.roadX(contact),site.roadZ(contact),dt,riderMoving);
      }
      for (let i=0;i<wheels.length;i++) {
        const hub=wheels[i].position;
        truckTracks[i].follow(truck.position.x+hub.x,hub.z,dt,true);
      }
      let moving=false;
      for (const track of tracks) if (track.draw(fxTier)) moving=true;
      return moving;
    },
    reset,
    parkExport(bay) { bay.getObjectByName(spray.name)?.removeFromParent(); },
    dispose() {
      for (const mesh of surface.children) mesh.material.dispose();
      for (const mesh of [...surface.children,...spray.children]) mesh.geometry.dispose();
      for (const track of tracks) track.droplets?.dispose();
      spray.removeFromParent(); surface.removeFromParent();
      dropGeometry.dispose(); material.dispose();
    },
  };
}
