// Non-building IMAP records with independent, recognizable structures. Crop
// coordinates (pixels) are from the 400 px university plate square for each
// entity. Eave pixels and image displacement to the plinth are kept separate.
import * as T from "three";
import { MeshDraft, measuredFrame } from "./mesh-draft.js";
import { buildSouthLowRoof } from "./guantong.js";

const imap="https://map.zju.edu.cn/index";
const sources = {
  744: "https://zulg.zju.edu.cn/info/1036/86277.htm",
  1135: "https://www.zju.edu.cn/2016/0627/c33493a1513551/page.htm",
  1292: "https://zulg.zju.edu.cn/info/1020/1248.htm",
  70000081: "https://www.zju.edu.cn/2021/0611/c59193a2386339/pagem.htm",
};
const notes = {
  70000082: "观通楼南侧临河有一栋浅顶低楼。校图将这一地点单独登记为“待定”。屋面外缘和局部高差取自航片，墙高、门窗进深按校图估算，正式名称与用途待核。",
  744: "机器人与智能装备展厅在风雨操场北侧。独立馆体的长向、双坡金属屋面、近侧两处小雨棚依据校图和校方地点照片。",
  961: "校图东二门车道南侧可见三处浅色小亭和铺地，临树带另有灰色屋面。模型保留车道开口，高度按图估算。",
  1135: "南一门的五个拱洞可以透视。总长约88米、高14.6米按校方公示，红白相间的墙面、柱身与檐线参考校图和校门照片。",
  1263: "东三门中央分隔带上可辨一座深色平顶小亭。亭体按校图定位，周围建筑和跨街连廊仍属原有教学楼。",
  1292: "校图原始记录为2001年建、单层、建筑面积25平方米。2017年校方记载这里供校友休息。现有校图和俯视影像均被林地遮挡，保留地点标注，屋形与朝向待核。",
  70000081: "东七教学楼位于东六南侧。主翼、短翼、楼间低廊以及主翼两端深色小楼梯间按校图描绘。北侧长楼由相邻条目建模。",
};
export const supplementaryNote=f=>notes[f.id] || "";
export const supplementarySource=f=>sources[f.id] || (notes[f.id]?imap:"");
export const placeName=f=>f.id==="70000082" ? "观通楼南侧低楼" : f.name;
const frames={
  744:[955.846,113.399,92.988], 961:[907.3312,-78.1662,87.4776],
  1135:[-486.4464,-338.2886,100.0728],1263:[493.73,-635.535,30],
  70000081:[576.48395,-335.42895,122.1021],
};
function mapPoint(frame,world,[x,y],drop=0){
  return world([frame[0]+x*frame[2]/400,frame[1]-(y+drop)*frame[2]/400]);
}
function rectangle(map,axes,drop){
  const [a,b,c]=axes,grade=p=>map(p,drop);
  return {width:grade(a).distanceTo(grade(b)),depth:grade(a).distanceTo(grade(c)),
    frame:measuredFrame(grade,a,b,c)};
}
function boxRoof(d,name,w,l,h,color,drop=.25) {
  d.box(name,color,-.14,w+.14,h-drop,h,-.14,l+.14);
}
function elevations(d,name,w,l,h,floors,material,glass,doorEdge=0,doorStation=.5){
  for(let i=0;i<4;i++){
    const length=i%2?l:w;
    const coords=[
      (u,z)=>[u,z],(u,z)=>[w-z,u],(u,z)=>[w-u,l-z],(u,z)=>[z,l-u],
    ][i];
    const pt=(u,y,z=0)=>{const [x,v]=coords(u,z);return[x,y,v];};
    const pane=(label,col,a,b,y,Y,z=0)=>d.quad(name+" · "+label,col,pt(a,y,z),pt(b,y,z),pt(b,Y,z),pt(a,Y,z));
    const bays=Math.max(1,Math.round(length/(h<4?1.9:4.1))),pitch=length/bays;
    for(let b=0;b<bays;b++){
      const a=b*pitch,B=a+pitch,inset=pitch*.16,left=a+inset,right=B-inset;
      pane("窗间墙",material,a,left,.22,h);pane("窗间墙",material,right,B,.22,h);
      for(let row=0;row<floors;row++){
        const y=.22+(h-.22)*row/floors,Y=.22+(h-.22)*(row+1)/floors;
        const door=i===doorEdge && b===Math.floor(bays*doorStation) && row===0;
        const sill=y+(door?0:(Y-y)*.27),head=Y-.3,z=door?.48:.16;
        if(!door)pane("窗下墙",material,left,right,y,sill);
        pane("窗楣",material,left,right,head,Y);
        pane(door?"入口双扇门":"内侧窗玻璃",glass,left,right,sill,head,z);
        for(const station of [left,right])d.quad(name+" · 侧壁",0x8a8c88,pt(station,sill),pt(station,sill,z),pt(station,head,z),pt(station,head));
        d.quad(name+" · 窗台",0xb6b6ae,pt(left,sill),pt(right,sill),pt(right,sill,z),pt(left,sill,z));
        const m=(left+right)/2;pane("窗门竖梃",0x848e8c,m-.052,m+.052,sill,head,z-.025);
      }
    }
  }
}
function robotHall(map,group,ctx,f){
  const {width:w,depth:l,frame}=rectangle(map,[[38,187],[303,249],[87,105]],29);
  const d=new MeshDraft(frame),h=8.3,rise=1.46;
  for(const z of [0,l]){
    d.box("展厅灰色长墙",0x888b8c,0,w,.20,h,z-.13,z+.13);
    const n=19;
    for(let i=0;i<n;i++){
      const x=w*(i+.5)/n;
      d.box("分段墙板灰缝",0x797e81,x-.045,x+.045,.33,h-.05,z-.15,z+.15);
      if(i%2===0)d.box("展厅小高窗",0x49555c,x-.32,x+.32,h*.49,h*.49+.97,z-.16,z+.16);
    }
  }
  for(const x of [0,w]){
    d.box("山墙灰色墙板",0x83888a,x-.12,x+.12,.2,h,0,l);
    d.triangle("金属屋顶山墙",0xa2a5a3,frame(x,h,0),frame(x,h+rise,l/2),frame(x,h,l));
  }
  for(const [z,Z,lo,hi,col] of [[0,l/2,h,h+rise,0xd1d4cf],[l/2,l,h+rise,h,0xc3c8c7]]){
    d.quad("展厅双坡金属屋面",col,[-.18,lo,z],[w+.18,lo,z],[w+.18,hi,Z],[-.18,hi,Z]);
    for(let x=2.1;x<w;x+=2.1)d.quad("金属板立缝",0xb5babb,[x,lo+.055,z],[x+.065,lo+.055,z],[x+.065,hi+.055,Z],[x,hi+.055,Z]);
  }
  for(const x of [w*.145,w*.797]){
    d.box("长墙入口深框",0x465258,x-.92,x+.92,.20,2.7,-.2,-.14);
    d.box("入口玻璃分缝",0x92a09c,x-.065,x+.065,.24,2.65,-.225,-.19);
    d.quad("小门外挑雨棚",0xc4c9c8,[x-1.45,2.92,-.15],[x+1.45,2.92,-.15],[x+1.45,2.78,-1.4],[x-1.45,2.78,-1.4]);
  }d.finish(group,ctx,f);
}

