// The atlas uses the 7:55 skinned students. Work in bind space so the head and its
// features move together and the planted feet keep exactly the same contact points.
import * as T from "three";
import { illustratedHead } from "./illustrated-head.js";

const tones = new T.DataTexture(new Uint8Array([112,112,193,193,246,246]), 6, 1, T.RedFormat);
tones.minFilter = tones.magFilter = T.NearestFilter;
tones.unpackAlignment = 1;
tones.needsUpdate = true;
const paper = {
  Trousers: [0x29383d, 0x465559],
  Skin: [0xd49e86, 0xffd7b9], Shoes: [0x485252, 0xeee5cd],
  blue: [0x283b50, 0x48677c], red: [0x78372f, 0xc4604a],
};
const paintedMaps = new WeakMap();
function paintMap(original, swatches, stop) {
  if (paintedMaps.has(original)) return paintedMaps.get(original);
  const {width,height,data} = original.image;
  const rgba = new Uint8Array(data.length);
  const [dark, light] = swatches.map(hex => [hex >> 16, (hex >> 8) & 255, hex & 255]);
  for (let i = 0; i < data.length; i += 4) {
    const tone = .30*data[i] + .55*data[i+1] + .15*data[i+2];
    // Three painted values preserve a collar, fringe or shoe sole at street distance.
    const amount = tone < stop*.56 ? 0 : tone < stop ? .50 : 1;
    for (let k=0;k<3;k++) rgba[i+k] = Math.round(dark[k]+(light[k]-dark[k])*amount);
    rgba[i+3]=data[i+3];
  }
  const map=new T.DataTexture(rgba,width,height,T.RGBAFormat);
  map.colorSpace=original.colorSpace; map.flipY=original.flipY;
  map.generateMipmaps=true; map.minFilter=T.LinearMipmapLinearFilter; map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  paintedMaps.set(original,map);
  return map;
}

export function illustrateStudent(figure) {
  const sex=figure.userData.sex;
  const head = figure.userData.restWorld.Head;
  const portrait=illustratedHead(sex,tones);
  figure.userData.bones.Head.add(portrait);
  const originals=[];
  const variants=[];
  for (const mesh of figure.children) {
    if (!mesh.isSkinnedMesh) continue;
    const name=mesh.name, original=mesh.material;
    if (["Hair","Eyes","Brows"].includes(name)) {originals.push(mesh);continue;}
    const mat=original.clone();
    mat.gradientMap=tones;
    const key=name==="Shirt" ? (sex==="female" ? "red" : "blue") : name;
    const stop={Trousers:56,Skin:170,Shoes:125,red:77,blue:39}[key];
    if (paper[key] && original.map) mat.map=paintMap(original.map,paper[key],stop);
    const geometry=mesh.geometry.clone();
    const p=geometry.getAttribute("position");
    if (name==="Skin") {
      const index=geometry.getIndex().array, keep=[];
      const under=i=>p.getY(i)<=head[1]-.102 || Math.abs(p.getX(i))>.19;
      for(let j=0;j<index.length;j+=3)
        if(under(index[j]) && under(index[j+1]) && under(index[j+2])) keep.push(index[j],index[j+1],index[j+2]);
      geometry.setIndex(keep);
    }
    for (let i=0;i<p.count;i++) {
      let x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      if (name==="Shirt") { x*=1.065; z*=1.10; }
      if (name==="Trousers") {
        const mid=T.MathUtils.smoothstep(y,.14,.34)*(1-T.MathUtils.smoothstep(y,.65,.93));
        const legX=.17*Math.sign(x);
        x+=(x-legX)*.16*mid; z*=1+.12*mid;
      }
      if (name==="Shoes") x+=(x-.175*Math.sign(x))*.13;
      p.setXYZ(i,x,y,z);
    }
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    variants.push({mesh,original,base:mesh.geometry,mat,geometry});
  }
  return {
    set(on) { portrait.visible=on; for(const mesh of originals)mesh.visible=!on; for(const v of variants){v.mesh.material=on?v.mat:v.original;v.mesh.geometry=on?v.geometry:v.base;} },
    dispose() { portrait.removeFromParent();portrait.userData.release();for(const v of variants){v.mat.dispose();v.geometry.dispose();} },
  };
}
