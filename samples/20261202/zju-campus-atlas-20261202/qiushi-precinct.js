// All sections below are in metres. The illustrated city uses solid colour;
// depth comes from real reveals, exposed soffits and gaps between separate pieces.
const ash = 0xe1ddd0, ashEdge = 0xc7c7bb, joint = 0xa9aaa0, glass = 0x4e656f;
const timber = 0x80513f, vermilion = 0x99583f;

export function libraryGableScreen(d, width) {
  // East end facing the ding. The upper screen reads as one tall opening, not
  // four bands of square windows. z is positive into the building.
  const margin = width * .132, left = margin, right = width-margin;
  for (const [a,b] of [[0,left],[right,width]]) {
    d.box("双山墙浅石端壁",ash,a,b,1,19.2,0,1.48);
    for (let y=2.46; y<19; y+=1.53)
      d.box("端壁横向石缝",0xc8c8bd,a+.025,b-.025,y,y+.037,-.018,.015);
  }
  d.box("腰部整石带",ash,-.13,width+.13,7.44,8.19,-.4,1.36);
  d.box("腰线滴水口",joint,-.19,width+.19,7.36,7.49,-.51,-.27);
  d.box("檐下白石楣",ash,0,width,18.53,19.24,-.09,1.25);
  d.box("窗间石基",ash,left,right,.87,1.55,-.08,1.3);
  const panes=13, gap=(right-left)/panes;
  for (let i=0;i<panes;i++) {
    const x=left+i*gap, end=x+gap;
    d.box("上层通高窗玻璃",i%4===1?0x66818a:glass,x,end,8.12,18.65,1.03,1.10);
    for (const y of [11.54,15.13])
      d.box("遮阳片后窗横梃",0x374e56,x,end,y,y+.11,.92,1.04);
    d.box("竖向石遮阳板",i%3===0?0xe7e3d5:ash,x-.19,x+.17,8.10,18.62,-.69,1.05);
    d.box("石翼背阴侧",0x9da69f,x+.17,x+.194,8.14,18.60,-.52,.97);
  }
  const lower=8, bay=(right-left)/lower;
  for (let i=0;i<lower;i++) {
    const x=left+i*bay;
    d.box("首层石窗间墙",ash,x-.06,x+bay*.37,1.48,7.5,0,1.6);
    d.box("首层内退长窗",i%3===0?0x506671:0x425660,x+bay*.37,x+bay,1.51,7.47,1.08,1.19);
    d.box("首层长窗中横梃",0x7d8b8a,x+bay*.37,x+bay,4.63,4.75,.96,1.12);
  }
  d.box("山墙檐下暗枋",0x4b5150,-.46,width+.46,19.13,19.68,-.4,1.5);
}

// The elevated link has a clear ground-level portal through to the court. Its
// inside returns and ceiling are visible from the two paths either side of the ding.
export function libraryPortal(d,width,depth) {
  const opening=width*.49, a=(width-opening)/2, b=width-a;
  for (const [x,end] of [[0,a],[b,width]]) {
    d.box("过街楼门洞石肩",ash,x,end,1,8.21,0,depth);
    for (const y of [2.5,4.1,5.7,7.3])
      d.box("门肩石材横缝",0xc4c6bd,x+.05,end-.05,y,y+.036,-.021,0);
  }
  d.box("穿廊高过梁",ash,-.08,width+.08,7.08,8.36,-.33,depth);
  d.quad("穿廊阴影顶棚",0x969b94,[a,7.07,-.33],[b,7.07,-.33],[b,7.07,depth],[a,7.07,depth]);
  for (let i=0;i<3;i++) {
    const off=.17+i*.18;
    d.box("门洞叠涩边框",i%2?ashEdge:ash,a-off-.18,a-off,1.0,7.18+off,-.41+i*.11,.25);
    d.box("门洞叠涩边框",i%2?ashEdge:ash,b+off,b+off+.18,1.0,7.18+off,-.41+i*.11,.25);
    d.box("门洞叠涩过梁",i%2?ashEdge:ash,a-off,b+off,7.05+off,7.22+off,-.41+i*.11,.25);
  }
  const side=width*.24;
  for (const [x,end] of [[0,side],[width-side,width]]) {
    d.box("连厅上层玻璃",0x5d7780,x,end,8.35,16.55,.58,.78);
    for(let i=0;i<3;i++) {
      const at=x+(end-x)*i/3;
      d.box("连厅窗间竖梃",ash,at,at+.21,8.38,16.56,.02,.73);
    }
  }
  d.box("双翼间实墙",ash,side,width-side,8.31,16.66,.06,1.21);
  for (const [off,c] of [[0,ashEdge],[.18,ash]]) {
    const w=width*.25-off*2;
    d.box("连厅中央石框",c,(width-w)/2,(width+w)/2,10.14+off,14.00-off,-.22-off,.10);
  }
  d.box("连厅封檐",0x575e5c,-.44,width+.44,16.55,17.06,-.78,depth);
  d.quad("连厅檐底",0x444f4f,[-.44,16.54,-.78],[width+.44,16.54,-.78],[width+.44,16.54,depth],[-.44,16.54,depth]);
}

