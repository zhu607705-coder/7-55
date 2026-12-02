// Ground contacts are in the atlas' oblique map coordinates. For the dorms
// and Nanhua houses use the registered north-up survey in preference to their
// displaced IMAP hotspots. Wall depths, metal sections and heights are illustrative.
import * as T from "three";
import { MeshDraft, measuredFrame } from "./mesh-draft.js";
import { fromSurvey, surveySites } from "./survey.js";
import traces from "./details/zijingang-campus-traces.json";
import teaching from "./details/west-teaching.json";
import surfaces from "./details/surfaces.json";
import roofs from "./details/roof-survey.json";
import fronts from "./district-mideast-fronts.json";
import newWings from "./district-mideast-wings.json";

const identity = (x, y, z) => new T.Vector3(x, y, z);
const up = new T.Vector3(0, 1, 0);

// Share a material batch and use a separate set of axes for each wing.
function axes(draft, frame) {
  const tool = new MeshDraft(frame);
  tool.batches = draft.batches;
  return tool;
}
function edgeTool(draft, a, b, sign) {
  const u = b.clone().sub(a).normalize();
  const normal = up.clone().cross(u).multiplyScalar(-sign);
  return axes(draft, (x, y, z) =>
    a.clone().addScaledVector(u, x).addScaledVector(normal, z).setY(y),
  );
}
function cap(d, name, color, ring, y) {
  d.flat(
    name,
    color,
    ring.map((p) => [p.x, p.z]),
    y,
  );
}

const finishes = {
  白框: [0xd5d1c4, 0x969b92, 0.34, 4.1],
  白阳台: [0xd1c6b2, 0x858782, 0.93, 3.8],
  砖分间: [0xb68d76, 0xe0c8b2, 0.27, 6.6],
  幕墙: [0x747f7e, 0x9fa8a1, 0.2, 2.65],
  弧玻璃: [0x65716e, 0x929b95, 0.16, 2.35],
  玻璃楼梯: [0x57656a, 0x74888a, 0.36, 2.65],
  竖遮阳: [0x5a6261, 0xa2aba2, 0.58, 2.8],
  横向窗: [0x959694, 0xb3b4a9, 0.42, 5.1],
  压缝: [0x625f64, 0x949596, 0.12, 8.3],
  小窗: [0xb4aea0, 0x8e8b82, 0.15, 4.6],
  素墙: [0x9a9488, 0xaca79b, 0.22, 7.4],
  高窗: [0x7f8784, 0xbcbdb4, 0.21, 3.9],
};

// The chosen sides are direct registrations against each individual base
// polygon. Keep the entire ground-storey portal and the approach clear.
function detailFront(draft, f, world) {
  const { style, edges } = fronts[f.id];
  const [frame, metal, depth, pitch] = finishes[style];
  const floors = f.floors || 3,
    h = floors * 3.2 + 0.36;
  for (const [v, w, sign] of edges) {
    const a = world(v),
      b = world(w),
      l = a.distanceTo(b);
    const d = edgeTool(draft, a, b, sign),
      bays = Math.max(1, Math.round(l / pitch));
    const step = l / bays;
    const beam = (name, color, x0, x1, y0, y1, z0, z1) =>
      d.box(name, color, x0, x1, y0, y1, z0, z1);
    if (style === "素墙") {
      beam("上部实体墙折檐", metal, 0, l, h - 0.61, h + 0.11, -0.12, 0.43);
      for (let j = 1; j < bays; j++)
        beam(
          "实体墙竖向拼缝",
          frame,
          j * step - 0.05,
          j * step + 0.05,
          3.12,
          h - 0.61,
          -0.02,
          0.09,
        );
      continue;
    }
    for (let r = 1; r <= floors; r++) {
      const y = 0.36 + r * 3.2;
      if (style === "白阳台" && r < floors) {
        beam("外挑阳台板", 0xaaa79d, 0, l, y - 0.21, y, -0.13, depth);
        beam("阳台实心下槛", frame, 0, l, y, y + 0.36, depth - 0.15, depth);
        beam(
          "分格栏顶扶手",
          metal,
          0,
          l,
          y + 0.87,
          y + 0.96,
          depth - 0.11,
          depth,
        );
      } else if (
        style === "玻璃楼梯" ||
        style === "弧玻璃" ||
        style === "幕墙"
      ) {
        beam("幕墙层间横梃", frame, 0, l, y - 0.25, y, -0.03, depth);
        if (r > 1)
          beam(
            "幕墙上亮横框",
            metal,
            0,
            l,
            y - 0.73,
            y - 0.65,
            -0.02,
            depth * 0.76,
          );
      } else if (style === "小窗" || style === "高窗") {
        for (let j = 0; j < bays; j++) {
          beam(
            "分窗压顶",
            metal,
            (j + 0.18) * step,
            (j + 0.81) * step,
            y - 0.43,
            y - 0.29,
            -0.03,
            depth,
          );
          if (r > 1)
            beam(
              "分窗下口",
              frame,
              (j + 0.18) * step,
              (j + 0.81) * step,
              y - 2.18,
              y - 2.05,
              -0.03,
              depth,
            );
        }
      } else if (style !== "砖分间" || r === floors) {
        beam(
          style === "横向窗" ? "窗带外挑层间板" : "墙带水平收边",
          frame,
          0,
          l,
          y - 0.22,
          y + 0.02,
          -0.12,
          depth,
        );
      }
    }
    for (let j = 0; j <= bays; j++) {
      const x = T.MathUtils.clamp(step * j, 0.11, l - 0.11);
      if (style === "白阳台") {
        for (let r = 1; r < floors; r++) {
          const y = 0.36 + r * 3.2;
          beam(
            "栏杆固定立柱",
            metal,
            x - 0.065,
            x + 0.065,
            y + 0.35,
            y + 0.94,
            depth - 0.13,
            depth + 0.02,
          );
        }
        beam(
          "顶层开间白框",
          frame,
          x - 0.1,
          x + 0.1,
          h - 3.15,
          h + 0.06,
          -0.04,
          depth,
        );
      } else if (
        ["白框", "幕墙", "弧玻璃", "玻璃楼梯", "竖遮阳", "砖分间"].includes(
          style,
        )
      )
        beam(
          style === "竖遮阳" ? "深挑金属遮阳片" : "分间立框",
          metal,
          x - 0.095,
          x + 0.095,
          3.18,
          h - 0.05,
          -0.08,
          depth,
        );
      else if (style === "压缝")
        for (let r = 1; r < floors; r++) {
          const u = Math.min(x + (r % 2) * step * 0.42, l - 0.1),
            y = 0.36 + r * 3.2;
          beam(
            "错缝饰面纵缝",
            frame,
            u - 0.075,
            u + 0.075,
            y + 0.04,
            y + 2.98,
            -0.01,
            0.09,
          );
        }
    }
  }
}

