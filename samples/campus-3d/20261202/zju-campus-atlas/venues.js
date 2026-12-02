import { buildNorthHall, northHallNote } from "./north-teaching-halls.js";
import { northHallPorch, panGarden, panWhiteHall } from "./qiushi-precinct.js";
import { buildGuantong, guantongNote } from "./guantong.js";
import { buildYuhuDining } from "./yuhu-dining.js";
import { buildYaokun } from "./yaokun-building.js";
import { buildChengjun, chengjunNote } from "./chengjun.js";
import { plantWestCourt } from "./district-gardens.js";
import { buildTracedBuilding } from "./traced-buildings.js";
import { buildAnzhongBuilding, trialHall } from "./anzhong.js";
import * as T from "three";
import { buildEntranceBuilding } from "./entrance-courts.js";
import { MeshDraft, measuredFrame } from "./mesh-draft.js";

// Three points on the *ground*, measured in each official map crop.
const sites = {
  712: [
    [728.3073, 136.9864, 0.3704174],
    [45, 303],
    [311, 388],
    [185, 62],
  ],
  717: [
    [802.8047, 161.4428, 0.7408348],
    [111, 194],
    [280, 243],
    [143, 144],
  ],
  70000068: [
    [899.0523, 224.9914, 0.3704174],
    [34, 271],
    [266, 332],
    [129, 75],
  ],
  826: [
    [-95.2077, 96.4064, 0.3704174],
    [67.2, 305.5],
    [179.4, 350.2],
    [247, 52],
  ],
  861: [
    [-95.2077, 96.4064, 0.3704174],
    [340, 160],
    [361, 168],
    [350, 145],
  ],
  1221: [
    [-343.8053, 266.1678, 0.7408348],
    [110, 184],
    [163, 204],
    [151, 133],
  ],
  70000063: [
    [-177.2888, 114.4207, 0.1852087],
    [118, 144],
    [323, 221],
    [166, 78],
  ],
};
export const siteNotes = {
  1265: "校图名称为学生长廊。此段贯穿东一内院，沿东二西侧向南伸展。波浪形的金属与采光顶棚覆盖架空步道，滨水平台一侧可登阶接入。",
  937: "东一两列教学楼翼围出内院。波形顶棚下是架空的文化长廊，楼下设非机动车库。下行坡道、库口位置和地下净高按示意建模。",
  836: "两排教室的西端在同一标高接入文化长廊。波形顶棚向北连续通往东一，东侧短廊围合中庭。",
  742: "东西田径场之间为双向阶梯看台，中央设轻型遮棚。",
  712: "圆形比赛厅的屋盖由四组斜桁柱和悬索支承。南侧前庭靠树带有一排五根旗杆，搜索「旗台」可近看五星红旗。桁柱位置和屋盖曲率按校图示意。",
  717: "风雨操场位于比赛馆东侧，场馆按校图的连续折拱顶和两侧开口建模。",
  70000068: "东北侧热身馆有连续弧形采光屋面，入口步廊连接场地。",
  727: "南侧凹入的玻璃门厅面对架空弧廊、入口平台和广场中央的圆形种植池。侧面步道绕馆通行。",
  825: "两列八层砖楼以竖壁柱、窄窗和内退高窗为特征。两翼之间有草坪和花灌木，东端低连廊收口，西端的铺地通向建工试验厅。",
  826: "临路西侧有三段灰顶低房，与大厅之间留有步道。南端山墙有成对的竖向窄缝，转角降低一跨。朝安中大楼的一面是砖拱廊。西侧门窗分格为示意。",
  861: "按校图中试验厅外侧的方塔基脚定位。钟面、塔冠与砖色塔身分别建模，高度为估值。",
  1221: "主殿北门的广阶通向朱柱木廊。沿北广场中轴往外是独立的四柱三间铜门楼。",
  70000063:
    "求是大讲堂东侧的潘方仁求是馆，由灰瓦厢房和木廊围合。廊外的题名石、团状灌木与低矮红花带参照后勤庭院实景。",
  1159: guantongNote,
};
export const venueReports = {
  1159: "https://map.zju.edu.cn/index",
  727: "https://tyys.zju.edu.cn/redir.php?catalog_id=172636",
  712: "https://www.hangzhou2022.cn/xwzx/jdxw/ttxw/202107/t20210723_35021.shtml",
  70000063: "https://zulg.zju.edu.cn/news/events/260.htm",
  1221: "https://www.zju.edu.cn/2017/0521/c32862a510453/pagem.htm",
};
const brick = 0xad674e,
  timber = 0x754737,
  tile = 0x545a5b,
  stone = 0xc9c0ad,
  glass = 0x3d5558,
  metal = 0xdddcca;
