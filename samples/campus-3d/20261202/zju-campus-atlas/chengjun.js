// Ground contacts come from the lower edge of each façade in one IMAP illustration.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { drawTree } from "./planting.js";
import { courtyardTree, plantedDrift } from "./chengjun-court-planting.js";
import { libraryCourtStructures } from "./chengjun-library-court.js";
import { drawAdministrationBase } from "./chengjun-ground-floor.js";
import survey from "./details/chengjun.json";

const {
  frame: [left, top, scale],
  buildings,
  yards,
} = survey;
const horizontal = (x, y, z) => new T.Vector3(x, y, z);
const atHeight = (p, y) => [p.x, y, p.y];
const clay = 0xa3654c,
  shade = 0x764c41,
  pane = 0x43565e;
const roof = 0x61758a,
  stone = 0xb4ab9a;

function ground(world, [u, v], drop = 0) {
  const p = world([left + u * scale, top - (v + drop) * scale]);
  return new T.Vector2(p.x, p.z);
}

function elevation(d, a, b, normal, eave, floors, gable, entrance, library, foot = 0.38, style = "") {
  const axis = b.clone().sub(a).normalize(),
    width = b.distanceTo(a);
  const face = (x, y, recess = 0) => [
    a.x + axis.x * x + normal.x * recess,
    y,
    a.y + axis.y * x + normal.y * recess,
  ];
  function panel(name, color, x, end, y, head, recess = 0) {
    d.quad(
      name,
      color,
      face(x, y, recess),
      face(end, y, recess),
      face(end, head, recess),
      face(x, head, recess),
    );
  }
  const bays = Math.max(2, Math.round(width / (gable ? 2.35 : 4.1)));
  const pitch = width / bays, floor = (eave - foot) / floors;
  const doorBay = Math.floor(bays / 2);
  if (gable || library) {
    const glass = library ? 0x647d81 : style === "public-affairs" ? 0x55757b : 0x455b68,
      mid = width / 2,
      doorHead = 3.5;
    if (entrance) {
      const jamb = 2.25;
      panel("端部玻璃窗墙", glass, 0, mid - jamb, foot, doorHead, 0.19);
      panel("端部玻璃窗墙", glass, mid + jamb, width, foot, doorHead, 0.19);
      panel("端部玻璃窗墙", glass, 0, width, doorHead, eave, 0.19);
      for (const x of [mid - jamb, mid + jamb])
        d.quad(
          "门洞侧壁",
          shade,
          face(x, foot),
          face(x, doorHead),
          face(x, doorHead, 1.0),
          face(x, foot, 1.0),
        );
      d.quad(
        "门洞顶板",
        shade,
        face(mid - jamb, doorHead),
        face(mid + jamb, doorHead),
        face(mid + jamb, doorHead, 1),
        face(mid - jamb, doorHead, 1),
      );
      panel("入口双扇门", 0x52494d, mid - jamb, mid + jamb, foot, doorHead, 1);
      for (const x of [mid - 1.86, mid + 0.1])
        panel(
          "门上玻璃",
          0x6a8186,
          x,
          x + 1.76,
          foot + 0.6,
          doorHead - 0.32,
          0.95,
        );
    } else panel("端部玻璃窗墙", glass, 0, width, foot, eave, 0.19);
    for (let i = 0; i <= bays; i++) {
      const x = i * pitch;
      panel(
        "幕墙深色竖框",
        0x344650,
        Math.max(0, x - 0.1),
        Math.min(width, x + 0.1),
        entrance && Math.abs(x - mid) < 2.35 ? doorHead : foot,
        eave,
      );
    }
    for (let i = 1; i < floors * 2; i++) {
      const y = foot + (i * floor) / 2;
      const spans =
        entrance && y - 0.28 < doorHead
          ? [
              [0, mid - 2.25],
              [mid + 2.25, width],
            ]
          : [[0, width]];
      for (const [x, end] of spans)
        panel(
          "玻璃楼层遮板",
          i % 2 ? 0x798992 : 0x394953,
          x,
          end,
          y - (i % 2 ? 0.07 : 0.19),
          y + 0.06,
        );
    }
    if (style === "education") {
      // The education building has a projecting vertical screen in front of
      // the end glazing. Keep the ground-floor approach open below the fins.
      const end=d.local(face);
      for(let i=1;i<bays;i++){
        const x=i*pitch;
        end.box("教育楼山墙立体遮阳翼",0x73838a,x-.105,x+.105,
          entrance && Math.abs(x-mid)<2.7?doorHead+.22:foot+.32,eave+.13,-.68,.12);
      }
      end.box("教育楼深色檐口",0x52606c,-.52,width+.52,eave-.13,eave+.36,-1.13,.33);
    }
    if (style === "public-affairs") {
      // Broad bars and a lighter base keep the gable readable at street scale.
      for (let i = 1; i < floors; i++) {
        const y = foot + (eave - foot) * i / floors;
        panel("公管山墙横向窗框", 0x9aa7a4, 0, width, y - 0.055, y + 0.055, 0.235);
      }
      panel("公管山墙首层深色基座", 0x5b514e, 0, width, foot, foot + 0.32, 0.15);
    }
    return;
  }
  // Continuous brick piers with deeply set paired lights. Windows alternate
  // with masonry spandrels rather than being pasted over an opaque wall.
  const reveal = 0.34;
  for (let i = 0; i < bays; i++) {
    const x = i * pitch,
      end = x + pitch,
      p = x + pitch * 0.22,
      q = end - pitch * 0.22;
    panel("通高红砖窗垛", clay, x, p, foot, eave);
    panel("通高红砖窗垛", clay, q, end, foot, eave);
    for (const jamb of [p, q]) {
      d.quad(
        "砖窗洞进深",
        shade,
        face(jamb, foot),
        face(jamb, eave),
        face(jamb, eave, reveal),
        face(jamb, foot, reveal),
      );
    }
    for (let j = 0; j < floors; j++) {
      const y = foot + j * floor,
        head = y + floor;
      const door = entrance && i === doorBay && j === 0;
      const sill = door ? y : y + floor * 0.22;
      if (!door) panel("窗台砖带", 0xa37a65, p, q, y, sill);
      panel("砖窗楣", clay, p, q, head - 0.26, head);
      panel(
        door ? "内退入口门" : "成对竖窗",
        door ? 0x344c50 : pane,
        p,
        q,
        sill,
        head - 0.25,
        reveal,
      );
      panel(
        "金属窗中梃",
        0x838a86,
        (p + q) / 2 - 0.045,
        (p + q) / 2 + 0.045,
        sill,
        head - 0.25,
        reveal - 0.06,
      );
      if (!door)
        d.quad(
          "浅石窗沿",
          stone,
          face(p, sill, -0.06),
          face(q, sill, -0.06),
          face(q, sill, reveal),
          face(p, sill, reveal),
        );
    }
  }
}

