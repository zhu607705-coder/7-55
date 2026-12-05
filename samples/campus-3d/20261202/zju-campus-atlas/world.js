import { yuhuPoint, courtFloor } from "./yuhu-site.js";
import { RideCameraArm } from "./ride-camera.js";
import { hetongCourt } from "./hetong-court.js";
import { buildPhysicsGarden, gardenClear } from "./physics-garden.js";
import physicsGarden from "./details/physics-garden.json";
import yuhuCourt from "./details/yuhu-forecourt.json";
import { streetLeafType } from "./campus-tree-species.js";
import { buildStreetFacility, roadsideTrees, treeClearOfFacility } from "./street-facilities.js";
import { buildStreetVerges } from "./street-verges.js";
import { streetTreeMeshes } from "./street-trees.js";
import { inWestLakeLawn, lawnLevel, westCreekTrees } from "./west-lake-lawn.js";
import { clearFlcRoadTrees } from "./flc-river-road.js";
import roadsideCrowns from "./details/street-canopy.json";
import { canopyOverYard } from "./delivery-crossing.js";
import { streetCasterLayer } from "./street-light.js";
import { createCampusInk } from "./campus-ink.js";
import { buildCommuteDetail } from "./commute.js";
import { clearApproaches, courtTreePoints } from "./entrance-courts.js";
import { expandComponents } from "./mesh-draft.js";
import {
  buildLandscape,
  hillHeight,
  landscapeCanopy,
  precinctTreeClear,
  surveyTrees,
} from "./landscape.js";
import { districtLandmark, stadiumBeds, theatreGarden, constructionBoundary, marineSideGarden } from "./district-landmarks.js";
import { districtCanopy } from "./district-gardens.js";
import { outsideWestLabCourt } from "./west-lab-gardens.js";
import { westGardens } from "./west-gardens.js";
import { eastTeaching, eastTeachingTreeClear } from "./east-teaching.js";
import { buildSports, onMarineCourt } from "./sports.js";
import { buildSupplementaryPlace } from "./supplementary-places.js";
import { refineWest } from "./district-west-models.js";
import { refineMidwest } from "./district-midwest-models.js";
import { refineMideast } from "./district-mideast-models.js";
import { refineEast, eastTracedWings } from "./district-east-models.js";
import { buildRoofFeatures } from "./roof-survey.js";
import { MeshDraft } from "./mesh-draft.js";
import { roofSurvey, isGateHouse, courtyardGround } from "./roof-survey.js";
import { buildWestTeaching, teachingGarden, clearTeachingTrees } from "./west-teaching.js";
import { buildMedical, medicalGarden, outsideMedicalCourt } from "./medical-quadrangle.js";
import { outsideChengjun } from "./chengjun.js";
import { buildVenue, buildWest } from "./venues.js";
import { ordinaryBuilding, pedestrianSegments } from "./facades.js";
import avenue from "./details/qiushi-avenue.json";
import courts from "./details/marine-court-walls.json";
import { pavingMaterial, pavingUVs } from "./street-paving.js";
import { campusRoads } from "./road-surface.js";
import { yuhuCrossingNodes } from "./facility-walkways.js";
import riverRoad from "./details/flc-river-road.json";
import { fromSurvey } from "./survey.js";
import { northAvenueView, onNorthWater } from "./qiushi-north.js";
import vectorData from "./details/ground.json";
import {
  walkSegments,
  reconstructGround,
  matchedFootprint,
  editableGround,
  featureMeshes,
  pickGround,
} from "./ground.js";
import { plantedCourts, authoredDetail } from "./details.js";
import * as T from "three";
import {
  libraryGround, libraryPlantings,
  landmarkParts,
  landmarkPerimeter,
  knownFloors,
  mainLibraryReport,
} from "./landmarks.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import eastDiningPlaza from "./details/east-dining-plaza.json";
import { teachingMedian } from "./east-teaching-street.js";
import { walkways, teachingStreet } from "./facility-walkways.js";
import { rideStreetEdges } from "./ride-street-edges.js";
import { finishBuildingStreet } from "./building-street-fronts.js";

const c = Math.cos(Math.PI / 6),
  s = 0.5,
  k = Math.SQRT1_2;