// Some hotspots enclose whole sites and courtyard voids. Recreate their wings and the actual void
// between them, including inset glazing, bonded returns and ground entrances.
const wingNotes = {
  1261: "剧场椭圆厅南侧的弧形餐厅按两道曲线独立成栋。临路立面有连续幕墙，端部安排入口。",
  1171: "动物中心矩形楼体留有真正贯通的内井，另一端设独立的梯间。主立面的板缝逐层错开。",
  831: "药学楼前部有向绿地敞开的凹口，另一侧环绕采光院，院墙与外侧的白色窗框分别建模。",
  828: "纳米楼临街横翼折回围住采光庭，蓝色分格的低顶落在内院中。面街一侧分列遮阳竖肋。",
  888: "东四教学楼的两组楼翼分立于通路两侧。西组围出两座小院，东组留下朝向中间通路的开口。",
  1223: "动物医院沿矩形屋面铺有绿色种植面，边缘压顶下方开小组窗。长条突出体靠屋面的一侧布置。",
  1318: "北侧一字库房和南侧凹字库房围出露天院地，各栋分别开窗、设门。",
  1319: "两座不同高度的实验楼分别落在低层基座上，塔顶各有长条凸台。",
  933: "两排宿舍沿西侧转折相连，树院一侧敞开。三处屋面突出体依校图布置。",
  709: "南北长翼在院的一侧连成凹形，另一侧向外敞开。上层房间和框架分别落在两排屋面上。",
  929: "两段临院宿舍分别随院地弯折，中间是一层连接体。屋顶的四个突出体分属两翼。",
  932: "两段宿舍沿蓝田树院呈折线排布，两处高翼之间是独立低楼。各翼的梯间顶盖分别定位。",
  1224: "变电站的封闭实体墙支承折坡屋面，屋面由两块不同坡度的金属面相交。",
  847: "乐厅前檐下留出独立柱廊和台阶，侧墙上的小组窗与厅身的大块实体墙分开。",
};
const dormRoofStations = {
  933: {
    drop: 43,
    cabins: [
      [116, 49],
      [176, 68],
      [65, 127],
    ],
  },
  709: {
    drop: 47,
    cabins: [
      [121, 33],
      [65, 116],
      [145, 139],
    ],
  },
  929: {
    drop: 32,
    cabins: [
      [35, 77],
      [80, 97],
      [151, 119],
      [202, 126],
    ],
  },
  932: {
    drop: 33,
    cabins: [
      [39, 80],
      [88, 85],
      [155, 106],
      [201, 129],
    ],
  },
};
// The top enclosures are separate from the occupied wings. Register the
// exact centres first and use the nearest long roof side for their axes.
function dormRoofCabins(draft, f, world) {
  const site = dormRoofStations[f.id],
    map = imapCrop(f, world);
  for (const pix of site.cabins) {
    const c = map(pix, site.drop + 3);
    let best = Infinity,
      u;
    for (const part of newWings[f.id]) {
      if (part.kind !== "dorm") continue;
      const ring = part.ring.map((p) => world(p));
      for (let j = 0; j < ring.length; j++) {
        const a = ring[j],
          b = ring[(j + 1) % ring.length],
          delta = b.clone().sub(a);
        if (delta.length() < 7) continue;
        const length = delta.length();
        delta.normalize();
        const dist = a
          .clone()
          .addScaledVector(
            delta,
            T.MathUtils.clamp(c.clone().sub(a).dot(delta), 0, length),
          )
          .distanceTo(c);
        if (dist < best) {
          u = delta;
          best = dist;
        }
      }
    }
    if (!u) continue;
    const v = new T.Vector3(u.z, 0, -u.x),
      d = axes(draft, (x, y, z) =>
        c.clone().addScaledVector(u, x).addScaledVector(v, z).setY(y),
      );
    const h = 19.2;
    d.box("高出屋面的寝室", 0xb2a18f, -2.35, 2.35, h, h + 1.36, -1.68, 1.68);
    for (const x of [-2.15, 0, 2.15])
      for (const z of [-1.48, 1.48])
        d.box(
          "顶层敞架立柱",
          0xd3c7ab,
          x - 0.085,
          x + 0.085,
          h + 1.36,
          h + 2.05,
          z - 0.085,
          z + 0.085,
        );
    for (const z of [-1.48, 1.48])
      d.box(
        "顶层敞架边梁",
        0xc6baa6,
        -2.3,
        2.3,
        h + 1.9,
        h + 2.08,
        z - 0.12,
        z + 0.12,
      );
    for (const x of [-2.15, 0, 2.15])
      d.box(
        "顶层敞架短梁",
        0xc6baa6,
        x - 0.09,
        x + 0.09,
        h + 1.9,
        h + 2.08,
        -1.6,
        1.6,
      );
  }
}