// Intersect neighboring inset eave lines to retain the valleys at inside
// corners. Glass gables rise in their wall plane, while brick eaves pitch back.
function insetCorners(ring, normals, offsets) {
  return ring.map((p, i) => {
    const j = (i + ring.length - 1) % ring.length,
      a = normals[j],
      b = normals[i];
    const det = a.cross(b);
    return p
      .clone()
      .add(
        new T.Vector2(
          (offsets[j] * b.y - offsets[i] * a.y) / det,
          (a.x * offsets[i] - b.x * offsets[j]) / det,
        ),
      );
  });
}

function drawBuilding(d, f, spec, world, group, context) {
  const { baseDrop, eaves, gables, doors, lights } = spec;
  const ring = eaves.map((p) => ground(world, p, baseDrop));
  const winding = T.ShapeUtils.isClockWise(ring) ? -1 : 1;
  const normals = ring.map((p, i) => {
    const v = ring[(i + 1) % ring.length].clone().sub(p).normalize();
    return new T.Vector2(-v.y, v.x).multiplyScalar(winding);
  });
  const library = f.id === "1207",
    eave = (baseDrop * scale) / Math.SQRT1_2;
  const rise = library ? 3.4 : 2.1;
  const offsets = ring.map((_, i) =>
    gables.includes(i) ? 0 : library ? 3.8 : 2.8,
  );
  const upper = insetCorners(ring, normals, offsets);
  const base = spec.groundFloor;
  if (base) {
    drawAdministrationBase(group, context, f, base, ring, normals,
      point => ground(world, point), gables);
  }
  for (let i = 0; i < ring.length; i++) {
    const next = (i + 1) % ring.length;
    const aboveBase = base && !gables.includes(i);
    elevation(
      d,
      ring[i],
      ring[next],
      normals[i],
      eave,
      library ? 2 : f.floors - (aboveBase ? 1 : 0),
      gables.includes(i),
      doors.includes(i),
      library,
      aboveBase ? base.head : 0.38,
      f.id === "1230" ? "public-affairs" : f.id === "1208" ? "education" : "",
    );
    const color = gables.includes(i)
      ? pane
      : new T.Color(roof).multiplyScalar(0.86 + 0.16 * normals[i].x).getHex();
    d.quad(
      gables.includes(i) ? "玻璃山花" : "折翼坡屋面",
      color,
      atHeight(ring[i], eave),
      atHeight(ring[next], eave),
      atHeight(upper[next], eave + rise),
      atHeight(upper[i], eave + rise),
    );
  }
  d.flat(
    library ? "古籍馆上层厅顶" : "蓝灰金属屋盖",
    roof,
    upper.map((p) => p.toArray()),
    eave + rise,
  );
  if (spec.upperRoof) {
    const high = eave + rise + 4.2,
      low = eave + rise + 0.3;
    const corners = spec.upperRoof.map((p, i) => {
      const y = i === 1 || i === 2 ? high : low;
      return atHeight(ground(world, p, (y * Math.SQRT1_2) / scale), y);
    });
    d.quad("古籍馆抬高的斜屋盖", 0x70859a, ...corners);
    for (let i = 0; i < 4; i++) {
      const a = corners[i],
        b = corners[(i + 1) % 4];
      d.quad(
        "古籍馆屋顶侧窗",
        pane,
        a,
        b,
        [b[0], low - 0.25, b[2]],
        [a[0], low - 0.25, a[2]],
      );
    }
  }
  if (spec.portalBay) {
    const { edge, fraction, span, depth, rise: head } = spec.portalBay;
    const a = ring[edge],
      b = ring[(edge + 1) % ring.length],
      mid = a.clone().lerp(b, fraction);
    const axis = b.clone().sub(a).normalize(),
      n = normals[edge];
    const p = (x, h, z) => [
      mid.x + x * axis.x - z * n.x,
      h,
      mid.y + x * axis.y - z * n.y,
    ];
    const lo = -span / 2,
      hi = span / 2;
    for (const x of [lo, hi])
      d.quad(
        "人文门厅侧壁",
        shade,
        p(x, 0.35, 0),
        p(x, 0.35, depth),
        p(x, head, depth),
        p(x, head, 0),
      );
    d.quad(
      "人文通高门厅玻璃",
      pane,
      p(lo, 0.35, depth),
      p(hi, 0.35, depth),
      p(hi, head, depth),
      p(lo, head, depth),
    );
    for (let i = 0; i < 8; i++) {
      const h = (head * (i + 1)) / 9;
      d.quad(
        "门厅横向遮板",
        0x73818b,
        p(lo, h, depth + 0.06),
        p(hi, h, depth + 0.06),
        p(hi, h + 0.19, depth + 0.06),
        p(lo, h + 0.19, depth + 0.06),
      );
    }
    for (const x of [lo, hi])
      d.quad(
        "门厅山形雨篷",
        roof,
        p(x, head, 0),
        p(x, head, depth + 0.1),
        p(0, head + 1.45, depth + 0.1),
        p(0, head + 1.45, 0),
      );
    d.quad(
      "玻璃山花",
      pane,
      p(lo, head, depth),
      p(hi, head, depth),
      p(0, head + 1.45, depth),
      p(lo, head, depth),
    );
    d.quad(
      "人文门厅双扇门",
      0x593c38,
      p(-2, 0.35, depth + 0.1),
      p(2, 0.35, depth + 0.1),
      p(2, 3.6, depth + 0.1),
      p(-2, 3.6, depth + 0.1),
    );
  }
  // Light strips are digitized on the elevated roof, then projected down
  // at their own height, independently of the footprint and its shadow.
  for (const line of lights) {
    const h = eave + rise + 0.12,
      lift = (h * Math.SQRT1_2) / scale;
    const [a, b] = line.map((p) => ground(world, p, lift));
    const along = b.clone().sub(a).normalize(),
      across = new T.Vector2(-along.y, along.x);
    const n = Math.max(1, Math.round(a.distanceTo(b) / 4.2)),
      step = a.distanceTo(b) / n;
    const pt = (s, t, y) => [
      a.x + along.x * s + across.x * t,
      y,
      a.y + along.y * s + across.y * t,
    ];
    for (let i = 0; i < n; i++) {
      const s = i * step,
        t = (i + 1) * step - 0.16;
      d.quad(
        "分格屋顶采光带",
        0xd3d9d7,
        pt(s, -1.05, h),
        pt(t, -1.05, h),
        pt(t, 1.05, h + 0.25),
        pt(s, 1.05, h + 0.25),
      );
      d.quad(
        "采光带翻边",
        0x838e96,
        pt(s, 1.05, h + 0.25),
        pt(t, 1.05, h + 0.25),
        pt(t, 1.05, h - 0.14),
        pt(s, 1.05, h - 0.14),
      );
    }
  }
}

