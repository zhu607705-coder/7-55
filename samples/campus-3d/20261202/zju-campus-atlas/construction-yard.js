// A temporary campus worksite on the strip of dry land between the road and the canal.
import * as T from "three";
import { buildExcavator } from "./site-excavator.js";
import { deliverySite, yardBounds } from "./delivery-crossing.js";
import { streetCasterLayer } from "./street-light.js";

const steel="#556970", concrete="#b6b4a4", wood="#bc9568", rust="#926c58";
const barrier="#668780", amber="#e6b766", red="#b95e49", white="#e7debf";

function groupAt(parent,name,x=0,y=0,z=0) {
  const g=new T.Group();
  g.name=name; g.position.set(x,y,z); parent.add(g);
  return g;
}

// An elongated ridge tapers at both ends. Every vertex stays inside the specified footprint,
// so the same loose aggregate can sit between the steel sides of a loaded tipper.
export function makeAggregate(kit) {
  const strips=[[-.5,.16,.10,-.03],[-.38,.44,.52,-.09],[-.19,.50,.93,-.04],
    [.02,.48,.81,.06],[.23,.46,1,.01],[.39,.39,.60,-.08],[.5,.12,.09,.03]];
  const points=[], colors=[];
  const rows=strips.map(([x,w,h,shift])=>[
    [x,0,-w],[x,h*.48,-w*.55],[x,h,shift],[x,h*.44,w*.55],[x,0,w],
  ]);
  const shades=["#b39672","#ac906d","#bfa17c","#b59974","#bca07c"];
  for(let i=1;i<rows.length;i++) for(let j=1;j<5;j++) {
    const a=rows[i-1][j-1], b=rows[i][j-1], c=rows[i][j], d=rows[i-1][j];
    for(const [face,vertices] of [[0,[a,d,b]],[1,[d,c,b]]]) {
      const s=new T.Color(shades[(i*3+j+face)%shades.length]);
      for(const v of vertices) {points.push(...v);colors.push(s.r,s.g,s.b);}
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const material=new T.MeshToonMaterial({vertexColors:true,side:T.DoubleSide,gradientMap:kit.material.gradientMap});
  return {
    place(parent,name,x,y,z,length,height,width,angle=0) {
      const m=new T.Mesh(geometry,material); m.name=name; m.position.set(x,y,z);
      m.scale.set(length,height,width);m.rotation.y=angle;parent.add(m);
    },
    dispose() {geometry.dispose();material.dispose();},
  };
}

function roadworksSign(kit,parent) {
  const sign=groupAt(parent,"便门前的挖土警示牌",3.53,.04,-4.95);
  sign.rotation.y=-Math.PI/2-.34;
  const k=kit.block(sign);
  k.box(concrete,0,.075,0,.43,.14,.36);
  k.box(steel,0,.76,0,.078,1.44,.07);
  const geometry=new T.CircleGeometry(.65,3,Math.PI/2), materials=[];
  for(const [color,scale,z] of [[red,1,.047],["#eecc76",.82,.051]]) {
    const material=new T.MeshBasicMaterial({color,side:T.DoubleSide});
    const face=new T.Mesh(geometry,material);
    face.scale.setScalar(scale);face.position.set(0,1.45,z);sign.add(face);materials.push(material);
  }
  const ink="#45535a", q=(x,y)=>[x,1.45+y,.062];
  k.part("round",ink,-.036,1.63,.067,.105,.10,.015);
  for(const [a,b,w] of [[[-.045,.11],[-.12,-.026],.063],[[-.12,-.02],[-.18,-.15],.05],
    [[-.11,-.015],[-.01,-.143],.05],[[-.055,.078],[.082,.005],.046],
    [[.035,.066],[.17,-.11],.026]]) k.rod(ink,q(...a),q(...b),w);
  k.part("crown",ink,.185,1.33,.069,.14,.057,.016);
  k.bake();
  return ()=>{geometry.dispose();materials.forEach(m=>m.dispose());};
}

function perimeter(kit,parent) {
  const fenceGroup=groupAt(parent,"临时围挡、便门与轮胎冲洗槽"), k=kit.block(fenceGroup);
  const {front,back,start,end}=yardBounds;
  function fence(x0,z0,x1,z1,open=false) {
    const length=Math.hypot(x1-x0,z1-z0), count=Math.ceil(length/2.25);
    const yaw=Math.atan2(x1-x0,z1-z0), bay=length/count;
    for(let i=0;i<=count;i++) {
      const x=x0+(x1-x0)*i/count,z=z0+(z1-z0)*i/count;
      k.box(concrete,x,.15,z,.28,.28,.30,0,yaw);
      k.box(steel,x,open ? .70 : 1.02,z,.074,open ? 1.26 : 1.92,.074);
      if(i===count) continue;
      const cx=x+(x1-x0)/count/2, cz=z+(z1-z0)/count/2;
      if(open) {
        k.box(red,cx,.28,cz,.085,.17,bay,0,yaw);
        for(const y of [.68,1.25]) {
          k.box(white,cx,y,cz,.080,.085,bay,0,yaw);
          k.box(red,cx,y,cz,.087,.091,bay*.46,0,yaw);
        }
      } else {
        k.box(i%4===1?"#77958d":barrier,cx,1.02,cz,.083,1.68,bay-.05,0,yaw);
        k.box("#a0b0a0",cx,1.91,cz,.10,.082,bay+.015,0,yaw);
        for(const f of [-.30,.0,.30])
          k.box("#79978e",cx+(x1-x0)/count*f,1.04,cz+(z1-z0)/count*f,.101,1.60,.035,0,yaw);
      }
    }
  }
  fence(front,start,back,start); fence(back,start,back,end); fence(back,end,front,end);
  fence(front,start,front,-10.1); fence(front,-10.1,front,-2.60,true);
  fence(front,2.60,front,7.0,true); fence(front,7.0,front,end);
  // A pair of folded gate leaves runs into the yard. The four-metre roadway stays open below the header.
  for(const side of [-1,1]) {
    const z=side*2.62;
    k.box(concrete,front+.30,.18,z,.58,.34,.48);
    k.box("#406863",front+.30,1.88,z,.28,3.57,.28);
    for(let i=0;i<5;i++) k.box(i%2?steel:amber,front+.30,.41+i*.23,z,.292,.20,.29);
    k.box(steel,front+1.5,.79,z,.095,1.54,.076);
    for(const y of [.26,1.42]) k.box("#598077",front+1.40,y,z,2.00,.09,.091);
    for(let i=0;i<5;i++) k.box("#76968a",front+.60+i*.37,.87,z,.056,1.16,.067);
    k.box("#eadfc5",front+1.4,.69,z,1.95,.18,.10);
    for(let i=0;i<3;i++) k.box(red,front+.73+i*.64,.69,z,.24,.18,.108);
  }
  k.box("#446d68",front+.30,3.65,0,.33,.34,5.60);
  k.box("#d4c7a8",front+.30,3.88,0,.41,.085,5.76);
  for(let i=0;i<5;i++) k.box(i%2?steel:amber,front+.123,3.65,(i-2)*.40,.03,.16,.36);
  // Tyre wash grates are flush with the entrance apron, wholly inside the gate.
  for(const s of [-1,1]) {
    k.box("#596768",front+2.21,.058,s*.78,2.35,.025,.64);
    for(let i=0;i<14;i++) k.box("#b1afa0",front+1.14+.164*i,.077,s*.78,.056,.015,.62);
  }
  k.bake();
  return fenceGroup;
}

function unfinishedFrame(kit,parent) {
  const structure=groupAt(parent,"在建混凝土框架与脚手架",0,.055,0), k=kit.block(structure);
  const rows=[-12.4,-8.30,-4.20], cols=[10.85,14.6];
  k.box("#a2a397",12.72,.12,-8.3,4.52,.24,8.97);
  for(const x of cols) for(const z of rows) {
    k.box(concrete,x,1.56,z,.40,3.12,.44);
    k.box(concrete,x,3.96,z,.36,1.58,.40);
    for(const ox of [-.12,.12]) for(const oz of [-.12,.12])
      k.rod(rust,[x+ox,4.70,z+oz],[x+ox,5.57+(oz>0 ? .19 : 0),z+oz],.035);
    for(const y of [4.89,5.20])
      for(const s of [-1,1]) {
        k.box(rust,x+s*.13,y,z,.022,.021,.278);
        k.box(rust,x,y,z+s*.13,.28,.021,.022);
      }
  }
  for(const x of cols) k.box("#a4a497",x,2.92,-8.30,.41,.50,8.63);
  for(const z of rows) k.box(concrete,12.72,2.92,z,4.16,.49,.44);
  k.box("#cec7ae",12.72,3.19,-8.3,4.29,.22,8.62);
  // Only the far bay has its next formwork deck. The near bay shows exposed rebar and sky through the frame.
  k.box(wood,12.72,4.84,-10.35,4.15,.14,4.02);
  for(const x of [11.15,12.8,14.25]) for(const z of [-11.65,-9.16]) {
    k.box("#899089",x,4.02,z,.07,1.47,.07);
    k.box("#a58359",x,4.71,z,.13,.18,3.18);
  }
  const front=10.02;
  for(let i=0;i<5;i++) {
    const z=-12.75+i*2.24;
    for(const x of [front,10.60]) {
      k.box("#8d8b78",x,.10,z,.28,.12,.28);
      k.rod(wood,[x,.17,z],[x,5.35,z],.064);
    }
    if(i===4) continue;
    k.rod("#c58e51",[front,1.0,z],[front,3.0,z+2.24],.064);
    k.rod("#a5845c",[front,3.03,z],[front,1.0,z+2.24],.062);
    if(i<2) {
      k.box(i===0?"#648d7f":"#739989",front-.026,3.90,z+1.12,.033,1.05,2.19);
      k.box("#486f69",front-.053,3.43,z+1.12,.034,.06,2.19);
    }
  }
  for(const y of [1.02,2.87,3.38,4.47,5.16])
    k.rod("#a39b78",[front,y,-12.78],[front,y,-3.70],.056);
  k.box("#ac9576",10.27,2.82,-8.26,.65,.094,9.24);
  k.bake();
  return structure;
}

function materials(kit,parent,aggregate) {
  const k=kit.block(groupAt(parent,"土方、模板与钢筋堆场"));
  aggregate.place(parent,"沟边新挖的土方",6.02,.048,-4.53,3.30,.82,1.52,1.45);
  for(const [x,z] of [[13.4,5.10],[12.60,9.90]]) {
    for(const dz of [-1.35,1.35]) k.box("#7a6b51",x,.16,z+dz,1.53,.17,.21);
    for(let layer=0;layer<4;layer++) {
      k.box(layer%2?wood:"#cda77a",x,.29+layer*.12,z,1.38,.11,3.36,0,layer%2*.016);
      for(const dx of [-.60,0,.60]) k.box("#9d7c58",x+dx,.31+layer*.12,z+1.683,.022,.071,.012);
    }
  }
  for(const dz of [-1.45,1.50]) k.box("#796956",10.38,.15,9.23+dz,1.72,.16,.24);
  for(let i=0;i<9;i++) for(let row=0;row<(i<8?2:1);row++) {
    const x=9.76+i*.133+row*.06,y=.28+row*.119;
    k.rod(i%3?rust:"#997961",[x,y,6.93+(i%3)*.05],[x,y,11.56+(i%2)*.055],.108);
  }
  for(const z of [7.83,10.72]) k.box("#63675e",10.32,.48,z,1.26,.046,.084);
  k.bake();
  // Real hollow sections: the view goes through the bore to the following pipe or the earth.
  const pipes=groupAt(parent,"成垛的预制排水管",7.55,.073,4.83), r=.37;
  const profile=[[r,-1.04],[r,.96],[r+.036,.96],[r+.036,1.06],[.28,1.06],[.28,-1.04],[r,-1.04]];
  const geo=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),18).rotateX(Math.PI/2);
  const pipe=new T.InstancedMesh(geo,kit.material,5), at=new T.Matrix4();
  for(const [i,[x,y]] of [[-.80,.39],[0,.39],[.8,.39],[-.40,1.07],[.40,1.07]].entries()) {
    pipe.setMatrixAt(i,at.makeTranslation(x,y,i%2*.09));
    pipe.setColorAt(i,new T.Color(i%2?"#b7b5a5":"#c6c2b0"));
  }
  pipes.add(pipe);
  return () => geo.dispose();
}