function utilityRoof(draft, ring, h) {
  // Seam joins the two planes at the same measured stations on the eaves.
  const [a, b, c, d] = ring,
    l = a.clone().lerp(d, 0.24),
    r = b.clone().lerp(c, 0.24);
  const pt = (p, y) => [p.x, y, p.z];
  draft.quad(
    "设备间后部折坡",
    0xaaa8b0,
    pt(a, h),
    pt(b, h),
    pt(r, h + 1.15),
    pt(l, h + 1.15),
  );
  draft.quad(
    "设备间主坡",
    0xc1bec5,
    pt(l, h + 1.15),
    pt(r, h + 1.15),
    pt(c, h),
    pt(d, h),
  );
  for (const [x, m, y] of [
    [a, l, d],
    [b, r, c],
  ])
    draft.triangle(
      "端墙封坡",
      0x9c99a0,
      x.clone().setY(h),
      m.clone().setY(h + 1.15),
      y.clone().setY(h),
    );
}
function hallPorch(d, l, h) {
  const width = l * 0.61,
    pier = (l - width) * 0.5,
    back = -2.2,
    side = 0.19;
  d.box("门廊两侧山墙", 0xaa9480, 0, pier, 0.26, h, -0.35, 0.07);
  d.box("门廊两侧山墙", 0xaa9480, l - pier, l, 0.26, h, -0.35, 0.07);
  d.box("门廊上方厅身", 0xae9884, pier, l - pier, h * 0.59, h, -0.35, 0.07);
  d.box(
    "凹廊后墙",
    0xa89e90,
    pier,
    l - pier,
    0.26,
    h * 0.59,
    back - 0.29,
    back,
  );
  const a = 0.42 * l,
    b = 0.62 * l;
  d.box("后退双门", 0x6d756d, a, b, 0.57, 3.83, back, back + 0.12);
  for (const x of [a, (a + b) / 2, b])
    d.box(
      "双门细框",
      0xb5b0a2,
      x - 0.055,
      x + 0.055,
      0.57,
      3.83,
      back + 0.12,
      back + 0.16,
    );
  for (const x of [pier + 0.24, l - pier - 0.24])
    d.box(
      "方形廊柱",
      0xb9a591,
      x - side,
      x + side,
      0.26,
      h * 0.59,
      -0.32,
      0.04,
    );
  for (let k = 0; k < 3; k++)
    d.box(
      "入口宽石阶",
      0xbeb8a8,
      pier + 0.32,
      l - pier - 0.32,
      0.04,
      0.14 + 0.16 * k,
      back,
      0.76 - 0.26 * k,
    );
}
function siteWings(draft, f, world) {
  for (const part of newWings[f.id]) {
    const ring = part.ring.map((p) => world(p)),
      h = part.top,
      base = part.bottom;
    const holes = (part.holes || []).map((loop) => loop.map((p) => world(p)));
    const store = part.kind === "store" || part.kind === "clinic",
      tower = part.kind === "tower";
    const dorm = part.kind === "dorm",
      utility = part.kind === "utility",
      hall = part.kind === "hall";
    const panel = part.kind === "panel",
      white = part.kind === "white",
      nano = part.kind === "nano";
    const wall =
      {
        dorm: 0xa99e93,
        tower: 0xbdc4c5,
        store: 0xc6c5c3,
        hall: 0xb39984,
        clinic: 0xc2c1be,
        restaurant: 0x8c8c89,
        panel: 0x8b878d,
        white: 0xd1cdcc,
        nano: 0xaaa797,
      }[part.kind] ?? 0xb3b7b6;
    const roofColor =
      {
        dorm: 0xad9890,
        tower: 0xe9eae9,
        store: 0xeeeae6,
        hall: 0xb8b3a4,
        clinic: 0x839664,
        restaurant: 0xd4d2ce,
        panel: 0xdddad1,
        white: 0xd9d8da,
        nano: 0xc5bfa9,
      }[part.kind] ?? 0x9aa38a;
    if (utility) utilityRoof(draft, ring, h);
    else {
      const loops = [ring, ...holes].map((loop) =>
        loop.map((p) => new T.Vector2(p.x, p.z)),
      );
      const vertices = [ring, ...holes].flat().map((p) => p.clone().setY(h));
      for (const [a, b, c] of T.ShapeUtils.triangulateShape(
        loops[0],
        loops.slice(1),
      ))
        draft.triangle(
          part.name + "屋面",
          roofColor,
          vertices[a],
          vertices[b],
          vertices[c],
        );
    }
    for (const [idx, loop] of [ring, ...holes].entries()) {
      const sign =
        Math.sign(
          T.ShapeUtils.area(loop.map((p) => new T.Vector2(p.x, -p.z))),
        ) * (idx === 0 ? 1 : -1);
      if (idx && nano) {
        const glazing = loop.map((p) => p.clone().setY(4.35));
        cap(draft, "内庭低层蓝色采光顶", 0x83bac4, glazing, 4.35);
        const [a, b, c, d] = glazing;
        for (let k = 0; k <= 5; k++) {
          const u = a.clone().lerp(b, k / 5),
            v = d.clone().lerp(c, k / 5);
          draft.rod(
            "采光顶框条",
            0xaab9b9,
            [u.x, 4.4, u.z],
            [v.x, 4.4, v.z],
            0.065,
            4,
          );
        }
      }
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i],
          b = loop[(i + 1) % loop.length],
          l = a.distanceTo(b);
        const d = edgeTool(draft, a, b, sign),
          bays = Math.max(1, Math.round(l / (store ? 4.8 : 3.4)));
        const dy = (h - base) / part.levels;
        const face = (name, col, x0, x1, lo, hi, z) =>
          d.quad(name, col, [x0, lo, z], [x1, lo, z], [x1, hi, z], [x0, hi, z]);
        // The utility and panel buildings have opaque wall fields. Their
        // service entry occupies a real recess on the end, above the original grade.
        if (idx === 0 && ((panel && i === 1) || (utility && i === 0))) {
          const left = l * 0.5 - 1.08,
            right = left + 2.16;
          face("门侧实墙", wall, 0, left, base, h, 0);
          face("门侧实墙", wall, right, l, base, h, 0);
          face("门上实墙", wall, left, right, base + 2.55, h, 0);
          face(
            "设备入口内退门扇",
            0x65696b,
            left,
            right,
            base,
            base + 2.55,
            -0.59,
          );
          for (const u of [left, right])
            d.quad(
              "设备门框侧返",
              0xa39f99,
              [u, base, 0],
              [u, base, -0.59],
              [u, base + 2.55, -0.59],
              [u, base + 2.55, 0],
            );
          d.quad(
            "设备门框上返",
            0xb5b1ab,
            [left, base + 2.55, 0],
            [right, base + 2.55, 0],
            [right, base + 2.55, -0.59],
            [left, base + 2.55, -0.59],
          );
          continue;
        }
        if (panel && idx === 0) {
          face("板材饰面实验楼外墙", wall, 0, l, base, h, 0);
          for (let r = 1; r <= part.levels; r++) {
            const y = base + (r - 1) * dy;
            d.box("暗色横缝", 0x625f64, 0, l, y + 0.06, y + 0.24, -0.02, 0.09);
            for (let u = (r % 2 ? 0.27 : 0.65) * 8; u < l - 0.2; u += 8)
              d.box(
                "错位竖缝",
                0x6a676b,
                u - 0.085,
                u + 0.085,
                y + 0.23,
                y + dy,
                -0.02,
                0.09,
              );
          }
          continue;
        }
        if (part.kind === "restaurant" && i !== part.door) {
          face("餐厅石色基脚", 0x99968e, 0, l, base, 0.65, 0);
          face(
            "弧面通高玻璃",
            i < 6 ? 0x62726f : 0x727e78,
            0,
            l,
            0.65,
            h - 0.31,
            -0.09,
          );
          d.box("幕墙层间拼缝", 0x555f5c, 0, l, 3.87, 4.06, -0.17, 0.025);
          d.box("弧面压檐", 0xa6a39e, 0, l, h - 0.37, h + 0.1, -0.19, 0.07);
          const count = Math.max(1, Math.round(l / 2.3));
          for (let k = 0; k < count; k++) {
            const x = (k * l) / count;
            d.box(
              "弧幕墙转角竖梃",
              0x67716f,
              x,
              x + 0.075,
              0.62,
              h - 0.29,
              -0.14,
              0.045,
            );
          }
          continue;
        }
        if (utility) {
          face("设备间实体墙", i % 2 ? 0x93939a : 0xa09fa4, 0, l, base, h, 0);
          continue;
        }
        if (hall && i === part.door) {
          hallPorch(d, l, h);
          continue;
        }
        if (hall && i !== 1) {
          face("乐厅实体侧墙", wall, 0, l, base, h, 0);
          continue;
        }
        for (let row = 0; row < part.levels; row++) {
          const y = base + row * dy;
          for (let j = 0; j < bays; j++) {
            const A = (j * l) / bays,
              B = ((j + 1) * l) / bays;
            const door =
              idx === 0 &&
              !row &&
              part.door === i &&
              j === Math.floor(bays / 2);
            const inset = door ? 0.65 : dorm ? 0.42 : 0.17,
              pad =
                (B - A) *
                (hall
                  ? 0.33
                  : store && !door
                    ? 0.31
                    : dorm
                      ? 0.14
                      : tower
                        ? 0.045
                        : 0.095);
            const x = A + pad,
              X = B - pad,
              lo =
                y +
                (door
                  ? 0.02
                  : hall
                    ? dy * 0.4
                    : store
                      ? dy * 0.32
                      : tower
                        ? dy * 0.08
                        : dy * 0.17),
              hi = y + dy * (hall ? 0.7 : store ? 0.77 : tower ? 0.93 : 0.84);
            face("窗间实墙", wall, A, x, y, y + dy, 0);
            face("窗间实墙", wall, X, B, y, y + dy, 0);
            face("窗裙墙", wall, x, X, y, lo, 0);
            face("窗上实墙", wall, x, X, hi, y + dy, 0);
            face(
              door ? "后退入口双扇" : "后退玻璃",
              door ? 0x45585d : tower ? 0x536169 : 0x73808a,
              x,
              X,
              lo,
              hi,
              -inset,
            );
            for (const u of [x, X])
              d.quad(
                "洞口侧返",
                [0xa6a7a3, 0x979995][+(u === X)],
                [u, lo, 0],
                [u, lo, -inset],
                [u, hi, -inset],
                [u, hi, 0],
              );
            for (const v of [lo, hi])
              d.quad(
                "窗洞水平收口",
                0xacaea8,
                [x, v, 0],
                [X, v, 0],
                [X, v, -inset],
                [x, v, -inset],
              );
            face(
              "细窗梃",
              0x99a3a3,
              (x + X) / 2 - 0.042,
              (x + X) / 2 + 0.042,
              lo,
              hi,
              -inset + 0.035,
            );
          }
          if (dorm && i !== 0 && l > 6 && row > 0) {
            d.box("临院挑板", 0xc6bbaa, 0, l, y - 0.19, y, -0.1, 0.61);
            d.box("阳台下栏", 0xb1a79c, 0, l, y, y + 0.4, 0.47, 0.61);
            d.box("阳台细扶手", 0x83857d, 0, l, y + 0.89, y + 0.97, 0.49, 0.61);
            for (let j = 0; j <= bays; j++) {
              const u = T.MathUtils.clamp((l * j) / bays, 0.075, l - 0.075);
              d.box(
                "阳台分隔栏柱",
                0x99978d,
                u - 0.055,
                u + 0.055,
                y + 0.36,
                y + 0.96,
                0.48,
                0.6,
              );
            }
          }
          if (white || nano) {
            if (nano && idx === 0 && i === 4)
              for (let k = 1; k < bays; k++) {
                const u = (l * k) / bays;
                d.box(
                  "临街竖向遮阳肋",
                  0x626b66,
                  u - 0.11,
                  u + 0.11,
                  y + 0.08,
                  y + dy,
                  -0.03,
                  0.49,
                );
              }
            d.box(
              "窗带边梁",
              white ? 0xc7c5c1 : 0xb7b3a3,
              0,
              l,
              y + dy - 0.18,
              y + dy,
              -0.08,
              0.19,
            );
          }
          if (tower)
            d.box(
              "绕塔层间腰带",
              0xd9d9d3,
              0,
              l,
              y + dy - 0.32,
              y + dy,
              -0.05,
              0.27,
            );
        }
        d.box("顶边金属压盖", 0xd6d5cf, 0, l, h - 0.04, h + 0.18, -0.2, 0.08);
      }
    }
    if (tower) {
      const [a, b, c] = ring,
        u = b.clone().sub(a),
        v = c.clone().sub(b);
      const fr = (x, y, z) =>
        a.clone().addScaledVector(u, x).addScaledVector(v, z).setY(y);
      const d = axes(draft, fr);
      d.box("塔顶长条凸台", 0xcdd0ce, 0.08, 0.91, h, h + 0.62, 0.43, 0.55);
    }
    if (panel || part.kind === "clinic") {
      const map = imapCrop(f, world);
      const points = panel
        ? [
            [183, 81],
            [204, 83],
            [197, 131],
            [174, 128],
          ]
        : [
            [112, 108],
            [180, 115],
            [178, 128],
            [110, 122],
          ];
      const raised = points.map((p) => map(p, panel ? 42 : 46));
      const top = h + (panel ? 2.5 : 1.8);
      cap(draft, "梯间独立屋盖", 0xdedcd4, raised, top);
      for (let j = 0; j < raised.length; j++) {
        const a = raised[j],
          b = raised[(j + 1) % raised.length];
        draft.quad(
          "梯间实体墙",
          j % 2 ? 0x9c9995 : 0xbab6ad,
          [a.x, h, a.z],
          [b.x, h, b.z],
          [b.x, top, b.z],
          [a.x, top, a.z],
        );
      }
    }
  }
}