function forecourtFittings(d, world, survey) {
  for (const pair of survey.gatePosts) {
    const [a, b] = pair.map((p) => ground(world, p));
    const u = b.clone().sub(a).normalize(),
      n = new T.Vector2(-u.y, u.x);
    const length = a.distanceTo(b);
    const at = (t, y, v) => [
      a.x + u.x * t + n.x * v,
      y,
      a.y + u.y * t + n.y * v,
    ];
    for (const p of [a, b]) {
      d.box(
        "院门方砖柱",
        0x945d47,
        p.x - 0.33,
        p.x + 0.33,
        0.2,
        3.64,
        p.y - 0.33,
        p.y + 0.33,
      );
      d.box(
        "砖柱压顶",
        0xb18062,
        p.x - 0.43,
        p.x + 0.43,
        3.58,
        3.75,
        p.y - 0.43,
        p.y + 0.43,
      );
    }
    for (const z of [-0.18, 0.18]) {
      for (const [lo, hi] of [
        [2.92, 3.08],
        [3.53, 3.73],
      ])
        d.quad(
          "院门透空横梁",
          0x845741,
          at(-0.45, lo, z),
          at(length + 0.45, lo, z),
          at(length + 0.45, hi, z),
          at(-0.45, hi, z),
        );
      const count = Math.round(length / 1.8);
      for (let i = 0; i <= count; i++) {
        const t = (length * i) / count;
        d.quad(
          "横梁花格",
          0x9c6c53,
          at(t - 0.09, 3.08, z),
          at(t + 0.09, 3.08, z),
          at(t + 0.09, 3.53, z),
          at(t - 0.09, 3.53, z),
        );
      }
    }
    d.quad(
      "院门梁顶",
      0xb58d72,
      at(-0.45, 3.73, -0.18),
      at(length + 0.45, 3.73, -0.18),
      at(length + 0.45, 3.73, 0.18),
      at(-0.45, 3.73, 0.18),
    );
  }

}

