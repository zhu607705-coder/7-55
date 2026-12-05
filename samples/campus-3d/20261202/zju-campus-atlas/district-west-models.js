import { BuildingGlass, lobbyBay } from "./ground-floor-glazing.js";
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import windows from "./details/zijingang-windows.json";
import { westPlates } from "./district-west-survey.js";
import { chengyueApproach } from "./chengyue-approach.js";
import { chengyueWall } from "./chengyue-frontages.js";
import { refineWestSpecial } from "./district-west-special.js";

const palettes = {
  yuhu: [0x9b6552,0x52606b,0x495260,3.65],
  tower: [0xac7667,0x514e5b,0xc7aaa0,3.25],
  yellow: [0xd7b869,0x49586a,0xd9dbe0,3.8],
  museum: [0xc1b9b9,0x7b8a90,0xc6c7ca,5.2],
  meeting: [0xa76855,0x656767,0xc8ae95,5.8],
  vertical: [0xa97563,0x48545d,0xb19990,3.35],
  heton: [0xa27e78,0x59616a,0x525c67,4.0],
  archedLink: [0xad887d,0x627078,0xc7b5ab,4.5],
  labLink: [0xa8867f,0x655f5d,0xd3bcb3,4.3],
  chengyue: [0xa77564,0x585b5f,0x99999a,3.8],
  copper: [0xa16953,0x5a5552,0xc7ada9,4.0],
  gallery: [0x95795f,0x53636b,0x929594,4.1],
  yinquan: [0x9b7868,0x575862,0x484c5a,3.9],
  weixue: [0xb16759,0x657079,0xa7a7a9,3.8],
  canteen: [0x986e62,0x505b61,0x919094,5.2],
  innovation: [0xaaa7a0,0x586169,0x999a98,4.6],
  bridge: [0xa9a7a2,0x72818a,0xb2b6b5,3.3],
};
const ringsOf = (text) => text.split(" / ").map((ring) =>
  ring.split(" ").map((point) => point.split(",").map(Number)));
const at = (p,h) => [p.x,h,p.y];
const tone = (color,factor) => new T.Color(color).multiplyScalar(factor).getHex();
const normal = (a,b) => new T.Vector2(a.y-b.y,b.x-a.x).normalize();
const clamp = T.MathUtils.clamp;

function mapFrame(f, world) {
  const box = new T.Box2().setFromPoints(f.polys[0][0].map(p=>new T.Vector2(...p)));
  const center = box.getCenter(new T.Vector2()), size=box.getSize(new T.Vector2());
  const unit=Math.max(size.x,size.y)*1.12/100;
  return {unit, point:([u,v],drop=0)=>{
    const v3=world([center.x+(u-50)*unit,center.y-(v+drop-50)*unit]);
    return new T.Vector2(v3.x,v3.z);
  }};
}

// Move a wall loop into the deck, or out into the deck around a courtyard.
// Limit the miter at the short, bevelled corners of the towers.
function offset(loop, distance, hole=false) {
  const sign = (T.ShapeUtils.area(loop)>0 ? 1 : -1)*(hole?-1:1);
  return loop.map((p,i)=>{
    const prev=loop[(i+loop.length-1)%loop.length], next=loop[(i+1)%loop.length];
    const a=normal(prev,p), b=normal(p,next);
    const reach=Math.min(distance/Math.max(.12,1+a.dot(b)),p.distanceTo(prev)*.27,p.distanceTo(next)*.27);
    return p.clone().addScaledVector(a.add(b),reach*sign);
  });
}