function gate(map,group,ctx,f) {
  // The photo confirms substantial white pier returns and continuous cornices.
  // Anchor the surveyed 88 m span to the midline of the two end plinths.
  const A=map([46,153]),B=map([344,275]),mid=A.clone().lerp(B,.5);
  const u=B.clone().sub(A).normalize(),v=new T.Vector3(-u.z,0,u.x);
  const d=new MeshDraft((x,y,z)=>mid.clone().addScaledVector(u,x).addScaledVector(v,z).setY(y));
  const height=14.6,brick=0xaa7768,stone=0xd4d2c7;
  const edges=[-44,-28,-10,10,28,44];
  for(const [i,x] of edges.entries()){
    const w=i===0||i===5?1.2:1.55;
    const left=Math.max(-44,x-w),right=Math.min(44,x+w);
    d.box("白石柱基",0xb4b3aa,left-.24,right+.24,.05,.67,-2.62,2.62);
    d.box("拱脚与白石柱身",stone,left,right,.67,height-.85,-2.2,2.2);
    for(const z of [-2.25,2.25]){
      d.box("柱身叠置方柱",0xc8c9c3,left+.14,right-.14,.75,11.97,z-.21,z+.21);
      d.box("凸出柱头",0xe0ded2,left-.10,right+.10,11.9,12.37,z-.32,z+.32);
      if(i>0 && i<5){
        const outer=z<0?-.12:.12;
        for(const cx of [x-.77,x+.77]){
          d.box("多立克柱方基",0xc0c0b7,cx-.57,cx+.57,.61,1.03,z-.45,z+.45);
          d.rod("白色多立克柱身",0xd7d6cb,[cx,1.03,z+outer],[cx,11.68,z+outer],.44,12);
          d.rod("圆柱颈线",0xc5c5bb,[cx,11.68,z+outer],[cx,11.98,z+outer],.51,12);
          d.box("方形柱顶托板",0xdfded3,cx-.59,cx+.59,11.97,12.21,z-.55,z+.55);
        }
      }
    }
  }
  for(let j=0;j<5;j++){
    const left=edges[j]+(j===0?1.2:1.55),right=edges[j+1]-(j===4?1.2:1.55);
    const x=(left+right)*.5,r=(right-left)*.5,spring=j===2?5.1:4.85,rise=j===2?6.83:6.18;
    const arc=(t,b,z)=>[x+(r+b)*Math.cos(t),spring+(rise+b)*Math.sin(t),z];
    for(let k=0;k<22;k++){
      const a=Math.PI*k/22,b=Math.PI*(k+1)/22;
      for(const z of [-2.17,2.17]){
        const p=arc(a,.26,z),q=arc(b,.26,z);
        d.quad("红砖券上墙",brick,p,q,[q[0],height-.6,z],[p[0],height-.6,z]);
        d.quad("浅色券口石边",stone,arc(a,0,z),arc(b,0,z),q,p);
      }
      d.quad("拱洞连续内弧",0xc0beb4,arc(a,0,-2.17),arc(a,0,2.17),arc(b,0,2.17),arc(b,0,-2.17));
    }
  }
  d.box("连续额枋",0xc4c3b6,-44,44,height-.75,height-.30,-2.47,2.47);
  d.box("外挑薄压顶",0xd7d4c8,-44.2,44.2,height-.3,height,-2.73,2.73);
  d.box("暖石色檐面",0xcdbbac,-43.88,43.88,height,height+.025,-2.44,2.44);
  d.finish(group,ctx,f);
}

