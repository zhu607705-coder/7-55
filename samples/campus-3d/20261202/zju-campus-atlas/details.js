import * as T from "three";
import { buildYangmingBridge } from "./yangming-bridge.js";
import { MeshDraft } from "./mesh-draft.js";
import surfaces from "./details/surfaces.json";
import { crescent } from "./crescent.js";
import { buildEntranceBuilding } from "./entrance-courts.js";

const profiles = {
  830: "玻璃采光顶由通高石柱支承。馆前宽台阶转过柱廊外角，面向铺装小广场和绿化树池。",
  934: "椭圆演出厅的弧顶西端嵌有扇形采光窗。圆形入口塔面向月牙楼廊桥，路旁花池与广场矮篱分开建模。",
  935: "屋面北高南低，北侧双灯塔面向水岸。向南可见锯齿采光窗、圆形天井和跨路接入剧场的玻璃廊桥。",
  936: "临水的椭圆白顶、倾斜支柱和后侧连接体。",
  993: "车行道和步道同跨一块桥板，两岸坡道接到桥头。双柱桥墩、横梁和临水桥栏参考校图照片；桥面高度为示意。",
};
export function detailNote(f) {
  return profiles[f.id] || "";
}
export function authoredDetail(f, parent, context, toWorld) {
  if (!profiles[f.id]) return false;
  if (f.id === "993") {
    buildYangmingBridge(f,parent,context);
    return true;
  }
  if (f.id === "935") {
    crescent(f, parent, context);
    return true;
  }
  if (f.id === "830") {
    buildEntranceBuilding(f, parent, context);
    return true;
  }
  const paint = (color, lit = true) => context.mat(color, lit);
  function add(g, m, name) {
    const o = new T.Mesh(g, m);
    o.name = name;
    o.userData = { id: f.id, name: f.name };
    parent.add(o);
    context.pickables.push(o);
    return o;
  }
  parent.userData.heightBasis = f.floors
    ? "map_floors_and_illustrated_profile"
    : "illustrated_profile";
  const ref = surfaces[f.id],
    mat = paint(
      {
        934: 0xe1dfd0,
        936: 0xe1dfd0,
        993: 0x99978c,
      }[f.id] || 0xbfb6a3,
      false,
    ),
    d = ref.rect[2],
    anchor = ref.anchor;
  const local = (x, y, z = 0) =>
    toWorld([anchor[0] + x * d, anchor[1] - y * d - z * Math.SQRT1_2], z);
  const glass = 0x4f6868,
    stone = 0xc1b7a5,
    brick = 0x995f4c;
  function triangles(vertices, inds, material, name) {
    const g = new T.BufferGeometry().setFromPoints(vertices);
    g.setIndex(inds);
    g.computeVertexNormals();

    return add(g, material, name);
  }
  function face(ring, name) {
    const pts = ring.map(([x, y, z]) => local(x, y, z));
    const indices = T.ShapeUtils.triangulateShape(
      ring.map(([x, y]) => new T.Vector2(x, y)),
      [],
    ).flat();
    triangles(pts, indices, mat, name, true);
  }
  function rod(a, b, width, color, name) {
    const dir = b.clone().sub(a);
    const o = add(
      new T.CylinderGeometry(width / 2, width / 2, dir.length(), 6),
      paint(color),
      name,
    );
    o.position.copy(a).lerp(b, 0.5);
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    return o;
  }
  function shell(ring, top, bottom, color, name, windows = false) {
    face(
      ring.map(([x, y]) => [x, y, top]),
      name + " · 屋面",
    );
    const sides = [],
      panes = [],
      quads = [];
    for (let j = 0; j < ring.length; j++) {
      const a = local(...ring[j], top),
        b = local(...ring[(j + 1) % ring.length], top),
        A = a.clone(),
        B = b.clone();
      A.y = B.y = bottom;
      const n = sides.length;
      sides.push(A, B, b, a);
      quads.push(n, n + 1, n + 2, n, n + 2, n + 3);
      if (windows) {
        const length = a.distanceTo(b),
          bays = Math.max(1, Math.floor(length / 3)),
          rows = Math.floor((top - bottom) / 3.2);
        const outward = new T.Vector3(b.z - a.z, 0, a.x - b.x)
          .normalize()
          .multiplyScalar(0.07);
        // Double-faced wall bands are offset on both sides to support contours wound either way.
        for (const sign of [-1, 1])
          for (let row = 0; row < rows; row++)
            for (let k = 0; k < bays; k++) {
              const pane = (t, height) => {
                let v = A.clone().lerp(B, t).addScaledVector(outward, sign);
                v.y = bottom + height;
                return v;
              };
              const l = (k + 0.12) / bays,
                r = (k + 0.88) / bays,
                lo = row * 3.2 + 1,
                hi = lo + 1.7;
              panes.push(
                pane(l, lo),
                pane(r, lo),
                pane(r, hi),
                pane(l, lo),
                pane(r, hi),
                pane(l, hi),
              );
            }
      }
    }
    triangles(sides, quads, paint(color, false), name + " · 侧壁");
    if (panes.length)
      triangles(
        panes,
        panes.map((_, i) => i),
        paint(glass, false),
        name + " · 窗带",
      );
  }
  function oval(cx, cy, ux, uy, vx, vy, count = 48) {
    return Array.from({ length: count }, (_, i) => {
      const a = (2 * Math.PI * i) / count;
      return [
        cx + ux * Math.cos(a) + vx * Math.sin(a),
        cy + uy * Math.cos(a) + vy * Math.sin(a),
      ];
    });
  }
  function drum(x, y, rad, h, base, color, name, upper = rad) {
    const v = local(x, y, 0);
    const o = add(
      new T.CylinderGeometry(upper, rad, h, 32),
      paint(color),
      name,
    );
    o.position.set(v.x, base + h / 2, v.z);
    return o;
  }
  function dome(cx, cy, ux, uy, vx, vy, eave, rise) {
    const points = [],
      index = [],
      segments = 48,
      layers = 8;
    for (let i = 0; i <= layers; i++) {
      const t = i / layers,
        rad = Math.cos((t * Math.PI) / 2),
        height = eave + rise * Math.sin((t * Math.PI) / 2);
      for (const [x, y] of oval(
        cx,
        cy,
        ux * rad,
        uy * rad,
        vx * rad,
        vy * rad,
        segments,
      )) {
        const p = local(x, y, eave);
        p.y = height;
        points.push(p);
      }
    }
    for (let i = 0; i < layers; i++)
      for (let j = 0; j < segments; j++) {
        const a = i * segments + j,
          b = i * segments + ((j + 1) % segments);
        index.push(a, b, b + segments, a, b + segments, a + segments);
      }
    triangles(points, index, mat, "弧形屋面", true);
  }
  if (f.id === "934") {
    const ring = oval(404, 338, 83, 41, -23, 41);
    shell(ring, 11.3, 0, 0x5f716c, "椭圆演出厅", true);
    dome(404, 338, 83, 41, -23, 41, 11.45, 2.1);
    // IMAP shows a triangular glazed sector set into the western end of the shell.
    const glazing = (x, across) => {
      const z=across*Math.sqrt(Math.max(0,1-x*x));
      const p=local(404+83*x-23*z,338+41*x+41*z,11.45);
      p.y=11.66+2.1*Math.sqrt(Math.max(0,1-x*x-z*z));
      return p;
    };
    for(let i=0;i<8;i++) {
      const x=-.994+i*.049,next=x+.049;
      for(let j=0;j<12;j++) {
        const u=-.97+j*1.94/12,v=u+1.94/12;
        const a=glazing(x,u),b=glazing(next,u),c=glazing(next,v),e=glazing(x,v);
        triangles([a,b,c,e],[0,1,2,0,2,3],paint(0x527476,false),"剧场端部弧顶玻璃");
        if(j%3===0) rod(a,b,.12,0xd4d4bf,"玻璃顶纵梃");
        if(i%2===0 || i===7) rod(b,c,.13,0xd4d4bf,"玻璃顶横梃");
      }
    }
    const foyer=[[417,271],[481,289],[470,321],[405,302]];
    shell(foyer,8.35,.15,0x738786,"面向廊桥的玻璃门厅",true);
    for(let i=0;i<6;i++){
      const t=i/5, p=local(417+64*t,272+18*t,8.35);
      rod(p.clone().setY(.3),p,.42,0xc5beb0,"门厅外排立柱");
    }
    // Positions are at the tower feet in the same published illustration.
    for (const [x,y] of [[327,301],[495,332]]) {
      drum(x,y,3.05,10.7,.24,0x888d84,"剧场圆形入口塔");
      drum(x,y,3.23,.4,10.94,0xd1c7ac,"入口塔圈梁");
      drum(x,y,1.47,.32,11.34,0x718f92,"塔顶天窗");
    }
    for (let n = -4; n <= 4; n++) {
      const t = n / 5,
        half = Math.sqrt(1 - t * t);
      const a = local(
          404 + 83 * t - 23 * half,
          338 + 41 * t + 41 * half,
          11.45,
        ),
        b = local(404 + 83 * t + 23 * half, 338 + 41 * t - 41 * half, 11.45);
      let last = a;
      for (let j = 1; j <= 12; j++) {
        const u = j / 12,
          p = a.clone().lerp(b, u);
        p.y += 2.2 * half * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
        rod(last, p, 0.14, 0xa5b2ac, "弧顶立缝");
        last = p;
      }
    }
    shell(
      [
        [252, 248],
        [290, 254],
        [280, 292],
        [282, 320],
        [290, 337],
        [255, 346],
        [248, 316],
        [246, 279],
      ],
      9,
      0,
      stone,
      "西侧弧翼",
      true,
    );
    // The south crescent is the separately selectable lakeside restaurant (1261).
    const link=[[277,227],[420,266],[412,285],[296,253],[290,266],[272,261]];
    face(link.map(([x,y])=>[x,y,8]),"北侧连接体屋面");
    const corners=link.map(([x,y])=>local(x,y,8));
    const orientation=Math.sign(T.ShapeUtils.area(corners.map(p=>new T.Vector2(p.x,p.z))));
    const draft=new MeshDraft((x,y,z)=>new T.Vector3(x,y,z));
    for(let i=0;i<corners.length;i++) {
      const a=corners[i], b=corners[(i+1)%corners.length], width=a.distanceTo(b);
      const dx=(b.x-a.x)/width,dz=(b.z-a.z)/width;
      const edge=draft.local((u,y,v)=>[a.x+u*dx-v*dz*orientation,y,a.z+u*dz+v*dx*orientation]);
      edge.box("北廊女儿墙与滴水边",0xd3cac0,0,width,7.76,8.10,-.18,.42);
      if(width<13){
        edge.box("北廊石材端墙",0xb3ada1,0,width,.23,7.77,0,.34);
        continue;
      }
      // The public map defines this low link and the adjoining glazed lobby.
      // Its bays and reveal depths are an interpretation at cyclist eye height.
      const bays=Math.max(2,Math.round(width/4.05));
      for(let j=0;j<bays;j++) {
        const l=width*j/bays,r=width*(j+1)/bays,mid=(l+r)*.5;
        edge.box("门厅石柱",0xbdb7aa,l,l+.44,.24,7.77,-.10,1.14);
        edge.box("长廊石踢脚",0xa39c8e,l+.44,r,.24,.82,0,1.15);
        edge.box("长廊上部石墙",0xc4beb2,l+.44,r,4.85,7.77,0,.35);
        edge.box("压顶下阴缝",0x8a8b82,l+.44,r,6.43,6.51,-.024,.02);
        edge.box("檐下高窗",0x70888a,l+.44,r,.82,4.85,1.09,1.14);
        edge.box("石檐底与暗槽",0xb9b5a5,l+.44,r,4.73,4.85,0,1.15);
        edge.box("内收窗台",0xc7beab,l+.44,r,.77,.9,-.06,1.15);
        edge.box("分段窗挺",0x576763,mid-.065,mid+.065,.89,4.77,.96,1.12);
        edge.box("上亮横框",0x909d98,l+.44,r,3.66,3.76,.96,1.12);
      }
    }
    draft.finish(parent,context,f);
  } else if (f.id === "936") {
    const rim = oval(312, 466, 61, -12, 6, 25);
    const inset = oval(312, 470, 50, -9, 4, 20);
    shell(inset, 7.5, 0, 0x8a8072, "临水报告厅", true);
    dome(312, 466, 61, -12, 6, 25, 8.2, 1);
    const supports = oval(312, 466, 58, -12, 6, 23, 14);
    for (let i=0;i<supports.length;i++) {
      const [x,y]=supports[i], next=supports[(i+1)%supports.length];
      rod(local(x,y,8.2),local(...next,8.2),.47,0xb8b9ae,"临水斜柱环向檐梁");
      const top = local(x, y, 8.2),
        foot = top.clone();
      foot.y = 0.4;
      foot.x += (top.x - local(312, 466, 8.2).x) * 0.09;
      foot.z += (top.z - local(312, 466, 8.2).z) * 0.09;
      rod(foot, top, 0.64, 0xe1d6c4, "外圈斜柱");
    }
    shell(
      [
        [272, 421],
        [304, 421],
        [351, 434],
        [337, 443],
        [273, 449],
      ],
      6.5,
      0,
      stone,
      "后侧连接体",
    );
  }
  return true;
}

