// Work from the plant-bed boundaries on the illustrated campus map. The live
// walking/cycling pavement and door approaches cut holes in the planting, not
// the other way round. Dimensions and individual species are illustrative.
import * as T from "three";
import planting from "./details/campus-planting.json";
import ground from "./details/ground.json";
import stations from "./details/building-streets.json";
import { streetFrontages, walkways } from "./facility-walkways.js";
import { roadProfile } from "./road-surface.js";
import { streetLeafType } from "./campus-tree-species.js";
import { hillHeight } from "./landscape.js";
import { streetCasterLayer } from "./street-light.js";

class Grid {
  constructor(){this.cells=new Map();}
  add(x,z,X,Z,item) {
    for(let i=Math.floor(x/24);i<=Math.floor(X/24);i++)for(let j=Math.floor(z/24);j<=Math.floor(Z/24);j++){
      const key=i+":"+j;
      if(!this.cells.has(key))this.cells.set(key,[]);
      this.cells.get(key).push(item);
    }
  }
  at(x,z){return this.cells.get(Math.floor(x/24)+":"+Math.floor(z/24))||[];}
}
function inside(x,z,ring){
  let b=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,c]=ring[i],[p,q]=ring[j];
    if((c>z)!==(q>z) && x<(p-a)*(z-c)/(q-c)+a)b=!b;
  }
  return b;
}
function polygon(toWorld,raw) {
  const rings=raw.map(r=>r.map(p=>{const v=toWorld(p);return [v.x,v.z];}));
  const xs=rings[0].map(p=>p[0]),zs=rings[0].map(p=>p[1]);
  return {x0:Math.min(...xs),z0:Math.min(...zs),x1:Math.max(...xs),z1:Math.max(...zs),
    contains:(x,z)=>inside(x,z,rings[0]) && !rings.slice(1).some(r=>inside(x,z,r))};
}
const rawPoint=(x,z)=>[Math.sqrt(.75)*x-.5*z,Math.SQRT1_2*(-.5*x-Math.sqrt(.75)*z)];
function segment(a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  return {dx,dz,len, distance(x,z){
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(len*len||1)));
    return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
  }};
}
function indexLine(grid,a,b,pad,item) {
  grid.add(Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,Math.max(a[0],b[0])+pad,Math.max(a[1],b[1])+pad,item);
}
function contextFor(area,toWorld,footprints) {
  const obstacles=new Grid(), roads=new Grid(), turnouts=new Grid(), sightlines=new Grid();
  function forbid(p){obstacles.add(p.x0,p.z0,p.x1,p.z1,p);}
  for(const p of footprints)forbid(p);
  for(const [kind,rings] of ground.zjg.areas)
    if(["water","field","basketball","court-apron","paving"].includes(kind))forbid(polygon(toWorld,rings));
  for(const f of area.objects) if(["sport","water","planned","pave","bridge"].includes(f.kind))
    for(const rings of f.polys)forbid(polygon(toWorld,rings));
  const arms=new Map();
  for(const [kind,bridge,site,ids] of walkways.roads) {
    const half=roadProfile(kind,bridge,site).width/2;
    const street=["primary","secondary","tertiary","residential","minor","service","cycleway"].includes(kind);
    for(let i=1;i<ids.length;i++) {
      const a=walkways.nodes[ids[i-1]],b=walkways.nodes[ids[i]];
      const e={...segment(a,b),street:street && !bridge,half};indexLine(roads,a,b,half+16,e);
      if(street) for(const [m,n] of [[ids[i-1],ids[i]],[ids[i],ids[i-1]]]){
        if(!arms.has(m))arms.set(m,new Set());arms.get(m).add(n);
      }
    }
  }
  for(const [id,exits] of arms)if(exits.size>=3){
    const [x,z]=walkways.nodes[id];turnouts.add(x-8,z-8,x+8,z+8,[x,z]);
  }
  for(const row of Object.values(stations)) for(const view of [row.near,row.street]){
    const [a,b,t]=view.edge, A=walkways.nodes[a],B=walkways.nodes[b];
    const p=[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t],q=[view.look[0],view.look[2]];
    indexLine(sightlines,p,q,7.5,segment(p,q));
  }
  return {roads,turnouts,sightlines,
    open(x,z,pad) {
      if(turnouts.at(x,z).some(([u,v])=>Math.hypot(x-u,z-v)<6.1+pad))return false;
      if(obstacles.at(x,z).some(p=>p.contains(x,z)))return false;
      return roads.at(x,z).every(e=>e.distance(x,z)>e.half+pad);
    },
    streetAt(x,z) {
      let best=null,dist=15;
      for(const e of roads.at(x,z))if(e.street){
        const gap=e.distance(x,z)-e.half;if(gap<dist){best=e;dist=gap;}
      }
      return best;
    },
  };
}