function wing(d, x, z, w, l, h, levels, style = brick, openRear = false) {
  const sill = style === timber ? 0.52 : 0.82;
  const height = h / levels,
    bays = Math.max(3, Math.round(w / (style === timber ? 3.05 : 4.3)));
  const bay = w / bays,
    front = z,
    back = z + l,
    recessed = z + 1.1;
  d.box(
    "屋面与檐带",
    style === timber ? tile : 0x777a74,
    x - 0.35,
    x + w + 0.35,
    h - 0.3,
    h,
    z - 0.35,
    back + 0.35,
  );
  d.box("侧墙", style, x, x + 0.38, 0.55, h - 0.3, z, back);
  d.box("侧墙", style, x + w - 0.38, x + w, 0.55, h - 0.3, z, back);
  if (!openRear) d.box("后墙", style, x, x + w, 0.55, h - 0.3, back - 0.38, back);
  // Return walls and the courtyard elevation carry glazing as well as the entrance elevation.
  for (let row = 0; row < levels; row++) {
    const low = 0.55 + row * height + sill,
      high = Math.min(h - 0.4, low + height * 0.56);
    for (let i = 0; !openRear && i < bays; i++) {
      const a = x + (i + 0.18) * bay,
        b = x + (i + 0.82) * bay,
        zz = back + 0.045;
      d.quad(
        "庭院窗",
        glass,
        [a, low, zz],
        [b, low, zz],
        [b, high, zz],
        [a, high, zz],
      );
      d.rod(
        "庭院窗框",
        0x939791,
        [(a + b) / 2, low, zz + 0.04],
        [(a + b) / 2, high, zz + 0.04],
        0.045,
      );
    }
    const sideBays = Math.max(1, Math.round(l / 4));
    for (const X of [x - 0.045, x + w + 0.045])
      for (let j = 0; j < sideBays; j++) {
        const a = z + ((j + 0.21) * l) / sideBays,
          b = z + ((j + 0.79) * l) / sideBays;
        d.quad(
          "侧窗",
          glass,
          [X, low, a],
          [X, low, b],
          [X, high, b],
          [X, high, a],
        );
      }
  }
  for (let row = 0; row < levels; row++) {
    const floor = 0.55 + row * height,
      head = Math.min(h - 0.31, floor + height);
    for (let i = 0; i < bays; i++) {
      const left = x + i * bay,
        right = left + bay,
        pier = style === timber ? 0.19 : 0.4;
      const door = row === 0 && Math.abs(i - (bays - 1) / 2) <= 0.65;
      const low = door ? floor : floor + sill,
        high = head - 0.35;
      d.box(
        "立面柱与窗楣",
        style,
        left,
        left + pier,
        floor,
        head,
        front,
        front + 0.48,
      );
      d.box(
        "立面柱与窗楣",
        style,
        right - pier,
        right,
        floor,
        head,
        front,
        front + 0.48,
      );
      d.box(
        "立面柱与窗楣",
        style,
        left + pier,
        right - pier,
        high,
        head,
        front,
        front + 0.48,
      );
      if (!door)
        d.box(
          "窗台",
          style,
          left + pier,
          right - pier,
          floor,
          low,
          front,
          front + 0.48,
        );
      const depth = door ? recessed : front + 0.27;
      if (door) {
        d.box(
          "内退门洞侧壁",
          stone,
          left,
          left + pier,
          floor,
          head,
          front,
          recessed + 0.1,
        );
        d.box(
          "内退门洞侧壁",
          stone,
          right - pier,
          right,
          floor,
          head,
          front,
          recessed + 0.1,
        );
      }
      d.quad(
        door ? "内退双扇门" : "窗玻璃",
        glass,
        [left + pier, low, depth],
        [right - pier, low, depth],
        [right - pier, high, depth],
        [left + pier, high, depth],
      );
      const bars = style === timber ? 4 : 2;
      for (let j = 1; j < bars; j++) {
        const at = left + pier + ((bay - 2 * pier) * j) / bars;
        d.box(
          door ? "门框" : "窗棂",
          style === timber ? 0x995d3d : 0x84928e,
          at - 0.045,
          at + 0.045,
          low,
          high,
          depth - 0.06,
          depth,
        );
      }
      for (let j = 1; j <= (style === timber ? 3 : 1); j++) {
        const at = low + (high - low) * (style === timber ? j * 0.21 : 0.73);
        d.box(
          "横向窗棂",
          style === timber ? timber : 0x818c86,
          left + pier,
          right - pier,
          at,
          at + 0.09,
          depth - 0.07,
          depth,
        );
      }
      if (door)
        for (const sign of [-1, 1]) {
          const at = (left + right) / 2 + sign * 0.16;
          d.rod(
            "门把",
            0xbda578,
            [at, 1.4, depth - 0.11],
            [at, 1.96, depth - 0.11],
            0.045,
          );
        }
    }
  }
}
function terrace(d, x, z, w, depth, steps) {
  for (let i = 0; i < steps; i++)
    d.box(
      "入口石阶",
      stone,
      x,
      x + w,
      0.3,
      0.5 + i * 0.16,
      z + (i * depth) / steps,
      z + ((i + 1) * depth) / steps,
    );
}
export function roof(d, x, z, w, l, eave, rise) {
  // Hip-and-gable roof with concave slopes and lifted corners. Ridges follow the same surface.
  const peak = Math.min(l * 0.35, w * 0.17),
    over = 1.25;
  const corners = [
    [-over, -over],
    [w + over, -over],
    [w + over, l + over],
    [-over, l + over],
  ];
  const ridge = [
    [peak, l / 2],
    [w - peak, l / 2],
    [w - peak, l / 2],
    [peak, l / 2],
  ];
  const pos = (side, u, t) => {
    const j = (side + 1) % 4,
      a = corners[side],
      b = corners[j],
      c = ridge[side],
      q = ridge[j];
    const X =
      (1 - t) * (a[0] * (1 - u) + b[0] * u) + t * (c[0] * (1 - u) + q[0] * u);
    const Z =
      (1 - t) * (a[1] * (1 - u) + b[1] * u) + t * (c[1] * (1 - u) + q[1] * u);
    return [
      x + X,
      eave +
        rise * (0.48 * t + 0.52 * t * t) +
        Math.min(1.1, rise * 0.23) * Math.pow(Math.abs(u * 2 - 1), 6) * (1 - t),
      z + Z,
    ];
  };
  for (let side = 0; side < 4; side++) {
    const n = side % 2 ? 10 : 24;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 5; j++)
        d.quad(
          "灰瓦坡面",
          [0x565b5c, 0x464c50, 0x696d6c, 0x535b5b][side],
          pos(side, i / n, j / 5),
          pos(side, (i + 1) / n, j / 5),
          pos(side, (i + 1) / n, (j + 1) / 5),
          pos(side, i / n, (j + 1) / 5),
        );
      d.rod(
        "翼角与檐口",
        0x777974,
        pos(side, i / n, 0),
        pos(side, (i + 1) / n, 0),
        0.12,
      );
      for (let j = 0; j < 5; j++)
        d.rod(
          "瓦垄",
          0x646969,
          pos(side, i / n, j / 5),
          pos(side, i / n, (j + 1) / 5),
          0.045,
        );
    }
    for (let j = 0; j < 5; j++)
      d.rod(
        "垂脊",
        0x777d79,
        pos(side, 0, j / 5),
        pos(side, 0, (j + 1) / 5),
        0.145,
      );
  }
  d.rod(
    "正脊",
    0x80817b,
    [x + peak, eave + rise, z + l / 2],
    [x + w - peak, eave + rise, z + l / 2],
    0.25,
  );
}
export function cloister(d, x, z, w, l, h) {
  d.box("廊下石板", stone, x, x + w, 0.32, 0.63, z, z + l);
  const count = Math.max(2, Math.round(w / 3.1));
  for (let i = 0; i <= count; i++)
    for (const Z of [z + 0.25, z + l - 0.25])
      d.rod(
        "廊柱",
        timber,
        [x + (w * i) / count, 0.63, Z],
        [x + (w * i) / count, h, Z],
        0.18,
        10,
      );
  roof(d, x, z, w, l, h, Math.min(1.4, l * 0.3));
}
function historic(d, w, l, pan) {
  const hall = (x, z, W, L, h, openRear = false) => {
    d.box("石台基", stone, x - 0.9, x + W + 0.9, 0.3, 0.82, z - 1, z + L + 1);
    if(pan) panWhiteHall(d.local((u,y,v)=>[x+u,y,z+v]),W,L,h);
    else wing(d, x + 0.8, z + 1.4, W - 1.6, L - 2.2, h, 1, timber, openRear);
    for (let i = 0; i <= 6; i++)
      d.rod(
        "檐下木柱",
        0x8c5339,
        [x + (i * W) / 6, 0.8, z],
        [x + (i * W) / 6, h, z],
        0.24,
        12,
      );
    roof(d, x, z, W, L, h, Math.min(5.8, L * 0.35));
  };
  if (!pan) {
    terrace(d, w * 0.23, -3, w * 0.54, 3, 4);
    hall(0, 0, w, l, 7.0, true);
    northHallPorch(d.local((x,y,z)=>[x,y,l+z]),w);
    wing(d, w * 0.1, l * 0.15, w * 0.8, l * 0.65, 11.8, 2, timber, true);
    // A gabled upper roof rises behind a hipped skirt. The reed-coloured gables sit below the ridge.
    const X = 0.055 * w,
      Z = 0.14 * l,
      W = 0.89 * w,
      L = 0.71 * l,
      Y = 11.9;
    const hip = Math.min(W * 0.09, 3.2),
      ridge = Y + 8.0,
      skirt = Y + 1.88;
    for (const side of [-1, 1]) {
      const zz = side < 0 ? Z : Z + L,
        settled = zz - side * L * 0.13;
      // The upper eave sweeps up in the last bays. Its soffit and fascia stay
      // visible against the sky from the foot of the northern steps.
      const edge=t=>[X-1+(W+2)*t,Y+.24+1.05*Math.pow(Math.abs(2*t-1),4),zz];
      const shoulder=t=>[X+hip+(W-2*hip)*t,skirt,settled];
      const crown=t=>[X+hip+(W-2*hip)*t,ridge,Z+L/2];
      for(let j=0;j<18;j++){
        const a=j/18,b=(j+1)/18, ea=edge(a),eb=edge(b);
        const low=p=>[p[0],p[1]-.23,p[2]];
        d.quad("歇山下坡",side<0?0x626767:0x707473,ea,eb,shoulder(b),shoulder(a));
        d.quad("歇山主坡",side<0?0x50595b:0x626b6b,shoulder(a),shoulder(b),crown(b),crown(a));
        d.quad("重檐瓦口",0x454c4c,ea,eb,low(eb),low(ea));
        d.quad("重檐木望板",0x70513f,low(ea),low(eb),[eb[0],Y-.34,zz-side*2.55],[ea[0],Y-.34,zz-side*2.55]);
      }
      for (let j = 0; j <= 34; j++) {
        const u = X + hip + ((W - 2 * hip) * j) / 34;
        d.rod(
          "主殿瓦垄",
          0x687174,
          [u, skirt + 0.02, settled],
          [u, ridge + 0.02, Z + L / 2],
          0.061,
        );
      }
    }
    for (const side of [-1, 1]) {
      const xx = side < 0 ? X + hip : X + W - hip,
        edge = side < 0 ? X - 1 : X + W + 1;
      d.quad(
        "歇山端坡",
        0x646968,
        [edge, Y + 0.5, Z],
        [edge, Y + 0.5, Z + L],
        [xx, skirt, Z + L * 0.87],
        [xx, skirt, Z + L * 0.13],
      );
      d.quad(
        "山花与博风板",
        0x805c48,
        [xx, skirt, Z + L * 0.13],
        [xx, skirt, Z + L * 0.87],
        [xx, ridge, Z + L / 2],
        [xx, skirt, Z + L * 0.13],
      );
      for (const tip of [Z + 0.13 * L, Z + 0.87 * L])
        d.rod(
          "博风板",
          0xaa9984,
          [xx, skirt, tip],
          [xx, ridge, Z + L / 2],
          0.16,
        );
    }
    d.rod(
      "主殿正脊",
      0x868b82,
      [X + hip - 0.5, ridge + 0.16, Z + L / 2],
      [X + W - hip + 0.5, ridge + 0.16, Z + L / 2],
      0.25,
    );
    const north=l*.80;
    d.box("重檐下的木檐枋",0x694936,w*.098,w*.902,8.1,11.76,north-.31,north+.03);
    for (let j=0;j<13;j++) {
      const x=w*.10+(j+.5)*w*.80/13;
      d.rod("檐下斜昂",0x966443,[x,9.89,north],[x,11.59,north+2.42],.18,6);
      d.box("斗拱承托",0x8b5d46,x-.33,x+.33,10.24,10.70,north+.08,north+1.03);
    }
    for (const x of [X+hip,X+W-hip]) {
      const sign=x<w/2?-1:1;
      d.rod("主脊端饰",0x656863,[x,ridge+.12,Z+L/2],[x+sign*.31,ridge+.76,Z+L/2],.24,7);
    }
    for (let j = 0; j <= 6; j++) {
      const xx = (j * w) / 6;
      for (const side of [-1, 1])
        d.rod(
          "柱头斜撑",
          0x995f43,
          [xx, 5.8, 0],
          [xx + side * 0.72, 6.9, 0],
          0.15,
        );
    }
    return;
  }
  hall(0, 0, w, l * 0.37, 3.6);
  hall(w * 0.24, l * 1.4, w * 0.7, l * 0.55, 3.6);
  for (const x of [w*.1,w*.8]) {
    const side=d.local((u,y,v)=>[x+v,y,l*.37+u]);
    cloister(side,0,0,l*1.03,2.1,2.8);
  }
  panGarden(d,w);
}
function arena(d, w, l) {
  const r = Math.min(w, l) * 0.5,
    cx = w * 0.5,
    cz = l * 0.5;
  const p = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
  const deck = Array.from({ length: 100 }, (_, i) => [
    cx + (r + 5) * Math.cos((i * Math.PI) / 50),
    cz + (r + 5) * Math.sin((i * Math.PI) / 50),
  ]);
  d.flat("场馆环形前庭", 0xdbd8c9, deck, 0.43);
  for (let i = 0; i < 96; i++) {
    const a = (Math.PI * i) / 48,
      b = (Math.PI * (i + 1)) / 48;
    const arcWall = (name, color, rad, lo, hi) =>
      d.quad(
        name,
        color,
        p(a, rad, lo),
        p(b, rad, lo),
        p(b, rad, hi),
        p(a, rad, hi),
      );
    arcWall(
      "内退环形玻璃门厅",
      i % 4 ? 0x4e6163 : 0x384a4d,
      r * 0.83,
      0.48,
      6.1,
    );
    if (i % 8 === 0 || i % 8 === 1) {
      d.quad(
        "环廊入口门",
        0x42565b,
        p(a, r * 0.842, 0.53),
        p(b, r * 0.842, 0.53),
        p(b, r * 0.842, 3.7),
        p(a, r * 0.842, 3.7),
      );
      for (const angle of [a, (a + b) / 2])
        d.rod(
          "比赛馆门框",
          0xb9b7a5,
          p(angle, r * 0.845, 0.53),
          p(angle, r * 0.845, 3.7),
          0.09,
        );
      d.rod(
        "入口横楣",
        0xd0cabc,
        p(a, r * 0.845, 3.72),
        p(b, r * 0.845, 3.72),
        0.1,
      );
    }
    if (i % 3 === 0)
      d.rod(
        "外廊柱",
        0xb8b7aa,
        p(a, r * 0.92, 0.44),
        p(a, r * 0.92, 6.2),
        0.46,
      );
    d.quad(
      "下层环廊檐口",
      0xc4c6bb,
      p(a, r * 0.82, 6.2),
      p(b, r * 0.82, 6.2),
      p(b, r * 0.99, 6.4),
      p(a, r * 0.99, 6.4),
    );
    arcWall("环带幕墙", 0x738082, r * 0.96, 6.3, 11);
    d.rod(
      "幕墙竖梃",
      0xbfc4bb,
      p(a, r * 0.967, 6.3),
      p(a, r * 0.967, 11),
      0.115,
    );
    arcWall("屋盖封边", 0x999f9d, r * 1.02, 10.7, 11.6);
    for (const [r1, r2, y1, y2] of [
      [1.02, 0.8, 11.6, 14.6],
      [0.8, 0.46, 14.6, 16.8],
      [0.46, 0.03, 16.8, 17.6],
      [0.03, 0, 17.6, 17.6],
    ]) {
      d.quad(
        "银灰色径向屋面",
        0xd9dbd6,
        p(a, r * r1, y1),
        p(b, r * r1, y1),
        p(b, r * r2, y2),
        p(a, r * r2, y2),
      );
    }
  }
  // Raised central ridge, with two shallow curved edges visible on the official roof.
  for (const sign of [-1, 1])
    for (let i = 0; i < 28; i++) {
      const P = (t) => [
        cx + (t - 0.5) * r * 1.49,
        17.0 + 1.2 * Math.sin(t * Math.PI),
        cz + sign * r * 0.27 * Math.sin(t * Math.PI),
      ];
      d.rod("屋盖中央弧脊", 0x969d9a, P(i / 28), P((i + 1) / 28), 0.17);
    }
  // Four canted open-web towers sit outside the eaves, with cables fanning inwards.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (i / 2 + 0.23),
      A = p(a, r * 1.17, 0.46),
      B = p(a, r * 1.33, 35);
    const tangent = [-Math.sin(a), Math.cos(a)],
      leg = (t, side) => [
        A[0] + (B[0] - A[0]) * t + tangent[0] * side * (1.25 - 0.85 * t),
        A[1] + (B[1] - A[1]) * t,
        A[2] + (B[2] - A[2]) * t + tangent[1] * side * (1.25 - 0.85 * t),
      ];
    d.box("倾斜桁架钢柱锚墩",0xaba89b,A[0]-1.34,A[0]+1.34,.44,.99,A[2]-1.35,A[2]+1.35);
    for (const s of [-1, 1])
      d.rod("四组斜桁柱", 0xb9b8ab, leg(0, s), leg(1, s), 0.31);
    for (let j = 0; j < 9; j++)
      d.rod(
        "桁柱腹杆",
        0x8b9896,
        leg(j / 9, j % 2 ? 1 : -1),
        leg((j + 1) / 9, j % 2 ? -1 : 1),
        0.15,
      );
    for (const delta of [-0.63, -0.32, 0, 0.32, 0.63])
      d.rod("放射悬索", 0x8c9694, B, p(a + delta, r * 0.73, 15.25), 0.105);
  }
}
function vaulted(d, w, l, warm) {
  const n = warm ? 8 : 9,
    h = warm ? 8.5 : 6.8;
  wing(d, 0, 0, w, l, h, 1, warm ? 0x8e9694 : 0xc2b8a7);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < 14; i++) {
      const point = (u, v) => [
        w * u,
        h +
          0.35 +
          (warm ? 2.9 : 1.6) * Math.sin(v * Math.PI) +
          1.15 * Math.sin(u * Math.PI),
        (l * (j + v)) / n,
      ];
      if(i===0 || i===13) {
        const u=i===0?0:1;
        for(const v of [0,.5]) {
          const a=point(u,v), b=point(u,v+.5);
          d.quad(warm?"采光拱顶端封板":"折拱山墙封边",warm?0x8aa8ab:0xb2b2a5,a,b,[b[0],h-.03,b[2]],[a[0],h-.03,a[2]]);
          d.rod("端墙外缘拱肋",0xafb8ae,a,b,.13,5);
        }
        d.rod("桁架斜腹杆",0x858f89,[u*w,h,(j+.02)*l/n],point(u,.5),.11,5);
      }
      d.quad(
        "连续拱顶",
        warm ? (i % 6 === 0 ? 0x88aeb9 : 0xafd1d5) : 0xdedcd0,
        point(i / 14, 0),
        point((i + 1) / 14, 0),
        point((i + 1) / 14, 0.5),
        point(i / 14, 0.5),
      );
      d.quad(
        "连续拱顶",
        warm ? 0x9ec2cb : 0xcac8be,
        point(i / 14, 0.5),
        point((i + 1) / 14, 0.5),
        point((i + 1) / 14, 1),
        point(i / 14, 1),
      );
    }
}
function clock(d, w, l) {
  const size = Math.min(w, l),
    cx = w / 2,
    cz = l / 2,
    h = 37,
    S = size * 0.54;
  d.box(
    "钟楼基座",
    stone,
    cx - S - 0.25,
    cx + S + 0.25,
    0.3,
    1.05,
    cz - S - 0.25,
    cz + S + 0.25,
  );
  d.box("砖色塔身", 0xad795b, cx - S, cx + S, 1.05, h, cz - S, cz + S);
  d.box(
    "钟室压檐",
    0xdacbad,
    cx - S - 0.18,
    cx + S + 0.18,
    h,
    h + 0.4,
    cz - S - 0.18,
    cz + S + 0.18,
  );
  const band = h - 1.9,
    rad = Math.min(S * 0.77, 1.55);
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2,
      nx = Math.sin(a),
      nz = Math.cos(a);
    const pt = (u, v, out = 0.07) => [
      cx + nx * (S + out) + nz * u,
      band + v,
      cz + nz * (S + out) - nx * u,
    ];
    for (let i = 0; i < 48; i++) {
      const angle = (i * Math.PI) / 24,
        b = ((i + 1) * Math.PI) / 24;
      d.quad(
        "四面钟盘",
        0xf4ecd6,
        pt(0, 0),
        pt(rad * Math.sin(angle), rad * Math.cos(angle)),
        pt(rad * Math.sin(b), rad * Math.cos(b)),
        pt(0, 0),
      );
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      d.rod(
        "钟面刻度",
        0x614f40,
        pt(rad * 0.75 * Math.sin(a), rad * 0.75 * Math.cos(a), 0.1),
        pt(rad * 0.93 * Math.sin(a), rad * 0.93 * Math.cos(a), 0.1),
        0.04,
      );
    }
    d.rod(
      "时针",
      0x493f35,
      pt(0, 0, 0.15),
      pt(-rad * 0.46, rad * 0.28, 0.15),
      0.068,
    );
    d.rod(
      "分针",
      0x493f35,
      pt(0, 0, 0.16),
      pt(rad * 0.62, rad * 0.39, 0.16),
      0.05,
    );
  }
  d.box(
    "浅色平顶塔冠",
    0xd8c5a1,
    cx - S - 0.12,
    cx + S + 0.12,
    h + 0.4,
    h + 0.68,
    cz - S - 0.12,
    cz + S + 0.12,
  );
  d.box(
    "塔身下部门扇",
    0x5d5140,
    cx - 0.6,
    cx + 0.6,
    0.45,
    2.9,
    cz - S - 0.06,
    cz - S,
  );
  for (const y of [5.1, 9.2, 13.3, 17.4])
    d.box(
      "塔身水平砖带",
      0xb58e6d,
      cx - S - 0.05,
      cx + S + 0.05,
      y,
      y + 0.11,
      cz - S - 0.05,
      cz + S + 0.05,
    );
}
export function buildVenue(f, parent, context, toWorld) {
  if (f.id === "1159") { buildGuantong(f, parent, context); return true; }
  if (buildTracedBuilding(f, parent, context, toWorld)) return true;
  if (f.id === "825") {
    buildAnzhongBuilding(f, parent, context);
    return true;
  }
  if (f.id === "727") {
    buildEntranceBuilding(f, parent, context);
    return true;
  }
  if (f.id === "1150") {
    buildYuhuDining(f, parent, context, toWorld);
    parent.userData.referencePhoto = "https://image.thepaper.cn/www/image/40/853/619.jpg";
    return true;
  }
  if (f.id === "1219") {
    buildYaokun(f, parent, context, toWorld);
    parent.userData.referencePhoto = "https://map.zju.edu.cn/upload/entity/thumb/X38n_b%281%29.jpg";
    return true;
  }
  const standRing = f.id === "742" && f.groundFootprint?.[0];
  const ref = sites[f.id];
  if (!ref && !standRing) return false;
  const [crop, A, B, C] = ref || [];
  const raw = ([x, y]) => [crop[0] + x * crop[2], crop[1] - y * crop[2]];
  const [a, b, c] = standRing
    ? [standRing[0], standRing[1], standRing[3]]
    : [A, B, C].map(raw);
  const frame = measuredFrame(toWorld, a, b, c),
    w = toWorld(a).distanceTo(toWorld(b)),
    l = toWorld(a).distanceTo(toWorld(c));
  const arenaMid = f.id === "712" ? toWorld(raw([201, 225])) : null;
  const shift = arenaMid ? arenaMid.sub(frame(w / 2, 0, l / 2)) : null;
  const drawFrame = shift ? (x, y, z) => frame(x, y, z).add(shift) : frame;
  const d = new MeshDraft(drawFrame);
  switch (f.id) {
    case "742":
      context.entranceViews.set(f.id, {
        center: frame(w / 2, 1.8, l / 2),
        look: new T.Vector3(0.22, 1.45, 0.92).normalize(),
        width: 278, minHeight: 183, distance: 850,
      });
      for (let side = 0; side < 2; side++)
        for (let j = 0; j < 7; j++) {
          const lo = side === 0 ? (w * j) / 14 : w * (1 - (j + 1) / 14);
          d.box(
            "双向阶梯坐席",
            j % 2 ? 0xc2bab0 : 0xd2cac0,
            lo,
            lo + w / 14,
            0.35,
            0.73 + j * 0.4,
            0,
            l,
          );
        }
      for (const Z of [0.38, 0.61])
        for (const X of [0.18, 0.82])
          d.rod(
            "看台棚柱",
            0x8d928a,
            [w * X, 2, Z * l],
            [w * X, 7.1, Z * l],
            0.23,
          );
      d.quad(
        "轻型看台遮棚",
        0xdedfd8,
        [-1, 7.7, l * 0.34],
        [w + 1, 7.7, l * 0.34],
        [w + 1, 7.3, l * 0.65],
        [-1, 7.3, l * 0.65],
      );
      break;
    case "712":
      arena(d, w, l);
      break;
    case "717":
    case "70000068":
      vaulted(d, w, l, f.id === "70000068");
      break;
    case "1221":
    case "70000063":
      historic(d, w, l, f.id === "70000063");
      break;
    case "861":
      clock(d, w, l);
      break;
    case "826":
      trialHall(d, w, l);
      break;
  }
  const front = frame(0, 0, 0).sub(frame(0, 0, 1)),
    right = frame(1, 0, 0).sub(frame(0, 0, 0));
  const view = {
    1221: [0.5, 0.27, 6.4, 0.4, 0.32, 1.3, 1.03],
    70000063: [0.52, 0.27, 3.8, 0.39, 0.36, 1.28, 0.96],
    861: [0.51, 0.55, 19, 0.63, 0.34, 2.5, 6],
    712: [0.5, 0.48, 10, 0.46, 0.52, 1.5, 1.42],
    826: [0.85, 0.52, 6, 2.1, 1.4, 3.9, 28],
  }[f.id];
  if (view) {
    const [X, Z, Y, side, tilt, width, dist] = view;
    const look = front.addScaledVector(right, side);
    look.y = tilt;
    look.normalize();
    context.entranceViews.set(f.id, {
      center: drawFrame(X * w, Y, Z * l),
      look,
      width: Math.max(w * width, f.id === "861" ? 22 : 25),
      distance: Math.max(20, w * dist),
      minHeight:
        f.id === "861"
          ? 52
          : f.id === "1221"
            ? 52
            : Math.max(27, w * width * 0.55),
    });
  }
  d.finish(parent, context, f);
  parent.userData.heightBasis = "official_map_and_facade_reference";
  parent.userData.reference =
    f.photo || f.source || venueReports[f.id] || "https://map.zju.edu.cn/index";
  return true;
}