function roof(draft, part) {
  const {name,loops,h,form,palette}=part, color=palette[2];
  const faces=[];
  const add=(a,b,c,tint)=>{
    draft.triangle(name+" · 屋面",tint,new T.Vector3(...a), new T.Vector3(...b),new T.Vector3(...c));
    faces.push([a,b,c]);
  };
  const edge=(a,b,c,e,tint)=>{add(a,b,c,tint);add(a,c,e,tint);};
  if (form==="pyramid") {
    const foot=loops[0],c=foot.reduce((a,p)=>a.add(p),new T.Vector2()).multiplyScalar(1/foot.length);
    for(let i=0;i<foot.length;i++) add(at(foot[i],h),at(foot[(i+1)%foot.length],h),at(c,h+2.6),tone(color,.86+.06*i));
    return faces;
  }
  if(form==="pergola"){
    const q=loops[0],width=q[0].distanceTo(q[1]),length=q[1].distanceTo(q[2]);
    const xlong=width>length,n=Math.max(3,Math.round(Math.max(width,length)/.73));
    const p=(s,t)=>q[0].clone().lerp(q[1],s).lerp(q[3].clone().lerp(q[2],s),t);
    const beam=(S,E,L,R)=>{
      const strip=[p(S,L),p(E,L),p(E,R),p(S,R)];
      const light=0xa4a4a2;
      edge(...strip.map(v=>at(v,h)),light);
      for(let i=0;i<4;i++){const j=(i+1)%4;
        draft.quad(name+" · 栅架肋侧",0x737878,at(strip[i],h-.22),at(strip[j],h-.22),at(strip[j],h),at(strip[i],h));}
    };
    for(let i=0;i<n;i++){
      if(xlong)beam(i/n,(i+.46)/n,0,1);else beam(0,1,i/n,(i+.46)/n);
    }
    if(xlong){beam(0,1,0,.034);beam(0,1,.966,1);}else{beam(0,.034,0,1);beam(.966,1,0,1);}
    return faces;
  }
  const hip=form==="hip", rise=hip?1.1:0;
  const top=loops.map((loop,i)=>hip?offset(loop,2.1,i>0):loop);
  for (const [i,loop] of loops.entries()){
    for(let j=0;j<loop.length;j++){
      const k=(j+1)%loop.length, a=loop[j], b=loop[k];
      if(hip) edge(at(a,h),at(b,h),at(top[i][k],h+rise),at(top[i][j],h+rise),tone(color,.8+.14*Math.abs(normal(a,b).x)));
      if(form==="parapet") {
        const v=normal(a,b).multiplyScalar((T.ShapeUtils.area(loop)>0?1:-1)*.22);
        const A=a.clone().add(v), B=b.clone().add(v);
        draft.quad(name+" · 女儿墙外侧",tone(color,.74),at(a,h),at(b,h),at(b,h+.52),at(a,h+.52));
        draft.quad(name+" · 女儿墙内侧",tone(color,.85),at(A,h),at(B,h),at(B,h+.52),at(A,h+.52));
        draft.quad(name+" · 女儿墙压顶",color,at(a,h+.52),at(b,h+.52),at(B,h+.52),at(A,h+.52));
      }
    }
  }
  const flat=top.flat();
  for (const [a,b,c] of T.ShapeUtils.triangulateShape(top[0],top.slice(1))) add(at(flat[a],h+rise),at(flat[b],h+rise),at(flat[c],h+rise),color);
  return faces;
}

