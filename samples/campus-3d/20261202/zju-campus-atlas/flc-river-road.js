// Tianmu Rd, its two different bridge approaches, and the FLC forecourt.
// Positions and deck grades come from the same registered graph as walking.
import * as T from "three";
import { insideRing } from "./survey.js";
import survey from "./details/flc-river-road.json";
import walkways from "./details/walkways.json";
import { flcFootHeight } from "./flc-road-height.js";
import { roadProfile } from "./road-surface.js";

const vehicleSites = new Set(["flc-riverbank","flc-west-road","flc-east-bridge"]);
export const isFlcCarriageway = site => vehicleSites.has(site);
const source = "浙江大学校园地图，Esri World Imagery 正射参照";
const asphalt = 0x727b7b, kerb = 0xb9ada1, deck = 0x9c9f97, steel = 0x84928d;
const mapPoint = ({x,z}) => [Math.sqrt(.75)*x-.5*z, Math.SQRT1_2*(-.5*x-Math.sqrt(.75)*z)];
const normal = dir => new T.Vector3(-dir.z,0,dir.x);
const offset = (p,n,d,h=0) => p.clone().addScaledVector(n,d).add(new T.Vector3(0,h,0));
const quad = (a,b,c,d) => [a,b,c,a,c,d].flatMap(p=>p.toArray());

function worldPoint([u,v],height=0) {
  const [x,y,scale]=survey.frameOrigin;
  return new T.Vector3(x+scale*u,height,scale*v-y);
}

function nameOf(site,bridge,path) {
  if(site==="flc-east-bridge") return bridge ? "宜山环路窄桥" : "宜山环路桥头";
  if(site==="flc-west-road") return bridge ? "有质桥 · 桥面" : path[1].z<worldPoint(survey.westCross).z ? "西溪路" : "南溪路";
  return "天目路 · 未来学习中心沿河段";
}

function top(ring) {
  const outline=ring.map(p=>new T.Vector2(p.x,p.z));
  return T.ShapeUtils.triangulateShape(outline,[]).flatMap(face=>face.flatMap(i=>ring[i].toArray()));
}

function bridgeRail(a,b,n,add) {
  const length=a.distanceTo(b), count=Math.max(1,Math.round(length/2.3));
  const along=b.clone().sub(a).setY(0).normalize();
  const band=(lo,hi,radius)=>{
    const lowA=offset(a,n,-radius,lo), lowB=offset(b,n,-radius,lo);
    const highA=offset(a,n,-radius,hi), highB=offset(b,n,-radius,hi);
    add(steel,quad(lowA,lowB,highB,highA));
    add(steel,quad(highA,highB,offset(b,n,radius,hi),offset(a,n,radius,hi)));
    add(steel,quad(offset(a,n,radius,lo),offset(a,n,radius,hi),offset(b,n,radius,hi),offset(b,n,radius,lo)));
  };
  band(.89,.98,.054);
  band(.46,.51,.033);
  for(let i=0;i<count;i++) {
    const p=a.clone().lerp(b,(i+.5)/count);
    const base=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>offset(p,n,.061*u,.1).addScaledVector(along,.061*v));
    for(let j=0;j<4;j++) {
      const l=base[j],r=base[(j+1)%4];
      add(steel,quad(l,r,offset(r,n,0,.82),offset(l,n,0,.82)));
    }
  }
}

function segmentSides(f,a,b,outerA,outerB,bridge,add) {
  // Rose-grey kerbstone visible on the map separates verge from tarmac.
  add(f,kerb,quad(offset(a,outerA,0,.035),offset(b,outerB,0,.035),offset(b,outerB,.25,.035),offset(a,outerA,.25,.035)));
  add(f,0x928d80,quad(offset(a,outerA,.25,-.065),offset(b,outerB,.25,-.065),offset(b,outerB,.25,.035),offset(a,outerA,.25,.035)));
  if (!bridge) return;
  add(f,deck,quad(offset(a,outerA,.25,.035),offset(b,outerB,.25,.035),offset(b,outerB,.25,-.31),offset(a,outerA,.25,-.31)));
  bridgeRail(offset(a,outerA,.13),offset(b,outerB,.13),outerA,(color,coords)=>add(f,color,coords));
}

