// Original cel actors for the campus models. Both mounts use metres, with the front wheel at -Z.
import * as T from "three";
import { buildPelicanModel, pelicanBones } from "./pelican-model.js";
import { pedalPosition, gripPosition } from "./models.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const V = (x, y, z) => new T.Vector3(x, y, z);
const up = V(0, 1, 0);
const navy = "#334756",
  yolk = "#ffd34e",
  amber = "#e39e33",
  biscuit = "#ffe8a3";
const ellipsoid = new T.SphereGeometry(1, 18, 12),
  tube = new T.CylinderGeometry(1, 1, 1, 10),
  boxGeo = new T.BoxGeometry(1, 1, 1);
function rig(name) {
  const root = new T.Group();
  root.name = name;
  const resources = new Set(),
    parts = new Map();
  const gradient = new T.DataTexture(
    new Uint8Array([122, 164, 244]),
    3,
    1,
    T.RedFormat,
  );
  gradient.minFilter = gradient.magFilter = T.NearestFilter;
  gradient.needsUpdate = true;
  resources.add(gradient);
  const skin = new T.MeshToonMaterial({
    vertexColors: true,
    gradientMap: gradient,
  });
  resources.add(skin);
  function joint(p, label, x = 0, y = 0, z = 0) {
    const n = new T.Group();
    n.name = label;
    n.position.set(x, y, z);
    p.add(n);
    return n;
  }
  function part(p, geo, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute("uv");
    const c = new T.Color(color),
      pos = g.getAttribute("position"),
      colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = c.r;
      colors[i + 1] = c.g;
      colors[i + 2] = c.b;
    }
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    const m = new T.Object3D();
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(w, h, d);
    m.updateMatrix();
    g.applyMatrix4(m.matrix);
    if (!parts.has(p)) parts.set(p, []);
    parts.get(p).push(g);
  }
  function egg(p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    part(p, ellipsoid, c, x, y, z, w, h, d, rx, ry, rz);
  }
  function cube(p, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    part(p, boxGeo, c, x, y, z, w, h, d, rx, ry, rz);
  }
  function surface(parent, color, points, indices) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    part(parent, geometry, color, 0, 0, 0, 1, 1, 1);
    geometry.dispose();
  }
  // Closed rings along the beak or along a limb. Centres can bend independently of the ring radii.
  function loft(p, c, stations, axis = "z", steps = 1) {
    // Limit tangents at colour breaks and at the bill hook so the outline stays inside the authored profiles.
    const sections = [stations[0]];
    const tangent = (a,b) => a*b > 0 ? 2*a*b/(a+b) : 0;
    for (let k=1;k<stations.length;k++) {
      const a=stations[k-1], b=stations[k], prev=stations[k-2], next=stations[k+1];
      for (let i=1;i<steps;i++) {
        const t=i/steps, t2=t*t, t3=t2*t;
        sections.push(a.map((v,j) => {
          const delta=b[j]-v;
          const start=prev ? tangent(v-prev[j],delta) : delta;
          const end=next ? tangent(delta,next[j]-b[j]) : delta;
          return v+(3*t2-2*t3)*delta+(t3-2*t2+t)*start+(t3-t2)*end;
        }));
      }
      sections.push(b);
    }
    const points = [], indices = [], count = 18;
    const upright = axis === "y";
    for (const [x,y,z,width,height] of sections) {
      for (let i=0;i<count;i++) {
        const angle=i*2*Math.PI/count, offset=height*Math.sin(angle);
        points.push(x+width*Math.cos(angle),upright ? y : y+offset,upright ? z-offset : z);
      }
    }
    for (let k=1;k<sections.length;k++) {
      for (let i=0;i<count;i++) {
        const a=(k-1)*count+i, b=(k-1)*count+(i+1)%count;
        indices.push(a,b,b+count,a,b+count,a+count);
      }
    }
    const top=sections.length*count, last=top-count;
    points.push(...sections[0].slice(0,3),...sections.at(-1).slice(0,3));
    for(let i=0;i<count;i++) {
      const next=(i+1)%count;
      indices.push(top,next,i,top+1,last+i,last+next);
    }
    const coord=upright ? 1 : 2;
    if (sections.at(-1)[coord]<sections[0][coord]) {
      for(let i=0;i<indices.length;i+=3) [indices[i],indices[i+1]]=[indices[i+1],indices[i]];
    }
    surface(p,c,points,indices);
  }
  function shell(p, c, rim, top, bottom) {
    const n=rim.length, indices=[];
    const axis=V(...top).sub(V(...bottom));
    const a=V(0,0,0), b=V(0,0,0), outward=V(0,0,0);
    for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      a.fromArray(rim[i]); b.fromArray(rim[j]).sub(a);
      outward.set(...top).sub(a);
      if(b.cross(outward).dot(axis)>0) indices.push(i,j,n,j,i,n+1);
      else indices.push(j,i,n,i,j,n+1);
    }
    surface(p,c,[...rim.flat(),...top,...bottom],indices);
  }
  function rod(p, c, a, b, r) {
    const v = V(...b).sub(V(...a)),
      e = new T.Euler().setFromQuaternion(
        new T.Quaternion().setFromUnitVectors(up, v.clone().normalize()),
      );
    part(
      p,
      tube,
      c,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      v.length(),
      r,
      e.x,
      e.y,
      e.z,
    );
  }
  function bake() {
    for (const [p, geos] of parts) {
      const g = mergeGeometries(geos);
      geos.forEach((geom) => geom.dispose());
      const obj = new T.Mesh(g, skin);
      obj.castShadow = obj.receiveShadow = true;
      p.add(obj);
      resources.add(g);
    }
    parts.clear();
    root.userData.dispose = () => {
      root.removeFromParent();
      for (const r of resources) r.dispose();
      resources.clear();
    };
  }
  return { root, joint, egg, cube, loft, rod, shell, bake };
}
export function createPelican() {
  const model = rig("鹈鹕骑手");
  const {root} = model;
  const {body,head,pouch,eyes,scarf,sides} = buildPelicanModel(model);
  const {thigh:thighLength, shin:shinLength, ankle:ankleLength, upperWing:upperWingLength, forewing:lowerWingLength} = pelicanBones;
  const axis = V(0, 0, 0),
    bend = V(0, 0, 0),
    direction = V(0, 0, 0),
    ankleSocket = V(0, 0, 0);
  const saddle = V(0, 0.975, 0.224),
    pivot = V(0, 0, 0);
  // Law of cosines places the bend in the chosen plane, including lateral weight shifts.
  function solveBend(
    start,
    end,
    firstLength,
    secondLength,
    poleX,
    poleY,
    poleZ,
    middle,
  ) {
    axis.subVectors(end, start);
    const span = axis.length();
    axis.multiplyScalar(1 / span);
    const along =
      (firstLength * firstLength - secondLength * secondLength + span * span) /
      (2 * span);
    bend.set(poleX, poleY, poleZ);
    bend.addScaledVector(axis, -bend.dot(axis)).normalize();
    middle
      .copy(start)
      .addScaledVector(axis, along)
      .addScaledVector(
        bend,
        Math.sqrt(Math.max(0, firstLength * firstLength - along * along)),
      );
  }
  function aim(origin, target) {
    origin.quaternion.setFromUnitVectors(
      up,
      direction.subVectors(target, origin.position).normalize(),
    );
  }
  root.userData.pose = (
    phase = 0,
    { swallow = 0, fire = 0, speed = 0, steer = 0, stand = 0, brace = 0, jolt = 0, clock = 0, gazeYaw = 0, gazePitch = 0, footDown = 0 } = {},
  ) => {
    const load = T.MathUtils.smoothstep(speed, 0, 5.8);
    const power = -Math.sin(phase);
    const spring = Math.cos(2 * phase);
    body.rotation.set(
      -load * (0.137 + 0.021 * spring) - stand * 0.19 - brace * .09 + jolt * 0.10,
      0,
      load * power * 0.043,
    );
    body.position
      .copy(saddle)
      .sub(pivot.copy(saddle).applyQuaternion(body.quaternion));
    body.position.x += load * power * 0.023;
    body.position.y += load * (0.009 + 0.013 * spring) + stand * 0.095 + brace * .065 - jolt * 0.082;
    body.position.z -= stand * 0.13;
    // Slide ahead of the saddle to put the right web flat without lengthening
    // its three bones. The opposite foot and both wing tips retain their contacts.
    body.position.x += .088 * footDown;
    body.position.y -= .157 * footDown;
    body.position.z -= .182 * footDown;
    body.updateMatrix();
    head.rotation.x =
      load * (0.049 + 0.025 * spring) + 0.14 * fire - 0.12 * swallow + stand * 0.16 - jolt * 0.22 + gazePitch;
    head.rotation.y = -0.105 + steer * 0.44 + load * power * 0.031 + gazeYaw;
    scarf.rotation.x = -load * (0.37 + 0.07 * spring);
    scarf.rotation.y = -load * power * 0.12;
    pouch.scale.set(1 + swallow*.12, 1 + swallow*.65 + fire*.42, 1);
    pouch.rotation.x = -.13*swallow - .12*fire;
    const blink = T.MathUtils.smoothstep(Math.abs(clock % 4.7 - 3.81), 0, .11);
    for (const eye of eyes) eye.scale.y = 1 - .90*(1-blink)*load;
    for (const {
      side,
      thigh,
      shin,
      ankle,
      foot,
      shoulder,
      elbow,
      hand,
    } of sides) {
      const angle = phase + (side < 0 ? Math.PI : 0);
      const support = side === 1 ? footDown : 0;
      const fold = T.MathUtils.lerp(0.78 + 0.3 * Math.cos(angle) + 0.075 * Math.sin(angle) - 0.48 * stand, .20, support);
      pedalPosition(side, phase, foot.position);
      if (support) {
        foot.position.x = T.MathUtils.lerp(foot.position.x,.36,T.MathUtils.smoothstep(support,0,.78));
        foot.position.y = T.MathUtils.lerp(foot.position.y,.006,support) + .054*Math.sin(Math.PI*support);
        foot.position.z = T.MathUtils.lerp(foot.position.z,.012,support);
      }
      // The ball of the web remains on the pad. The heel lifts at the back of the stroke.
      foot.rotation.x = -0.09 * Math.sin(angle) * load * (1-support);
      ankleSocket
        .set(0, 0.048, 0.041)
        .applyQuaternion(foot.quaternion)
        .add(foot.position);
      thigh.position.set(side * 0.166, 1.007, 0.173).applyMatrix4(body.matrix);
      direction.set(side * 0.075, -Math.cos(fold), -Math.sin(fold)).normalize();
      shin.position
        .copy(thigh.position)
        .addScaledVector(direction, thighLength);
      // The knee is tucked into the lesser coverts; the visible hock points aft.
      solveBend(
        shin.position,
        ankleSocket,
        shinLength,
        ankleLength,
        side * 0.09,
        0,
        1,
        ankle.position,
      );
      aim(thigh, shin.position);
      aim(shin, ankle.position);
      aim(ankle, ankleSocket);
      shoulder.position
        .set(side * 0.247, 1.354, 0.044)
        .applyMatrix4(body.matrix);
      gripPosition(side, steer, hand.position);
      solveBend(
        shoulder.position,
        hand.position,
        upperWingLength,
        lowerWingLength,
        side * 0.23,
        0.2,
        0.7,
        elbow.position,
      );
      aim(shoulder, elbow.position);
      aim(elbow, hand.position);
      hand.rotation.y = steer;
    }
  };
  root.userData.pose();
  return root;
}
function createDragon() {
  const { root, joint, egg, loft, rod, bake } = rig("奶龙 · 肚皮弹跳");
  const body = joint(root, "弹力肚皮"),
    head = joint(body, "小角与脸", 0, 1.15, -0.1);
  egg(body, yolk, 0, 0.65, 0.1, 0.47, 0.53, 0.38);
  egg(body, biscuit, 0, 0.61, -0.2, 0.324, 0.38, 0.117);
  loft(body, yolk, [
    [0, 0.55, 0.35, 0.225, 0.211],
    [0, 0.44, 0.64, 0.17, 0.14],
    [0, 0.39, 0.83, 0.1, 0.09],
    [0, 0.42, 1.01, 0.013, 0.016],
  ]);
  for (let i = 0; i < 4; i++)
    egg(
      body,
      amber,
      0,
      0.93 - i * 0.124,
      0.34 + i * 0.14,
      0.086,
      0.11 - i * 0.014,
      0.084,
      -0.36,
    );
  egg(head, yolk, 0, 0, 0, 0.483, 0.409, 0.394);
  egg(head, yolk, 0, -0.13, -0.235, 0.414, 0.191, 0.226);
  for (const s of [-1, 1]) {
    egg(
      head,
      amber,
      s * 0.201,
      0.345,
      0.065,
      0.062,
      0.11,
      0.065,
      0,
      0,
      -s * 0.28,
    );
    egg(head, "#302c36", s * 0.149, 0.077, -0.355, 0.043, 0.072, 0.027);
    egg(
      head,
      "#fff8db",
      s * 0.149 - 0.009,
      0.102,
      -0.377,
      0.0125,
      0.017,
      0.009,
    );
    egg(
      head,
      "#e5a05b",
      s * 0.308,
      -0.042,
      -0.317,
      0.071,
      0.034,
      0.033,
      0,
      s * 0.53,
    );
    rod(head, amber, [s * 0.181, 0.18, -0.29], [s * 0.11, 0.197, -0.31], 0.016);
  }
  egg(head, "#713f31", 0, -0.151, -0.437, 0.1, 0.042, 0.017);
  egg(head, "#dc8c72", 0, -0.166, -0.454, 0.052, 0.012, 0.005);
  const limbs = [];
  for (const s of [-1, 1]) {
    const foot = joint(body, "短腿" + s, s * 0.217, 0.335, 0.105),
      hand = joint(body, "前爪" + s, s * 0.403, 0.827, 0.017);
    egg(foot, amber, 0, -0.122, 0.016, 0.144, 0.18, 0.15);
    egg(foot, yolk, 0, -0.231, -0.055, 0.149, 0.099, 0.172);
    egg(hand, yolk, 0, -0.104, -0.052, 0.121, 0.184, 0.112, -0.38);
    limbs.push({ s, foot, hand });
  }
  bake();
  root.userData.pose = (phase, duck, airborne) => {
    const slide = duck > 0 ? 1 : 0;
    body.rotation.x = slide ? -0.95 : 0.08;
    body.position.y = slide ? 0.47 : Math.abs(Math.sin(phase * 1.7)) * 0.065;
    body.scale.set(airborne ? 0.95 : 1, airborne ? 1.1 : 1, 1);
    head.rotation.y = 0.14 * Math.sin(phase * 0.32) - 0.12;
    for (const { s, foot, hand } of limbs) {
      foot.rotation.x = slide ? -0.5 : Math.sin(phase * 1.7) * s * 0.79;
      hand.rotation.x = slide ? 0.96 : Math.sin(phase * 1.7) * s * -0.68;
    }
  };
  return root;
}

