import { Group, Vector3 } from "three";
import { MeshDraft } from "./mesh-draft.js";
import { insideRing } from "./survey.js";
import { leafSpray, courtyardTree } from "./chengjun-court-planting.js";
import { streetCasterLayer } from "./street-light.js";
import site from "./details/physics-garden.json";

const [west, north, step] = site.frameOrigin;
const soil = .36;
const worldPoint = ([u, v]) => [west + u * step, -north + v * step];
const lawnEdge = 0xb6ac93, lawnLip = 0x948e77;
const shrubs = [0x536b4b,0x67804e,0x819860,0x98a96b];

export function gardenClear(x, z) {
  const uv = [(x-west)/step, (z+north)/step];
  return !site.clearAreas.some(ring => insideRing(uv, ring));
}

// The nearly flush stone edge follows the inside of the lawn. Clip the miter
// at tight bends so the coping stays within the planted footprint.
function lawnRim(d, ring) {
  const outer = ring.map(worldPoint);
  const normals = outer.map(([x,z],i) => {
    const [u,v] = outer[(i+1)%outer.length], len = Math.hypot(u-x,v-z);
    return [(z-v)/len,(u-x)/len];
  });
  const inset = outer.map(([x,z],i) => {
    const [a,b] = normals[i], [c,e] = normals[(i+outer.length-1)%outer.length];
    const offset = .115 / Math.max(.55, 1+a*c+b*e);
    return [x+(a+c)*offset,z+(b+e)*offset];
  });
  for (let i=0;i<outer.length;i++) {
    const next=(i+1)%outer.length;
    const [x,z]=outer[i], [u,v]=outer[next], [a,b]=inset[i], [c,e]=inset[next];
    d.quad("草池石缘压顶", lawnEdge, [x,.395,z],[u,.395,v],[c,.395,e],[a,.395,b]);
    d.quad("草池缘石侧面", lawnLip, [x,.25,z],[u,.25,v],[u,.395,v],[x,.395,z]);
  }
}

function supportedTree(d,x,z,height,index) {
  courtyardTree(d,x,z,soil,height,index*2.4,index%4===2?"evergreen":"row");
  if (index%3 !== 0) return;
  const base = [x,soil+height*.34,z];
  for (let k=0;k<3;k++) {
    const a=index+2*Math.PI*k/3;
    d.rod("幼树斜支撑",0x99856a,[x+.67*Math.cos(a),soil,z+.67*Math.sin(a)],base,.047,5);
  }
}

// A spray starts within its crown and emerges along the local outward radius.
// Two opposite pairs fold either side of a short stem, then a fifth leaf ends it.
function shrubSprig(d, start, angle, radius, upper, tint) {
  const c=Math.cos(angle), s=Math.sin(angle);
  const p=(out,lateral,up)=>[start[0]+radius*(out*c-lateral*s),
    start[1]+radius*up, start[2]+radius*(out*s+lateral*c)];
  const top=upper ? .155 : .105;
  const point=t=>p(.155*t,0,top*t);
  d.rod("低灌新梢",0x7d8658,point(-.18),point(.98),.012*radius,4);
  function leaf(t,side,length) {
    const startOut=.155*t, startY=top*t;
    const at=(k,offset,h)=>p(startOut+length*(side ? .70 : 1)*k-offset*side,
      length*side*.87*k+offset*.7,startY+.058*k+h);
    const root=at(0,0,0), tip=at(1.08,0,-.028), mid=at(.49,0,.034);
    for(const sign of [-1,1]) {
      const rim=at(.49,.067*sign,0);
      d.quad("枝端成对叶片",sign===1?tint:0x758d57,root,rim,tip,mid);
    }
  }
  for (const side of [-1,1]) {
    leaf(.08,side,.17);
    leaf(.54,side,.145);
  }
  leaf(.87,0,.155);
}