function roundedCorner(a,b) {
  const p=a.left, q=b.right;
  const cross=a.dir.x*b.dir.z-a.dir.z*b.dir.x;
  if(Math.abs(cross)<.13) return [p,q];
  const t=((q.x-p.x)*b.dir.z-(q.z-p.z)*b.dir.x)/cross;
  if(t>=0 || t< -a.cut*1.8) return [p,q];
  const corner=p.clone().addScaledVector(a.dir,t);
  return new T.QuadraticBezierCurve3(p,corner,q).getPoints(5);
}

const plazaOutline=survey.plaza.map(p=>worldPoint(p));
const plazaRing=plazaOutline.map(({x,z})=>[x,z]);
const streetsForTrees=walkways.roads.filter(row=>row[2].startsWith("flc-")).flatMap(([, , site, ids])=>
  ids.slice(1).map((id,i)=>{
    const [ax,az]=walkways.nodes[ids[i]],[bx,bz]=walkways.nodes[id],dx=bx-ax,dz=bz-az;
    return {ax,az,dx,dz,len2:dx*dx+dz*dz,half:survey.modelWidths[site]/2+.8,vehicle:isFlcCarriageway(site)};
  })
);
export function clearFlcRoadTrees(x,z,crownClearance=0) {
  if (insideRing([x,z],plazaRing)) return false;
  return !streetsForTrees.some(({ax,az,dx,dz,len2,half})=>{
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/len2));
    return (x-ax-dx*t)**2+(z-az-dz*t)**2<(half+crownClearance)**2;
  });
}