function westElevation(d,part,edge,side,length,panel,p,doorBay) {
  const {style,h,rows,name,palette}=part;
  const vertical=style==="vertical" || style==="chengyue" || style==="tower";
  const yuhu=style==="yuhu", balcony=style==="yinquan" || style==="yellow";
  if(!vertical && !yuhu && !balcony && style!=="innovation" && style!=="weixue")return;
  const count=Math.max(1,Math.round(length/palette[3])),pitch=length/count;
  if(pitch<1.3)return;
  const foot=.28, floor=(h-foot)/rows;
  const wingEnd=length<13;
  // Distinct treatment on the party-wall ends, inner balcony galleries and outer facades.
  if(style==="yellow" && wingEnd){
    if(doorBay<0)panel("饱和黄色端墙",0xd1ae62,0,length,.42,h,-.08);
    return;
  }
  if(style==="vertical"){
    // The image has a continuous dark channel between the red masonry blades.
    for(let j=0;j<count;j++){
      const start=j*pitch,left=start+pitch*.16,right=start+pitch*.83;
      const y=doorBay===j?foot+floor:foot+1;
      panel("两塔通高深色竖槽",0x4d5056,left,right,y,h-1.55,-.025);
      panel("深槽窗竖梃",0x726766,(left+right)/2-.065,(left+right)/2+.065,y,h-1.55,-.05);
      for(const x of [left,right])
        d.quad(name+" · 竖槽砖肋侧面",0x905e4d,p(x,y,-.56),p(x,y,-.04),p(x,h-1.55,-.04),p(x,h-1.55,-.56));
      panel("竖肋压面",0xb07962,left-.17,left+.08,y,h-1.55,-.57);
    }
    panel("两塔深色冠底窗带",0x55555b,0,length,h-1.5,h-.52,-.03);
    return;
  }
  if(style==="tower" && wingEnd && doorBay<0){
    panel("塔端整片粉砖墙",0xad786a,0,length,.42,h,-.045);
    for(let j=1;j<rows;j++)panel("塔端细横带",0xd1bcb0,0,length,j*floor,j*floor+.13,-.06);
    return;
  }
  if(style==="chengyue" && !wingEnd) {
    for(let j=0;j<count;j++){
      if(j%3!==1)continue;
      const x=j*pitch,left=x+.03,right=x+pitch*.26;
      panel("间列通高砖墙脊",0xb78a75,left,right,.45,h-.35,-.32);
      d.quad(name+" · 竖脊阴侧",0x926b5e,p(right,.45,-.32),p(right,.45),p(right,h-.35),p(right,h-.35,-.32));
    }
    panel("灰白檐下腰线",0xc9c3b8,0,length,h-.34,h-.1,-.18);
  }
  if(yuhu && side===0 && !wingEnd) {
    const trim=0xb58973;
    for(let j=0;j<count;j++){
      const x=(j+.5)*pitch,r=Math.min(pitch*.33,1.17), spring=Math.min(floor*.65,2);
      for(let k=0;k<6;k++){
        const a=Math.PI*k/6,b=Math.PI*(k+1)/6;
        const pt=(t,R)=>p(x+Math.cos(t)*R,spring+Math.sin(t)*R*.55,-.09);
        d.quad(name+" · 首层砖弧窗楣",trim,pt(a,r),pt(b,r),pt(b,r+.13),pt(a,r+.13));
      }
    }
  }
  if(balcony && length>11 && edge%2===0) {
    for(let r=1;r<rows;r++){
      const y=foot+r*floor;
      d.quad(name+" · 廊外板出挑",0xaba29c,p(0,y),p(length,y),p(length,y,-.42),p(0,y,-.42));
      panel("外廊板封边",style==="yellow"?0xddc07c:0x898486,0,length,y-.16,y,-.42);
    }
  }
  if(style==="weixue" && !wingEnd){
    for(let r=1;r<rows;r++)panel("公寓连贯红色阳台边",0xb46553,0,length,foot+r*floor,foot+r*floor+.32,-.14);
  }
  if(style==="innovation" && !wingEnd){
    for(let j=1;j<count;j++){
      const x=j*pitch;
      d.quad(name+" · 竖格窗侧壁",0x93928d,p(x,.45),p(x,.45,-.32),p(x,h-.35,-.32),p(x,h-.35));
      panel("窗墙浅色竖框",0xbbb7b0,x-.12,x+.12,.45,h-.35,-.33);
    }
  }
}

