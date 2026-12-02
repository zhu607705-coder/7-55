// Planted street edges follow the pedestrian centre lines, never the bicycle.
// Break the edging, hedge, seat and fence together at each mapped side passage.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { walkways, streetFrontages } from "./facility-walkways.js";
import { clearsPavement } from "./pavement-clearance.js";
import { streetCasterLayer } from "./street-light.js";

// Build long planting masses rather than capping a separate little hedge at
// every clearance sample. The silhouette tapers down where the planting ends.
function planting(d,s,e,v,half,h,colour,phase) {
  const steps = Math.max(3,Math.ceil((e-s)/2.8));
  let last;
  for(let i=0;i<=steps;i++) {
    const u=s+(e-s)*i/steps, t=phase+u*.43;
    const taper=.16+.84*Math.min(1,(u-s)/1.5,(e-u)/1.5);
    const w=half*taper*(.94+.06*Math.cos(t*.77));
    const y=h*taper*(.96+.08*Math.sin(t));
    const section=[[u,.32,v-w],[u,.34+y*.78,v-w*.74],[u,.34+y,v+.08*w],[u,.34+y*.82,v+w*.73],[u,.32,v+w]];
    if(last) for(let j=0;j<4;j++)
      d.quad("连片地被",colour[j],last[j],section[j],section[j+1],last[j+1]);
    if(i===0 || i===steps) for(let j=1;j<4;j++)
      d.quad("地被收边",colour[0],section[0],section[j],section[j+1],section[0]);
    last=section;
  }
}

function plantedEdge(loc,edge,s,e,outer,station) {
  const len=e-s, near=outer+.08, mid=outer+.80;
  if(edge==="grove" || edge==="nursery") {
    // Leave the water visible between drifts. The field shoulder lies low and
    // open; its parallel furrow reads quite differently from a wooded bank.
    const wild=edge==="grove", period=wild?16:12;
    for(let a=s;a<e;) {
      const k=Math.floor((station+a+.001)/period);
      const end=Math.min(e,(k+1)*period-station);
      if(end-a>2.5 && (!wild || k%3!==1)){
        const inset=wild?.65:.32;
        planting(loc,a+inset,end-inset,mid+.18,wild?.76:.48,wild?.74:.34,
          wild?[0x687d62,0x90a174,0xa6ac7a,0x748a66]:[0x847d5c,0x989865,0xacac77,0x8b8d65],k*.9);
        if(!wild)loc.box("畦边土埂",0x998b6f,a+.15,end-.15,.18,.36,near,near+.26);
      }
      a=end;
    }
    return;
  }
  if(edge==="court" || edge==="playing-field") {
    const court=edge==="court",top=court?2.64:1.18,period=court?2.9:3.5,rail=0x526b62;
    loc.box("场边矮挡脚",0x859487,s,e,.22,.49,mid-.10,mid+.10);
    for(const y of court?[1.21,top-.07]:[.68,top-.07])
      loc.box("场边通透横栏",rail,s,e,y,y+.07,mid-.045,mid+.045);
    const bays=Math.max(1,Math.ceil(len/period));
    for(let j=0;j<=bays;j++){
      const x=s+.07+(len-.14)*j/bays;
      loc.box("场边立柱",rail,x-.06,x+.06,.33,top+.07,mid-.07,mid+.07);
      // The broad bays carry the silhouette. Use generously spaced, low-
      // contrast infill instead of high contrast subpixel wire on every bay.
      if(court && j<bays) for(const f of [1/3,2/3]){
        const x1=x+f*(len-.14)/bays;
        loc.box("围栏分格",0x83968b,x1-.023,x1+.023,.49,top-.07,mid-.024,mid+.024);
      }
    }
    return;
  }
  if(edge==="avenue-trees")return; // Tree pits already define this side.
  if(edge==="residence") {
    loc.box("宿舍砖砌花池",0x9d7f6d,s,e,.24,.58,near,near+1.28);
    loc.box("花池临街压顶",0xbfb29b,s,e,.58,.66,near-.015,near+.30);
    if(len>.9)planting(loc,s+.18,e-.18,near+.83,.47,.73,
      [0x68836e,0x799477,0x90a17b,0x738566],station*.07);
    return;
  }
  // The forecourt stays flush with its walk. Group seating with the raised
  // bed; a long empty apron in front of a door is not space to furnish.
  const terrace=edge==="terrace", period=terrace?18:14;
  for(let a=s;a<e;){
    const k=Math.floor((station+a+.001)/period),end=Math.min(e,(k+1)*period-station);
    const gap=terrace?2:1.2;
    if(end-a>2*gap+2) {
      const lo=a+gap,hi=end-gap;
      loc.box("庭前石座与植池",terrace?0xa79d87:0xa7aaa3,lo,hi,.25,.59,near,near+1.31);
      loc.box("坐缘压顶",terrace?0xc6bba0:0xc6c7ba,lo-.03,hi+.03,.59,.72,near-.025,near+.48);
      if(terrace)loc.box("临水木座面",0xa98059,lo+.12,hi-.12,.72,.785,near+.015,near+.43);
      planting(loc,lo+.1,hi-.1,near+.91,.39,terrace?.56:.45,
        [0x6f846d,0x889a79,0x9daa81,0x7d8f70],k);
    }
    a=end;
  }
}

