// The IMAP crop is a 240-unit square around the main hotspot, with 6% margin.
// The vertical displacement is traced on the illustration, separately from the model height.
import * as T from "three";

import eastSurvey from "./district-east-survey.json";
const { footprintTraces, agriculturalWings } = eastSurvey;

const families = {
  lantian: ["蓝田廊式寝室", [930, 931], 0xb2a99a, 0x647271],
  danyang: [
    "丹阳砖楼突出窗台",
    [720, 761, 762, 764, 765, 920],
    0xa88b7e,
    0x626d69,
  ],
  qingxi: ["青溪外廊拱口", [731, 736, 746, 749], 0xbca790, 0x53615e],
  cuibai: ["翠柏外廊弧券和隔扇", [719, 735, 750, 919], 0xbda895, 0x626c65],
  baisha: ["白沙砖色分段窗柱", [832, 833, 916, 918], 0xa6765c, 0x677375],
  apartment: ["公寓阳台与端部实墙", [721, 741], 0xc2ac9d, 0x5c6866],
  lab: ["农生环水平实验窗廊", [821, 912, 913], 0xb3ada2, 0x596a69],
  eastclass: ["东教浅色框架和内院窗廊", [939, 890, 893], 0xc2bdaf, 0x536360],
  dining: ["食堂高窗金属格架", [711], 0xd5d0c5, 0x6a8382],
  activity: ["综合楼入口外挑玻璃廊", [841], 0xae8b73, 0x789494],
  meng: ["蒙民伟楼内庭廊柱", [824], 0xb9ad99, 0x606e68],
  tower: ["研究院横窗与端部深色窗墙", [894], 0xbdb1a4, 0x526366],
  clinic: ["校医院砖柱与诊疗廊檐", [729, 915], 0xad816d, 0x60777b],
  rooflight: ["树荫下的采光顶基座", [808], 0xb6b6a8, 0x6d8e92],
  nursery: ["苗圃房高窗与深檐", [867], 0x858984, 0x536666],
  guard: ["门卫房转角值班窗", [963], 0xb1a491, 0x687e80],
};
const designs = new Map();
for (const [kind, [label, ids, wall, glass]] of Object.entries(families))
  for (const id of ids) designs.set(String(id), { kind, label, wall, glass });
export const eastDesign = (f) => designs.get(f.id);

export function eastTracedWings(f) {
  if (agriculturalWings[f.id])
    return agriculturalWings[f.id].map(([name, levels, points]) => {
      const ring = points.map(([u, v]) => [350 + 0.39 * u, -385 - 0.39 * v]);
      return {
        name,
        levels,
        parts: [[ring.concat([ring[0]])]],
        raised: name === "生工西侧跨路廊",
      };
    });
  if (!footprintTraces[f.id]) return null;
  // Some compound hotspots contain tiny, disconnected lettering fragments.
  const extent = (ring) => {
    const x = ring.map((p) => p[0]),
      y = ring.map((p) => p[1]);
    return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
  };
  const area = ([x, y, X, Y]) => (X - x) * (Y - y);
  const [x, y, X, Y] = f.polys
    .map((r) => extent(r[0]))
    .sort((a, b) => area(b) - area(a))[0];
  const unit = (Math.max(X - x, Y - y) * 1.12) / 240;
  return footprintTraces[f.id].map(([name, levels, drop, outline]) => {
    const ring = outline.map(([u, v]) => [
      (x + X) / 2 + (u - 120) * unit,
      (y + Y) / 2 - (v + drop - 120) * unit,
    ]);
    return { name, levels, parts: [[ring.concat([ring[0]])]] };
  });
}