// Re-register the previous image-measured bay intervals to the closest parallel
// edge of the new wing. An old hotspot boundary is never used as a wall.
function registerBays(parts,source,world){
  let count=0;
  for(const survey of source||[]){
    const ab=[survey.a,survey.b].map(p=>{const v=world(p);return new T.Vector2(v.x,v.z);});
    const [start,end]=ab, axis=end.clone().sub(start).normalize(),middle=start.clone().lerp(end,.5);
    let best=null;
    for(const part of parts){
      const loop=part.loops[0];
      for(let i=0;i<loop.length;i++){
        const a=loop[i],b=loop[(i+1)%loop.length],len=a.distanceTo(b),u=b.clone().sub(a).normalize();
        const dot=Math.abs(u.dot(axis));if(dot<.895||len<4)continue;
        const station=p=>p.clone().sub(a).dot(u);
        const dist=a.clone().addScaledVector(u,clamp(station(middle),0,len)).distanceTo(middle);
        if(dist>9)continue;
        const cuts=survey.openings.map(pair=>pair.map(v=>station(start.clone().lerp(end,v))).sort((l,r)=>l-r))
          .filter(([l,r])=>l>.06&&r<len-.06&&r-l>.18).sort((p,q)=>p[0]-q[0]);
        if(!cuts.length)continue;
        const score=dist+(1-dot)*18+(1-cuts.length/survey.openings.length)*12;
        if(!best||score<best.score)best={part,i,cuts,score};
      }
    }
    if(best){best.part.measures.set(best.i,{cuts:best.cuts,wall:survey.wall,glass:survey.glass});count++;}
  }
  return count;
}
function bayIntervals(len,spacing,measure){
  if(!measure)return null;
  const runs=(lo,hi)=>{
    const n=Math.floor((hi-lo)/spacing);
    return Array.from({length:n},(_,i)=>[lo+(i+.2)*(hi-lo)/n,lo+(i+.8)*(hi-lo)/n]);
  };
  const cuts=[...runs(0,measure.cuts[0][0]-.5),...measure.cuts,...runs(measure.cuts.at(-1)[1]+.5,len)];
  return cuts.map(([l,r],i)=>[i?(l+cuts[i-1][1])*.5:0,i+1<cuts.length?(r+cuts[i+1][0])*.5:len,l,r]);
}

