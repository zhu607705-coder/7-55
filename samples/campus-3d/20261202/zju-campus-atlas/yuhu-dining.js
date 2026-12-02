// The university's 2019 exterior, elevated view and gallery photographs are
// published together at https://www.thepaper.cn/newsDetail_forward_5187261 .
import { Vector3 } from "three";
import { MeshDraft } from "./mesh-draft.js";
import { yuhuPoint, yuhuRoofSeam } from "./yuhu-site.js";

const low = .36, gallery = 4.95, eaves = 9.8, ridge = 11.35, deck = 9.43;
const clay = 0xb66447, lightClay = 0xbc7254, shadeClay = 0x914c3c;
const stone = 0x655f5c, glass = 0x526874, frame = 0x394751;
const tile = 0x506172, edging = 0x414c58, zinc = 0x89959b;
const [courtSeam, streetSeam] = yuhuRoofSeam;

// Across-ridge sections of the U-shaped metal roof in the north-up aerial.
// The last section is shared with the Yaokun roof, above the east passage.
const sections = [
  [[275,344],[319,359]], [[283,327],[332,343]], [[294,312],[341,321]],
  [[303,105],[345,149]], [[358,105],[400,149]], [[361,70],[403,96]],
  [[635,80],[594,102]], [[632,231],[589,211]], [[622,233],[581,207]],
  [[622,300],[579,302]], [[640,354],[592,348]], [streetSeam,courtSeam],
];
const courtFaces = [[592,348],[493,370],[332,343]];

const ringXZ = points => points.map(p => [p.x, p.z]);
const midpoint = (a, b) => a.clone().lerp(b, .5);
const atHeight = (p, y) => [p.x, y, p.z];
const uvAt = (u, v, y) => yuhuPoint([u,v], y).toArray();

function foldedRoof(d) {
  for (let i = 1; i < sections.length; i++) {
    const [a, b] = sections[i - 1].map(p => yuhuPoint(p));
    const [c, e] = sections[i].map(p => yuhuPoint(p));
    const p = midpoint(a,b), q = midpoint(c,e);
    for (const [outer, next, color] of [[a,c,tile],[b,e,0x62717c]]) {
      d.quad("连续折面金属屋盖",color,atHeight(outer,eaves),atHeight(next,eaves),atHeight(q,ridge),atHeight(p,ridge));
      d.quad("深灰檐口包边",edging,atHeight(outer,eaves-.23),atHeight(next,eaves-.23),atHeight(next,eaves),atHeight(outer,eaves));
      const seams = Math.ceil(outer.distanceTo(next) / .64);
      for (let j = 1; j < seams; j++) {
        const t = j / seams;
        d.rod("站缝金属屋面板肋",0x71808a,atHeight(outer.clone().lerp(next,t),eaves+.013),
          atHeight(p.clone().lerp(q,t),ridge+.013),.038,4);
      }
    }
    d.quad("折檐下陶色吊顶",0xb16c50,atHeight(a,eaves-.23),atHeight(c,eaves-.23),
      atHeight(e,eaves-.23),atHeight(b,eaves-.23));
    d.rod("屋盖脊线",edging,atHeight(p,ridge+.008),atHeight(q,ridge+.008),.072,5);
  }
  // The deep grey roof runs along three sides. The courtyard has its own
  // shallow parapet, visible between the two ends of the roof.
  const core = sections.slice(1,11).map(s => yuhuPoint(s[1]));
  core.push(yuhuPoint(courtFaces[1]));
  d.flat("餐厅中央平屋面",0xd6d2ca,ringXZ(core),deck);
  const parapet = [sections[10][1],courtFaces[1],sections[1][1]];
  for (let i = 1; i < parapet.length; i++) {
    const a = yuhuPoint(parapet[i-1]), b = yuhuPoint(parapet[i]);
    d.quad("广场折面女儿墙",lightClay,atHeight(a,deck-.65),atHeight(b,deck-.65),atHeight(b,deck+.34),atHeight(a,deck+.34));
    d.rod("广场女儿墙压顶",edging,atHeight(a,deck+.34),atHeight(b,deck+.34),.12,4);
  }
  for (let i = 1; i < core.length - 1; i++) {
    d.quad("内坡收水槽侧边",0x8a8b86,atHeight(core[i-1],deck),atHeight(core[i],deck),
      atHeight(core[i],eaves),atHeight(core[i-1],eaves));
  }
}

