// North-up Esri reference crop in survey.js. The long central roof follows the slightly
// west-leaning axis between the classroom bars; heights and basement layout are schematic.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { fromSurvey, mapPoint } from "./survey.js";

const survey = "east-teaching";
const scale = 0.35,
  rotation = Math.atan2(19, 635);
const co = Math.cos(rotation),
  si = Math.sin(rotation);
function pixel(x, z) {
  return [583 + (co * x - si * z) / scale, 452 + (si * x + co * z) / scale];
}
function position(x, y, z) {
  const [east, south] = fromSurvey(survey, pixel(x, z));
  return new T.Vector3(east, y, south);
}
const decks = { first: 0.65, gallery: 3.85 };
const limestone = 0xd8d6c9,
  shadowWall = 0xb9b9ae,
  sash = 0x64716b,
  glazing = 0x51696c;
const garage = {
  left: -38,
  right: -5,
  back: -22,
  front: 0,
  entryLeft: -22,
  entryRight: -14,
  rampEnd: 28,
  floor: -2.7,
};
const apron = 0.28;
function opening() {
  const g = garage;
  return [
    [g.left, g.back],
    [g.right, g.back],
    [g.right, g.front],
    [g.entryRight, g.front],
    [g.entryRight, g.rampEnd],
    [g.entryLeft, g.rampEnd],
    [g.entryLeft, g.front],
    [g.left, g.front],
  ];
}
export function eastGarageGroundOpening() {
  return opening().map(([x, z]) => mapPoint(survey, pixel(x, z)));
}

// Keep the approach, elevated passage and classroom bars free of trees sampled from the old illustration.
const center = position(0, 0, 0);
export function eastTeachingTreeClear(east, south) {
  const dx = east - center.x,
    dz = south - center.z,
    x = dx * co + dz * si,
    z = dz * co - dx * si;
  if (z < -88 || z > 137 || x < -117 || x > 74) return true;
  if (Math.abs(x) < 8 || (x > -41 && x < -9 && z >= -22 && z < 38))
    return false;
  // Clear the sampled crown on the landing of the existing lakeside stair.
  if (x >= -47 && x <= -23.75 && Math.abs(z - 74) <= 4.2) return false;
  if (((z >= -85 && z <= -58) || (z >= -25 && z <= 3)) && x < 58) return false;
  if (((z >= 31 && z <= 57) || (z >= 81 && z <= 107)) && x > 0) return false;
  return !(x > -27 && x < 0 && z > 42 && z < 113);
}
function stairTower(d, x, z, levels) {
  const h = decks.first + levels * 3.2 + 1.2;
  d.box(
    "楼翼端部玻璃楼梯间",
    0x475c60,
    x - 1.65,
    x + 1.65,
    0.65,
    h,
    z - 2.2,
    z + 2.2,
  );
  for (const side of [-1, 1]) {
    const zz = z + side * 2.24;
    for (let row = 0; row < levels; row++) {
      const y = decks.first + row * 3.2 + 0.28;
      d.quad(
        "楼梯间竖向采光窗",
        0x779092,
        [x - 1.19, y, zz],
        [x + 1.19, y, zz],
        [x + 1.19, y + 2.6, zz],
        [x - 1.19, y + 2.6, zz],
      );
      d.rod(
        "楼梯间窗梃",
        0x596971,
        [x, y, zz + side * 0.04],
        [x, y + 2.6, zz + side * 0.04],
        0.065,
      );
    }
  }
  d.box(
    "楼梯间压顶",
    0x56676a,
    x - 1.77,
    x + 1.77,
    h,
    h + 0.2,
    z - 2.32,
    z + 2.32,
  );
}
function rail(d, name, x1, z1, x2, z2, bottom, height = 1.05) {
  const length = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.max(1, Math.ceil(length / 2.8));
  for (let i = 0; i <= n; i++) {
    const x = x1 + ((x2 - x1) * i) / n,
      z = z1 + ((z2 - z1) * i) / n;
    d.rod(name, 0x75827c, [x, bottom, z], [x, bottom + height, z], 0.075);
  }
  for (const y of [bottom + 0.42 * height, bottom + height])
    d.rod(name, 0x99a69d, [x1, y, z1], [x2, y, z2], 0.075);
}
function endWall(d, x, a, b, roof, y0 = 0.65) {
  if (b <= a) return;
  d.quad(
    "端墙",
    shadowWall,
    [x, y0, a],
    [x, y0, b],
    [x, roof, b],
    [x, roof, a],
  );
}
// The street-facing ends have a dark narrow stair bay and a pale end panel;
 // the open landing on the inner end is built separately.