const bronze=0x795542, darkBronze=0x584435, copper=0xac7951, edge=0xc18c59;
function gateEaves(d,span,depth,h,rise) {
  const half=span/2, hip=span*.17;
  for (const side of [-1,1]) {
    const vertex=(u,t)=>[u*(half-hip*t),h+rise*(.28*t+.72*t*t)+.28*Math.pow(Math.abs(u),5)*(1-t),side*depth*(1-t)/2];
    for(let i=0;i<12;i++) {
      const a=i/6-1,b=(i+1)/6-1;
      for(let j=0;j<3;j++) d.quad("铜瓦歇山坡",side>0?bronze:copper,vertex(a,j/3),vertex(b,j/3),vertex(b,(j+1)/3),vertex(a,(j+1)/3));
      for (const t of [0,.5]) d.rod("铜瓦筒垄",0x986c49,vertex(a,t),vertex(a,t+.5),.044,6);
      const lower=u=>{const [x,y,z]=vertex(u,0);return [x,y-.14,z*.96]};
      d.quad("铜檐滴水厚沿",copper,lower(a),lower(b),vertex(b,0),vertex(a,0));
      d.rod("起翘铜檐口",edge,vertex(a,0),vertex(b,0),.052,6);
      d.quad("铜檐下望板",darkBronze,lower(a),lower(b),[b*half,h-.22,0],[a*half,h-.22,0]);
    }
  }
  for(const s of [-1,1]) {
    d.quad("门楼端坡",bronze,[s*half,h+.28,-depth/2],[s*half,h+.28,depth/2],[s*(half-hip),h+rise,0],[s*(half-hip),h+rise,0]);
    const x=s*(half-hip);
    d.rod("铜正脊",darkBronze,[0,h+rise,0],[x,h+rise,0],.092);
    d.rod("脊端螭吻",copper,[x-s*.09,h+rise-.025,0],[x+s*.10,h+rise+.16,0],.117,6);
    d.rod("螭吻回首",darkBronze,[x+s*.10,h+rise+.16,0],[x-s*.065,h+rise+.29,0],.075,6);
  }
  for(let x=-half+.48;x<half-.19;x+=.50)for(const s of [-1,1]) {
    d.box("檐下铜斗",copper,x-.13,x+.13,h-.45,h-.22,s>0?.24:-.55,s>0?.55:-.24);
    d.rod("层檐挑拱",bronze,[x,h-.39,s*.36],[x+.18,h-.15,s*depth*.41],.11,4);
  }
}