// Register the designed brick runs, inlays and dry garden on one ground plane.
function paveLibraryCourt(d, trees, group, world) {
  const site = survey.forecourt;
  const project = (ring) => ring.map((q) => ground(world, q).toArray());
  group.userData.plazaReference = site.plazaSource;
  for (const band of site.brickBands) {
    d.paved("古籍馆前庭暖红砖径", 0xb27960, project(band), 0.277, "brick");
  }
  for (const inlay of site.inlays) {
    const outer = inlay.map((q) => ground(world, q));
    const center = outer.reduce((s, p) => s.add(p), new T.Vector2()).multiplyScalar(.25);
    for (const size of [1, .67, .38]) {
      const edge = outer.map((p) => center.clone().lerp(p, size));
      const inner = outer.map((p) => center.clone().lerp(p, size - .065));
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        d.quad("两侧广场红砖回纹", 0xa26f5e, atHeight(edge[i], .277), atHeight(edge[j], .277),
          atHeight(inner[j], .277), atHeight(inner[i], .277));
      }
    }
  }
  d.flat("亭院花木绿地", 0x96a179, project(site.innerGarden), .293);
  d.paved("亭院白石子干景", 0xdfdcd0, project(site.gravel), .318, "pebble");
  for (const island of site.gravelIslands)
    d.flat("石子间苔岛", 0x919975, project(island), .342);
  for (const [q, height, form] of site.gardenTrees) {
    const tree = ground(world,q);
    courtyardTree(trees, tree.x, tree.y, .30, height, tree.x*.3, form);
  }
  for (const [q, height, radius, flowers] of site.gardenShrubs) {
    const bush = ground(world,q);
    plantedDrift(trees,bush.x,bush.y,height,radius,bush.x*.25,flowers);
  }
  for (const [i, q] of site.rocks.entries()) {
    const center = ground(world, q), r = .43 + (i % 3) * .12;
    const points = Array.from({length: 6}, (_, j) => {
      const a = i * .73 + j * Math.PI / 3;
      return [center.x + r * Math.cos(a), center.y + r * .68 * Math.sin(a)];
    });
    const top = points.map(([x,z],j) => [center.x+(x-center.x)*.65,
      .53+r*.27+.065*Math.cos(j+i), center.y+(z-center.y)*.67]);
    const cap = [center.x,.62+r*.29,center.y+.08];
    for (let j=0;j<points.length;j++) {
      const k=(j+1)%points.length,[x,z]=points[j],[u,v]=points[k];
      d.quad("干景沿石", [0x9b967f,0xa9a48c,0x8f8c79][j%3], [x,.307,z], [u,.307,v], top[k], top[j]);
      d.quad("干景石顶", 0xb5af98, top[j], top[k], cap, cap);
    }
  }
}