function traceFrame(record, part, world) {
  const {
    type,
    origin: [left, top, step],
  } = traces.frames[record.frame];
  const map = ([u, v]) =>
    type === "illustration"
      ? world([left + step * u, top - step * v])
      : new T.Vector3(left + step * u, 0, -top + step * v);
  const [a, b, c] = part.axes;
  return {
    frame: measuredFrame(map, a, b, c),
    w: map(a).distanceTo(map(b)),
    l: map(a).distanceTo(map(c)),
  };
}

// Fronts differ even within one dorm compound: two buildings face the court
// with open galleries, while the street elevations have spaced masonry bays.
const dorms = {
  928: ["brick", 9],
  715: ["brick", 9],
  927: ["brick", 10],
  925: ["gallery", 12],
  926: ["gallery", 11],
  924: ["gallery", 11],
  921: ["gallery", 11],
};
function dormWing(d, w, l, h, levels, id) {
  const [type, count] = dorms[id],
    gallery = type === "gallery";
  // Continuous pitched aprons flank the existing raised, flat stair head.
  const apron = Math.min(3.5, l * 0.24),
    top = h + 1.25;
  for (const z of [0, l]) {
    const zIn = z === 0 ? apron : l - apron,
      eave = z === 0 ? -0.23 : l + 0.23;
    d.quad(
      "两侧斜瓦檐",
      0xa59182,
      [0, h + 0.42, eave],
      [w, h + 0.42, eave],
      [w, top, zIn],
      [0, top, zIn],
    );
    for (const x of [0, w])
      d.quad(
        "瓦檐端封板",
        0xb5a08a,
        [x, h + 0.15, eave],
        [x, h + 0.42, eave],
        [x, top, zIn],
        [x, h + 0.15, zIn],
      );
    d.box("屋脊水平收口", 0xc1b3a5, 0, w, top - 0.12, top, zIn, zIn + 0.1);
  }
  if(id==="927") return; // Its street wall and open gallery are built with their respective openings.
  if(gallery) {
    // A continuous outer frame in front of the dark door plane gives each
    // gallery a real sheltered depth, including the shadow under its slab.
    for(let j=0;j<=count;j++) {
      const x=Math.min(w-.29,Math.max(.06,j*w/count-.14));
      d.box("外廊贯通浅石柱",0xc7b8a5,x,x+.27,.34,h+.34,-1.78,-1.47);
    }
    d.box("顶层外廊檐板",0xd2c0a7,-.10,w+.10,h-.15,h+.25,-1.99,.09);
  }
  for (let row = 1; row < levels; row++) {
    const y = row * 3.2 + 0.26;
    if (gallery) {
      d.box("临院阳台挑板", 0xc5b7a8, 0.14, w - 0.14, y - 0.21, y, -1.88, -0.01);
      d.box("阳台砖色低栏", 0xaf8e7e, 0.14, w - 0.14, y, y + 0.40, -1.83, -1.69);
      d.rod(
        "阳台横扶手",
        0x737c77,
        [0.14, y + 0.92, -1.76],
        [w - 0.14, y + 0.92, -1.76],
        0.055,
        4,
      );
    }
    for (let j = 0; j < count; j++) {
      const a = (j * w) / count,
        b = ((j + 1) * w) / count;
      if (gallery)
        d.box(
          "阳台端隔板",
          0xb79d87,
          a + 0.05,
          a + 0.22,
          y,
          y + 1.14,
          -1.76,
          -0.03,
        );
      else {
        d.box(
          "砖墙浅窗沿",
          0xc9b7a3,
          a + 0.18 * (b - a),
          b - 0.18 * (b - a),
          y + 0.53,
          y + 0.69,
          -0.23,
          0.03,
        );
        if (j % 3 === 1)
          d.box(
            "开间竖向砖线",
            0xa6806b,
            a + 0.04,
            a + 0.21,
            y,
            y + 3.2,
            -0.16,
            0.03,
          );
      }
    }
  }
}

