// Local metres on the campus student's head joint, facing -Z. The jaw, fringe,
// nose and face marks share one surface so the profile survives a camera orbit.
import * as T from "three";

export function illustratedHead(sex, gradientMap) {
  const female=sex==="female", group=new T.Group();
  group.name=female?"女生短发与侧刘海":"男生短发与眉眼";
  const materials=new Map(), geometries=[];
  function material(color, flat=false) {
    const key=color+String(flat);
    if (!materials.has(key)) materials.set(key,flat
      ? new T.MeshBasicMaterial({color,side:T.DoubleSide})
      : new T.MeshToonMaterial({color,gradientMap,side:T.DoubleSide}));
    return materials.get(key);
  }
  function surface(name,points,indices,color,flat=false) {
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(points.flat(),3));
    g.setIndex(indices); g.computeVertexNormals();
    const mesh=new T.Mesh(g,material(color,flat));
    mesh.name=name;mesh.castShadow=!flat;group.add(mesh);geometries.push(g);
    return mesh;
  }
  const skin=female?0xf0bc9d:0xe2ac8d, hair=female?0x34333b:0x30363c;
  // Height, half-width, forward radius and depth of each ring's centre.
  const face=[
    [-.119,.041,.043,-.005],[-.086,.052,.061,-.029],[-.057,.084,.083,-.035],
    [.001,.113,.112,-.022],[.058,.119,.117,-.014],[.115,.119,.113,-.003],
    [.164,.104,.089,.004],[.198,.060,.055,.009],[.206,.008,.008,.012],
  ];
  function contour(layers,name,color) {
    const n=24, points=[],indices=[];
    for(const row of layers) for(let j=0;j<n;j++)points.push(row(j*2*Math.PI/n));
    for(let i=1;i<layers.length;i++) for(let j=0;j<n;j++){
      const a=(i-1)*n+j,b=(i-1)*n+(j+1)%n,c=b+n,d=a+n;
      indices.push(a,d,b,b,d,c);
    }
    surface(name,points,indices,color);
  }
  contour(face.map(([y,rx,rz,cz])=>t=>[rx*Math.sin(t),y,cz-rz*Math.cos(t)]),"颌线与面颊",skin);
  function skinZ(x,y) {
    const i=face.findIndex(r=>r[0]>=y),a=face[Math.max(0,i-1)],b=face[i<0?face.length-1:i];
    const s=T.MathUtils.clamp((y-a[0])/(b[0]-a[0]||1),0,1),lerp=(k)=>T.MathUtils.lerp(a[k],b[k],s);
    return lerp(3)-lerp(2)*Math.sqrt(Math.max(.018,1-(x/lerp(1))**2));
  }
  function facePatch(name,xy,color,lift) {
    const pts=xy.map(([x,y])=>[x,y,skinZ(x,y)-lift]);
    const triangles=T.ShapeUtils.triangulateShape(xy.map(([x,y])=>new T.Vector2(x,y)),[]).flat();
    surface(name,pts,triangles,color,true);
  }
  for(const sign of [-1,1]){
    const at=pts=>pts.map(([x,y])=>[x*sign,y]);
    facePatch("眼白",at([[.017,.048],[.039,.063],[.068,.059],[.081,.052],[.065,.038],[.036,.035]]),0xf8ece0,.004);
    facePatch("虹膜",at([[.039,.058],[.057,.059],[.061,.052],[.056,.039],[.046,.037],[.039,.043]]),0x34343a,.008);
    facePatch("上眼线",at([[.014,.049],[.034,.065],[.056,.069],[.084,.059],[.079,.052],[.055,.061],[.036,.060]]),0x2d292b,.010);
    facePatch("眉线",at([[.017,.079],[.040,.092],[.068,.090],[.081,.081],[.057,.084],[.03,.080]]),hair,.005);
    const ear=new T.Mesh(new T.SphereGeometry(1,9,7),material(skin));
    ear.position.set(sign*.112,.013,-.012); ear.scale.set(.022,.029,.021);
    group.add(ear);geometries.push(ear.geometry);
  }
  surface("鼻梁和鼻尖",[[0,.057,skinZ(0,.057)-.004],[-.014,.004,skinZ(-.014,.004)],
    [.014,.004,skinZ(.014,.004)],[0,.003,skinZ(0,.003)-.024],[0,-.009,skinZ(0,-.009)]],
    [0,1,3,0,3,2,1,4,3,3,4,2],skin);
  facePatch("唇线",[[-.028,-.036],[-.004,-.034],[.023,-.031],[.012,-.038],[-.009,-.039]],0x9f6358,.003);
  // The back of the bob sits below the ear. The male cut exposes the nape.
  const hairline=t=>{
    const front=Math.cos(t), side=Math.sin(t);
    if(front<0) return (female?-.064:-.026)+.024*(1+front);
    const sides=female?-.033:.006;
    return sides+(female?.142:.119)*front**1.28-.022*side*front;
  };
  const hairRows=[
    t=>[.126*Math.sin(t),hairline(t),.002-.144*Math.cos(t)],
    t=>[.138*Math.sin(t),.095+hairline(t)*.28,.014-.159*Math.cos(t)],
    t=>[.119*Math.sin(t),.177+.012*Math.cos(t),.016-.137*Math.cos(t)],
    t=>[.072*Math.sin(t),.212+.006*Math.sin(t),.018-.084*Math.cos(t)],
    t=>[.002*Math.sin(t),.222,.018-.002*Math.cos(t)],
  ];
  contour(hairRows,"整块发盖",hair);
  for(const [lo,hi,tip,y] of (female ? [[-.98,-.46,-.77,.008],[-.72,.04,-.55,.060],[-.18,.54,-.06,.079],[.48,1.08,.87,.038]]
                                      : [[-1,-.48,-.86,.052],[-.53,.07,-.27,.085],[-.09,.46,.31,.071],[.39,1.02,.78,.054]])){
    const a=hairRows[1](lo),b=hairRows[1](hi),end=hairRows[0](tip);
    end[1]=y;end[2]-=.005;
    const mid=hairRows[1]((lo+hi)/2);mid[1]+=.054;mid[2]-=.008;
    surface("额前发束",[a,b,end,mid],[0,2,3,3,2,1],hair);
  }
  group.userData.release=()=>{for(const g of geometries)g.dispose();for(const m of materials.values())m.dispose();};
  return group;
}
