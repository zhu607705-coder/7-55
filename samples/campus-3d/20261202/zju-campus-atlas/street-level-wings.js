// Only the elevations facing the two mapped streets have these ground floors.
// All distances below are model estimates. Origins and openings come from the
// same facade segments and doorway indices as the rest of the playable campus.
export function streetFloorType(id,e,length) {
  if(!e.outer) return null;
  const x=(e.a.x+e.b.x)/2, z=(e.a.z+e.b.z)/2;
  if((id==="70000041" || id==="70000040") && e.nz<-.84 && e.nx<-.20 &&
    length>10 && z<(id==="70000041"?-378:-402)) return "engineering";
  if(id!=="939") return null;
  if(e.nz>.86 && z>153 && length>18) return "teaching";
  if(x>558 && x<596 && z>163 && Math.abs(e.nx)>.90 && length>15) return "court";
  return null;
}

function canopy(d,name,left,right,bottom,top,front,back,color){
  d.box(name,color,left,right,bottom,top,front,back);
  d.quad(name+"檐底",0xa4a397,[left,bottom,front],[right,bottom,front],[right,bottom,back],[left,bottom,back]);
}
function vestibule(d,left,right,floor,head,depth,stone){
  const mid=(left+right)*.5, half=Math.min(1.20,(right-left)*.38);
  d.box("门厅内墙",stone,left,mid-half,floor,head,depth,depth+.23);
  d.box("门厅内墙",stone,mid+half,right,floor,head,depth,depth+.23);
  d.box("双扇玻璃门",0x536c70,mid-half,mid+half,floor,head,depth+.12,depth+.21);
  d.box("透光上亮",0x92a4a4,mid-half,mid+half,head-.43,head-.06,depth+.02,depth+.11);
  for(const x of [mid-half,mid,mid+half])d.box("门厅收口金属框",0x657578,x-.047,x+.047,floor,head,depth-.025,depth+.13);
  for(const s of [-1,1]){
    const x=mid+s*.16;
    d.rod("落地门拉手",0xc5c4ae,[x,floor+.82,depth-.085],[x,floor+1.24,depth-.085],.035,6);
  }
}
function innerWindows(d,left,right,floor,head,back,tint,stone){
  const sill=floor+.66;
  d.box("窗下实体勒脚",stone,left,right,floor,sill,back-.12,back+.26);
  d.box("外廊后墙玻璃",tint,left,right,sill,head,back+.15,back+.22);
  d.box("窗台石挑边",0xb2b3a7,left,right,sill-.08,sill+.065,back-.20,back+.24);
  d.box("窗上横框",0x879596,left,right,head-.57,head-.49,back+.055,back+.16);
  for(const t of [0,.39,.72,1]){
    const x=left+(right-left)*t;
    d.box("后墙竖窗框",0x707f7c,x-.045,x+.045,sill,head,back+.047,back+.17);
  }
}

// The design team's photographs show a pale stone base underneath the red-brick
// wings of Kaiwuyuan. The centre portal belongs to No.4; No.3 turns into its court.
function engineeringFloor(d,length,cuts,portal,ceiling) {
  const coolStone=0xb3b1a5, shadowStone=0x898d86, floor=.36, back=2.25;
  d.paved("石座下灰砖步廊",0xb1afa2,[[0,-.36],[length,-.36],[length,back+.38],[0,back+.38]],floor-.014,"slab");
  d.box("机械楼廊后实体内墙",shadowStone,0,length,floor,ceiling-.35,back+.72,back+.9);
  for(const [i,[l,r]] of cuts.entries()){
    const left=i?(cuts[i-1][1]+l)/2:0, right=i+1<cuts.length?(cuts[i+1][0]+r)/2:length;
    const front=-.18, width=right-left, end=(i===0 || i===cuts.length-1), door=i===portal;
    const column=Math.min(.83,width*.20);
    d.box("灰石基座方墩",coolStone,left,left+column,floor,ceiling+.02,front,.81);
    d.box("方墩石脚",0x92968e,left-.045,left+column+.045,floor,floor+.33,front-.09,.89);
    d.box("石柱颈线",0xc1bbae,left-.045,left+column+.04,ceiling-.48,ceiling-.36,front-.06,.86);
    if(i===cuts.length-1) d.box("石座尽端收头",coolStone,right-column*.54,right,floor,ceiling,front,.81);
    canopy(d,"沿街檐梁",left,right,ceiling-.38,ceiling+.026,door?-.73:-.25,back+.37,0xbcb7a8);
    const L=left+column+.04,R=right-(i===cuts.length-1?column*.54:.10);
    if(door){
      d.box("门厅侧向深墙",shadowStone,L,L+.32,floor,ceiling-.36,.7,back+.44);
      d.box("门厅侧向深墙",shadowStone,R-.32,R,floor,ceiling-.36,.7,back+.44);
      // Keep the public doorway on the station's original glass plane, inside
      // the projecting portal. Its sidelights look into the deeper rear foyer.
      vestibule(d,l,r,floor,ceiling-.38,.76,shadowStone);
      d.paved("石门厅前平台",0xc4bfae,[[left-.4,-2.0],[right+.4,-2.0],[right+.4,-.30],[left-.4,-.30]],floor-.006);
    } else if(end && width>2.8) {
      // A return at the end of the shaded walk, rather than glazing pasted over its corner.
      const reveal=Math.min(.36,(R-L)*.1);
      d.box("院口石门套",0xc2bbac,L,L+reveal,floor,ceiling-.37,-.29,1.36);
      d.box("院口石门套",0xc2bbac,R-reveal,R,floor,ceiling-.37,-.29,1.36);
      d.box("门边沉色石腰",0x898c81,L,L+reveal,floor+.67,floor+.78,-.31,.86);
      vestibule(d,L+reveal,R-reveal,floor,ceiling-.40,back+.19,shadowStone);
      canopy(d,"侧门入口挑檐",left+.11,right-.11,ceiling-.46,ceiling-.21,-1.30,.32,0x999789);
      d.paved("侧门前浅石铺面",0xbcb8a6,[[left,-1.86],[right,-1.86],[right,-.30],[left,-.30]],floor-.005);
    } else innerWindows(d,L,R,floor,ceiling-.38,back,0x62777a,shadowStone);
  }
}