function roofPlant(d) {
  // Sloping rectangular panels occupy two banks and a transverse row around
  // the central plant. The source photographs do not identify their purpose.
  for (const [u,v,columns,rows] of [[346,161,5,4],[516,161,4,4],[380,269,13,1]]) {
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const x = u + column * 12.7, z = v + row * 25.6;
        const width = 11.9, length = 18.6;
        const a = uvAt(x,z,deck+1.29), b = uvAt(x+width,z,deck+1.29);
        const c = uvAt(x+width,z+length,deck+.20), e = uvAt(x,z+length,deck+.20);
        d.quad("天面斜列矩形板", ((column+row)%3) ? 0xb5bfbd : 0x9fadb1, a,b,c,e);
        d.rod("矩形板上缘",0xdde1d9,a,b,.042,4);
        d.quad("矩形板后支架",zinc,uvAt(x,z,deck),uvAt(x+width,z,deck),b,a);
      }
    }
  }
  function box(name,color,x0,x1,y0,y1,z0,z1) {
    const a = yuhuPoint([x0,z0]), b = yuhuPoint([x1,z1]);
    d.box(name,color,a.x,b.x,y0,y1,a.z,b.z);
  }
  for (const [x,z,w,l,h] of [[419,205,41,43,2.85],[474,208,28,48,2.55],[375,302,88,12,1.0],[495,307,20,16,.92]]) {
    box("内屋面突出设备间",0x9b9d97,x,x+w,deck,deck+h,z,z+l);
    box("设备间金属压顶",0xc1c4ba,x-1,x+w+1,deck+h,deck+h+.16,z-1,z+l+1);
    box("设备间检修门",0x616b70,x+3,x+9,deck+.12,deck+Math.min(h,1.95),z+l,z+l+.47);
  }
  for (const [u,v,columns,rows] of [[405,116,6,3],[468,125,4,2],[526,114,2,3]]) {
    for (let j=0; j<rows; j++) for (let i=0; i<columns; i++) {
      const x=u+i*7.7,z=v+j*11.0, base=yuhuPoint([x+2.9,z+3.8]);
      box("屋面通风机组",0x99a59c,x,x+6.3,deck,deck+1.1,z,z+8.8);
      const ring = Array.from({length:8},(_,k)=>[base.x+.51*Math.cos(k*Math.PI/4),base.z+.51*Math.sin(k*Math.PI/4)]);
      d.flat("机组风口",0x59676a,ring,deck+1.12);
    }
  }
}

// Along-edge coordinates in metres; positive depth points toward the hall.
function elevation(a, b) {
  const base = yuhuPoint(a), end = yuhuPoint(b);
  const axis = end.clone().sub(base).normalize();
  const d = new MeshDraft((x,y,z) => new Vector3(base.x+axis.x*x-axis.z*z, y, base.z+axis.z*x+axis.x*z));
  return {d, length: base.distanceTo(end)};
}

function glazing(d, name, width, bottom, top, depth, panes, doors = []) {
  const pitch = width / panes;
  for (let i=0; i<panes; i++) {
    const x=i*pitch, door=doors.includes(i);
    d.quad(name,door?0x3e5059:glass,[x,bottom,depth],[x+pitch,bottom,depth],[x+pitch,top,depth],[x,top,depth]);
    d.box("窗间金属竖梃",frame,x,x+.075,bottom,top,depth-.075,depth);
    if (door) {
      d.box("门扇中梃",frame,x+pitch*.5-.032,x+pitch*.5+.032,bottom,bottom+2.54,depth-.11,depth);
      d.box("入口握把",0xb9bab1,x+pitch*.5+.12,x+pitch*.5+.16,bottom+.88,bottom+1.36,depth-.17,depth-.105);
      d.box("门扇上亮框",frame,x,x+pitch,bottom+2.52,bottom+2.6,depth-.08,depth);
    }
  }
  for(let y=bottom+1.68; y<top-.18; y+=1.62) {
    // Door leaves stay clear of window transoms.
    if(y<bottom+2.6 && doors.length) continue;
    d.box("幕墙水平分格",frame,0,width,y,y+.065,depth-.065,depth);
  }
}