function thoughtPaper() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 320;
  const g = c.getContext("2d");
  g.lineCap = "round";
  g.lineJoin = "round";
  const line = (pts, color, width) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  const fill = (path, color, stroke = true, w = 6) => {
    const p = new Path2D(path);
    g.fillStyle = color;
    g.fill(p);
    if (stroke) {
      g.strokeStyle = "#293844";
      g.lineWidth = w;
      g.stroke(p);
    }
  };
  const circle = (x, y, r, color, w) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  };
  fill(
    "M29 32 L466 12 L492 269 L313 285 L281 313 L272 287 L13 297 Z",
    "#fff5d2",
    true,
    8,
  );
  for (const [x, y, d] of [
    [63, 70, 74],
    [48, 98, 52],
    [67, 130, 32],
    [55, 218, 43],
    [347, 80, 86],
    [372, 102, 65],
  ])
    line(
      [
        [x, y],
        [x + d, y - 6],
      ],
      "#d2aa70",
      3,
    );
  for (const x of [165, 351]) {
    circle(x, 220, 46, "#263946", 10);
    circle(x, 220, 38, "#ababb1", 3);
    for (let i = 0; i < 6; i++) {
      let a = (i * Math.PI) / 3;
      line(
        [
          [x, 220],
          [x + 36 * Math.cos(a), 220 + 36 * Math.sin(a)],
        ],
        "#9da7a3",
        2,
      );
    }
  }
  line(
    [
      [165, 220],
      [207, 146],
      [242, 221],
      [165, 220],
      [310, 157],
      [242, 221],
    ],
    "#a95242",
    9,
  );
  line(
    [
      [351, 220],
      [307, 147],
      [316, 126],
      [330, 126],
    ],
    "#293844",
    7,
  );
  line(
    [
      [193, 145],
      [221, 145],
    ],
    "#354652",
    8,
  );
  fill(
    "M133 105 Q174 82 198 98 Q215 105 229 78 Q233 47 252 43 Q268 43 273 59 L324 67 Q316 91 272 88 Q261 91 254 85 Q257 131 229 142 Q195 160 175 126 Z",
    "#fffdf0",
  );
  fill(
    "M266 61 Q288 61 331 68 Q329 82 311 89 Q278 99 266 81 Z",
    "#edb163",
    true,
    4,
  );
  line(
    [
      [268, 69],
      [330, 69],
    ],
    "#78573f",
    3,
  );
  g.fillStyle = "#243542";
  g.beginPath();
  g.arc(261, 56, 4, 0, 7);
  g.fill();
  fill(
    "M183 106 Q209 99 222 108 Q237 120 276 124 L313 126 Q317 133 307 135 L262 134 Q218 135 204 122 Z",
    "#c5cdd1",
    true,
    5,
  );
  line(
    [
      [199, 144],
      [212, 173],
      [231, 188],
    ],
    "#b28556",
    7,
  );
  fill("M222 187 L234 186 L251 194 L220 194 Z", "#edb163", true, 3);
  line(
    [
      [212, 144],
      [242, 168],
      [247, 205],
    ],
    "#b28556",
    8,
  );
  fill("M241 204 L253 204 L265 213 L237 213 Z", "#edb163", true, 3);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
