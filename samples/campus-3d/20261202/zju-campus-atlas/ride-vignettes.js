// Two ordinary moments on the library-to-canteen ride. The banks, deck, front door
// and cycling surface are the atlas' geometry; only the birds and breakfast service are staged.
import * as T from "three";
import { edgeFrame } from "./commute-lanes.js";
import { campusRoads, roadProfile } from "./road-surface.js";
import { walkways } from "./facility-walkways.js";
import commute from "./details/commute-route.json";

const smooth = (a,b,x) => T.MathUtils.smoothstep(x,a,b);
const mix = T.MathUtils.lerp;
function joint(parent, name, x=0, y=0, z=0) {
  const g=new T.Group();
  g.name=name;
  g.position.set(x,y,z);
  parent.add(g);
  return g;
}
function buildWing(side) {
  // A cambered arm and four overlapping primary tips. The wing has a different
  // silhouette from below, from overhead and when swept back against the body.
  const rim=[[.00,-.12],[.21,-.15],[.46,-.10],[.63,-.02],[.68,.035],
    [.55,.055],[.65,.10],[.48,.10],[.58,.15],[.39,.13],[.46,.20],[.20,.15],[0,.10]];
  const xyz=[],rgb=[];
  for(let i=0;i<rim.length;i++) {
    const edge = j => [side*rim[j][0],.045*Math.sin(rim[j][0]*5),rim[j][1]];
    const a=edge(i), b=edge((i+1)%rim.length);
    for(const [middle,col] of [[[side*.24,.099,.005],i>7?0xd9dace:0xf5f2e2],[[side*.24,-.018,.01],0xc3cdca]]) {
      const c=new T.Color(col);
      xyz.push(...a,...middle,...b);
      for(let j=0;j<3;j++)rgb.push(c.r,c.g,c.b);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  return geo;
}
function buildEgret(parent,kit,name,wingGeo,wingMat) {
  const bird=joint(parent,name), back=joint(bird,"躯干",0,.37,0),
    head=joint(back,"曲颈与黑喙",0,.045,-.095), legs=joint(bird,"黑胫黄趾",0,.34,.055);
  const k=kit.block(back), h=kit.block(head), l=kit.block(legs);
  k.part("round","#e4e6dc",0,0,0,.23,.27,.52,-.10);
  k.part("crown","#d5dbd2",0,.02,.205,.18,.14,.39,-.21);
  h.rod("#edece0",[0,-.015,.025],[0,.155,-.13],.105);
  h.rod("#f1f0e3",[0,.155,-.13],[0,.284,-.065],.085);
  h.rod("#f7f4e6",[0,.284,-.065],[0,.328,-.12],.073);
  h.part("round","#f7f4e6",0,.327,-.138,.122,.118,.167);
  h.part("horn","#394646",0,.312,-.288,.043,.206,.038,Math.PI/2);
  for (const side of [-1,1]) {
    h.part("round","#dcaa52",side*.054,.337,-.164,.017,.028,.033);
    h.part("round","#27383e",side*.062,.339,-.172,.011,.018,.018);
    const x=side*.047;
    l.rod("#52625e",[x,0,-.003],[x,-.145,.026],.025);
    l.rod("#414d4f",[x,-.145,.026],[x,-.323,-.012],.018);
    for (const dx of [-.032,.039])
      l.rod("#ccab57",[x,-.323,-.012],[x+dx,-.333,-.093],.015);
  }
  k.bake(); h.bake(); l.bake();
  const wings=[-1,1].map((side,i)=>{
    const wing=new T.Mesh(wingGeo[i],wingMat);
    wing.name=side<0?"左翼初级飞羽":"右翼初级飞羽";
    wing.position.set(side*.055,.067,-.055);
    back.add(wing);
    return wing;
  });
  function pose(flight, beat, peck) {
    head.rotation.x=.69*peck - flight*.22;
    legs.rotation.x=-flight*1.32;
    back.rotation.x=flight*.10;
    wings.forEach((wing,i)=>{
      const s=i?1:-1;
      wing.rotation.order="YXZ";
      wing.rotation.y=-s*(1-flight)*1.35;
      wing.rotation.z=s*mix(-.47,.05+.73*Math.sin(beat),flight);
      wing.scale.setScalar(mix(.50,1,flight));
    });
  }
  pose(0,0,0);
  return {bird,pose};
}

function streamBank(site, shore) {
  // Two low, irregular shelves flank the mapped 3.3 m channel downstream
  // of the bridge. Keep the water open between them for the waders.
  const origin=[-100.66,-229.80], dx=-.349, dz=.937;
  const at=(s,w,y)=>[origin[0]+s*dx+w*dz,y,origin[1]+s*dz-w*dx];
  const xyz=[], rgb=[], tint=new T.Color();
  const tri=(col,a,b,c)=>{
    tint.set(col);
    for(const p of [a,b,c]) {xyz.push(...p);rgb.push(tint.r,tint.g,tint.b);}
  };
  for(const side of [-1,1]) {
    let prev;
    for(let i=0;i<=15;i++) {
      const s=-1+i*1.27, taper=Math.sin(Math.PI*i/15),
        edge=1.54+.12*Math.sin(i*1.21+side),
        width=taper*(1.65+.66*Math.sin(i*.78+side));
      const p=[at(s,side*edge,.081),at(s,side*(edge+width*.33),.23),at(s,side*(edge+width),.211)];
      if(prev) for(let k=0;k<2;k++) {
        const paint=k===0?"#9da58a":i%5<2?"#9fad7c":"#a6b384";
        tri(paint,prev[k],p[k],prev[k+1]); tri(paint,p[k],p[k+1],prev[k+1]);
      }
      prev=p;
    }
    for(let c=0;c<6;c++) {
      const s=1.4+c*2.7+(side+1)*.46;
      const stone=at(s,side*(1.33+.17*Math.cos(c)),.115);
      shore.part("crown",c%2?"#b5b59f":"#939d90",...stone,.59+(c%3)*.18,.22,.37,0,c,0);
      for(let blade=0;blade<8;blade++) {
        const a=blade*2.38+c, w=side*(1.81+.28*Math.sin(a));
        const [x,y,z]=at(s+.32*Math.cos(a),w,.216),
          spread=.24+.19*Math.sin(a*1.72)**2, height=.38+.36*Math.cos(a*.83)**2;
        const ax=Math.cos(a), az=Math.sin(a), width=.054+.021*(blade%2);
        const base=[x,y,z], tip=[x+ax*spread,y+height,z+az*spread];
        const mid=[x+ax*.12,y+height*.66,z+az*.12],
          l=[mid[0]-az*width,mid[1],mid[2]+ax*width],
          r=[mid[0]+az*width,mid[1],mid[2]-ax*width];
        tri("#647e60",base,l,mid);tri("#718859",mid,l,tip);
        tri("#8f9e63",base,mid,r);tri("#b0b57a",mid,tip,r);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  const mesh=new T.Mesh(geo,mat);
  mesh.name="水线处的浅洲与带脊长叶";site.add(mesh);
  return mesh;
}

function bridgeBirds(group,kit) {
  const site=joint(group,"河汊小桥 · 白鹭");
  const deck=edgeFrame(2009,2008), edge=campusRoads.links[2009].get(2008),
    profile=roadProfile(edge.kind,edge.bridge,edge.site);
  const side=profile.width/2+.24;
  const perch=new T.Vector3(deck.x+deck.dx*deck.length*.52-deck.dz*side,
    profile.height+.93+.074/2-.007,deck.z+deck.dz*deck.length*.52+deck.dx*side);
  // The watercourse turns at (-100.66,-229.80) towards (-107.31,-211.98).
  // Keep the landing and rings inside its 3.3 m water ribbon, not on the asphalt.
  const landing=new T.Vector3(-104.3,.073,-219.95), observer=new T.Vector3(-102.35,.073,-225.54);
  const wingGeo=[buildWing(-1),buildWing(1)];
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true});
  const lead=buildEgret(site,kit,"桥栏白鹭",wingGeo,mat), companion=buildEgret(site,kit,"浅水觅食的白鹭",wingGeo,mat);
  companion.bird.position.copy(observer);
  companion.bird.rotation.y=-.85;
  const shore=kit.block(site);
  for(const [x,z] of [[-100.36,-226.2],[-104.5,-224.6],[-103.84,-215.95]]) {
    for(let i=0;i<9;i++){
      const a=i*2.4, tx=x+Math.cos(a)*.33, tz=z+Math.sin(a)*.36, h=.47+(i%4)*.135;
      shore.rod("#798861",[tx,.08,tz],[tx+.09*Math.cos(a),h,tz+.11*Math.sin(a)],.026);
      shore.part("crown",i%2?"#8d9c64":"#6b865e",tx+.08*Math.cos(a),h*.57,tz+.11*Math.sin(a),.091,h*.79,.075,.40*Math.cos(a),a,.30*Math.sin(a));
      if(i%3===1) shore.part("round","#93714d",tx+.09*Math.cos(a),h,tz+.11*Math.sin(a),.055,.19,.052);
    }
  }
  const bank=streamBank(site,shore);
  shore.bake();
  const ringGeo=new T.RingGeometry(.87,1,36);
  const rings=[0,1].map(()=>{
    const m=new T.Mesh(ringGeo,new T.MeshBasicMaterial({color:0xd0e6d9,transparent:true,depthWrite:false}));
    m.name="落水涟漪";m.rotation.x=-Math.PI/2; m.position.copy(landing);m.position.y+=.018;site.add(m);return m;
  });
  let age=-1;
  const flightHeading=Math.atan2(perch.x-landing.x,perch.z-landing.z);
  const gaze=new T.Vector3();
  function draw() {
    const t=smooth(.22,3.65,age), arch=4*t*(1-t);
    lead.bird.position.lerpVectors(perch,landing,t);
    lead.bird.position.y+=arch*2.05;
    lead.bird.rotation.y=flightHeading - .85*(1-smooth(.0,.64,age))+.57*smooth(3.55,4.15,age);
    lead.pose(smooth(.02,.56,age)*(1-smooth(3.35,4,age)),
      age*7.6,.38*smooth(4.1,4.7,age)*(1-smooth(4.7,5.3,age)));
    companion.pose(0,0,.85*(1-smooth(.04,.7,age))+.57*smooth(3.2,4,age)*(1-smooth(4,5,age)));
    rings.forEach((m,i)=>{
      const p=(age-3.47-i*.27)/1.25;
      m.visible=p>0&&p<1;
      if(m.visible) {
        m.scale.setScalar(.10+Math.sin(p*Math.PI*.53)*.76);
        m.material.opacity=.8*(1-smooth(.48,1,p));
      }
    });
    gaze.copy(lead.bird.position); gaze.y+=.52;
  }
  draw();
  return {
    near:perch, gaze, vista:perch.clone().lerp(landing,.13),
    // Approach from the short straight immediately before the deck.
    start:[2010,2009,.10],
    update(distance,dt,moving){
      if (age<0 && moving && distance<14) age=0;
      if (age>=0 && age<5.4) {age=Math.min(5.4,age+dt);draw();return true;}
      if (age>=0 && distance>45) {age=-1;draw();}
      return false;
    },
    reset(){age=-1;draw();},
    dispose(){
      wingGeo.forEach(g=>g.dispose());mat.dispose();ringGeo.dispose();
      rings.forEach(r=>r.material.dispose());bank.geometry.dispose();bank.material.dispose();
    }
  };
}

function breakfastCart(group,kit) {
  const site=joint(group,"东区大食堂 · 清早揭笼");
  const [a,b,arrival]=commute.end, road=edgeFrame(a,b);
  const position=road.length*arrival;
  const curbX=road.x+road.dx*position, curbZ=road.z+road.dz*position;
  const [u,v,t]=walkways.places["711"], door=walkways.nodes[u], next=walkways.nodes[v];
  const towardsDoor=Math.sign(-road.dz*(mix(door[0],next[0],t)-curbX)+road.dx*(mix(door[1],next[1],t)-curbZ));
  // The surveyed planting bed (711, bed 1176) recedes here. Fit the entire
  // apron into that recess, off the travel lane and clear of the doorway.
  site.rotation.y=Math.atan2(-road.dz,road.dx);
  site.position.set(curbX+road.dx*6.7-road.dz*towardsDoor*4.78,.249,
    curbZ+road.dz*6.7+road.dx*towardsDoor*4.78);
  const cart=joint(site,"双层竹笼早餐车"), k=kit.block(cart),
    teal="#31786e", enamel="#e1dbc4", steel="#6a827f", wok="#364c4f", bamboo="#d2a165";
  // Leave the approach to the counter clear and meet the outside of the curb.
  const paving=kit.block(joint(site,"路缘备餐铺地"));
  paving.box("#aaa897",0,-.056,-.22,2.88,.096,2.76);
  for(let row=0;row<4;row++) for(let col=0;col<4;col++){
    paving.box((row+col)%4?"#cdc7b4":"#c7c2ae",(col-1.5)*.716,-.014,-.22+(row-1.5)*.686,.709,.028,.679);
  }
  paving.bake();
  for(const x of [-.86,.86]) for(const z of [-.34,.34]){
    k.part("tube",wok,x,.145,z,.29,.075,.29,Math.PI/2);
    k.part("tube",steel,x,.145,z+(z<0?-.045:.045),.12,.027,.12,Math.PI/2);
    k.box(steel,x,.27,z,.067,.27,.07);
  }
  k.box(teal,0,.56,0,2.02,.65,.85);
  k.box("#578e7e",0,.57,-.431,1.86,.42,.025);
  k.box(enamel,0,.845,-.447,2.08,.075,.065);
  k.box("#c3b79c",0,.927,0,2.18,.102,.94);
  k.box("#e8dfc3",-.63,.971,-.06,.61,.041,.53);
  for(let i=0;i<3;i++) {
    k.part("tube","#f0e4c5",-.84+i*.18,1.045,-.24,.12,.13,.12);
    k.part("tube","#9d6d50",-.84+i*.18,1.115,-.24,.099,.006,.099);
  }
  for (const x of [-.96,.96]) {
    k.box("#775c46",x,1.53,.36,.067,1.21,.067);
    k.rod("#8b6650",[x,1.76,.36],[x,2.06,-.43],.041);
  }
  // Sloping, scalloped tea-coloured canvas has a recognisable edge from the bicycle.
  for(let i=0;i<9;i++){
    const x=(i-4)*.249, col=i%2?"#bf694c":"#f0deb1";
    k.box(col,x,2.112,0,.251,.064,1.13,-.09);
    k.box(col,x,2.005,-.551,.251,.14,.044);
    k.part("round",col,x,1.944,-.551,.249,.089,.042);
  }
  function basket(x,z,y,r) {
    k.part("tube","#aa794b",x,y,z,2*r,.166,2*r);
    for(const dy of [-.061,.053]) k.part("tube",bamboo,x,y+dy,z,2*r+.013,.026,2*r+.013);
    k.part("tube","#8e6542",x,y+.085,z,2*r-.049,.014,2*r-.049);
  }
  basket(-.39,.15,1.067,.258);basket(-.39,.15,1.236,.257);
  k.part("round","#d9ae71",-.39,1.326,.15,.52,.135,.52);
  k.rod("#947047",[-.49,1.364,.15],[-.29,1.364,.15],.035);
  basket(.43,0,1.067,.30); basket(.43,0,1.236,.30);
  for(const [dx,dz] of [[0,0],[-.135,-.105],[.13,-.10],[.01,.16],[-.14,.08],[.15,.075]]){
    k.part("round","#fff0ce",.43+dx,1.341,dz,.138,.112,.136);
    k.part("crown","#e7cda6",.43+dx,1.390,dz,.057,.029,.052);
  }
  k.bake();
  const lid=joint(cart,"揭起的竹笼盖",.43,1.336,.28);
  const l=kit.block(lid);
  l.part("tube","#ac7d4e",0,.018,-.28,.626,.041,.626);
  l.part("round","#d8b079",0,.050,-.28,.63,.13,.63);
  l.rod("#855e40",[-.082,.123,-.28],[.082,.123,-.28],.046);
  l.bake();
  const cook=kit.block(joint(site,"备餐的师傅",-.46,0,.07)), skin="#d59a72", tunic="#4f8882", hair="#473e3c";
  for(const x of [.46,.75]) {
    cook.box("#425755",x,.43,.79,.19,.71,.23);
    cook.part("round","#39494b",x,.087,.73,.222,.155,.33);
  }
  cook.part("round",tunic,.61,1.12,.70,.61,.78,.39);
  cook.box("#eee4c9",.60,1.10,.512,.413,.62,.055,-.055);
  cook.box("#bc9776",.60,1.05,.473,.27,.116,.026);
  cook.part("round",skin,.61,1.65,.68,.31,.36,.283);
  cook.part("round",skin,.61,1.64,.534,.065,.08,.071);
  cook.part("round",hair,.61,1.746,.71,.32,.18,.29);
  cook.part("round",enamel,.61,1.804,.67,.36,.157,.32);
  cook.box("#fff0d2",.61,1.772,.57,.345,.063,.17);
  for(const x of [.548,.67]) cook.part("round",hair,x,1.683,.552,.021,.026,.016);
  cook.rod(tunic,[.40,1.41,.70],[.31,1.14,.53],.149);
  cook.rod(skin,[.31,1.14,.53],[.37,1.06,.32],.096);
  cook.bake();
  const shoulder=new T.Vector3(.36,1.42,.65), hand=new T.Vector3(), elbow=new T.Vector3(),
    axis=new T.Vector3(), pole=new T.Vector3(), vertical=new T.Vector3(0,1,0);
  function limb(name,color,width) {
    const g=joint(site,name), block=kit.block(g);
    block.part("tube",color,0,.5,0,width,1,width); block.bake();return g;
  }
  const sleeve=limb("揭盖的袖口",tunic,.145), wrist=limb("执盖的前臂",skin,.094);
  const palm=joint(site,"搭在竹提手上的手"), pk=kit.block(palm);
  pk.part("round",skin,0,0,0,.122,.095,.095);pk.bake();
  const aim=(g,p,q)=>{
    axis.subVectors(q,p); g.position.copy(p);g.scale.y=axis.length();
    g.quaternion.setFromUnitVectors(vertical,axis.normalize());
  };
  const steamMat=new T.MeshBasicMaterial({color:0xfff0d6,transparent:true,opacity:.80,depthWrite:false});
  const steamGeo=new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(0,0,0),new T.Vector3(.075,.17,.016),new T.Vector3(-.065,.40,-.008),new T.Vector3(.055,.61,.01)
  ]),10,.024,6,false);
  const steam=[0,1,2].map(i=>{
    const mesh=new T.Mesh(steamGeo,steamMat);mesh.name="笼口热气";mesh.rotation.y=i*2.17;cart.add(mesh);return mesh;
  });
  let age=-1;
  function draw(){
    const opened=smooth(.12,1.15,age)*(1-smooth(4.6,5.65,age));
    lid.rotation.x=opened*1.25;
    hand.set(0,.123,-.28).applyQuaternion(lid.quaternion).add(lid.position);
    const d=axis.subVectors(hand,shoulder).length();
    axis.normalize();pole.set(.84,-.53,0).addScaledVector(axis,-pole.dot(axis)).normalize();
    elbow.copy(shoulder).addScaledVector(axis,d*.5).addScaledVector(pole,Math.sqrt(Math.max(0,.38**2-(d*.5)**2)));
    aim(sleeve,shoulder,elbow);aim(wrist,elbow,hand);palm.position.copy(hand);
    steam.forEach((m,i)=>{
      const f=(Math.max(0,age-.32)*.80+i/3)%1, puff=Math.sin(f*Math.PI)*opened;
      m.visible=puff>.03;
      if(!m.visible)return;
      m.scale.set(.75*puff,puff,.75*puff);
      m.position.set(.28+.14*i+.12*f,1.39+.53*f,-.13+.052*(i%2));
    });
  }
  draw();
  const near=site.position, gaze=new T.Vector3(.43,1.55,0).applyQuaternion(site.quaternion).add(near);
  return {
    near, gaze, vista:gaze, start:[a,b,arrival-7.5/road.length],
    update(distance,dt){
      if(age<0 && distance<10.4)age=0;
      if(age>=0 && age<6){age=Math.min(6,age+dt);draw();return true;}
      if(age>=0 && distance>32){age=-1;draw();}
      return false;
    },
    reset(){age=-1;draw();}, dispose(){steamGeo.dispose();steamMat.dispose();}
  };
}
export function createRideVignettes(group,kit) {
  const birds=bridgeBirds(group,kit), breakfast=breakfastCart(group,kit);
  const sites=new Map([["egrets",birds],["breakfast",breakfast]]);
  return {
    entry(key){return sites.get(key);},
    update(actor,dt,moving){
      const pos=actor.figure.position;let awake=false, nearest=Infinity, focus=null;
      for(const s of sites.values()){
        const distance=Math.hypot(pos.x-s.near.x,pos.z-s.near.z);
        if(s.update(distance,dt,moving))awake=true;
        if(distance<24 && distance<nearest){nearest=distance;focus=s.gaze;}
      }
      actor.watchScenery(focus,dt);
      return awake;
    },
    reset(){for(const s of sites.values())s.reset();},
    dispose(){for(const s of sites.values())s.dispose();}
  };
}
