// Add details to the registered campus traces and Chengjun survey frames.
import * as T from "three";
import {MeshDraft, measuredFrame} from "./mesh-draft.js";
import traces from "./details/zijingang-campus-traces.json";
import chengjun from "./details/chengjun.json";

const fieldNotes = {
  1144:"地科楼两列横翼和中间纵翼上的三段钢肋采光天棚。",
  1145:"物理楼有三段采光天棚和首层砖拱。南翼外的小路绕过草坪，在东侧接入斜向步道。",
  1210:"数学楼高层大跨屋顶的双列玻璃采光脊与横向压条。",
  1212:"心理楼沿院成直角的两段钢肋采光棚。",
  1211:"理学部低楼的中央四坡顶与四角浅色屋面。",
  70000034:"化学南楼的直角回翼、纵向采光棚及主翼钢肋天窗。",
  70000035:"化学中楼单翼长条天棚和分跨金属拱肋。",
  70000036:"化学北楼双列采光窗、坡面分格与端部封板。",
  70000086:"思睿馆东西两院七段楼体的分段坡屋面和内收屋顶。",
  "zjg-flc":"院面入口平台与两道台阶、侧翼窗间深缝和宽檐滴水边。",
  1209:"创A两端玻璃山墙各自的外凸竖框与山墙水平收口。",
  1230:chengjun.buildings["1230"].note,
  1208:"教育大楼东山墙通高玻璃的竖向外框与檐下封边。",
};

function vault(d,width,length,h,alongZ=false) {
  const span=alongZ?length:width, depth=alongZ?width:length;
  const start=span*.10,end=span*.90,half=Math.min(4.9,depth*.29);
  if(half<.3)return;
  const p=(s,t,y)=>alongZ?[depth*.5+t,y,s]:[s,y,depth*.5+t];
  const arch=(v)=>h+.85+1.46*Math.sin(Math.PI*v);
  const section=(s,v,r=0)=>p(s,(2*v-1)*half,arch(v)+r);
  const segments=6;
  for(let i=0;i<segments;i++){
    const a=i/segments,b=(i+1)/segments;
    d.quad("采光天棚分面玻璃",i<3?0x82989b:0x71888b,section(start,a),section(end,a),section(end,b),section(start,b));
    for(const s of [start,end]){
      d.quad("天棚端部玻璃",0x779093,section(s,a),section(s,b),p(s,(2*b-1)*half,h+.16),p(s,(2*a-1)*half,h+.16));
    }
  }
  for(const t of [-half,half])d.quad("天棚低侧窗",0x687e81,p(start,t,h+.15),p(end,t,h+.15),p(end,t,h+.86),p(start,t,h+.86));
  const bays=Math.max(2,Math.round((end-start)/3.7));
  for(let k=0;k<=bays;k++){
    const s=start+(end-start)*k/bays;
    for(let j=0;j<segments;j++){
      const a=j/segments,b=(j+1)/segments;
      d.quad("跨越玻璃的浅钢拱肋",0xc7c9bb,section(s-.095,a,.04),section(s+.095,a,.04),section(s+.095,b,.04),section(s-.095,b,.04));
    }
  }
  for(const a of [0,.5,1]) {
    const t=(2*a-1)*half, y=arch(a)+.04;
    d.quad("玻璃压脊与边框",0xb0b6ab,p(start,t-.105,y),p(end,t-.105,y),p(end,t+.105,y),p(start,t+.105,y));
  }
}
function hipped(d,w,l,h,rise,edge,deck,corner=false){
  const trim=Math.min(corner?3.4:1.9,w*.15,l*.15);
  const outer=[[0,0],[w,0],[w,l],[0,l]], inner=[[trim,trim],[w-trim,trim],[w-trim,l-trim],[trim,l-trim]];
  const y=h+.49;
  for(let i=0;i<4;i++){
    const k=(i+1)%4,p=(v,height)=>[v[0],height,v[1]];
    d.quad("外圈退坡",i%2===0?edge:deck,p(outer[i],y),p(outer[k],y),p(inner[k],y+rise),p(inner[i],y+rise));
  }
  d.flat("内收屋顶",deck,inner,y+rise);
  if(corner)for(const x of [trim,w-2*trim])for(const z of [trim,l-2*trim]){
    d.box("角部方形浅色顶盖",0xc3c2bb,x,x+trim,y+rise,y+rise+.28,z,z+trim);
  }
}
function studyCenter(d,w,l,h,axis){
  const top=h*4.05/3.2,half=Math.min(top*1.01,w*.31),bay=2*half/10;
  const left=axis-half,right=axis+half, hall=2*bay;
  // Court coordinates match drawLearningCenter, including the photographed porch
  // and the elevation of its existing 0.47 m entrance platform.
  const court=new MeshDraft((x,y,z)=>d.frame(w-x,y,l-z));
  court.box("入门第二级踏步",0xbfc0ba,axis-hall-1.0,axis+hall+1.0,.13,.31,-4.49,-4.15);
  court.box("入门第一级踏步",0xb5b6b1,axis-hall-1.0,axis+hall+1.0,.09,.19,-4.82,-4.49);
  for(const x of [left,right]){
    court.box("宽檐转角滴水边",0x52585b,x-.16,x+.16,top+1.27,top+1.48,-1.54,-.55);
  }
  for(const [a,b] of [[0,left],[right,w]]){
    const bays=Math.max(2,Math.round((b-a)/3.45));
    for(let i=1;i<bays;i++){const x=a+(b-a)*i/bays;
      court.box("侧翼石柱竖向接缝",0x828785,x-.037,x+.037,1,top-.78,2.43,2.47);
    }
  }
  return court;
}
function enrichTraced(f,group,ctx,world){
  const spec=traces.buildings[f.id], [x,y,step]=traces.frames[spec.frame].origin;
  const map=([u,v])=>new T.Vector3(x+u*step,0,-y+v*step);
  for(const [index,part] of spec.parts.entries()){
    const [a,b,c]=part.axes,w=map(a).distanceTo(map(b)),l=map(a).distanceTo(map(c)),h=spec.rows*3.2;
    const pos=measuredFrame(map,a,b,c),d=new MeshDraft(pos);
    if(f.id==="zjg-flc"){
      const axis=map(spec.courtAxis).sub(pos(w,0,l)).dot(pos(w-1,0,l).sub(pos(w,0,l)).normalize());
      studyCenter(d,w,l,h,axis).finish(group,ctx,f);
    } else if(f.id==="1211") hipped(d,w,l,h,1.45,0x69737b,0x737e84,true);
    else if(f.id==="70000086") hipped(d,w,l,h,index===0?1.65:.9,0x768089,0x6d7681);
    else {
      vault(d,w,l,h,l>w);
      if(f.id==="1145" && index===0) {
        // Thin masonry arch trim sits at the first-storey spring line between
        // existing piers. Its clear centre retains the original recessed door.
        const bays=Math.max(2,Math.round(w/3.9)),pitch=w/bays;
        for(let i=0;i<bays;i++){
          const mid=(i+.5)*pitch, r=pitch*.31;
          for(let j=0;j<8;j++){
            const p=(t,R)=>[mid+R*Math.cos(t),1.65+R*Math.sin(t),-.045];
            const t=Math.PI*j/8,next=Math.PI*(j+1)/8;
            d.quad("砖券拱楣",0x986b57,p(t,r),p(next,r),p(next,r+.18),p(t,r+.18));
          }
        }
      }
      if(f.id==="70000034" && index===0) {
        // On the lower three-wing chemistry block the laboratory returns
        // towards the court; its long axis continues behind the east end.
        const x0=w*.74, depth=w*.58;
        const wing=new MeshDraft((u,y,v)=>pos(x0+v,y,-u));
        hipped(wing,depth,w-x0,h,1,0x626e76,0x76828c);
        const length=depth,thick=w-x0;
        for(const z of [0,thick]){
          const n=Math.max(2,Math.round(length/3.8));
          for(let i=0;i<n;i++){
            const a=i*length/n,b=(i+1)*length/n;
            wing.box("化学转翼砖柱",0xa47461,a,a+.54,.26,h,z-.12,z+.12);
            for(let row=0;row<spec.rows;row++) {
              const y=row*3.2;
              wing.box("化学转翼窗下砖墙",0xa77664,a+.54,b,y+.12,y+.94,z-.1,z+.1);
              wing.quad("化学转翼窗扇",0x57646a,[a+.54,y+.94,z],[b,y+.94,z],[b,y+3.18,z],[a+.54,y+3.18,z]);
            }
          }
        }
        wing.quad("回翼山墙",0x9d705e,[length,.18,0],[length,.18,thick],[length,h,thick],[length,h,0]);
        vault(wing,depth,thick,h);wing.finish(group,ctx,f);
      }
    }
    d.finish(group,ctx,f);
  }
}

