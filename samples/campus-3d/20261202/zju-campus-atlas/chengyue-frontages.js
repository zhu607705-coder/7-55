// Local x follows a surveyed wall; positive z is inside. The IMAP plate
// distinguishes the residence's narrow lights from the dining hall's broad bays.
const frame = 0x68716c, limestone = 0xcac0a7, skirt = 0x656b68;

function pane(d, name, color, l, r, b, t, z) {
  d.quad(name, color, [l,b,z], [r,b,z], [r,t,z], [l,t,z]);
}

function opening(d, l, r, b, t, depth, color) {
  for (const x of [l,r])
    d.quad("砖窗侧壁", color, [x,b,0], [x,b,depth], [x,t,depth], [x,t,0]);
  d.quad("过梁底面", 0x8c8377, [l,t,0], [r,t,0], [r,t,depth], [l,t,depth]);
  d.quad("窗台落水面", 0xb8ad99, [l,b-.05,-.12], [r,b-.05,-.12], [r,b,depth], [l,b,depth]);
}

function door(d, name, l, r, b, t, hall) {
  const center = (l+r)/2, depth = .82, topLight = Math.min(t-.28,b+2.35);
  opening(d,l,r,b,t,depth,0x8e8070);
  pane(d,name+" · 退入式入口玻璃门",0x53696b,l,r,b,t,depth);
  for (const [left,right] of [[l,l+.09],[center-.05,center+.05],[r-.09,r]])
    d.box("门厅金属竖框",frame,left,right,b,t,depth-.13,depth-.01);
  d.box("门厅上亮横档",limestone,l,r,topLight,topLight+.095,depth-.12,depth-.01);
  for (const side of [-1,1]) {
    const x = center + side*.19;
    d.rod("入口竖拉手",0xc6bba4,[x,b+.85,depth-.26],[x,b+1.39,depth-.26],.032,6);
    for (const y of [b+.85,b+1.39])
      d.rod("拉手座",frame,[x,y,depth-.26],[x,y,depth-.06],.03);
  }
  const rise = t+.29, out = hall ? 2.4 : 1.25;
  d.box("门前挑檐", hall ? limestone : 0x9f917d,l-.30,r+.30,rise-.17,rise,-out,.10);
  d.quad("门檐底",0xaaa08f,[l-.30,rise-.17,-out],[r+.30,rise-.17,-out],[r+.30,rise-.17,.1],[l-.30,rise-.17,.1]);
  d.box("门前石阶",limestone,l-.18,r+.18,.11,b-.012,-out-.35,depth);
}

function residence(d, part, len, bays, doorBay, brick) {
  const base = .28, h = part.h, floor = (h-base)/part.rows;
  const attic = h-Math.min(floor*.40,1.40), pitch = len/bays;
  const blade = Math.min(.32,pitch*.09);
  // At a wing end the plate shows a closed brick return, not another run of rooms.
  const end = len < 21 && doorBay < 0;
  if (len < 2) { pane(d,"砖山墙",brick,0,len,base,h,0); return; }
  for (let j=0;j<bays;j++) {
    const x = pitch*j, X = x+pitch, c = (x+X)/2;
    const closed = end && j!==Math.floor(bays/2);
    if (closed) {
      pane(d,"封闭砖山墙",brick,x,X,base,attic,0);
      pane(d,"勒脚石",skirt,x,X,base,base+.61,-.025);
      continue;
    }
    const w = pitch*(end ? .32 : .72), l = c-w/2, r = c+w/2;
    pane(d,"红砖开间",brick,x,l,base,attic,0);
    pane(d,"红砖开间",brick,r,X,base,attic,0);
    if (!end) {
      d.box("成组窗间砖肋",j%3===0?0xaf7864:0x986957,x,x+blade,base+.6,attic,-(j%3===0?.27:.15),.025);
    }
    for (const [a,b] of [[x,l],[r,X]]) pane(d,"勒脚石",skirt,a,b,base,base+.61,-.025);
    for (let k=0;k<part.rows;k++) {
      const y = base+k*floor, top = k===part.rows-1 ? attic : y+floor;
      const entry = j===doorBay && k===0;
      const sill = entry ? y : y+Math.min(floor*.24,.88);
      const head = entry ? y+floor-Math.min(.45,floor*.14) : top-(k===part.rows-1?.16:.29);
      if (!entry) {
        pane(d,"窗下砖裙",brick,l,r,y,sill,0);
        if (!k) pane(d,"勒脚石",skirt,l,r,y,Math.min(sill,y+.61),-.025);
      }
      pane(d,"砖窗顶带",brick,l,r,head,top,0);
      if (entry) { door(d,part.name,l,r,y,head,false); continue; }
      const inset = .43;
      opening(d,l,r,sill,head,inset,0x956d58);
      // Two slender lights with a substantial centre reveal; the glazing sits
      // behind it, so the nearer sash disappears first at a grazing angle.
      const mullion = Math.min(.14,w*.09);
      d.box("双窄窗间砖芯",brick,c-mullion,c+mullion,sill,head,-.025,inset);
      for (const [side,a,b] of [[0,l,c-mullion],[1,c+mullion,r]]) {
        const topLight = head-Math.min(.45,(head-sill)*.3);
        const tint = [0x627a7d,0x536974,0x78898a,0x6a7771][(j+2*k+side)%4];
        pane(d,"窄窗玻璃",tint,a,b,sill,head,inset);
        pane(d,"窗楣高亮",0x91a2a2,a,b,topLight,head,inset-.012);
        if ((j+2*k+side)%7===2)
          pane(d,"室内半落布帘",0xb0a68c,a+.035,b-.035,(sill+head)*.51,topLight,inset-.022);
        d.box("窄窗上亮横档",frame,a,b,topLight-.053,topLight+.024,inset-.11,inset-.025);
      }
    }
  }
  pane(d,"檐下浅色夹层",limestone,0,len,attic,h,0);
  if (!end) for (let i=0;i<bays;i++) {
    const c = (i+.5)*pitch, w = Math.min(pitch*.25,.83);
    pane(d,"檐下气窗",0x617070,c-w,c+w,attic+.22,h-.26,-.016);
    d.box("气窗中框",limestone,c-.052,c+.052,attic+.22,h-.26,-.07,-.024);
  }
  d.box("浅石出檐",0xd5cdb7,-.025,len+.025,h-.19,h+.045,-.42,.04);
}