export function bronzeGate(d) {
  // Published dimensions of the gate itself are 9.6 × 9.7 m, above its plinth.
  d.box("门楼花岗石底阶",0xb7afa0,-5.85,5.85,.20,.39,-2,2);
  d.box("门楼石台",0xcac4b6,-5.55,5.55,.39,.58,-1.72,1.72);
  const g=d.local((x,y,z)=>[x,y+.58,z]);
  for(const x of [-3.99,-2.20,2.20,3.99]) {
    const tall=Math.abs(x)<3, h=tall?6.69:4.62;
    g.box("铜柱础座",0x65544a,x-.32,x+.32,0,.36,-.36,.36);
    g.box("柱脚铜箍",copper,x-.275,x+.275,.35,.47,-.285,.285);
    g.box("门楼四根方柱",bronze,x-.22,x+.22,.46,h,-.23,.23);
    for (const s of [-1,1])
      g.box("铜柱窄饰带",tall?edge:copper,x-.095,x+.095,.96,h-1.1,s<0?-.245:.229,s<0?-.23:.245);
  }
  for (const [x,span,beam,h,rise,depth] of [[-3.18,3.24,3.15,5.31,.62,2.14],[3.18,3.24,3.15,5.31,.62,2.14],[0,6.45,4.3,6.99,.72,2.52],[0,4.87,7.07,8.61,.80,2.77]]) {
    const t=g.local((u,y,v)=>[u+x,y,v]); const a=span/2-.57;
    t.box("铜门额枋",bronze,-a,a,beam,h-.42,-.27,.27);
    t.box("额枋包边",copper,-a-.08,a+.08,beam+.14,beam+.24,-.31,.31);
    for(const end of [-1,1]) {
      for(let k=0;k<3;k++) {
        const u=end*(a-.13-.139*k);
        t.box("额下阶式雀替",k%2?bronze:darkBronze,u-.10,u+.10,beam-.54+.17*k,beam+.02,-.2,.2);
      }
    }
    if (beam<7) for (const dir of [-1,1]) {
      const face=t.local((u,y,v)=>[u,y,v*dir]);
      const count=x===0?3:1, bottom=beam+.27, top=h-.69;
      for(let j=0;j<count;j++) {
        const l=-a+.19+(2*a-.38)*j/count,r=-a+.19+(2*a-.38)*(j+1)/count;
        face.box("铜额起线边框",copper,l+.03,r-.03,bottom,top,.27,.31);
        face.box("额枋浮雕底",0x614433,l+.085,r-.085,bottom+.055,top-.055,.31,.343);
        const cx=(l+r)/2,cy=(bottom+top)/2;
        for(const k of [-1,1]) {
          face.rod("铜额卷纹",bronze,[cx,cy+.14,.356],[cx+k*(r-l)*.31,cy-.045,.356],.044,5);
          face.rod("铜额卷纹",bronze,[cx+k*(r-l)*.31,cy-.045,.356],[cx+k*(r-l)*.20,cy-.15,.356],.039,5);
        }
      }
    }
    if(x===0 && beam>7)for(const s of [-1,1]) {
      const plaque=t.local((u,y,v)=>[u,y,s*v]);
      plaque.box("铜门楼匾框",edge,-1.27,1.27,7.25,7.88,.275,.327);
      plaque.box("门额匾心",darkBronze,-1.18,1.18,7.32,7.81,.325,.35);
    }
    gateEaves(t,span,depth,h,rise);
  }
}