function eastSeven(map,group,ctx,f){
  // Only the lower, south-facing wing and its west annex are inside this
  // hotspot. The long clerestory across the paved court belongs to the neighbour.
  const parts=[
    ["东七教学长翼",[[138,169],[331,246],[154,144]],26,10.1,3],
    ["东七西侧短翼",[[40,187],[87,207],[61,151]],13,4.8,1],
  ];
  for(const [name,axes,drop,h,rows] of parts){
    const {width:w,depth:l,frame}=rectangle(map,axes,drop),d=new MeshDraft(frame);
    elevations(d,name,w,l,h,rows,0xb3b2a9,0x606b73,0,.23);
    boxRoof(d,"米色平屋面",w,l,h,0xc9c6aa);
    for(const z of [0,l-.14])d.box("平顶边缘压条",0xaaa99d,0,w,h,h+.22,z,z+.14);
    if(rows===3)for(const x of [0,w-4.5]){
      const left=x,right=x+4.5,z=l*.2,Z=l*.9;
      d.box("屋面梯间灰墙",0x8d8a82,left,right,h,h+2.05,z,Z);
      d.box("楼梯间高窗",0x435b68,left+.18,right-.18,h+.48,h+1.8,z-.04,z);
      d.box("楼梯间灰蓝顶盖",0x506574,left-.08,right+.08,h+2.05,h+2.26,z-.08,Z+.08);
    }
    d.finish(group,ctx,f);
  }
  const {width:w,depth:l,frame}=rectangle(map,[[75,226],[88,232],[157,138]],9);
  const d=new MeshDraft(frame),h=3.55;
  boxRoof(d,"穿过短翼间隙的连廊顶盖",w,l,h,0xa6aab3);
  for(const x of [.18,w-.18])for(let i=0;i<=4;i++){
    const z=.22+(l-.44)*i/4;
    d.box("连廊浅色柱",0xaaa9a1,x-.12,x+.12,.2,h,z-.13,z+.13);
  }
  d.finish(group,ctx,f);
}
function huts(map,group,ctx,f){
  const mainGate=f.id==="961";
  const footprints=mainGate?[
    ["路侧灰顶小亭",[[255,138],[281,148],[262,127]],8,2.85],
    ["车道浅色小亭一",[[117,168],[128,173],[120,160]],5,2.4],
    ["车道浅色小亭二",[[129,151],[140,156],[132,143]],5,2.4],
    ["车道浅色小亭三",[[140,136],[151,141],[143,128]],5,2.4],
  ]:[["东三门分隔带小亭",[[173,142],[228,164],[180,128]],18,2.8]];
  for(const [name,axes,drop,h] of footprints){
    const {width:w,depth:l,frame}=rectangle(map,axes,drop),d=new MeshDraft(frame);
    elevations(d,name,w,l,h,1,mainGate?0xc1c4bf:0x666669,mainGate?0x7f989f:0x485666,2);
    boxRoof(d,name+"平顶",w,l,h+.12,mainGate?0xb5b9b8:0x676967);
    d.finish(group,ctx,f);
  }
}
export function buildSupplementaryPlace(f,context,world){
  const frame=frames[f.id];
  if(!frame && f.id!=="70000082")return false;
  const group=new T.Group();
  group.name=placeName(f)+" #"+f.id;
  group.userData={id:f.id,name:f.name,kind:f.kind,upperLayer:true,
    source:supplementarySource(f),modelNote:notes[f.id],mapSource:imap};
  const map=(p,drop=0)=>mapPoint(frame,world,p,drop);
  if(f.id==="70000082")buildSouthLowRoof(f,group,context);
  else if(f.id==="1135")gate(map,group,context,f);
  else if(f.id==="744")robotHall(map,group,context,f);
  else if(f.id==="70000081")eastSeven(map,group,context,f);
  else huts(map,group,context,f);
  context.root.add(group);
  context.detailBounds.set(f.id,new T.Box3().setFromObject(group));
  return group;
}