function walls(d, part, entry, id, glass) {
  const {name,loops,h,rows,style,palette}=part;
  const balcony=style==="yinquan" || style==="weixue" || style==="yellow";
  const courtDorm=["1149","1227","1218"].includes(id);
  const floor0=style==="bridge"?Math.max(.28,h-3.0):.28;
  const floorHeight=(h-floor0)/rows;
  for(const [index,loop] of loops.entries()){
    for(const [i,a] of loop.entries()){
      const b=loop[(i+1)%loop.length], len=a.distanceTo(b), u=b.clone().sub(a).normalize();
      const inward=normal(a,b).multiplyScalar((T.ShapeUtils.area(loop)>0?1:-1)*(index?-1:1));
      const p=(x,y,v=0)=>[a.x+x*u.x+v*inward.x,y,a.y+x*u.y+v*inward.y];
      const panel=(label,color,x,X,y,Y,v=0)=>d.quad(name+" · "+label,color,p(x,y,v),p(X,y,v),p(X,Y,v),p(x,Y,v));
      const measure=index===0?part.measures.get(i):null;
      const shade=tone(measure?.wall??palette[0],.88+.09*inward.x-.055*inward.y);
      const n=Math.max(1,Math.round(len/palette[3])), pitch=len/n;
      const midX=entry?.part===part && entry.loop===index && entry.edge===i ? Math.min(n-1,Math.floor(entry.fraction*n)) : -1;
      if (id==="1217" || id==="1213") {
        const spans = id==="1213" ? bayIntervals(len,palette[3],measure) : null;
        const door = spans && midX>=0 ? spans.findIndex(([l,r])=>entry.fraction*len>=l && entry.fraction*len<=r) : midX;
        chengyueWall(d.local(p),part,id,len,n,door,spans,index>0,shade);
        continue;
      }
      if(style==="gallery"){
        // The strip roofs are attached to a recessed hall. The high open veranda
        // is supported by piers, so a second floor of opaque wall is unnecessary.
        const bottom=.24, roof=h-.22;
        for(let b=0;b<n;b++){
          const x=b*pitch,X=(b+1)*pitch;
          panel("活动廊方柱",shade,x,x+.34,bottom,roof);
          d.quad(name+" · 活动廊柱返边",tone(shade,.8),p(x+.34,bottom),p(x+.34,bottom,.41),p(x+.34,roof,.41),p(x+.34,roof));
          if(i===0 || i===2) panel("退后门厅窗",0x657072,x+.34,X,bottom,Math.min(roof-.15,3.0),1.35);
        }
        panel("栅架边梁",0x767677,0,len,roof-.21,roof);
        continue;
      }
      if(style==="archedLink" && len<14 && len>4) {
        const m=len/2,r=len*.34, spring=h*.39;
        for(let k=0;k<12;k++){
          const a=Math.PI*k/12,b=Math.PI*(k+1)/12;
          const x=m+r*Math.cos(a),X=m+r*Math.cos(b),y=spring+h*.34*Math.sin(a),Y=spring+h*.34*Math.sin(b);
          d.quad(name+" · 通廊砖拱",shade,p(x,y),p(X,Y),p(X,h),p(x,h));
          d.quad(name+" · 拱内券面",tone(shade,.72),p(x,y),p(X,Y),p(X,Y,.6),p(x,y,.6));
        }
        panel("通廊拱脚",shade,0,m-r,floor0,h);
        panel("通廊拱脚",shade,m+r,len,floor0,h);
        continue;
      }
      const continuous=["gallery","innovation","vertical","yellow","weixue","meeting","museum"].includes(style);
      if(pitch<1.1 || (style==="museum"&&i%2===0&&midX<0)){
        panel("实墙",shade,0,len,floor0,h);
        continue;
      }
      const spans=bayIntervals(len,palette[3],measure);
      const count=spans?.length??n;
      const doorBay=spans&&midX>=0?spans.findIndex(([a,b])=>entry.fraction*len>=a&&entry.fraction*len<=b):midX;
      const laboratoryWing=style==="heton" || style==="labLink";
      westElevation(d,part,i,index,len,panel,p,midX);
      if(courtDorm) {
        // In the campus photos the pale slab edges turn the corners, including the blind gables.
        for(let r=1;r<=rows;r++) {
          const y=floor0+r*floorHeight;
          panel("白色楼板封边",0xd1c5b3,0,len,y-.15,y,-.11);
        }
      }
      if(laboratoryWing && len>10){
        panel("首层勒脚",0x827b71,0,len,floor0,floor0+.37,-.09);
        const level=floor0+floorHeight;
        d.quad(name+" · 首层砖带压顶",0xb29a88,p(0,level),p(len,level),p(len,level,-.23),p(0,level,-.23));
        panel("首层砖带端面",0x927b70,0,len,level-.16,level,-.23);
      }
      for(let j=0;j<count;j++){
        const margin=continuous?.095:.20;
        const [x,X,left,right]=spans?.[j]??[j*pitch,(j+1)*pitch,(j+margin)*pitch,(j+1-margin)*pitch];
        const pierColor=style==="chengyue" && j%3===0 ? tone(shade,1.14) : shade;
        panel("贯通窗间柱",pierColor,x,left,floor0,h);
        panel("贯通窗间柱",pierColor,right,X,floor0,h);
        const loggia=courtDorm && style==="yuhu" && len>14 && j!==doorBay;
        const inset=loggia?1.02:balcony?.67:style==="vertical"?.45:.24;
        for(let r=0;r<rows;r++){
          const lo=floor0+r*floorHeight, hi=lo+floorHeight,door=r===0&&j===doorBay;
          const sill=door?lo:lo+floorHeight*(loggia?.035:balcony?.12:continuous?.18:.31),head=hi-Math.min(loggia?.20:.45,floorHeight*.14);
          const depth=door?.82:inset;
          if(!door)panel("窗下墙",shade,left,right,lo,sill);
          panel("窗过梁",style==="weixue"?0xa35c51:shade,left,right,head,hi);
          if(door && right-left>1.65 && head-sill>2.0) {
            lobbyBay(d,glass,p,left,right,sill,head,depth);
            const m=(left+right)/2;
            for(const x of [m-.13,m+.13])d.rod("门厅成对竖拉手",0xb7b5a2,p(x,sill+.8,depth-.13),p(x,sill+1.38,depth-.13),.035);
          } else if(laboratoryWing && !door && r===0 && right-left>1.45) {
            const rear=1.55, room=d.local(p), mid=(left+right)/2;
            panel("走廊后壁",0x90948c,left,right,sill,head,rear);
            room.box("窗内台板",0xa7a293,left,right,sill,sill+.065,depth,rear);
            room.box("窗上内衬",0xa7a798,left,right,head-.08,head,depth,rear);
            for(const v of [left,right-.1])room.box("内窗侧衬",0x86897e,v,v+.1,sill,head,depth,rear);
            room.box("内廊侧隔",0x7f8883,mid+.17,mid+.28,sill+.065,head-.08,rear-.55,rear-.02);
            glass.pane("和同苑首层浅灰玻璃",0x849fa3,.30,[p(left,sill,depth),p(right,sill,depth),p(right,head,depth),p(left,head,depth)]);
          } else panel(door?"退入式入口玻璃门":"内侧窗扇",door?0x3d5155:(measure?.glass??palette[1]),left,right,sill,head,depth);
          for(const side of [left,right])d.quad(name+" · 窗洞返边",tone(shade,.75),p(side,sill),p(side,sill,depth),p(side,head,depth),p(side,head));
          d.quad(name+" · 内收窗台",tone(shade,1.16),p(left,sill),p(right,sill),p(right,sill,depth),p(left,sill,depth));
          if(door || balcony || style==="chengyue"){
            const mid=(left+right)/2;
            panel("窗门中梃",0x838784,mid-.045,mid+.045,sill,head,depth-.035);
          }
          if(loggia){
            const room=d.local(p);
            room.box("内廊顶板阴面",0x6b6156,left,right,head-.08,head,0,depth);
            if(r>0){
              room.box("阳台实心下槛",0xa47c63,left,right,lo+.11,lo+.39,-.025,.18);
              panel("金属阳台护栏上沿",0x625d55,left,right,lo+.94,lo+1.01,-.05);
              for(let x=left+.12;x<right;x+=.31)panel("阳台栏杆",0x726b60,x,x+.035,lo+.38,lo+.94,-.028);
            }
          }
          if(laboratoryWing && !door && right-left>1.35){
            const mid=(left+right)/2, board=d.local(p);
            board.box("双扇窗中挺",0x686e70,mid-.046,mid+.046,sill,head,depth-.11,depth+.01);
            const upper=head-.43;
            board.box("高窗上亮分格",0x777d7d,left,right,upper-.03,upper+.04,depth-.1,depth);
            if(r<2){
              board.box("窗台挑出砖墙",0x988e83,left-.10,right+.10,sill-.095,sill,-.22,.02);
              if(j%2===0)board.box("成对窗间砖肋",tone(shade,.93),x+.045,x+.28,lo+.12,hi,-.19,.02);
            }
          }
          if(balcony && r>0){
            panel("外廊栏板",style==="weixue"?0xab6257:tone(shade,1.1),left,right,lo+.1,Math.min(head,lo+.76),-.035);
            panel("外廊扶手",0x54595c,left,right,lo+.89,lo+.98,-.035);
          }
        }
      }
    }
  }
}