const credit = { nearMiss: 30, bump: 35, coffee: 42, collision: 23, vault: 19 };
export function createFever(
  moving,
  avatar,
  emit = () => {},
  { freeRide = false, mounted = false } = {},
) {
  const root = new T.Group();
  root.name = "精神超频";
  moving.add(root);
  const bird = createPelican(),
    dragon = createDragon();
  root.add(bird, dragon);
  bird.visible = dragon.visible = false;
  const fx = new T.Group();
  root.add(fx);
  const disposable = [];
  function take(r) {
    disposable.push(r);
    return r;
  }
  const smokeMat = take(
      new T.MeshBasicMaterial({
        color: "#fff6d9",
        transparent: true,
        depthWrite: false,
      }),
    ),
    smoke = [];
  for (let i = 0; i < 8; i++) {
    const n = new T.Mesh(ellipsoid, smokeMat);
    fx.add(n);
    smoke.push(n);
    n.visible = false;
  }
  const ringMat = take(
    new T.MeshBasicMaterial({
      color: "#e9fff9",
      transparent: true,
      depthWrite: false,
    }),
  );
  const rings = Array.from({ length: 4 }, () => {
    const n = new T.Mesh(
      take(new T.TorusGeometry(0.39, 0.048, 7, 30)),
      ringMat,
    );
    fx.add(n);
    n.visible = false;
    return n;
  });
  const shafts = new T.Group();
  shafts.name = "奶龙出场天光";
  fx.add(shafts);
  shafts.visible = false;
  const sun = take(
    new T.MeshBasicMaterial({
      color: "#ffeab0",
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  const beam = take(new T.PlaneGeometry(1, 1));
  for (const side of [-1, 0, 1]) {
    const n = new T.Mesh(beam, sun);
    n.position.set(side * 0.38, 3.3, -0.15);
    n.scale.set(side === 0 ? 0.42 : 0.17, 5, 1);
    n.rotation.z = side * -0.075;
    shafts.add(n);
  }
  const reaction = new T.Group();
  reaction.name = "变身表情";
  const head = avatar.userData.head;
  if (head) head.add(reaction);
  const mouth = new T.Mesh(
    ellipsoid,
    take(new T.MeshBasicMaterial({ color: "#753c39" })),
  );
  mouth.position.set(0, -0.005, -0.125);
  mouth.scale.set(0.042, 0.05, 0.009);
  reaction.add(mouth);
  mouth.visible = false;
  const crumb = new T.Mesh(
    boxGeo,
    take(new T.MeshToonMaterial({ color: "#d69e53" })),
  );
  crumb.position.set(0.053, -0.005, -0.12);
  crumb.scale.set(0.04, 0.017, 0.026);
  crumb.rotation.z = -0.44;
  reaction.add(crumb);
  crumb.visible = false;
  const cardMat = take(
      new T.SpriteMaterial({
        map: take(thoughtPaper()),
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    ),
    card = new T.Sprite(cardMat);
  card.renderOrder = 7;
  card.name = "脑海中的自行车";
  fx.add(card);
  const lamp = new T.Group();
  lamp.name = "冒烟的念头";
  lamp.position.set(0.02, 2.03, 0.05);
  fx.add(lamp);
  const glass = take(new T.MeshBasicMaterial({ color: "#ffdd6a" }));
  const bulb = new T.Mesh(ellipsoid, glass);
  bulb.scale.set(0.097, 0.105, 0.093);
  lamp.add(bulb);
  const base = new T.Mesh(
    boxGeo,
    take(new T.MeshBasicMaterial({ color: navy })),
  );
  base.position.y = -0.098;
  base.scale.set(0.093, 0.046, 0.087);
  lamp.add(base);
  const coil = new T.Mesh(
    take(new T.TorusGeometry(0.142, 0.011, 5, 20, Math.PI * 1.62)),
    glass,
  );
  coil.position.y = 0.045;
  lamp.add(coil);
  const vapour = new T.Mesh(
    ellipsoid,
    take(new T.MeshBasicMaterial({ color: "#c7c6b6" })),
  );
  lamp.add(vapour);
  const hit = new T.Mesh(
    boxGeo,
    take(new T.MeshBasicMaterial({ visible: false })),
  );
  hit.name = "触碰念头或喉囊";
  if (freeRide) {
    bird.getObjectByName("伸缩喉囊").add(hit);
    hit.position.set(0, -.128, -.373);
    hit.scale.set(.36, .35, .86);
  } else fx.add(hit);
  const speedLines = [];
  const lineMat = take(new T.MeshBasicMaterial({ color: "#ffedb8" }));
  for (let i = 0; i < 6; i++) {
    const n = new T.Mesh(boxGeo, lineMat);
    n.scale.set(0.018, 0.018, 0.2 + (i % 3) * 0.13);
    fx.add(n);
    speedLines.push(n);
  }
  let form = freeRide && mounted ? "pelican" : null,
    charge = form ? 0 : 20,
    phase = 0,
    age = form ? .4 : 0,
    t = 0,
    exitAge = 5,
    shotAge = 5,
    swallowAge = 5,
    airShot = false,
    gas = 1,
    airflow = 0,
    crumbAge = 5,
    ateInForm = false;
  let primed = false,
    lastMode = null,
    previewed = false,
    previewAge = 5,
    desperate = false,
    terminal = false,
    mode = "ride",
    wantCard = false,
    wantLamp = false;
  let freeRideTravel = 0;
  const birdAction = { speed: 0, steer: 0, swallow: 0, fire: 0 };
  const cue = (name) => emit({ type: "cue", name });
  function earn(kind) {
    if (!form && !terminal)
      charge = Math.min(100, charge + (credit[kind] || 0));
  }
  function activate(callerMode) {
    if (terminal || form || charge < 100 || callerMode !== mode) return false;
    form = mode === "ride" ? "pelican" : "dragon";
    age = 0;
    gas = 1;
    airflow = 0;
    shotAge = swallowAge = 5;
    charge = 0;
    primed = false;
    ateInForm = false;
    cue(form === "pelican" ? "pelican" : "dragon");
    return true;
  }
  function end() {
    freeRideTravel = 0;
    if (!form) return;
    if (form === "pelican" && ateInForm) crumbAge = 0;
    cue("deflate");
    exitAge = 0;
    form = null;
    charge = 0;
    primed = false;
    avatar.visible = true;
    bird.visible = dragon.visible = false;
    shotAge = 5;
  }
  function update(dt, opts) {
    t += dt;
    const { remaining = 180, speed = 0, airborne = false, duck = 0 } = opts;
    mode = opts.mode;
    terminal = !!opts.terminal;
    if (terminal || (lastMode && lastMode !== mode)) {
      end();
    }
    lastMode = mode;
    previewAge += dt;
    swallowAge += dt;
    exitAge += dt;
    shotAge += dt;
    crumbAge += dt;
    if (!form && !terminal) {
      if (freeRide) {
        if (mode === "ride" && speed > 0.45) freeRideTravel += dt;
        if (freeRideTravel >= 0.85) charge = 100;
      } else {
        charge = Math.min(100, charge + dt * (remaining < 60 ? 0.94 : 0.58));
      }
      if (!freeRide && mode === "ride" && !previewed && t > 0.9) {
        previewed = true;
        previewAge = 0;
      }
      if (mode === "run" && remaining <= 25 && !desperate) {
        desperate = true;
        charge = 100;
        activate(mode);
      }
      if (charge === 100 && mode === "ride") activate(mode);
      if (charge === 100 && !primed) {
        primed = true;
        cue("idea");
      }
    }
    if (form) {
      age += dt;
      if (
        !(freeRide && form === "pelican") &&
        age > (form === "pelican" ? 10 : 9) + 0.4
      ) {
        end();
      }
    }
    phase =
      Number.isFinite(opts.pedalPhase) && form === "pelican"
        ? opts.pedalPhase
        : phase + dt * Math.max(2, speed * 1.22);
    const physical = !!form && age >= 0.3;
    bird.visible = physical && form === "pelican";
    dragon.visible = physical && form === "dragon";
    avatar.visible = !physical;
    if (bird.visible) {
      airflow += dt;
      if (airflow >= 1.55) {
        gas = 1;
        airflow = 0;
      }
      birdAction.clock = t;
      birdAction.speed = speed;
      birdAction.steer = opts.steer || 0;
      birdAction.stand = opts.stand || 0;
      birdAction.brace = freeRide ? birdAction.stand : 0;
      birdAction.jolt = opts.jolt || 0;
      birdAction.gazeYaw = opts.gazeYaw || 0;
      birdAction.gazePitch = opts.gazePitch || 0;
      birdAction.footDown = opts.footDown || 0;
      birdAction.swallow = Math.max(0, 1 - swallowAge / 0.55);
      birdAction.fire = Math.max(0, 1 - shotAge / 0.43);
      if (!opts.deferBicyclePose) bird.userData.pose(phase, birdAction);
    }
    if (dragon.visible) {
      dragon.userData.pose(phase, duck, airborne);
      const size = Math.min(1, 0.47 + Math.max(0, age - 0.3) * 4);
      const shrink = T.MathUtils.smoothstep(age, 9.02, 9.4);
      dragon.scale.set(
        size * (1 - 0.48 * shrink),
        size *
          (1 - 0.72 * shrink) *
          (1 +
            0.065 * Math.sin(age * 17) * Math.exp(-3 * Math.max(0, age - 0.3))),
        size * (1 - 0.42 * shrink),
      );
    }
    mouth.visible = form === "dragon" && age < 0.3;
    crumb.visible = avatar.visible && crumbAge < 2.2;
    shafts.visible = form === "dragon" && age < 0.63;
    if (shafts.visible) {
      sun.opacity = 0.28 * Math.sin((Math.PI * age) / 0.63);
      shafts.position.y = Math.max(0, 2 - age * 14);
    }
    const smokeAge = form ? age - 0.24 : exitAge,
      hasSmoke = smokeAge >= 0 && smokeAge < 0.4;
    smokeMat.opacity = Math.max(0, 1 - smokeAge / 0.4);
    smoke.forEach((n, i) => {
      n.visible = hasSmoke;
      if (!hasSmoke) return;
      const a = i * 2.399,
        r = 0.2 + smokeAge * 1.18;
      n.position.set(
        Math.sin(a) * r,
        1 + (i % 4) * 0.17 + smokeAge * 0.64,
        Math.cos(a) * r,
      );
      n.scale.setScalar(0.12 + 0.21 * Math.sin((Math.PI * smokeAge) / 0.4));
    });
    wantCard =
      ((!form && previewAge < 0.48) || (form === "pelican" && age < 0.3)) &&
      !terminal;
    card.visible = wantCard;
    card.position.set(-0.46, 2.37, 0.04);
    card.scale.set(1.52, 0.95, 1);
    const leap = form === "dragon" && age < 0.4;
    if (leap) {
      avatar.rotation.x = -0.2 * Math.sin((age / 0.4) * Math.PI);
    }
    if (freeRide) hit.visible = bird.visible && !!gas && !terminal;
    else {
      hit.visible = !terminal && (form === "pelican" || (!form && charge >= 100));
      hit.position.set(0, form === "pelican" ? 1.73 : 2.02, form === "pelican" ? -0.16 : 0.03);
      hit.scale.set(0.8, 0.8, 1.18);
    }
    wantLamp = !wantCard && !form && charge >= 40 && !terminal;
    lamp.visible = wantLamp;
    const q = charge / 100;
    lamp.scale.setScalar(0.54 + q * 0.63);
    lamp.rotation.z = Math.sin(t * (3 + 7 * q)) * 0.15 * q;
    vapour.position.set(
      Math.sin(t * 4) * 0.061,
      0.14 + 0.12 * ((t * 2) % 1),
      0,
    );
    vapour.scale.setScalar(charge > 69 ? 0.04 : 0);
    coil.visible = charge >= 100;
    coil.rotation.z = t * 3;
    rings.forEach((n, i) => {
      const p = shotAge - i * 0.043;
      n.visible = form === "pelican" && p >= 0 && p < 0.42;
      if (!n.visible) return;
      const u = p / 0.42;
      n.position.set(
        0,
        airShot ? 1.55 - u * 2.0 : 1.65,
        airShot ? -0.57 + u * 1.7 : -0.58 - u * 11,
      );
      n.rotation.x = airShot ? -0.82 : 0;
      n.scale.setScalar(0.3 + u * 1.45);
    });
    ringMat.opacity = Math.max(0, 1 - shotAge / 0.65);
    speedLines.forEach((n, i) => {
      n.visible = bird.visible && !hasSmoke && speed > 2 && (!freeRide || shotAge < 0.55);
      if (n.visible) {
        n.position.set(
          (i % 2 ? 1 : -1) * (0.34 + 0.065 * (i % 3)),
          0.26 + 0.19 * (i % 3),
          0.58 + ((t * 3 + i * 0.27) % 1),
        );
      }
    });
  }
  function fire(airborne = false) {
    if (form !== "pelican" || !gas || age < 0.3 || terminal) return false;
    gas = 0;
    if (freeRide) hit.visible = false;
    airShot = airborne;
    shotAge = airflow = 0;
    cue("airBlast");
    return true;
  }
  function swallow() {
    swallowAge = 0;
    gas = 1;
    if (form === "pelican") ateInForm = true;
  }
  function pick(ray, maxDistance = Infinity) {
    if (!hit.visible) return false;
    root.updateWorldMatrix(true, true);
    const picked = ray.intersectObject(hit, false)[0];
    return !!picked && picked.distance < maxDistance;
  }
  hit.visible = card.visible = lamp.visible = false;
  speedLines.forEach((n) => (n.visible = false));
  if (form) update(0,{mode:"ride",pedalPhase:0});
  return {
    earn,
    activate,
    fire,
    swallow,
    update,
    // In the timed road game the wheels hit bumps after the ability timer has advanced.
    syncBicycle(ride) {
      if (!bird.visible) return;
      bird.position.copy(ride.position);
      bird.quaternion.copy(ride.quaternion);
      bird.scale.copy(ride.scale);
      birdAction.steer = ride.userData.steeringAngle;
      bird.userData.pose(ride.userData.pedalPhase, birdAction);
    },
    pick,
    end,
    get form() {
      return form;
    },
    get charge() {
      return charge;
    },
    get ready() {
      return charge >= 100 && !form;
    },
    get transitioning() {
      return !!form && age < 0.4;
    },
    get signalWanted() {
      return wantCard || wantLamp || (!!form && age < 0.4);
    },
    setSignalAllowed(yes) {
      card.visible = !!yes && wantCard;
      lamp.visible = !!yes && wantLamp;
    },
    dispose() {
      avatar.visible = true;
      root.removeFromParent();
      reaction.removeFromParent();
      bird.userData.dispose();
      dragon.userData.dispose();
      disposable.forEach((o) => o.dispose());
    },
  };
}