function lowShrub(d,x,z,radius,angle) {
  const at = (dx,dy,dz) => [x + dx*radius, soil + dy*radius, z + dz*radius];
  // Low branches root each cluster into its bed. A dense lower skirt reaches
  // the soil and the three irregular domes overlap above it.
  d.rod("低灌木质主茎",0x77674f,at(0,-.04,0),at(.03,.38,-.01),radius*.053,5);
  for (let cluster=0;cluster<3;cluster++) {
    const spin=angle+cluster*2.094, dx=.28*Math.cos(spin), dz=.24*Math.sin(spin);
    const reach=.78-.065*cluster, rise=.76+.115*Math.sin(spin);
    d.rod("低灌木质分枝",0x826e56,at(0,.05,0),at(dx,rise*.6,dz),radius*.03,5);
    const bands = [[.43,-.025],[.91,.12],[1,.39],[.82,.68],[.43,.92],[.06,1]];
    const rings=bands.map(([spread,height],tier)=>Array.from({length:10},(_,i)=>{
      const a=spin+i*Math.PI/5, ripple=1+.09*Math.sin(3*a+angle)+.04*Math.cos(5*a-.31*tier);
      return at(dx+Math.cos(a)*reach*spread*ripple, height*rise+.042*spread*Math.sin(2*a+.6*tier),
        dz+Math.sin(a)*reach*.91*spread*ripple);
    }));
    for(let tier=1;tier<rings.length;tier++) for(let i=0;i<10;i++) {
      const j=(i+1)%10;
      const facing=Math.cos(spin+i*Math.PI/5+.42);
      const tone=tier===1?0:(tier>3?2:1)+(facing>.55?1:0);
      d.quad("院口团状低灌",shrubs[tone],rings[tier-1][i],rings[tier-1][j],rings[tier][j],rings[tier][i]);
    }
    for(let tier=2;tier<=4;tier++) for(let k=0;k<8;k++) {
      const i=(3*k+tier+cluster)%10, j=(i+1)%10;
      const a=spin+(i+.5)*Math.PI/5;
      // Inward-facing edges disappear into the neighbouring lobes.
      if(tier<4 && Math.cos(a-spin)<-.38) continue;
      const start=rings[tier][i].map((n,index)=>(n+rings[tier][j][index])/2);
      start[1]-=.037*radius;
      shrubSprig(d,start,a+.18*Math.sin(k+angle),radius*(.82+.11*Math.cos(i+angle)),
        tier===4, (k+tier)%3===0 ? 0xa0af74 : 0x8f9f68);
    }
    const top=rings[rings.length-1], tip=at(dx,rise*1.025,dz);
    for(let i=0;i<top.length;i++) d.quad("院口团状低灌",shrubs[2],top[i],top[(i+1)%top.length],tip,tip);
  }
}

function clippedHedge(d, hedge) {
  const line=hedge.points.map(worldPoint);
  for(let i=1;i<line.length;i++) {
    const [x,z]=line[i-1],[u,v]=line[i];
    const length=Math.hypot(u-x,v-z), count=Math.ceil(length/(hedge.width*.75));
    for(let k=0;k<count;k++) {
      const t=(k+.5)/count, phase=(k+i)*2.4;
      leafSpray(d,"物理楼前庭低篱",x+(u-x)*t, soil+hedge.height*.51,z+(v-z)*t,
        hedge.width*.58,hedge.height*.65,phase,shrubs);
    }
  }
}

export function buildPhysicsGarden(context) {
  const group = new Group();
  group.name="海纳苑8幢南院种植";
  group.userData={ownerBuildingId:"1145",upperLayer:true};
  const d=new MeshDraft((x,y,z)=>new Vector3(x,y,z));
  site.beds.forEach(b=>lawnRim(d,b.ring));
  site.trees.forEach(([u,v,h],i)=>supportedTree(d,...worldPoint([u,v]),h,i));
  site.shrubs.forEach(([u,v,r],i)=>lowShrub(d,...worldPoint([u,v]),r,i*1.73));
  site.hedges.forEach(h=>clippedHedge(d,h));
  d.finish(group,context,{id:"1145",kind:"building",name:"海纳苑8幢庭院绿化"});
  group.traverse(o=>{if(o.isMesh)o.layers.enable(streetCasterLayer);});
  return group;
}
