import * as T from "three";
import { drawTree } from "./planting.js";
import plaza from "./details/east-dining-plaza.json";

// In local facade space positive z points INTO the building. The north room is
// on the breakfast route, the long glazed gallery faces the opposite (south) plaza.
const galleryDepth = 6.2;
const frameColor = 0x657779;
const panel = (d,n,c,l,r,b,t,z) => d.quad(n,c,[l,b,z],[r,b,z],[r,t,z],[l,t,z]);

export function diningTreeWells(d) {
  for(const [i,[x,z]] of plaza.trees.entries()) {
    const ring=Array.from({length:10},(_,j)=>[x+1.30*Math.cos(j*Math.PI/5),z+1.30*Math.sin(j*Math.PI/5)]);
    d.flat("南广场圆形树池土面",0x82916f,ring,.249);
    for(let j=0;j<ring.length;j++) {
      const A=ring[j],B=ring[(j+1)%ring.length];
      d.quad("树池石圈",0xada995,[A[0],.247,A[1]],[B[0],.247,B[1]],
        [x+(B[0]-x)*1.12,.263,z+(B[1]-z)*1.12],[x+(A[0]-x)*1.12,.263,z+(A[1]-z)*1.12]);
    }
    drawTree(d,x,z,.249,4.8+.37*(i%3),i%4===2?"deciduous":false,i*.74);
  }
}

// Register the gallery on the longest, south-facing roof edge in the IMAP outline.
// Clip the stone roof and its terrace at the back of the translucent canopy.
export function diningGalleryLine(rings,world) {
  let longest=0, line;
  const loop=rings[0].map(p=>world(p));
  for (let i=1;i<loop.length;i++) {
    const a=loop[i-1], b=loop[i], len=a.distanceTo(b);
    if (len<=longest || (a.z+b.z)/2 < -690 || Math.abs(a.z-b.z)>len*.3) continue;
    const west=a.x<b.x?a:b, east=a.x<b.x?b:a;
    const nx=-(east.z-west.z)/len, nz=(east.x-west.x)/len;
    line={west,east,nx,nz}; longest=len;
  }
  return line;
}
export function diningStoneRoof(rings,line,world) {
  const distance = p => {
    const v=world(p);
    return (line.west.x-v.x)*line.nx+(line.west.z-v.z)*line.nz-galleryDepth;
  };
  return rings.map(r=>{
    const clipped=[];
    for(let i=1;i<r.length;i++) {
      const a=r[i-1], b=r[i], A=distance(a), B=distance(b);
      if (A>=0) clipped.push(a);
      if ((A>=0)!==(B>=0)) {
        const t=A/(A-B);
        clipped.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
      }
    }
    return clipped.length>2 ? clipped.concat([clipped[0]]) : [];
  }).filter(r=>r.length);
}

function canteenTable(d,x,z,across) {
  // Two pairs of mint seats share a steel spine with the tabletop. They stand
  // on the room floor; nothing is drawn on the glass.
  const table = d.local((u,y,v)=>across ? [x+v,y,z+u] : [x+u,y,z+v]);
  const steel=0x728485, enamel=0x87b3aa, surface=0xd0ccc0;
  for (const u of [-.52,.52]) {
    table.box("餐桌钢脚",steel,u-.055,u+.055,.37,1.10,-.075,.075);
    table.box("连体餐椅支架",steel,u-.048,u+.048,.56,.63,-.84,.84);
  }
  table.box("餐桌台面",surface,-.83,.83,1.09,1.17,-.38,.38);
  for (const side of [-1,1]) for (const u of [-.46,.46]) {
    const v=side*.79, back=side*.99;
    table.box("水青色餐椅座盘",enamel,u-.22,u+.22,.76,.835,v-.20,v+.20);
    table.box("座盘托柱",steel,u-.04,u+.04,.61,.77,v-.04,v+.04);
    table.quad("弯背餐椅",side>0?0x85a99e:0x9ebeb0,
      [u-.213,.815,back],[u+.213,.815,back],[u+.19,1.24,back+.08*side],[u-.19,1.24,back+.08*side]);
  }
}

