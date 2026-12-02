// Compact tracked excavator. The working plane is local Z/Y; the cab is on the road-facing side.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function buildExcavator(kit, yard) {
  const machine = new T.Group();
  machine.name = "履带挖掘机";
  machine.position.set(7.45, .065, -7.40);
  machine.rotation.y = -.18;
  yard.add(machine);
  const parts = kit.block(machine), chassisPlates = [], armPlates = [];
  const pivot = new T.Group(), arm = new T.Group();
  pivot.name = "挖机动臂主销"; pivot.position.set(0,1.20,.53);
  arm.position.copy(pivot.position).negate();
  machine.add(pivot); pivot.add(arm);
  const armParts = kit.block(arm);
  const yellow = "#e9ab48", gold = "#ba793e", rubber = "#465056", navy = "#435861";
  // Extruded side plates give the tracks, dog-legged boom and bucket their distinct silhouettes.
  function plate(color, x, depth, profile, batch=chassisPlates) {
    const shape = new T.Shape(profile.map(([z,y]) => new T.Vector2(z,y)));
    const g = new T.ExtrudeGeometry(shape, {depth, bevelEnabled:false});
    g.translate(0,0,-depth/2).rotateY(-Math.PI/2).translate(x,0,0);
    const shade = new T.Color(color), colors = new Float32Array(g.attributes.position.count*3);
    for (let i=0;i<colors.length;i+=3) {colors[i]=shade.r; colors[i+1]=shade.g; colors[i+2]=shade.b;}
    g.setAttribute("color",new T.BufferAttribute(colors,3));
    batch.push(g);
  }
  for (const side of [-1,1]) {
    const x=side*.71;
    plate(rubber,x,.34,[[-1.10,.17],[-.90,.035],[.81,.035],[1.10,.20],[1.12,.39],[.91,.58],[-.91,.58],[-1.13,.40]]);
    plate("#737a70",x+side*.17,.028,[[-.96,.24],[-.77,.14],[.78,.14],[.98,.25],[.95,.39],[.79,.46],[-.78,.46],[-.95,.38]]);
    for (const z of [-.77,-.38,0,.38,.77]) {
      parts.part("tube","#424e51",x+side*.198,.30,z,.27,.045,.27,0,0,Math.PI/2);
      parts.part("tube","#90948a",x+side*.227,.30,z,.088,.015,.088,0,0,Math.PI/2);
    }
    for(let i=0;i<11;i++) parts.box("#596365",x,.064,-.79+i*.156,.36,.035,.056);
  }
  parts.box(navy,0,.47,.06,1.45,.28,1.61);
  parts.part("tube","#737873",0,.63,0,1.28,.19,1.28);
  plate(yellow,0,1.67,[[-1.10,.84],[-.93,.70],[.81,.70],[.95,.84],[.77,1.10],[-.78,1.38],[-1.10,1.26]]);
  plate(gold,0,1.69,[[-1.08,.84],[-.93,.71],[.76,.71],[.84,.80],[-.83,.88]]);
  parts.box("#8a7960",.50,1.308,-.60,.51,.048,.57);
  for(let i=0;i<4;i++) parts.box(navy,.50,1.34,-.81+i*.13,.42,.023,.045);
  // Panoramic cab, cream roof and narrow corner pillars.
  plate(navy,-.43,.70,[[-.82,1.20],[.43,1.13],[.57,1.37],[.37,2.47],[-.70,2.47],[-.85,2.32]]);
  plate("#87a7a7",-.79,.018,[[-.73,1.50],[.42,1.44],[.28,2.33],[-.64,2.33]]);
  parts.box(navy,-.816,1.93,-.34,.032,.88,.055);
  parts.box("#d4cbab",-.43,2.49,-.19,.86,.105,1.26, -.02);
  parts.box("#a9c0b3",-.43,1.90,.466,.57,.86,.032,-.17);
  parts.box(navy,-.817,1.43,-.56,.028,.044,.19);
  // Plate boom, dipper, ram barrels and exposed silver piston rods.
  plate(yellow,.20,.29,[[.37,.98],[.68,1.02],[1.21,2.04],[2.15,2.91],[2.26,3.13],[2.06,3.24],[1.04,2.51],[.63,1.91]],armPlates);
  plate(gold,.20,.32,[[2.04,3.17],[2.23,3.20],[2.46,2.59],[2.64,1.27],[2.49,1.17],[2.21,2.29]],armPlates);
  armParts.rod(gold,[.20,2.53,1.25],[.20,2.96,1.83],.126);
  armParts.rod("#d4d6cb",[.20,2.93,1.78],[.20,3.17,2.13],.068);
  armParts.rod(navy,[.20,2.63,2.54],[.20,1.79,2.74],.088);
  armParts.rod("#d1d1c4",[.20,1.84,2.72],[.20,1.40,2.68],.05);
  for(const [z,y] of [[.53,1.20],[2.14,3.10],[2.56,1.31]]) {
    armParts.part("tube",navy,.20,y,z,.196,.366,.196,0,0,Math.PI/2);
    armParts.part("tube","#d5c69e",.002,y,z,.088,.018,.088,0,0,Math.PI/2);
  }
  const bucket=[[2.49,1.39],[2.72,1.38],[2.81,1.02],[2.71,.79],[2.39,.71],[2.05,.76],[2.38,.90]];
  for(const x of [-.07,.47]) plate("#586469",x,.075,bucket,armPlates);
  for(const [a,b] of [[1,2],[2,3],[3,4],[4,5]]) {
    const [za,ya]=bucket[a], [zb,yb]=bucket[b];
    armParts.box("#65706e",.20,(ya+yb)/2,(za+zb)/2,.54,.068,Math.hypot(zb-za,yb-ya),-Math.atan2(yb-ya,zb-za));
  }
  for(const x of [.005,.20,.395]) armParts.box("#c8b992",x,.735,2.05,.065,.065,.22,-.12);
  parts.box("#9a8768",0,.25,1.30,1.76,.34,.10,.17);
  for(const x of [-.43,.43]) parts.rod(navy,[x,.30,.71],[x,.22,1.29],.085);
  parts.bake(); armParts.bake();
  const material=new T.MeshToonMaterial({vertexColors:true,gradientMap:kit.material.gradientMap});
  function fitPlates(parent,name,plates) {
    const geo=mergeGeometries(plates);
    plates.forEach(g=>g.dispose());
    const shell=new T.Mesh(geo,material);
    shell.name=name; parent.add(shell);
    return geo;
  }
  const bodyGeo=fitPlates(machine,"履带与机身钢板",chassisPlates);
  const boomGeo=fitPlates(arm,"双节动臂与铲斗",armPlates);

  // The ram's foot is on the chassis; its head follows the boom. Vary only the exposed rod length.
  const barrel=new T.Group(), piston=new T.Group();
  barrel.name="举升油缸下铰";piston.name="伸缩活塞杆";
  barrel.position.set(.2,1.14,.84);piston.position.y=.83;
  machine.add(barrel);barrel.add(piston);
  const fixed=kit.block(barrel), chrome=kit.block(piston);
  fixed.part("tube",navy,0,.46,0,.153,.92,.153);
  chrome.part("tube","#cbd1c6",0,.5,0,.082,1,.082);
  fixed.bake();chrome.bake();
  const up=new T.Vector3(0,1,0), top=new T.Vector3(.20,2.37,1.48).sub(pivot.position), delta=new T.Vector3();
  function positionBoom(eye,ram,rod,lift) {
    eye.rotation.x=-.20*lift;
    delta.copy(top).applyQuaternion(eye.quaternion).add(eye.position).sub(ram.position);
    rod.scale.y=delta.length()-rod.position.y;
    ram.quaternion.setFromUnitVectors(up,delta.normalize());
  }
  return {
    pose(lift) {positionBoom(pivot,barrel,piston,lift);},
    park(copy) {positionBoom(copy.getObjectByName(pivot.name),copy.getObjectByName(barrel.name),copy.getObjectByName(piston.name),0);},
    dispose() {bodyGeo.dispose();boomGeo.dispose();material.dispose();},
  };
}
