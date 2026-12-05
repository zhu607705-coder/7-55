import eastDiningPlaza from "./details/east-dining-plaza.json";
import * as T from "three";
import { pavingMaterial, pavingRepeatDepth, pavingUVs } from "./street-paving.js";
import { connectCarriageways, connectPaving, pavingFrame, pavingInset, samplePavingApron, trimRoadSurface } from "./paving-runs.js";
import { hillHeight, onHillBounds } from "./landscape.js";
import { eastGarageGroundOpening } from "./east-teaching.js";
import vectors from "./details/ground.json";
import yuhuCourt from "./details/yuhu-forecourt.json";
import planting from "./details/campus-planting.json";
import physicsGarden from "./details/physics-garden.json";
import { yuhuPoint, courtFloor } from "./yuhu-site.js";

import { yangmingSpan } from "./yangming-bridge.js";
import { gradeBreaks, roadHeight, roadProfile } from "./road-surface.js";
import { addCommutePaint } from "./commute-lanes.js";
import precinct from "./details/qiushi-precinct.json";
import { addNorthWaterfront } from "./qiushi-north.js";
import { addFlcRiverRoads, isFlcCarriageway } from "./flc-river-road.js";
import { walkways } from "./facility-walkways.js";

const cover = {
  water: [0x82b0b3, 0.065, "水域"],
  wood: [0x9bad89, -0.055, "林地"],
  lawn: [0xb2bf96, -0.085, "草地"],
  riverbank: [0xa4b78c, -0.038, "主馆北侧滨水绿地"],
  field: [0xa3b594, -0.025, "运动用地"],
  basketball: [0xc58469, 0.49, "篮球场场坪"],
  "court-apron": [0xa4aba5, 0.11, "楼前铺地"],
  "court-verge": [0xa6b88f, -0.02, "场间绿地"],
  paving: [0xacb3ad, 0.045, "铺装场地"],
};
export const matchedFootprint = (key, id) => vectors[key]?.footprints[id];
export function walkSegments() {
  const vertices = walkways.nodes.map(([x,z]) => new T.Vector3(x,0,z));
  return walkways.roads.flatMap(([kind, bridge, site, ids]) => {
    const clear = site === "qiushi-avenue" || site === "qiushi-sidewalk" || site === "court-frontage"
      ? roadProfile(kind, bridge, site).width / 2 + (site === "qiushi-avenue" ? 1 : 0.5)
      : 0;
    return ids.slice(1).map((id, i) => [vertices[ids[i]], vertices[id], clear, site]);
  });
}
function groundRibbon(path, profile, campus) {
  const terrainHeight = campus === "zjg" && profile.followsHill &&
    path.some(p => onHillBounds(p.x, p.z)) ? hillHeight : null;
  let points = path;
  if (terrainHeight) {
    points = [path[0]];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / 2.25));
      for (let j = 1; j <= n; j++) points.push(a.clone().lerp(b, j / n));
    }
  }
  const alongWalk = profile.finish === "brick" || (profile.finish === "slab" && profile.site.startsWith("frontage-walk/"));
  const paving = alongWalk ? pavingFrame(points, terrainHeight) : null;
  return { points, terrainHeight, paving };
}
function strip(points, width, height, terrainHeight, paving, neighbours=paving?.neighbours) {
  if (paving?.underlap.some(Boolean)) ({ points, paving } = samplePavingApron(points, paving));
  const out = [],
    pairs = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      before = points[i - 1] ?? neighbours?.[0],
      after = points[i + 1] ?? neighbours?.[1];
    const a = p.clone().sub(before ?? p).setY(0).normalize(),
      b = (after ?? p).clone().sub(p).setY(0).normalize();
    if (!before) a.copy(b);
    if (!after) b.copy(a);
    const normal = new T.Vector3(-(a.z + b.z), 0, a.x + b.x).normalize(),
      edge = new T.Vector3(-b.z, 0, b.x);
    normal.multiplyScalar(
      (width * 0.5) / Math.max(0.55, Math.abs(normal.dot(edge))),
    );
    let level = height + p.y;
    if (paving) {
      const station = paving.stations[i], remaining = paving.stations.at(-1) - station;
      // Retain the opposite endpoint even for a connector shorter than the apron.
      const [start, end] = paving.underlap;
      level -= Math.max(pavingInset(start, station, remaining), pavingInset(end, remaining, station));
    }
    pairs.push([
      new T.Vector3(
        p.x + normal.x,
        level + (terrainHeight?.(p.x + normal.x, p.z + normal.z) || 0),
        p.z + normal.z,
      ),
      new T.Vector3(
        p.x - normal.x,
        level + (terrainHeight?.(p.x - normal.x, p.z - normal.z) || 0),
        p.z - normal.z,
      ),
    ]);
  }
  const pattern = [];
  const left = paving?.direction < 0 ? width : 0, right = width - left;
  for (let i = 1; i < pairs.length; i++) {
    const [a, b] = pairs[i - 1],
      [c, d] = pairs[i];
    out.push(...[a, b, c, b, d, c].flatMap((p) => p.toArray()));
    if (paving) {
      const along = (paving.offset + paving.direction * paving.stations[i - 1]) * paving.scale;
      const next = (paving.offset + paving.direction * paving.stations[i]) * paving.scale;
      pattern.push(left,along, right,along, left,next, right,along, right,next, left,next);
    }
  }
  if (paving) out.paving = pattern;
  return out;
}

