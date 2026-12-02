// The two mapped crossings are the carriageway and parallel walk on one bridge.
// Use their abutments as the deck controls, not the elevated outline in the oblique map.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { walkways } from "./facility-walkways.js";

const carriage = [2164, 2224], foot = [609, 797];
export const yangmingLevel = 2.68; // model datum; the campus photo establishes a flat girder, not a surveyed elevation
export const yangmingSpan = (a,b) =>
  (a === carriage[0] && b === carriage[1]) || (a === carriage[1] && b === carriage[0]) ||
  (a === foot[0] && b === foot[1]) || (a === foot[1] && b === foot[0]);

export function buildYangmingBridge(feature, group, ctx) {
  const [a,b] = carriage.map(i => walkways.nodes[i]);
  const [c,e] = foot.map(i => walkways.nodes[i]);
  const span = Math.hypot(b[0]-a[0],b[1]-a[1]), dx=(b[0]-a[0])/span, dz=(b[1]-a[1])/span;
  const offset = p => (p[0]-a[0])*-dz+(p[1]-a[1])*dx;
  const south = s => offset(c)+(offset(e)-offset(c))*s/span+1.63;
  const north = -4.05, top = yangmingLevel-.014;
  const d = new MeshDraft((s,y,v)=>new T.Vector3(a[0]+s*dx-v*dz,y,a[1]+s*dz+v*dx));
  const slab = [[0,north],[span,north],[span,south(span)],[0,south(0)]];
  d.flat("阳明桥桥面 · 连续承重板",0xa29d8b,slab,top);
  for (const [i,p] of slab.entries()) {
    const q=slab[(i+1)%4];
    d.quad("混凝土封边",0x998f7b,[p[0],top,p[1]],[q[0],top,q[1]],[q[0],top-.34,q[1]],[p[0],top-.34,p[1]]);
  }
  for(const f of [v=>north, south]){
    const side = f(0)<0?-1:1;
    const edge=d.local((s,y,v)=>[s,y,f(s)+side*v]);
    edge.box("桥侧主梁",0x686d63,0,span,top-.73,top-.24,-.66,-.12);
    edge.box("栏座石缘",0xb7b39f,0,span,top-.03,top+.21,-.29,.02);
    for(const h of [.62,1.12]) edge.box("临水水平扶手",0x5a6960,.08,span-.08,top+h-.042,top+h+.044,-.135,-.045);
    const bays=Math.round(span/2.7);
    for(let i=0;i<=bays;i++){
      const s=.18+(span-.36)*i/bays;
      edge.box("桥栏立柱",0x70776b,s-.061,s+.061,top+.18,top+1.17,-.153,-.026);
    }
    // Several low drifts instead of a solid green parapet: the river remains visible between rails.
    for(let i=0;i<5;i++){
      const s=5+i*(span-12)/5+(side>0?1.5:0), len=5.2+i%2;
      edge.box("桥缘种植槽",0x999582,s,s+len,top+.12,top+.51,-.55,-.15);
      const pts=[[s,top+.55],[s+.69,top+.79],[s+len*.45,top+.85],[s+len-.6,top+.78],[s+len,top+.54]];
      for(let j=1;j<pts.length;j++){
        const [l,h]=pts[j-1],[r,H]=pts[j];
        edge.quad("临水叶丛",0x718563,[l,top+.46,-.61],[r,top+.46,-.61],[r,H,-.46],[l,h,-.46]);
        edge.quad("桥上叶丛受光面",0x93a078,[l,h,-.46],[r,H,-.46],[r,H-.05,-.1],[l,h-.05,-.1]);
      }
    }
  }
  for(const s of [.24,.50,.76].map(t=>t*span)){
    d.box("排架盖梁",0x8e9486,s-.61,s+.61,top-.98,top-.37,north+.49,south(s)-.51);
    for(const v of [north+1.34,south(s)-1.40]){
      d.box("水中桥墩",0x898e81,s-.51,s+.51,-.28,top-.88,v-.55,v+.55);
      d.box("墩身水线",0x687d71,s-.54,s+.54,-.16,.24,v-.57,v+.57);
    }
  }
  for(const [s,bank] of [[0,-1],[span,1]]){
    const abutment=d.local((x,y,v)=>[s+bank*x,y,v]);
    abutment.box("两岸桥台",0x989b88,-.48,.72,-.18,top-.18,north+.18,south(s)-.18);
    for(const [v,side] of [[north+.19,1],[south(s)-.19,-1]]){
      const wing=abutment.local((x,y,inset)=>[x,y,v+side*inset]);
      wing.quad("桥台翼墙",0x9b9d8c,[.65,.05,0],[4.8,.05,0],[4.8,top-.62,0],[.65,top-.18,0]);
      wing.quad("翼墙石压顶",0xb3b19c,[.65,top-.18,0],[4.8,top-.62,0],[4.8,top-.62,.36],[.65,top-.18,.36]);
    }
  }
  d.finish(group,ctx,feature);
}
