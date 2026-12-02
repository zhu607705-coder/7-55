import { drawTree } from "./planting.js";

// Ground marks in the 1004 × 723 IMAP crop (map x -701..-515, y -280..-146).
// These lie BETWEEN the pictured building feet and the surveyed road centreline.
// The breaks in the verge are the crossings into the residence and dining court.
const sites = {
  "1217": [
    { ends:[[307,151],[530,242]], trees:[[307,107],[358,148],[405,169],[447,186],[493,204],[542,226],[580,244]], cars:[0,2,3,6,10] },
  ],
  "1213": [
    { ends:[[655,291],[754,332]], trees:[[676,270],[723,291],[772,311]], cars:[0,2,4] },
    { ends:[[879,389],[976,429]], trees:[[861,348],[911,377],[949,389],[989,408]], cars:[1,3,4] },
  ],
};
const bodyTints=[0xc3c8be,0x789795,0x7a8490,0xb09b83];
function pocketCar(d,x,tint,reverse) {
  const car=d.local((u,y,v)=>[x+(reverse?-u:u),y,reverse?4.1-v:v]);
  const lower=[[-.71,.18],[-.91,.60],[-.91,3.45],[-.70,3.94],[.72,3.94],[.91,3.50],[.91,.58],[.71,.18]];
  const sill=[[-.69,.27],[-.86,.69],[-.86,3.40],[-.69,3.83],[.69,3.83],[.86,3.42],[.86,.67],[.69,.27]];
  const glass=[[-.64,1.18],[-.69,1.50],[-.69,2.87],[-.59,3.16],[.59,3.16],[.69,2.86],[.69,1.50],[.63,1.18]];
  const roof=[[-.53,1.69],[-.57,1.82],[-.57,2.55],[-.52,2.65],[.51,2.65],[.57,2.52],[.57,1.83],[.53,1.69]];
  function belt(a,b,y,h,color){
    for(let i=0;i<a.length;i++){const j=(i+1)%a.length;
      car.quad("停放车辆车身",Array.isArray(color)?color[i]:color,[a[i][0],y,a[i][1]],[a[j][0],y,a[j][1]],[b[j][0],h,b[j][1]],[b[i][0],h,b[i][1]]);
    }
  }
  belt(lower,sill,.56,.99,tint);belt(sill,glass,.99,1.09,tint);
  belt(glass,roof,1.09,1.61,[0x809699,0x657b80,0x71868a,0x8b9e9d,0x7a8e90,0x667c7f,0x809699,0x91a5a2]);
  car.flat("轿车车顶",tint,roof,1.61);
  for (const side of [-1,1]) {
    for(const z of [1.02,3.16]) {
      const r=.31;
      car.rod("停车位车轮",0x424846,[side*.83,.235+r,z],[side*.955,.235+r,z],r,10);
      car.rod("车轮轮盖",0xa0a5a1,[side*.955,.235+r,z],[side*.97,.235+r,z],r*.53,8);
    }
    const x=side*.55;
    car.quad("前灯",0xe9ddba,[x-.11,.76,.174],[x+.11,.76,.174],[x+.11,.89,.20],[x-.11,.89,.20]);
  }
}

export function chengyueApproach(d,id,world) {
  const pixel=([x,y])=>world([-701+x*186/1004,-146-y*134/723]);
  for (const [i,strip] of sites[id].entries()){
    const [a,b]=strip.ends.map(pixel), len=a.distanceTo(b), dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
    // The pockets run eastwards. +v is south, away from the street and towards the hall.
    const q=d.local((x,y,z)=>[a.x+x*dx-z*dz,y,a.z+x*dz+z*dx]);
    q.paved("建筑侧人行铺石",0xc5c1b3,[[-1,4.55],[len+1,4.55],[len+1,8],[-1,8]],.225);
    q.flat("路边港湾停车铺地",0xa6aba4,[[0,-.18],[len,-.18],[len,4.55],[0,4.55]],.233);
    const n=Math.max(1,Math.round(len/2.75));
    for(let bay=0;bay<=n;bay++){
      const x=bay*len/n;
      q.flat("车位石线",0xcfcfbe,[[x-.045,0],[x+.045,0],[x+.045,4.32],[x-.045,4.32]],.24);
      if (strip.cars.includes(bay) && bay<n)
        pocketCar(q,(bay+.5)*len/n,bodyTints[(i+bay)%bodyTints.length],(bay+i)%3===1);
    }
    for(const [n,point] of strip.trees.entries()){
      const t=pixel(point);
      const along=(t.x-a.x)*dx+(t.z-a.z)*dz, v=-(t.x-a.x)*dz+(t.z-a.z)*dx;
      q.box("树池石边",0xbcb7a2,along-1.18,along+1.18,.17,.27,v-.97,v+.97);
      q.flat("树池草土",0x899a70,[[along-1.09,v-.89],[along+1.09,v-.89],[along+1.09,v+.89],[along-1.09,v+.89]],.28);
      drawTree(d,t.x,t.z,.28,4.8+(n%3)*.57,n%4===2?"deciduous":false,n*.83);
    }
  }
}