const cross2=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
// Clip a measured roof fitting to one actual roof facet, interpolating that
// facet's elevation. This excludes open courts, stepped edges and adjoining wings.
function fitted(d,label,color,polygon,faces,rise,side=true){
  for(const tri of faces){
    const area=cross2(...tri); if(Math.abs(area)<1e-8)continue;
    let vertices=polygon.map(p=>at(p,0));
    for(let i=0;i<3 && vertices.length;i++){
      const a=tri[i],b=tri[(i+1)%3], next=[];
      for(let j=0;j<vertices.length;j++){
        const p=vertices[j],q=vertices[(j+1)%vertices.length];
        const A=cross2(a,b,p)/area,B=cross2(a,b,q)/area;
        if(A>=-1e-8)next.push(p);
        if((A<0)!==(B<0)) {const t=A/(A-B);next.push([p[0]+t*(q[0]-p[0]),0,p[2]+t*(q[2]-p[2])]);}
      }
      vertices=next;
    }
    if(vertices.length<3)continue;
    const height=(p)=>(cross2(tri[1],tri[2],p)*tri[0][1]+cross2(tri[2],tri[0],p)*tri[1][1]+cross2(tri[0],tri[1],p)*tri[2][1])/area;
    const base=vertices.map(p=>new T.Vector3(p[0],height(p),p[2]));
    const top=base.map(p=>p.clone().setY(p.y+rise));
    for(let k=1;k+1<top.length;k++)d.triangle(label,color,top[0],top[k],top[k+1]);
    if(side)for(let k=0;k<top.length;k++){
      const j=(k+1)%top.length;
      d.triangle(label+" · 侧壁",tone(color,.74),top[k],top[j],base[j]);
      d.triangle(label+" · 侧壁",tone(color,.74),top[k],base[j],base[k]);
    }
  }
}
function fixture(d,part,label,kind,poly){
  const faces=part.faces;
  const bilerp=(s,t)=>poly[0].clone().lerp(poly[1],s).lerp(poly[3].clone().lerp(poly[2],s),t);
  const patch=(a,b,c,e)=>[bilerp(a,c),bilerp(b,c),bilerp(b,e),bilerp(a,e)];
  if(["panels","lantern","seams","dormers"].includes(kind)){
    const length=poly[0].distanceTo(poly[1]),n=Math.max(1,Math.round(length/(kind==="seams"?1.15:kind==="dormers"?6.2:4.0)));
    const rows=kind==="panels"&&poly[1].distanceTo(poly[2])>4.5?2:1;
    for(let i=0;i<n;i++)for(let j=0;j<rows;j++){
      const panel=patch((i+.045)/n,(i+(kind==="seams"?.18:kind==="dormers"?.68:.955))/n,(j+.035)/rows,(j+.965)/rows);
      const color=kind==="seams"?0xa5a5a4:kind==="lantern"?0xa9b8c0:kind==="dormers"?0x64626a:0xd2bfb3;
      fitted(d,label,color,panel,faces,kind==="seams"?.075:kind==="dormers"?.69:.28);
    }return;
  }
  if(kind==="rim"||kind==="tray"){
    const inside=offset(poly,kind==="rim"?1.6:.30,kind==="rim");
    if(kind==="tray")fitted(d,label,part.style==="yuhu"?0xc7c3b8:0xd0c0b0,poly,faces,.12);
    for(let i=0;i<poly.length;i++){const j=(i+1)%poly.length;
      fitted(d,label+" · 压边",0xc6c4bd,[poly[i],poly[j],inside[j],inside[i]],faces,kind==="rim"?.31:.48);
    }return;
  }
  fitted(d,label,kind==="house"?0xb1a49b:0x839663,poly,faces,kind==="house"?1.55:.24);
}
function conferenceGarden(d,part,map){
  const sample=(angle,radius)=>map.point([49.7+23.5*radius*Math.cos(angle),43.4+17.9*radius*Math.sin(angle)],part.drop);
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20,b=(i+1)*Math.PI/20;
    fitted(d,"环形屋顶草坪",0x74894d,[sample(a,0),sample(a,.64),sample(b,.64)],part.faces,.16);
    if(i%10>0) fitted(d,"分段环形种植带",0x799850,[sample(a,.77),sample(a,.98),sample(b,.98),sample(b,.77)],part.faces,.27);
  }
  for(const [i,raw] of ["11,50 18,42 22,51 20,54","36,24 41,17 49,20 44,22 42,28","78,33 88,36 84,42 79,42","50,65 64,62 66,64 61,71 49,68"].entries()){
    fitted(d,"角部植床 "+(i+1),0x938d71,ringsOf(raw)[0].map(p=>map.point(p,part.drop)),part.faces,.28);
  }
}

