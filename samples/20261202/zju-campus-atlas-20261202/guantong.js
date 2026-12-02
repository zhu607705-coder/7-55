// North-up aerial reference grid, 0.22 m/px, west -505 m / north 605 m.
// The two southern eave corners of the NORTH wing register the campus model.
// The separate building directly south is hotmap_221027.70000082.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import southSurvey from "./details/guantong-south.json";

const base = new T.Vector3(-505+430*.22, 0, -605+418*.22);
const along = new T.Vector3(282,0,-124).normalize();
const across = new T.Vector3(-along.z,0,along.x);
const frame = (x,y,z) => base.clone().addScaledVector(along,x).addScaledVector(across,z).setY(y);
const brick=0xaa654e, stone=0xc8b598, glass=0x486776, frameColor=0xafb1a6;
const wings = [[0,67.8,0,17.5],[-17.9,48.2,36.8,17.25]];
export const guantongNote="南北两座错位的长楼翼围出内院，两端由低连接体收口。校图可见坡顶、长采光带、暖色挑檐和九组成簇的砖窗，双翼位置按航片校正。校图记载六层，外侧只绘出可辨认的窗带。连廊高度和门洞尺寸为估值。";
function hippedRoof(d, x0,x1,z0,z1,h) {
  const ridge=(z0+z1)/2, inset=(z1-z0)*.48, high=h+2.55;
  const a=[x0-.38,h,z0-.38], b=[x1+.38,h,z0-.38];
  const c=[x1+.38,h,z1+.38], e=[x0-.38,h,z1+.38];
  const r=[x0+inset,high,ridge], s=[x1-inset,high,ridge];
  d.quad("北坡灰瓦",0x606c72,a,b,s,r); d.quad("南坡灰瓦",0x878b85,e,r,s,c);
  d.triangle("西端斜脊",0x707d81,...[a,r,e].map(p=>frame(...p)));
  d.triangle("东端斜脊",0x6a777b,...[b,c,s].map(p=>frame(...p)));
  const lo=r[0]+1.2, hi=s[0]-1.2;
  d.box("脊线条形天窗窗座",0x77898a,lo,hi,high-.28,high+.28,ridge-.94,ridge+.94);
  d.box("浅色天窗压盖",0xdbded6,lo-.10,hi+.10,high+.27,high+.4,ridge-1.01,ridge+1.01);
  for(let x=lo+2.6;x<hi-.2;x+=3.25)
    d.box("天窗分格",0xadb6ad,x,x+.10,high+.39,high+.42,ridge-1.02,ridge+1.02);
}
// Each bay has a recessed pane and real reveals between masonry piers.
function facade(d,width,levels,doorBay) {
  const bays=Math.max(3,Math.round(width/7.55)), pitch=width/bays;
  // IMAP records six floors, but its public-facing drawing contains three rows
  // of grouped upper windows above the dark ground-floor bays and a glazed eave.
  const h=levels*3.12, upperWindowRows=3, apron=3.65, attic=h-2.18;
  const storey=(attic-apron)/upperWindowRows;
  const face=(label,col,a,b,low,high,depth)=>d.quad(label,col,[a,low,depth],[b,low,depth],[b,high,depth],[a,high,depth]);
  for(let k=0;k<bays;k++){
    const lo=k*pitch, hi=(k+1)*pitch;
    const inset=lo+pitch*.15, end=hi-pitch*.15;
    face("底层砖垛",brick,lo,inset,.12,apron,0);
    face("底层砖垛",brick,end,hi,.12,apron,0);
    const baseDoor=k===doorBay;
    face(baseDoor?"内退入口门双扇玻璃":"架空跨深色窗门",baseDoor?0x394d52:0x384749,inset,end,.16,apron-.42,.82);
    face("底层门楣",brick,inset,end,apron-.42,apron,0);
    face("门窗中梃",frameColor,(lo+hi)*.5-.055,(lo+hi)*.5+.055,.16,apron-.42,.79);
    for(const x of [inset,end]) d.quad("洞口砖侧壁",0x845342,[x,.16,0],[x,.16,.82],[x,apron-.42,.82],[x,apron-.42,0]);
    if(baseDoor)d.box("入口石台",stone,inset-.18,end+.18,.09,.23,-1.45,.83);
    for(let row=0;row<upperWindowRows;row++){
      const y=apron+row*storey, low=y+.83, high=y+storey-.57;
      face("砖窗裙墙",brick,lo,hi,y,low,0);
      face("窗楣红砖带",brick,lo,hi,high,y+storey,0);
      face("窗间实砖墙",brick,lo,inset,low,high,0);
      face("窗间实砖墙",brick,end,hi,low,high,0);
      for(let w=0;w<3;w++){
        const a=inset+(end-inset)*w/3,b=inset+(end-inset)*(w+1)/3, jamb=.105;
        face("三联钢窗",glass,a+jamb,b-jamb,low,high,.24);
        face("三联窗红砖竖梃",0x97634e,a,a+jamb,low,high,0);
        face("三联窗红砖竖梃",0x97634e,b-jamb,b,low,high,0);
        for(const x of [a+jamb,b-jamb])
          d.quad("窗洞侧壁",0x775647,[x,low,0],[x,low,.24],[x,high,.24],[x,high,0]);
        face("窄窗上亮子",0x8c9b9d,a+jamb,b-jamb,high-.46,high-.38,.21);
      }
      d.box("成组砖窗挑台",0x9f775d,inset-.08,end+.08,low-.12,low,-.23,.26);
    }
  }
  face("屋檐下连续的高侧窗",0x586e7e,0,width,attic,h+.51,0);
  for(let i=1;i<bays*6;i++) face("高侧窗竖挺",0x83949c,i*pitch/6-.06,i*pitch/6+.06,attic,h+.51,-.035);
  d.box("暖黄挑檐",0xc8995b,-.24,width+.24,attic-.16,attic+.15,-.48,.25);
  d.box("坡顶收口",0x77828a,-.26,width+.26,h+.49,h+.92,-.34,.34);
}
function longWing(ctx, group, f, [lo,hi,south,depth]) {
  const north=south-depth, width=hi-lo, levels=f.floors;
  const d=new MeshDraft(frame);
  hippedRoof(d,lo,hi,north,south,levels*3.12+.92);
  d.finish(group,ctx,f);
  const walls=[
    [width,(u,h,v)=>frame(lo+u,h,south-v),Math.floor(Math.round(width/7.55)/2)],
    [width,(u,h,v)=>frame(hi-u,h,north+v),-1],
    [depth,(u,h,v)=>frame(lo+v,h,north+u),1],
    [depth,(u,h,v)=>frame(hi-v,h,south-u),0],
  ];
  for(const [length,place,door] of walls){
    const side=new MeshDraft(place);facade(side,length,levels,door);side.finish(group,ctx,f);
  }
}
export function buildGuantong(f, group, ctx) {
  for(const wing of wings)longWing(ctx,group,f,wing);
  const d=new MeshDraft(frame);
  for(const [lo,hi,height] of [[-.7,9.0,4.0],[46.0,51.6,3.6]]) {
    const start=.02, end=19.58, mid=(lo+hi)/2;
    // The west link meets the shifted wing at a short return. The east one
    // meets the southern eave only along its overlapping width.
    d.box("连廊顶盖",0xbbb9a8,lo-.25,hi+.25,height,height+.33,start,end);
    for(let z=start+.45;z<end;z+=3.65){
      for(const x of [lo+.25,hi-.25])d.box("连廊砖柱",brick,x-.24,x+.24,.18,height,z,z+.46);
    }
    d.box("低廊实墙与窗台",0xb5a08a,mid-.17,mid+.17,.20,1.0,start,end);
    d.paved("廊下通路",0xb7b4a6,[[lo,start],[hi,start],[hi,end],[lo,end]],.21);
  }
  d.paved("内院铺石",0xbdb9a9,[[0,0],[52,0],[51.5,19.6],[-7,19.6]],.165);
  d.flat("内院种植面",0x93a079,[[10.8,2.7],[43,2.7],[41.6,14.9],[10.8,14.9]],.19);
  d.paved("东山墙门前铺地",0xc0b7a5,[[67.8,-7],[72,-7],[72,4.8],[64,4.8],[64,.08],[67.8,.08]],.17);
  d.finish(group,ctx,f);
  group.userData.architecture=guantongNote;
  group.userData.reference="https://map.zju.edu.cn/index";
  group.userData.heightBasis="two six-storey wings; connector and roof heights estimated from IMAP";
  group.userData.footprint="ZJU IMAP 1159 and Esri World Imagery, two offset wings and inner court";
  ctx.entranceViews.set(f.id,{ center:frame(24,5,10), look:across.clone().addScaledVector(along,.67).setY(1.65).normalize(),width:124,distance:156,minHeight:96 });
}