export function plan([x, y]) {
  return new T.Vector2(c * x - (s * y) / k, s * x + (c * y) / k);
}
function world(p, height = 0) {
  const v = plan(p);
  return new T.Vector3(v.x, height, -v.y);
}
const paints = {
  water: 0x6dadae,
  green: 0x97b383,
  sport: 0x9eb39b,
  pave: 0xd6c8aa,
  bridge: 0xcfaa82,
  planned: 0xe2bb87,
  group: 0xd2c6a8,
  surround: 0xc7c2ae,
};
const roofs = [0xc89672, 0xd4ac89, 0xa3af99, 0xaca488, 0xc6b18d, 0xbf9078];
const viewDirection = new T.Vector3(s, 1, c).normalize();
export function buildingHeight(f) {
  if (isGateHouse(f)) return 3.2;
  if (roofSurvey(f)?.eaveHeight) return roofSurvey(f).eaveHeight;
  return f.kind === "building" ? (knownFloors(f) || 3) * 3.2 : 0;
}
function shape(rings) {
  const sh = new T.Shape(rings[0].map(plan));
  for (const hole of rings.slice(1)) sh.holes.push(new T.Path(hole.map(plan)));
  return sh;
}
function plane(rings) {
  return new T.ShapeGeometry(shape(rings)).rotateX(-Math.PI / 2);
}
function inOutline([x,y], ring) {
  let inside = false;
  for (let i=1;i<ring.length;i++) {
    const [a,b]=ring[i-1], [A,B]=ring[i];
    if ((b>y)!==(B>y) && x<(A-a)*(y-b)/(B-b)+a) inside=!inside;
  }
  return inside;
}
function linePositions(ring, h) {
  return ring.map((p) => world(p, h));
}
function roofTint(f) {
  if (f.id === "830") return 0xc9b395;
  if (f.mapTint != null) return f.mapTint;
  if (/图书|博物/.test(f.name)) return 0xae7357;
  if (/教学|学堂/.test(f.name)) return 0xc18c6b;
  return roofs[Number(f.id) % roofs.length];
}
export class CampusWorld {
  constructor(host, onPick, onFrame, { mapOnly = false } = {}) {
    this.mapOnly = mapOnly;
    this.host = host;
    this.onPick = onPick;
    this.onFrame = onFrame;
    this.renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.setClearColor(0xebe9d9);
    host.append(r.domElement);
    this.scene = new T.Scene();
    this.campusInk = createCampusInk(r);
    this.camera = new T.OrthographicCamera(-500, 500, 500, -500, 0.1, 20000);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, {
      enableDamping: false,
      screenSpacePanning: false,
      minZoom: 0.2,
      maxZoom: 45,
      minPolarAngle: 0.14,
      maxPolarAngle: 1.2,
    });
    this.controls.addEventListener("change", () => this.invalidate());
    this.skyLight = new T.HemisphereLight(0xe6f3fa, 0xa2afba, 1.72);
    this.scene.add(this.skyLight);
    const sun = new T.DirectionalLight(0xfff2dd, 1.72);
    sun.position.set(-400, 750, 200);
    this.scene.add(sun);
    this.sun = sun;
    this.scene.add(new T.AmbientLight(0xffffff, 0.18));
    this.ray = new T.Raycaster();
    this.ndc = new T.Vector2();
    this.size = 1000;
    // Street travel keeps a small lower-screen reserve for the transport bar.
    // The reference pelican scene uses a view offset for the same composition
    // problem. Keep it on the camera projection so world positions and controls
    // retain their existing coordinates.
    this.streetViewShift = 0;
    let down = null;
    let multiple = false;
    let objectPress = false;
    const fingers = new Set();
    const canvas = r.domElement;
    canvas.addEventListener("pointerdown", (e) => {
      fingers.add(e.pointerId);
      if (fingers.size === 1) {
        down = [e.clientX, e.clientY];
        multiple = false;
        objectPress = e.button === 0 && !!this.startObjectPress?.(e);
      } else {
        multiple = true;
        if (objectPress) this.endObjectPress();
      }
    });
    canvas.addEventListener("pointermove", e => {
      if (objectPress && down && Math.hypot(e.clientX-down[0], e.clientY-down[1]) >= 7)
        this.endObjectPress();
    });
    canvas.addEventListener("lostpointercapture", () => {
      if (objectPress) this.endObjectPress();
    });
    canvas.addEventListener("pointercancel", (e) => {
      fingers.delete(e.pointerId);
      down = null;
      if (objectPress) this.endObjectPress();
      objectPress = false;
    });
    canvas.addEventListener("pointerup", (e) => {
      fingers.delete(e.pointerId);
      if (objectPress) {
        this.endObjectPress();
        objectPress = false;
        down = null;
        return;
      }
      if (!down || multiple || e.button !== 0) return;
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5)
        this.pick(e);
      down = null;
    });
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    window.addEventListener("pagehide", e => {
      if (!e.persisted) this.campusInk.dispose();
    });
  }
  followContactShadow(actor, roadLift = () => 0) {
    // The campus has baked architectural shadows. Use a small live shadow map for the moving rig.
    const sun = this.sun, shadow = sun.shadow;
    const lightDirection = sun.position.clone().sub(sun.target.position).normalize();
    const originalSun = sun.position.clone();
    const ground = new T.Mesh(
      new T.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2),
      new T.ShadowMaterial({ color: 0x465365, opacity: 0.33, depthWrite: false }),
    );
    ground.name = "角色在路面的投影";
    ground.receiveShadow = true;
    ground.renderOrder = 2;
    shadow.mapSize.set(512, 512);
    Object.assign(shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 2, far: 13 });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = 0.012;
    shadow.bias = -0.00035;
    this.scene.add(ground, sun.target);
    sun.castShadow = true;
    this.renderer.shadowMap.enabled = true;
    this.updateContactShadow = () => {
      actor.getWorldPosition(ground.position);
      ground.position.y += 0.0035 - roadLift();
      sun.target.position.copy(ground.position);
      sun.target.position.y += 0.72;
      sun.position.copy(sun.target.position).addScaledVector(lightDirection, 8);
    };
    return { dispose: () => {
      this.updateContactShadow = null;
      this.renderer.shadowMap.enabled = false;
      sun.castShadow = false;
      sun.position.copy(originalSun);
      sun.target.position.set(0, 0, 0);
      sun.target.updateMatrixWorld();
      ground.removeFromParent();
      sun.target.removeFromParent();
      ground.geometry.dispose();
      ground.material.dispose();
      shadow.dispose();
      shadow.map = shadow.mapPass = null;
    }};
  }
  enterStreetView(onFoot = false) {
    if(!onFoot) {
      this.rideArm ??= new RideCameraArm(this.buildings);
      this.rideArm.reset();
    }
    this.streetEye = null;
    for (const pin of this.mapPins) pin.visible = false;
    this.atlasView = {
      camera: this.camera,
      background: this.scene.background,
      fog: this.scene.fog,
      minDistance: this.controls.minDistance,
      minPolarAngle: this.controls.minPolarAngle,
      maxPolarAngle: this.controls.maxPolarAngle,
      enableZoom: this.controls.enableZoom,
      maxDistance: this.controls.maxDistance,
    };
    this.eyeLevel = onFoot;
    this.camera = new T.PerspectiveCamera(onFoot ? 65 : 54, 1, onFoot ? 0.075 : 0.12, 1200);
    // Keep on-foot building views centered for their authored façade checks.
    // The lower-screen reserve is needed by the bicycle HUD, which is the
    // composition pattern borrowed from the pelican reference.
    this.streetViewShift = onFoot || this.mapOnly ? 0 : 0.045;
    this.controls.object = this.camera;
    // On foot, rotate around the eye. A tiny fixed arm keeps OrbitControls' touch
    // and cancellation behavior without moving the viewer through a wall.
    this.controls.minDistance = onFoot ? 0.015 : 2.8;
    this.controls.maxDistance = onFoot ? 0.015 : 13;
    this.controls.enableZoom = !onFoot;
    if (onFoot) this.controls.minPolarAngle = 0.48;
    this.controls.maxPolarAngle = onFoot ? 2.58 : Math.PI * 0.514;
    this.scene.background = new T.Color(0xbad7e6);
    this.scene.fog = new T.Fog(0xdbe4e3, 190, 940);
  }
  leaveStreetView() {
    const saved = this.atlasView;
    if (!saved) return;
    this.streetEye = null;
    for (const pin of this.mapPins) pin.visible = !this.groundOnly;
    this.eyeLevel = false;
    this.streetViewShift = 0;
    this.camera = saved.camera;
    this.controls.minPolarAngle = saved.minPolarAngle;
    this.controls.maxPolarAngle = saved.maxPolarAngle;
    this.controls.enableZoom = saved.enableZoom;
    this.atlasView = null;
    this.controls.object = this.camera;
    this.controls.minDistance = saved.minDistance;
    this.controls.maxDistance = saved.maxDistance;
    this.scene.background = saved.background;
    this.scene.fog = saved.fog;
  }
  invalidate() {
    if (this.queued) return;
    this.queued = requestAnimationFrame(() => {
      this.queued = 0;
      if (this.host.hidden) return;
      // A deep 20 km frustum can quantize adjacent ground layers to the same depth on mobile.
      if (this.camera.isOrthographicCamera) {
        const distance = this.camera.position.distanceTo(this.controls.target);
        const elevation = Math.max(0.24, (this.camera.position.y - this.controls.target.y) / distance);
        const slack = (this.size / this.camera.zoom / elevation) * 0.64 + 125;
        this.camera.near = Math.max(0.05, distance - slack);
        this.camera.far = distance + slack;
        this.camera.updateProjectionMatrix();
      }
      clearTimeout(this.gateTimer);
      if(this.gateLampUpdate && !this.groundOnly) {
        const next=this.gateLampUpdate(performance.now());
        // Rendering is otherwise on demand. Refresh only at a phase change, near the gate.
        if(this.controls.target.distanceToSquared(this.gateLocation)<160**2)
          this.gateTimer=setTimeout(()=>this.invalidate(),next+8);
      }
      this.updateContactShadow?.();
      this.streetEye = this.atlasView && !this.eyeLevel
        ? this.rideArm.resolve(this.camera,this.controls.target,performance.now()) : null;
      this.campusInk.render(this.scene, this.streetEye || this.camera, this.sun);
      this.onFrame();
    });
  }
  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.campusInk.resize();
    const cam = this.camera;
    if (cam.isPerspectiveCamera) {
      cam.aspect = w / h;
      if (this.streetViewShift) {
        const shift = w / h < 0.8 ? 0.085 : h < 480 ? 0.075 : this.streetViewShift;
        cam.setViewOffset(w, h, 0, h * shift, w, h);
      } else cam.clearViewOffset();
    }
    else {
      cam.left = (-this.size * w) / h / 2;
      cam.right = -cam.left;
      cam.top = this.size / 2;
      cam.bottom = -cam.top;
    }
    cam.updateProjectionMatrix();
    this.invalidate();
  }
  mat(color, lit = true) {
    const key = color + ":" + lit;
    if (!this.materials.has(key))
      this.materials.set(
        key,
        lit
          ? new T.MeshStandardMaterial({ color, roughness: 1 })
          : new T.MeshBasicMaterial({ color, side: T.DoubleSide }),
      );
    return this.materials.get(key);
  }
  clear() {
    clearTimeout(this.gateTimer);
    this.gateLampUpdate=null;
    if (!this.root) return;
    this.scene.remove(this.root);
    if(this.commute){this.commute.group.removeFromParent();this.commute.dispose();this.commute=null;}
    const mats = new Set(),
      geos = new Set();
    this.root.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) for (const m of [].concat(o.material)) mats.add(m);
    });
    for (const g of geos) g.dispose();
    for (const m of mats) {
      m.map?.dispose();
      m.dispose();
    }
  }
  load(key, area) {
    this.clear();
    this.rideArm = null;
    this.streetEye = null;

    this.detailBounds = new Map();
    this.entranceViews = new Map();
    this.streetApproaches = new Map();
    this.area = area;
    this.key = key;
    this.materials = new Map();
    this.pickables = [];
    this.mapPins = [];
    this.root = new T.Group();
    this.buildings = new T.Group();
    this.buildings.name = area.name + " · 建筑体量";
    this.buildings.userData = {
      mapOrigin: area.origin,
      up: "Y",
      horizontalAxes: "east, -north",
      sourceLayer: "IMAP:hotmap_221027",
      unit: "schematic metre",
    };
    this.root.name = area.name;
    this.root.userData = { ...this.buildings.userData, site: key };
    this.root.add(this.buildings);
    this.scene.add(this.root);
    this.approaches = key === "zjg" ? walkSegments() : pedestrianSegments(vectorData[key], world);
    this.ground = reconstructGround(this, key, area, world, plane);
    if (this.ground) this.root.add(this.ground.root);
    if (key === "zjg") {
      this.root.add(libraryGround(world, (color, lit) => this.mat(color, lit)));
      const forecourt = libraryPlantings(world, this, area.objects.find(f => f.id === "1222"));
      forecourt.traverse(o => { if (o.isMesh) o.layers.enable(streetCasterLayer); });
      this.root.add(forecourt);
    }
    if (key === "zjg") this.root.add(westGardens(this, world));
    if (key === "zjg") this.root.add(plantedCourts(this, world, plane), courtyardGround(area, world, this));

    if (key === "zjg") this.root.add(teachingGarden(this, world, area));
    if (key === "zjg") this.root.add(medicalGarden(this, world, area.objects.find(f => f.id === "1316")));
    if (key === "zjg") this.root.add(buildPhysicsGarden(this));

    if (area.water)
      for (const rings of area.water) {
        const w = new T.Mesh(plane(rings), this.mat(paints.water, false));
        w.position.y = 0.24;
        this.root.add(w);
      }
    this.roofLines = [];
    this.bands = [];
    this.shadowVertices = [];
    this.namedModels = new Map();
    this.modelObjects = new Map();
    for (const f of area.objects) {
      const index = this.buildings.children.length;
      this.feature(f);
      if (key !== "zjg" || f.kind !== "building") continue;
      const model = this.buildings.children[index];
      if (!model) continue;
      const detail = model.userData.architecture || refineWest(f,model,this,world) || refineMidwest(f,model,this,world)
        || refineMideast(f,model,this,world) || refineEast(f,model);
      if (detail) {
        this.modelObjects.set(f.id,model);
        model.userData.atlasId = f.id;
        model.userData.architecture = detail;
        this.namedModels.set(f.id, detail);
        this.detailBounds.set(f.id, new T.Box3().setFromObject(model));
        finishBuildingStreet(f, model, this);
      }
    }
    const facadeStart = this.root.children.length;
    let footprints;
    const avenueTrees=[];
    if (key === "zjg") {
      footprints=area.objects.filter(f=>f.kind==="building").flatMap(f=>(f.groundParts?.length?f.groundParts:f.polys).map(poly=>{
        const rings=poly.map(r=>r.map(p=>{const q=world(p);return [q.x,q.z];}));
        const xs=rings[0].map(p=>p[0]), zs=rings[0].map(p=>p[1]);
        return {x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs),
          contains:(x,z)=>inOutline([x,z],rings[0]) && !rings.slice(1).some(r=>inOutline([x,z],r))};
      }));
      this.root.add(rideStreetEdges(footprints,avenueTrees), teachingMedian(walkways, teachingStreet), hetongCourt());
    }
    this.lines(this.roofLines, 0x827863, 0.7);
    this.lines(this.bands, 0x897f6f, 0.55);
    if (this.shadowVertices.length) {
      const g = new T.BufferGeometry();
      g.setAttribute(
        "position",
        new T.Float32BufferAttribute(this.shadowVertices, 3),
      );
      this.root.add(
        new T.Mesh(
          g,
          new T.MeshBasicMaterial({
            color: 0x817f66,
            opacity: 0.23,
            transparent: true,
            side: T.DoubleSide,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          }),
        ),
      );
    }
    if (area.canopy?.length) {
      const trees =
        key === "zjg"
          ? [...area.canopy, ...districtCanopy, ...roadsideCrowns].filter((p) => {
              const { x, z } = world(p);
              return (
                landscapeCanopy(x, z) &&
                eastTeachingTreeClear(x, z) &&
                clearApproaches(x, z)
              );
            })
          : area.canopy;
      if (key === "zjg") {
        const surveyPaths = this.approaches.filter(([, , , site]) => !site?.startsWith("qiushi-precinct/"));
        const clearOfPath = (p, radius) => {
          const point = world(p);
          return !surveyPaths.some(([a, b, clear]) => {
            const dx = b.x-a.x, dz = b.z-a.z;
            const t = T.MathUtils.clamp(((point.x-a.x)*dx+(point.z-a.z)*dz)/(dx*dx+dz*dz || 1),0,1);
            return (point.x-a.x-t*dx)**2 + (point.z-a.z-t*dz)**2 < Math.max(radius, clear) ** 2;
          });
        };
        const free = surveyTrees().filter(p => clearOfPath(p,3.16));
        trees.push(...free);
        for (const { x, z } of courtTreePoints())
          trees.push([c * x - s * z, k * (-s * x - c * z)]);
        this.trees(trees.filter(p => !onNorthWater(p) && outsideChengjun(p) && outsideMedicalCourt(p) && outsideWestLabCourt(p) && clearTeachingTrees(p) && !onMarineCourt(p) && clearOfPath(p,1.35)),footprints,avenueTrees);
      } else this.trees(trees);
    }
    if(key==="zjg"){this.commute=buildCommuteDetail();this.root.add(this.commute.group);this.pickables.push(...this.commute.pickables);}
    this.buildings.traverse(o => {
      if (o.isMesh && !o.material.transparent) o.layers.enable(streetCasterLayer);
    });
    this.upperLayers = [
      this.buildings,
      ...this.root.children.slice(facadeStart),
      ...this.root.children.filter(
        (o) =>
          o.userData.upperLayer ||
          ["road", "pin", "landmark"].includes(o.userData.kind),
      ),
    ];
    this.groundOnly = false;
    this.highlight = null;
    this.overview();
  }
  lines(verts, color, opacity) {
    if (!verts.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    this.root.add(
      new T.LineSegments(
        g,
        new T.LineBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
        }),
      ),
    );
  }
  feature(f) {
    if(f.facility) { buildStreetFacility(f,this,world); return; }
    const mesh = (geometry, material, height, parent) => {
      const obj = new T.Mesh(geometry, material);
      obj.position.y = height;
      obj.userData = {
        id: f.id,
        name: f.name,
        kind: f.kind,
        sourceFloors: f.floors,
      };
      obj.name = f.name + " #" + f.id;
      parent.add(obj);
      this.pickables.push(obj);
      return obj;
    };
    if (this.key === "zjg") {
      const extra = buildSupplementaryPlace(f,this,world);
      if (extra) {
        this.modelObjects?.set(f.id,extra);
        return;
      }
    }
    if (this.key === "zjg" && buildLandscape(f, this)) return;
    if (this.key === "zjg" && f.id === "1335") {
      this.detailBounds.set(f.id, new T.Box3().setFromPoints(f.polys[0][0].map(p=>world(p,.44))));
      return; // The registered road deck carries the selectable Youzhi Bridge surface.
    }
    if (this.key === "zjg" && f.id === avenue.id) {
      const [left, top, step] = avenue.frame;
      const points = avenue.axis.map(([x, y]) => world([left + step * x, top - step * y]));
      this.detailBounds.set(f.id, new T.Box3().setFromPoints(points));
      return; // The road surface itself is selectable.
    }
    if (f.kind === "pin" || f.kind === "landmark" || f.kind === "road") {
      const other = this.key === "other",
        radius = other ? 12 : f.kind === "landmark" ? 3 : 1.8;
      const at = world(f.at);
      const o = mesh(
        new T.CylinderGeometry(radius * 0.72, radius, other ? 9 : 2.2, 6),
        this.mat(f.kind === "landmark" ? 0x92664d : 0xb4a68e),
        other ? 4.5 : 1.3,
        this.root,
      );
      if (this.key === "zjg") { this.mapPins.push(o); o.userData.previewOnly = true; }
      o.position.x = at.x;
      o.position.z = at.z;
      return;
    }
    if (f.kind === "sport" && buildSports(f, this, world, plane)) return;
    const height = buildingHeight(f);
    const group = new T.Group();
    group.name = f.name + " #" + f.id;
    group.userData = {
      source: f.source || "hotmap_221027." + f.id,
      floors: f.floors || null,
      heightBasis: f.floors ? "map_floors_x_3.2" : "assumed_3_floors_x_3.2",
    };
    if (height) this.buildings.add(group);
    if (f.id === "1222") {
      group.userData.heightBasis = "university_opening_report";
      group.userData.aboveGroundFloors = 6;
      group.userData.report = mainLibraryReport;
    }
    if (
      (this.key === "zjg" && buildWestTeaching(f, group, this, world)) ||
      buildMedical(f, group, this, world) ||
      districtLandmark(f, group, this, world) ||
      eastTeaching(f, group, this) ||
      buildVenue(f, group, this, world) ||
      buildWest(f, group, this, world) ||
      authoredDetail(f, group, this, world)
    ) {
      if (f.id === "858") marineSideGarden(f,this,world);
      if (f.id === "742") stadiumBeds(f,this,world);
      if (f.id === "934") theatreGarden(f,this,world);
      if (!height) this.root.add(group);
      const box = new T.Box3().setFromObject(group);
      this.detailBounds.set(f.id, box);
      return;
    }
    this.pickables.push(
      ...landmarkParts(f, group, world, (col, lit) => this.mat(col, lit), this),
    );
    if (f.id === "1222" || f.id === "839") return;
    const footprint =
      height && (f.groundFootprint || matchedFootprint(this.key, f.id));
    if (footprint)
      group.userData.footprint = f.groundFootprint
        ? "Esri World Imagery, approximate building perimeter"
        : "OpenStreetMap matched outline";
    if (height) {
      const wings = this.key === "zjg" && eastTracedWings(f);
      if (wings) {
        for (const wing of wings) {
          const child = new T.Group();
          child.name = wing.name;
          group.add(child);
          if (wing.raised) {
            // The west arm passes over a mapped road. Keep the entire road clearance open.
            child.position.y = 3.85;
            const soffit = new T.Mesh(plane(wing.parts[0]), this.mat(0x9c9c8b, false));
            soffit.position.y = .36;
            soffit.name = "跨路廊底板";
            soffit.userData = {id:f.id,kind:f.kind,name:f.name};
            child.add(soffit);
            this.pickables.push(soffit);
          }
          const levels = wing.levels - Number(!!wing.raised);
          ordinaryBuilding(f,child,this,world,plane,wing.parts,levels*3.2,roofTint(f),{...wing,levels});
        }
        // Keep surveyed rooftop features that still have a supporting wing after retracing.
        const draft = new MeshDraft((x,y,z)=>new T.Vector3(x,y,z));
        for (const feature of roofSurvey(f)?.features || []) {
          const ring = feature.rings[0].slice(0,-1);
          const supported = wings.filter(wing=>ring.every(p=>inOutline(p,wing.parts[0][0])));
          if (!supported.length) continue;
          buildRoofFeatures({features:[feature]},draft,world,Math.max(...supported.map(w=>w.levels))*3.2);
        }
        draft.finish(group,this,f);
        group.userData.heightBasis = "IMAP wings, heights estimated separately";
        return;
      }
      ordinaryBuilding(
        f,
        group,
        this,
        world,
        plane,
        roofSurvey(f)?.footprints || (footprint ? [footprint] : f.polys),
        height,
        roofTint(f),
      );
      if (roofSurvey(f) || isGateHouse(f)) this.detailBounds.set(f.id, new T.Box3().setFromObject(group));
      return;
    }
    if (f.id === "70000083") constructionBoundary(f,this,world);
    const layer = {
      group: 0.04,
      surround: 0.08,
      green: 0.1,
      pave: 0.13,
      sport: 0.16,
      water: 0.19,
      planned: 0.21,
      bridge: 0.32,
    };
    for (const rings of f.polys) {
      const geometry = plane(rings);
      let material = this.mat(paints[f.kind] || 0xc6c0a6, false);
      if (f.kind === "pave") {
        const parking = f.id === "1290";
        const style = parking ? "asphalt" : "slab";
        pavingUVs(geometry, style);
        material = pavingMaterial(this.mat(parking ? 0x959b99 : 0xafb5af, false), style);
      }
      mesh(geometry, material, layer[f.kind] || 0.05, this.root);
    }
  }
  trees(positions,footprints,avenueTrees) {
    // Keep the survey index for crown size, orientation and colour even when a work compound clears a tree.
    const plazaPaving = this.key === "zjg" ? [yuhuCourt.court, yuhuCourt.eastApron].map(ring =>
      [...ring, ring[0]].map(uv => { const p = yuhuPoint(uv); return [p.x, p.z]; })) : [];
    const planted=positions.map((p,seed)=>({base:world(p),seed,r:2.3+(seed%9)*.3,leafType:this.key==="zjg" ? streetLeafType(p,seed) : "broadleaf"}))
      .filter(({base,r})=>this.key!=="zjg" || (!canopyOverYard(base,1.20*r) && !inWestLakeLawn(base.x,base.z)
        && precinctTreeClear(base.x,base.z) && treeClearOfFacility(base.x,base.z,r) && clearFlcRoadTrees(base.x,base.z,.8*r) && gardenClear(base.x,base.z)
        && !plazaPaving.some(ring=>inOutline([base.x,base.z],ring))));
    if(this.key==="zjg") {
      // Facility trees live in the survey module; keep their size unchanged on a reload.
      planted.push(...roadsideTrees.map(t=>({...t})),...avenueTrees);
      const permitted=(x,z,r)=>{
        const raw=[c*x-s*z,k*(-s*x-c*z)],base=new T.Vector3(x,0,z);
        return !canopyOverYard(base,r) && !inWestLakeLawn(x,z) && treeClearOfFacility(x,z,r)
          && clearFlcRoadTrees(x,z,.8*r) && gardenClear(x,z) && clearApproaches(x,z)
          && landscapeCanopy(x,z) && precinctTreeClear(x,z) && eastTeachingTreeClear(x,z) && !onNorthWater(raw) && !onMarineCourt(raw)
          && outsideChengjun(raw) && outsideMedicalCourt(raw) && outsideWestLabCourt(raw) && clearTeachingTrees(raw)
          && !plazaPaving.some(ring=>inOutline([x,z],ring));
      };
      this.root.add(buildStreetVerges({area:this.area,toWorld:world,footprints,planted,permitted}));
      planted.push(...westCreekTrees());
    }
    const meshes = streetTreeMeshes(planted, base => this.key !== "zjg" ? 0 :
      inWestLakeLawn(base.x,base.z) ? lawnLevel(base.x,base.z) : hillHeight(base.x,base.z));
    for (const mesh of meshes) mesh.layers.enable(streetCasterLayer);
    this.root.add(...meshes);
  }
  viewAt(center, span, direction = viewDirection, distance = 6500) {
    this.controls.target.copy(center);
    this.camera.zoom = 1;
    this.size = span;
    this.camera.position.copy(center).addScaledVector(direction, distance);
    this.camera.lookAt(center);
    this.resize();
    this.controls.update();
    this.invalidate();
  }
  focusNorthAvenue() {
    const view = northAvenueView(world);
    const aspect = this.host.clientWidth / Math.max(1,this.host.clientHeight);
    this.viewAt(view.overview, Math.max(183,265/Math.max(.25,aspect)), new T.Vector3(.025,.97,1).normalize(),470);
    return view;
  }
  focusDiningPlaza() {
    const [x,z] = eastDiningPlaza.lookFrom;
    const gaze = new T.Vector3(...eastDiningPlaza.lookToward);
    const crossing = campusRoads.nearest(x,z,.16,e=>e.site==="east-dining-plaza");
    const aspect = this.host.clientWidth / Math.max(1,this.host.clientHeight);
    this.viewAt(gaze,Math.max(112,157/Math.max(.25,aspect)),new T.Vector3(.42,.74,1).normalize(),370);
    return {crossing,gaze};
  }
  focusCourtRoad() {
    const { frame: [west, north, scale], overview, lookFrom, lookToward } = courts.frontage;
    const point = ([u, v], height = 0) => new T.Vector3(west + u*scale, height, v*scale - north);
    const start = point(lookFrom);
    const crossing = campusRoads.nearest(start.x, start.z, 5, edge => edge.site === "court-frontage");
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    this.viewAt(point(overview, 2), Math.max(96, 166 / Math.max(.25, aspect)),
      new T.Vector3(-.48, 1.04, -1).normalize(), 405);
    return { crossing, gaze: point(lookToward) };
  }
  focusFlcRiverRoad() {
    const place = uv => {
      const [x, z] = fromSurvey(riverRoad.frame, uv);
      return new T.Vector3(x, 0, z);
    };
    const west = place(riverRoad.westCross), east = place(riverRoad.eastT);
    const width = west.distanceTo(place(riverRoad.vehicleEnd)) + 72;
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    const center = west.clone().lerp(east, .62);
    this.viewAt(center, Math.max(98, width / Math.max(.25, aspect)),
      new T.Vector3(-.09, .99, 1).normalize(), 480);
    const crossing = campusRoads.nearest(east.x, east.z, 8, edge => edge.site === "flc-riverbank");
    return { crossing, gaze: west };
  }
  focusYuhuCourt(entry = "west") {
    const center = yuhuPoint(yuhuCourt.courtCenter, 6);
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    this.viewAt(center, Math.max(105, 150 / Math.max(.25, aspect)),
      new T.Vector3(1, .72, -.07).normalize(), 520);
    const photo = entry === "photo";
    const start = yuhuPoint(photo ? yuhuCourt.photo.station : yuhuCourt.westEntry);
    // At Yushi Road, use the incoming plaza edge of the actual junction.
    // A nearest-road search could start the rider along the main carriageway instead.
    const crossing = entry === "east"
      ? [yuhuCrossingNodes.at(-2), yuhuCrossingNodes.at(-1), 1]
      : campusRoads.nearest(start.x, start.z, 8, edge => edge.site === "yuhu-court");
    const gaze = yuhuPoint(photo ? yuhuCourt.photo.toward : [438,372], 2.6);
    if(photo) gaze.y = courtFloor + 1.64 + gaze.clone().setY(0).distanceTo(start) * yuhuCourt.photo.rise;
    return { crossing, gaze, horizontalFov: photo ? yuhuCourt.photo.horizontalFov : null };
  }
  focusPhysicsGarden() {
    const [west, north, scale] = physicsGarden.frameOrigin;
    const point = ([u,v], y) => new T.Vector3(west+u*scale, y, v*scale-north);
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    this.viewAt(point(physicsGarden.overview, 1.8), Math.max(55, 80 / Math.max(.25, aspect)),
      new T.Vector3(.68, 1.42, .78).normalize(), 245);
    const start = point(physicsGarden.walkFrom, 0);
    return {
      crossing: campusRoads.nearest(start.x, start.z, 6, edge => edge.site === "physics-garden"),
      gaze: point(physicsGarden.walkToward, 1.35),
    };
  }
  focusWestLakeLawn() {
    const point = (uv, height = 0) => {
      const [x, z] = fromSurvey("lake", uv);
      return new T.Vector3(x, height, z);
    };
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    this.viewAt(point([204, 458], .65), Math.max(148, 224 / Math.max(.25, aspect)),
      new T.Vector3(-.12, .9, 1).normalize(), 520);
    const start = point([84.4, 490]);
    const crossing = campusRoads.nearest(start.x, start.z, 6, e => e.kind === "minor");
    return { crossing, gaze: point([123, 485], .4) };
  }
  focusConstructionSite() {
    const bay = this.commute.delivery.group;
    const center = bay.localToWorld(new T.Vector3(8.8,1.4,0));
    const direction = new T.Vector3(-47.8,36.8,-22).normalize().applyQuaternion(bay.quaternion);
    const aspect = this.host.clientWidth / Math.max(1,this.host.clientHeight);
    this.viewAt(center,Math.max(22,36/Math.max(.25,aspect)),direction,75);
  }
  overview() {
    if (this.key === "other") {
      this.focus(this.area.objects[0]);
      return;
    }
    const b = new T.Box2().setFromPoints(
      this.area.outline.map((p) => new T.Vector2(...p)),
    );
    const mid = b.getCenter(new T.Vector2()),
      ext = b.getSize(new T.Vector2());
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    // Fitting the full east–west span on a phone leaves most of its height empty.
    // Open over the library and lake instead; pinching out still reveals the whole campus.
    if (this.mapOnly && this.key === "zjg" && aspect < .86) {
      const library = this.area.objects.find(f => f.id === "1222");
      const lake = this.area.objects.find(f => f.id === "1317");
      this.viewAt(world(library.at).lerp(world(lake.at), .5), ext.y * .86);
      return;
    }
    this.viewAt(
      world(mid.toArray()),
      Math.max(ext.y, ext.x / Math.max(0.25, aspect)) * 1.12,
    );
  }
  focus(f) {
    if (f.id === "813" && !this.groundOnly) {
      const box = this.detailBounds.get(f.id).clone();
      for (const id of ["zjg-field-bars","zjg-field-climb"]) {
        const bounds=this.detailBounds.get(id);
        if (bounds) box.union(bounds);
      }
      const width=box.max.x-box.min.x, aspect=this.host.clientWidth/Math.max(1,this.host.clientHeight);
      this.viewAt(box.getCenter(new T.Vector3()),Math.max(54,width*1.10/Math.max(.25,aspect)),
        new T.Vector3(.40,.84,1).normalize(),240);
      return;
    }
    const entry = this.entranceViews.get(f.id);
    if (entry) {
      const aspect =
        this.host.clientWidth / Math.max(1, this.host.clientHeight);
      this.viewAt(
        entry.center,
        Math.max(entry.width / aspect, entry.minHeight),
        entry.look,
        entry.distance,
      );
      return;
    }
    const authored = this.detailBounds.get(f.id);
    if (authored) {
      const corners = [];
      for (const x of [authored.min.x, authored.max.x])
        for (const y of [authored.min.y, authored.max.y])
          for (const z of [authored.min.z, authored.max.z])
            corners.push(
              new T.Vector2(c * x - s * z, (-s * x - c * z + y) * Math.SQRT1_2),
            );
      const ext = new T.Box2().setFromPoints(corners).getSize(new T.Vector2()),
        aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
      this.viewAt(
        authored.getCenter(new T.Vector3()),
        Math.max(70, ext.y * 1.45, (ext.x / Math.max(0.25, aspect)) * 1.5),
      );
      return;
    }
    const p = world(f.at);
    const bbox = new T.Box2().setFromPoints(
      f.polys.flat(2).map((v) => new T.Vector2(...v)),
    );
    const size = bbox.getSize(new T.Vector2()),
      aspect = this.host.clientWidth / Math.max(this.host.clientHeight, 1);
    this.viewAt(
      p,
      Math.max(180, Math.max(size.y, size.x / Math.max(0.25, aspect)) * 2.35),
    );
  }
  select(f) {
    if (this.highlight) {
      this.root.remove(this.highlight);
      this.highlight.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      this.highlight = null;
    }
    if (!f) {
      this.invalidate();
      return;
    }
    this.highlight = new T.Group();
    this.highlight.userData.previewOnly = true;
    this.root.add(this.highlight);
    if (f.ground) {
      const m = new T.MeshBasicMaterial({
        color: 0xb97043,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.7,
        depthTest: false,
      });
      const h = featureMeshes(f, this.ground, m);
      h.traverse((o) => (o.renderOrder = 3));
      this.highlight.add(h);
      this.invalidate();
      return;
    }
    if (this.detailBounds.has(f.id) || f.kind === "sport") {
      // Mark the site on the ground; an official hotspot can include height drawn into its outline.
      this.invalidate();
      return;
    }
    const authored = f.groundFootprint?.[0] || landmarkPerimeter(f);
    const rings = authored
      ? [authored]
      : f.polys.length
        ? f.polys.flat()
        : [
            Array.from({ length: 41 }, (_, i) => [
              f.at[0] + Math.cos((i * Math.PI) / 20) * 15,
              f.at[1] + Math.sin((i * Math.PI) / 20) * 11,
            ]),
          ];
    for (const ring of rings) {
      const mat = new T.LineBasicMaterial({
        color: 0xab3f24,
        depthTest: false,
      });
      const line = new T.Line(
        new T.BufferGeometry().setFromPoints(
          linePositions(
            ring,
            authored && f.id === "1222" ? 1.3 : buildingHeight(f) + 1,
          ),
        ),
        mat,
      );
      line.renderOrder = 4;
      this.highlight.add(line);
    }
    this.invalidate();
  }
  showGroundOnly(on) {
    this.groundOnly = on;
    for (const layer of this.upperLayers) layer.visible = !on;
    this.invalidate();
  }
  exportBuilding(id) {
    const source = this.modelObjects.get(id);
    if (!source) throw new Error("Building is unavailable");
    const asset = new T.Group(), local = new T.Group();
    asset.name = source.name;
    local.name = "建筑及所属构件";
    const copy=source.clone();
    copy.visible=true;
    local.add(copy);
    // Independently selectable forecourts and upper-layer stairs still belong
    // with their building when it is exported on its own.
    for (const part of this.root.children) {
      const {ownerBuildingId, id: placeId, kind} = part.userData;
      if (part !== source && (ownerBuildingId === id || (placeId === id && kind === "substructure"))) {
        const extra=part.clone();
        extra.visible=true;
        local.add(extra);
      }
    }
    for (const f of this.ground?.features.values() || []) {
      if (f.ownerBuildingId === id || f.adjacentBuildings?.includes(id)) local.add(featureMeshes(f, this.ground));
    }
    const middle = new T.Box3().setFromObject(local).getCenter(new T.Vector3());
    local.position.set(-middle.x,0,-middle.z);
    asset.userData = {atlasId:id,campusOffset:[middle.x,0,middle.z],unit:"metre"};
    asset.add(local);
    expandComponents(asset,this);
    return asset;
  }
  exportWestTeaching() {
    const district="west-teaching", group=new T.Group(), local=new T.Group();
    group.name="西一、西二、西三教学组团";
    for(const object of [...this.buildings.children,...this.root.children]) {
      if(object.userData.district===district) {
        const copy=object.clone();
        copy.visible=true;
        local.add(copy);
      }
    }
    for(const f of this.ground.features.values()) {
      if(f.site===district) local.add(featureMeshes(f,this.ground));
    }
    // Keep the atlas orientation and ground elevation. An isolated asset has
    // its pivot at the ensemble, so it orbits in place in an ordinary 3D editor.
    const center=new T.Box3().setFromObject(local).getCenter(new T.Vector3());
    local.name="教学楼、树庭与步道";
    local.position.set(-center.x,0,-center.z);
    group.userData={source:"浙江大学紫金港校园地图与校图楼宇照片",campusOffset:[center.x,0,center.z],unit:"metre"};
    group.add(local);
    expandComponents(group,this);
    return group;
  }
  async exportScene() {
    const copy = this.root.clone();
    this.commute?.delivery.parkExport(copy);
    for (const child of [...copy.children]) {
      if (child.userData.previewOnly || !child.visible) copy.remove(child);
      if (child.userData.vectorGround) {
        copy.remove(child);
        copy.add(editableGround(this.ground));
      }
    }
    expandComponents(copy, this);
    return copy;
  }
  zoom(mult) {
    if (this.eyeLevel) {
      this.camera.fov = T.MathUtils.clamp(this.camera.fov / Math.sqrt(mult), 42, 82);
      this.camera.updateProjectionMatrix();
      this.invalidate();
      return;
    }
    if (this.camera.isPerspectiveCamera) {
      const offset = this.camera.position.clone().sub(this.controls.target);
      offset.setLength(T.MathUtils.clamp(offset.length() / mult, this.controls.minDistance, this.controls.maxDistance));
      this.camera.position.copy(this.controls.target).add(offset);
      this.controls.update();
      this.invalidate();
      return;
    }
    this.camera.zoom = T.MathUtils.clamp(this.camera.zoom * mult, 0.2, 45);
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }
  aimAt(e) {
    const r = this.host.getBoundingClientRect();
    this.ndc.set(
      (2 * (e.clientX - r.left)) / r.width - 1,
      1 - (2 * (e.clientY - r.top)) / r.height,
    );
    this.ray.setFromCamera(this.ndc, this.streetEye || this.camera);
  }
  mapHit() {
    const hits = this.ray.intersectObjects(this.pickables, false);
    return hits.find(({ object }) => {
      for (let o = object; o; o = o.parent) if (!o.visible) return false;
      return true;
    });
  }
  pick(e) {
    this.aimAt(e);
    const hit = this.mapHit();
    const pad = this.groundOnly && hit?.object.parent?.userData.groundId;
    this.onPick(hit && (pad || hit.object.userData.id || pickGround(hit)), hit?.point, hit);
  }
  label(f) {
    const box = this.detailBounds.get(f.id);
    const anchor = box
      ? box.getCenter(new T.Vector3())
      : world(f.at, buildingHeight(f) + 3);
    if (box) anchor.y = box.max.y + 2;
    const fixed = this.entranceViews.get(f.id)?.labelAnchor;
    if (fixed) anchor.copy(fixed);
    const pos = anchor.project(this.streetEye || this.camera);
    return [
      ((pos.x + 1) * this.host.clientWidth) / 2,
      ((1 - pos.y) * this.host.clientHeight) / 2 - 9,
      pos.z,
    ];
  }
}
