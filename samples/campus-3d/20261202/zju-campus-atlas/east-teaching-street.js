// The IMAP illustration shows two carriageways, an interrupted planted centre
// strip and pedestrian crossings outside the teaching wings. Both lanes use
// ordinary graph edges; the median is never a walking/riding surface.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
const street=[2232,865,2233,2234,2235,2236,2237,1594];
const crossings=new Set([865,2235,2237]);
export const teachingLane = site => site==="east-teaching-west-lane" || site==="east-teaching-east-lane";

export function registerTeachingStreet(data) {
  const first=street[0], last=street[street.length-1];
  const index=data.roads.findIndex(row=>row[3][0]===first&&row[3].includes(last));
  const original=data.roads[index];
  const rest=original[3].slice(original[3].indexOf(last));
  data.roads[index]=["minor",0,"east-teaching-west-lane",street];
  data.roads.push(["minor",0,"",rest]);
  const other=street.map((id,i)=>{
    if(id===first||id===last)return id;
    const [x,z]=data.nodes[id],a=data.nodes[street[i-1]],b=data.nodes[street[i+1]];
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=data.nodes.length;
    data.nodes.push([x+(b[1]-a[1])*7.6/l,z-(b[0]-a[0])*7.6/l]);
    if(crossings.has(id))data.roads.push(["minor",0,"east-teaching-crossing",[id,n]]);
    return n;
  });
  data.roads.push(["minor",0,"east-teaching-east-lane",other]);
  return {street,other};
}

// Folded leaf ribbons give the narrow bed a visible silhouette from the bike.
// The taller blades stay in the centre; nothing grows over the two kerbs.
function medianGrasses(d,along,phase) {
  for(let i=0;i<7;i++) {
    const angle=phase+i*2.4,spread=.27+.06*(i%3),cx=Math.cos(angle)*spread,cz=Math.sin(angle)*spread;
    const root=[along,.49,0],mid=[along+cx*.53,.86+.06*(i%2),cz*.51];
    const end=[along+cx,1.03+.17*(i%3),cz],w=.07;
    d.quad("中分带草叶向光折面",0xa6ad79,root,[mid[0]-w,mid[1],mid[2]],end,mid);
    d.quad("中分带草叶背光折面",0x798758,root,mid,end,[mid[0]+w,mid[1]-.04,mid[2]]);
  }
}
export function teachingMedian(data,{street,other}) {
  const group=new T.Group();group.name="东教主街 · 分隔带与过街线";group.userData.upperLayer=true;
  const d=new MeshDraft((x,y,z)=>new T.Vector3(x,y,z));
  for(let i=1;i<street.length;i++) {
    const a=data.nodes[street[i-1]],b=data.nodes[street[i]];
    const A=data.nodes[other[i-1]],B=data.nodes[other[i]];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len<2)continue;
    const station=(s,v,y)=>{
      const t=s/len,x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]);
      const X=A[0]+t*(B[0]-A[0]),Z=A[1]+t*(B[1]-A[1]);
      const gap=Math.hypot(X-x,Z-z);
      const nx=(X-x)/(gap||1), nz=(Z-z)/(gap||1);
      return [x+nx*(gap*.5+v),y,z+nz*(gap*.5+v)];
    };
    const gapAt=t=>Math.hypot((A[0]-a[0])*(1-t)+(B[0]-b[0])*t,(A[1]-a[1])*(1-t)+(B[1]-b[1])*t);
    const marginA=crossings.has(street[i-1])?6:0, marginB=crossings.has(street[i])?6:0;
    for(let s=marginA;s<len-marginB-.7;s+=2) {
      const e=Math.min(len-marginB,s+2);
      if(Math.min(gapAt(s/len),gapAt(e/len))<7.2)continue;
      const m=(x,y,z)=>station(x,z,y);
      const l=d.local(m);
      l.box("花池路缘石",0xbcbba9,s,e,.19,.48,-.82,.82);
      l.box("种植土",0x777858,s+.035,e-.035,.47,.50,-.64,.64);
      const phase=Math.floor((s+i*7)/7)%4;
      const atCrossing=(marginA && s<marginA+4) || (marginB && len-e<marginB+4);
      if(phase===1 && !atCrossing) {
        medianGrasses(l,(s+e)*.5,i+s);continue;
      }
      const h=(atCrossing?.67:phase===2?.86:1.03)+.035*Math.cos((s+i)*.36);
      l.quad("绿篱迎光面",phase===2?0xa29b70:0x839663,[s,h,-.42],[e,h+.02,-.42],[e,h+.06,.39],[s,h+.05,.39]);
      for(const side of [-1,1]) l.quad("修剪绿篱侧面",side<0?0x667c52:0x75875a,
        [s,.5,side*.54],[e,.5,side*.54],[e,h+.025,side*.4],[s,h,side*.4]);
    }
    if(crossings.has(street[i-1]) && len>12) {
      const l=d.local((s,y,v)=>station(s,v,y));
      for(let v=-6.2;v<6.2;v+=.93)l.box("两幅车道过街线",0xe6dfc9,1.3,3.9,.285,.303,v,v+.44);
    }
  }
  d.finish(group,{pickables:[]},{id:"east-teaching-median",name:"东教主街",kind:"route"});
  return group;
}
