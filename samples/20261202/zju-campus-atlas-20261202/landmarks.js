import { pavingMaterial, pavingUVs } from "./street-paving.js";
import { libraryGableScreen, libraryPortal } from "./qiushi-precinct.js";
import { MeshDraft } from "./mesh-draft.js";
import mainGrounds from "./details/main-library-grounds.json";
import * as T from "three";
import { libraryWall, libraryWestWalk } from "./commute-frontages.js";

// Coordinates are screen samples on two official Zijingang tiles, assembled at the same resolution.
// Convert points on the illustration to local map coordinates before sharing the main projection.
const spacing = 0.37041740750148167;
const main = [-207.99661332648247, 358.62670391984284];
const basic = [455.7913809157908, 74.14613495860249];
const sourcePoint = (anchor, x, y) => [
  anchor[0] + x * spacing,
  anchor[1] - y * spacing,
];
// The long edge of the mapped entrance forecourt runs parallel to the library façade.
// Both adjoining paving meshes use this direction and the same world-space UV origin.
export function libraryPlazaAxis(toWorld) {
  const edge = mainGrounds.find(plot => plot.name === "主馆广场").outline;
  return toWorld(sourcePoint(main, ...edge.at(-1))).sub(toWorld(sourcePoint(main, ...edge[0]))).normalize();
}
export function landmarkPerimeter(f) {
  if (f.id === "1222")
    return [
      [89, 530],
      [309, 609],
      [445, 438],
      [225, 359],
      [89, 530],
    ].map(([x, y]) => sourcePoint(main, x, y));
  if (f.id === "839") {
    const center = sourcePoint(basic, 305, 415);
    return Array.from({ length: 49 }, (_, i) => {
      const a = (i * Math.PI) / 24;
      return [
        center[0] + 16.4 * Math.cos(a),
        center[1] + 16.4 * Math.SQRT1_2 * Math.sin(a),
      ];
    });
  }
  return null;
}
export const mainLibraryReport =
  "https://www.zju.edu.cn/2023/1121/c32859a2829170/pagem.htm";