function streetEnd(d,x,z0,z1,top,levels,outward) {
  const near=z0+(z1-z0)*.18, far=near+Math.min(3.4,(z1-z0)*.28);
  endWall(d,x,z0,near,top);endWall(d,x,far,z1,top);
  const face=d.local((u,y,back)=>[x-outward*back,y,u]);
  face.box("楼梯窗道后壁",0x505e61,near,far,decks.first,top,.55,.66);
  for(const z of [near,far-.11])
    face.box("通高窗竖边",0x687674,z,z+.11,decks.first,top,-.065,.62);
  for(let i=0;i<levels;i++) {
    const y=decks.first+i*3.2;
    face.box("楼梯窗间梁",0x777e78,near,far,y,y+.26,-.04,.61);
    face.box("梯段高窗",i%2?0x778b90:0x697f82,near+.12,far-.12,y+.33,Math.min(top,y+3.04),.29,.34);
    face.box("楼层端墙水平缝",0xa3a59b,z0,near,y+.10,y+.17,-.035,.01);
    face.box("楼层端墙水平缝",0xa3a59b,far,z1,y+.10,y+.17,-.035,.01);
    face.box("楼梯转台窗横框",0xa3aba3,near,far,y+1.55,y+1.64,.18,.29);
  }
}
function classroom(d, x0, x1, z0, z1, levels, spineEnd) {
  const floor = decks.first,
    storey = 3.2,
    top = floor + levels * storey,
    mid = (z0 + z1) / 2;
  d.box(
    "教室屋面",
    0xc4c4b5,
    x0 - 0.18,
    x1 + 0.18,
    top - 0.3,
    top,
    z0 - 0.18,
    z1 - 3.35,
  );
  for (const x of [x0, x1]) {
    if (x !== spineEnd) streetEnd(d,x,z0,z1,top,levels,x===x0?-1:1);
    else {
      // At the gallery level the end wall breaks for a real landing and doorway.
      endWall(d, x, z0, mid - 1.55, top);
      endWall(d, x, mid + 1.55, z1, top);
      endWall(d, x, mid - 1.55, mid + 1.55, decks.gallery);
      endWall(d, x, mid - 1.55, mid + 1.55, top, decks.gallery + 2.7);
      d.box(
        "廊侧入口楼板",
        limestone,
        x - 3.1,
        x + 3.1,
        decks.gallery - 0.3,
        decks.gallery,
        mid - 1.55,
        mid + 1.55,
      );
    }
  }
  const count = Math.max(3, Math.round((x1 - x0) / 4.8)),
    pitch = (x1 - x0) / count;
  for (const [z, sign] of [
    [z0, 1],
    [z1, -1],
  ]) {
    const inside = z + 0.43 * sign,
      facade = (name, color, left, right, low, high, depth = 0) =>
        d.quad(
          name,
          color,
          [left, low, z + sign * depth],
          [right, low, z + sign * depth],
          [right, high, z + sign * depth],
          [left, high, z + sign * depth],
        );
    for (let row = 0; row < levels; row++) {
      if(row===levels-1 && z===z1) {
        // The upper walkway sits on the last floor plate. A recessed wall,
        // separated posts and open roof slats let sky through along its edge.
        const y=top-storey;
        d.box("顶层外廊踏板",limestone,x0,x1,y-.20,y,z1-3.7,z1+.24);
        d.box("顶层内退窗墙",glazing,x0,x1,y,top-.3,z1-3.65,z1-3.47);
        d.box("格架外梁",limestone,x0-.16,x1+.16,top-.32,top,z1-.18,z1+.22);
        rail(d,"顶层连廊栏杆",x0,z1-.15,x1,z1-.15,y);
        for(let j=0;j<=count;j++) {
          const x=x0+j*pitch;
          d.box("顶层外廊独立框柱",limestone,x-.19,x+.19,y,top,z1-.21,z1+.21);
        }
        for(let j=0;j<=count*3;j++) {
          const x=x0+pitch*j/3;
          d.box("顶层侧廊透空遮阳梁",0xb8bbb0,x-.12,x+.12,top-.18,top+.08,z1-3.58,z1+.2);
        }
        continue;
      }
      const y = floor + storey * row,
        sill = y + 0.88,
        head = y + 2.8;
      d.box("教学翼连贯外挑窗台",0xc5beb0,x0-.04,x1+.04,sill-.19,sill,z-.30,z+.30);
      for(let j=1;j<count;j+=2) {
        const x=x0+j*pitch;
        d.box("外侧框架窗垛",0xb6b5aa,x-.15,x+.15,y,y+storey,z-.24,z+.24);
      }
      facade("连续浅色窗下墙", limestone, x0, x1, y, sill);
      facade("过梁", limestone, x0, x1, head, y + storey);
      for (let i = 0; i < count; i++) {
        const u = x0 + i * pitch,
          v = u + pitch,
          left = u + 0.3,
          right = v - 0.3;
        facade("窗间柱", limestone, u, left, sill, head);
        facade("窗间柱", limestone, right, v, sill, head);
        d.quad(
          "内凹窗洞",
          shadowWall,
          [left, sill, z],
          [left, sill, inside],
          [left, head, inside],
          [left, head, z],
        );
        d.quad(
          "内凹窗洞",
          shadowWall,
          [right, sill, z],
          [right, sill, inside],
          [right, head, inside],
          [right, head, z],
        );
        d.quad(
          "窗台",
          0xbabdb4,
          [left, sill, z],
          [right, sill, z],
          [right, sill, inside],
          [left, sill, inside],
        );
        facade("长窗玻璃", glazing, left, right, sill, head, 0.43);
        facade(
          "窗格",
          sash,
          (u + v) / 2 - 0.07,
          (u + v) / 2 + 0.07,
          sill,
          head,
          0.38,
        );
      }
    }
  }
  if (spineEnd === x0) stairTower(d, x1 - 2.0, z1 - 0.15, levels);
  else stairTower(d, x0 + 2.0, z1 - 0.15, levels);
  for (const x of [x0 + 0.2, x1 - 0.2])
    d.box("女儿墙", limestone, x - 0.16, x + 0.16, top, top + 0.46, z0, z1);
  for (const z of [z0 + 0.16, z1 - 3.40])
    d.box("女儿墙", limestone, x0, x1, top, top + 0.46, z - 0.16, z + 0.16);
  // Repeated roof lanterns visible on the campus illustration.
  for (let i = 0; i < count; i += 2) {
    const x = x0 + (i + 0.5) * pitch;
    d.box(
      "屋面天窗框",
      0xdfdfcf,
      x - 1.55,
      x + 1.55,
      top,
      top + 0.27,
      z0 + 1.1,
      z0 + 4,
    );
    d.box(
      "屋面天窗玻璃",
      0x7e9795,
      x - 1.31,
      x + 1.31,
      top + 0.27,
      top + 0.34,
      z0 + 1.3,
      z0 + 3.8,
    );
  }
}