const traceNotes = {
  835: "海洋试验厅的大跨屋面在两侧外墙处收成折板檐沟，分跨沿原来的高窗延伸。",
  871: "南华园临水宅南侧以瓦披檐分隔楼上木窗和门廊，石台在山墙一端折向水面。北面开口位置待核。",
  858: "球场旁独立灰顶低房的墙脚、端窗压边和屋檐各随自己的楼脚收口。",
  834: "海洋与计算中心的临场长翼与三列短翼各有铜色水平遮阳带，低侧房另收檐。",
  803: "网球场旁小楼的高低两跨各有石色压檐，端墙的窄窗分组设置。",
  946: "从北口沿方石路进入两座树庭，灰蓝顶的短廊分别通到前后楼翼。西院树冠较密，东院有紫叶小乔木。院景参照校图，廊板与横窗参照楼宇照片，尺寸为估算。",
  813: "场边单层用房的浅蓝屋面低端接入连续边沟，各间门口之间保留通行净宽。向西依次可到单杠区和攀岩场。",
};
function tracedParts(draft, f, world) {
  const r = traces.buildings[f.id];
  for (const p of r.parts) {
    const { frame, w, l } = traceFrame(r, p, world),
      d = axes(draft, frame);
    const low = p.role.includes("低"),
      h = (low ? 1 : r.rows) * 3.2;
    if (dorms[f.id]) dormWing(d, w, l, h, r.rows, f.id);
    else if (f.id === "835" || f.id === "813") {
      const eave = f.id === "835" ? h + 0.75 : 3.19;
      for (const z of f.id === "835" ? [-0.31, l + 0.31] : [-0.42]) {
        d.box(
          "金属边沟槽底",
          0x8a999d,
          -0.27,
          w + 0.27,
          eave - 0.21,
          eave - 0.11,
          z - 0.17,
          z + 0.17,
        );
        for (const v of [z - 0.17, z + 0.12])
          d.box(
            "檐沟折板立边",
            0xaab3b4,
            -0.27,
            w + 0.27,
            eave - 0.13,
            eave + 0.1,
            v,
            v + 0.052,
          );
        for (const x of [0.58, w - 0.58])
          d.rod(
            "檐下集水立管",
            0x888f8b,
            [x, 0.58, z],
            [x, eave - 0.15, z],
            0.095,
            6,
          );
      }
    } else if (f.id === "871") {
      if (low) continue;
      const shore = p.role === "临水民居",
        y = shore ? 3.05 : 4.2;
      const z = shore ? -1.42 : 0.14,
        bays = shore ? 6 : 3;
      for (let j = 0; j < bays; j++) {
        const a = 0.16 + ((w - 0.32) * j) / bays,
          b = 0.16 + ((w - 0.32) * (j + 1)) / bays;
        d.box(
          "檐下横挂落",
          0x715643,
          a + 0.12,
          b - 0.12,
          y - 0.34,
          y - 0.25,
          z - 0.07,
          z + 0.07,
        );
        for (const t of [0.2, 0.5, 0.8]) {
          const x = a + (b - a) * t;
          d.box(
            "挂落细木档",
            0x79624c,
            x - 0.043,
            x + 0.043,
            y - 0.25,
            y + 0.04,
            z - 0.05,
            z + 0.05,
          );
        }
      }
    } else if (f.id === "946" || f.id === "834") {
      if (low && f.id === "834") {
        d.box(
          "低附房压檐",
          0xb5a2a8,
          -0.12,
          w + 0.12,
          h - 0.16,
          h + 0.12,
          -0.21,
          0.1,
        );
        continue;
      }
      if (low || (f.id === "946" && !p.role.includes("排"))) continue;
      const tone = f.id === "834" ? 0xaa795f : 0xb9a995;
      for (let j = 1; j <= r.rows; j++) {
        const y = j * 3.2 + 0.04;
        const walls = f.id === "834" ? [0, l] : p.role.includes("前排") ? [0] : [l];
        for (const z of walls)
          d.box(
            "翼楼窗间水平挑板",
            tone,
            0,
            w,
            y - 0.23,
            y,
            z === 0 ? -0.42 : l - 0.06,
            z === 0 ? 0.06 : l + 0.42,
          );
      }
    } else {
      d.box(
        "端墙浅色檐带",
        0xc8c3b5,
        -0.16,
        w + 0.16,
        h - 0.32,
        h - 0.08,
        -0.21,
        0.12,
      );
      const rows = low ? 1 : r.rows;
      for (let j = 0; j < rows; j++)
        for (const t of [0.25, 0.68]) {
          const z = l * t;
          d.box(
            "侧窗凸出压顶",
            0xbcb8ab,
            -0.19,
            0.05,
            j * 3.2 + 2.53,
            j * 3.2 + 2.7,
            z - 0.73,
            z + 0.73,
          );
        }
    }
  }
  if (f.id==="927") return "临街一面是砖墙和内退转角门廊；院内步道通到双扇正门，浅色通廊上方有连续小山花。细部比例参照碧峰组团照片。";
  return dorms[f.id]
    ? (dorms[f.id][0] === "gallery"
        ? "临院一面按楼脚分开建出阳台板、栏档和隔板"
        : "沿街砖面分组设置短窗沿和竖带") + "，两侧斜瓦檐围住原有梯间。"
    : traceNotes[f.id];
}