export function knownFloors(f) {
  return f.id === "1222" ? 6 : f.floors;
}
export function landmarkParts(f, group, toWorld, paint, context) {
  if (!["1222", "839"].includes(f.id)) return [];
  const parts = [];
  function mesh(g, m, name) {
    const o = new T.Mesh(g, m);
    o.name = name;
    o.userData = { id: f.id, name: f.name };
    group.add(o);
    parts.push(o);
    return o;
  }
  function patch(vertices, faces, color, name) {
    const g = new T.BufferGeometry();
    g.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        faces.flatMap((i) => vertices[i].toArray()),
        3,
      ),
    );
    g.computeVertexNormals();
    return mesh(g, paint(color, false), name);
  }
  function rib(a, b, width, color, name) {
    const direction = b.clone().sub(a),
      length = direction.length();
    const o = mesh(new T.BoxGeometry(width, length, width), paint(color), name);
    o.position.copy(a).lerp(b, 0.5);
    o.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      direction.normalize(),
    );
    return o;
  }
  if (f.id === "1222") {
    const A = toWorld(sourcePoint(main, 89, 530)),
      B = toWorld(sourcePoint(main, 309, 609)),
      D = toWorld(sourcePoint(main, 225, 359));
    function p(u, v, h) {
      return A.clone()
        .addScaledVector(B.clone().sub(A), u)
        .addScaledVector(D.clone().sub(A), v)
        .add(new T.Vector3(0, h, 0));
    }
    function block(u, U, v, V, h, color, name, bottom = 0.4) {
      const base = [
          [u, v],
          [U, v],
          [U, V],
          [u, V],
        ],
        verts = base
          .map(([x, z]) => p(x, z, bottom))
          .concat(base.map(([x, z]) => p(x, z, h)));
      patch(verts, [4, 5, 6, 4, 6, 7], color, name + " · 屋面");
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4,
          shade = [0xa69885, 0xb9ab96, 0xc3b9a5, 0xa99b87][i];
        // The photographed east gables and their portal have real recessed faces.
        if (i === 1 && ["南侧馆舍","北侧馆舍","南侧主厅","北侧主厅","东侧连廊"].includes(name)) continue;
        patch(verts, [i, j, j + 4, i, j + 4, i + 4], shade, name + " · 外墙");
        if (h > 2 && context) {
          const center = verts[0].clone().lerp(verts[2], 0.5);
          const drawFace = (start, end, baseHeight) =>
            libraryWall(start, end, center, baseHeight, h, group, context, f);
          if (name === "南侧馆舍" && i === 0) {
            const doorLeft = p(0.349, v, bottom),
              doorRight = p(0.661, v, bottom);
            drawFace(verts[i], doorLeft, bottom);
            drawFace(doorLeft, doorRight, 6.45);
            drawFace(doorRight, verts[j], bottom);
          } else drawFace(verts[i], verts[j], bottom);
        }
      }
    }
    function hipGable(v, V) {
      const u = 0.13,
        U = 0.989,
        eave = 19.6,
        shoulder = 21.6,
        ridge = 25.4;
      const verts = [
        p(u, v, eave),
        p(U, v, eave + 1.04),
        p(U, V, eave + 1.04),
        p(u, V, eave),
        p(u + 0.04, v + 0.065, shoulder),
        p(U - 0.04, v + 0.065, shoulder),
        p(U - 0.04, V - 0.065, shoulder),
        p(u + 0.04, V - 0.065, shoulder),
        p(u + 0.04, (v + V) / 2, ridge),
        p(U - 0.04, (v + V) / 2, ridge),
      ];
      const faces = [
        [0, 1, 5, 0, 5, 4],
        [1, 2, 6, 1, 6, 5],
        [2, 3, 7, 2, 7, 6],
        [3, 0, 4, 3, 4, 7],
        [4, 5, 9, 4, 9, 8],
        [6, 7, 8, 6, 8, 9],
        [4, 8, 7],
        [5, 6, 9],
      ];
      const tones = [
        0x676e6b, 0x64706c, 0x838b80, 0x797d74, 0x5e6865, 0x76827b, 0x9d917d,
        0xdad9cb,
      ];
      faces.forEach((face, i) => patch(verts, face, tones[i], "歇山瓦面"));
      // The twin white gables have a narrow dark rake which carries down to the eaves.
      for (const e of [5,6]) rib(verts[e],verts[9],.32,0x474e4f,"东山墙博风板");
      // Dark fascia and a real soffit keep the white gable legible at street height.
      const apron = new MeshDraft((x,y,z)=>p(x,z,y));
      for(let j=0;j<16;j++){
        const a=j/16,b=(j+1)/16;
        const tip=t=>eave+0.27+0.77*Math.pow(Math.abs(2*t-1),3);
        const at=(t,u,y)=>[u,y,v+(V-v)*t];
        apron.quad("挑出黑檐的卷边",0x434c4c,at(a,U+.009,tip(a)-.29),at(b,U+.009,tip(b)-.29),at(b,U+.009,tip(b)),at(a,U+.009,tip(a)));
        apron.quad("黑檐檐底",0x545851,at(a,U+.009,tip(a)-.29),at(b,U+.009,tip(b)-.29),at(b,U-.043,eave-.39),at(a,U-.043,eave-.39));
        apron.quad("山墙端檐压顶",0x6c7471,at(a,U+.009,tip(a)),at(b,U+.009,tip(b)),at(b,U-.002,eave+1.05),at(a,U-.002,eave+1.05));
      }
      apron.finish(group,context,f);
      for (let i = 1; i < 26; i++) {
        const t = i / 26;
        for (const [edge0, edge1, top0, top1] of [
          [4, 5, 8, 9],
          [7, 6, 8, 9],
        ]) {
          rib(
            verts[edge0].clone().lerp(verts[edge1], t),
            verts[top0].clone().lerp(verts[top1], t),
            0.1,
            0x6e7770,
            "瓦垄",
          );
        }
      }
      rib(verts[8], verts[9], 0.54, 0x4e534e, "正脊");
    }
    block(0, 1, 0, 1, 1, 0xd0c5b0, "院落基座");
    block(0.025, 0.975, 0.025, 0.34, 15.4, 0xbeb9ab, "南侧馆舍");
    block(0.025, 0.975, 0.65, 0.975, 15.4, 0xbeb9ab, "北侧馆舍");
    block(0.14, 0.975, 0.025, 0.35, 19.2, 0xc1b9a9, "南侧主厅", 15.4);
    block(0.14, 0.975, 0.65, 0.975, 19.2, 0xc1b9a9, "北侧主厅", 15.4);
    block(0.17, 0.29, 0.34, 0.65, 12.6, 0xd2cdc0, "西侧连廊");
    block(0.82, 0.952, 0.34, 0.65, 16.55, 0xd2cdc0, "东侧连廊", 7.12);
    const axis = A.distanceTo(D), depth = A.distanceTo(B);
    const front = (v,u) => new MeshDraft((x,y,z)=>p(u-z/depth,v+x/axis,y));
    const ends = front(0,.975);
    for (const [lo,hi] of [[.025,.34],[.65,.975]])
      libraryGableScreen(ends.local((x,y,z)=>[x+axis*lo,y,z]),(hi-lo)*axis);
    libraryPortal(ends.local((x,y,z)=>[x+axis*.34,y,z+.023*depth]),.31*axis,.132*depth);
    const entry = ends.local((x,y,z)=>[x+axis*.495,y,z]);
    for(let j=0;j<5;j++){
      const v=-3.75+j*.43, h=.43+j*.14;
      entry.box("东门花岗石踏步",j%2?0xc4c4b9:0xcac8ba,-6.53,6.53,.24,h,v,v+.44);
    }
    ends.finish(group,context,f);
    // Raised entrance, recessed glass doors and the deep lintel below the southern eave.
    for (let i = 0; i < 4; i++) {
      const v = -0.026 + i * 0.007;
      patch(
        [
          p(0.37, v, i * 0.22 + 0.22),
          p(0.64, v, i * 0.22 + 0.22),
          p(0.64, 0.026, i * 0.22 + 0.22),
          p(0.37, 0.026, i * 0.22 + 0.22),
        ],
        [0, 1, 2, 0, 2, 3],
        0xcac3b2,
        "入口台阶",
      );
    }
    patch(
      [
        p(0.36, 0.023, 1),
        p(0.65, 0.023, 1),
        p(0.65, 0.023, 5.8),
        p(0.36, 0.023, 5.8),
      ],
      [0, 1, 2, 0, 2, 3],
      0x425452,
      "入口玻璃门",
    );
    for (let i = 0; i < 6; i++) {
      const u = 0.36 + i * 0.058;
      rib(p(u, 0.015, 1), p(u, 0.015, 5.9), 0.4, 0xbfaf95, "门框");
    }
    // Each canopy bay has a pair of human-height glass leaves and a transom.
    const doors = new MeshDraft((u,y,v) => p(u,v,y));
    for (let bay=0; bay<5; bay++) {
      const middle = .389 + bay*.058;
      for (const side of [-1,1]) {
        const jamb = middle + side*.015;
        doors.rod("玻璃门侧梃",0x768580,[jamb,1,.021],[jamb,3.45,.021],.043,4);
        const handle = middle+side*.002;
        doors.rod("双扇门拉手",0xb1b2a5,[handle,1.82,.019],[handle,2.42,.019],.028,6);
      }
      doors.rod("门扇合缝",0x637274,[middle,1,.021],[middle,3.45,.021],.043,4);
      doors.rod("门厅上亮横框",0x88938c,[middle-.029,3.45,.021],[middle+.029,3.45,.021],.063,4);
      doors.quad("门上亮窗",0x66838a,[middle-.027,3.52,.0225],[middle+.027,3.52,.0225],
        [middle+.027,5.64,.0225],[middle-.027,5.64,.0225]);
    }
    doors.finish(group,context,f);
    rib(p(0.35, 0.014, 5.9), p(0.66, 0.014, 5.9), 1.05, 0xa66a4c, "入口门楣");
    hipGable(0.006, 0.37);
    hipGable(0.63, 0.994);
    if (context) {
      const west = A.clone().sub(B).normalize();
      libraryWestWalk(A, D, west.x, west.z, group, context, f);
      group.userData.streetElevationBasis =
        "浙江大学图书馆馆区实景与校图 1222；东庭双山墙、石翼与穿廊按照片比例建模";
    }
  } else if (f.id === "839") {
    const center = toWorld(sourcePoint(basic, 305, 415));
    function cylinder(radius, lower, upper, material, name) {
      const g = new T.CylinderGeometry(radius, radius, upper - lower, 40);
      const obj = mesh(g, paint(material), name);
      obj.position.copy(center);
      obj.position.y = (upper + lower) / 2;
      return obj;
    }
    cylinder(12.9, 0, 4.8, 0xb7ad99, "塔基");
    cylinder(15.8, 4.8, 56.4, 0x52605d, "玻璃筒体");
    for (let level = 2; level <= 17; level++)
      cylinder(15.88, level * 3.2, level * 3.2 + 0.3, 0x78817b, "层间横框");
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        start = center
          .clone()
          .add(new T.Vector3(15.82 * Math.cos(a), 5, 15.82 * Math.sin(a)));
      rib(
        start,
        start.clone().add(new T.Vector3(0, 51.5, 0)),
        0.25,
        0x747b73,
        "竖向框架",
      );
    }
    cylinder(16.4,56.90,57.54,0xc3c2aa,"塔冠外缘悬挑带");
    const crown = mesh(
      new T.RingGeometry(9.3, 16.4, 40).rotateX(-Math.PI / 2),
      paint(0xd7cfb8, false),
      "环形塔冠",
    );
    crown.position.copy(center);
    crown.position.y = 57.6;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        dir = new T.Vector3(Math.cos(a), 0, Math.sin(a));
      const x = center.clone().addScaledVector(dir, 9.3),
        y = center.clone().addScaledVector(dir, 16.4);
      x.y = y.y = 58;
      rib(x, y, 0.48, 0xf2e8cd, "塔冠径向肋");
      const inner=x.clone().setY(57.06), next=center.clone().add(new T.Vector3(9.3*Math.cos(a+Math.PI/4),57.06,9.3*Math.sin(a+Math.PI/4)));
      rib(inner,next,.44,0x9ca393,"塔冠内圈翻边");
      rib(x.clone().addScaledVector(dir,3.5).setY(56.42),y.clone().setY(57.32),.42,0xaeb4a4,"塔冠檐下径向托梁");
    }
  }
  return parts;
}