function returnGallery(d, x, z0, z1, floors) {
  const width = 3.1;
  for (const z of [z0 + 0.5, (z0 + z1) / 2, z1 - 0.5])
    for (const u of [x - width / 2 + 0.15, x + width / 2 - 0.15])
      d.box(
        "庭院廊柱",
        shadowWall,
        u - 0.18,
        u + 0.18,
        0.35,
        floors * 3.2 + 0.65,
        z - 0.22,
        z + 0.22,
      );
  for (let row = 1; row < floors; row++) {
    const y = 0.65 + row * 3.2;
    d.box(
      "庭院层廊",
      limestone,
      x - width / 2,
      x + width / 2,
      y - 0.3,
      y,
      z0,
      z1,
    );
    for (const u of [x - width / 2, x + width / 2])
      rail(d, "庭院廊栏", u, z0, u, z1, y);
  }
  d.box(
    "庭院廊顶",
    0xb5b8ae,
    x - width / 2 - 0.25,
    x + width / 2 + 0.25,
    floors * 3.2 + 0.48,
    floors * 3.2 + 0.78,
    z0,
    z1,
  );
}

const roofHeight = (z) => 9.65 + 1.1 * Math.sin((2 * Math.PI * (z - 4)) / 26);
function culturalGallery(d, canopy) {
  const lo = -84,
    hi = 134;
  const half = 4.75,
    deck = decks.gallery;
  d.box("文化长廊架空步行层", 0xbbb9a8, -half, half, deck - 0.57, deck, lo, hi);
  d.flat(
    "廊内步行面",
    0xcfc9b7,
    [
      [-half + 0.2, lo],
      [half - 0.2, lo],
      [half - 0.2, hi],
      [-half + 0.2, hi],
    ],
    deck + 0.025,
  );
  const roofY = (x, z) => roofHeight(z) - 0.55 * (Math.abs(x) / half) ** 1.4;
  const bands = [-5.45, -3.5, -2.2, 2.2, 3.5, 5.45];
  const segments = Math.ceil((hi - lo) / 1.55);
  for (let i = 0; i < segments; i++) {
    const a = lo + ((hi - lo) * i) / segments,
      b = lo + ((hi - lo) * (i + 1)) / segments;
    for (let j = 1; j < bands.length; j++) {
      const l = bands[j - 1],
        r = bands[j],
        light = j === 2 || j === 4;
      const pt = (x, z) => [x, roofY(x, z), z];
      canopy.quad(
        light ? "波形顶棚采光带" : "波形金属顶棚",
        light ? 0xacbfba : 0x849d92,
        pt(l, a),
        pt(r, a),
        pt(r, b),
        pt(l, b),
      );
      if (i % 2 === 0) {
        const left = [l, roofY(l, a) - 0.18, a];
        const right = [r, roofY(r, a) - 0.18, a];
        canopy.quad("檐下横向次梁", 0x486758, pt(l,a), pt(r,a), right, left);
      }
    }
    for (const x of [-5.45, 5.45]) {
      const inside = x - Math.sign(x) * 0.40;
      const low = (u, z) => [u, roofY(u, z) - 0.31, z];
      canopy.quad(
        "波形檐口",
        0x465c61,
        [x, roofY(x, a), a],
        [x, roofY(x, b), b],
        [x, roofY(x, b) - 0.35, b],
        [x, roofY(x, a) - 0.35, a],
      );
      canopy.quad("波檐下翼缘", 0x425f52,
        low(x,a), low(x,b), low(inside,b), low(inside,a));
    }
    for (const x of [-2.2, 2.2]) {
      // These longitudinal members meet the transverse steelwork below the crown.
      canopy.quad("顺波纵檩", 0x4f6c60,
        [x,roofY(x,a),a],[x,roofY(x,b),b],[x,roofY(x,b)-.18,b],[x,roofY(x,a)-.18,a]);
    }
  }
  const bays = Math.ceil((hi - lo) / 7.7);
  for (let i = 0; i <= bays; i++) {
    const z = lo + ((hi - lo) * i) / bays;
    for (const sign of [-1, 1]) {
      const x = sign * (half - 0.38);
      d.box(
        "连廊混凝土支柱",
        shadowWall,
        x - 0.31,
        x + 0.31,
        0.18,
        deck - 0.5,
        z - 0.36,
        z + 0.36,
      );
      canopy.rod(
        "顶棚钢柱",
        0x486a59,
        [x, deck, z],
        [x, roofY(x, z) - 0.16, z],
        0.14,
      );
      canopy.rod(
        "檐下斜撑",
        0x738386,
        [x, roofY(x, z) - 1.25, z],
        [x * 0.68, roofY(x * 0.68, z) - 0.1, z],
        0.105,
      );
    }
  }
  for (const sign of [-1, 1]) {
    const x = sign * (half - 0.06);
    let z = lo;
    const doorways =
      sign < 0
        ? [
            [-73.15, -69.85],
            [-12.65, -9.35],
            [24, 124],
          ]
        : [
            [-73.15, -69.85],
            [-12.65, -9.35],
            [42.35, 45.65],
            [92.35, 95.65],
          ];
    for (const [start, end] of doorways) {
      rail(d, "架空连廊护栏", x, z, x, start, deck);
      z = end;
    }
    if (z < hi) rail(d, "架空连廊护栏", x, z, x, hi, deck);
  }
}
function bicycles(d) {
  for (const x of [-33, -30.8, -28.6, -26.4, -21.9]) {
    for (const v of [-4.4, -9]) {
      const name = "库内自行车",
        y = garage.floor + 0.4,
        r = 0.34;
      for (const z of [v, v + 1.09]) {
        for (let i = 0; i < 12; i++) {
          const point = (a) => [x, y + r * Math.sin(a), z + r * Math.cos(a)];
          d.rod(
            "自行车轮",
            0x444c48,
            point((i * Math.PI) / 6),
            point(((i + 1) * Math.PI) / 6),
            0.033,
            5,
          );
        }
      }
      for (const [a, b] of [
        [
          [x, y, v],
          [x, y + 0.42, v + 0.35],
        ],
        [
          [x, y + 0.42, v + 0.35],
          [x, y, v + 0.61],
        ],
        [
          [x, y, v + 0.61],
          [x, y, v],
        ],
        [
          [x, y, v + 0.61],
          [x, y + 0.54, v + 0.85],
        ],
        [
          [x, y + 0.54, v + 0.85],
          [x, y + 0.42, v + 0.35],
        ],
        [
          [x, y, v + 1.09],
          [x, y + 0.62, v + 0.86],
        ],
      ])
        d.rod(name, 0x637f79, a, b, 0.043, 5);
      d.rod(
        "车库停车架",
        0x959d92,
        [x - 0.32, garage.floor, v + 0.05],
        [x - 0.32, garage.floor + 0.51, v + 0.1],
        0.05,
      );
    }
  }
}
function cycleGarage(d) {
  const g = garage,
    bottom = g.floor,
    ceiling = decks.first - 0.27,
    left = g.entryLeft,
    right = g.entryRight;
  d.box(
    "地下车库地坪",
    0x56625d,
    g.left,
    g.right,
    bottom - 0.22,
    bottom,
    g.back,
    g.front,
  );
  for (const x of [g.left, g.right])
    d.box(
      "地下车库侧墙",
      0x88918b,
      x - 0.22,
      x + 0.22,
      bottom,
      ceiling,
      g.back,
      g.front,
    );
  d.box(
    "地下车库后墙",
    0x424e49,
    g.left,
    g.right,
    bottom,
    ceiling,
    g.back,
    g.back + 0.32,
  );
  for (const [a, b] of [
    [g.left, left],
    [right, g.right],
  ])
    d.box("库口两侧挡墙", 0xa7aca2, a, b, bottom, ceiling, -0.35, 0);
  // The slab has a soffit, and only the doorway width is open to the ramp.
  d.box("车库顶板", 0xaaa99c, g.left, g.right, ceiling, decks.first, g.back, 0);
  d.flat(
    "库内顶板底面",
    0x7a8580,
    [
      [g.left, g.back],
      [g.right, g.back],
      [g.right, 0],
      [g.left, 0],
    ],
    ceiling,
  );
  d.box(
    "库口过梁",
    0x677570,
    left - 0.32,
    right + 0.32,
    ceiling - 0.2,
    0.86,
    -0.45,
    0.18,
  );
  for (const x of [left, right])
    d.box(
      "库口门框",
      0x64716b,
      x - 0.12,
      x + 0.12,
      bottom,
      ceiling - 0.19,
      -0.42,
      0.15,
    );
  for (const x of [-34, -25, -9]) {
    d.box(
      "车库框架柱",
      0xa5aaa0,
      x - 0.23,
      x + 0.23,
      bottom,
      ceiling,
      -11.3,
      -10.7,
    );
  }
  const rampHeight = (z) => bottom + ((apron - bottom) * z) / g.rampEnd;
  d.quad(
    "下行坡道",
    0x92988d,
    [left, bottom, 0],
    [right, bottom, 0],
    [right, apron, g.rampEnd],
    [left, apron, g.rampEnd],
  );
  for (const x of [left, right]) {
    const edge = x === left ? x - 0.38 : x + 0.38,
      top = apron + 0.4;
    d.quad(
      "坡道挡墙内面",
      0xa5aa9e,
      [x, bottom, 0],
      [x, apron, g.rampEnd],
      [x, top, g.rampEnd],
      [x, top, 0],
    );
    d.box(
      "坡顶压顶",
      0xc1c2b2,
      Math.min(x, edge),
      Math.max(x, edge),
      0.2,
      top,
      0,
      g.rampEnd,
    );
    rail(
      d,
      "坡顶护栏",
      (x + edge) / 2,
      0,
      (x + edge) / 2,
      g.rampEnd,
      top,
      0.85,
    );
  }
  for (let z = 0.85; z < g.rampEnd; z += 1.2)
    d.quad(
      "坡道防滑条",
      0x7e887e,
      [left + 0.28, rampHeight(z) + 0.019, z],
      [right - 0.28, rampHeight(z) + 0.019, z],
      [right - 0.28, rampHeight(z + 0.11) + 0.019, z + 0.11],
      [left + 0.28, rampHeight(z + 0.11) + 0.019, z + 0.11],
    );
  d.flat(
    "坡口接地平台",
    0xc1c0af,
    [
      [left - 0.4, g.rampEnd],
      [right + 0.4, g.rampEnd],
      [right + 1.7, g.rampEnd + 4],
      [left - 1.7, g.rampEnd + 4],
    ],
    apron,
  );
  // Return to the existing site road at the ramp mouth. Nothing spans the opening at grade.
  d.flat(
    "非机动车通道接路",
    0xc1c0af,
    [
      [left, g.rampEnd],
      [right, g.rampEnd],
      [right + 1.7, 32],
      [-37, 35.2],
      [-40.5, 34],
      [-39, 30],
      [-31, 30.7],
    ],
    apron - 0.009,
  );
  for (const x of [left + 0.3, right - 0.3]) {
    d.quad(
      "坡道边线",
      0xd2bd84,
      [x, bottom + 0.028, 0],
      [x + 0.13, bottom + 0.028, 0],
      [x + 0.13, apron + 0.028, g.rampEnd],
      [x, apron + 0.028, g.rampEnd],
    );
    for (let k = 0; k < 3; k++)
      d.box(
        "库口反光护角",
        0xc4aa70,
        x - 0.17,
        x + 0.17,
        bottom + 0.42 + k * 0.34,
        bottom + 0.54 + k * 0.34,
        -0.34,
        0.14,
      );
  }
  bicycles(d);
}

