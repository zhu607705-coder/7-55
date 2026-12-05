import { chosenStudent, chooseStudent } from "../extreme-60/src/studentChoice.js";
import { deliverySite } from "./delivery-crossing.js";
import { teachingNote } from "./west-teaching.js";
import { medicalNote } from "./medical-quadrangle.js";
import { placeName, supplementaryNote, supplementarySource } from "./supplementary-places.js";
import { roofNote, roofSurvey, isGateHouse } from "./roof-survey.js";
import { siteNotes, westNote, venueReports } from "./venues.js";
import { chengjunNote } from "./chengjun.js";
import { detailNote } from "./details.js";
import atlasSource from "./atlas.json";
import { facilityFeatures } from "./street-facilities.js";
import { buildingMapPhoto } from "./building-street-fronts.js";
const atlas = {...atlasSource, zjg:{...atlasSource.zjg, objects:[...atlasSource.zjg.objects,...facilityFeatures]}};
import { CampusWorld, plan } from "./world.js";
import { CampusWalk } from "./walking.js";
import { campusLap } from "./campus-lap.js";
import { ridingNetwork } from "./commute.js";
import { installMapInput } from "./map-input.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

const entry = new URLSearchParams(location.search);
const mapOnly = entry.get("tools") !== "1";
document.documentElement.classList.toggle("map-only", mapOnly);
const atlasBuild = typeof __ATLAS_SOURCE_DIGESTS__ === "undefined" ? null : {
  bundleSha256: new URL(document.currentScript?.src || location.href).searchParams.get("v"),
  sources: __ATLAS_SOURCE_DIGESTS__,
};
const $ = (id) => document.getElementById(id),
  svgNS = "http://www.w3.org/2000/svg";
const kinds = {
  building: "建筑体量",
  water: "水面",
  planned: "规划或在建",
  sport: "运动场地",
  bridge: "桥与连廊",
  landmark: "地标位置",
  group: "组团范围",
  surround: "周边参照",
  green: "绿地",
  pave: "铺装场地",
  pin: "位置记录",
  route: "矢量道路",
  cover: "地表区域",
  road: "道路标注",
};
const featured = {
  zjg: [
    "1222",
    "835",
    "1320",
    "1152",
    "70000083",
    "70000084",
    "813",
    "zjg-field-bars",
    "zjg-field-climb",
    "946",
    "1208",
    "1209",
    "1230",
    "830",
    "1317",
    "zjg-qizhen-shore",
    "871",
    "zjg-nanhua-wetland",
    "zjg-flc",
    "zjg-west-lake-garden",
    "839",
    "712",
    "955",
    "1258",
    "zjg-futsal",
    "zjg-plots",
    "zjg-qingxi-court",
    "zjg-garden-court",
    "zjg-hill",
    "zjg-anzhong-court",
    "zjg-lake-walk",
    "zjg-library-ding",
    "zjg-qiushi-gate",
    "1150",
    "1219",
    "1145",
    "861",
    "70000063",
    "1159",
    "1139",
    "1157",
    "935",
    "936",
    "求是大讲堂",
    "艺术与考古博物馆",
    "紫金港剧场",
    "医学专业图书馆",
  ],
  yq: ["图书馆", "竺可桢像", "永谦活动中心", "第一教学大楼", "邵逸夫体育馆"],
  xx: ["图书馆", "田家炳书院", "教学主楼", "艺术楼"],
  hjc: [
    "华家池",
    "团结馆",
    "民主馆",
    "农耕文化陈列屋",
    "老图书馆",
    "新图书馆",
    "嫘祖馆",
    "神农馆",
  ],
  zj: ["主楼", "钟楼", "图书馆", "小礼堂", "上红房", "白楼"],
  zs: ["图书馆", "启真塔", "海科楼", "近海馆", "行政楼"],
  hn: ["图书馆", "钟楼", "观通书院", "学术大讲堂", "文理楼"],
  yxy: ["图书馆", "科研楼D", "学术交流中心", "体育中心", "行政中心"],
  gcs: ["工4楼", "行政楼", "工教一", "工体馆", "足球场"],
  other: [],
};
featured.zjg.push(...facilityFeatures.filter(f => f.kind !== "sport").map(f => f.id));
const short = (f) => ({ 1222: "主图书馆", 830: "基础图书馆" })[f.id] || placeName(f);
const all = Object.entries(atlas).flatMap(([key, a]) =>
  a.objects.map((f) => ({ key, f })),
);
let key = "zjg",
  area,
  selected = null,
  mode = "model",
  world,
  walk,
  roadStart = null,
  streetEntry = null,
  points = [],
  mapView = null;
const names = { other: "分散地点" };
const nameOf = (k) => names[k] || atlas[k].name;
if (!mapOnly) for (const k of Object.keys(atlas)) $("campus").add(new Option(nameOf(k), k));