function libraryTreeBed(d, corners) {
  const outer = corners.map(([x,z]) => new T.Vector2(x,z));
  const inner = outer.map((p,i) => {
    const inset = p.clone();
    for (const j of [(i+1)%4, (i+3)%4]) inset.addScaledVector(outer[j].clone().sub(p).normalize(), .12);
    return inset;
  });
  d.flat("砖树池栽植面", 0x827958, inner.map(p => p.toArray()), .47);
  for (let i = 0; i < 4; i++) {
    const j = (i+1) % 4;
    d.quad("树池红砖立边", 0x975f4b, atHeight(outer[i],.25), atHeight(outer[j],.25), atHeight(outer[j],.55), atHeight(outer[i],.55));
    d.quad("树池浅砖压顶", 0xbc896d, atHeight(outer[i],.55), atHeight(outer[j],.55), atHeight(inner[j],.55), atHeight(inner[i],.55));
    d.quad("树池内缘", 0x966d55, atHeight(inner[i],.47), atHeight(inner[j],.47), atHeight(inner[j],.55), atHeight(inner[i],.55));
  }
}

// The designer's aerial separates the narrow lawn and its brick side path from
// the parallel strips on the north court. The paving joints follow the wing.
function pavePublicAffairsNorthCourt(context, group, f, ring, court, world) {
  const at = (xy) => ground(world, xy);
  const [nw, ne, se, sw] = court.stripField.map(at);
  const across = ne.clone().sub(nw).normalize();
  const d = new MeshDraft(horizontal, new T.Vector3(across.x, 0, across.y));
  const points = (corners) => corners.map((xy) => at(xy).toArray());
  d.paved("公管北院浅灰石铺地", 0xc4c1b5, points(ring), 0.219);
  d.paved("北院草地侧砖径", 0xa57660, points(court.brickWalk), 0.246, "brick");
  function strip(left, right, name, stone) {
    const corners = [
      nw.clone().lerp(ne, left), nw.clone().lerp(ne, right),
      sw.clone().lerp(se, right), sw.clone().lerp(se, left),
    ];
    d.paved(name, stone, corners.map((p) => p.toArray()), 0.246);
  }
  for (let i = 0; i < 4; i++) {
    const start = i / 4, end = (i + 1) / 4;
    strip(start, start + 0.15, "北院浅石条带", 0xc5c0b1);
    strip(start + 0.15, end, "北院暖褐分带", 0xad8d79);
  }
  d.finish(group, context, f);
  group.userData.northCourtReference = court.source;
}