export function addFlcRiverRoads(roads,register,add) {
  addRiverForecourt(roads,register,add);
  const end=worldPoint(survey.vehicleEnd), footHalf=survey.modelWidths["flc-shore-path"]/2;
  const graph=new Map(), segments=[];
  const nodeFor=p=>{
    const key=Math.round(p.x*1000)+","+Math.round(p.z*1000);
    if(!graph.has(key)) graph.set(key,{p,arms:[]});
    return graph.get(key);
  };
  for(const road of roads.filter(r=>isFlcCarriageway(r.site))) {
    const {site,profile,bridge,raw,path,ids}=road;
    const f=register("route",nameOf(site,bridge,path),raw[Math.floor(raw.length/2)],source);
    f.site=site; f.walkPath=ids; f.walkPickRadius=Math.max(5,profile.width/2+.7);
    let station=0;
    for(let i=1;i<path.length;i++) {
      const a=path[i-1].clone(), b=path[i].clone();
      a.y+=profile.height; b.y+=profile.height;
      const dir=b.clone().sub(a).setY(0), len=dir.length(); if(len<.01)continue;
      dir.divideScalar(len);
      const na=nodeFor(a),nb=nodeFor(b),half=profile.width/2;
      const taperAt=p=>site==="flc-riverbank" ? T.MathUtils.lerp(footHalf,half,Math.min(1,p.distanceTo(end)/10.0)) : half;
      const from={node:na,dir,half:taperAt(a),len,f,cut:0},to={node:nb,dir:dir.clone().negate(),half:taperAt(b),len,f,cut:0};
      na.arms.push(from);nb.arms.push(to);
      segments.push({from,to,f,bridge,station,len});station+=len;
    }
  }
  for(const node of graph.values()) {
    const {arms,p}=node;
    const radius=Math.max(...arms.map(a=>a.half))*1.95;
    for(const a of arms) {
      const n=normal(a.dir);
      a.side=n;
      if(arms.length===2) {
        const other=arms[0]===a?arms[1]:arms[0];
        const joint=n.clone().sub(normal(other.dir)).normalize();
        if(joint.dot(n)>.5)a.side=joint.multiplyScalar(1/joint.dot(n));

      } else if(arms.length>=3) a.cut=Math.min(.69*a.len,radius);
      const mouth=p.clone().addScaledVector(a.dir,a.cut);
      a.left=offset(mouth,a.side,a.half);a.right=offset(mouth,a.side,-a.half);
    }
    if(arms.length===1) {
      // Meet the adjoining street's width and cross section on its own end line.
      const arm=arms[0], endId=arm.f.walkPath.find(id=>Math.hypot(walkways.nodes[id][0]-p.x,walkways.nodes[id][1]-p.z)<.002);
      const joins=walkways.roads.filter(row=>!isFlcCarriageway(row[2]) && row[3].includes(endId));
      const next=joins.find(row=>row[0]==="minor") || joins[0];
      if(next) {
        const [kind,bridge,site,ids]=next, i=ids.indexOf(endId);
        const [x,z]=walkways.nodes[ids[i===0?1:i-1]], dir=new T.Vector3(x-p.x,0,z-p.z).normalize();
        const n=normal(dir);
        if(n.dot(arm.side)<0)n.negate();
        const profile=roadProfile(kind,bridge,site);
        // The original lake walk is constructed in a survey frame (4.1 pixels at .85 m).
        arm.half=site==="zjg-lake-walk"?4.1*.85/2:profile.width/2;
        arm.side=n;
        arm.left=offset(p,n,arm.half);arm.right=offset(p,n,-arm.half);
        if(site==="")arm.endColor=profile.color;
      }
    }
    if(arms.length<3) continue;
    arms.sort((a,b)=>Math.atan2(a.dir.z,a.dir.x)-Math.atan2(b.dir.z,b.dir.x));
    const f=register("route",arms.length>=4?"天目路四岔口":"天目路与宜山环路桥头",mapPoint(p),source);
    f.site="flc-riverbank";
    // Revisit the common node between arms so picking a corner follows the closest real edge.
    const near=[];
    let center;
    for(const arm of arms) {
      const ids=arm.f.walkPath;
      const i=ids.findIndex(id=>Math.hypot(walkways.nodes[id][0]-p.x,walkways.nodes[id][1]-p.z)<.002);
      if(i<0) continue;
      center=ids[i];
      for(const j of [i-1,i+1]) if(j>=0 && j<ids.length) {
        const [x,z]=walkways.nodes[ids[j]],dx=x-p.x,dz=z-p.z;
        if(dx*arm.dir.x+dz*arm.dir.z>.995*Math.hypot(dx,dz)) near.push(ids[j]);
      }
    }
    if(near.length) f.walkPath=near.flatMap(n=>[center,n,center]);
    f.walkPickRadius=radius+4;
    const ring=[];
    arms.forEach((a,i)=>{
      const next=arms[(i+1)%arms.length],curve=roundedCorner(a,next);
      ring.push(a.right,...curve.slice(0,-1));
      for(let j=1;j<curve.length;j++){
        const u=curve[j-1],v=curve[j];
        const tangent=v.clone().sub(u).setY(0).normalize();
        const out=normal(tangent).negate();
        segmentSides(f,u,v,out,out,false,add);
      }
    });
    add(f,asphalt,top(ring),"asphalt");
  }
  for(const {from:a,to:b,f,bridge,station,len} of segments) {
    if(a.endColor || b.endColor) {
      // A short resurfacing transition meets the older campus-road material.
      const count=Math.max(3,Math.ceil(len/2));
      for(let i=0;i<count;i++) {
        const t=i/count,u=(i+1)/count,distance=(a.endColor?(t+u)/2:1-(t+u)/2)*len;
        const color=new T.Color(a.endColor || b.endColor).lerp(new T.Color(asphalt),Math.min(1,distance/8));
        add(f,color.getHex(),quad(a.left.clone().lerp(b.right,t),a.right.clone().lerp(b.left,t),
          a.right.clone().lerp(b.left,u),a.left.clone().lerp(b.right,u)),"asphalt");
      }
    } else add(f,asphalt,quad(a.left,a.right,b.left,b.right),"asphalt");
    segmentSides(f,a.left,b.right,a.side,b.side.clone().negate(),bridge,add);
    segmentSides(f,a.right,b.left,a.side.clone().negate(),b.side,bridge,add);
    const midA=a.left.clone().lerp(a.right,.5), midB=b.right.clone().lerp(b.left,.5);
    const usable=len-a.cut-b.cut;
    for(let t=-(station+a.cut)%8;t<usable;t+=8) {
      const from=Math.max(t,0),to=Math.min(t+2.6,usable);
      if(to-from<.15)continue;
      const u=midA.clone().lerp(midB,from/usable),v=midA.clone().lerp(midB,to/usable),n=normal(a.dir);
      if(f.site==="flc-riverbank" && v.distanceTo(end)<6) continue;
      add(f,0xe2dcc7,quad(offset(u,n,-.075,.013),offset(u,n,.075,.013),offset(v,n,.075,.013),offset(v,n,-.075,.013)));
    }
  }
}

