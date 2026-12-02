// Paint is flat on a court. The named model lines stay editable and pickable;
// their measured quadrilaterals also make a mipmapped coverage tile so distant
// stripes average into the surface rather than blinking on and off per triangle.
import * as T from "three";

const tiles = new Map();
const cols=512, rows=1024;

function fillStroke(mask, corners, width, length) {
  const p=corners.map(([x,,z])=>[(x/width+.5)*cols,(z/length+.5)*rows]);
  const cross=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
  const sign=Math.sign(cross(p[0],p[1],p[2][0],p[2][1]));
  if(!sign)return;
  const x0=Math.max(0,Math.floor(Math.min(...p.map(a=>a[0])))),x1=Math.min(cols,Math.ceil(Math.max(...p.map(a=>a[0]))));
  const y0=Math.max(0,Math.floor(Math.min(...p.map(a=>a[1])))),y1=Math.min(rows,Math.ceil(Math.max(...p.map(a=>a[1]))));
  const edges=p.map((a,i)=>{
    const b=p[(i+1)%4],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
    return [-dy*sign/len,dx*sign/len,(a[0]*dy-a[1]*dx)*sign/len];
  });
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    let distance=1;
    for(const [a,b,c] of edges)distance=Math.min(distance,a*(x+.5)+b*(y+.5)+c);
    const i=y*cols+x;
    mask[i]=Math.max(mask[i],Math.round(255*Math.min(1,Math.max(0,distance+.5))));
  }
}

export function courtPaint(field,type,width,length,colour) {
  const mask=tiles.has(type)?null:new Uint8Array(rows*cols);
  return {
    quad(name,ink,...corners) {
      if(mask)fillStroke(mask,corners,width,length);
      field.quad(name,ink,...corners.map(([x,,z])=>[x,.564,z]));
    },
    finish(mesh) {
      if(mask){
        const tile=new T.DataTexture(mask,cols,rows,T.RedFormat);
        tile.name=type+" · 场线覆盖率";
        tile.minFilter=T.LinearMipmapLinearFilter;tile.magFilter=T.LinearFilter;
        tile.generateMipmaps=true;tile.anisotropy=8;tile.needsUpdate=true;
        tiles.set(type,tile);
      }
      const origin=field.frame(0,0,0), u=field.frame(1,0,0).sub(origin),v=field.frame(0,0,1).sub(origin);
      u.divideScalar(u.lengthSq()*width);v.divideScalar(v.lengthSq()*length);
      const pos=mesh.geometry.attributes.position,uv=new Float32Array(pos.count*2),at=new T.Vector3();
      for(let i=0;i<pos.count;i++) {
        at.fromBufferAttribute(pos,i).sub(origin);
        uv[2*i]=.5+u.dot(at);uv[2*i+1]=.5+v.dot(at);
      }
      mesh.geometry.setAttribute("uv",new T.BufferAttribute(uv,2));
      mesh.material.map=tiles.get(type);
      mesh.material.vertexColors=false;
      mesh.material.onBeforeCompile=shader=>{
        shader.uniforms.courtFloor={value:new T.Color(colour)};
        shader.uniforms.courtLine={value:new T.Color(0xf5f1dc)};
        shader.fragmentShader="uniform vec3 courtFloor, courtLine;\n"+shader.fragmentShader
          .replace("#include <map_fragment>","diffuseColor.rgb=mix(courtFloor,courtLine,texture2D(map,vMapUv).r);");
      };
    }
  };
}
