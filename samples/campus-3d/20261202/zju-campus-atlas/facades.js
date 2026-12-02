import * as T from "three";
import { streetFloorType, drawStreetFloor } from "./street-level-wings.js";
import { eastDesign, eastInset, eastBay, dormStairEnd, dormEndWall } from "./district-east-models.js";
import {
  campusStreetBay,
  diningDoor,
  diningPorch,
} from "./commute-frontages.js";
import { BuildingGlass, lobbyBay, nurseryBay } from "./ground-floor-glazing.js";
import { diningTreeWells, diningGalleryLine, diningStoneRoof, diningWindowRoom, diningSouthGallery } from "./east-dining-front.js";
import measuredWindows from "./details/zijingang-windows.json";
import { buildRoofFeatures, isGateHouse, roofSurvey } from "./roof-survey.js";
import { MeshDraft } from "./mesh-draft.js";

// The inferred entrance faces the nearest mapped approach. Store the basis in the export.
export function pedestrianSegments(ground, world) {
  const segments = [];
  for (const [type, , coords] of ground?.roads || []) {
    if (["stream", "motorway", "trunk"].includes(type)) continue;
    const pts = coords.map((p) => world(p));
    for (let i = 1; i < pts.length; i++) segments.push([pts[i - 1], pts[i]]);
  }
  return segments;
}
function entrance(edges, roads) {
  let best = 0,
    score = Infinity;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i],
      len = e.a.distanceTo(e.b);
    if (!e.outer || len < 3.4) continue;
    const mid = e.a.clone().lerp(e.b, 0.5);
    for (const [a, b] of roads) {
      const ux = b.x - a.x,
        uz = b.z - a.z,
        t = T.MathUtils.clamp(
          ((mid.x - a.x) * ux + (mid.z - a.z) * uz) / (ux * ux + uz * uz || 1),
          0,
          1,
        );
      const dx = a.x + ux * t - mid.x,
        dz = a.z + uz * t - mid.z;
      const dist = Math.hypot(dx, dz);
      if (dx * e.nx + dz * e.nz < -0.2) continue;
      const rank = dist + 5 / Math.max(1, len - 3) - (len > 7 ? 2 : 0);
      if (rank < score) {
        best = i;
        score = rank;
      }
    }
  }
  if (score === Infinity)
    best = edges.reduce(
      (idx, e, i) =>
        e.outer && e.a.distanceTo(e.b) > edges[idx].a.distanceTo(edges[idx].b)
          ? i
          : idx,
      0,
    );
  return best;
}
// Register the visible frontage to its wall segment. A building can turn a
// corner behind the front, so the treatment must not wrap every elevation.
function surveyedEdge(front, edges, world) {
  if (!front) return -1;
  const [a, b] = front.ends.map((p) => world(p));
  const axis = b.clone().sub(a).normalize(),
    mid = a.clone().lerp(b, 0.5);
  let best = -1,
    rank = Infinity;
  edges.forEach((e, i) => {
    if (!e.outer || 0.5 * e.nx + 0.866 * e.nz < 0.12) return;
    const delta = e.b.clone().sub(e.a),
      length = delta.length();
    if (length < Math.max(3, a.distanceTo(b) * 0.24)) return;
    const alignment = Math.abs(delta.normalize().dot(axis));
    if (alignment < 0.82) return;
    const t = T.MathUtils.clamp(mid.clone().sub(e.a).dot(delta), 0, length);
    const score =
      e.a.clone().addScaledVector(delta, t).distanceTo(mid) +
      (1 - alignment) * 20;
    if (score < rank) {
      rank = score;
      best = i;
    }
  });
  return best;
}
export function ordinaryBuilding(
  f,
  group,
  context,
  world,
  plane,
  parts,
  height,
  roof,
  tracedWing = null,
) {
  const design = context.key === "zjg" ? eastDesign(f) : null;
  const survey = tracedWing ? null : roofSurvey(f),
    greenhouse = !!survey?.eaveHeight,
    gate = isGateHouse(f);
  const dorm =
      /宿舍|学园|公寓|^(翠柏|丹阳|紫云|蓝田|青溪|白沙|银泉|玉湖|澄月).+幢/.test(
        f.name,
      ),
    lab = /实验|试验|中心|科研|厂|仓库|配电/.test(f.name),
    west = f.at[0] < 0,
    brick = west ? 0xa87360 : lab ? 0xb8afa0 : dorm ? 0xc5a283 : 0xc7bda6,
    rows = tracedWing?.levels || (greenhouse || gate ? 1 : f.floors || 3),
    windows = lab ? 0x557079 : dorm ? 0x596b66 : 0x576b6e;
  const d = new MeshDraft((x, y, z) => new T.Vector3(x, y, z));
  const south = f.id === "711" ? diningGalleryLine(parts[0],world) : null;
  const clearGlass=new BuildingGlass();
  if (south) diningTreeWells(d);
  if (survey) {
    const roofRecord = south ? { ...survey, features:survey.features.map(feature =>
      feature.kind==="terrace" ? {...feature,rings:diningStoneRoof(feature.rings,south,world)} : feature) } : survey;
    buildRoofFeatures(roofRecord, d, world, height);
    group.userData.roofSurvey = "ZJU IMAP zijingang, hand-traced";
    group.userData.roofFeatures = survey.features.map((p) => p.kind);
  }
  if (gate || greenhouse) group.userData.heightBasis = "one_storey_schematic";
  const edges = [];
  for (const rings of parts) {
    const top = new T.Mesh(
      plane(south ? diningStoneRoof(rings,south,world) : rings),
      context.mat(survey?.roofColor ?? roof, false),
    );
    top.position.y = height + 0.36;
    top.name = "屋面";
    top.userData = { id: f.id };
    group.add(top);
    context.pickables.push(top);
    for (const [n, ring] of rings.entries()) {
      const pts = ring.map((p) => world(p)),
        ccw = T.ShapeUtils.area(pts.map((p) => new T.Vector2(p.x, -p.z))) > 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1],
          b = pts[i],
          len = a.distanceTo(b);
        if (len < 0.04) continue;
        const sign = (n === 0 ? 1 : -1) * (ccw ? 1 : -1);
        const measure =
          n === 0
            ? measuredWindows[f.id]?.find(
                (v) =>
                  v.a[0] === ring[i - 1][0] &&
                  v.a[1] === ring[i - 1][1] &&
                  v.b[0] === ring[i][0] &&
                  v.b[1] === ring[i][1],
              )
            : null;
        edges.push({
          a,
          b,
          measure,
          nx: (-(b.z - a.z) / len) * sign,
          nz: ((b.x - a.x) / len) * sign,
          outer: n === 0,
        });
      }
    }
  }
  if (!edges.length) return;
  const mappedDoor = f.id === "711" ? diningDoor(edges) : null;
  const portal = mappedDoor?.index ?? entrance(edges, context.approaches);
  const dormEnd=dormStairEnd(design,edges,portal);
  const frontIndex = surveyedEdge(survey?.front, edges, world);
  if (frontIndex >= 0) group.userData.visibleFront = survey.front.kind;
  for (const [i, e] of edges.entries()) {
    const length = e.a.distanceTo(e.b),
      ux = (e.b.x - e.a.x) / length,
      uz = (e.b.z - e.a.z) / length;
    const pt = (u, y, v = 0) => [
      e.a.x + u * ux + v * e.nx,
      y,
      e.a.z + u * uz + v * e.nz,
    ];
    if (i===dormEnd) {
      dormEndWall(d.local((x,y,z)=>pt(x,y,-z)),design,length,height+.36,rows);
      continue;
    }
    // Only the long outer runs of East III carry the photographed open white
    // roof frame. End it short of a corner; the two mapped courts stay cut out.
    if (f.id === "939" && e.outer && length > 52) {
      const deck=d.local((x,y,back)=>pt(x,y,-back)), floor=height+.36, head=floor+2.85;
      const x0=2.4, x1=length-2.4, bays=Math.max(3,Math.round((x1-x0)/5.5));
      for(const v of [.45,3.95]) {
        deck.box("东三顶层架空横梁",0xd8d6c9,x0-.18,x1+.18,head-.37,head,v-.20,v+.20);
        for(let j=0;j<=bays;j++) {
          const x=x0+(x1-x0)*j/bays;
          deck.box("东三白色格架立柱",0xd5d2c6,x-.21,x+.21,floor,head,v-.20,v+.20);
        }
      }
      for(let i=0;i<=bays*4;i++){
        const x=x0+(x1-x0)*i/(bays*4);
        deck.box("开敞露台遮阳格梁",0xbcc0b7,x-.10,x+.10,head-.15,head+.06,.18,4.24);
      }
    }
    const face = (name, color, u, U, y, Y, v = 0) =>
      d.quad(name, color, pt(u, y, v), pt(U, y, v), pt(U, Y, v), pt(u, Y, v));
    if (south && e.outer && e.a.distanceTo(south.east)<.02 && e.b.distanceTo(south.west)<.02) {
      diningSouthGallery(d.local((x,y,z)=>pt(x,y,-z)),length,height,clearGlass);
      continue;
    }
    const northRoom = !!mappedDoor && i===portal;
    const front = i === frontIndex ? survey.front : null;
    const wall = new T.Color(
      front?.wall ??
        (greenhouse
          ? 0xabb6ad
          : (e.measure?.wall ?? design?.wall ?? (f.id === "711" ? 0xdbd8cc : brick))),
    )
      .multiplyScalar(0.82 + 0.13 * e.nx + 0.055 * e.nz)
      .getHex();
    const bays = Math.max(
        1,
        Math.floor(length / (greenhouse ? 2.8 : dorm ? 3.6 : lab ? 6.3 : 4.8)),
      ),
      span = length / bays;
    if (length < 2 && i !== portal) {
      face("实体外墙", wall, 0, length, 0.36, height + 0.36);
      continue;
    }
    if (front) {
      for (let floor = 1; floor < rows; floor++) {
        const y = 0.36 + (height * floor) / rows;
        const depth = front.kind === "screen" ? 0.66 : 0.22;
        d.quad(
          "层间横向挑板",
          0xa49c91,
          pt(0, y),
          pt(length, y),
          pt(length, y, depth),
          pt(0, y, depth),
        );
        face(
          "挑板前缘",
          front.kind === "screen" ? 0x706d6f : 0xb1a89a,
          0,
          length,
          y - 0.16,
          y,
          depth,
        );
        if (front.kind === "screen") {
          face("阳台下栏板", 0x817a76, 0, length, y, y + 0.43, depth);
          face("阳台上扶栏", 0x555a59, 0, length, y + 0.93, y + 1.01, depth);
          for (let j = 0; j <= bays; j++) {
            const u = Math.min(length - 0.09, j * span);
            face("阳台栏架", 0x686965, u, u + 0.085, y + 0.4, y + 0.96, depth);
          }
        }
      }
      if (front.kind === "fins") {
        for (let j = 1; j < bays; j++) {
          const u = span * j;
          d.quad(
            "立面通高窗肋",
            0x99968e,
            pt(u, 0.36),
            pt(u, 0.36, 0.4),
            pt(u, height + 0.36, 0.4),
            pt(u, height + 0.36),
          );
        }
      }
    }
    const cuts =
      e.measure?.openings.map(([l, r]) => [l * length, r * length]) || [];
    if (cuts.length) {
      group.userData.measuredFacadeCount =
        (group.userData.measuredFacadeCount || 0) + 1;
      // Complete the unobserved ends at the default spacing, keeping measured openings at their own positions.
      const endRuns = (left, right) => {
        const runs = [],
          count = Math.floor((right - left) / span);
        for (let j = 0; j < count; j++) {
          const w = (right - left) / count;
          runs.push([left + (j + 0.2) * w, left + (j + 0.8) * w]);
        }
        return runs;
      };
      const merged = [
        ...endRuns(0, cuts[0][0] - 0.6),
        ...cuts,
        ...endRuns(cuts.at(-1)[1] + 0.6, length),
      ];
      cuts.splice(0, cuts.length, ...merged);
    } else {
      const pad = greenhouse
        ? Math.min(0.085, span / 8)
        : Math.min(0.95, span * (dorm ? 0.18 : lab ? 0.105 : 0.17));
      for (let j = 0; j < bays; j++)
        cuts.push([j * span + pad, (j + 1) * span - pad]);
    }
    const doorIndex =
      mappedDoor && i === portal
        ? cuts.reduce(
            (best, [lo, hi], j) =>
              Math.abs((lo + hi) / 2 - mappedDoor.station) <
              Math.abs((cuts[best][0] + cuts[best][1]) / 2 - mappedDoor.station)
                ? j
                : best,
            0,
          )
        : Math.floor(cuts.length / 2);
    if (northRoom) diningWindowRoom(d.local((x,y,z)=>pt(x,y,-z)),length,cuts,doorIndex,.36+height/rows);
    const streetFloor=streetFloorType(f.id,e,length), firstCeiling=.36+height/rows;
    if(streetFloor) drawStreetFloor(d.local((x,y,back)=>pt(x,y,-back)),streetFloor,length,cuts,
      i===portal?doorIndex:-1,firstCeiling);
    for (let bay = 0; bay < cuts.length; bay++) {
      const [a, b] = cuts[bay],
        left = bay ? (cuts[bay - 1][1] + a) / 2 : 0,
        right = bay < cuts.length - 1 ? (cuts[bay + 1][0] + b) / 2 : length;
      const doorBay = !tracedWing?.raised && i === portal && bay === doorIndex;
      face("墙垛", wall, left, a, streetFloor?firstCeiling:0.36, height + 0.36);
      face("墙垛", wall, b, right, streetFloor?firstCeiling:0.36, height + 0.36);
      for (let row = streetFloor?1:0; row < rows; row++) {
        const base = 0.36 + (height * row) / rows,
          ceiling = 0.36 + (height * (row + 1)) / rows,
          isDoor = doorBay && row === 0;
        if (f.id === "711" || f.id === "714" || f.id === "922")
          campusStreetBay(d, f, e, cuts[bay], row, base, ceiling, isDoor);
        const low =
            base + (isDoor ? 0 : northRoom && row===0 ? .38 : greenhouse ? 0.36 : dorm ? 0.98 : 0.77),
          high = ceiling - (greenhouse ? 0.16 : isDoor ? 0.37 : 0.52),
          inset = eastInset(design,isDoor,e.outer,length);
        eastBay(d,design,{pt,a,b,left,right,base,ceiling,row,isDoor,length,outer:e.outer,inset});
        if (!isDoor) face("窗下墙", wall, a, b, base, low);
        face("过梁", wall, a, b, high, ceiling);
        // The opening is a hole in the outer wall, with reveals and recessed glazing.
        for (const u of [a, b])
          d.quad(
            "门窗侧壁",
            0x8e8779,
            pt(u, low),
            pt(u, low, -inset),
            pt(u, high, -inset),
            pt(u, high),
          );
        d.quad(
          "门窗上壁",
          0x8e8779,
          pt(a, high),
          pt(b, high),
          pt(b, high, -inset),
          pt(a, high, -inset),
        );
        d.quad(
          "窗台与门槛",
          0xbcb5a5,
          pt(a, low),
          pt(b, low),
          pt(b, low, -inset),
          pt(a, low, -inset),
        );
        // A clear lower sash opens the sightline into the continuous dining room.
        // The muted upper transom still reads as glazing from across the street.
        if (northRoom && row===0 && !isDoor) {
          face("北侧餐窗上亮",0x92aaa4,a,b,high-.48,high,-inset);
          clearGlass.pane("北侧临窗餐位玻璃",0xaccbca,.13,
            [pt(a,low,-inset),pt(b,low,-inset),pt(b,high-.48,-inset),pt(a,high-.48,-inset)]);
        }
        else if (greenhouse && !isDoor) {
          clearGlass.pane("温室透光侧窗",0x9bbec0,.21,[pt(a,low,-inset),pt(b,low,-inset),pt(b,high,-inset),pt(a,high,-inset)]);
          // The long eave has room for a bench; leave doors and narrow end bays clear.
          if(row===0 && length>20 && bay>0 && bay<cuts.length-1)
            nurseryBay(d,(x,y,z)=>pt(x,y,-z),bay,a,b,low,high);
        }
        else if (isDoor && !mappedDoor && !greenhouse && !gate && b-a>1.65 && high-low>2.0) {
          lobbyBay(d,clearGlass,(x,y,z)=>pt(x,y,-z),a,b,low,high,inset);
        }
        else face(
          isDoor ? "内退入口门" : "窗玻璃",
          isDoor
            ? 0x364d50
            : greenhouse
              ? 0x91b3b7
              : (e.measure?.glass ?? design?.glass ?? windows),
          a,
          b,
          low,
          high,
          -inset,
        );
        const count = lab ? 3 : 2;
        for (let j = 1; j < count; j++) {
          const mid = a + ((b - a) * j) / count;
          face(
            isDoor ? "门框" : "竖窗框",
            0x8c9994,
            mid - 0.045,
            mid + 0.045,
            low,
            high,
            -inset + 0.035,
          );
        }
        if (!dorm || isDoor)
          face(
            "横窗框",
            0x909a91,
            a,
            b,
            high - 0.52,
            high - 0.45,
            -inset + 0.04,
          );
        if (isDoor && mappedDoor) diningPorch(d, pt, (a + b) / 2, right - left);
        if (isDoor) {
          if (!mappedDoor)
            d.quad(
              "入口雨棚",
              0xab9f88,
              pt(left, high + 0.24, -0.1),
              pt(right, high + 0.24, -0.1),
              pt(right, high + 0.17, 1.55),
              pt(left, high + 0.17, 1.55),
            );
          for (const side of [-1, 1]) {
            const mid = (a + b) / 2 + side * 0.15;
            d.rod(
              "门把",
              0xc0aa83,
              pt(mid, 1.3, -inset + 0.1),
              pt(mid, 1.85, -inset + 0.1),
              0.043,
            );
          }
          d.quad(
            "入口铺石",
            0xc8bdab,
            pt(a, 0.39, -inset),
            pt(b, 0.39, -inset),
            pt(b + 0.3, 0.39, 1.6),
            pt(a - 0.3, 0.39, 1.6),
          );
        }
      }
    }
  }
  group.userData.entranceBasis = mappedDoor
    ? "campus_walkway_arrival_711"
    : "inferred_from_nearest_mapped_approach";
  d.finish(group, context, f);
  clearGlass?.finish(group,context,f);
}