function marshal(kit,parent) {
  const worker=groupAt(parent,"工地门口的倒车指挥员",3.66,.045,-1.87);
  worker.rotation.y=1.03;
  const k=kit.block(worker), dark="#42545c", vest="#e09b49", skin="#c49a7b";
  for(const s of [-1,1]) {
    k.rod(dark,[s*.12,.85,0],[s*.15,.19,s*.043],.19);
    k.part("round","#494e4d",s*.15,.104,-.035+s*.043,.205,.17,.33);
  }
  k.part("round",vest,0,1.07,0,.50,.60,.32);
  k.box(vest,0,1.03,-.078,.376,.40,.16);
  for(const x of [-.13,.13]) k.box(white,x,1.16,-.163,.047,.28,.016);
  k.box(white,0,.98,-.166,.36,.048,.018);
  k.part("round",skin,0,1.48,-.015,.28,.34,.26);
  k.part("round",amber,0,1.62,-.004,.36,.22,.34);
  k.part("tube","#f0c86e",0,1.556,-.03,.39,.039,.40);
  k.rod(dark,[.19,1.23,0],[.32,.95,-.04],.14);
  k.part("round",skin,.31,.90,-.04,.116,.14,.13);
  k.bake();
  const arm=groupAt(worker,"指挥手旗",-.199,1.235,0);
  const raised=kit.block(arm);
  raised.rod(dark,[0,0,0],[-.12,-.20,0],.135);
  raised.rod(dark,[-.12,-.20,0],[-.16,-.33,-.13],.106);
  raised.part("round",skin,-.16,-.34,-.13,.117,.14,.124);
  raised.rod(wood,[-.16,-.34,-.15],[-.22,-.67,-.22],.037);
  raised.box("#d36140",-.20,-.57,-.29,.035,.22,.20,-.2,0,-.18);
  raised.bake();
  return arm;
}