function courtGallery(d, length, bays) {
  const recess = 4.05, bay=length/bays;
  glazing(d,"广场廊下玻璃门厅",length,low,gallery-.24,recess,bays*2,
    [Math.floor(bays*.5)*2,Math.floor(bays*.5)*2+1]);
  glazing(d,"二层廊内玻璃门窗",length,gallery+.03,deck-.47,recess,bays*2,[2,3]);
  d.box("广场柱廊首层地面",0xb5a59a,0,length,low-.08,low,.05,recess+.08);
  d.box("二层开敞走廊楼板",0xaf7b63,0,length,gallery-.30,gallery,.05,recess+.08);
  d.box("上层柱廊陶色吊顶",0xbb7856,0,length,deck-.56,deck-.39,.12,recess+.08);
  d.box("二层外沿陶板梁",clay,0,length,gallery-.53,gallery+.08,.10,.63);
  for(let i=0; i<=bays; i++) {
    const left=Math.max(.0,i*bay-.4),right=Math.min(length,i*bay+.4);
    d.box("廊柱深灰石材柱脚",stone,left,right,low,gallery*.72,.28,1.19);
    d.box("陶板柱与二层方柱",clay,left,right,gallery*.72,deck-.38,.28,1.19);
    if(i===bays) continue;
    const l=i*bay+.41,r=(i+1)*bay-.41;
    for (const x of [i*bay, (i+.5)*bay]) {
      d.box("柱廊吊顶横缝",shadeClay,x,x+.04,deck-.575,deck-.55,.16,recess);
    }
    d.quad("露廊灰蓝玻璃栏板",0x83999e,[l,gallery+.11,.54],[r,gallery+.11,.54],[r,gallery+.87,.54],[l,gallery+.87,.54]);
    d.box("玻璃栏板扶手",frame,l,r,gallery+.89,gallery+.95,.49,.6);
    d.box("廊栏竖夹",stone,(l+r)/2-.035,(l+r)/2+.035,gallery+.10,gallery+.93,.49,.60);
  }
}

function slotWall(d,length,count,service = false) {
  const bay=length/count;
  glazing(d,"竖向窄窗与内退暗面",length,low,eaves-.36,.54,count);
  for(let i=0; i<count; i++) {
    const x=i*bay, w=bay*(service ? .70 : .59);
    d.box("连续陶板竖肋",i%4===1?lightClay:clay,x,x+w,low,eaves-.28,.13,.64);
    if(service && i===count-2) {
      d.box("后勤侧设备门",0x616563,x+.10,x+w-.12,low,3.22,.048,.13);
    }
    for(let j=0; j<5; j++) {
      const y=6.72+j*.30;
      d.box("窄窗高位通风百叶",0x4d5151,x+w,x+bay,y,y+.12,.29,.55);
    }
  }
}

function eastPortal(d,width) {
  glazing(d,"东入口通高玻璃幕墙",width,low,eaves-.45,2.13,9,[0,1,7,8]);
  d.box("门厅外浅石台",0xc8c5b9,0,width,low-.05,low+.04,-.16,2.16);
  for(const x of [0,width-.78]) d.box("东门整高陶板墙垛",clay,x,x+.78,low,eaves-.30,.18,2.20);
}