function drawCourt(context, f, yard, world) {
  const p = (xy) => ground(world, xy).toArray();
  const groundGroup = new T.Group(),
    crown = new T.Group();
  groundGroup.name = f.name + " · 校图庭院";
  if (yard.northCourt) Object.assign(groundGroup.userData, {id: f.id, kind: "substructure"});
  crown.name = f.name + " · 院树";
  crown.userData.upperLayer = true;
  const library = f.id === survey.forecourt.owner;
  if (library) {
    for (const part of [groundGroup,crown]) Object.assign(part.userData, {id:f.id, kind:"substructure"});
  }
  const [a,b] = library ? yard.courts[0].slice(0,2).map(q => ground(world,q)) : [];
  const axis = library ? new T.Vector3(b.x-a.x, 0, b.y-a.y).normalize() : null;
  const d = new MeshDraft(horizontal, axis), trees = new MeshDraft(horizontal);
  groundGroup.userData.pavingSource = survey.pavingSource;
  for (const [index, ring] of yard.courts.entries()) {
    if (library) {
      d.paved("古籍馆前庭浅灰石铺面", 0xc8c5b7, ring.map(p), .255);
    } else if (index === yard.northCourt?.courtIndex) {
      pavePublicAffairsNorthCourt(context, groundGroup, f, ring, yard.northCourt, world);
    } else {
      d.paved("院间铺地", 0xb9bbb3, ring.map(p), 0.178);
    }
  }
  if (f.id === survey.forecourt.owner) {
    forecourtFittings(d, world, survey.forecourt);
    libraryCourtStructures(context, f, survey.forecourt, point => ground(world, point));
    // Start the street view between the two tree banks, looking into the gate.
    const [, aisleStart, aisleEnd] = yard.walks[0];
    const eye = ground(world, aisleStart).lerp(ground(world, aisleEnd), 0.35);
    context.streetApproaches.set(f.id, new T.Vector3(eye.x, 0, eye.y));
    paveLibraryCourt(d, trees, groundGroup, world);
  }
  for (const [index, ring] of yard.beds.entries()) {
    const points = ring.map(p);
    if (library) {
      libraryTreeBed(d, points);
      continue;
    }
    const grass = index === yard.northCourt?.bedIndex ? "北院折角草坪" : "院内草坪";
    d.flat(grass, 0x90a778, points, 0.35);
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i],
        [u, v] = points[(i + 1) % points.length];
      d.quad(
        "花池砖缘",
        0xab816c,
        [x, 0.16, z],
        [u, 0.16, v],
        [u, 0.35, v],
        [x, 0.35, z],
      );
    }
  }
  for (const [a, b, n] of yard.treeRows) {
    const start = ground(world, a),
      end = ground(world, b);
    for (let i = 0; i < n; i++) {
      const q = start.clone().lerp(end, (i + 0.5) / n);
      if (library) {
        const phase = q.x * .23 + q.y * .14;
        const height = 7.45 + .55 * Math.cos(phase);
        courtyardTree(trees, q.x, q.y, .47, height, phase);
        for (let j = 0; j < 3; j++) {
          const angle = j * Math.PI * 2 / 3 + phase;
          trees.rod("前庭乔木三角撑", 0xb6956e,
            [q.x + .72*Math.cos(angle), .47, q.y + .72*Math.sin(angle)],
            [q.x + .09*Math.cos(angle), 2.28, q.y + .09*Math.sin(angle)], .047, 5);
        }
      } else drawTree(trees, q.x, q.y, 0.35, 3.4 + (i % 2) * 0.4, false, i);
    }
  }
  d.finish(groundGroup, context, f);
  trees.finish(crown, context, f);
  context.root.add(groundGroup, crown);
}

export function chengjunNote(f) {
  return buildings[f.id]?.note;
}

export function outsideChengjun(raw) {
  const x = (raw[0] - left) / scale,
    y = (top - raw[1]) / scale;
  const ring = survey.district;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[j],
      [c, d] = ring[i];
    if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b))
      inside = !inside;
  }
  return !inside;
}

export function buildChengjun(f, group, context, world) {
  const spec = buildings[f.id];
  if (!spec) return false;
  const d = new MeshDraft(horizontal);
  drawBuilding(d, f, spec, world, group, context);
  d.finish(group, context, f);
  drawCourt(context, f, yards[f.id], world);
  group.userData.reference = survey.source;
  group.userData.heightBasis = "campus_illustration_eave_to_plinth";
  return true;
}