export function northHallPorch(d,w) {
  // z = 0 is the outer north wall; positive z leads out onto the square.
  const stone=0xcac4b3, floor=2.02, left=w*.117, right=w-left;
  d.box("北门月台石基",stone,left-1.1,right+1.1,.36,floor,-4,2.05);
  for(let i=0;i<9;i++) {
    const y=floor-(i+1)*.177, z=2.05+i*.4;
    d.box("广场大台阶",i%2?0xc9c5b7:0xc2beb1,left-.05,right+.05,.28,y,z,z+.4);
    d.box("踏步前沿",0xb1b1a8,left-.05,right+.05,y-.055,y,z+.395,z+.43);
  }
  for (const x of [left-.82,right+.82]) {
    d.quad("台阶抱鼓石侧壁",0xb2aea0,[x-.3,.3,2],[x-.3,.3,5.72],[x-.3,.89,5.72],[x-.3,2.61,2]);
    d.quad("台阶石压顶",0xd6d0bd,[x-.31,2.61,2],[x+.31,2.61,2],[x+.31,.89,5.72],[x-.31,.89,5.72]);
  }
  const xmin=w*.20,xmax=w*.80;
  for(const [a,b] of [[.7,xmin],[xmax,w-.7]]) {
    d.box("北门素石侧壁",0xd0c5ae,a,b,.8,6.60,-1.48,-1.33);
    for(const y of [2.43,3.65,4.87,6.09])
      d.box("台上石墙分缝",0xb4ab96,a,b,y,y+.045,-1.33,-1.30);
  }
  const bay=(xmax-xmin)/5;
  for (let i=0;i<5;i++) {
    const a=xmin+i*bay, b=a+bay;
    d.box("北门柱间木隔扇",0x526059,a+.12,b-.12,floor,5.51,-2.5,-2.38);
    for(let j=0;j<=4;j++){
      const x=a+.12+(b-a-.24)*j/4;
      d.box("隔扇实木边梃",timber,x-.07,x+.07,floor,5.53,-2.38,-2.17);
    }
    for (const y of [2.42,3.53,5.19])d.box("隔扇抹头",timber,a,b,y,y+.14,-2.35,-2.19);
    d.box("隔扇裙板",0x724a39,a+.07,b-.07,2.05,3.21,-2.37,-2.22);
    d.box("檐下透光横披",0x445752,a,b,5.51,6.3,-2.46,-2.38);
    for(let j=1;j<=6;j++)d.rod("横披窗棂",0x906348,[a+bay*j/7,5.62,-2.24],[a+bay*j/7,6.21,-2.24],.043,4);
    d.box("檐下通枋",timber,a,b,6.31,6.82,-2.43,.73);
  }
  for(let i=0;i<7;i++) {
    const x=left+(right-left)*i/6;
    d.rod("北廊石柱础",0xb7ada0,[x,2.03,.73],[x,2.36,.73],.48,12);
    d.rod("北廊朱红木柱",vermilion,[x,2.3,.73],[x,6.69,.73],.34,14);
    for(const dir of [-1,1]) {
      d.rod("柱头月梁托臂",timber,[x,5.92,.73],[x+dir*.77,6.59,.73],.17,6);
    }
    d.box("柱顶栌斗",0xae7451,x-.44,x+.44,6.62,6.88,.42,1.05);
  }
  d.box("北廊檐枋",timber,left-1.2,right+1.2,6.82,7.14,.37,1.11);
  for(const x of [xmin-.18,xmax+.18])
    d.box("内退门厅侧壁",0xa68c74,x-.19,x+.19,2.04,6.57,-2.5,-.8);
}

