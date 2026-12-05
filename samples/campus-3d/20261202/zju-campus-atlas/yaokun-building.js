// 尧坤楼 south of the Yuhu forecourt. All plan points share the dining hall's north-up frame.
// The satellite roof and the school's oblique map resolve different features: a low service
// deck inside the pitched perimeter, and four projecting hoods on the south elevation.
import { Color, Vector3 } from "three";
import { MeshDraft } from "./mesh-draft.js";
import { yuhuPoint, yuhuRoofSeam } from "./yuhu-site.js";

const [westSeam, eastSeam] = yuhuRoofSeam;
const ridgeSeam = westSeam.map((value, k) => (value + eastSeam[k]) / 2);
const outer = [[304,479], [469,480], westSeam, eastSeam, [718,610], [575,598], [300,595]];
const ridge = [[329,498], [468,500], ridgeSeam, ridgeSeam, [693,588], [575,576], [328,574]];
const inner = [[345,520], [461,524], [630,456], [644,452], [668,567], [575,551], [346,554]];
const eave = 9.80;
const crown = 11.35;
const innerEave = 9.45;
const deck = 7.62;
const xyz = (uv, y) => yuhuPoint(uv, y).toArray();
const between = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);

function roof(d) {
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    const r0 = xyz(ridge[i], crown), r1 = xyz(ridge[j], crown);
    const a0 = xyz(outer[i], eave), a1 = xyz(outer[j], eave);
    const b0 = xyz(inner[i], innerEave), b1 = xyz(inner[j], innerEave);
    if (i !== 2) {
      d.quad("街廓外坡瓦面", [0x586975,0x51636e,0,0x61707b,0x53616c,0x53616c,0x52616a][i], a0, a1, r1, r0);
      d.quad("檐下褐色封边",0x554340, a0,a1,xyz(outer[j],eave-.24),xyz(outer[i],eave-.24));
      d.rod("灰瓦压脊",0x6c7880,r0,r1,.10);
      const n = Math.floor(yuhuPoint(outer[i]).distanceTo(yuhuPoint(outer[j])) / 1.15);
      for (let tile = 1; tile < n; tile++) {
        const t = tile / n;
        const a = between(a0,a1,t), b = between(r0,r1,t);
        a[1] += .022;
        b[1] += .022;
        // Use narrow ribbons so the repeated roof texture stays inexpensive at street level.
        d.quad("瓦面纵缝",0x66747c,a,b,between(r0,r1,t+.0016),between(a0,a1,t+.0016));
      }
    }
    d.quad("内坡瓦面",0x687580,r0,r1,b1,b0);
    d.quad("低屋面围护",0x8a7970,b0,b1,xyz(inner[j],deck),xyz(inner[i],deck));
  }
  d.flat("内侧低位设备屋面",0x98958b,inner.map(p => {
    const {x,z} = yuhuPoint(p);
    return [x,z];
  }),deck);

  function boxAt(name,color,uv,w,l,y,h) {
    const {x,z} = yuhuPoint(uv);
    d.box(name,color,x-w/2,x+w/2,y,y+h,z-l/2,z+l/2);
  }
  // The three clusters are visible from above. Equipment type and unit sizes are schematic.
  for (const [u,v,count] of [[357,534,4],[405,538,2],[456,537,5]]) {
    for (let n=0; n<count; n++) {
      const loc=[u+n*4.8,v];
      boxAt("成组屋面机座",0x626a69,loc,.98,2.62,deck,.14);
      boxAt("设备浅灰防护罩",0xc0c1b6,loc,.88,2.25,deck+.14,.55);
      boxAt("设备进风口",0x687575,loc,.56,1.67,deck+.69,.025);
    }
  }
  for (const [u,v] of [[562,498],[580,502],[583,525]]) {
    const p=xyz([u,v],deck+.10), q=xyz([u,v],deck+.76);
    d.rod("东端圆形通风机座",0x8b928c,p,q,.64,12);
    const {x,z} = yuhuPoint([u,v]);
    const ring = Array.from({length:12},(_,i) => [x+.65*Math.cos(i*Math.PI/6),z+.65*Math.sin(i*Math.PI/6)]);
    d.flat("圆形防雨风帽",0xb7b7a9,ring,deck+.77);
  }
}