function imapCrop(f, world) {
  const source = f.polys[0][0],
    xs = source.map((p) => p[0]),
    ys = source.map((p) => p[1]);
  const x = Math.min(...xs),
    X = Math.max(...xs),
    y = Math.min(...ys),
    Y = Math.max(...ys);
  const span = Math.max(X - x, Y - y) * 1.12,
    left = (x + X - span) / 2,
    top = (y + Y + span) / 2;
  return ([u, v], drop = 0) =>
    world([left + (span * u) / 240, top - (span * (v + drop)) / 240]);
}

function roofDetails(draft, f, world) {
  const roof = roofs[f.id];
  const height = (f.floors || 3) * 3.2 + 0.36;
  if (f.id === "842") {
    // Three blocks of fan-coil packs behind the two well courts. Each cabinet
    // supports its own set of three circular fans, as shown on the IMAP plate.
    const map = imapCrop(f, world);
    for (const [a, b, c] of [
      [
        [89, 56],
        [125, 69],
        [93, 48],
      ],
      [
        [126, 70],
        [162, 83],
        [131, 61],
      ],
      [
        [163, 84],
        [199, 97],
        [169, 76],
      ],
    ]) {
      const foot = (p) => map(p, 6);
      const w = foot(a).distanceTo(foot(b)),
        l = foot(a).distanceTo(foot(c));
      const d = axes(draft, measuredFrame(foot, a, b, c)),
        h = 2.03;
      d.box("后墙外设备底座", 0xa2a29a, 0, w, 0.12, 0.54, 0, l);
      d.box("三风机机柜", 0xc8c9bd, 0.05, w - 0.05, 0.54, h, 0, l);
      for (let j = 0; j < 3; j++) {
        const x = ((j + 0.5) * w) / 3,
          radius = Math.min(w / 7.3, l * 0.4);
        const loop = Array.from({ length: 12 }, (_, k) => [
          x + radius * Math.cos((k * Math.PI) / 6),
          l * 0.5 + radius * Math.sin((k * Math.PI) / 6),
        ]);
        d.flat("圆风机格栅内衬", 0x767d79, loop, h + 0.025);
        loop.forEach(([u, v], i) => {
          const [U, V] = loop[(i + 1) % loop.length];
          d.rod(
            "风机格栅外框",
            0xc4c4b8,
            [u, h + 0.08, v],
            [U, h + 0.08, V],
            0.075,
            4,
          );
        });
        for (let n = -2; n <= 2; n++) {
          const offset = n * radius * 0.32,
            half = Math.sqrt(radius * radius - offset * offset);
          d.rod(
            "风机顶栅条",
            0xb4b8b0,
            [x - half, h + 0.07, l * 0.5 + offset],
            [x + half, h + 0.07, l * 0.5 + offset],
            0.042,
            4,
          );
        }
      }
    }
  }
  const deck = fronts[f.id].roof;
  if (deck) {
    // Surveyed terraces and light openings can be clipped by the host footprint.
    // The stored roof triangles share this boundary, including any re-entrant corners.
    const point = (p) => world(p, p[2]);
    const color =
      f.id === "829" ? 0x96b9c4 : f.id === "816" ? 0x706e68 : 0xa59792;
    for (const face of deck.faces) {
      const [a, b, c] = face.map(point);
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if (n.y < 0) n.negate();
      draft.triangle(
        deck.name,
        new T.Color(color)
          .multiplyScalar(0.96 + 0.27 * n.x + 0.16 * n.z)
          .getHex(),
        a,
        b,
        c,
      );
    }
    for (const rim of deck.skirts)
      draft.quad(
        deck.name + "侧边封口",
        color,
        ...rim.map((p) => point(p).toArray()),
      );
    for (const [a, b] of deck.bars)
      draft.rod(
        "采光顶玻璃压条",
        0xbccbc9,
        point(a).toArray(),
        point(b).toArray(),
        0.06,
        4,
      );
  }
  if (!roof) return;
  for (const item of roof.features) {
    if (item.kind !== "headhouse") continue;
    const p = item.rings[0].slice(0, -1).map((q) => world(q));
    if (p.length !== 4) continue;
    let longest = 0;
    for (let k = 1; k < 4; k++)
      if (
        p[k].distanceTo(p[(k + 1) % 4]) >
        p[longest].distanceTo(p[(longest + 1) % 4])
      )
        longest = k;
    const a = p[longest],
      b = p[(longest + 1) % 4],
      c = p[(longest + 3) % 4];
    const w = a.distanceTo(b),
      l = a.distanceTo(c);
    const d = axes(
        draft,
        measuredFrame((q) => q.clone(), a, b, c),
      ),
      y = height + 1.7;
    if (f.id === "914" || f.id === "827") {
      for (const z of [0, l]) {
        const side = z ? 1 : -1,
          n = Math.max(2, Math.round(w / 2.7));
        for (let k = 0; k < n; k++)
          d.quad(
            "抬高体侧面分格",
            f.id === "914" ? 0x71888e : 0x8c9292,
            [((k + 0.17) * w) / n, height + 0.5, z + side * 0.035],
            [((k + 0.83) * w) / n, height + 0.5, z + side * 0.035],
            [((k + 0.83) * w) / n, y - 0.24, z + side * 0.035],
            [((k + 0.17) * w) / n, y - 0.24, z + side * 0.035],
          );
      }
    }
  }
}