const westPlans = {
  1177: "south-east",
  1248: "south-west",
};
export const westNote = (f) =>
  northHallNote(f) || chengjunNote(f) || (westPlans[f.id] ? "红砖教学楼、浅石基座、围院楼翼及入口门廊按校图与同组校方照片示意。" : "");
export function buildWest(f, parent, context, toWorld) {
  if (buildNorthHall(f, parent, context, toWorld) || buildChengjun(f, parent, context, toWorld)) return true;
  const layout = westPlans[f.id];
  if (!layout) return false;
  const angle = 0.07;
  const frame0 = measuredFrame(toWorld, [0, 0], [1, -angle], [angle, 1]);
  const O = frame0(0, 0, 0),
    U = frame0(1, 0, 0).sub(O),
    V = frame0(0, 0, 1).sub(O);
  const points = f.polys.flat(2).map((toWorldPoint) => toWorld(toWorldPoint));
  const xs = points.map((p) => p.dot(U)),
    zs = points.map((p) => p.dot(V));
  const x = Math.min(...xs),
    z = Math.min(...zs),
    w = Math.max(...xs) - x,
    depth = Math.max(...zs) - z;
  const h = f.floors ? f.floors * 3.2 : 14.4;
  // The official illustration includes the vertical face in its hotspot envelope.
  const l = Math.max(depth * 0.69, depth - h * 0.62),
    levels = f.floors || 4;
  const frame = (u, y, v) => frame0(x + u, y, z + v),
    d = new MeshDraft(frame);
  function bar(X, Z, W, L, H = h) {
    const a = X * w,
      b = Z * l,
      c = W * w,
      e = L * l,
      rows = Math.max(1, Math.round((levels * H) / h));
    wing(d, a, b, c, e, H, rows);
    const cap = 0x948b77;
    const r = Math.min(2.1, c * 0.09, e * 0.14);
    d.quad(
      "斜屋面",
      cap,
      [a - 0.35, H, b - 0.35],
      [a + c + 0.35, H, b - 0.35],
      [a + c - r, H + r, b + r],
      [a + r, H + r, b + r],
    );
    d.quad(
      "斜屋面",
      cap,
      [a + c + 0.35, H, b - 0.35],
      [a + c + 0.35, H, b + e + 0.35],
      [a + c - r, H + r, b + e - r],
      [a + c - r, H + r, b + r],
    );
    d.quad(
      "斜屋面",
      cap,
      [a + c + 0.35, H, b + e + 0.35],
      [a - 0.35, H, b + e + 0.35],
      [a + r, H + r, b + e - r],
      [a + c - r, H + r, b + e - r],
    );
    d.quad(
      "斜屋面",
      cap,
      [a - 0.35, H, b + e + 0.35],
      [a - 0.35, H, b - 0.35],
      [a + r, H + r, b + r],
      [a + r, H + r, b + e - r],
    );
    d.box(
      "屋顶采光井",
      0xbec4bf,
      a + r,
      a + c - r,
      H + r - 0.06,
      H + r,
      b + r,
      b + e - r,
    );
  }
  function entry(X, Z) {
    const span = Math.min(w * 0.26, 10),
      cx = w * X,
      zz = l * Z;
    terrace(d, cx - span / 2, zz - 3.3, span, 3, 4);
    for (const s of [-1, 1])
      d.box(
        "门廊石柱",
        stone,
        cx + s * span * 0.44 - 0.28,
        cx + s * span * 0.44 + 0.28,
        0.5,
        4.9,
        zz - 2.8,
        zz - 2.23,
      );
    d.box(
      "门厅雨棚",
      stone,
      cx - span * 0.53,
      cx + span * 0.53,
      4.86,
      5.33,
      zz - 3.2,
      zz + 0.05,
    );
  }
  const left = layout.endsWith("west"),
    south = layout.startsWith("south");
  bar(0, 0, 1, 0.2);
  bar(0, 0.78, 1, 0.22);
  bar(left ? 0 : 0.81, 0.2, 0.19, 0.58, h * 0.79);
  if (south) bar(left ? 0.84 : 0, 0.31, 0.16, 0.39, h * 0.58);
  d.flat(
    "校内庭院",
    0xbec2a4,
    [
      [w * 0.2, l * 0.23],
      [w * 0.78, l * 0.23],
      [w * 0.78, l * 0.75],
      [w * 0.2, l * 0.75],
    ],
    0.42,
  );
  entry(0.5, 0);
  plantWestCourt(context, f, frame, w, l);
  d.finish(parent, context, f);
  parent.userData.heightBasis = "campus_map_and_courtyard_photographs";
  return true;
}