function diningHall(d, part, len, spans, doorBay, court, brick) {
  const base=.28, floor=(part.h-base)/part.rows;
  for (const [j,[x,X,sl,sr]] of spans.entries()) {
    const w=X-x, c=(x+X)/2, l=sl??x+w*.13, r=sr??X-w*.13;
    if (w<1.3) { pane(d,"食堂砖实墙",brick,x,X,base,part.h,0); continue; }
    pane(d,"食堂承重砖墩",brick,x,l,base,part.h,0);
    pane(d,"食堂承重砖墩",brick,r,X,base,part.h,0);
    for (let k=0;k<part.rows;k++) {
      const y=base+k*floor, top=y+floor, entry=k===0 && j===doorBay;
      const sill=entry ? y : y+(k===0?.58:.77);
      const head=top-Math.min(.45,floor*.14), depth=court && !k ? .94 : .52;
      if (!entry) pane(d,"深砖窗裙",brick,l,r,y,sill,0);
      pane(d,"砖过梁",brick,l,r,head,top,0);
      if (entry) { door(d,part.name,l,r,y,head,true); continue; }
      opening(d,l,r,sill,head,depth,0x8a6c59);
      const divisions=Math.max(2,Math.round((r-l)/1.55)), transom=head-.55;
      for (let a=0;a<divisions;a++) {
        const lo=l+(r-l)*a/divisions, hi=l+(r-l)*(a+1)/divisions;
        pane(d,"大开间餐窗",(!k && court) ? 0x787d6f : [0x697c7c,0x728687,0x5c7173][(a+Math.floor(j/2)+k)%3],lo,hi,sill,head,depth);
        pane(d,"餐窗高亮",0x98aaa6,lo,hi,transom,head,depth-.016);
        if (a>0) d.box("餐窗分格金属梃",frame,lo-.054,lo+.054,sill,head,depth-.18,depth-.025);
      }
      d.box("餐窗高亮横档",frame,l,r,transom-.05,transom+.04,depth-.14,depth-.025);
      if (!k && court) d.box("院廊方柱",limestone,x,x+Math.min(.41,w*.16),y,top,-.50,-.12);
    }
    if (court) d.box("方院环廊挑梁",limestone,x,X,base+floor-.28,base+floor,-.52,.09);
  }
  d.box("食堂深灰檐边",0x636467,0,len,part.h-.31,part.h+.014,-.37,.035);
}

export function chengyueWall(d, part, id, len, n, doorBay, spans, court, brick) {
  if (id==="1217") residence(d,part,len,n,doorBay,brick);
  else {
    const cuts=spans??Array.from({length:n},(_,i)=>[i*len/n,(i+1)*len/n]);
    diningHall(d,part,len,cuts,doorBay,court,brick);
  }
}