function greenhouses(d, f, world) {
  for (const house of roofs[f.id].features) {
    const faces = house.faces || [];
    const valleys = new Set();
    for (const face of faces)
      for (let i = 0; i < face.length; i++) {
        const a = face[i],
          b = face[(i + 1) % face.length];
        if (a[2] > 0.015 || b[2] > 0.015) continue;
        const A = world(a, 4.04),
          B = world(b, 4.04),
          l = A.distanceTo(B);
        if (l < 3) continue;
        const key = [a.slice(0, 2).join(","), b.slice(0, 2).join(",")]
          .sort()
          .join("|");
        if (valleys.has(key)) continue;
        valleys.add(key);
        const edge = edgeTool(d, A, B, 1);
        edge.box("连续跨谷天沟", 0x9eaeb0, 0, l, 3.97, 4.11, -0.13, 0.13);
        for (const z of [-0.13, 0.09])
          edge.box("薄板沟沿", 0xbac8c6, 0, l, 4.08, 4.22, z, z + 0.04);
        // Water leaves at the eave; no columns or pipes across paths between houses.
        const end = A.z > B.z ? 0 : l;
        edge.rod(
          "棚端落水支管",
          0x899c9a,
          [end, 0.45, 0],
          [end, 4.08, 0],
          0.085,
          5,
        );
      }
  }
}

function teachingParts(draft, f, world) {
  const [left, top, step] = teaching.frame;
  const reg = ([u, v]) => world([left + u * step, top - v * step]);
  for (const part of teaching.buildings[f.id].parts) {
    if (part.style !== "stair" && !(f.id === "838" && part.style === "bridge"))
      continue;
    const ring = part.ring.map(reg);
    const sign = Math.sign(
      T.ShapeUtils.area(ring.map((p) => new T.Vector2(p.x, -p.z))),
    );
    if (part.style === "bridge") {
      // Short cross members under the floor span, above the existing walk below.
      const frame = measuredFrame(
        reg,
        part.ring[0],
        part.ring[1],
        part.ring[3],
      );
      const d = axes(draft, frame),
        w = ring[0].distanceTo(ring[1]),
        l = ring[0].distanceTo(ring[3]);
      for (let z = 0.65; z < l - 0.3; z += 2.7)
        d.box(
          "架空桥面横梁",
          0x99968e,
          0.12,
          w - 0.12,
          part.bottom - 0.2,
          part.bottom,
          z,
          z + 0.16,
        );
    } else {
      for (const i of [0, 2]) {
        const a = ring[i],
          b = ring[(i + 1) % ring.length],
          l = a.distanceTo(b);
        const d = edgeTool(draft, a, b, sign);
        // Only the head above the classroom roof is exposed outside the wing.
        const y = 2.95 + 4 * 3.2;
        for (const t of [0.27, 0.495, 0.72])
          d.box(
            "高窗竖分梃",
            0xa5a9a0,
            l * t - 0.035,
            l * t + 0.035,
            y,
            y + 0.5,
            0.038,
            0.095,
          );
        d.box(
          "梯间高窗滴水边",
          0xbab4a2,
          l * 0.26,
          l * 0.73,
          y - 0.11,
          y,
          0.035,
          0.22,
        );
      }
    }
  }
  return f.id === "838"
    ? "西三三座低楼之间两段架空桥分别补出桥下横梁。"
    : "各教学翼独立的楼梯间高窗补出分梃和滴水边，沿用逐层退台与架空廊。";
}