function mound(d,name,x,y,z,rx,ry,rz,colors,seed) {
  const rings=[[0,.76],[.24,1],[.71,.90],[.94,.57],[1,.17]], N=11;
  const vert=(i,j)=>{
    const t=2*Math.PI*i/N+seed+.09*j, wave=1+.054*Math.sin(3*t+seed)+.059*Math.cos(5*t);
    return [x+rx*rings[j][1]*wave*Math.cos(t),y+ry*(rings[j][0]+(j===0?0:.028*Math.sin(2*t+.8))),z+rz*rings[j][1]*wave*Math.sin(t)];
  };
  for(let j=1;j<rings.length;j++)for(let i=0;i<N;i++) {
    const k=(i+1)%N, c=colors[(i<4&&j<3)?0:j===1?0:j===2?1:2];
    d.quad(name,c,vert(i,j-1),vert(k,j-1),vert(k,j),vert(i,j));
  }
  d.flat(name,colors[2],Array.from({length:N},(_,i)=>{const a=vert(i,4);return [a[0],a[2]]}),y+ry);
}
function gardenTree(d,x,z,height,angle) {
  const stem=0x786b54, h=height;
  d.rod("庭树微倾的枝干",stem,[x,.37,z],[x+.26,h*.6,z-.16],.115,7);
  for(let i=0;i<7;i++){
    const a=angle+i*2.24, reach=h*(.34-.038*i), dx=Math.cos(a)*reach,dz=Math.sin(a)*reach;
    const cy=h*(.69+.060*i), cx=x+dx, cz=z+dz;
    d.rod("檐前分枝",0x756751,[x+.17,h*(.36+i*.048),z],[cx,cy,cz],.079-i*.005,6);
    const widths=[.12,.85,1,.64,.10], levels=[-.48,-.27,.07,.38,.58];
    const crown=(j,k)=>{
      const t=k*Math.PI/4+a+(j%2)*.21, r=widths[j]*(.87+.14*Math.sin(3*t+i));
      return [cx+h*(.175+.012*(i%3))*r*Math.cos(t)+j*.032,
        cy+h*.32*(levels[j]+.06*Math.sin(2*t+j)),cz+h*.20*r*Math.sin(t)];
    };
    for(let j=1;j<5;j++)for(let k=0;k<8;k++)
      d.quad("临园透光小树冠",[0x49694d,0x527651,0x6e8653,0x89945e][Math.min(3,j-1+(i===4?1:0))],
        crown(j-1,k),crown(j-1,k+1),crown(j,k+1),crown(j,k));
  }
}
export function panWhiteHall(d,w,l,h) {
  const chalk=0xe9e6d7, wood=0x684b3b, foot=0x847a68, back=l-.8;
  d.box("厢房粉墙山墙",chalk,.76,1.06,.82,h,1.38,back);
  d.box("厢房粉墙山墙",chalk,w-1.06,w-.76,.82,h,1.38,back);
  d.box("廊内粉墙",chalk,1.06,w-1.06,.82,h,back-.23,back);
  d.box("檐下暗木枋",wood,.25,w-.25,h-.28,h+.03,.38,1.72);
  const bays=Math.max(5,Math.round(w/4)), pitch=(w-1.72)/bays;
  for(let i=0;i<bays;i++) {
    const a=.86+i*pitch, b=a+pitch, door=i===Math.floor(bays/2);
    const margin=door?.18:pitch*.23, left=a+margin, right=b-margin, sill=door?.84:1.49;
    d.box("廊内白灰窗间墙",chalk,a,left,.82,h-.16,1.39,1.75);
    d.box("廊内白灰窗间墙",chalk,right,b,.82,h-.16,1.39,1.75);
    if(!door)d.box("白墙窗下石裙",chalk,left,right,.82,sill,1.39,1.75);
    d.box("木窗包框",wood,left-.045,right+.045,sill-.04,sill+.10,1.32,1.85);
    d.box("窗上木枋",wood,left-.045,right+.045,h-.55,h-.37,1.31,1.85);
    const depth=door?2.15:1.78;
    d.box(door?"檐廊内退双扇门":"木窗内扇",door?0x463e32:0x58645b,left,right,sill+.09,h-.55,depth,depth+.09);
    for(let j=0;j<=4;j++){
      const x=left+(right-left)*j/4;
      d.box("木隔扇细梃",wood,x-.048,x+.048,sill+.07,h-.52,depth-.11,depth+.005);
    }
    d.box("隔扇中横梃",wood,left,right,2.20,2.28,depth-.1,depth+.005);
    d.box("粉墙石勒脚",foot,a,left,.82,1.04,1.35,1.74);
    if(door)for(const x of [left,right])d.box("入口返墙",chalk,x-.11,x+.11,.84,h-.36,1.40,depth+.06);
  }
  // The white gable behind the garden stone faces the path. It projects out of
  // the long eave instead of reading as another strip of glazed frontage.
  const mid=w*.51, half=Math.min(3.48,w*.12), ridge=h+2.80, eave=h+.38;
  d.quad("题名石后白山花",chalk,[mid-half,eave,-1.34],[mid+half,eave,-1.34],
    [mid,ridge-.18,-1.34],[mid,ridge-.18,-1.34]);
  for(const s of [-1,1]){
    const x=mid+s*half;
    d.quad("临园小屋瓦坡",s<0?0x515c5c:0x60696a,[x,eave,-1.72],[x,eave,4.35],[mid,ridge,4.35],[mid,ridge,-1.72]);
    d.rod("临园山墙博风板",wood,[x,eave,-1.61],[mid,ridge,-1.61],.13,6);
    d.box("端廊白墙",chalk,x-.17,x+.17,.83,eave-.13,-1.30,1.49);
    for(let j=1;j<12;j++)d.rod("临园屋面瓦垄",0x626c6c,[x,eave+.05,-1.72+j*.50],[mid,ridge+.05,-1.72+j*.50],.044,6);
  }
  d.rod("临园屋脊",0x525b5c,[mid,ridge+.03,-1.78],[mid,ridge+.03,4.5],.15,9);
  d.rod("小山墙脊饰",0x515a58,[mid,ridge,-1.47],[mid,ridge+.53,-1.74],.13,7);
}
export function panGarden(d,w) {
  // A planted pocket to the side of the garden entrance, not an object in its path.
  const p=d.local((x,y,z)=>[w*.67+x,y,z-4.5]);
  const border=[[-6.4,.2],[-4.8,-1.65],[-1.8,-2.15],[1.4,-2.1],[4.65,-1.2],[5.7,-.02],[5.1,2.0],[2.1,3.13],[-1.9,3.02],[-5.25,2.14]];
  p.flat("馆前栽植土",0x787959,border,.39);
  for(let i=0;i<border.length;i++){
    const a=border[i],b=border[(i+1)%border.length];
    p.rod("花境薄石缘",0xa9aa8d,[a[0],.40,a[1]],[b[0],.40,b[1]],.094,5);
  }
  const boulder=(i,j)=>{
    const t=2*Math.PI*i/19+.035*j, scale=[.87,.98,1,.91,.66,.30,.025][j];
    return [.37+2.30*scale*Math.cos(t)+j*.066+.06*Math.cos(2*t+.31)*scale,
      .39+[0,.18,.65,1.22,1.58,1.73,1.78][j]+(.11+.035*j)*Math.cos(t-.52)*scale,
      .39+1.15*scale*Math.sin(t)*(1+.12*Math.sin(3*t))];
  };
  for(let j=1;j<7;j++)for(let i=0;i<19;i++)
    p.quad("天然题名石",[0x979b93,0xa9ada4,0xb5b7ac,0xbfc1b5,0xc5c6ba,0xc7c7ba][j-1],
      boulder(i,j-1),boulder(i+1,j-1),boulder(i+1,j),boulder(i,j));
  for(const [x,z,r] of [[-3.27,.03,1.45],[2.96,1.13,1.21],[-1.35,1.95,1.10],[4.42,.17,.76],[-4.7,1.14,.74]])
    mound(p,"修剪成团的庭院灌木",x,.40,z,r,r*1.05,r*.85,[0x4d6548,0x698353,0x83925a],x+z);
  // The memorial stone has a few spreading patches of flowers at its feet;
  // gaps expose earth, rather than making a second little hedge in front of it.
  const drifts = [
    [-3.72,-.66,1.20,.52,.27,0xa05448], [-1.72,-1.25,.67,.43,.18,0xb46753],
    [.44,-1.30,1.11,.48,.23,0xa5534b], [2.74,-.96,.78,.42,.29,0xae5e50],
    [4.14,-.34,.48,.35,.21,0xb6765e],
  ];
  for(const [i,[x,z,rx,rz,h,red]] of drifts.entries()){
    mound(p,"石前低花境叶丛",x,.395,z,rx,h,rz,[0x566a4c,0x6c7b51,0x82915e],.76*i);
    const count=Math.round(rx*11);
    for(let j=0;j<count;j++){
      const t=j*2.4+.83*i, r=.78*Math.sqrt((j+.45)/count);
      const xx=x+rx*r*Math.cos(t), zz=z+rz*r*Math.sin(t);
      const y=.395+h*(1-.28*r*r)+.044+.045*Math.sin(t+.48), size=.095+.034*(1+Math.cos(j*1.7+i));
      for(const a of [t,t+2.2]){
        const u=Math.cos(a)*size*1.48,v=Math.sin(a)*size*1.48;
        p.quad("花冠下舒展的叶片",j%3?0x6b804f:0x87935b,[xx,y-.06,zz],
          [xx+u*.49-v*.24,y-.02,zz+v*.49+u*.24],[xx+u,y+.032,zz+v],
          [xx+u*.51+v*.18,y-.046,zz+v*.51-u*.18]);
      }
      // A low cupped corolla, with a tilted lip visible from the path.
      for(let k=0;k<5;k++){
        const a=t+k*Math.PI*.4, petal=(ang,rise,reach)=>[xx+size*reach*Math.cos(ang),y+rise,zz+size*reach*Math.sin(ang)];
        p.quad("石前宿根花冠",k===1||k===2?0xbc7460:red,[xx,y-.025,zz],petal(a-.53,.035,.84),
          petal(a,.056+size*.20*Math.cos(a),1.08),petal(a+.51,.028,.87));
      }
    }
  }
  gardenTree(p,-3.80,2.0,4.25,.21);
  gardenTree(p,3.53,2.33,4.82,1.23);
}