function courtyard(d, x0, x1, z0, z1) {
  d.flat(
    "内院铺石",
    0xcccaba,
    [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
    0.25,
  );
  for (const [lo, hi] of [
    [0.1, 0.43],
    [0.53, 0.9],
  ]) {
    const a = x0 + (x1 - x0) * lo,
      b = x0 + (x1 - x0) * hi;
    d.flat(
      "院内种植池",
      0x93a780,
      [
        [a, z0 + 3],
        [b, z0 + 3],
        [b, z1 - 4],
        [a, z1 - 4],
      ],
      0.32,
    );
  }
}
function crescentTerrace(d) {
  // The west edge bows towards the lake on the aerial view and the campus illustration.
  const spine = -4.75,
    start = 24,
    end = 124,
    deck = decks.gallery;
  const point = (t) => [
    spine - 19 * Math.sin(Math.PI * t) ** 1.5,
    start + (end - start) * t,
  ];
  // Tang Chaohui's portfolio, p. 3: pale inclined piers in front of the
  // lakeside glazing. The curved terrace in the survey locates this frontage.
  // Keep its narrow ends open where this alignment returns to the spine.
  const bays = 8;
  for (let i = 0; i < bays; i++) {
    const [x0,z0] = point(.16 + .68*i/bays);
    const [x1,z1] = point(.16 + .68*(i+1)/bays);
    const p = (t,y,setback) => [x0+(x1-x0)*t+setback, y, z0+(z1-z0)*t];
    const wall = (y) => 2.85 - 0.56 * (y - apron) / (deck - apron);
    const pane = (name, color, a, b, y, top, offset = 0) =>
      d.quad(name, color, p(a,y,wall(y)+offset),p(b,y,wall(y)+offset),
        p(b,top,wall(top)+offset),p(a,top,wall(top)+offset));
    pane("平台内退玻璃外墙", i%2 ? 0x6c8882 : 0x68857e, 0, 1, apron+.31, deck-.36);
    pane("窗下混凝土矮槛", 0xbbc0af, 0, 1, apron, apron+.31);
    pane("玻璃上亮横框", 0x52675e, 0, 1, 2.45, 2.56, -.04);
    for (let j = 0; j < 4; j++) {
      const t = j / 4;
      pane("内退幕墙竖梃", 0x52675e, t, t+.012, apron+.31, deck-.36, -.05);
    }
    // Four faces keep the thickness of the sloping pier visible from the shore.
    const stations = i === bays-1 ? [0,1] : [0];
    for (const t of stations) {
      const ends = [[-.25,-.27],[.25,-.27],[.25,.27],[-.25,.27]];
      const corner = ([dx,dz], y, setback) => {
        const [x,,z] = p(t,y,setback);
        return [x+dx,y,z+dz];
      };
      for (let side = 0; side < 4; side++) {
        const a = ends[side], b = ends[(side+1)%4];
        d.quad("临湖檐下斜柱", [0xcacbbb,0xb0b5a5,0xbcbfb0,0xd6d7c8][side],
          corner(a,apron,1.15),corner(b,apron,1.15),corner(b,deck-.30,.31),corner(a,deck-.30,.31));
      }
    }
    d.quad("临湖平台檐底", 0xabae9f, p(0,deck-.39,0),p(1,deck-.39,0),
      p(1,deck-.39,2.46),p(0,deck-.39,2.46));
  }
  for (let i = 0; i < 36; i++) {
    const [a, z] = point(i / 36),
      [b, v] = point((i + 1) / 36);
    d.quad(
      "临水侧弧形平台",
      0xd9d7c9,
      [spine, deck, z],
      [a, deck, z],
      [b, deck, v],
      [spine, deck, v],
    );
    d.quad(
      "弧形平台边梁",
      0xa8aea2,
      [a, deck, z],
      [b, deck, v],
      [b, deck - 0.4, v],
      [a, deck - 0.4, z],
    );
    if (i % 4 === 2 && (i / 36 < .16 || i / 36 > .84)) {
      d.box(
        "弧形平台支柱",
        shadowWall,
        a + 0.28,
        a + 0.73,
        0.2,
        deck - 0.3,
        z - 0.24,
        z + 0.24,
      );
    }
    if (i < 16 || i > 21) rail(d, "弧形平台护栏", a, z, b, v, deck);
  }
  // One set of steps joins the curved platform to the lower shore path.
  const n = 22,
    midZ = (start + end) / 2,
    topX = spine - 19;
  for (let i = 0; i < n; i++) {
    const x = topX - (n - i) * 0.34;
    d.box(
      "滨水侧登廊台阶",
      i % 2 ? 0xcecabc : 0xc6c3b5,
      x,
      x + 0.341,
      apron,
      apron + ((deck - apron) * (i + 1)) / n,
      midZ - 4.2,
      midZ + 4.2,
    );
  }
  d.flat(
    "廊梯接地平台",
    0xcac7b8,
    [
      [-47, midZ - 3],
      [topX - n * 0.34, midZ - 4.2],
      [topX - n * 0.34, midZ + 4.2],
      [-48, midZ + 4],
    ],
    apron,
  );
}
export function eastTeaching(f, parent, context) {
  if (f.id === "1265") {
    const deck = new MeshDraft(position),
      top = new MeshDraft(position);
    culturalGallery(deck, top);
    crescentTerrace(deck);
    deck.finish(parent, context, f);
    const cover = new T.Group();
    cover.name = "学生长廊 · 波形顶棚";
    cover.userData = { id: f.id, upperLayer: true };
    top.finish(cover, context, f);
    context.root.add(cover);
    parent.userData = {
      id: f.id,
      kind: f.kind,
      source: "浙江大学校园地图 · 学生长廊 1265",
      frontageReference: "https://wm-fs2.must.edu.mo/group1/M00/00/18/rBCDpGSKlU-AMB60ACaThQaUZTM396.pdf#page=3",
    };
    context.entranceViews.set(f.id, {
      center: position(0, 4, 33),
      look: new T.Vector3(-1, 0.76, 0.34).normalize(),
      width: 218,
      minHeight: 125,
      distance: 3400,
    });
    return true;
  }
  if (f.id !== "937" && f.id !== "836") return false;
  const d = new MeshDraft(position),
    north = f.id === "937",
    half = 4.75;
  parent.userData = {
    ...parent.userData,
    source: "浙江大学校园地图、东教学楼校图照片、Esri World Imagery 与现场标注",
  };
  if (north) {
    for (const [lo, hi] of [
      [-82, -61],
      [-22, 0],
    ]) {
      classroom(d, -112, -half, lo, hi, 6, -half);
      classroom(d, half, lo === -82 ? 47 : 56, lo, hi, 6, half);
    }
    for (const [a, b] of [
      [-108, -58],
      [-57, -5],
      [5, 36],
    ])
      courtyard(d, a, b, -60, -23);
    for (const x of [-108, -58, 36]) returnGallery(d, x, -61, -22, 3);
    const infrastructure = new T.Group();
    infrastructure.name = "东一地下车库与下行坡道";
    infrastructure.userData = {
      id: f.id,
      kind: "substructure",
      basis: "东一非机动车库有地点记录，库口与净高为示意",
    };
    const garageDraft = new MeshDraft(position);
    cycleGarage(garageDraft);
    garageDraft.finish(infrastructure, context, f);
    context.root.add(infrastructure);
  } else {
    classroom(d, half, 65, 34, 54, 3, half);
    classroom(d, half, 70, 84, 104, 3, half);
    courtyard(d, 5, 63, 54, 84);
    returnGallery(d, 63, 54, 84, 2);
  }
  d.finish(parent, context, f);
  context.entranceViews.set(
    f.id,
    north
      ? {
          center: position(-17, 3, 2),
          look: new T.Vector3(-0.69, 0.69, 1).normalize(),
          width: 135,
          minHeight: 79,
          distance: 2500,
        }
      : {
          center: position(4, 4, 53),
          look: new T.Vector3(-1, 0.68, 0.32).normalize(),
          width: 190,
          minHeight: 108,
          distance: 3500,
        },
  );
  return true;
}