// Scalloped masses with a darker base are legible at eye height; use a few
// broad colour changes per bed rather than thousands of separate leaves.
function hedgeMeshes(clumps) {
  const geometry=new T.SphereGeometry(1,8,4),p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const skew=1+.10*Math.sin(3*Math.atan2(z,x)+y);
    p.setXYZ(i,x*skew+.12*y, y<0?y*.65:y,z*skew);
  }
  geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({color:0xffffff,flatShading:true,roughness:1});
  const mesh=new T.InstancedMesh(geometry,material,clumps.length*3), dummy=new T.Object3D(),swatch=new T.Color();
  mesh.name="临街植床 · 分层常绿与季相灌丛";
  const palettes=[[0x627e60,0x80966b,0x718b67],[0x718458,0x9aa873,0x899962],[0x817459,0x9e8669,0x899461]];
  clumps.forEach(({x,z,y,angle,length,width,h,style,phase},i)=>{
    const ux=Math.cos(angle),uz=Math.sin(angle);
    for(let j=0;j<3;j++){
      const offset=(j-1)*length*.42,side=width*.11*Math.sin(phase+j*1.8);
      dummy.position.set(x+offset*ux-side*uz,y+.40+h*(j===1?.36:.23),z+offset*uz+side*ux);
      dummy.rotation.set(0,-angle+.10*Math.sin(phase+j),0);
      dummy.scale.set(length*(j===1?.64:.51),h*(j===1?.74:.58),width*(j===1?.90:.77));
      dummy.updateMatrix();mesh.setMatrixAt(i*3+j,dummy.matrix);
      mesh.setColorAt(i*3+j,swatch.setHex(palettes[style][j]));
    }
  });
  mesh.layers.enable(streetCasterLayer);return mesh;
}