// The two north-library traces converge and then diverge. Give their shared
// asphalt to the through road, without narrowing the outside of either street.
function joinLibraryRoads(roads) {
  const through=roads.filter(r=>r.site==="library-north" && !r.bridge);
  for (const frontage of roads.filter(r=>r.site==="library-frontage")) {
    for (const [part,extra,lift] of [["wearing",0,0],["base",.46,-.063]]) {
      const stripOf=r=>strip(r.points,r.profile.width+extra,r.profile.height+lift,null,null,r.neighbours);
      const mask=[];
      for (const road of through) {
        const coords=stripOf(road), grade=road.profile.height+lift;
        for (let i=0;i<coords.length;i+=9) {
          // The bridge and graded approaches can pass above another surface.
          if ([1,4,7].every(k=>Math.abs(coords[i+k]-grade)<1e-6))
            mask.push(...coords.slice(i,i+9));
        }
      }
      frontage[part]=trimRoadSurface(stripOf(frontage),mask);
    }
  }
}
function avenuePaint(path, width, h, add) {
  const white = 0xe7e6da;
  let station = 0;
  for (let i=1; i<path.length; i++) {
    const a = path[i-1], b = path[i], distance = Math.hypot(b.x-a.x,b.z-a.z);
    if (distance < .01) continue;
    const across = new T.Vector3((a.z-b.z)/distance,0,(b.x-a.x)/distance);
    const mark = (offset, start, end, color, stroke) => {
      const p = a.clone().lerp(b,start/distance).addScaledVector(across,offset);
      const q = a.clone().lerp(b,end/distance).addScaledVector(across,offset);
      add(color,strip([p,q],stroke,h+.014));
    };
    mark(0,0,distance,0xd8b972,.17);
    for (const sign of [-1,1]) {
      mark(sign*(width*.5-.27),0,distance,white,.13);
      for (let u=-(station%9); u<distance; u+=9) {
        const start = Math.max(0,u), end = Math.min(u+3.4,distance);
        if (end>start) mark(sign*width*.25,start,end,white,.14);
      }
    }
    station += distance;
  }
}
// At the medical court the mapped street becomes a 1.8 m garden path.
// The stone wings end outside the path, leaving its tread and the junction
// selectable on their original graph records.
function medicalPathThreshold(ids, profile, add) {
  const connector = ids[0] === 2138 && ids[1] === 3108;
  const trail = ids[0] === 3108 && ids[1] === 2736;
  if (!connector && !trail) return;
  const [a,b] = ids.slice(0,2), [x,z] = walkways.nodes[a], [X,Z] = walkways.nodes[b];
  const length = Math.hypot(X-x,Z-z), ux=(X-x)/length, uz=(Z-z)/length;
  const end=connector ? length : 6, wide=roadProfile("minor",false).width/2;
  const narrows=wide-(wide-1.03)*.16;
  for(const side of [-1,1]) {
    const pt=(s,v)=>[x+ux*s-uz*v*side, roadHeight(a,b,s/length,profile)-.012, z+uz*s+ux*v*side];
    const i=pt(0,profile.width/2-.03),j=pt(end,profile.width/2-.03);
    const k=pt(end,connector?narrows:1.03),l=pt(0,connector?wide:narrows);
    add(0xb0a58f,[...i,...j,...k,...i,...k,...l],"slab");
  }
}
function polygon(rings, plane, y) {
  const g = plane(rings);
  const arr = g.attributes.position,
    indices = g.index?.array || Array.from({ length: arr.count }, (_, i) => i),
    out = [];
  for (const i of indices) out.push(arr.getX(i), y, arr.getZ(i));
  g.dispose();
  return out;
}
function plantedMargin(rings, raised, at) {
  const loops = rings.map(ring => ring.slice(0,-1));
  const points = loops.flat().map(p => {
    const v = at(p);
    return [v.x, raised.has(p.join(",")) ? .36 : .14, v.z];
  });
  const projected = loops.map(loop => loop.map(([u,v]) => new T.Vector2(u,v)));
  const triangles = T.ShapeUtils.triangulateShape(projected[0], projected.slice(1));
  return triangles.flatMap(([a,b,c]) => [...points[a],...points[b],...points[c]]);
}
export function reconstructGround(world, key, area, at, plane) {
  const data = vectors[key];
  if (!data) return null;
  const root = new T.Group();
  root.name = "独立地表";
  root.userData = {
    vectorGround: true,
    source: "© OpenStreetMap contributors, OpenMapTiles, OpenFreeMap",
    license: "https://www.openstreetmap.org/copyright",
  };
  const block = new T.Mesh(
    plane(
      key === "zjg"
        ? [area.outline, eastGarageGroundOpening()]
        : [area.outline],
    ),
    world.mat(0xa8b496, false),
  );
  block.position.y = -0.13;
  block.name = "场地基底";
  root.add(block);
  const byColor = new Map(),
    features = new Map(),
    batches = [];
  function register(kind, name, p, source) {
    const id = "v-" + key + "-" + features.size;
    const f = {
      ground: true,
      id,
      kind,
      name,
      at: p,
      polys: [],
      floors: 0,
      source,
      batchParts: [],
    };
    features.set(id, f);
    return f;
  }
  function add(f, color, coords, style = null) {
    if (!coords.length) return;
    const key = style ? color + ":" + style : color;
    if (!byColor.has(key)) byColor.set(key, { color, style, values: [], ranges: [], meters: [] });
    const buf = byColor.get(key);
    const start = buf.values.length / 3;
    for (const v of coords) buf.values.push(v);
    if (coords.paving) for (const v of coords.paving) buf.meters.push(v);
    const previous = buf.ranges[buf.ranges.length - 1];
    if (previous?.id === f.id) {
      previous.count += coords.length / 3;
      return;
    }
    const range = { start, count: coords.length / 3, id: f.id };
    buf.ranges.push(range);
    f.batchParts.push([key, range]);
  }
  // Adjacent tile-water polygons share complete edges. Only exposed edges carry a bank.
  const waterEdges=new Map();
  const edgeKey=(a,b)=>a.toString()<b.toString() ? a+"|"+b : b+"|"+a;
  for(const [kind,rings] of data.areas) if(kind==="water")
    for(const ring of rings) for(let i=1;i<ring.length;i++) {
      const k=edgeKey(ring[i-1],ring[i]);waterEdges.set(k,(waterEdges.get(k)||0)+1);
    }
  for (const [index, [kind,rings]] of data.areas.entries()) {
    const [col, y, label] = cover[kind],
      f = register("cover", data.areaNames?.[index] || label, rings[0][0], data.areaSources?.[index] || "OpenStreetMap");
    f.polys = [rings];
    add(f, col, polygon(rings, plane, y), kind === "paving" || kind === "court-apron" ? "slab" : null);
    if (kind === "water") for(const ring of rings) {
      let run=[];
      const drawRun=()=>{if(run.length>1)add(f,0x849d8b,strip(run,1.2,y+.012));run=[];};
      for(let i=1;i<ring.length;i++) {
        if(waterEdges.get(edgeKey(ring[i-1],ring[i]))>1) {drawRun();continue;}
        if(!run.length)run.push(at(ring[i-1]));
        run.push(at(ring[i]));
      }
      drawRun();
    }
  }
  if (key === "zjg") {
    for (const building of area.objects.filter(f => f.kind === "building" && f.groundParts?.length)) {
      const base = register("cover", building.name + " · 建筑基底", building.at, "浙江大学校园地图与俯视影像，按落地楼翼描绘");
      base.polys = building.groundParts;
      for (const rings of base.polys) {
        add(base, 0xc4bfb9, polygon(rings, plane, .125));
        for (const ring of rings)
          add(base, 0xa6a49e, strip(ring.map(p => at(p)), .18, .137));
      }
    }
  }
  function road(type, bridge, raw, profile, source, path = raw.map(p => at(p)), ribbon = groundRibbon(path, profile, key)) {
    const { width, height: h, name, color } = profile;
    const f = register("route", name, raw[Math.floor(raw.length / 2)], source);
    const { points, terrainHeight, paving } = ribbon;
    if (width >= 4 || bridge) {
      const street = !bridge && type !== "stream" && profile.finish === "asphalt";
      add(
        f,
        type === "stream" ? 0x91a797 : street ? 0x9b9c90 : 0xaeac97,
        ribbon.base ?? strip(points, width + (street ? .46 : 1.15), h - 0.063, terrainHeight, null, ribbon.neighbours),
      );
    }
    const style = profile.finish;
    add(f, color, ribbon.wearing ?? strip(points, width, h, terrainHeight, paving, ribbon.neighbours), style);
    if (profile.site === "qiushi-avenue") {
      avenuePaint(path,width,h,(color, coords) => add(f,color,coords));
    } else if ((width >= 7.4 || (profile.site === "library-north" && bridge)) && type !== "stream") {
      let phase = 0;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i],
          len = a.distanceTo(b);
        if (len < 0.01) continue;
        for (let d = -phase; d < len; d += 10) {
          const s = Math.max(0, d),
            e = Math.min(len, d + 3.5);
          if (e > s)
            add(
              f,
              0xe7ddbf,
              strip(
                [a.clone().lerp(b, s / len), a.clone().lerp(b, e / len)],
                0.22,
                h + 0.015,
              ),
            );
        }
        phase = (phase + len) % 10;
      }
    }
    return f;
  }
  for (const [type, bridge, raw] of data.roads)
    if (key !== "zjg" || type === "stream") road(type, bridge, raw, roadProfile(type, bridge), "OpenStreetMap");
  if (key === "zjg") {
    const roads = [];
    for (const [type, bridge, site, ids] of walkways.roads) {
      // These destinations build their own walk surfaces in the site model.
      if (site === "frontage-crossing" || site.startsWith("zjg-") || site === "chengjun-north" || site === "ancient-library-court") continue;
      const profile = roadProfile(type, bridge, site);
      if(ids[0]===3108 && ids[1]===2736) profile.color=0xa69980;
      const nodes = ids.map(id => new T.Vector3(walkways.nodes[id][0], 0, walkways.nodes[id][1]));
      const raw = nodes.map(({x,z}) => [Math.cos(Math.PI/6)*x-.5*z,Math.SQRT1_2*(-.5*x-Math.cos(Math.PI/6)*z)]);
      const path = [];
      for (let i = 1; i < ids.length; i++) {
        const a = ids[i - 1], b = ids[i];
        const stations = [...gradeBreaks(a, b), 1];
        if (i === 1) stations.unshift(0);
        for (const t of stations) {
          const p = nodes[i - 1].clone().lerp(nodes[i], t);
          p.y = roadHeight(a, b, t, profile) - profile.height;
          path.push(p);
        }
      }
      roads.push({ type, bridge, site, ids, raw, path, profile, ...groundRibbon(path, profile, key) });
    }
    connectCarriageways(roads.filter(r=>!isFlcCarriageway(r.site) && r.site!=="flc-forecourt" && r.site!=="yuhu-court"));
    joinLibraryRoads(roads);
    for (const finish of ["brick", "slab"])
      connectPaving(roads.filter(r => r.paving && r.profile.finish === finish), pavingRepeatDepth(finish));
    addFlcRiverRoads(roads,register,add);
    for (const ribbon of roads) {
      if (isFlcCarriageway(ribbon.site) || ribbon.site === "flc-forecourt" || ribbon.site === "yuhu-court") continue;
      const { type, bridge, site, ids, raw, path, profile } = ribbon;
      const source = site.startsWith("campus-access/") ? "浙江大学校园地图、Esri 航片" :
        site.startsWith("qiushi-precinct/") ? "浙江大学校园地图与庭前实景" : site === "library-north" ? "OpenStreetMap、浙江大学校园地图" :
        ["chengjun", "pavement", "library-frontage", "library-north-turn", "qiushi-avenue", "qiushi-sidewalk", "qiushi-approach", "medical-court", "west-teaching", "east-dining-plaza", "court-aisle", "court-frontage", "field-training", "building-approach"].includes(site)
        ? "浙江大学校园地图铺地" : site === "connection" ? "模型步道衔接" : "校园路网";
      const feature = road(type, bridge, raw, profile, source, path, ribbon);
      medicalPathThreshold(ids,profile,(color,coords,finish)=>add(feature,color,coords,finish));
      const paint = (color, coords) => add(feature, color, coords);
      for (let i = 1; i < ids.length; i++)
        addCommutePaint(ids[i - 1], ids[i], bridge, profile, paint);
      feature.site = site;
      if (site === "physics-garden") feature.ownerBuildingId = "1145";
      if (ids.length === 2 && yangmingSpan(...ids)) feature.ownerBuildingId = "993";
      feature.walkPath = ids;
      if (site === "qiushi-avenue" || site === "qiushi-sidewalk")
        feature.walkPickRadius = Math.max(7, profile.width / 2 + 0.6);
    }
    const plazaRaw = ([x,z]) => [Math.cos(Math.PI/6)*x-.5*z,Math.SQRT1_2*(-.5*x-Math.cos(Math.PI/6)*z)];
    for (const {name,id,owner,ring} of precinct.plazas) {
      const outline=ring.map(plazaRaw), plaza=register("pave",name,outline[0],"浙江大学校园地图与庭前实景");
      plaza.site=id;
      plaza.ownerBuildingId=owner;
      plaza.polys=[[outline.concat([outline[0]])]];
      add(plaza,owner==="1222"?0xbfc0b5:0xc0baac,polygon([outline],plane,.222),"slab");
    }
    const apron = register("pave","东区大食堂南广场",plazaRaw(eastDiningPlaza.lookFrom),"浙江大学校园地图");
    apron.site="east-dining-plaza";
    apron.ownerBuildingId="711";
    const paving = eastDiningPlaza.paving.map(plazaRaw);
    apron.polys=[[paving.concat([paving[0]])]];
    add(apron,0xc3bdad,polygon([paving],plane,.205),"slab");
    const courtRaw = uv => {
      const {x, z} = yuhuPoint(uv);
      return [Math.cos(Math.PI / 6) * x - .5 * z, Math.SQRT1_2 * (-.5 * x - Math.cos(Math.PI / 6) * z)];
    };
    const plaza = register("pave", "玉湖餐厅与尧坤楼之间的广场", courtRaw(yuhuCourt.courtCenter), "浙大校图、餐厅启用实景与航片");
    plaza.site = "yuhu-court";
    plaza.note = "灰石铺面和红色嵌带从西侧进入两栋楼之间，穿过东侧檐廊可到玉石路。树池尺寸、铺地分缝为示意。";
    for (const ring of [yuhuCourt.court, yuhuCourt.eastApron])
      add(plaza, 0x989a98, polygon([ring.map(courtRaw)], plane, courtFloor), "plazaGranite");
    for (const band of yuhuCourt.redBands) {
      add(plaza, 0x985d58, strip(band.map(p => yuhuPoint(p)), 1.85, courtFloor+.012));
    }
    addNorthWaterfront(at,register,add);
    const [west, north, scale] = physicsGarden.frameOrigin;
    for (const bed of physicsGarden.beds) {
      const ring = bed.ring.map(([u,v]) => {
        const x = west + scale*u, z = scale*v - north;
        return [Math.cos(Math.PI/6)*x - .5*z, Math.SQRT1_2*(-.5*x - Math.cos(Math.PI/6)*z)];
      });
      const feature = register("green", bed.name, ring[0], "浙江大学校园地图与正射影像");
      feature.site = "physics-garden";
      feature.ownerBuildingId = "1145";
      feature.polys = [[ring]];
      add(feature, Number.parseInt(bed.fill.slice(1), 16), polygon([ring], plane, .36));
    }
  }
  if (area.roads)
    for (const [width, raw] of area.roads)
      road("service", false, raw, roadProfile("service", false, "", width), "浙大校图人工描线");
  if (key === "zjg") {
    const records = new Map(area.objects.map(f => [f.id,f]));
    const beds = planting.beds.map(([id,rings],i) => {
      const name = records.get(id)?.name || "楼间";
      const bed = register("green", name+"旁绿地", rings[0][0], "浙江大学校园地图绿地轮廓");
      bed.polys=[rings]; bed.ownerBuildingId=id; bed.adjacentBuildings=planting.nearby[i];
      add(bed,0xadbb95,polygon(rings,plane,.12));
      return bed;
    });
    // Relief is representative. The ground footprint follows contiguous dark
    // planting marks and preserves clear gaps underneath adjacent tree crowns.
    for (const [i,caps,margins] of planting.understory) {
      const bed=beds[i], raised=new Set();
      for (const rings of caps) {
        add(bed,0x8ba17f,polygon(rings,plane,.36));
        for (const ring of rings) for (const p of ring) raised.add(p.join(","));
      }
      for (const rings of margins) add(bed,0x94a784,plantedMargin(rings,raised,at));
    }
  }
  for (const [key, buf] of byColor) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(buf.values, 3));
    let groundMaterial = world.mat(buf.color, false);
    if (buf.style) {
      pavingUVs(g, buf.style, buf.meters.length ? buf.meters : null);
      groundMaterial = pavingMaterial(groundMaterial, buf.style);
    }
    const mesh = new T.Mesh(g, groundMaterial);
    mesh.name = "地表几何";
    mesh.userData.vectorBatch = true;
    mesh.geometry.userData.ranges = buf.ranges;
    root.add(mesh);
    world.pickables.push(mesh);
    batches.push([key, mesh]);
  }
  return { root, features, batches: new Map(batches) };
}
export function pickGround(hit) {
  const ranges = hit.object.geometry.userData.ranges;
  if (!ranges) return null;
  const idx = hit.faceIndex * 3;
  let lo = 0,
    hi = ranges.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (ranges[m].start + ranges[m].count <= idx) lo = m + 1;
    else hi = m;
  }
  return ranges[lo]?.id;
}
export function featureMeshes(feature, terrain, override) {
  const group = new T.Group();
  group.name = feature.name + " " + feature.id;
  group.userData = { source: feature.source, id: feature.id };
  for (const [key, { start, count }] of feature.batchParts) {
    const batch = terrain.batches.get(key),
      attr = batch.geometry.attributes.position;
    const sub = new T.BufferGeometry();
    sub.setAttribute(
      "position",
      new T.BufferAttribute(
        attr.array.subarray(start * 3, (start + count) * 3),
        3,
      ),
    );
    const uv = batch.geometry.getAttribute("uv");
    if (!override && uv) sub.setAttribute("uv", new T.BufferAttribute(uv.array.subarray(start * 2, (start + count) * 2), 2));
    group.add(new T.Mesh(sub, override || batch.material));
  }
  return group;
}
export function editableGround(terrain) {
  const root = new T.Group();
  root.name = terrain.root.name;
  root.userData = { ...terrain.root.userData };
  root.add(terrain.root.children[0].clone());
  for (const f of terrain.features.values())
    root.add(featureMeshes(f, terrain));
  return root;
}