// Recover the original inferred door from the old ordinary batch before its shell is
// superseded. Only its nearest new exterior wall gets a door. Paths stay in their own layer.
function oldDoor(group,context){
  const glass=new T.Color(0x364d50), bounds=new T.Box3(), removed=new Set();
  group.updateWorldMatrix(true,true);
  for(const obj of [...group.children]){
    obj.traverse(mesh=>{
      if(!mesh.isMesh)return;
      removed.add(mesh);
      const attr=mesh.geometry.attributes,colors=attr.color;
      if(colors)for(let i=0;i<colors.count;i++){
        if(Math.abs(colors.getX(i)-glass.r)+Math.abs(colors.getY(i)-glass.g)+Math.abs(colors.getZ(i)-glass.b)<.000001)
          bounds.expandByPoint(mesh.localToWorld(new T.Vector3().fromBufferAttribute(attr.position,i)));
      }
      mesh.geometry.dispose();
      if(mesh.material.vertexColors) mesh.material.dispose();
    });
    obj.removeFromParent();
  }
  if(removed.size)context.pickables=context.pickables.filter(o=>!removed.has(o));
  return bounds.isEmpty()?null:bounds.getCenter(new T.Vector3());
}
function doorway(parts,target){
  let best=null, distance=Infinity;
  for(const part of parts){
    if(part.style==="bridge")continue;
    for(const [i,a] of part.loops[0].entries()){
      const b=part.loops[0][(i+1)%part.loops[0].length],u=b.clone().sub(a),length=u.length();
      if(length<3)continue;
      const t=clamp(target.clone().sub(a).dot(u)/(length*length),.09,.91);
      const v=a.clone().lerp(b,t), score=v.distanceTo(target);
      if(score<distance){best={part,loop:0,edge:i,fraction:t};distance=score;}
    }
  }
  return best;
}

