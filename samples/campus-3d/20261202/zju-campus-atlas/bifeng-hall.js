// The dorm photograph distinguishes the pale access galleries and their small
// gables from the solid brick stair ends. The opposite, street side is masonry.
// Local z=0 is the court; the surveyed public door remains in its original bay.
const plaster=0xdacbb2, brick=0xb48973, jamb=0xb7a38a, frame=0x657575;
function door(d,l,r,base,head,back){
  const mid=(l+r)/2;
  d.box("内退双扇门",0x415859,l,r,base,head,back,back+.09);
  for(const x of [l,mid,r]) d.box("门扇窄边框",frame,x-.05,x+.05,base,head,back-.065,back+.025);
  d.box("门厅上亮横档",0xa69e87,l,r,head-.47,head-.38,back-.07,back+.02);
  for(const x of [mid-.17,mid+.17])d.rod("双扇明装拉手",0xc1beac,[x,base+.88,back-.13],[x,base+1.32,back-.13],.04);
}
function windowBay(d,l,r,y,H,depth){
  const mid=(l+r)/2;
  d.box("砖窗洞深处玻璃",0x5b7277,l,r,y,H,depth,depth+.09);
  d.box("内侧窗框",0x91978b,mid-.045,mid+.045,y,H,depth-.055,depth+.02);
  d.box("窗洞上亮",0x8a9794,l,r,H-.39,H-.31,depth-.052,depth);
  d.box("斜落石窗台",0xc5b7a2,l-.09,r+.09,y-.13,y,-.13,depth+.09);
  for(const x of [l-.10,r])d.box("深窗侧壁",jamb,x,x+.10,y-.08,H+.03,0,depth+.06);
}
export function bifengLongWalls(d,w,l,h,rows){
  const count=Math.round(w/3.9), pitch=w/count, entry=Math.floor(count/2);
  const y0=.33, rise=(h-y0)/rows;
  const road=d.local((x,y,back)=>[x,y,l-back]);
  for(let floor=0;floor<rows;floor++){
    const y=y0+floor*rise, H=y+rise;
    // In the court the floor plate is a walkable-looking continuous gallery.
    d.box("外廊浅色楼板",plaster,0,w,y-.20,y,-1.95,1.4);
    for(let j=0;j<count;j++){
      const x=j*pitch, r=x+pitch, mid=x+pitch/2;
      const entryBay=j===entry && floor===0;
      const a=entryBay?x+pitch*.09:x+pitch*.31,b=entryBay?r-pitch*.09:r-pitch*.24;
      const recess=1.05;
      d.box("廊后砖墙",brick,x,a,y,H,.83,1.17);d.box("廊后砖墙",brick,b,r,y,H,.83,1.17);
      d.box("廊门过梁",brick,a,b,H-.29,H,.83,1.18);
      if(entryBay || j%3===1)door(d,a,b,y,H-.28,recess);
      else {
        d.box("廊后窗裙",brick,a,b,y,y+1.01,.83,1.18);
        d.box("廊里窗扇",0x687879,a,b,y+1.01,H-.28,1.08,1.16);
        d.box("廊里窗框",frame,mid-.045,mid+.045,y+1.01,H-.28,1.01,1.09);
      }
      if(j%2===0 || j===count-1){
        d.box("通层廊柱",plaster,x+.01,x+.38,y,H,-1.79,-1.37);
      }
      if(floor){
        d.box("廊栏浅石座",0xc4bba6,x,r,y,y+.32,-1.86,-1.66);
        d.box("浅石廊栏扶手",plaster,x,r,y+.97,y+1.06,-1.91,-1.61);
        for(const u of [.21,.50,.79])d.box("廊栏竖档",0xa3a79b,x+u*pitch-.052,x+u*pitch+.052,y+.31,y+.97,-1.78,-1.71);
      }
      // A brick end and pairs of narrower openings on the street; the corner
      // stair lobby steps back under the upper floors instead of filling the bay.
      const lobby=!floor && j<2, stair=j===0 || j===count-1;
      const L=x+pitch*(stair?.28:.20),R=r-pitch*(stair?.29:.20);
      if(lobby){
        if(j===0) road.box("梯厅端部砖墩",brick,x,x+.55,y,H,0,1.95);
        road.box("转角门廊石柱",plaster,r-.38,r+.01,y,H,-.11,.46);
        road.box("梯厅地台",0xbcb2a2,x,r,y-.1,y+.009,-1.1,2.0);
        road.box("街侧门廊顶板",0xb7a995,x,r,H-.21,H,-1.17,2.05);
        road.box("入口两侧收墙",brick,x,x+.37,y,H,.99,2.1);
        door(road,x+.37,r-.37,y,H-.33,1.86);
      } else {
        road.box("宿舍临街砖柱",brick,x,L,y,H,0,.50);road.box("宿舍临街砖柱",brick,R,r,y,H,0,.50);
        const sill=y+(stair?1.33:.83), top=H-(stair?.54:.42);
        road.box("砖墙窗裙",stair?0xaf806a:brick,L,R,y,sill,0,.48);
        road.box("砖窗过梁",brick,L,R,top,H,0,.50);
        windowBay(road,L,R,sill,top,stair?.53:.32);
      }
    }
  }
  d.box("檐下连廊顶板",plaster,0,w,h-.17,h+.12,-2.05,.98);
  for(let s=1;s<count-1;s+=2){
    const c=(s+.45)*pitch,a=c-2.16,b=c+2.16,low=h+.16,peak=h+1.89;
    d.quad("外廊小山花",plaster,[a,low,-2.02],[b,low,-2.02],[c,peak,-2.02],[c,peak,-2.02]);
    for(const x of [a,b]){
      d.quad("小山花双坡瓦",0x817f76,[x,low,-2.25],[c,peak+.11,-2.25],[c,peak+.11,1.92],[x,low,1.92]);
      d.rod("小山花白檐线",plaster,[x,low+.03,-2.23],[c,peak+.13,-2.23],.115,5);
    }
  }
  const center=(entry+.5)*pitch;
  d.box("宿舍正门出挑雨棚",0xa18a73,center-pitch*1.14,center+pitch*1.14,3.30,3.60,-3.46,-.45);
  d.box("入口檐口浅色侧边",plaster,center-pitch*1.14,center+pitch*1.14,3.39,3.62,-3.49,-3.31);
  for(const x of [center-pitch*.94,center+pitch*.94])
    d.box("门廊石柱与基脚",plaster,x-.21,x+.21,.33,3.34,-3.13,-2.70);
  d.paved("门廊檐下铺石",0xc8bfab,[[center-4.53,-3.64],[center+4.53,-3.64],[center+4.53,-.96],[center-4.53,-.96]],.337);
}