function gableFrames(f,g,ctx,world){
  const spec=chengjun.buildings[f.id],[left,top,s]=chengjun.frame;
  const ring=spec.eaves.map(([x,y])=>world([left+x*s,top-(y+spec.baseDrop)*s]));
  const h=spec.baseDrop*s/Math.SQRT1_2,ccw=T.ShapeUtils.area(ring.map(p=>new T.Vector2(p.x,p.z)))>0;
  for(const i of spec.gables){
    const a=ring[i],b=ring[(i+1)%ring.length],u=b.clone().sub(a).normalize(),dir=new T.Vector3(-u.z,0,u.x).multiplyScalar(ccw?-1:1);
    const d=new MeshDraft((s,y,z)=>a.clone().addScaledVector(u,s).addScaledVector(dir,z).setY(y));
    const w=a.distanceTo(b),n=Math.max(2,Math.round(w/2.35));
    for(let j=0;j<=n;j++){
      const x=j*w/n;
      const y=spec.doors.includes(i)&&Math.abs(x-w/2)<2.35?3.52:.38;
      d.box("玻璃山墙凸竖框",0x41515b,Math.max(0,x-.095),Math.min(w,x+.095),y,h,-.005,.26);
    }
    d.box("山墙水平收口",0x58646e,0,w,h-.18,h+.06,0,.35);
    d.finish(g,ctx,f);
  }
}
export function refineWestSpecial(f,group,context,world){
  if (f.id === "1150" || f.id === "1219") return group.userData.architecture;
  if(!fieldNotes[f.id])return null;
  if(traces.buildings[f.id])enrichTraced(f,group,context,world);
  else if(chengjun.buildings[f.id])gableFrames(f,group,context,world);
  return fieldNotes[f.id];
}