function exteriorStairs(d,width) {
  const start=.34, run=8.45, n=29, rise=gallery-low;
  const side=.30, escalators=Math.min(width*.48,4.40), clear=width-escalators-.8;
  for(let i=0;i<n;i++) {
    const z=start+run*i/n, end=start+run*(i+1)/n, y=low+rise*(i+1)/n;
    d.box("室外大台阶",0xc2beb5,side,side+clear,low-.02,y,z,end);
    d.box("双扶梯黑色踏板",0x3a4142,side+clear+.22,width-.34,low-.025,y-.006,z,end);
    d.box("自动扶梯踏鼻",0x7f8581,side+clear+.23,width-.35,y-.005,y+.018,z,z+.045);
  }
  for(const x of [side+clear*.45,side+clear*.9]) {
    d.rod("石阶金属扶手",0x848c8b,[x,low+.89,start],[x,gallery+.89,start+run],.052,6);
    for(const t of [.04,.36,.68,.98]) {
      const y=low+rise*t,z=start+run*t;
      d.rod("石阶扶手立柱",0x808985,[x,y,z],[x,y+.89,z],.040,5);
    }
  }
  for(const x of [side+clear+.18,(side+clear+width-.12)*.5,width-.27]) {
    d.quad("自动扶梯斜向护板",0xa9c2c0,[x,low+.08,start],[x,gallery+.08,start+run],
      [x,gallery+.92,start+run],[x,low+.92,start]);
    d.rod("自动扶梯深色扶带",0x373f41,[x,low+.93,start],[x,gallery+.93,start+run],.072,6);
  }
  for(const x of [0,width-.32]) d.box("扶梯井陶色侧墙",clay,x,x+.32,low,eaves-.29,.15,start+run+1.8);
  d.box("楼梯上平台",0xb19a89,.2,width-.2,gallery-.32,gallery,start+run,start+run+2);
  const back = start+run+1.78, soffit = eaves-.39;
  glazing(d,"扶梯上层入口",width,gallery,soffit,back,6,[1,2,3,4]);
  d.box("梯厅陶板顶棚",0xb16c50,.18,width-.18,soffit,soffit+.1,.26,back);
  for (let z=.68; z<back; z+=1.38) {
    d.box("梯厅陶板拼缝",shadeClay,.20,width-.20,soffit-.022,soffit,z,z+.04);
  }
}

export function buildYuhuDining(f,parent,context) {
  if(f.id!=="1150") return false;
  const d=new MeshDraft((x,y,z)=>new Vector3(x,y,z));
  foldedRoof(d);
  roofPlant(d);
  const pier = yuhuPoint([653,404]);
  d.box("广场东口独立陶柱",clay,pier.x-.55,pier.x+.55,low,eaves-.18,pier.z-.65,pier.z+.65);
  d.finish(parent,context,f);
  function face(a,b,draw) {
    const wall=elevation(a,b);
    draw(wall.d,wall.length);
    wall.d.finish(parent,context,f);
  }
  // Opposite the plaza the service wing has close, deep slots; the street
  // elevation then opens up successively into a glazed hall and stair portal.
  for(let i=1;i<=7;i++) {
    const a=sections[i-1][0], b=sections[i][0];
    face(a,b,(wall,w)=>slotWall(wall,w,Math.max(2,Math.round(w/2.22)),i<7));
  }
  face(sections[7][0],sections[8][0],(wall,w)=>wall.box("通高玻璃厅转角陶板",clay,0,w,low,eaves-.22,.18,.92));
  face(sections[8][0],sections[9][0],eastPortal);
  face(sections[9][0],sections[10][0],exteriorStairs);
  face(courtFaces[0],courtFaces[1],(wall,w)=>courtGallery(wall,w,4));
  face(courtFaces[1],courtFaces[2],(wall,w)=>courtGallery(wall,w,7));
  face(sections[0][1],sections[0][0],(wall,w)=>wall.box("广场西端砖红山墙",clay,0,w,low,eaves-.22,.22,.98));
  face(sections[1][1],sections[0][1],(wall,w)=>wall.box("柱廊西端进深墙",shadeClay,0,w,low,eaves-.23,.16,.82));
  const center = yuhuPoint([480,295],6);
  context.entranceViews.set(f.id,{
    center, look:new Vector3(.96,.51,.63).normalize(),width:125,minHeight:62,distance:6300,
  });
  parent.userData.architecture = "东侧金属折檐下，双扶梯与石阶并列，旁边是通高玻璃门厅和竖向陶板肋。南侧两层开敞柱廊朝向尧坤楼广场，折檐跨过东口。";
  parent.userData.heightBasis = "两层餐饮空间据学校后勤服务指南，东立面、广场柱廊及屋顶设备参照学校实景照片。标高、后勤面开口与构件尺寸为估算。";
  return true;
}
