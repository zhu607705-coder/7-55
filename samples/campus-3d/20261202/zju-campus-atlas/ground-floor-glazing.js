// Glass is drawn separately from the opaque model; the same frame and interior
// depth are visible in the cel pass, in side views and in exported GLB files.
import * as T from "three";
export class BuildingGlass {
  groups = new Map();
  pane(name,color,opacity,points) {
    let group = this.groups.get(name);
    if (!group) {group={color,opacity,positions:[]};this.groups.set(name,group);}
    for (const i of [0,1,2,0,2,3]) group.positions.push(...points[i]);
  }
  finish(parent,context,feature) {
    for (const [name,{color,opacity,positions}] of this.groups) {
      const geometry=new T.BufferGeometry();
      geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
      const material=new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity,depthWrite:false});
      const mesh=new T.Mesh(geometry,material);
      mesh.name=name;
      mesh.userData={id:feature.id,name:feature.name,kind:feature.kind};
      parent.add(mesh);context.pickables.push(mesh);
    }
  }
}

// A two-leaf entrance should read differently from its neighbouring windows.
// All parts sit behind the aperture. Width comes from that specific facade.
export function lobbyBay(d, glass, pt, l, r, low, high, inset) {
  const w=r-l, edge=Math.min(.27,w*.09), p=d.local(pt), mid=(l+r)/2, lintel=Math.min(high-.15,low+2.37);
  const depth=inset+1.55;
  p.box("门厅内地坪",0xadaba0,l,r,low-.07,low+.008,inset,depth);
  p.box("门厅吊顶",0xc4bda9,l,r,high-.07,high,inset,depth);
  for(const x of [l,r-edge])p.box("门厅内侧返墙",0x938d80,x,x+edge,low,high,inset,depth);
  p.box("门厅第二道门",0x56686a,l+edge,r-edge,low,high,depth-.1,depth);
  p.box("内门腰线",0x858e84,l+edge,r-edge,low+.8,low+.86,depth-.12,depth-.10);
  for(const x of [l+edge,mid,r-edge])p.box("入口金属门挺",0x5a6965,x-.045,x+.045,low,high,inset-.08,inset+.02);
  p.box("两扇门上亮横框",0xb0b1a2,l,r,lintel,lintel+.09,inset-.08,inset+.01);
  for(const [a,b] of [[l+edge,mid],[mid,r-edge]]) {
    glass.pane("入口夹层玻璃",0x8ca9aa,.19,[pt(a,low,inset),pt(b,low,inset),pt(b,high,inset),pt(a,high,inset)]);
    p.box("门下护板",0x818e88,a,b,low,low+.27,inset-.045,inset);
  }
}

export function nurseryBay(d, coords, bay, l,r, low,high) {
  if(r-l<.6)return;
  const p=d.local(coords);
  p.box("温室墙脚防潮基座",0xb1afa0,l,r,.30,low+.08,-.07,.20);
  p.box("通风上悬窗下档",0xb4c1bb,l,r,high-.70,high-.60,.06,.19);
  // The crop map records greenhouses but not individual species. Low trays and
  // the central service aisle convey their use without inventing a crop label.
  p.box("沿棚育苗台面",0xa8a99a,l+.12,r-.12,.83,.95,.94,1.82);
  p.box("育苗盘",0x5e6654,l+.24,r-.24,.95,1.07,1.04,1.72);
  p.box("育苗盘叶冠",bay%3===0?0x86975e:0x70875a,l+.29,r-.29,1.07,1.27,1.12,1.64);
  for(const x of [l+.2,r-.2])p.box("台架支脚",0x89988f,x-.035,x+.035,.35,.83,1.02,1.11);
  if(bay%3===0)p.rod("棚内斜撑",0xb5c4bd,[l,.55,.29],[r,high-.2,.29],.046);
}