export function buildStreetVerges({area,toWorld,footprints,planted,permitted}) {
  const group=new T.Group();group.name="校园街道 · 树荫与林下植床";group.userData.upperLayer=true;
  const layout=contextFor(area,toWorld,footprints), trunks=new Grid(), bushes=new Grid();
  const clumps=[],beds=new Set(),fronts=new Set();
  let taller=0,added=0;
  function keepTree(t){const {x,z}=t.base;trunks.add(x-24,z-24,x+24,z+24,t);}
  for(const t of planted)keepTree(t);
  const visible=(x,z,r)=>layout.sightlines.at(x,z).every(line=>line.distance(x,z)>r);
  for(const t of planted){
    const {x,z}=t.base;
    if(t.r<5.25 && layout.streetAt(x,z) && layout.open(x,z,1.0) && visible(x,z,7.0) && permitted(x,z,t.r)){
      t.r+=Math.min(1.10,(5.5-t.r)*.70);taller++;
    }
  }
  function tree(x,z,seed,continuous) {
    if(!layout.open(x,z,1.15) || !visible(x,z,6.6) || !permitted(x,z,4.5))return false;
    const distance=trunks.at(x,z).reduce((v,t)=>Math.min(v,Math.hypot(x-t.base.x,z-t.base.z)),Infinity);
    if(distance<8.6 || (!continuous && distance>23))return false;
    const t={base:new T.Vector3(x,0,z),r:4.05+.14*(seed%8),seed,leafType:streetLeafType(rawPoint(x,z),seed)};
    planted.push(t);keepTree(t);added++;return true;
  }
  function underplant(x,z,e,seed,style,contains) {
    const angle=Math.atan2(e.dz,e.dx),L=2.0+(seed%7)*.14,W=.88+(seed%5)*.10;
    const ux=Math.cos(angle),uz=Math.sin(angle),h=.56+(seed%5)*.105;
    if(!visible(x,z,1.35) || !permitted(x,z,1.2))return false;
    for(const [a,b] of [[0,0],[-L,-W],[-L,W],[L,-W],[L,W]]) {
      const X=x+ux*a-uz*b,Z=z+uz*a+ux*b;
      if(!contains(X,Z)||!layout.open(X,Z,.51))return false;
    }
    if(bushes.at(x,z).some(([X,Z])=>Math.hypot(X-x,Z-z)<3.9))return false;
    clumps.push({x,z,y:hillHeight(x,z),angle,length:L,width:W,h,style,phase:seed*.33});
    bushes.add(x-5,z-5,x+5,z+5,[x,z]);return true;
  }
  // These named sections trace the building side of the actual sidewalk.
  // Fields, open forecourts and ball fences keep their existing clear outlook.
  for(const [index,f] of streetFrontages.entries()){
    if(!["residence","grove","quad"].includes(f.edge))continue;
    for(let i=1;i<f.nodes.length;i++){
      const a=walkways.nodes[f.nodes[i-1]],b=walkways.nodes[f.nodes[i]],e=segment(a,b);
      if(e.len<1)continue;
      const ux=e.dx/e.len,uz=e.dz/e.len,sign=Math.sign(f.offset);
      const spacing=f.edge==="grove"?10.8:10.2;
      for(let u=spacing*.52-(f.stations[i-1]%spacing);u<e.len;u+=spacing){
        if(u<0)continue;
        const at=f.stations[i-1]+u,seed=31000+index*67+Math.round(at/spacing);
        if(f.crossings.some(c=>Math.abs(c-at)<6.6))continue;
        const dist=f.width/2+2.0+.28*Math.sin(seed),x=a[0]+ux*u-sign*uz*dist,z=a[1]+uz*u+sign*ux*dist;
        if(tree(x,z,seed,true))fronts.add(f.name);
        if(f.edge!=="quad" && underplant(x+ux*2.8,z+uz*2.8,e,seed,0,()=>true))fronts.add(f.name);
      }
    }
  }
  // Plant inside the mapped perimeter, including holes. Small and short
  // islands can remain lawn; a larger lawn keeps its open interior.
  for(const [index,[,rings]] of planting.beds.entries()){
    const bed=polygon(toWorld,rings);
    if(bed.x1-bed.x0<3 || bed.z1-bed.z0<3)continue;
    for(let j=0,z=bed.z0+2.4;z<bed.z1-1.4;j++,z+=5.4) {
      for(let i=0,x=bed.x0+2.4+(j%2)*3.1;x<bed.x1-1.4;i++,x+=6.6){
        if(!bed.contains(x,z))continue;
        const edge=layout.streetAt(x,z);
        if(!edge)continue;
        const seed=54000+index*113+i*11+j*7;
        const gap=edge.distance(x,z)-edge.half;
        if(gap<1.5 || gap>13.5)continue;
        if(seed%5===0 && tree(x,z,seed,false))beds.add(index);
        if(seed%4!==0 && underplant(x,z,edge,seed,index%12===0?2:index%3===0?1:0,bed.contains))beds.add(index);
      }
    }
  }
  if(clumps.length)group.add(hedgeMeshes(clumps));
  group.userData.planting={additionalTrees:added,enlargedCrowns:taller,shrubGroups:clumps.length,mappedBeds:beds.size,streetFronts:[...fronts]};
  return group;
}