export function diningWindowRoom(d, length, openings, doorIndex, ceiling) {
  const depth=5.35, floor=.36;
  d.flat("北侧餐厅室内地坪",0xb1a894,[[0,0],[length,0],[length,depth],[0,depth]],floor+.018);
  d.flat("北侧餐厅天花",0xb5ae98,[[0,0],[length,0],[length,depth],[0,depth]],ceiling-.025);
  panel(d,"餐厅内隔墙",0xa29983,0,length,floor,ceiling,depth);
  panel(d,"餐厅内墙护板",0x858e7c,0,length,floor,floor+.98,depth-.014);
  for (const x of [0,length]) d.quad("餐厅端墙",0xa49f8d,[x,floor,0],[x,floor,depth],[x,ceiling,depth],[x,ceiling,0]);
  for (const [i,[l,r]] of openings.entries()) {
    const x=(l+r)/2;
    if (i===doorIndex) continue; // leave the entrance aisle unobstructed
    canteenTable(d,x,1.5,false);
    if (r-l>2.1) canteenTable(d,x+.32,3.87,false);
    if (i%2===0) {
      const y=ceiling-.28;
      d.box("室内条灯",0xe4dfc2,x-.77,x+.77,y-.07,y,2.66,2.88);
      panel(d,"室内借光窗",0x768a83,l+.12,r-.12,1.85,ceiling-.57,depth-.04);
    }
  }
}

export function diningSouthGallery(d, len, height, glass) {
  const floors=4, base=.36, top=base+height, bays=Math.max(4,Math.round(len/5.6)), step=len/bays;
  const deck=galleryDepth, canopy=top*.66;
  d.flat("南广场廊下石平台",0xc2baa6,[[0,-.15],[len,-.15],[len,deck],[0,deck]],base+.04);
  // The larger open section is at the west (high x in this edge's local frame).
  for (let i=0;i<bays;i++){
    const l=i*step,r=l+step,c=(l+r)/2,open=i>=Math.floor(bays*.46);
    for (let k=0;k<floors;k++) {
      const y=base+height*k/floors, hi=y+height/floors;
      panel(d,"南侧后退玻璃厅",!k?0x5e7c79:k===1?0x77908b:0x8ca4a2,l,r,y,hi,deck);
      const stone= k===0 ? .27 : .57;
      d.box("南厅浅色楼层边梁",0xc8c7b9,l,r,hi-stone,hi,deck-.20,deck+.03);
      for (let j=0;j<3;j++) {
        const x=l+step*j/3;
        d.box("后退玻璃厅金属梃",frameColor,x,x+.10,y,hi-stone,deck-.18,deck+.01);
      }
      if (!k && open && i%3===0) {
        panel(d,"广场双扇玻璃门",0x496664,c-1.2,c+1.2,y,y+2.55,deck-.10);
        for(const x of [c-1.23,c,c+1.23]) d.box("广场门侧框",0xc3c2b2,x-.04,x+.04,y,y+2.58,deck-.24,deck-.11);
        d.box("广场门楣",0xc3c2b2,c-1.27,c+1.27,y+2.55,y+2.65,deck-.24,deck-.095);
      }
    }
    // Keep the west veranda open; behind its colonnade one can see the set-back doors.
    if (open) {
      if (i%2===0 || i===bays-1) {
        const x=i===bays-1?r-.23:l+.23;
        d.box("西段石廊方柱",0xcac8b7,x-.24,x+.24,base,canopy,-.12,.36);
        d.box("方柱石础",0xaaa997,x-.33,x+.33,base,base+.32,-.20,.45);
      }
    } else {
      for(let k=0;k<2;k++){
        const a=l+k*step/2;
        d.box("东段落地幕墙竖梃",0x627879,a,a+.10,base,canopy,.66,.91);
        panel(d,"东段通高玻璃",i%3===1?0x97b0ad:0x88a6a6,a+.10,a+step/2,base,canopy,.89);
      }
      d.box("东段幕墙层槛",0x80918d,l,r,canopy*.51,canopy*.51+.11,.64,.92);
    }
    // Light comes through the full surface of the roof, between the steel rafters.
    const z0=-.78,z1=deck+.04,c0=canopy,c1=canopy+.45;
    for (let j=0;j<2;j++) {
      const a=l+j*step/2,b=a+step/2;
      const corners=[[a+.04,c0,z0],[b-.04,c0,z0],[b-.04,c1,z1],[a+.04,c1,z1]];
      glass.pane("南广场青玻璃雨篷",0x7fbcc8,.61,corners.map(p=>d.frame(...p).toArray()));
      d.rod("南廊雨篷钢椽",0x8b9e9e,[a,c0-.08,z0],[a,c1-.08,z1],.072,4);
    }
    for (const t of [.34,.68]) {
      const y=c0+(c1-c0)*t-.075, z=z0+(z1-z0)*t;
      d.box("篷下水平檩条",0x91a5a2,l,r,y-.09,y,z-.045,z+.045);
    }
    d.box("雨篷前沿白铝封边",0xd3d5c8,l,r,canopy-.20,canopy+.025,-.89,-.74);
    d.box("檐下连续钢梁",0x778b8a,l,r,canopy-.35,canopy-.18,-.05,.19);
  }
  const start=step*Math.floor(bays*.46);
  for (let j=0;j<3;j++) d.box("南廊广场踏步",j%2?0xbdb6a7:0xcac5b5,start,len,.12,.18+j*.075,-1.33+j*.39,.12);
}