// Complete the front, underside, ends and return of a rectangular architectural member.
function extrusion(d, pt, name, color, l, r, b, t, near, far) {
  if (r <= l || t <= b) return;
  const p = (u, y, v) => pt(u, y, v);
  d.quad(name, color, p(l, b, far), p(r, b, far), p(r, t, far), p(l, t, far));
  d.quad(name, color, p(l, t, near), p(l, t, far), p(r, t, far), p(r, t, near));
  const side = new T.Color(color).multiplyScalar(0.8).getHex();
  d.quad(name, side, p(l, b, near), p(r, b, near), p(r, b, far), p(l, b, far));
  d.quad(name, side, p(l, b, near), p(l, b, far), p(l, t, far), p(l, t, near));
  d.quad(name, side, p(r, b, near), p(r, b, far), p(r, t, far), p(r, t, near));
}
const balcony = new Set(["lantian", "qingxi", "cuibai", "apartment"]);
// A housing bar has two distinct axes in the group photographs: a deep,
// repeated balcony elevation and a much quieter stair-end wall. Pick one
// exposed end per wing from its actual outline, preserving the mapped door.
export function dormStairEnd(design,edges,portal) {
  if(!["qingxi","cuibai","lantian"].includes(design?.kind))return -1;
  const outer=edges.filter(e=>e.outer),long=outer.reduce((a,b)=>a.a.distanceTo(a.b)>b.a.distanceTo(b.b)?a:b);
  const axis=long.b.clone().sub(long.a).normalize();let best=-1,score=0;
  for(const [i,e] of edges.entries()){
    if(!e.outer || i===portal || e.measure)continue;
    const len=e.b.distanceTo(e.a),orth=1-Math.abs(e.b.clone().sub(e.a).normalize().dot(axis));
    if(len<7 || len>34 || orth<.70)continue;
    const s=orth*(1+Math.min(1,len/18));
    if(s>score){best=i;score=s;}
  }
  return best;
}
export function dormEndWall(d,design,w,top,rows) {
  const blue=design.kind==="lantian", clay=blue?0xada99c:0xb79b88;
  const from=w*.63,to=Math.min(w-.68,from+Math.min(3.35,w*.21)),step=(top-.36)/rows;
  d.box("宿舍封闭山墙",clay,0,from,.36,top,.02,.34);
  d.box("梯间侧砖墙",clay,to,w,.36,top,.02,.34);
  d.box("错层梯窗",0x5b7276,from,to,.36,top,.41,.56);
  for(let i=0;i<rows;i++){
    const y=.36+i*step;
    d.box("梯间楼板与浅色窗眉",0xccc2ac,from,to,y+.2,y+step*.47,.06,.51);
    d.box("半层细窗竖框",0xabaea2,(from+to)/2-.055,(from+to)/2+.055,y+.38,y+step,.33,.43);
  }
  d.box("山墙浅色压檐",0xd6ccb8,-.30,w+.30,top-.74,top-.34,-.43,.43);
  // A higher stair return breaks the eave, as seen beside the open galleries.
  const h=blue?1.6:2.1;
  d.box("砖砌出屋面梯间",clay,Math.max(0,from-1.6),Math.min(w,to+.65),top-.03,top+h,.06,2.65);
  d.box("梯间檐口",0xc8b8a6,Math.max(-.18,from-1.75),Math.min(w+.14,to+.81),top+h,top+h+.16,-.06,2.81);
}
export function eastInset(design, isDoor, outer, len) {
  if (!design) return isDoor ? 0.88 : 0.17;
  if (isDoor) return Math.min(1.12, len * 0.14);
  if (balcony.has(design.kind) && len >= 11 && outer) return 0.68;
  return Math.min(
    design.kind === "eastclass" || design.kind === "lab" ? 0.5 : 0.32,
    len * 0.08,
  );
}
export function eastBay(d, design, cell) {
  if (!design) return;
  const {
    pt,
    a,
    b,
    left,
    right,
    base,
    ceiling,
    row,
    isDoor,
    length,
    outer,
    inset,
  } = cell;
  if (b - a < 0.52 || length < 2.8) return;
  const { kind, label } = design,
    shade = design.wall;
  const sill = base + 0.98,
    W = b - a,
    h = ceiling - base,
    mid = (a + b) / 2;
  const block = (n, c, l, r, y, Y, depth, v = 0) =>
    extrusion(d, pt, n, c, l, r, y, Y, v, depth);
  if (isDoor) {
    block(
      label + "门楣",
      shade,
      a - 0.1,
      b + 0.1,
      ceiling - 0.39,
      ceiling - 0.2,
      0.29,
    );
    block(
      "内退门侧金属套",
      0x7a827c,
      a,
      a + 0.09,
      base + 0.08,
      ceiling - 0.41,
      -inset + 0.08,
      -inset,
    );
    return;
  }
  if (balcony.has(kind) && length >= 11 && outer && row >= 1) {
    const depth = kind==="apartment" ? .76 : kind==="lantian" ? 1.25 : 1.46;
    if(kind!=="apartment") {
      // Structure on the outer balcony line, separate from the recessed
      // masonry/door plane. The connected pale edge reads from a moving bicycle.
      const face=d.local((x,y,z)=>pt(x,y,z));
      face.box("叠层外廊前柱",0xcbc3af,left+.06,left+.34,base-.11,ceiling+.02,depth-.31,depth);
      face.box("外廊通长挑檐",0xd3cab8,left,right,ceiling-.19,ceiling+.04,depth-.34,depth+.15);
    }
    block(
      label + "楼板",
      0xbcb5a7,
      left + 0.04,
      right - 0.04,
      base - 0.11,
      base + 0.12,
      depth,
      -inset,
    );
    block(
      label + "隔墙",
      shade,
      left + 0.04,
      left + 0.23,
      base + 0.11,
      ceiling - 0.08,
      depth,
    );
    // Leave the space between the rail and slab genuinely open.
    block(
      label + "栏顶",
      0x96988d,
      a,
      b,
      base + 0.94,
      base + 1.04,
      depth,
      depth - 0.12,
    );
    for (const u of [a + 0.06, mid, b - 0.06])
      block(
        label + "栏柱",
        0x9c9b8e,
        u - 0.035,
        u + 0.035,
        base + 0.11,
        base + 0.96,
        depth - 0.02,
        depth - 0.09,
      );
    if (kind === "qingxi" || kind === "cuibai") {
      const rise = kind === "qingxi" ? 0.55 : 0.33,
        half = W / 2;
      const P = (i, v, upper = false) =>
        pt(
          a + (i * W) / 8,
          ceiling -
            (upper ? 0.03 : 0.32) -
            rise *
              (1 -
                Math.sqrt(
                  Math.max(0, 1 - ((a + (i * W) / 8 - mid) / half) ** 2),
                )),
          v,
        );
      for (let i = 0; i < 8; i++) {
        d.quad(
          "走廊浅券面",
          0xbab3a4,
          P(i, depth, true),
          P(i + 1, depth, true),
          P(i + 1, depth),
          P(i, depth),
        );
        d.quad(
          "走廊券腹",
          0x928f82,
          P(i, depth),
          P(i + 1, depth),
          P(i + 1, 0.05),
          P(i, 0.05),
        );
      }
    }
    return;
  }
  if (kind === "danyang") {
    block(label, 0xc6baad, a - 0.16, b + 0.16, sill - 0.23, sill - 0.05, 0.46);
    block(
      "成组窄窗侧壁",
      shade,
      a - 0.16,
      a + 0.015,
      base + 0.38,
      ceiling - 0.3,
      0.24,
    );
  } else if (kind === "baisha" || kind === "tower" || kind === "apartment") {
    block(
      label,
      kind === "baisha" ? 0x935f4d : shade,
      left + 0.05,
      left + 0.37,
      base,
      ceiling,
      0.37,
    );
    block(
      "条窗上下横梁",
      0xcfc3ab,
      a - 0.08,
      b + 0.08,
      ceiling - 0.52,
      ceiling - 0.29,
      0.31,
    );
  } else if (
    kind === "lab" ||
    kind === "eastclass" ||
    kind === "meng" ||
    kind === "clinic"
  ) {
    const depth = outer ? 0.53 : 0.83;
    block(
      label + "挑梁",
      shade,
      left,
      right,
      ceiling - 0.52,
      ceiling - 0.27,
      depth,
    );
    block(
      label + "柱",
      kind === "clinic" ? 0x916855 : 0xc8c3b2,
      left + 0.03,
      left + 0.3,
      base,
      ceiling,
      depth - 0.05,
    );
    if (kind === "lab")
      block(
        "高位可开启气窗横框",
        0x839492,
        a,
        b,
        ceiling - h * 0.33,
        ceiling - h * 0.33 + 0.08,
        -inset + 0.085,
        -inset,
      );
  } else if (kind === "dining" || kind === "activity") {
    block(
      label + "侧梃",
      0x819797,
      mid - 0.065,
      mid + 0.065,
      base + 0.78,
      ceiling - 0.5,
      0.22,
    );
    block(
      label + "挑檐",
      0xc0c8c3,
      left,
      right,
      ceiling - 0.28,
      ceiling - 0.08,
      kind === "activity" ? 0.75 : 0.6,
    );
  } else if (kind === "nursery" || kind === "guard" || kind === "rooflight") {
    block(
      label + "平檐",
      0xaca99a,
      left,
      right,
      ceiling - 0.22,
      ceiling - 0.06,
      Math.min(0.38, length * 0.035),
    );
    block(
      label + "窗档",
      0x81908b,
      mid - 0.045,
      mid + 0.045,
      base + 0.8,
      ceiling - 0.55,
      0.075,
    );
  }
}
const descriptions = {
  711: "北侧餐窗后是两排连体桌椅，门前留出过道；南侧玻璃雨篷沿广场展开，西段柱廊通到后退的门厅。座位布置与进深为示意。",
  1320: "六角亭的檐下补入椽架和雀替，亭柱之间仍可通视。",
  935: "月牙形采光顶在弧形天窗、锯齿屋面和内庭的转折处可见分层的支承构架。",
  936: "椭圆报告厅的外圈檐下以环梁连接斜柱，柱脚落在临水平台上。",
  830: "门前玻璃顶下由横向下弦、端撑和通高框架形成开放柱廊。",
  839: "圆塔的环形塔冠有外侧檐带、内圈翻边和下部径向支承。",
  937: "六层院楼的窗带下可见连贯的窗台、外廊结构分缝与通向长廊的入口。",
  836: "东二的三层低翼沿庭院设挑檐和成跨窗台，端部接入波浪长廊。",
  712: "比赛馆保留四组悬索，环廊门厅、檐底支承和锚座有独立进深。",
  717: "风雨操场的拱顶分跨收边，山墙端能看到折拱腹面与边梃。",
  70000068: "热身馆蓝灰采光屋盖的端面有封板，浅拱顶与侧面桁架逐跨相接。",
  727: "泳馆沿弧形幕墙的挑檐有厚度，檐底回收到双弧门厅。",
};
export function refineEast(f) {
  if (f.id==="939") return "白色框架分隔临街教室、架空步廊和楼梯转台，廊下铺地折入两处庭院；屋顶保留开敞格梁。开间与门洞深度参考校图和教学组团照片估算。";
  if (descriptions[f.id]) return descriptions[f.id];
  const design = eastDesign(f);
  if (!design) return null;
  const wings = eastTracedWings(f);
  return (
    (wings ? "校图分体重描" + wings.map((w) => w.name).join("、") + "。" : "") +
    design.label +
    "按开间建模。挑出和内退尺寸为估值。"
  );
}
