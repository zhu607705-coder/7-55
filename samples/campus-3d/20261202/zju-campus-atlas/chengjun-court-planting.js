// MeshDraft batches the wood, leaf sprays and low planting for this single court.
// The field photographs resolve crown habit and season; species are illustrative.
const fresh = [0x72845a,0x88985f,0x95a466,0xa1af70];
const russet = [0x8a5e4e,0x9e6b53,0xaf7758,0xbc8360];
const evergreen = [0x526e50,0x647f58,0x759065,0x8c9d6d];
const groundcover = [0x6e8055,0x809664,0x8da271,0xa5ae7f];
const flowering = [0x827585,0x968898,0xa3979e,0xb2a8aa];

export function leafSpray(d, name, x, y, z, radius, rise, spin, colors) {
  const apex = [x+radius*.06, y+rise*.70, z-radius*.05];
  const lower = [], outer = [], upper = [], cap = [];
  const sides=10;
  for (let i=0; i<sides; i++) {
    const a = spin+i*Math.PI*2/sides, edge = 1+.095*Math.sin(3*a+spin)+.068*Math.sin(5*a-spin);
    const dx=radius*edge*Math.cos(a), dz=radius*edge*Math.sin(a)*.88;
    const wave=rise*.1*Math.sin(3*a);
    lower.push([x+dx*.47,y-rise*.32+wave*.3,z+dz*.47]);
    outer.push([x+dx,y+wave,z+dz]);
    upper.push([x+dx*.84,y+rise*.43+wave,z+dz*.84]);
    cap.push([x+dx*.51,y+rise*.68+wave*.29,z+dz*.51]);
  }
  for (let i=0; i<sides; i++) {
    const j=(i+1)%sides, angle=spin+i*Math.PI*2/sides;
    const tone = Math.cos(angle-.60)>.15 ? 2 : 1;
    d.quad(name,colors[0],lower[i],lower[j],outer[j],outer[i]);
    d.quad(name,colors[tone],outer[i],outer[j],upper[j],upper[i]);
    d.quad(name,colors[tone],upper[i],upper[j],cap[j],cap[i]);
    d.quad(name,colors[3],cap[i],cap[j],apex,apex);
    if (i%2===0) {
      // Project three pointed leaf pairs beyond the mass to break its silhouette.
      // A broad diamond is still readable in the atlas's quantized lighting.
      const [cx,cy,cz]=outer[i], tx=-Math.sin(angle),tz=Math.cos(angle);
      for(let k=0;k<3;k++) {
        const offset=(k-1)*radius*.107, a=angle+(k-1)*.67;
        const w=radius*.054, l=radius*(.19+.035*k), dx=Math.cos(a),dz=Math.sin(a);
        const u=cx+tx*offset, v=cz+tz*offset, y0=cy+radius*.046*(1-k);
        d.quad(name,colors[tone+1],[u,y0,v],
          [u+dx*l*.51-dz*w,y0+l*.13,v+dz*l*.51+dx*w],
          [u+dx*l,y0-l*.13,v+dz*l],
          [u+dx*l*.51+dz*w,y0,v+dz*l*.51-dx*w]);
      }
    }
  }
}

export function courtyardTree(d,x,z,base,h,phase,foliage="row") {
  const colors = foliage==="russet" ? russet : foliage==="evergreen" ? evergreen : fresh;
  const name = foliage==="row" ? "树阵分层叶簇" : "亭院枝端叶簇";
  const at=(dx,ht,dz)=>[x+dx*h,base+ht*h,z+dz*h];
  const leader=at(.025,.81,-.018), fork=at(0,.42,0);
  d.rod("庭荫树直干",0x756c56,at(0,0,0),fork,h*.018,7);
  d.rod("庭荫树上干",0x84775d,fork,leader,h*.011,6);
  for (let i=0;i<7;i++){
    const angle=phase+i*2.39996, c=Math.cos(angle),s=Math.sin(angle);
    const level=.36+i*.060, spread=.237-.011*i+.016*Math.sin(angle*3);
    const elbow=at(c*spread*.52,level+.105,s*spread*.52);
    const end=at(c*spread,level+.239,s*spread);
    const lateral=at(c*spread*.93-s*.083,level+.181,s*spread*.93+c*.083);
    d.rod("庭荫树斜分枝",0x82765c,at(0,level,0),elbow,h*.011,5);
    d.rod("庭荫树斜分枝",0x887c60,elbow,end,h*.007,5);
    d.rod("庭荫树小杈",0x8d8167,elbow,lateral,h*.005,5);
    const r=h*(.121+.012*Math.sin(phase+i));
    leafSpray(d,name,...end,r,h*.13,angle,colors);
    leafSpray(d,name,...lateral,r*.74,h*.087,angle+.7,colors);
  }
  leafSpray(d,name,leader[0],base+h*.90,leader[2],h*.126,h*.10,phase,colors);
}

export function plantedDrift(d,x,z,rise,radius,phase,floral=false) {
  const colors = floral ? flowering : groundcover;
  for (let i=0;i<9;i++){
    const angle=phase+i*2.39996, spread=radius*Math.sqrt(i/8)*.76;
    leafSpray(d,floral?"亭院淡紫花境":"亭后低灌地被", x+Math.cos(angle)*spread,
      .32+rise*(.44+.1*Math.cos(angle)), z+Math.sin(angle)*spread*.72,
      radius*(.42+.06*Math.sin(angle)), rise*(.51+.09*Math.sin(i)), angle,colors);
  }
}