export function refineWest(f,group,context,world){
  const raw=westPlates.wings[f.id];
  if(!raw)return refineWestSpecial(f,group,context,world);
  const map=mapFrame(f,world),old=oldDoor(group,context);
  const parts=raw.map(([name,text,drop,rows,form,style])=>{
    // In the administrative hall and international college the IMAP illustration
    // compresses the elevation. Retain the recorded storeys and surveyed wall feet.
    const drawn=drop*map.unit/Math.SQRT1_2;
    // The map draws tower crowns with much more vertical displacement than a residential
    // storey: on 1149 the old projection made a five-floor low wing over 22 m high.
    const courtHousing=["1149","1227","1218"].includes(f.id);
    const h=courtHousing ? rows*3.05 : (f.id==="1291"||f.id==="1205") && rows===f.floors ? rows*3.2 : drawn;
    return {name,drop,rows,form,style,h,measures:new Map(),palette:palettes[style],
      loops:ringsOf(text).map(r=>r.map(p=>map.point(p,drop)))};
  });
  const near=old||world(f.at),entry=doorway(parts,new T.Vector2(near.x,near.z));
  const d=new MeshDraft((x,y,z)=>new T.Vector3(x,y,z));
  const surveyed=registerBays(parts,windows[f.id],world);
  const glass=new BuildingGlass();
  for(const part of parts){walls(d,part,entry,f.id,glass);part.faces=roof(d,part);}
  const marks=westPlates.details[f.id]||[];
  for(const [index,label,kind,text] of marks){
    const part=parts[index];fixture(d,part,label,kind,ringsOf(text)[0].map(p=>map.point(p,part.drop)));
  }
  if(f.id==="1217" || f.id==="1213") chengyueApproach(d,f.id,world);
  if(f.id==="1256")conferenceGarden(d,parts[0],map);
  d.finish(group,context,f);
  glass.finish(group,context,f);
  group.userData.heightBasis=["1149","1227","1218"].includes(f.id) ? "校图楼翼，沿用模型层数；约 3.05 米住宅层高为街景比例估算，非测绘标高。" : (f.id==="1291" || f.id==="1205") ? "mapped storeys x 3.2 m; wing contacts from IMAP" : "IMAP illustrated eave-to-plinth displacements";
  group.userData.westSource="https://map.zju.edu.cn/index";
  group.userData.westWingNames=parts.map(p=>p.name);
  group.userData.westWingCount=parts.length;
  group.userData.westRoofMarks=marks.map(m=>m[1]);
  group.userData.entranceBasis="original approach projected to hand-traced exterior";
  delete group.userData.roofSurvey;
  delete group.userData.roofFeatures;
  delete group.userData.visibleFront;
  if(surveyed)group.userData.measuredFacadeCount=surveyed;
  else delete group.userData.measuredFacadeCount;
  delete group.userData.footprint;
  if(f.id==="1217") return "澄月学园 5 幢的砖墙上是成对的窄窗，石窗台伸出墙面。入口退入檐下，树列与停车位隔开楼前步道和车道。";
  if(f.id==="1213") return "澄月食堂的宽窗沿方院展开，门前有砖柱与遮雨挑檐。窗组与泊位按校图，进深为示意。";
  return parts.map(p=>p.name).concat(marks.map(m=>m[1]),f.id==="1256"?["分段环形屋顶种植带"]:[]).join("、")+"。";
}