// In East III the long teaching bars, the darker stair landings and the mouths
// of the two courts alternate. A path through the recess must remain open.
function teachingFloor(d,length,cuts,type,ceiling) {
  const floor=.36, court=type==="court", stone=0xd3d3c6;
  const span=length/cuts.length;
  d.box("东三走廊内墙",0x959e96,0,length,floor,ceiling-.35,3.48,3.68);
  const landingAt=length>64?[1, Math.floor(cuts.length*.68)]:[Math.floor(cuts.length/2)];
  d.paved("东三檐下连续砖地",0xc1bcae,[[0,-.40],[length,-.40],[length,3.36],[0,3.36]],floor-.018);
  for(let i=0;i<cuts.length;i++){
    const left=i*span, right=(i+1)*span;
    const entry=landingAt.includes(i), neighbour=landingAt.some(n=>Math.abs(n-i)===1);
    const depth=court?2.65:entry||neighbour?3.12:1.78;
    const tint=entry||neighbour?0x536b72:0x6f8586;
    const pillar=Math.min(.50,span*.17);
    d.box("东三廊外浅色矩柱",stone,left,left+pillar,floor,ceiling,-.09,.45);
    if(i===cuts.length-1)d.box("廊口转角柱",stone,right-pillar,right,floor,ceiling,-.09,.45);
    const L=left+pillar*.78,R=right-(i===cuts.length-1?pillar:.10);
    canopy(d,"外廊方梁及檐底",left,right,ceiling-.36,ceiling+.015,entry||neighbour?-.62:-.23,depth+.33,stone);
    if(entry){
      d.box("门洞转折返墙",0x9ea79f,L,L+.21,floor,ceiling-.36,.46,depth+.2);
      vestibule(d,L+.21,R,floor,ceiling-.36,depth,0xa8b0a7);
    } else if(neighbour && !court) {
      d.box("楼梯转台窗后实墙",0x6a7c7c,L,R,floor,ceiling-.36,depth,depth+.20);
      // The half-flight turns on a landing behind the white columns.
      const landing=R-Math.min(1.24, (R-L)*.24), run=landing-L;
      for(let k=0;k<7;k++){
        d.box("内廊半层梯踏步",0xaeb4a9,L+run*k/7,L+run*(k+1)/7,floor,floor+.16*(k+1),1.10,2.31);
      }
      d.box("半层转身平台",0xb6bbaf,landing,R,floor,floor+1.12,1.10,depth-.02);
      for(const [s,h] of [[.08,.16],[.52,.64],[.96,1.12]]){
        const x=L+run*s;
        d.rod("梯段扶手立杆",0x818b82,[x,floor+h,1.16],[x,floor+1.02+1.12*s,1.16],.046,6);
      }
      d.rod("梯段临空侧扶手",0x747e77,[L,floor+1.02,1.16],[landing,floor+2.14,1.16],.056,6);
      d.rod("平台水平扶手",0x747e77,[landing,floor+2.14,1.16],[R-.09,floor+2.14,1.16],.056,6);
      d.rod("平台扶手立杆",0x818b82,[R-.11,floor+1.12,1.16],[R-.11,floor+2.14,1.16],.046,6);
      d.box("转台水平窗格",0x889a9a,L,R,ceiling-.94,ceiling-.85,2.82,depth+.02);
    } else innerWindows(d,L,R,floor,ceiling-.37,depth,tint,0xacb3a9);
  }
}
export function drawStreetFloor(d,type,length,cuts,portal,ceiling) {
  if(type==="engineering") engineeringFloor(d,length,cuts,portal,ceiling);
  else teachingFloor(d,length,cuts,type,ceiling);
}
