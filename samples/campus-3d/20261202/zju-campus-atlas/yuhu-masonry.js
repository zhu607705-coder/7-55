// Variegated horizontal cladding wraps the arcade piers and fascia in the school photograph.
// Each panel is a face of the solid, not a decal or a second skin on a coplanar wall.
const clay = [0xa26149,0xad6e52,0xa8654c,0x975c44,0xaa6a4e,0xa86c50,0x9c6047];
const rock = [0x534e49,0x5a554f,0x5d5852,0x504c49,0x625c56];
export function facedPier(d, name, x0, x1, bottom, top, z0, z1, inStone = false) {
  const palette = inStone ? rock : clay;
  const rows=Math.max(1,Math.round((top-bottom)/(inStone ? .66 : .275)));
  // Model only the exposed front and returns in courses. The rear is in shade.
  const corners=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
  for (const side of [0,1,3]) {
    const a=corners[side], b=corners[(side+1)%4], w=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if (w<.001) continue;
    const size=inStone?1.14:.91, point=(s,h)=>[a[0]+(b[0]-a[0])*s/w,h,a[1]+(b[1]-a[1])*s/w];
    for(let i=0;i<rows;i++){
      const y=bottom+(top-bottom)*i/rows, h=bottom+(top-bottom)*(i+1)/rows;
      let j=0;
      for(let s=(i%2)*-size*.5; s<w; s+=size,j++){
        const l=Math.max(0,s),r=Math.min(w,s+size);
        const tone=palette[(i*3+j*11+side+Math.floor(x0*1.7))%palette.length];
        d.quad(name,tone,point(l,y),point(r,y),point(r,h),point(l,h));
      }
    }
  }
  const rear=inStone?0x403e3b:0x774833;
  d.quad(name,rear,[x0,bottom,z1],[x1,bottom,z1],[x1,top,z1],[x0,top,z1]);
  d.flat(name,rear,corners,top);
  d.flat(name,inStone?0x423f3b:0x694b3b,corners,bottom);
}