export function surfacePatches(id, ctx, plane, baseY, parent, sourceId) {
  const patches = surfaces[id]?.patches || [],
    palette = {
      grass: 0x9cb487,
      clay: 0xbb8069,
      court: 0x83a6a4,
      line: 0xe9e5c9,
    };
  const groups = new Map();
  for (const [kind, rings] of patches) {
    const g = plane(rings),
      a = g.attributes.position,
      indices = g.index?.array || Array.from({ length: a.count }, (_, i) => i);
    const coords = groups.get(kind) || [];
    groups.set(kind, coords);
    for (const i of indices)
      coords.push(
        a.getX(i),
        baseY + 0.009 * (1 + Object.keys(palette).indexOf(kind)),
        a.getZ(i),
      );
    g.dispose();
  }
  for (const [kind, coords] of groups) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
    const o = new T.Mesh(g, ctx.mat(palette[kind], false));
    o.name = {
      grass: "草坪",
      clay: "红色场地",
      court: "球场面层",
      line: "场线",
    }[kind];
    parent.add(o);
    if (sourceId) {
      o.userData.id = sourceId;
      ctx.pickables.push(o);
    }
  }
}
export function plantedCourts(context, toWorld, plane) {
  const group = new T.Group();
  group.name = "启真湖 · 滨水步道与庭园";
  for (const id of ["934-ground", "935-ground", "936-ground", "830-ground"]) {
    const { rings, anchor, rect } = surfaces[id],
      step = rect[2];
    for (const ring of rings) {
      const shape = new T.Shape(
        ring.map(([x, y]) => {
          const p = toWorld([anchor[0] + x * step, anchor[1] - y * step]);
          return new T.Vector2(p.x, -p.z);
        }),
      );
      const g = new T.ShapeGeometry(shape).rotateX(-Math.PI / 2);
      const mesh = new T.Mesh(g, context.mat(0xd1c6ae, false));
      mesh.position.y = 0.3;
      mesh.name = "滨水铺地与花池";
      group.add(mesh);
    }
    surfacePatches(id, context, plane, 0.3, group);
  }
  return group;
}