// The riverside roof next door has its own IMAP hotspot. The aerial yields its
// skewed outline and an inset zone but does not establish the room use below.
export function buildSouthLowRoof(f, group, ctx) {
  const [west,north,step]=southSurvey.surveyFrame;
  const world=(u,y,v)=>new T.Vector3(west+u*step,y,-north+v*step);
  const {outline,lowerRoof}=southSurvey;
  const d=new MeshDraft(world), h=5.15;
  const roof=outline.concat(lowerRoof).map(([u,v])=>world(u,h,v));
  const planar=ring=>ring.map(([u,v])=>new T.Vector2(u,v));
  for (const [a,b,c] of T.ShapeUtils.triangulateShape(planar(outline),[planar(lowerRoof)]))
    d.triangle("浅砂色平屋面",0xd8c3a9,roof[a],roof[b],roof[c]);
  d.flat("下沉屋面",0xa19b8d,lowerRoof,h-.85);
  for (let i=0;i<lowerRoof.length;i++) {
    const [x,z]=lowerRoof[i], [u,v]=lowerRoof[(i+1)%lowerRoof.length];
    d.quad("屋面高差",0xb29d88,[x,h,z],[u,h,v],[u,h-.85,v],[x,h-.85,z]);
  }
  for (let i=0;i<outline.length;i++) {
    const a=outline[i], b=outline[(i+1)%outline.length];
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const at=(t,y,inset=0)=>[a[0]+t*dx-dz/len*inset/step,y,a[1]+t*dz+dx/len*inset/step];
    const wall=(name,color,l,r,low,high,inset=0)=>d.quad(name,color,at(l,low,inset),at(r,low,inset),at(r,high,inset),at(l,high,inset));
    const bays=Math.max(2,Math.round(len*step/4.5));
    for(let j=0;j<bays;j++){
      const l=j/bays,r=(j+1)/bays,lo=(j+.20)/bays,hi=(j+.80)/bays;
      const door=i===0 && j===Math.floor(bays*.26),sill=door?.22:1.38;
      wall("低楼临街砖垛",brick,l,lo,.12,h);wall("低楼临街砖垛",brick,hi,r,.12,h);
      wall("低楼窗下墙",brick,lo,hi,.12,sill);wall("檐下墙",brick,lo,hi,3.33,h);
      wall(door?"内退入口门":"低楼内凹窗",glass,lo,hi,sill,3.33,.23);
      wall("低楼窗中梃",frameColor,(lo+hi)/2-.0012,(lo+hi)/2+.0012,sill,3.33,.20);
      for(const k of [lo,hi]) d.quad("窗洞砖侧壁",0x815542,at(k,sill),at(k,sill,.23),at(k,3.33,.23),at(k,3.33));
    }
    wall("浅色屋顶压边",0xc9ac90,0,1,h-.14,h+.15);
  }
  d.finish(group,ctx,f);
}