// Cut joint lines at every crossing of the irregular apron boundary. This keeps
// the masonry grid within its actual footprint, including the recessed bays.
function jointRuns(ring,axis,spacing,paint) {
  const across=axis==="x"?"z":"x", levels=ring.map(p=>p[axis]);
  const low=Math.min(...levels), high=Math.max(...levels);
  for(let station=Math.ceil(low/spacing)*spacing;station<high;station+=spacing) {
    const hits=[];
    ring.forEach((a,i)=>{
      const b=ring[(i+1)%ring.length];
      if((a[axis]<=station)===(b[axis]<=station))return;
      const t=(station-a[axis])/(b[axis]-a[axis]);
      hits.push(a[across]+(b[across]-a[across])*t);
    });
    hits.sort((a,b)=>a-b);
    for(let i=1;i<hits.length;i+=2) {
      const lo=hits[i-1]+.05,hi=hits[i]-.05;
      if(hi<=lo)continue;
      const point=(s,k)=>new T.Vector3(axis==="x"?s:k,.302,axis==="x"?k:s);
      paint(quad(point(station-.034,lo),point(station+.034,lo),point(station+.034,hi),point(station-.034,hi)));
    }
  }
}

function addRiverForecourt(roads,register,add) {
  const walks=roads.filter(r=>r.site==="flc-forecourt");
  const yard=register("route","未来学习中心 · 临河前庭",mapPoint(worldPoint([565,606])),source);
  yard.site="flc-forecourt";
  // Only graph edges are eligible for an approach, including the two cut-ins at the road.
  yard.walkPath=walks.flatMap(r=>r.ids);
  yard.walkPickRadius=9;
  add(yard,0xc6bcae,top(plazaOutline.map(p=>p.clone().setY(.29))),"slab");
  for(const axis of ["x","z"])jointRuns(plazaOutline,axis,3.25,coords=>add(yard,0xb4aa9d,coords));

  // These two shallow recesses lie between the building's projecting wings.
  // The gridded hardscape terminates at their edges.
  const planting=register("cover","未来学习中心 · 临墙绿带",mapPoint(worldPoint([563,596])),source);
  for(const outline of [
    [[534,589.7],[594.4,590.1],[591.7,598.7],[543.4,597.6]],
    [[639.5,590.2],[682.8,590.5],[675.7,596.5],[643.2,597.2]],
  ]) add(planting,0x9bab83,top(outline.map(p=>worldPoint(p,.135))));

  // There is a wide verge between Tianmu Road and the water. The bank surface
  // sits below the water mesh so its measured silhouette remains authoritative.
  const bank=register("cover","天目路 · 河岸草坡",mapPoint(worldPoint([412,658])),source);
  const innerEdge=[[106,636],[215,636],[398,638],[553,641],[612,640],[649,632],[693,622],[730,603],[759,589],[800,595]];
  const bankShape=[...innerEdge,...survey.riverNorthBankAerial.slice().reverse()];
  add(bank,0xa0b390,top(bankShape.map(p=>worldPoint(p,.027))));

  for(const {ids,path,profile} of walks) {
    const f=register("route","未来学习中心 · 门前步道",mapPoint(path[0]),source);
    f.site="flc-forecourt"; f.walkPath=ids; f.walkPickRadius=4;
    for(let i=1;i<path.length;i++) {
      const a=path[i-1],b=path[i],delta=b.clone().sub(a).setY(0);
      const len=delta.length(), n=normal(delta.normalize()), half=profile.width/2;
      const count=Math.ceil(len/.36);
      for(let j=0;j<count;j++) {
        const u=a.clone().lerp(b,j/count),v=a.clone().lerp(b,(j+1)/count);
        const mid=u.clone().lerp(v,.5);
        if([u,mid,v].every(p=>insideRing([p.x,p.z],plazaRing))) continue;
        const inCarriageway=p=>streetsForTrees.some(({ax,az,dx,dz,len2,half,vehicle})=>{
          if(!vehicle)return false;
          const t=Math.max(0,Math.min(1,((p.x-ax)*dx+(p.z-az)*dz)/len2));
          return Math.hypot(p.x-ax-dx*t,p.z-az-dz*t)<half-.8;
        });
        if([u,mid,v].every(inCarriageway))continue;
        u.y=flcFootHeight(u.x,u.z)-.003; v.y=flcFootHeight(v.x,v.z)-.003;
        add(f,0xc8c1b3,quad(offset(u,n,-half),offset(u,n,half),offset(v,n,half),offset(v,n,-half)),"slab");
      }
    }
  }
}