export function buildConstructionYard(kit,parent,aggregate) {
  const yard=groupAt(parent,"河岸施工场地");
  const {front,back,start,end}=yardBounds;
  const pad=kit.block(yard);
  const soil=(x0,x1,z0,z1)=>pad.box("#b39e7e",(x0+x1)/2,-.10,(z0+z1)/2,x1-x0,.28,z1-z0);
  // The exposed pipe lies below the dirt pad, above the school's underlying grass surface.
  const left=6.85, right=8.23, near=-5.64, far=-2.46;
  soil(front,left,start,end); soil(right,back,start,end);
  soil(left,right,start,near); soil(left,right,far,end);
  pad.box("#87705a",(left+right)/2,-.165,(near+far)/2,right-left,.038,far-near);
  pad.rod("#7c8379",[7.60,-.073,near],[7.60,-.073,far],.171);
  for(const z of [near+.18,far-.42]) pad.part("tube","#a6a798",7.60,-.073,z,.211,.14,.211,Math.PI/2);
  for(const side of [left,right]) {
    pad.box("#94785e",side,-.042,(near+far)/2,.073,.158,far-near);
    for(const z of [near+.43,far-.43]) pad.box(wood,side,.002,z,.10,.28,.12);
  }
  // Project the first floor and its steel supports in the atlas sun direction.
  const sx=(400*deliverySite.dz+200*deliverySite.dx)/750, sz=(400*deliverySite.dx-200*deliverySite.dz)/750;
  pad.box("#a19075",12.72+sx*3.2,.044,-8.30+sz*3.2,4.27,.006,8.56);
  for(const x of [10.02,10.85,14.60]) for(const z of [-12.4,-8.3,-4.2]) {
    pad.box("#9c8c73",x+sx*1.55,.046,z+sz*1.55,.15,.007,3.1*Math.hypot(sx,sz),0,Math.atan2(sx,sz));
  }
  pad.box("#c6b69a",8.41,.044,0,11.0,.024,4.34);
  for(const s of [-1,1]) {
    pad.box("#998d78",10.7,.062,s*.80,5.4,.012,.21);
    for(let j=0;j<12;j++) pad.box("#9e8d71",8.23+j*.39,.071,s*.80,.095,.008,.235,0,s*.47);
    // Low contact shapes below the crawler and the stacks; no marks are laid across the cycle lane.
    pad.part("round","#978a70",7.45+s*.70,.054,-7.42,.62,.024,2.44,0,-.18);
  }
  pad.bake();
  for(const fixed of [perimeter(kit,yard),unfinishedFrame(kit,yard)])
    fixed.traverse(o=>{if(o.isMesh) o.layers.enable(streetCasterLayer);});
  const disposePipes=materials(kit,yard,aggregate), excavator=buildExcavator(kit,yard);
  const disposeSign=roadworksSign(kit,yard);
  const flagArm=marshal(kit,yard);
  function poseFlag(arm,phase,clock) {
    const active=phase!=="parked" && phase!=="clear";
    arm.rotation.z=active ? -1.93-.24*Math.sin(clock*3.1) : -.24;
  }
  return {
    pose(phase,clock,lift) {poseFlag(flagArm,phase,clock);excavator.pose(lift);},
    park(copy) {poseFlag(copy.getObjectByName(flagArm.name),"parked",0);excavator.park(copy);},
    dispose() {disposePipes();excavator.dispose();disposeSign();},
  };
}