export function rideStreetEdges(footprints, avenueTrees) {
  const all=new T.Group();
  const decoration = {pickables:[]};
  all.name="环校街沿 · 步行与骑行共用";all.userData.upperLayer=true;
  for(const f of streetFrontages) {
    const d=new MeshDraft((x,y,z)=>new T.Vector3(x,y,z));
    let built=0;
    const sign=Math.sign(f.offset), outer=f.width/2;
    for(let i=1;i<f.nodes.length;i++) {
      const [x,z]=walkways.nodes[f.nodes[i-1]], [X,Z]=walkways.nodes[f.nodes[i]];
      const len=Math.hypot(X-x,Z-z);
      if(len<1.0) continue;
      const ux=(X-x)/len,uz=(Z-z)/len, vx=-uz*sign,vz=ux*sign;
      const pos=(u,y,v)=>[x+u*ux+v*vx,y,z+u*uz+v*vz];
      const loc=d.local(pos);
      const ok=(u,v)=>{
        const station=f.stations[i-1]+(f.stations[i]-f.stations[i-1])*u/len;
        if(f.crossings.some(t=>Math.abs(t-station)<2.65)) return false;
        const [px,,pz]=pos(u,0,v);
        if(!clearsPavement(px,pz,.35,f.site))return false;
        // Never furnish a strip inside a surveyed occupied footprint.
        return !footprints.some(r=>px>=r.x0 && px<=r.x1 && pz>=r.z0 && pz<=r.z1 && r.contains(px,pz));
      };
      if(f.edge==="avenue-trees") {
        // The campus drawing shows a small tree row *on the building side*
        // of this avenue, opposite the sports ground. Keep the driveways open.
        for(let s=4.8-((f.stations[i-1]%9.6)+9.6)%9.6;s<len-1.3;s+=9.6) {
          const v=outer+1.65;
          if(s<1.3 || !ok(s-1.05,v) || !ok(s+1.05,v))continue;
          loc.box("楼侧树穴石圈",0xb9b8a1,s-1.1,s+1.1,.20,.35,v-1.1,v+1.1);
          loc.box("树下地被",0x829476,s-.94,s+.94,.35,.39,v-.94,v+.94);
          const station=Math.round((f.stations[i-1]+s)/9.6),[tx,ty,tz]=pos(s,.38,v);
          avenueTrees.push({base:new T.Vector3(tx,ty,tz),seed:48000+station,r:4.35+.30*Math.cos(station),leafType:"broadleaf"});

        }
      }
      // Test the occupied width, not just the path axis. Merge only adjoining
      // clear cells; neither a road crossing nor a building may be spanned.
      let start=null;
      const count=Math.ceil(len/1.4), end=len-.10;
      for(let j=0;j<count;j++) {
        const s=.10+(end-.10)*j/count, e=.10+(end-.10)*(j+1)/count;
        const clearCell=[s,(s+e)/2,e].every(u=>[outer+.03,outer+.79,outer+1.78].every(v=>ok(u,v)));
        if(clearCell && start===null) start=s;
        if(start!==null && (!clearCell || j===count-1)) {
          const stop=clearCell?e:s;
          if(stop-start>.6) { plantedEdge(loc,f.edge,start,stop,outer,f.stations[i-1]); built++; }
          start=null;
        }
      }
    }
    const key=f.site.replace("frontage-walk/","ride-edge/");
    if(built)d.finish(all,decoration,{id:key,name:f.name,kind:"green"});
  }
  all.traverse(o=>{if(o.isMesh)o.layers.enable(streetCasterLayer);});
  return all;
}