function facade(d,i) {
  const start = yuhuPoint(outer[i]), end = yuhuPoint(outer[(i+1)%outer.length]);
  const length = start.distanceTo(end);
  const dx = (end.x-start.x)/length, dz = (end.z-start.z)/length;
  const p = (s,y,offset) => [start.x+s*dx+offset*dz,y,start.z+s*dz-offset*dx];
  const face = (name,color,l,r,low,high,off) =>
    d.quad(name,color,p(l,low,off),p(r,low,off),p(r,high,off),p(l,high,off));
  function solid(name,color,l,r,low,high,front,back) {
    face(name,color,l,r,low,high,front);
    const reveal = new Color(color).multiplyScalar(.48).getHex();
    d.quad(name,color,p(l,high,front),p(r,high,front),p(r,high,back),p(l,high,back));
    d.quad(name,reveal,p(l,low,back),p(l,low,front),p(l,high,front),p(l,high,back));
    d.quad(name,reveal,p(r,low,front),p(r,low,back),p(r,high,back),p(r,high,front));
    d.quad(name,color,p(l,low,back),p(r,low,back),p(r,low,front),p(l,low,front));
  }
  const plaza = i<=1, sidewalk = i===3;
  const northEntry = i===0;
  const doorCentre = yuhuPoint([386,481]).sub(start).dot(new Vector3(dx,0,dz));
  // At the common east roof cut the arcade stays open under the eaves. The piers and
  // recessed glazing resume beyond the end of the through passage in the adjacent hall.
  const lo = i===3 ? .35 : 0, hi = i===1 ? length-.35 : length;
  const base = plaza ? 3.36 : 2.87;
  const frontage = sidewalk ? -1.75 : plaza ? -.72 : -.96;
  face("檐下连续暗窗",plaza ? 0x293335 : 0x3e4244,lo,hi,base,eave-.17,plaza ? -.63 : -.81);
  const opening=1.74;
  const panes=northEntry ? [[lo,doorCentre-opening],[doorCentre+opening,hi]] : [[lo,hi]];
  for(const [l,r] of panes) face("首层后退玻璃门窗",0x344249,l,r,.32,base-.15,frontage);
  face("窗内细框带",0x535e5e,lo,hi,base+2.85,base+2.93,-.79);
  face("窗内细框带",0x535e5e,lo,hi,base+4.95,base+5.03,-.79);
  for(const [l,r] of panes) solid("石材低窗台",0x787873,l,r,.22,.43,frontage+.12,frontage);
  solid("砖与石的分界挑沿",plaza?0xa29b90:0x95694f,lo,hi,base-.15,base+.08,-.44,-.99);
  const n = Math.max(2,Math.round(length / (plaza ? 1.62 : 1.91)));
  const spacing = length/n;
  for (let k=0;k<n;k++) {
    const s=(k+.5)*spacing;
    const color=[0xa56952,0xa76b55,0x9d614c,0xac7057][k%4];
    const hw=plaza ? .32 : .43;
    solid("通高竖向砖肋",color,s-hw,s+hw,base+.06,eave-(plaza?1.03:.15),plaza?-.45:-.34,plaza?-.67:-.82);
    if (!(northEntry && Math.abs(s-doorCentre) < opening+.26)) {
      const hw = plaza ? .42 : .24;
      solid(plaza?"广场灰石深窗框":"首层砖柱与壁柱",plaza?0x807f7a:0x92654f,
        s-hw,s+hw,.27,base-.14,sidewalk?-.39:plaza?-.52:-.50,frontage-.01);
    }
  }
  if(plaza) {
    solid("檐底阴影收边",0x525a59,lo,hi,eave-.24,eave-.12,-.48,-.82);
    for(const y of [base+1.87,base+3.67]) {
      face("砖肋后横窗档",0x707d7d,lo,hi,y,y+.09,-.60);
    }
    // Shadow joints split the stone base without drawing a black grid on the whole elevation.
    for (let k=0;k<n;k++) {
      const s=(k+.5)*spacing;
      if(northEntry && Math.abs(s-doorCentre)<opening+.26) continue;
      for(const y of [1.12,2.02,2.92]) face("石柱横向分缝",0x656560,s-.42,s+.42,y,y+.016,-.514);
    }
  }
  if (northEntry) {
    const s=doorCentre;
    face("临广场玻璃门",0x3d5157,s-opening,s+opening,.32,base-.46,-1.16);
    for (const side of [-1,1]) {
      const jamb=s+side*opening;
      solid("石材门洞返边",0x85837a,jamb-.12,jamb+.12,.27,base-.42,-.43,-1.20);
      solid("双扇门拉手",0xaab2ab,s+side*.13-.024,s+side*.13+.024,1.05,1.64,-1.001,-1.14);
    }
    for (const off of [-1.69,-.89,0,.89,1.69]) {
      solid("首层店面黑色门梃",0x303434,s+off-.044,s+off+.044,.32,base-.46,-1.09,-1.17);
    }
    solid("门楣墨绿色横匾",0x43665c,s-1.88,s+1.88,base-.46,base-.14,-.37,-.97);
    face("门楣上沿",0x939892,s-1.88,s+1.88,base-.21,base-.14,-.35);
    solid("入口石门槛",0xb3ada1,s-1.86,s+1.86,.25,.33,-.26,-1.22);
  }

  if (i===4 || i===5) {
    // Four projecting window hoods appear along the long street elevation in the campus plate.
    for (const u of [351,439,538,624]) {
      const startU=outer[i][0], endU=outer[(i+1)%outer.length][0];
      if (u>=startU || u<=endU) continue;
      const s=length*(u-startU)/(endU-startU), half=3.2;
      solid("南立面外挑陶色窗罩",0xbb7858,s-half,s+half,5.35,5.70,1.05,-.53);
      face("挑窗深色玻璃",0x3d4b4d,s-half+.2,s+half-.2,4.10,5.35,.26);
      for (const x of [s-half,s+half-.21]) {
        solid("挑窗侧框",0xa25f44,x,x+.21,4.05,5.43,.49,-.48);
      }
      solid("挑窗下槛",0xb77454,s-half,s+half,3.96,4.13,.52,-.48);
    }
  }
}

export function buildYaokun(f,parent,context) {
  const d = new MeshDraft((x,y,z) => new Vector3(x,y,z));
  for (let i=0; i<outer.length; i++) {
    if (i!==2) facade(d,i);
  }
  roof(d);
  d.finish(parent,context,f);
  parent.userData.architecture = "广场侧以灰石门框和竖向砖肋分出上下两段，南侧有四处外挑窗罩。折翼包围低位设备屋面，东侧屋脊接入玉湖餐厅。";
  parent.userData.heightBasis = "校图记载五层。檐口、设备屋面高度和门窗间距按照片与校图估算。";
  parent.userData.reference = "https://map.zju.edu.cn/upload/entity/thumb/X38n_b%281%29.jpg";
  context.entranceViews.set(f.id, {
    center:yuhuPoint([493,501],4.8),
    look:new Vector3(-.86,.63,-.68).normalize(),
    width:107,minHeight:65,distance:6500
  });
  return true;
}
