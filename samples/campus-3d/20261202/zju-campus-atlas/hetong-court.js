import * as T from "three";
import survey from "./details/ride-street-edges.json";
import { MeshDraft } from "./mesh-draft.js";
import { drawTree } from "./planting.js";
import { streetCasterLayer } from "./street-light.js";

const court=survey.hetongCourt;
export function registerHetongCourt(data) {
  const points=new Map();
  for(const path of court.walks){
    const ids=path.map(p=>{
      if(Number.isInteger(p))return p;
      const k=p.join(",");
      if(!points.has(k)){points.set(k,data.nodes.length);data.nodes.push(p);}
      return points.get(k);
    });
    data.roads.push(["footway",0,"hetong-court-walk",ids]);
  }
}

export function hetongCourt() {
  const g=new T.Group(), d=new MeshDraft((x,y,z)=>new T.Vector3(x,y,z));
  g.name="和同苑 · 草庭与共用门廊";g.userData.upperLayer=true;
  d.flat("草庭种植边线",0xa3aa84,court.lawn,.23);
  const cx=court.lawn.reduce((s,p)=>s+p[0],0)/4,cz=court.lawn.reduce((s,p)=>s+p[1],0)/4;
  d.flat("方庭草坪",0x91a876,court.lawn.map(([x,z])=>[cx+(x-cx)*.984,cz+(z-cz)*.972]),.245);
  for(const [row,[a,b,num]] of court.trees.entries()) {
    for(let j=0;j<num;j++) {
      const t=(j+.5)/num, x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]),r=row===0?1.36:1.05;
      d.box("树池石缘",0xb1ad99,x-r,x+r,.17,.32,z-r,z+r);
      d.box("树池地被",0x869370,x-r+.13,x+r-.13,.32,.37,z-r+.13,z+r-.13);
      drawTree(d,x,z,.36,4.6+.5*Math.cos(1.6*j+row),false,j+row*4);
    }
  }
  // A shallow shared porch marks the passage between two wings. Keep the
  // centre open: the new pedestrian branch reaches the inside of the canopy.
  const [a,b,,e]=court.porch,ux=b[0]-a[0],uz=b[1]-a[1],vx=e[0]-a[0],vz=e[1]-a[1];
  const w=Math.hypot(ux,uz),l=Math.hypot(vx,vz);
  const local=d.local((u,y,v)=>[a[0]+ux*u/w+vx*v/l,y,a[1]+uz*u/w+vz*v/l]);
  for(const u of [.3,w-.93])for(const v of [.45,l-1.05]) {
    local.box("砖墩石脚",0x9f978b,u-.13,u+.76,.2,.66,v-.13,v+.79);
    local.box("入口砖墩",0x986f59,u,u+.63,.66,4.05,v,v+.66);
  }
  local.box("门廊过梁",0x976e58,.03,w-.03,3.88,4.3,.14,l-.1);
  local.box("挑檐金属收边",0x585e63,-.25,w+.25,4.30,4.47,-.25,l+.2);
  g.userData.source=survey.source;
  d.finish(g,{pickables:[]},{id:"hetong-shared-court",name:"和同苑入口草庭",kind:"green"});
  g.traverse(o=>{if(o.isMesh)o.layers.enable(streetCasterLayer);});
  return g;
}