// Local paving and planted beds traced against the same illustrated tiles as the landmark buildings.
export function libraryPlantings(toWorld, context, feature) {
  const group = new T.Group(), d = new MeshDraft((x,y,z)=>new T.Vector3(x,y,z));
  group.name = "主馆前庭 · 花池与庭荫";
  group.userData.upperLayer = true;
  group.userData.ownerBuildingId = feature.id;
  // The campus rendering shows low red planting enclosing taller flowering shrubs
  // and shade trees. Fit them to the planted beds, preserving the approach.
  function crown(name, colors, x, y, z, radius, rise, seed) {
    const n=9, rings=[];
    for (const [layer, fraction] of [[-.60,.48],[-.22,.95],[.27,1],[.67,.52]]) {
      rings.push(Array.from({length:n},(_,i)=>{
        const a=2*Math.PI*i/n+seed+layer*.20;
        const r=radius*fraction*(1+.10*Math.sin(3*a+seed));
        return [x+r*Math.cos(a),y+layer*rise,z+.88*r*Math.sin(a)];
      }));
    }
    for (let t=0;t<3;t++) for (let i=0;i<n;i++) {
      const j=(i+1)%n;
      const tone=t===0 ? colors[0] : colors[1+Number(Math.cos(i*2*Math.PI/n+seed) < -.25 && t===2)];
      d.quad(name,tone,rings[t][i],rings[t][j],rings[t+1][j],rings[t+1][i]);
    }
    for (let i=0;i<n;i++) d.triangle(name,colors[2],new T.Vector3(...rings[3][i]),new T.Vector3(...rings[3][(i+1)%n]),new T.Vector3(x,y+.78*rise,z));
  }
  for (const [index,plot] of mainGrounds.filter(plot=>plot.planting).entries()) {
    const corners=plot.outline.map(([x,y])=>toWorld(sourcePoint(main,x,y),plot.height));
    const middle=corners.reduce((sum,p)=>sum.add(p),new T.Vector3()).divideScalar(corners.length);
    for (let side=0;side<corners.length;side++) {
      const a=corners[side], b=corners[(side+1)%corners.length], count=Math.ceil(a.distanceTo(b)/1.12);
      for (let j=0;j<count;j++) {
        const p=a.clone().lerp(b,(j+.5)/count).lerp(middle,.15);
        crown("低矮红叶花篱",[0x784e43,0x986c5b,0xb77867],p.x,.63,p.z,.71,.57,side+j);
      }
    }
    for (const side of [0,2]) {
      const p=middle.clone().lerp(corners[side],.34);
      const h=side ? 3.4 : 5.5, top=plot.height+h;
      d.rod("庭树主干",0x6c6157,[p.x,plot.height,p.z],[p.x,top-1.3,p.z],.18,7);
      const colors=side ? [0x8d756c,0xbf9991,0xd7b4a8] : [0x4f7057,0x729063,0x8ba16e];
      for (let branch=0;branch<4;branch++) {
        const a=index*2+branch*2.4, reach=branch ? h*.22 : 0;
        const x=p.x+Math.cos(a)*reach,z=p.z+Math.sin(a)*reach, y=top-(branch ? .68 : 0);
        d.rod("庭树分枝",0x776857,[p.x,top-2,p.z],[x,y-.4,z],.10,6);
        crown("庭树枝叶",colors,x,y,z,h*.32,h*.37,a);
      }
    }
  }
  // Low lawns lead the eye to the ding. The two paths pass either side;
  // keep the central sightline and all four path ends free of shrubs.
  for (const [x1,x2,z1,z2] of [[-153.1,-147.1,-166.1,-161.3],[-145.6,-138.3,-165.5,-161.2],
    [-172.0,-164.6,-166.7,-162.2],[-171,-143,-177.8,-174.2],[-169,-144,-156.4,-153.2]]) {
    d.box("东庭齐平石边",0xb8b8a7,x1,x2,.225,.282,z1,z2);
    d.box("鼎前草坪",0x9daf78,x1+.12,x2-.12,.281,.307,z1+.12,z2-.12);
  }
  for (const [z,dir] of [[-176.1,-1],[-154.7,1]]) {
    for(let i=0;i<5;i++) {
      const x=-168+i*5.25;
      crown("东庭常绿矮篱",[0x586f4b,0x788952,0x869758],x,.69,z,1.75,.69,i*.31+z);
      if(i%2)continue;
      d.rod("东庭小乔木树干",0x776e59,[x,.30,z+dir*.52],[x-.16,3.5,z+dir*.58],.115,7);
      for(let j=0;j<3;j++) {
        const angle=i*.7+j*2.3, dx=Math.sin(angle)*.76,dz=Math.cos(angle)*.76;
        d.rod("东庭树干分杈",0x7e725d,[x-.1,2.2,z+dir*.54],[x+dx,3.6+j*.32,z+dir*.56+dz],.07);
        crown("东庭疏朗树冠",[0x607651,0x7e915f,0x9aa772],x+dx,3.86+j*.35,z+dir*.57+dz,1.15,1.7,angle);
      }
    }
  }
  d.finish(group,context,feature);
  return group;
}
export function libraryGround(toWorld, paint) {
  const root = new T.Group();
  root.name = "紫金港图书馆周边 · 底图描绘";
  function surface(anchor, vertices, color, height, name) {
    const points = vertices.map(([x, y]) =>
      toWorld(sourcePoint(anchor, x, y), height),
    );
    const path = new T.Shape(points.map((p) => new T.Vector2(p.x, -p.z)));
    const geometry = new T.ShapeGeometry(path).rotateX(-Math.PI / 2);
    let material = paint(color, false);
    if (name === "主馆广场" || name === "基础馆沿湖铺地") {
      const axis = name === "主馆广场" ? libraryPlazaAxis(toWorld) : points[1].clone().sub(points[0]).normalize();
      pavingUVs(geometry, "slab", null, axis);
      material = pavingMaterial(paint(0xb0b8b4, false), "slab");
    }
    const mesh = new T.Mesh(geometry, material);
    mesh.position.y = height;
    mesh.name = name;
    root.add(mesh);
  }
  for (const plot of mainGrounds) {
    // Roads are already clipped to the banks and bridged by the shared ground model.
    if (plot.centerline) continue;
    surface(main, plot.outline, plot.color, plot.height, plot.name);
  }
  surface(
    basic,
    [
      [334, 431],
      [359, 398],
      [351, 318],
      [442, 334],
      [570, 346],
      [604, 373],
      [505, 506],
      [477, 517],
    ],
    0xdad5c3,
    0.22,
    "基础馆沿湖铺地",
  );
  return root;
}