function markers() {
  $("labels").replaceChildren();
  const training = selected?.id === "813"
    ? area.objects.filter(f => ["zjg-field-bars","zjg-field-climb"].includes(f.id)) : [];
  const fs = selected
    ? [selected, ...training, ...points.filter((f) => f !== selected)]
    : points;
  const priority = fs.filter(f => ["1152","70000083","70000084"].includes(f.id));
  const usual = fs.filter(f => !priority.includes(f)).slice(0,6);
  for (const f of [...new Set([...(selected ? [selected] : []), ...priority, ...usual])]) {
    const tag = document.createElement("span");
    tag.className = "maplabel";
    tag.textContent = short(f);
    tag.dataset.id = f.id;
    $("labels").append(tag);
  }
}
function layoutLabels() {
  if (mapOnly || !area || mode !== "model" || !world || walk?.active) return;
  const w = $("model").clientWidth,
    h = $("model").clientHeight,
    used = [];
  for (const el of $("labels").children) {
    const f = area.objects.find((f) => f.id === el.dataset.id);
    if (!f) {
      el.hidden = true;
      continue;
    }
    const [x, y, z] = world.label(f);
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.hidden = false;
    const tw = el.offsetWidth,
      th = el.offsetHeight;
    const box = [x - tw / 2 - 4, y - th - 4, x + tw / 2 + 4, y + 4];
    el.hidden =
      z < -1 ||
      z > 1 ||
      box[0] < 3 ||
      box[2] > w - 3 ||
      box[1] < 70 ||
      box[3] > h - 35 ||
      used.some(
        (a) => box[0] < a[2] && box[2] > a[0] && box[1] < a[3] && box[3] > a[1],
      );
    if (!el.hidden) used.push(box);
  }
}
function legend() {
  if (mapOnly) return;
  const entries =
    mode === "map"
      ? []
      : world?.groundOnly && key === "zjg"
      ? [["#c4bfb9", "楼基"], ["#e6ddc8", "通道"], ["#82b0b3", "水域"], ["#a6b88f", "绿地"]]
      : [
          ["#bc896b", "楼体"],
          ["#c5c1ab", "周边"],
          ["#76aaad", "水域"],
          ["#9bb085", "绿地"],
        ];
  $("legend").replaceChildren();
  for (const [color, l] of entries) {
    const span = document.createElement("span"),
      i = document.createElement("i");
    i.style.background = color;
    span.append(i, l);
    $("legend").append(span);
  }
  if (mode === "map") $("legend").textContent = "底图来源　浙江大学校园地图";
  else if (key === "other")
    $("legend").textContent = "分散地点 · 按图层位置标记";
  $("hint").textContent =
    mode === "map"
      ? "拖动平移 · 滚轮缩放"
      : matchMedia("(any-pointer:coarse)").matches
        ? "单指旋转 · 双指缩放平移"
        : "拖动旋转 · 滚轮缩放 · 右键平移";
}
function updateDetail() {
  if (mapOnly) {
    if (mode === "map") drawMark();
    return;
  }
  $("detail").hidden = !selected || !!walk?.active;
  $("exportBuilding").hidden = !world?.modelObjects?.has(selected?.id);
  $("exportTeaching").hidden = !world || !selected || !teachingNote(selected);
  for (const b of $("places").children)
    b.classList.toggle("chosen", b.dataset.id === selected?.id);
  if (selected) {
    const f = selected;
    $("detailKind").textContent = kinds[f.kind] + "　/　" + f.id;
    $("detailName").textContent = placeName(f);
    $("evidence").textContent =
      f.id === "1222"
        ? "校方开馆报道记载地上 6 层、地下 1 层。东庭双山墙的白石遮阳片、门洞与鼎按校图和主馆实景定位。"
        : f.id === "839"
          ? "地图记载 18 层。湖畔圆塔属于图书信息 C 楼，其塔冠与幕墙按底图示意。"
          : f.kind === "building"
            ? f.floors
              ? "地图记载 " + f.floors + " 层 · 示意层高 3.2 米"
              : "校图未收录层数 · 高度按可见体量估算"
            : f.kind === "planned"
              ? "状态沿用官网图层，显示规划范围。"
              : f.kind === "road"
                ? "官网记录的是路名标注位置。"
                : f.kind === "pin"
                  ? "按官方地点定位。"
                  : f.kind === "surround"
                    ? "作为周边定位参照，平面显示。"
                    : f.kind === "group"
                      ? "官网组团范围，分栋记录可另行点选。"
                      : "轮廓或位置取自官方示意图层。";
    if (f.id === "909") $("evidence").textContent = "原校图未记层数，辅楼按临水低楼建模。";
    if (f.id === "1321") $("evidence").textContent = "按浙大校图描绘主馆旁的道路及路口，人行道宽度按图估算。";
    if (f.ground) $("evidence").textContent = "独立几何 · " + f.source;
    if (f.survey) $("evidence").textContent = "";
    const note =
      supplementaryNote(f) || world?.namedModels?.get(f.id) ||
      f.note ||
      teachingNote(f) ||
      medicalNote(f) ||
      roofNote(f) ||
      siteNotes[f.id] ||
      westNote(f) ||
      (f.id === "1262"
        ? "校图名称为网球场，但示意图上画有篮圈。此处按名称绘制网球线，现行用途待核实。"
        : "") ||
      (["958", "959"].includes(f.id) ? "场区有围墙分隔，入口与场间步道连通。门位按校图通道示意。" : "") ||
      (f.id === "955"
        ? "东田径场为天然草内场。两端弯道衔接直道，场内分别建有球门区、罚球区和中圈。"
        : "") ||
      (f.id === "956"
        ? "西田径场为人工草内场。跑道、分道线和足球划线分别建模。"
        : "") ||
      (f.kind === "sport"
        ? "场线和器材分别建模。位置参照校图，比例按运动项目示意。"
        : detailNote(f) ||
          (f.kind === "building" &&
          !world?.detailBounds.has(f.id) &&
          !["839", "1222"].includes(f.id)
            ? "门窗为示意，入口按外墙附近的校园通路推定。"
            : ""));
    if (f.groundParts && !f.floors)
      $("evidence").textContent = "原校图未记层数，建筑高度按可见外形估算。";
    if (roofSurvey(f)?.eaveHeight || isGateHouse(f)) $("evidence").textContent = "按单层示意，檐高为估算值。";
    if (f.id === "zjg-flc") $("evidence").textContent = "校方公布为四层。";
    if (f.id === "813" || f.id === "858") $("evidence").textContent = "单层用房 · 按场边屋面定位";
    if (f.id === "1320") $("evidence").textContent = "北山南坡 · 2013 年落成";
    if (chengjunNote(f)) $("evidence").textContent =
      (f.floors ? "校图记载 " + f.floors + " 层。" : "") + "檐高、门窗分格按校图与组团照片估算。";
    if (f.id === "826")
      $("evidence").textContent = "校图记载两层，试验大厅的檐高按外观估算。";
    if (f.id === "935")
      $("evidence").textContent = "校图标注 8 层，校报记载灯塔高三十余米。";
    if (f.id === "861") $("evidence").textContent = "建工试验厅旁 · 校图定位";

    if (note) {
      if (
        !f.floors &&
        f.kind === "building" &&
        f.id !== "861" && !chengjunNote(f) &&
        (siteNotes[f.id] || westNote(f) || detailNote(f))
      )
        $("evidence").textContent =
          "官网图层未录层数，外形与高度参照校图示意。";
      if (f.id === "1150")
        $("evidence").textContent = "浙大后勤列有一、二层餐厅。檐高和设备尺寸按影像估算。";
      if (f.id === "1219")
        $("evidence").textContent = "校图记载五层。各翼的檐高和背面窗格为估算。";
      const part = document.createElement("span");
      part.style.display = "block";
      part.textContent = note;
      $("evidence").append(part);
      const photo = world?.modelObjects?.get(f.id)?.userData.referencePhoto || buildingMapPhoto(f);
      const source = supplementarySource(f) || photo || f.source || venueReports[f.id] || (world?.namedModels?.has(f.id) ? "https://map.zju.edu.cn/index" : "");
      if (source) {
        const a = document.createElement("a");
        a.href = source;
        a.target = "_blank";
        a.rel = "noopener";
        const photoLabel = source.startsWith("https://map.zju.edu.cn/") ? "校图参考照片 ↗" : "实景参考照片 ↗";
        a.textContent = source === photo ? photoLabel : "资料来源 ↗";
        $("evidence").append(a);
      }
      if (f.id === "813") {
        const nearby = document.createElement("div");
        nearby.className = "nearby-training";
        for (const [id,label] of [["zjg-field-bars","查看单杠区"],["zjg-field-climb","查看攀岩墙"]]) {
          const link=document.createElement("button");
          link.type="button";
          link.textContent=label;
          link.onclick=()=>choose(area.objects.find(site=>site.id===id),true);
          nearby.append(link);
        }
        $("evidence").append(nearby);
      }
    }
  }
  markers();
  world?.select(selected);
  layoutLabels();
  drawMark();
}
function populateAtlasTools(k) {
  $("campus").value = k;
  $("title").textContent = nameOf(k);
  $("stageKicker").textContent =
    k === "other" ? "校外地点索引" : "浙江大学 · 校园空间";
  const b = area.objects.filter((f) => f.kind === "building"),
    known = b.filter((f) => f.floors > 0);
  $("meta").textContent =
    atlasSource[k].objects.length +
    " 条地图记录 · " + (k==="zjg" ? facilityFeatures.length+" 处街景设施 · " : "") +
    b.length +
    " 个楼体" +
    (b.length ? "，其中 " + known.length + " 个有官网楼层。" : "。");
  points = featured[k]
    .map((v) => area.objects.find((f) => f.id === v || f.name === v))
    .filter(Boolean);
  if (!points.length) points = area.objects.slice(0, 12);
  $("places").replaceChildren();
  const unlisted = b.filter(f => !points.includes(f))
    .sort((a,b) => a.name.localeCompare(b.name,"zh-CN",{numeric:true}));
  for (const f of [...points,...unlisted]) {
    const btn = document.createElement("button");
    const repeated = b.some(other => other !== f && other.name === f.name);
    btn.textContent = short(f) + (repeated ? " · " + f.id : "");
    btn.dataset.id = f.id;
    btn.dataset.kind = f.kind;
    btn.onclick = () => choose(f, true);
    $("places").append(btn);
  }
  $("modeMap").disabled = !area.plate;
  $("export").disabled = $("mobileExport").disabled = !b.length || !world;
  $("exportState").textContent = "";
}
function changeCampus(k) {
  if (walk?.active) toggleWalk();
  roadStart = null;
  key = k;
  area = atlas[k];
  selected = null;
  if (!mapOnly) populateAtlasTools(k);
  if (world) {
    $("model").hidden = false;
    world.load(k, area);
  }
  $("officialImage").replaceChildren();
  $("plateError").hidden = true;
  if (area.plate) fullMap();
  else mapView = null;
  setMode(
    world && (!area.plate || mode !== "map")
      ? "model"
      : area.plate
        ? "map"
        : "model",
    false,
  );
  $("failure").hidden = !!world || !!area.plate;
  updateDetail();
}
function choose(f, focus) {
  roadStart = null;
  if (walk?.active) {
    walk.toPlace(f,short(f));
    $("results").hidden = true;
    $("search").value = "";
    $("search").blur();
    return;
  }
  if (
    focus &&
    world?.groundOnly &&
    (f.facility || f.kind === "building" ||
      f.kind === "landmark" ||
      f.id === "zjg-garden-court" || f.id === "zjg-arena-flags")
  )
    setMode("model");
  selected = f;
  if (focus) {
    world?.focus(f);
    if (area.plate) mapFocus(f);
  }
  updateDetail();
  $("results").hidden = true;
  $("search").value = "";
}
function setMode(next, match = true, onlyGround = false) {
  if (next === "map" && !area.plate) return;
  if (walk?.active) toggleWalk();
  $("walkToggle").hidden = $("rideToggle").hidden = !walk || key !== "zjg" || next !== "model" || onlyGround;
  $("studentChoice").hidden = $("walkToggle").hidden || !!walk?.active;
  $("inkStyle").hidden = !world || next === "map";
  if (next === "map" && mode === "model" && match && world) {
    // Reproject the same target into the fixed camera direction of the official illustration.
    const target = world.controls.target;
    const raw = [
      Math.cos(Math.PI / 6) * target.x - 0.5 * target.z,
      (-0.5 * target.x - Math.cos(Math.PI / 6) * target.z + target.y) *
        Math.SQRT1_2,
    ];
    const [px, py] = pixel(raw),
      h = world.size / world.camera.zoom / area.plate[2],
      aspect = $("stage").clientWidth / $("stage").clientHeight;
    setMapView(px, py, h * aspect, h);
  } else if (next === "model" && mode === "map" && match && mapView && world) {
    const [l, t, d] = area.plate;
    const { cx, cy, w, h } = mapView;
    const raw = [l + cx * d, t - cy * d],
      v = world.controls.target.clone();
    v.set(
      Math.cos(Math.PI / 6) * raw[0] - 0.5 * raw[1] * Math.SQRT2,
      0,
      -(0.5 * raw[0] + Math.cos(Math.PI / 6) * raw[1] * Math.SQRT2),
    );
    $("model").hidden = false;
    world.viewAt(
      v,
      Math.max(h, (w * $("stage").clientHeight) / $("stage").clientWidth) * d,
    );
  }
  if (next === "map") loadOfficialTiles();
  mode = next;
  world?.showGroundOnly(onlyGround);
  $("modeGround").disabled = !world || key === "other";
  $("modeGround").setAttribute("aria-pressed", String(onlyGround));
  $("credit").hidden = next === "map" || key === "other";
  $("export").textContent = onlyGround
    ? "↓　导出独立地表 GLB"
    : "↓　导出本区场景 GLB";

  $("model").hidden = mode !== "model";
  $("labels").hidden = mode !== "model" || onlyGround;
  $("paper").hidden = mode !== "map";
  $("mode3d").setAttribute(
    "aria-pressed",
    String(mode === "model" && !onlyGround),
  );
  $("modeMap").setAttribute("aria-pressed", String(mode === "map"));
  if (mode === "model") {
    world?.resize();
    layoutLabels();
  }
  legend();
  drawMark();
}
// Only fetch the university's illustrated tiles when the visitor opens its map.
// The campus model, its ride network and the standalone ground layer are local.
function loadOfficialTiles() {
  const group = $("officialImage");
  if (group.childElementCount && $("plateError").hidden) return;
  group.replaceChildren();
  $("plateError").hidden = true;
  const [left, top, scale, width, height] = area.plate;
  const [ox, oy] = area.origin;
  for (let y = 0; y < height; y += 256) {
    for (let x = 0; x < width; x += 256) {
      const w = Math.min(256, width - x), h = Math.min(256, height - y);
      const west = ox + left + x * scale, north = oy + top - y * scale;
      const params = new URLSearchParams({
        SERVICE: "WMS", VERSION: "1.1.1", REQUEST: "GetMap", LAYERS: key, STYLES: "",
        SRS: "EPSG:32651", BBOX: [west, north - h * scale, west + w * scale, north].join(","),
        WIDTH: String(w), HEIGHT: String(h), FORMAT: "image/png",
      });
      const tile = document.createElementNS(svgNS, "image");
      for (const [name, value] of Object.entries({x, y, width:w, height:h})) tile.setAttribute(name, value);
      tile.addEventListener("error", () => { if (tile.isConnected) $("plateError").hidden = false; }, {once:true});
      tile.setAttribute("href", "https://map.zju.edu.cn/geowebcache/service/wms?" + params);
      group.append(tile);
    }
  }
}
function pixel([x, y]) {
  const [l, t, d] = area.plate;
  return [(x - l) / d, (t - y) / d];
}
function setMapView(cx, cy, w, h) {
  mapView = { cx, cy, w, h };
  $("plate").setAttribute("viewBox", [cx - w / 2, cy - h / 2, w, h].join(" "));
}
function fullMap() {
  const pts = area.outline.map(pixel),
    xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys);
  setMapView((l + r) / 2, (t + b) / 2, (r - l) * 1.12, (b - t) * 1.12);
}
function mapFocus(f) {
  const [x, y] = pixel(f.at),
    pts = f.polys.flat(2).map(pixel),
    xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  const span = Math.max(
    180 / area.plate[2],
    pts.length
      ? Math.max(
          Math.max(...xs) - Math.min(...xs),
          Math.max(...ys) - Math.min(...ys),
        ) * 2.35
      : 0,
  );
  setMapView(x, y, span, span);
}
function drawMark() {
  const g = $("officialMark");
  g.replaceChildren();
  if (!selected || !area.plate) return;
  for (const rings of selected.polys) {
    const p = document.createElementNS(svgNS, "path");
    p.setAttribute(
      "d",
      rings
        .map(
          (r) =>
            r.map((v, i) => (i ? "L" : "M") + pixel(v).join(" ")).join(" ") +
            " Z",
        )
        .join(" "),
    );
    for (const [k, v] of Object.entries({
      fill: "#ce633333",
      "fill-rule": "evenodd",
      stroke: "#a33629",
      "stroke-width": "2",
      "vector-effect": "non-scaling-stroke",
    }))
      p.setAttribute(k, v);
    g.append(p);
  }
  if (!selected.polys.length) {
    const circle = document.createElementNS(svgNS, "circle");
    const [cx, cy] = pixel(selected.at);
    Object.entries({ cx, cy, r: 5, fill: "#a33629" }).forEach(([k, v]) =>
      circle.setAttribute(k, v),
    );
    g.append(circle);
  }
}
function zoom(mult) {
  if (mode === "model") {
    world?.zoom(mult);
    return;
  }
  if (!mapView) return;
  const { cx, cy, w, h } = mapView,
    limit = area.plate[3];
  if ((mult > 1 && w < 15) || (mult < 1 && w > limit * 4)) return;
  setMapView(cx, cy, w / mult, h / mult);
}
function updateStreetActions() {
  const station = walk?.alternateStation;
  $("buildingStation").hidden = !station || !!walk?.pendingStation;
  $("buildingStation").textContent = station === "street" ? "走到沿街视点" : "走近立面";
  const site = walk?.nextTrainingSite;
  $("trainingNext").hidden = !site || (!!walk?.legs && walk.destination === walk.network.places[walk.streetId]);
  $("trainingNext").textContent = site === "zjg-field-climb" ? "去攀岩墙" : "去单杠区";
  if (walk?.riding) $("walkToggle").lastElementChild.textContent = walk.parkedVisit ? "下车去目的地" : "下车步行";
}
function updateTravelControls() {
  const active = !!walk.active, riding = active && walk.riding;
  // Travel is a scenery-first mode. The atlas controls remain available after
  // leaving the route, while the active canvas gets the full width for the
  // road, building frontage, planting and bridges the player is travelling
  // through.
  document.body.classList.toggle("immersive-travel", active);
  $("stage").classList.toggle("walking", active);
  updateStreetActions();
  $("walkBar").hidden = !active;
  $("rideControls").hidden = !riding;
  $("studentChoice").hidden = active || $("walkToggle").hidden;
  $("walkView").hidden = !active;
  $("followStudent").hidden = !active || riding;
  $("followStudent").setAttribute("aria-pressed", String(active && !riding && walk.followingStudent));
  $("walkView").textContent = riding ? (walk.rideMap ? "回到单车" : "看骑行路网") :
    (world.eyeLevel || walk?.followingStudent) ? "俯看路线" : "回到街景";
  $("walkToggle").setAttribute("aria-pressed", String(active && !riding));
  $("rideToggle").setAttribute("aria-pressed", String(riding));
  if (!riding) $("walkToggle").lastElementChild.textContent = active ? "退出步行" : "步行街景";
  $("rideToggle").lastElementChild.textContent = riding ? "退出骑行" : "鹈鹕骑行";
  $("detail").hidden = active || !selected;
  if (!active) world.select(mapOnly ? null : selected);
  legend();
  if (!mapOnly && active) $("hint").textContent = walk.rideMap ? "青线为可骑道路 · 选楼查看目的地" :
    riding ? "按住空格前进 · 左右键转向 · 手机自动前进" : world.eyeLevel ? "拖动环顾 · 点路面前往" : "点路面前往";
}
function toggleWalk(riding = false, initialStop = "near", guided = !selected && (!roadStart || deliverySite.sameEdge(roadStart)), moment = null) {
  if (!walk) return;
  if (walk.active) walk.exit();
  else {
    const place = selected && !selected.ground ? selected : area.objects.find(f => f.id === "1222");
    const p = plan(place.at);
    const gaze = streetEntry && roadStart === streetEntry.crossing ? streetEntry.gaze : null;
    if (!walk.start(place.id, roadStart ? gaze : {x:p.x,z:-p.y}, roadStart, riding, initialStop, guided, moment)) {
      $("hint").textContent = $("walkStatus").textContent;
      return;
    }
    if(!riding && gaze && streetEntry.horizontalFov) {
      // Preserve the pictured horizontal angle in landscape; a phone keeps its usual walk lens.
      const camera=world.camera, a=camera.aspect;
      if(a>=1) camera.fov=2*Math.atan(Math.tan(streetEntry.horizontalFov*Math.PI/360)/a)*180/Math.PI;
      walk.facePoint(gaze.toArray());
    }
    world.select(null);
  }
  updateTravelControls();
}
function travel(riding) {
  if (walk.active && walk.riding !== riding) {
    walk.changeTravelMode();
    updateTravelControls();
  } else toggleWalk(riding);
}
function setInkStyle(on) {
  walk?.setIllustrated(on);
  $("inkStyle").setAttribute("aria-pressed",String(on));
}
$("inkStyle").onclick = () => setInkStyle($("inkStyle").getAttribute("aria-pressed") !== "true");
$("followStudent").onclick = () => {
  walk.setWalkView(walk.followingStudent ? true : "follow");
  updateTravelControls();
};
$("studentChoice").value = chosenStudent();
$("studentChoice").onchange = () => walk?.setStudent(chooseStudent($("studentChoice").value));
$("walkToggle").onclick = () => travel(false);
$("buildingStation").onclick = () => walk?.walkToStation(walk.alternateStation);
$("trainingNext").onclick = () => {
  const place = area.objects.find(f => f.id === walk?.nextTrainingSite);
  if (place) { walk.toPlace(place, place.name); updateStreetActions(); }
};
$("walkView").onclick = () => {
  if (walk.riding) walk.setRideMap(!walk.rideMap);
  else walk.setWalkView(walk.followingStudent ? false : !world.eyeLevel);
  updateTravelControls();
};
$("rideToggle").onclick = () => travel(true);
window.addEventListener("keydown",e => {
  if (e.key==="Escape" && walk?.active && !e.target.closest?.("input,select")) toggleWalk();
  else if (mapOnly && e.key==="Escape" && world) reset();
});
function reset() {
  if (walk?.active) toggleWalk();
  if (mode === "model") world?.overview();
  else if (area.plate) fullMap();
}
$("reset").onclick = reset;
$("zoomIn").onclick = () => zoom(1.45);
$("zoomOut").onclick = () => zoom(1 / 1.45);
$("close").onclick = () => {
  selected = null;
  roadStart = null;
  updateDetail();
};
$("mode3d").onclick = () => setMode("model");
$("modeGround").onclick = () => {
  selected = null;
  roadStart = null;
  updateDetail();
  setMode("model", true, true);
};
$("modeMap").onclick = () => setMode("map");
$("campus").onchange = (e) => {
  changeCampus(e.target.value);
  $("search").value = "";
  $("results").hidden = true;
};
function search() {
  const q = $("search").value.trim().toLowerCase(),
    results = $("results");
  results.replaceChildren();
  results.hidden = !q;
  if (!q) return;
  const items = all.filter(({ f, key: k }) =>
    (
      f.name +
      " " +
      f.id + " " +
      (f.alias || "") +
      " " +
      short(f) +
      " " +
      nameOf(k) +
      " " +
      f.id
    )
      .toLowerCase()
      .includes(q),
  );
  for (const { key: k, f } of items) {
    const btn = document.createElement("button"),
      sub = document.createElement("small");
    sub.textContent = nameOf(k) + " · " + kinds[f.kind] + " #" + f.id;
    btn.append(placeName(f), sub);
    btn.onclick = () => {
      if (key !== k) changeCampus(k);
      choose(f, true);
    };
    results.append(btn);
  }
  if (!items.length) {
    const p = document.createElement("p");
    p.textContent = "没有匹配的地点";
    results.append(p);
  }
}
$("search").oninput = search;
$("search").onfocus = search;
$("search").onkeydown = (e) => {
  if (e.key === "Escape") $("results").hidden = true;
  if (e.key === "Enter") $("results").querySelector("button")?.click();
};
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".search")) $("results").hidden = true;
});
function imagePoint(clientX, clientY) {
  const m = $("plate").getScreenCTM();
  return new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
}
function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j];
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      inside = !inside;
  }
  return inside;
}
function hitMap(e) {
  const p = imagePoint(e.clientX, e.clientY),
    [l, t, d] = area.plate,
    raw = [l + p.x * d, t - p.y * d];
  const hits = area.objects.filter((f) =>
    f.polys.some(
      (rings) =>
        inRing(raw, rings[0]) && !rings.slice(1).some((r) => inRing(raw, r)),
    ),
  );
  hits.sort(
    (a, b) =>
      Number(b.kind === "building") - Number(a.kind === "building") ||
      Math.hypot(a.at[0] - raw[0], a.at[1] - raw[1]) -
        Math.hypot(b.at[0] - raw[0], b.at[1] - raw[1]),
  );
  if (hits[0]) choose(hits[0], false);
}
let drag = null;
const pointers = new Map();
let pinch = 0;
$("paper").addEventListener("pointerdown", (e) => {
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  $("paper").setPointerCapture(e.pointerId);
  if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, moved: false };
  else {
    drag = null;
    const [a, b] = pointers.values();
    pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
});
$("paper").addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId)) return;
  const last = pointers.get(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) {
    const [a, b] = pointers.values();
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch && d) zoom(d / pinch);
    pinch = d;
    return;
  }
  if (!drag) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
  if (drag.moved) {
    const a = imagePoint(...last),
      b = imagePoint(e.clientX, e.clientY);
    setMapView(
      mapView.cx + a.x - b.x,
      mapView.cy + a.y - b.y,
      mapView.w,
      mapView.h,
    );
  }
});
$("paper").addEventListener("pointerup", (e) => {
  if (drag && !drag.moved) hitMap(e);
  pointers.delete(e.pointerId);
  drag = null;
  pinch = 0;
});
$("paper").addEventListener("pointercancel", (e) => {
  pointers.delete(e.pointerId);
  drag = null;
  pinch = 0;
});
$("paper").addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15);
  },
  { passive: false },
);
async function exportModel(scope="campus") {
  if (!world?.buildings.children.length) return;
  const campus = key,
    count = world.buildings.children.length,
    onlyGround = world.groundOnly,
    building = scope === "building" ? selected : null;
  $("export").disabled = $("mobileExport").disabled = $("exportTeaching").disabled = $("exportBuilding").disabled = true;
  $("exportState").textContent = "正在生成场景文件…";
  try {
    const scene = building ? world.exportBuilding(building.id) : scope === "teaching" ? world.exportWestTeaching() : await world.exportScene();
    if (atlasBuild) scene.userData = { ...scene.userData, atlasBuild };
    scene.traverse(node => {
      const { parts, pedalPhase } = node.userData;
      if (pedalPhase !== undefined && parts?.frame && parts.bar && parts.seat) {
        // The editable frame, handlebar and seat already exist as mesh nodes.
        node.userData = { ...node.userData };
        delete node.userData.parts;
      }
    });
    const output = await new GLTFExporter().parseAsync(scene, { binary: true });
    const url = URL.createObjectURL(
        new Blob([output], { type: "model/gltf-binary" }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = building ? "zju-"+campus+"-"+building.id+".glb" : scope === "teaching" ? "zju-west-teaching.glb" : "zju-" + campus + (onlyGround ? "-ground.glb" : "-campus.glb");
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    if (key === campus)
      $("exportState").textContent = building ? "已生成"+building.name+"模型。" : scope === "teaching" ? "已生成西教学组团模型。" : onlyGround
        ? "已生成独立地表。"
        : "已生成场景，含 " + count + " 个建筑对象。";
  } catch (e) {
    if (key === campus) $("exportState").textContent = "导出失败，请重试。";
    console.error(e);
  } finally {
    if (key === campus)
      $("export").disabled = $("mobileExport").disabled = $("exportTeaching").disabled = $("exportBuilding").disabled = false;
  }
}
$("export").onclick = () => exportModel();
$("exportTeaching").onclick = () => exportModel("teaching");
$("exportBuilding").onclick = () => exportModel("building");
$("mobileExport").onclick = () => $("export").click();
try {
  world = new CampusWorld(
    $("model"),
    (id, point, hit) => {
      if (walk?.active && walk.tapBike(world.ray, hit?.distance, mapOnly)) return;
      if (id === "ride-delivery-truck") {
        if (walk?.riding) walk.waitForDelivery();
        else if (!walk?.active) {
          world.focusConstructionSite();
          roadStart = deliverySite.cursor(-35);
        }
        return;
      }
      if (id === "campus-hire-bicycle") {
        if (walk.active) walk.go(world.commute.start, "主图车棚", walk.riding ? undefined : () => travel(true));
        else { roadStart = world.commute.start; toggleWalk(true, "near", true); }
        return;
      }
      const f =
        area.objects.find((o) => o.id === id) ||
        world?.ground?.features.get(id);
      if (walk?.active) walk.tap(point,f,hit);
      else if (f) {
        const path = walk?.roadCursor(point,f,hit);
        if (mapOnly && key === "zjg" && !world.groundOnly && (path || (f.kind === "building" && selected?.id === f.id))) {
          choose(f, false);
          roadStart = path;
          toggleWalk(false);
        } else {
          choose(f, mapOnly && f.kind === "building");
          roadStart = path;
        }
      }
    },
    layoutLabels,
    { mapOnly },
  );
  walk = new CampusWalk(world, $("walkStatus"), $("walkStop"));
  walk.onStreetChange = updateStreetActions;
  walk.onModeChange = updateTravelControls;
} catch (e) {
  $("mode3d").disabled = true;
  $("failure").textContent =
    "此设备无法显示三维模型。";
}
const initial = all.find(({ f }) => f.id === entry.get("place"));
changeCampus(initial?.key || "zjg");
if (world && (entry.get("view") === "ground" || entry.get("layer") === "ground")) setMode("model", false, true);
if (initial) choose(initial.f, true);
else if (entry.get("view") === "qiushi-north" && world && key === "zjg") {
  streetEntry = world.focusNorthAvenue();
  roadStart = streetEntry.crossing;
}
else if (entry.get("view") === "east-dining-plaza" && world && key === "zjg") {
  streetEntry = world.focusDiningPlaza();
  roadStart = streetEntry.crossing;
}
else if (entry.get("view") === "court-road" && world && key === "zjg") {
  streetEntry = world.focusCourtRoad();
  roadStart = streetEntry.crossing;
}
else if (entry.get("view") === "flc-river-road" && world && key === "zjg") {
  streetEntry = world.focusFlcRiverRoad();
  roadStart = streetEntry.crossing;
}
else if (["yuhu-court","yuhu-east","yuhu-photo"].includes(entry.get("view")) && world && key === "zjg") {
  const photo = entry.get("view") === "yuhu-photo" && entry.get("activity") === "street";
  streetEntry = world.focusYuhuCourt(photo ? "photo" : entry.get("view") === "yuhu-east" ? "east" : "west");
  roadStart = streetEntry.crossing;
}
else if (entry.get("view") === "physics-garden" && world && key === "zjg") {
  streetEntry = world.focusPhysicsGarden();
  roadStart = streetEntry.crossing;
}
else if (entry.get("view") === "west-lake-lawn" && world && key === "zjg") {
  streetEntry = world.focusWestLakeLawn();
  roadStart = streetEntry.crossing;
}
else if (entry.get("view") === "worksite" && world?.commute) {
  world.focusConstructionSite();
  roadStart = deliverySite.cursor(-35);
}
if (entry.get("style") === "illustrated" || (mapOnly && !entry.has("style"))) setInkStyle(true);
if (["street","follow"].includes(entry.get("activity")) && key === "zjg" && world && !world.groundOnly) {
  toggleWalk(false, entry.get("side") === "street" ? "street" : "near");
  if (entry.get("activity") === "follow") { walk.setWalkView("follow"); updateTravelControls(); }
}
if (["ride","cycle"].includes(entry.get("activity")) && key === "zjg" && world && !world.groundOnly) {
  const encounter = entry.get("encounter");
  const moment = world.commute.vignettes.entry(encounter);
  if (encounter === "truck") roadStart = deliverySite.cursor(-35);
  else if (moment) roadStart = moment.start;
  const target = area.objects.find(f => f.id === entry.get("to"));
  const lap = entry.get("route") === "campus-loop" && !target && !encounter ? campusLap(ridingNetwork) : null;
  if (lap) roadStart = lap.start;
  const guided = !lap && entry.get("activity") === "ride" && !target && (!initial || initial.f.id === "1222");
  toggleWalk(true, "near", guided, moment);
  if (lap && walk.riding) walk.go(lap.end, "澄月环校一圈", () => {
    walk.say("已绕校一圈，回到澄月");
  }, undefined, lap.legs);
  else if (target && walk.riding) walk.toPlace(target, short(target));
}
if (mapOnly) {
  const status = $("walkStatus");
  status.className = "map-sr-only";
  $("stage").append(status);
  const credit = $("credit");
  $("stage").append(credit);
  const campusSource = document.createElement("a");
  campusSource.href = "https://map.zju.edu.cn/index";
  campusSource.target = "_blank";
  campusSource.rel = "noopener";
  campusSource.textContent = "浙大校图";
  credit.prepend(campusSource, " · ");
  if (mode === "map") credit.replaceChildren(campusSource);
  let creditTimer;
  const showSources = () => {
    clearTimeout(creditTimer);
    credit.hidden = false;
    creditTimer = setTimeout(() => {
      if (!credit.matches(":hover, :focus-within")) credit.hidden = true;
    }, 5500);
  };
  credit.addEventListener("pointerleave", showSources);
  credit.addEventListener("focusout", showSources);
  if (walk) {
    const canvas = world.renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "紫金港校园地图");
    canvas.setAttribute("aria-describedby", "mapDirections");
    const returnToMap = () => {
      if (walk.active) toggleWalk();
      else { selected = null; reset(); showSources(); }
      canvas.tabIndex = 0;
    };
    installMapInput(world, walk, {
      returnToMap, showSources,
      ride: () => { if (key === "zjg" && !world.groundOnly) travel(!walk.riding); },
      walkHere: () => { if (key === "zjg" && !world.groundOnly && (!walk.active || walk.riding)) travel(false); },
    });
  }
  showSources();
}