function otherLandmark(draft, f, world) {
  if (f.id === "825") {
    const site = surveySites.get("zjg-anzhong-court");
    const map = (p) => {
      const [x, z] = fromSurvey(site.frame, p);
      return new T.Vector3(x, 0, z);
    };
    const [a, b, c] = site.axes,
      w = map(a).distanceTo(map(b)),
      l = map(a).distanceTo(map(c));
    const d = axes(draft, measuredFrame(map, a, b, c));
    for (const [lo, hi] of [
      [0, l * 0.2],
      [l * 0.78, l],
    ]) {
      for (const z of [lo + 0.2, hi - 0.2])
        d.box(
          "翼楼女儿墙顶压砖",
          0xc0a58d,
          -0.06,
          w + 0.06,
          26.61,
          26.77,
          z - 0.22,
          z + 0.22,
        );
      for (const x of [0.2, w - 0.2])
        d.box(
          "山墙压顶收角",
          0xb69c82,
          x - 0.22,
          x + 0.22,
          26.61,
          26.77,
          lo + 0.41,
          hi - 0.41,
        );
    }
    return "安中两排红砖翼楼的檐顶分别沿四边收角，横连廊位于两翼之间。";
  }
  if (f.id === "861") {
    const map = ([u, v]) =>
      world([-95.2077 + u * 0.3704174, 96.4064 - v * 0.3704174]);
    const [a, b, c] = [
        [340, 160],
        [361, 168],
        [350, 145],
      ],
      w = map(a).distanceTo(map(b)),
      l = map(a).distanceTo(map(c));
    const d = axes(draft, measuredFrame(map, a, b, c)),
      s = Math.min(w, l) * 0.54,
      rad = Math.min(s * 0.77, 1.55);
    for (let k = 0; k < 4; k++) {
      const t = (k * Math.PI) / 2,
        nx = Math.sin(t),
        nz = Math.cos(t);
      const pt = (t) => [
        w * 0.5 + nx * (s + 0.115) + nz * rad * Math.cos(t),
        35.1 + rad * Math.sin(t),
        l * 0.5 + nz * (s + 0.115) - nx * rad * Math.cos(t),
      ];
      for (let j = 0; j < 32; j++)
        d.rod(
          "钟室独立表盘铜色包边",
          0xb5a17d,
          pt((j * Math.PI) / 16),
          pt(((j + 1) * Math.PI) / 16),
          0.09,
          5,
        );
    }
    return "建工钟楼的四个钟盘各有独立包边，均贴合塔身上部原有钟室。";
  }
  if (f.id === "742") {
    const r = f.groundFootprint[0],
      w = world(r[0]).distanceTo(world(r[1])),
      l = world(r[0]).distanceTo(world(r[3]));
    const d = axes(draft, measuredFrame(world, r[0], r[1], r[3]));
    for (let k = 0; k < 6; k++) {
      const z = l * (0.34 + (k * 0.31) / 5),
        y = 7.7 - (k * 0.4) / 5;
      d.box(
        "看台篷下纵梁",
        0x9caaa7,
        -0.72,
        w + 0.72,
        y - 0.21,
        y - 0.015,
        z - 0.09,
        z + 0.09,
      );
    }
    for (const z of [0.38 * l, 0.61 * l])
      for (const x of [0.18 * w, 0.82 * w]) {
        d.rod(
          "棚柱短斜撑",
          0x99a4a1,
          [x, 6.26, z],
          [x - 0.85, 7.3, z],
          0.08,
          5,
        );
        d.rod(
          "棚柱短斜撑",
          0x99a4a1,
          [x, 6.26, z],
          [x + 0.85, 7.3, z],
          0.08,
          5,
        );
      }
    return "双向看台中央轻棚下的纵梁和短斜撑落在原有棚柱上，两端阶梯仍然敞开。";
  }
  if (f.id === "934") {
    const { anchor, rect } = surfaces[f.id];
    for (const [u, v] of [
      [327, 301],
      [495, 332],
    ]) {
      const a = world([anchor[0] + u * rect[2], anchor[1] - v * rect[2]]);
      const d = axes(draft, (x, y, z) => a.clone().add(new T.Vector3(x, y, z)));
      // Glazing cap over each circular foyer tower is a separate drum on the original model.
      for (let i = 0; i < 16; i++) {
        const t = (i * Math.PI) / 8,
          n = ((i + 1) * Math.PI) / 8;
        d.rod(
          "圆塔天窗口金属圈",
          0xb8c4bf,
          [1.48 * Math.cos(t), 11.62, 1.48 * Math.sin(t)],
          [1.48 * Math.cos(n), 11.62, 1.48 * Math.sin(n)],
          0.07,
          5,
        );
      }
      for (const t of [0, Math.PI / 2])
        d.rod(
          "圆形天窗交叉分梃",
          0xbac3b8,
          [-1.43 * Math.cos(t), 11.69, -1.43 * Math.sin(t)],
          [1.43 * Math.cos(t), 11.69, 1.43 * Math.sin(t)],
          0.07,
          5,
        );
    }
    return "椭圆剧场两处圆形入口塔的天窗各有金属周框与交叉窗梃。";
  }
  return null;
}

export function refineMideast(f, group, context, world) {
  if (f.kind !== "building") return null;
  const draft = new MeshDraft(identity);
  let note;
  if (newWings[f.id]) {
    // Discard the obsolete hotspot envelope meshes for this site, including
    // their old pick entries. These historical hotspot envelopes have no authored entry controls.
    const old = new Set();
    group.traverse((o) => {
      if (o.isMesh) old.add(o);
    });
    for (let i = context.pickables.length - 1; i >= 0; i--)
      if (old.has(context.pickables[i])) context.pickables.splice(i, 1);
    for (const mesh of old) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      // MeshDraft owns its vertex-colour material. Ordinary roof surfaces share the campus palette.
      if (mesh.material.vertexColors) mesh.material.dispose();
    }
    delete group.userData.measuredFacadeCount;
    delete group.userData.visibleFront;
    group.userData.footprint =
      "ZJU IMAP hand-traced wing eaves with individual grade registration";
    group.userData.heightBasis =
      "recorded_storeys_where_available_with_illustrative_wing_heights";
    delete group.userData.roofFeatures;
    delete group.userData.roofSurvey;
    group.userData.entranceBasis = "mapped_wings_approximate_door_bay";
    siteWings(draft, f, world);
    if (dormRoofStations[f.id]) dormRoofCabins(draft, f, world);
    note = wingNotes[f.id];
  } else if (fronts[f.id]) {
    detailFront(draft, f, world);
    roofDetails(draft, f, world);
    note = fronts[f.id].note;
    if (f.id === "842") note += "后侧另有三组带圆形风机的机柜。";
  } else if (["70000091", "70000090", "70000089"].includes(f.id)) {
    greenhouses(draft, f, world);
    note =
      "沿校图逐跨折坡位置设置连续谷沟和棚端支管，各独立棚体之间的操作道敞开。";
  } else if (dorms[f.id] || traceNotes[f.id]) {
    note = tracedParts(draft, f, world);
  } else if (["943", "823", "838"].includes(f.id)) {
    note = teachingParts(draft, f, world);
  } else {
    note = otherLandmark(draft, f, world);
  }
  if (!note || !draft.batches.size) return null;
  // Bake the inverse into vertex coordinates, including groups whose pivot is
  // centred inside the building. The normal GLB component expansion keeps it.
  group.updateWorldMatrix(true, false);
  const inverse = group.matrixWorld.clone().invert();
  draft.finish(group, context, f);
  const mesh = group.children.at(-1);
  mesh.geometry.applyMatrix4(inverse);
  mesh.name = f.name + " · 校图逐栋构件";
  return note;
}
