// Roof corners and the vertical drop to the wall foot are measured separately
// on the two 0.3704-unit IMAP crops. Heights are schematic, not survey levels.
import { MeshDraft } from "./mesh-draft.js";
import { plantWestCourt } from "./district-gardens.js";

const plans = {
  1157: {
    origin: [-431.15491,565.02744],
    wings: [
      ["北侧主翼",[233,180],[453,198],[230,212],27,6,"class"],
      ["西侧转翼",[265,223],[253,319],[221,219],22,4,"class"],
      ["南侧短翼",[301,270],[409,277],[299,301],19,4,"class"],
      ["东端回翼",[405,252],[440,254],[401,306],18,4,"class"],
      ["西院过廊",[251,285],[303,289],[250,296],19,0,"link"],
      ["东侧过廊",[414,225],[430,226],[410,252],20,0,"link"],
    ],
    court:[[267,215],[443,229],[260,269],22],
    note:"北侧长翼以浅灰石柱撑起首层骑廊，深红砖柱之间是后退的双联窗。南侧短翼、转翼和架空过廊围成庭院。",
  },
  1158: {
    origin: [-316.97872,549.44207],
    wings: [
      ["北侧报告厅",[232,181],[436,195],[230,211],21,3,"hall"],
      ["东侧教学翼",[436,227],[422,319],[395,225],19,4,"class"],
      ["南侧短翼",[224,254],[356,267],[221,284],18,3,"class"],
      ["门廊",[233,214],[260,216],[230,256],18,0,"arch"],
      ["东院过廊",[351,276],[392,279],[350,286],18,0,"link"],
    ],
    court:[[261,220],[396,230],[257,256],19],
    note:"四号楼的红砖大墙以成排浅色遮阳片分段，两端收在凸出的石色壁柱上，低连接体的砖拱可以看穿。",
  },
};
const brick=0xa55d4b, stone=0xc7c1ad, baseStone=0xa6a499, glass=0x4b656e;
const reg=.37041740750148;
function classroom(d,w,l,levels) {
  const h=levels*3.2, bays=Math.max(2,Math.round(w/4.5)), pitch=w/bays;
  for(const back of [false,true]) {
    const e=d.local((x,y,z)=>[x,y,back?l-z:z]);
    e.box("骑廊深处石墙",0x8d8b80,0,w,.4,3.35,2.11,2.28);
    e.box("骑廊踏台",baseStone,0,w,.17,.38,-.12,1.9);
    for(let i=0;i<=bays;i++) {
      const u=Math.min(w-.32,Math.max(.32,i*pitch));
      e.box("首层石柱",baseStone,u-.32,u+.32,.34,3.38,-.07,.72);
      e.box("首层柱脚",0xbab8a8,u-.42,u+.42,.34,.75,-.16,.81);
      if(i===bays)break;
      const a=i*pitch,b=a+pitch, jamb=pitch*(i%3===0?.50:.27),win=a+jamb,x=(win+b)*.5;
      e.box("退入廊下的成对门窗",0x475b61,a+.37,b-.41,.42,2.96,1.91,2.13);
      e.box("首层门侧石面",0xa39e90,a,a+.36,.38,3.20,1.75,2.18);
      e.box("入口门挺",0x9da79f,x-.07,x+.07,.4,3.22,1.83,1.94);
      e.box("首层门楣",stone,a,b,2.86,3.05,1.57,1.82);
      const last=h-3.2;
      e.box("通高砖垛",brick,a,win,3.35,last+.08,-.13,.55);
      for(let j=1;j<levels;j++) {
        const y=j*3.2+.2, r=j===levels-1?.99:.31;
        e.box("双联窗后座",glass,j===levels-1?a+.6:win-.035,b-.06,y+.77,y+2.94,r,r+.13);
        e.box("灰白窗间墙",j===levels-1?0xb9b7aa:0xc4c0af,j===levels-1?a+.58:win-.03,b-.06,y-.03,y+.80,r-.16,r+.15);
        e.box("窗带压梁",0xb1ae9f,j===levels-1?a+.58:win-.03,b-.06,y+2.92,y+3.18,r-.18,r+.16);
        for(const v of [win+.24*(b-win),x,win+.76*(b-win)]) e.box("成对窗中梃",0x84918e,v-.038,v+.038,y+.65,y+2.96,r-.06,r);
        if(j===levels-1)e.box("檐下退层柱",brick,a,a+.62,y-.04,h,.53,1.32);
      }
    }
    e.box("骑廊挑梁",stone,-.16,w+.16,3.18,3.54,-.25,1.95);
  }
  for(const right of [false,true]) {
    const e=d.local((u,y,v)=>[right?w-v:v,y,u]);
    const a=l*.22,b=a+Math.min(l*.2,3.4);
    e.box("楼梯山墙砖面",brick,0,a,.38,h,.08,.40);
    e.box("楼梯山墙砖面",brick,b,l,.38,h,.08,.40);
    e.box("楼梯窄窗井",0x415763,a,b,.38,h,.42,.53);
    for(let y=1.8;y<h;y+=3.2)e.box("楼梯平台窗槛",stone,a,b,y,y+.25,0,.52);
  }
  d.box("暗色檐底",0x6b706b,-.82,w+.82,h-.24,h,-.87,l+.87);
  d.box("浅石挑檐",0xd3cdbb,-.96,w+.96,h,h+.36,-1,l+1);
  d.box("退后的平屋面",0x9c9a8a,.55,w-.55,h+.30,h+.72,.78,l-.78);
}
function hall(d,w,l) {
  const h=12.1;
  d.box("报告厅红砖墙",brick,0,w,.36,h,0,l);
  for(const back of [false,true]) {
    const e=d.local((x,y,z)=>[x,y,back?l-z:z]), panels=Math.max(1,Math.round(w/26));
    e.box("石台基层",baseStone,0,w,.30,1.41,-.26,.22);
    e.box("台基一道水平压边",stone,0,w,1.13,1.42,-.41,.25);
    for(let i=0;i<panels;i++) {
      const start=i*w/panels,end=(i+1)*w/panels,pad=Math.min(2.8,(end-start)*.09);
      const n=8,pitch=(end-start-2*pad)/n;
      for(let col=0;col<n;col++){
        const x=start+pad+col*pitch,X=x+pitch*.78;
        for(let row=0;row<4;row++){
          const y=4.1+1.47*row;
          e.box("高窗窗洞暗口",0x665849,x,X,y,y+.81,-.07,.09);
          // Broad stone faces and sloping undersides, as on the photographed hall.
          e.quad("浅色遮阳板迎光面",0xe1d1ae,[x,y+.29,-.69],[X,y+.29,-.69],[X,y+.79,-.57],[x,y+.79,-.57]);
          e.quad("遮阳板挑出底面",0xa69576,[x,y+.23,-.06],[X,y+.23,-.06],[X,y+.29,-.69],[x,y+.29,-.69]);
          e.quad("遮阳板上口",0xe8dabb,[x,y+.79,-.57],[X,y+.79,-.57],[X,y+.81,-.04],[x,y+.81,-.04]);
          for(const u of [x,X]) e.quad("遮阳片端头",0xb4a98c,[u,y+.23,-.06],[u,y+.29,-.69],[u,y+.79,-.57],[u,y+.81,-.04]);
        }
      }
    }
    for(let j=0;j<=panels;j++){
      const u=Math.max(.65,Math.min(w-.65,j*w/panels));
      e.box("端部石壁柱",baseStone,u-.64,u+.64,.32,h+.34,-.95,.74);
      e.box("端壁石柱冠",stone,u-.81,u+.81,h-.38,h+.40,-1.1,.91);
    }
  }
  d.box("报告厅石出檐",stone,-1.04,w+1.04,h,h+.65,-1.06,l+1.06);
  d.box("报告厅退台屋脊",0x958b7b,1.25,w-1.25,h+.41,h+1.04,1.1,l-1.1);
}
function arcade(d,w,l) {
  const r=Math.min(w*.37,3.45), spring=3.0, head=spring+r+1.03, mid=w/2;
  for(const z of [0,l-.65]) {
    const arch=d.local((x,y,v)=>[x,y,z+v]);
    arch.box("砖拱侧墩",brick,0,mid-r,.35,head,0,.65);
    arch.box("砖拱侧墩",brick,mid+r,w,.35,head,0,.65);
    for(const x of [mid-r,mid+r]){
      arch.box("石砌拱脚",0xb9ab90,x-.23,x+.23,.34,spring,-.18,.51);
      arch.box("起拱石压顶",0xd0bfa1,x-.36,x+.36,spring-.23,spring+.06,-.28,.60);
    }
    for(let i=0;i<18;i++) {
      const a=i*Math.PI/18,b=(i+1)*Math.PI/18;
      const p=(t,r,depth)=>[mid+r*Math.cos(t),spring+r*Math.sin(t),depth];
      const x=p(a,r,0),X=p(b,r,0);
      arch.quad("拱上砌体",brick,x,X,[X[0],head,0],[x[0],head,0]);
      arch.quad("拱腹",0x9a7e68,x,X,p(b,r,.65),p(a,r,.65));
      arch.quad("放射形拱券",i%3?0xc8ae90:0xbca087,p(a,r,-.08),p(b,r,-.08),p(b,r+.36,-.08),p(a,r+.36,-.08));
    }
  }
  for(const x of [0,w-.54])d.box("拱廊侧墙",brick,x,x+.54,.34,head,0,l);
  d.box("拱廊挑檐",stone,-.32,w+.32,head,head+.34,-.38,l+.38);
  d.paved("拱下与门前石地",0xc8bcab,[[mid-r-.70,-3.4],[mid+r+.7,-3.4],[mid+r+.7,l+3.4],[mid-r-.70,l+3.4]],.34);
}
function link(d,w,l) {
  const span=w>=l?w:l,depth=Math.min(w,l);
  const e=w>=l?d:d.local((u,y,v)=>[v,y,u]);
  e.box("连廊架空板",baseStone,0,span,3.35,3.70,0,depth);
  e.box("低屋盖",stone,-.12,span+.12,6.58,6.86,-.23,depth+.23);
  for(const v of [0,depth-.19]) {
    e.box("连廊矮栏",0xa98b77,0,span,3.67,4.45,v,v+.19);
    for(let i=0,n=Math.max(1,Math.round(span/4.6));i<=n;i++) {
      const u=Math.min(span-.31,i*span/n);
      e.box("连廊柱",baseStone,u,u+.31,.36,6.6,v,v+.25);
    }
  }
}
export const northHallNote=f=>plans[f.id]?.note;
export function buildNorthHall(f,group,context,world) {
  const spec=plans[f.id];if(!spec)return false;
  const point=([u,v],drop)=>world([spec.origin[0]+u*reg,spec.origin[1]-(v+drop)*reg]);
  function axes(a,b,c,drop) {
    const base=point(a,drop), u=point(b,drop).sub(base), v=point(c,drop).sub(base);
    const w=u.length(),l=v.length();u.divideScalar(w);v.divideScalar(l);
    return {w,l,frame:(x,y,z)=>base.clone().addScaledVector(u,x).addScaledVector(v,z).setY(y)};
  }
  for(const [name,a,b,c,drop,n,type] of spec.wings) {
    const {w,l,frame}=axes(a,b,c,drop), d=new MeshDraft(frame);
    if(type==="class")classroom(d,w,l,n);
    else if(type==="hall")hall(d,w,l);
    // The arch faces the courtyard and street, not into the wings it joins.
    else if(type==="arch")arcade(d.local((u,y,v)=>[v,y,u]),l,w);
    else link(d,w,l);
    const first=group.children.length; d.finish(group,context,f);
    for(const obj of group.children.slice(first))obj.name=f.name+" · "+name;
  }
  // Keep the planting within the actual space between these wings, not the hotspot box.
  const {w,l,frame}=axes(...spec.court);
  plantWestCourt(context,f,frame,w,l);
  group.userData.architecture=spec.note;
  group.userData.heightBasis="illustrated ground contacts; storeys and photograph proportions";
  group.userData.reference=f.photo;
  return true;
}
