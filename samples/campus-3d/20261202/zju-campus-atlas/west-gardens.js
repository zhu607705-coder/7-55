import * as T from "three";
import { libraryPlazaAxis } from "./landmarks.js";
import { MeshDraft } from "./mesh-draft.js";
import yuhuCourt from "./details/yuhu-forecourt.json";
import { yuhuPoint } from "./yuhu-site.js";

// Measured in fractions of tree height. Limbs narrow out to twigs; the leaves collect along
// those twigs, leaving holes between sprays through which the upper windows remain visible.
function forecourtTree(mesh, x, z, height, phase) {
  const leanX=.045+.037*Math.cos(phase), leanZ=-.064+.058*Math.sin(phase);
  const d=mesh.local((u,y,v)=>[x+(u+leanX*y)*height,.48+y*height,z+(v+leanZ*y)*height]);
  let seed=(phase*123457)>>>0;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  function limb(a,b,r0,r1) {
    const v=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const u=new T.Vector3().crossVectors(v,Math.abs(v.y)>.93?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize();
    const w=new T.Vector3().crossVectors(v,u);
    const at=(p,r,k)=>p.map((val,i)=>val+r*(u.getComponent(i)*Math.cos(k*Math.PI/3)+w.getComponent(i)*Math.sin(k*Math.PI/3)));
    for(let k=0;k<6;k++)d.quad("树池乔木分叉枝干",[0x514d40,0x615c4b,0x514f42,0x635e51,0x706956,0x625d4d][k],
      at(a,r0,k),at(a,r0,k+1),at(b,r1,k+1),at(b,r1,k));
  }
  function tuft(p,angle,scale,shades) {
    const rings=[[-.51,.38],[-.08,.91],[.18,.94],[.48,.54]].map(([h,r],i)=>Array.from({length:8},(_,k)=>{
      const a=(k+.10*i)*2*Math.PI/8, u=Math.cos(a)*r*(.77+.26*random())*(k%2?.81:1.14), v=Math.sin(a)*r*(.52+.29*random())*(k%2?.77:1.12);
      return [p[0]+scale*(u*Math.cos(angle)-v*Math.sin(angle)),p[1]+scale*(h*.47+random()*.13),p[2]+scale*(u*Math.sin(angle)+v*Math.cos(angle))];
    }));
    const poles=[[p[0],p[1]-.27*scale,p[2]],[p[0]+scale*.13,p[1]+scale*.34,p[2]]];
    for(let k=0;k<8;k++){
      const j=(k+1)%8;
      d.quad("乔木枝端叶团",shades[0],rings[0][k],rings[0][j],rings[1][j],rings[1][k]);
      d.quad("乔木枝端叶团",shades[1],rings[1][k],rings[1][j],rings[2][j],rings[2][k]);
      d.quad("乔木枝端叶团",shades[1],rings[2][k],rings[2][j],rings[3][j],rings[3][k]);
      d.triangle("乔木树冠亮面",shades[2],d.frame(...rings[3][k]),d.frame(...rings[3][j]),d.frame(...poles[1]));
      d.triangle("乔木叶团底面",shades[0],d.frame(...rings[0][j]),d.frame(...rings[0][k]),d.frame(...poles[0]));
    }
  }
  const knee=[.021,.27,-.008],fork=[-.009,.45,.018],lead=[.021,.71,-.033];
  limb([0,0,0],knee,.036,.031);limb(knee,fork,.031,.024);limb(fork,lead,.023,.013);
  const greens=[[0x354c38,0x536b46,0x668154],[0x40583c,0x5e764d,0x748855],[0x39513c,0x486749,0x638052]];
  for(let i=0;i<10;i++){
    const a=phase+i*2.4+.20*random(), anchor=i<5?fork:lead;
    const spread=(i<5?.30:.19)+.12*random(), h=(i<5?.64:.85)+.14*random();
    const tip=[Math.cos(a)*spread,h,Math.sin(a)*spread], joint=[tip[0]*.53,h-.12-random()*.06,tip[2]*.53];
    limb(anchor,joint,i<5?.016:.011,.009);limb(joint,tip,.009,.0035);
    for(let j=0;j<4;j++){
      const dir=a+(j%2?1:-1)*(.55+.8*random());
      const reach=.085+.072*random(), cy=h-.05+j*.026+random()*.06;
      const end=[tip[0]+Math.cos(dir)*reach,cy,tip[2]+Math.sin(dir)*reach];
      limb(j%2?joint:tip,end,.005,.0018);
      const span=.079+.049*random();
      tuft(end,dir,span,greens[(i+j)%3]);
      for(const t of [-1,1]){
        const sub=dir+t*.70;
        tuft([end[0]+Math.cos(sub)*span*.82,end[1]+span*.22,end[2]+Math.sin(sub)*span*.82],
          sub,span*.62,greens[(i+j+(t>0?0:1))%3]);
      }
    }
    tuft(tip,a,.11,greens[i%3]);
  }
}

// Stone forecourt and garden circuit located on the same official 0.740835 m/pixel
// tile crop as the hall. Separate meshes keep the garden independent of its buildings.
export function westGardens(context, world) {
  const group = new T.Group();
  group.name = "西区中心湖与求是园";
  const draw = new MeshDraft((x, y, z) =>
    world([-343.8053 + x * 0.740834815, 266.1678 - z * 0.740834815], y), libraryPlazaAxis(world),
  );
  draw.flat(
    "求是园绿地",
    0x9caf82,
    [
      [114, 127],
      [153, 134],
      [192, 154],
      [213, 172],
      [278, 192],
      [335, 214],
      [310, 248],
      [292, 277],
      [269, 280],
      [244, 254],
      [222, 242],
      [171, 228],
      [137, 220],
      [111, 201],
      [98, 177],
    ],
    0.18,
  );
  draw.paved(
    "主殿前院石铺地",
    0xb5b5a9,
    [
      [130, 127],
      [207, 153],
      [172, 207],
      [150, 220],
      [107, 200],
      [104, 178],
    ],
    0.27,
  );
  // The northern portion overlaps the more detailed main-library forecourt (.21 m)
  // and its planted beds (.25 m); keep both visible above this broader garden survey.
  draw.paved(
    "书院广场",
    0xb0b8b4,
    [
      [199, 139],
      [315, 178],
      [301, 198],
      [179, 156],
    ],
    0.195,
  );
  function path(name, points, width, col, h) {
    const curve = new T.CatmullRomCurve3(
      points.map(([x, z]) => new T.Vector3(x, 0, z)),
      false,
      "centripetal",
    );
    const left = [],
      right = [];
    for (let i = 0; i <= 60; i++) {
      const p = curve.getPoint(i / 60),
        v = curve.getTangent(i / 60);
      left.push([p.x - (v.z * width) / 2, h, p.z + (v.x * width) / 2]);
      right.push([p.x + (v.z * width) / 2, h, p.z - (v.x * width) / 2]);
      if (i) draw.quad(name, col, left[i - 1], right[i - 1], right[i], left[i]);
    }
  }
  path(
    "环园步道",
    [
      [113, 135],
      [98, 144],
      [85, 165],
      [89, 194],
      [111, 211],
      [151, 222],
      [179, 225],
      [214, 238],
      [249, 253],
      [294, 264],
      [308, 252],
      [334, 210],
    ],
    4.0,
    0xbfb8a8,
    0.34,
  );
  path(
    "入园步道",
    [
      [334, 210],
      [310, 206],
      [282, 196],
      [247, 188],
      [200, 166],
      [182, 162],
    ],
    4.3,
    0xa9afa5,
    0.35,
  );
  path(
    "临水支径",
    [
      [111, 211],
      [97, 210],
      [78, 202],
      [70, 191],
    ],
    2.4,
    0xd1c8b1,
    0.35,
  );
  const treeBeds = new MeshDraft((x, y, z) => new T.Vector3(x, y, z));
  const trees = new MeshDraft(treeBeds.frame);
  for (const [i, [u, v, halfWidth, halfDepth]] of yuhuCourt.treePits.entries()) {
    const center = yuhuPoint([u, v]);
    const outline = inset => {
      const w = halfWidth * yuhuCourt.frameOrigin[2] - inset;
      const h = halfDepth * yuhuCourt.frameOrigin[2] - inset;
      const corner = .31;
      return [[-w+corner,-h],[w-corner,-h],[w,-h+corner],[w,h-corner],
        [w-corner,h],[-w+corner,h],[-w,h-corner],[-w,-h+corner]].map(([x,z])=>[center.x+x,center.z+z]);
    };
    const rim = outline(0), inner = outline(.27);
    for (const [j, [x, z]] of rim.entries()) {
      const next = (j+1) % rim.length, [nx, nz] = rim[next];
      const [ix, iz] = inner[j], [jx, jz] = inner[next];
      treeBeds.quad("树池侧石", 0x898878, [x,.25,z], [nx,.25,nz], [nx,.57,nz], [x,.57,z]);
      treeBeds.quad("石缘压顶", 0xa7a38d, [x,.57,z], [nx,.57,nz], [jx,.57,jz], [ix,.57,iz]);
      treeBeds.quad("石缘内口", 0x828878, [ix,.57,iz], [jx,.57,jz], [jx,.48,jz], [ix,.48,iz]);
    }
    treeBeds.flat("树池腐殖土", 0x605c46, inner, .48);
    const halfX = halfWidth*yuhuCourt.frameOrigin[2]-.38, halfZ = halfDepth*yuhuCourt.frameOrigin[2]-.38;
    // A continuous low hedge inside the coping. Overlapping, angular sprays break the upper edge;
    // each one has a sloped shoulder, so it still reads as planted ground from a moving eye.
    const cols=Math.max(3,Math.round(2*halfX/.52)), rows=Math.max(2,Math.round(2*halfZ/.58));
    const greens=[0x6a774d,0x768050,0x727c4d,0x606e47,0x7c8556];
    for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
      const phase=i*2.47+col*4.79+row*1.73;
      const cx=center.x+halfX*((col+.5+.12*Math.sin(phase))/cols*2-1);
      const cz=center.z+halfZ*((row+.5+.12*Math.cos(phase))/rows*2-1);
      const rx=halfX/cols*1.20, rz=halfZ/rows*1.19;
      const crown=[cx+rx*.13,.66+.07*Math.sin(phase),cz+rz*.14];
      const ring=Array.from({length:7},(_,k)=>{
        const a=k*Math.PI*2/7+phase, r=.89+.11*Math.sin(phase+2*k);
        return [cx+rx*r*Math.cos(a),.52+.028*Math.cos(phase+k),cz+rz*r*Math.sin(a)];
      });
      for(let k=0;k<7;k++) treeBeds.triangle("树池低灌叶丛",greens[(col*3+row+(k<3?1:0))%greens.length],
        treeBeds.frame(...ring[k]),treeBeds.frame(...ring[(k+1)%7]),treeBeds.frame(...crown));
    }
    const grove=yuhuCourt.westGrove;
    const stems = u===grove.bed[0] && v===grove.bed[1] ? grove.stems :
      i===0 ? [[-1.85,0,6.8],[1.85,0,7.6]] : [[0,0,7.8]];
    for (const [j, [dx,dz,h]] of stems.entries())
      forecourtTree(trees,center.x+dx,center.z+dz,h,1.3+i*2.1+j*1.74);
  }
  const planting = {id: "yuhu-court-beds", name: "玉湖广场树池", kind: "green"};
  treeBeds.finish(group, {...context, pickables: []}, planting);
  const crowns = new T.Group();
  crowns.name = "玉湖广场庭树";
  crowns.userData.upperLayer = true;
  trees.finish(crowns, {...context, pickables: []}, planting);
  context.root.add(crowns);
  draw.finish(
    group,
    { ...context, mat: context.mat.bind(context), pickables: [] },
    { id: "west-garden", name: "求是园", kind: "green" },
  );
  return group;
}
