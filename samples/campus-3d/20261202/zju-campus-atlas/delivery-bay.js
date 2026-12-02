import * as T from "three";
import { buildConstructionYard, makeAggregate } from "./construction-yard.js";
import { buildRoadPuddle } from "./road-puddle.js";
import { deliverySite as site, truckShape } from "./delivery-crossing.js";

export function buildDeliveryBay(kit) {
  const group = new T.Group();
  group.name = "校园工地 · 施工便门与倒车工程车";
  group.position.set(site.x, site.y, site.z);
  group.rotation.y = Math.atan2(site.dx, site.dz);
  const aggregate = makeAggregate(kit);
  const yard = buildConstructionYard(kit,group,aggregate);

  const truck = new T.Group();
  truck.name = "运输砂石的自卸工程车";
  group.add(truck);
  const k = kit.block(truck);
  const deep = "#374953", steel = "#556a6f", jade = "#598477";
  const bed = "#bd7651", rim = "#d6a176", light = "#e5d9b9";
  k.box(deep,-.30,.61,0,5.98,.24,1.27);
  k.box("#647473",-1.33,.88,0,4.97,.18,1.41);
  k.box(jade,1.92,1.18,0,1.57,1.04,1.62);
  k.box("#a9c2b9",1.98,1.90,0,1.22,.69,1.49);
  k.box(jade,1.96,2.27,0,1.42,.11,1.65);
  k.box("#628688",2.603,1.91,0,.042,.48,1.35);
  k.box(light,2.639,1.643,0,.047,.064,1.43);
  k.box("#496063",2.70,1.23,0,.065,.25,.74);
  for(const y of [1.17,1.25,1.33]) k.box("#8d9f99",2.74,y,0,.025,.021,.72);
  k.box("#a2a9a0",2.72,.88,0,.13,.19,1.66);

  // The bed is open, including the tailgate rim. The load sits inside four steel panels.
  k.box("#8b7966",-1.48,1.035,0,4.80,.19,1.72);
  aggregate.place(truck,"敞斗内的砂石",-1.47,1.17,0,4.59,1.18,1.64);
  k.box(bed,.93,1.62,0,.14,1.19,1.83);
  k.box(rim,1.11,2.22,0,.55,.088,1.91);
  for(const side of [-1,1]) {
    const z=side*.875;
    k.box(bed,-1.46,1.53,z,4.80,.95,.082);
    k.box(rim,-1.46,2.028,z,4.86,.089,.14);
    k.box("#895d4d",-1.46,1.12,z,4.84,.103,.124);
    for(const x of [-3.68,-2.90,-2.12,-1.34,-.56,.22,.82])
      k.box("#d1986f",x,1.56,z*1.044,.11,.84,.063,0,0,-.15);
    for(let i=0;i<6;i++) k.box(i%2?light:"#ac5547",-3.54+i*.77,.998,z,.31,.083,.065);
    k.box("#638788",2.00,1.92,side*.755,1.01,.47,.032);
    k.box(jade,1.80,1.92,side*.778,.061,.48,.028);
    k.box(light,1.93,1.51,side*.822,1.18,.065,.018);
    k.box(deep,1.54,1.43,side*.827,.14,.044,.027);
    k.rod(deep,[2.34,1.74,side*.80],[2.50,1.88,side*1.00],.04);
    k.box(steel,2.49,1.94,side*1.025,.12,.25,.074);
    k.box("#adbbb5",2.51,1.94,side*1.063,.085,.185,.016);
    k.box("#d6cda9",2.716,1.22,side*.62,.06,.18,.28);
    for(const x of [-3.38,1.47]) k.box(deep,x,.43,side*.79,.071,.49,.24);
    k.box("#80918a",1.41,.66,side*.79,.48,.08,.21);
  }
  k.box(bed,-3.875,1.55,0,.068,.96,1.78);
  k.box(rim,-3.882,2.03,0,.12,.09,1.82);
  for(const z of [-.70,-.25,.25,.70]) k.box("#cb936c",-3.925,1.55,z,.041,.78,.072);
  for(const side of [-1,1]) {
    k.part("tube",steel,-3.91,1.94,side*.59,.12,.31,.12,Math.PI/2);
    k.box(deep,-3.93,.83,side*.62,.10,.17,.43);
    k.box("#b76851",-3.989,.84,side*.67,.024,.10,.11);
    k.box("#c89b58",-3.989,.84,side*.80,.024,.10,.10);
    k.box("#b8c9bd",-3.989,.84,side*.47,.024,.10,.096);
  }
  k.box("#63716e",-3.985,.59,0,.11,.12,1.80);
  k.box("#d6b66b",-3.997,.84,0,.031,.134,.35);
  k.bake();

  const pickables = truck.children.slice();
  const wheels=[];
  for (const x of [-2.85,1.98]) for (const side of [-1,1]) {
    const wheel = new T.Group();
    wheel.name = "滚动的车轮";
    wheel.position.set(x,.456,side*.79);
    const w = kit.block(wheel);
    w.part("tube",deep,0,0,0,.90,.245,.90,Math.PI/2);
    w.part("tube","#89968e",0,0,side*.133,.51,.027,.51,Math.PI/2);
    w.part("tube","#4c6263",0,0,side*.152,.28,.026,.28,Math.PI/2);
    for(let i=0;i<5;i++){
      const angle=i*Math.PI*2/5;
      w.part("tube","#c7cfc3",.19*Math.cos(angle),.19*Math.sin(angle),side*.153,.052,.028,.052,Math.PI/2);
    }
    w.bake(); truck.add(wheel); wheels.push(wheel); pickables.push(...wheel.children);
  }
  for (const part of pickables) part.userData.id = "ride-delivery-truck";
  const puddle=buildRoadPuddle(group,site,truck,wheels);

  // Lamps use their own unlit material so their lit and unlit frames read in full daylight.
  const lampMaterials = [];
  function lamps(name,color,parts) {
    const g = new T.Group();
    g.name = name;
    const material = new T.MeshBasicMaterial({color});
    lampMaterials.push(material);
    for (const [x,y,z,w,h,d] of parts) {
      const m = new T.Mesh(kit.geo.box,material);
      m.position.set(x,y,z); m.scale.set(w,h,d); g.add(m);
    }
    truck.add(g);
    return g;
  }
  const hazards=lamps("同步闪烁的琥珀色双闪","#ffbd43",[-1,1].flatMap(s=>[
    [-4.006,.84,s*.80,.023,.105,.11],[-3.70,1.94,s*.936,.16,.085,.035],[-3.926,1.83,s*.76,.046,.077,.13],[2.56,1.18,s*.817,.12,.072,.032]]));
  const reverse=lamps("白色倒车灯","#fff9da",[-1,1].map(s=>[-4.006,.84,s*.47,.023,.105,.105]));
  // The warning bars move with the rear over the red paving and stop at the white line.
  const guide = new T.Group();
  guide.name = "工地出车警示纹";
  const marks = kit.block(guide);
  for (const side of [-1,1]) for(let i=0;i<3;i++)
    marks.box(i%2 ? "#b39155" : "#eed28a",.20+i*.46,.025,side*1.11,.28,.008,.16,0,side*.38);
  marks.bake();
  group.add(guide);
  const shadeMaterial = new T.MeshBasicMaterial({color:"#41535c", transparent:true, opacity:.23, depthWrite:false, side:T.DoubleSide});
  const shape = new T.Shape();
  // The painted contact shadow follows the same sun as the rider (-400,750,200).
  const sx = (400*site.dz + 200*site.dx)/750, sz = (400*site.dx - 200*site.dz)/750;
  const outline = [[-3.88,-.87,2.08], [.98,-.87,2.24], [2.76,-.80,2.27],
                   [2.76,.80,2.27], [.98,.87,2.24], [-3.88,.87,2.08]];
  for (const [i,[x,z,h]] of outline.entries()) {
    const px=x+sx*h, pz=-(z+sz*h);
    if (i) shape.lineTo(px,pz); else shape.moveTo(px,pz);
  }
  const shade = new T.Mesh(new T.ShapeGeometry(shape).rotateX(-Math.PI/2),shadeMaterial);
  shade.name="车厢投影"; shade.position.y=.084; shade.renderOrder=1; truck.add(shade);

  function pose(rear,phase,time) {
    // The rear face of the bumper is local -4.04.
    truck.position.x=rear+4.04;
    yard.pose(phase,time,(truckShape.parked-rear)/(truckShape.parked-truckShape.extended));
    for (const wheel of wheels) wheel.rotation.z=(truckShape.parked-rear)/.45;
    hazards.visible=phase !== "parked" && phase !== "clear" && time % .79 < .41;
    reverse.visible=phase === "warning" || phase === "backing" || phase === "blocked";
    guide.visible=reverse.visible;
    guide.position.x=rear;
  }
  pose(truckShape.parked,"parked",0);
  return {
    group, truck, pickables, pose, puddle,
    parkExport(root) {
      const bay = root.getObjectByName(group.name);
      if (!bay) return;
      puddle.parkExport(bay);
      yard.park(bay);
      bay.getObjectByName(truck.name).position.x = truckShape.parked + 4.04;
      bay.traverse(part => {
        if (part.name === "滚动的车轮") part.rotation.z = 0;
        if (part.name === hazards.name || part.name === reverse.name || part.name === guide.name) part.visible = false;
      });
    },
    dispose() {
      puddle.dispose();
      yard.dispose();
      aggregate.dispose();
      for (const m of lampMaterials) m.dispose();
      shade.geometry.dispose();
      shadeMaterial.dispose();
    },
  };
}
