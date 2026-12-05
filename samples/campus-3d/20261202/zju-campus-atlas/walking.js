import { illustrateStudent } from "./illustrated-student.js";
import { groundWalk } from "../extreme-60/src/groundWalk.js";
import { person } from "../extreme-60/src/models.js";
import { deliverySite } from "./delivery-crossing.js";
import * as T from "three";
import { hillHeight, onHillBounds } from "./landscape.js";
import { campusRoads as footNetwork, gradeBreaks, roadHeight, roadProfile } from "./road-surface.js";
import { componentAtHit } from "./mesh-draft.js";
import buildingStreets from "./details/building-streets.json";
import precinct from "./details/qiushi-precinct.json";
import facilities from "./details/street-facilities.json";
import { RideEvents } from "./ride-events.js";
import { makeRideMap } from "./ride-map.js";
import { createRideTurns, createRideReversal } from "./ride-turns.js";
import { createBicycleAccess, keyboardRideRoute } from "./ride-network.js";
import { ridePavementHeight, shoulderAtPoint, shoulderSurface } from "./commute-lanes.js";

import {
  ridingNetwork,
  cyclingActor,
  cycleSurface,
  remainingCommute,
  rideStart,
  rideEnd,
} from "./commute.js";
const bicycleAccess = createBicycleAccess(footNetwork, ridingNetwork);
const rideStep = 1 / 60;
const buildingAccess = id => buildingStreets[id]?.near.edge || footNetwork.places[id];
const [diningDoorX, diningDoorZ] = footNetwork.position(footNetwork.places["711"]);
const westLabSite = "zjg-west-lab-court";
const basicLibraryPlaza = "zjg-basic-library-plaza";
const authoredDoors = new Set(["1222","1230","1207","946","1150","1219","830","zjg-flc","823","943","838","1316","1315","910"]);
const trainingTrail = ["813", "zjg-field-bars", "zjg-field-climb"];
const basicLibraryPaving = new Set([
  "基础馆前广场石铺地", "前庭横向分仓石带", "图书馆门前大台阶踏面",
  "林间小庭花岗石铺地", "方格园方石拼花", "方格园浅色石带",
  "方格园中心嵌石", "林间小庭入口石径",
]);
function onBasicLibraryWalk(hit, component) {
  const id = hit?.object?.userData.id;
  return (id === basicLibraryPlaza && basicLibraryPaving.has(component)) ||
    (id === "830" && component === "门厅平台");
}
function onWestLabWalk(hit, component) {
  return hit?.object?.userData.walkSite === westLabSite ||
    (hit?.object?.userData.id === "946" && component === "西四短廊通行地坪");
}
const northPorchEdge = footNetwork.edges.find(edge =>
  edge.site === "chengjun-north" && footNetwork.links[edge.b].size === 1);
const northPorch = northPorchEdge && [northPorchEdge.a, northPorchEdge.b, 1];
const northCourtGround = new Set(["公管北院浅灰石铺地", "北院草地侧砖径", "北院浅石条带", "北院暖褐分带", "北院折角草坪"]);
const libraryCourtPaving = new Set(["古籍馆前庭浅灰石铺面", "古籍馆前庭暖红砖径", "两侧广场红砖回纹"]);
const clamp = T.MathUtils.clamp;
const directions = {
  ArrowUp: [0, 1],
  KeyW: [0, 1],
  ArrowDown: [0, -1],
  KeyS: [0, -1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};
const walkingSpeed = 1.65,
  ridingSpeed = 8.2; // metres per second
const up = new T.Vector3(0, 1, 0);
const angleBetween = (from, to) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Pulling across to the adjacent strip may involve real wheel travel even
// when both contact points project to exactly the same road station.
function shortShoulderTrack(start, end, heading, exitHeading, a, b, from, to) {
  const chord = end.clone().sub(start);
  const direction = Math.atan2(-chord.x, -chord.z);
  if (Math.abs(angleBetween(heading, direction)) > Math.PI * 2 / 3) heading = direction;
  const distance = chord.length();
  const forward = new T.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
  const exitBack = new T.Vector3(Math.sin(exitHeading), 0, Math.cos(exitHeading));
  const nose = start.clone().addScaledVector(forward, Math.min(.85, distance * .32));
  const lateral = Math.abs(chord.x * Math.cos(exitHeading) - chord.z * Math.sin(exitHeading));
  const tail = end.clone().addScaledVector(exitBack, Math.min(2.3, distance * .34 + lateral));
  const curve = new T.CubicBezierCurve3(start, nose, tail, end);
  const length = curve.getLength();
  const headingAt = s => {
    const tangent = curve.getTangentAt(s / length);
    return Math.atan2(-tangent.x, -tangent.z);
  };
  function sample(at) {
    const s = clamp(at, 0, length), u = s / length;
    const lo = Math.max(0, s - .015), hi = Math.min(length, s + .015);
    const curvature = angleBetween(headingAt(lo), headingAt(hi)) / (hi - lo);
    return {position: curve.getPointAt(u), heading: headingAt(s), curvature, cursor: [a, b, from + (to - from) * u]};
  }
  return {length, sample, shortTransfer: true, speedLimit: at => Math.min(1.4, 1.5 / Math.max(.01, Math.abs(sample(at).curvature)))};
}

function pedestrian(sex) {
  const figure = person(undefined, {hero:true, sex});
  const ring = new T.Mesh(
    new T.RingGeometry(0.58, 0.68, 36),
    new T.MeshBasicMaterial({
      color: 0xffde8a,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  figure.add(ring);
  const walk = groundWalk(figure);
  let version;
  return {
    resetWalk: walk.reset,
    get settling() { return walk.settling; },
    figure,
    setIllustrated(on) {
      if (on && !version) version = illustrateStudent(figure);
      version?.set(on);
    },
    dispose() { version?.dispose(); ring.geometry.dispose(); ring.material.dispose(); figure.userData.dispose(); },
    animate(_phase, dt=0, speed=0) { walk.step(speed*dt, dt); },
  };
}

export class CampusWalk {
  setIllustrated(on) {
    this.illustrated=on;
    this.walker.setIllustrated(on);
    this.world.campusInk.setIllustrated(on);
    this.world.invalidate();
  }
  setStudent(sex) {
    if (this.active) return;
    this.studentSex = sex;
    this.preview.remove(this.walker.figure);
    this.walker.dispose();
    this.walker = pedestrian(sex);
    this.walker.setIllustrated(this.illustrated);
    this.actor = this.walker;
    this.preview.add(this.actor.figure);
  }
  constructor(world, status, stop) {
    this.world = world;
    world.startObjectPress = e => {
      if (!this.riding || !this.rideEvents.canPrepareStand) return false;
      world.aimAt(e);
      const limit = world.mapHit()?.distance;
      if (this.actor.controlAt(world.ray, limit) !== "stand" && !this.rideEvents.hit(world.ray, limit))
        return false;
      return this.holdBike(true, "pointer");
    };
    world.endObjectPress = () => this.holdBike(false, "pointer");
    this.status = status;
    this.stop = stop;
    this.network = footNetwork;
    this.walker = pedestrian();
    this.actor = this.walker;
    this.preview = new T.Group();
    this.preview.add(this.actor.figure);
    this.keys = new Set();
    this.virtualSteers = new Map();
    this.touchForwardPointers = new Set();
    this.touchDevice = matchMedia("(any-pointer:coarse)").matches || navigator.maxTouchPoints > 0;
    this.autoForward = false;
    this.autoDriveEnabled = false;
    this.ray = new T.Raycaster();
    this.down = new T.Vector3(0, -1, 0);
    this.cameraOffset = new T.Vector3();
    this.framingArm = new T.Spherical();
    this.rideTarget = new T.Vector3();
    this.cameraLead = new T.Vector3();
    world.controls.addEventListener("start", () => { this.orbiting = true; });
    world.controls.addEventListener("end", () => { this.orbiting = false; });
    // A drag temporarily takes over the gaze. A fresh destination resumes following.
    world.controls.addEventListener("change", () => {
      if (this.rideMap) this.rideMap.update(world, this.actor.figure);
      if ((world.eyeLevel || this.followingStudent) && this.orbiting) this.lookAround = true;
    });
    this.tick = this.tick.bind(this);
    this.installInput();
    this.installRideTouchInput();
    stop.onclick = () => this.cancel("已停在路上");
  }
  say(message) {
    if (this.status.textContent !== message) this.status.textContent = message;
  }
  approachStreet(door, center, id) {
    const [x,z] = footNetwork.position(door);
    const start = this.world.streetApproaches.get(id);
    if (start) {
      const sample = footNetwork.nearest(start.x,start.z,.35);
      if (sample && footNetwork.route(sample,door)) return {sample, aim:this.surface(door)};
    }
    const outward = new T.Vector3(x-center.x,0,z-center.z);
    if (outward.lengthSq()<1) outward.set(.5,0,.87);
    outward.normalize();
    const views = [];
    for (const angle of [.35,-.35,0,.8,-.8,1.35,-1.35,2.15,-2.15,Math.PI]) {
      const side = outward.clone().applyAxisAngle(up,angle);
      const sample = footNetwork.nearest(x+side.x*30,z+side.z*30,20);
      if (!sample) continue;
      const [sx,sz] = footNetwork.position(sample), distance = Math.hypot(sx-x,sz-z);
      if (distance < 12 || distance > 48) continue;
      const route = footNetwork.route(sample,door);
      if (!route) continue;
      const metres = route.reduce((sum,leg) => sum + footNetwork.length(leg),0);
      if (metres > distance*2.5+16) continue;
      const alignment = ((sx-x)*outward.x + (sz-z)*outward.z) / distance;
      const sidePenalty = (1-alignment)*6;
      views.push({sample,score:Math.abs(distance-30)+.16*(metres-distance)+sidePenalty});
    }
    views.sort((a,b)=>a.score-b.score);
    const ray = new T.Raycaster(), face = this.surface(door);
    const interior = this.world.detailBounds.get(id)?.getCenter(new T.Vector3()) || new T.Vector3(center.x,0,center.z);
    this.world.root.updateWorldMatrix(true,true);
    let clear, coveredView;
    for (const {sample} of views) {
      const pos = this.surface(sample).addScaledVector(up,1.64);
      ray.set(pos,up);
      ray.far=28;
      const covered = ray.intersectObjects(this.world.buildings.children,true).some(h=>h.object.isMesh);
      for (const blend of [0,.34,.72]) {
        const aim = face.clone().lerp(interior,blend);
        const distance = Math.hypot(aim.x-pos.x,aim.z-pos.z);
        if (distance<5) continue;
        aim.y = pos.y+.10*distance;
        ray.set(pos,aim.clone().sub(pos).normalize());
        ray.far = Math.min(140,distance+50);
        const hit = ray.intersectObjects(this.world.buildings.children,true).find(h=>h.object.isMesh);
        if (hit?.object.userData.id===id && hit.distance>10) {
          if (!covered) return {sample,aim};
          coveredView ??= {sample,aim};
        }
        if (!clear && (!hit || hit.distance>distance+1)) clear={sample,aim};
      }
    }
    return coveredView || clear;
  }
  start(id, center, roadStart, riding = false, initialStop = "near", guided = false, moment = null) {
    const w = this.world;
    const original = roadStart || (riding ? (guided ? rideStart : buildingAccess(id)) : footNetwork.places[id]);
    const access = riding && bicycleAccess(original);
    if (riding && !access) {
      this.say("这个地点还没有接入校园骑行路线");
      return false;
    }
    const start = original || footNetwork.places["1222"];
    this.riding = riding;
    this.autoForward = riding && this.touchDevice;
    this.autoDriveEnabled = this.autoForward;
    this.touchForwardPointers.clear();
    this.virtualSteers.clear();
    this.transferOffset = null;
    this.rideTrack = null;
    this.reversal = null;
    this.rideStation = 0;
    this.rideGrade = 0;
    this.joinOffset = null;
    this.shoulderOffset = null;
    this.manualDrive = null;
    this.cameraTurnRate = 0;
    this.deliveryFrame = 0;
    this.network = riding ? ridingNetwork : footNetwork;
    this.cursor = riding ? access.curb : start;
    if (riding && !this.cyclist) this.cyclist = cyclingActor(w, this.studentSex, !!moment);
    this.preview.remove(this.actor.figure);
    this.actor = riding ? this.cyclist : this.walker;
    this.preview.add(this.actor.figure);
    if (riding) {
      this.rideEvents = new RideEvents(this.preview, cycleSurface, this.actor, w.commute.delivery);
      this.rideEvents.update(this.cursor, 0);
      this.rideRemainder = 0;
      this.lastRoadPose = this.nextRoadPose = this.displayRoadPose = null;
      if (navigator.userActivation?.isActive) this.rideEvents.sound.unlock();
    }
    this.saved = {
      position: w.camera.position.clone(),
      target: w.controls.target.clone(),
      size: w.size,
      zoom: w.camera.zoom,
      pan: w.controls.enablePan,
      maxPolarAngle: w.controls.maxPolarAngle,
      focus: document.activeElement,
    };
    this.active = true;
    this.phase = 0;
    this.walker.resetWalk();
    this.surfaces = new Map();
    for (const mesh of w.pickables) {
      const id = mesh.userData.id;
      const site = id === "946" ? westLabSite : id === "830" ? basicLibraryPlaza : id;
      if (site?.startsWith("zjg-")) {
        if (!this.surfaces.has(site)) this.surfaces.set(site, []);
        this.surfaces.get(site).push(mesh);
      }
    }
    w.scene.add(this.preview);
    this.streetId = !riding && !roadStart ? id : null;
    this.streetStop = initialStop === "street" ? "street" : "near";
    const station = buildingStreets[this.streetId]?.[this.streetStop];
    const hasStreetApproach = w.streetApproaches.has(id) || w.area.objects.some(f => f.id === id && f.kind === "building");
    if (station) {
      this.cursor = station.edge;
      center = new T.Vector3(...station.look);
    } else if (!riding && center && hasStreetApproach && !roadStart && footNetwork.places[id]) {
      const approach = this.approachStreet(original,center,id);
      if (approach) {
        this.cursor = approach.sample;
        center = approach.aim;
      }
    }
    const p = this.surface(this.cursor);
    this.actor.figure.position.copy(p);
    const dir = center
      ? new T.Vector3(p.x - center.x, 0, p.z - center.z)
      : new T.Vector3(0.5, 0, 0.87);
    if (dir.lengthSq() < 1) dir.set(0.5, 0, 0.87);
    // A street view opened from a paving pick should look along the passage between fence and facade.
    if (!riding && !center && roadStart && footNetwork.links[original[0]].get(original[1])?.site === "court-frontage") {
      const [a,b,t] = original;
      const [ax,az] = footNetwork.nodes[a], [bx,bz] = footNetwork.nodes[b];
      dir.set(ax-bx, 0, az-bz).multiplyScalar(t > .5 ? -1 : 1);
    }
    dir.normalize();
    dir.y = 1.42;
    dir.normalize();
    if (riding) {
      const [a,b,t] = this.cursor;
      const next = guided && (remainingCommute(this.cursor) || this.network.route(this.cursor, rideEnd))?.[0];
      const startPoint = this.network.position(this.cursor);
      const endPoint = next ? this.network.position([next[0],next[1],next[3]]) : this.network.nodes[t > .5 ? a : b];
      const heading = Math.atan2(
        startPoint[0] - endPoint[0],
        startPoint[1] - endPoint[1],
      );
      this.actor.figure.rotation.y = heading;
      this.cameraHeading = heading;
      this.rideSpeed = 0;
      this.cameraLead.set(0, 0, 0);
      // Keep the rider close enough to read the pedals and face into the street.
      const towardGallery = this.network.links[a].get(b).site === "yuhu-court" && Math.sin(heading) < 0;
      dir
        .set(towardGallery ? .52 : -.66, 0.11, 0.90)
        .normalize()
        .applyAxisAngle(up, heading);
      // The two close-up entries open already on the bike, looking towards the
      // bank or forecourt. Normal rides and subsequent orbits keep their own view.
      const portraitMoment = moment && w.renderer.domElement.clientWidth < w.renderer.domElement.clientHeight;
      if (moment) {
        dir.copy(p).sub(portraitMoment ? moment.vista : moment.gaze).setY(0).normalize().applyAxisAngle(up,-.20);
        dir.y = .21;
        dir.normalize();
      }
      w.enterStreetView();
      w.viewAt(p.clone().add(new T.Vector3(0, 1.42, 0)), 6, dir, portraitMoment ? 12 : 5.8);
      this.rideEvents.warm(object => w.campusInk.warm(object, w.scene, w.camera));
    } else {
      this.walkHeading = dir.setY(0).normalize();
      this.actor.figure.rotation.y = Math.atan2(this.walkHeading.x, this.walkHeading.z);
      this.setWalkView(true);
    }
    w.controls.enablePan = false;
    this.cancel(riding ? "已上车" : "点路面即可前往");
    if (riding && guided) this.go(rideEnd, "东区大食堂", undefined, undefined, remainingCommute(this.cursor));
    if (riding) {
      // After keyboard activation, Space should operate the bike instead of toggling the entry again.
      const canvas = w.renderer.domElement;
      if (!canvas.hasAttribute("tabindex")) canvas.tabIndex = -1;
      if (document.activeElement !== document.body) canvas.focus({ preventScroll: true });
    }
    return true;
  }
  setWalkView(street) {
    if (!this.active || this.riding) return;
    const w = this.world, p = this.actor.figure.position;
    const oldView = w.camera.getWorldDirection(new T.Vector3()).setY(0).normalize().negate();
    if (w.atlasView && oldView.lengthSq()>.5) this.walkHeading.copy(oldView);
    this.studentShadow?.dispose();
    this.studentShadow=null;
    this.followingStudent = street === "follow";
    this.walker.figure.visible = !street || this.followingStudent;
    if (w.atlasView) w.leaveStreetView();
    if (this.followingStudent) {
      w.enterStreetView(false);
      this.studentShadow=w.followContactShadow(this.walker.figure);
      const arm=this.walkHeading.clone().applyAxisAngle(up,.27).setY(.23).normalize();
      w.viewAt(p.clone().addScaledVector(up,1.04), 6, arm, 3.4);
      this.lookAround=false;
    } else if (street) {
      w.enterStreetView(true);
      const eye = p.clone().addScaledVector(up, 1.64);
      const station = buildingStreets[this.streetId]?.[this.streetStop];
      const landmark = precinct.landmarkStops[this.streetId];
      const gaze = this.walkHeading.clone().setY(-0.10).normalize();
      if (station || landmark) {
        const [x,z] = station ? this.network.position(station.edge) : landmark.point;
        if (Math.hypot(x-p.x,z-p.z)<.65)
          gaze.copy(eye).sub(new T.Vector3(...(station || landmark).look)).normalize();
      }
      w.viewAt(eye, 39, gaze, w.controls.minDistance);
      this.lookAround = false;
    } else {
      const gaze = this.walkHeading.clone();
      w.viewAt(p.clone().addScaledVector(up, 0.7), 39, gaze.setY(1.42).normalize(), 600);
    }
    w.controls.enablePan = false;
  }
  setRideMap(open) {
    if (!this.riding || !this.active || open === !!this.rideMap) return;
    const w = this.world;
    if (open) {
      this.rideArm = w.camera.position.clone().sub(w.controls.target);
      w.leaveStreetView();
      const itinerary = this.legs?.slice(this.step) || [];
      const first = itinerary[0];
      if (first && this.startedStep === first) itinerary[0] = [first[0], first[1], this.cursor[2], first[3]];
      this.rideMap = makeRideMap(ridingNetwork, cycleSurface, itinerary);
      this.preview.add(this.rideMap.layer);
      const bounds = this.rideMap.bounds;
      if (bounds.isEmpty()) w.overview();
      else {
        const extent = bounds.getSize(new T.Vector3()), aspect = w.host.clientWidth / Math.max(1,w.host.clientHeight);
        w.viewAt(bounds.getCenter(new T.Vector3()), 1.35 * Math.max(160, extent.z, extent.x / aspect),
          new T.Vector3(0,1.5,.64).normalize());
      }
      w.controls.enablePan = true;
      this.rideMap.update(w,this.actor.figure);
    } else {
      this.rideMap.dispose();
      this.rideMap = null;
      this.cameraHeading = this.actor.figure.rotation.y;
      this.cameraLead.set(0,0,0);
      const target = this.actor.figure.position.clone().addScaledVector(up,1.42);
      w.enterStreetView();
      w.viewAt(target, 6, this.rideArm.clone().normalize(), this.rideArm.length());
      w.controls.enablePan = false;
    }
    this.onModeChange?.();
  }
  changeTravelMode() {
    const nextRide = !this.riding;
    if (nextRide) {
      const access = bicycleAccess(this.cursor);
      if (!access) { this.say("这段步道还没有接入校园车道"); return false; }
      if (access.metres > .025) {
        this.go(access.curb, "走到路边上车", () => this.switchAtCurb(access.curb, true));
        return true;
      }
      this.switchAtCurb(access.curb, true);
    } else {
      const visit = this.parkedVisit;
      const resume = this.legs && this.approachingDining ? this.network.position(this.cursor) : null;
      this.switchAtCurb(this.cursor, false);
      this.resumeCommuteAt = resume;
      if (visit) {
        if (buildingStreets[visit.id]) {
          this.streetId = visit.id;
          this.streetStop = null;
          this.walkToStation("near");
        } else this.toPlace(visit, visit.name);
      }
    }
    return true;
  }
  switchAtCurb(cursor, riding) {
    if (!this.active || this.riding === riding) {
      return false;
    }
    const original = this.saved;
    const originalFoot = this.actor.figure.position.clone();
    const [x,z] = this.network.position(cursor);
    const resume = riding && this.resumeCommuteAt &&
      Math.hypot(this.resumeCommuteAt[0] - x, this.resumeCommuteAt[1] - z) < .1;
    // Lower the eye at the curb without turning the pedestrian to an unrelated compass bearing.
    const gaze = !riding ? this.world.camera.getWorldDirection(new T.Vector3()).setY(0)
      .normalize().multiplyScalar(8).add(originalFoot) : null;
    this.exit();
    this.start(null, gaze, cursor, riding, "near", resume);
    this.saved = original;
    this.transferOffset = originalFoot.sub(this.actor.figure.position);
    this.actor.figure.position.add(this.transferOffset);
    this.world.controls.target.add(this.transferOffset);
    this.world.camera.position.add(this.transferOffset);
    this.world.controls.update();
    this.onModeChange?.();
    return true;
  }
  exit() {
    this.resumeCommuteAt = null;
    this.streetId = null;
    this.pendingStation = null;
    if (!this.active) return;
    const w = this.world,
      s = this.saved;
    this.active = false;
    this.rideMap?.dispose();
    this.rideMap = null;
    this.studentShadow?.dispose();
    this.studentShadow=null;
    this.followingStudent=false;
    this.walker.figure.visible = true;
    this.rideEvents?.dispose();
    this.rideEvents = null;
    this.riding = false;
    this.autoForward = false;
    this.autoDriveEnabled = false;
    this.touchForwardPointers.clear();
    this.virtualSteers.clear();
    this.reversal = null;
    this.rideTrack = null;
    this.network = footNetwork;
    this.resetInput();
    w.commute?.reset();
    this.cancel("");
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    w.scene.remove(this.preview);
    if (this.actor === this.cyclist) {
      this.preview.remove(this.cyclist.figure);
      this.cyclist.dispose();
      this.cyclist = null;
      this.actor = this.walker;
    }
    w.leaveStreetView();
    w.controls.enablePan = s.pan;
    w.controls.maxPolarAngle = s.maxPolarAngle;
    w.controls.target.copy(s.target);
    w.camera.position.copy(s.position);
    w.camera.zoom = s.zoom;
    w.size = s.size;
    w.resize();
    w.controls.update();
    w.invalidate();
    if (document.activeElement === w.renderer.domElement) {
      if (s.focus?.isConnected && s.focus !== document.body) s.focus.focus({ preventScroll: true });
      else w.renderer.domElement.blur();
    }
  }
  surface(cursor) {
    if (this.riding) return cycleSurface(cursor);
    const [x, z] = this.network.position(cursor);
    const edge = this.network.links[cursor[0]].get(cursor[1]);
    const meshes = this.surfaces.get(edge.site);
    if (meshes) {
      // Cast below roofs and above raised gallery floors or stair treads.
      const westLab = edge.site === westLabSite, basicLibrary = edge.site === basicLibraryPlaza;
      this.ray.set(new T.Vector3(x, westLab ? 1.7 : basicLibrary ? 3.8 : 22, z), this.down);
      const hit = this.ray.intersectObjects(meshes, false).find(h => {
        const component = componentAtHit(h);
        if (westLab) return onWestLabWalk(h, component);
        if (basicLibrary) return onBasicLibraryWalk(h, component);
        return /滨水园路|入岛步桥|滨水弯道与桥面|宿舍区步道|田间机耕路/.test(component || "");
      });
      if (hit) return hit.point.clone();
    }
    const profile = roadProfile(edge.kind, edge.bridge, edge.site);
    const rise = profile.followsHill && onHillBounds(x, z) ? hillHeight(x, z) : 0;
    return new T.Vector3(x, roadHeight(cursor[0], cursor[1], cursor[2], profile) + rise, z);
  }
  clearLine() {
    if (!this.line) return;
    this.preview.remove(this.line);
    this.line.geometry.dispose();
    this.line.material.dispose();
    this.line = null;
  }
  cancel(message, arrived = false, keepGrip = false) {
    const wasRiding = this.riding;
    this.tripRevision = (this.tripRevision || 0) + 1;
    this.parkedVisit = null;
    this.rideMap?.clearTrip();
    this.pendingStation = null;
    if (!arrived) this.approachingDining = false;
    if (!keepGrip) this.rideEvents?.hold(false);
    this.rideSpeed = 0;
    this.rideGrade = 0;
    this.manualDrive = null;
    if ((arrived && wasRiding) || message === "已停在路上" || message === "骑行已暂停") this.autoDriveEnabled = false;
    this.legs = null;
    this.onArrival = undefined;
    this.clearLine();
    this.stop.hidden = true;
    this.actor.animate(0);
    this.say(message);
    this.onStreetChange?.();
    this.world.invalidate();
    if (wasRiding) this.wake();
  }
  toPlace(f, name) {
    if (this.riding) {
      const access = bicycleAccess(buildingAccess(f.id));
      if (!access) { this.cancel("这个地点还没有接入校园骑行路线"); return; }
      this.go(access.curb, name + "路边", () => {
        this.parkedVisit = f;
        this.say(access.metres < 1 ? "已骑到" + name : "已骑到" + name + "路边 · 剩余步行 " + Math.ceil(access.metres) + " 米");
        this.onStreetChange?.();
      });
      return;
    }
    this.streetId = f.id;
    this.streetStop = null;
    this.onStreetChange?.();
    if (buildingStreets[f.id] && !authoredDoors.has(f.id)) {
      this.walkToStation("near");
      return;
    }
    this.go(
      this.network.places[f.id],
      name +
        (f.id === "1222"
          ? "正门台阶"
          : f.id === "1230"
            ? "玻璃门厅前"
            : f.id === "1207" ? "前庭月洞"
            : f.id === "946" ? "西院连廊门前"
            : ["1150", "1219"].includes(f.id) ? "广场侧门前"
            : f.id === "830" ? "柱廊门前"
            : f.id === "zjg-flc" ? "内院门前"
            : f.id === basicLibraryPlaza ? "林间方格庭"
            : ["823", "943", "838"].includes(f.id) ? "庭院入口" : f.id === "1316" ? "临路门洞" : ["1315", "910"].includes(f.id) ? "内院门前" : ["958", "959", "1262"].includes(f.id) ? "入口" : f.id === "1321" ? "人行道" : "附近"),
      () => {
        const facility = facilities.sites.find(s => s.id === f.id);
        if (!this.world.eyeLevel || this.streetId !== f.id) return;
        if (facility) this.facePoint([facility.origin[0], facility.type === "climb" ? 5.3 : 1.45, facility.origin[1]]);
        else if (precinct.landmarkStops[f.id]) this.facePoint(precinct.landmarkStops[f.id].look);
        else if (buildingStreets[f.id]) this.facePoint(buildingStreets[f.id].front.face);
      },
    );
  }
  facePoint(point) {
    const w = this.world, eye = this.actor.figure.position.clone().addScaledVector(up, 1.64);
    const arm = eye.clone().sub(new T.Vector3(...point)).normalize();
    this.walkHeading.copy(arm).setY(0).normalize();
    this.actor.figure.rotation.y = Math.atan2(this.walkHeading.x, this.walkHeading.z);
    if (w.eyeLevel) w.viewAt(eye, 39, arm, w.controls.minDistance);
    this.lookAround = false;
  }
  get alternateStation() {
    if (!this.active || this.riding || !buildingStreets[this.streetId]) return null;
    return this.streetStop === "near" ? "street" : "near";
  }
  walkToStation(key) {
    const id = this.streetId, station = buildingStreets[id]?.[key];
    if (!station || this.riding || !this.active) return;
    const name = this.world.area.objects.find(f => f.id === id)?.name || "";
    this.go(station.edge, name + (key === "near" ? "立面前" : "沿街视点"), () => {
      if (id !== this.streetId) return;
      this.streetStop = key;
      this.facePoint(station.look);
      this.onStreetChange?.();
    });
    this.pendingStation = this.legs ? key : null;
    this.onStreetChange?.();
  }
  get nextTrainingSite() {
    const i = trainingTrail.indexOf(this.streetId);
    return this.active && !this.riding && i >= 0 ? trainingTrail[i === 2 ? 1 : i + 1] : null;
  }
  roadCursor(point, f, hit, component = hit && componentAtHit(hit)) {
    if (!point || !f) return null;
    if (f.site==="library-east-court" || f.site==="hall-gate-court" || f.site==="hall-north-apron") {
      return this.riding ? null : this.network.nearest(point.x,point.z,16,e=>e.site.startsWith("qiushi-precinct/") || e.site==="building-approach");
    }
    if (f.site === "east-dining-plaza")
      return this.riding ? null : this.network.nearest(point.x,point.z,18,e=>e.site===f.site);
    if (f.site === "yuhu-court") {
      return this.network.nearest(point.x, point.z, 10, edge => edge.site === "yuhu-court");
    }
    if (f.walkPath) {
      if (f.site === "flc-forecourt" || f.site === "flc-shore-path") {
        if (this.riding) return null;
        return this.network.nearest(point.x, point.z, f.walkPickRadius || 7, edge => edge.site === f.site);
      }
      const lane = this.network.nearestOnPath(point.x, point.z, f.walkPickRadius || 7, f.walkPath);
      // The two pedestrian crossings begin at the road axis. The asphalt pick
      // also covers their short crossing between the carriageway and the plaza.
      if (!this.riding && lane && f.site === "flc-riverbank") {
        const [x,z] = this.network.position(lane);
        const walk = this.network.nearest(point.x, point.z, Math.min(1.2, Math.hypot(point.x-x, point.z-z)),
          edge => edge.site === "flc-forecourt");
        if (walk) return walk;
      }
      return lane;
    }
    if (!this.riding && f.id === "1150" && point.y < 3.3 &&
        ["广场柱廊首层地面","廊前缓坡石带","内退门槛踏石","广场入口双扇玻璃门","广场门拉手","门扇窄边框"].includes(component || hit?.object.name))
      return this.network.nearest(point.x, point.z, 4, edge => edge.site === "yuhu-court");
    if (!this.riding && onWestLabWalk(hit, component)) {
      return this.network.nearest(point.x, point.z, 5, edge => edge.site === westLabSite);
    }
    if (!this.riding && f.id === "zjg-flc" && component === "学习中心门厅平台")
      return this.network.nearest(point.x, point.z, 6, edge => edge.site === "flc-forecourt");
    if (!this.riding && f.id === "927" && point.y < 3.2 &&
        ["门廊檐下铺石", "内退双扇门", "双扇明装拉手", "门扇窄边框", "外廊浅色楼板"].includes(component)) {
      const porch = this.network.nearest(point.x, point.z, 5, edge => edge.site === "bifeng-forecourt");
      if (porch) return porch;
    }
    if (!this.riding && onBasicLibraryWalk(hit, component)) {
      return this.network.nearest(point.x, point.z, 4, edge => edge.site === basicLibraryPlaza);
    }
    if (!this.riding && f.id === "1230" && component) {
      if (/北院门|门套内侧砖壁|门头檐底|门厅上亮窗|门扇顶横框|门扇拉手|北院入口短挑檐/.test(component)) return northPorch;
      if (component === "北院草地侧砖径" || component === "公管北院浅灰石铺地")
        return this.network.nearest(point.x, point.z, 3, edge => edge.site === "chengjun-north");
    }
    if (!this.riding && f.id === "1207" && libraryCourtPaving.has(component))
      return this.network.nearest(point.x, point.z, 4, edge => edge.site === "ancient-library-court");
    if (
      hit &&
      /滨水园路|入岛步桥|滨水弯道与桥面|宿舍区步道|田间机耕路/.test(
        component || "",
      )
    )
      return this.network.nearest(
        point.x,
        point.z,
        3,
        (edge) => edge.site === f.id,
      );
    return null;
  }
  tap(point, f, hit) {
    const component = hit && componentAtHit(hit);
    const destination = this.roadCursor(point, f, hit, component);
    // The shoulder beside a reversing truck is an action on the road itself.
    if (this.riding && destination && shoulderAtPoint(destination, point.x, point.z) &&
        this.rideEvents.truck.chooseShoulder(this.cursor, this.actor.figure.position, destination)) {
      this.continuePastDelivery();
      return;
    }
    if (this.riding && (destination || ["building", "landmark", "sport", "pin", "bridge"].includes(f?.kind))) {
      this.say(this.touchDevice ? "骑行中" : "按住空格前进，左右键转向");
      return;
    }
    if (!this.riding && !destination && (f?.id === basicLibraryPlaza || onBasicLibraryWalk(hit, component))) {
      this.cancel("请点林间石径、广场步道或图书馆台阶");
      return;
    }
    if (!this.riding && !destination && onWestLabWalk(hit, component)) {
      this.cancel("请点院内步线或连廊");
      return;
    }
    if (!this.riding && !destination && f?.id === "1207" &&
        (libraryCourtPaving.has(component) || /干景|石子间|树池|亭院花木/.test(component || ""))) {
      this.cancel("请点中轴砖道或两侧广场步线");
      return;
    }
    if (!this.riding && !destination && f?.id === "1230" && northCourtGround.has(component)) {
      this.cancel("请点北院砖径或楼前石铺");
      return;
    }
    if (
      f &&
      footNetwork.places[f.id] &&
      ["building", "landmark", "sport", "pin", "bridge"].includes(f.kind) &&
      !destination
    ) {
      this.toPlace(f, f.name);
      return;
    }
    // Route taps land on the visible surface. A roof over a path or a hit on
    // the other side of a bank must not silently turn into a road destination.
    this.go(destination, destination === northPorch ? "公管北院门前" : "所选路面");
  }
  continuePastDelivery() {
    this.keys.clear();
    // Preserve a stopped rider's selected itinerary when it passes the loading bay.
    const centre = deliverySite.cursor(0)[2];
    const crosses = this.network.route(this.cursor, this.destination)?.some(([a,b,from,to]) => {
      if (!deliverySite.sameEdge([a,b])) return false;
      const t = a === deliverySite.a ? centre : 1 - centre;
      return Math.min(from,to) <= t && t <= Math.max(from,to);
    });
    if (crosses) this.go(this.destination, this.name, this.onArrival);
    else this.go(deliverySite.cursor(this.rideEvents.truck.direction * 14), "工地便门外侧");
  }
  waitForDelivery() {
    const truck = this.rideEvents?.truck;
    if (!truck?.near || (!truck.yielding && (this.legs || !truck.direction))) return false;
    // Once alongside the body, finish the shoulder pass before merging back.
    if (truck.detour && truck.detour.direction * deliverySite.roadZ(this.actor.figure.position) >= -3) return true;
    truck.chooseWait(this.cursor, this.actor.figure.position, this.rideSpeed);
    this.continuePastDelivery();
    return true;
  }
  holdBike(held, source) {
    if (!this.rideEvents) return false;
    const sinceFrame = this.rideRemainder + (this.frame ? clamp((performance.now() - this.last) / 1000, 0, .25) : 0);
    const handled = this.rideEvents.hold(held, source, sinceFrame);
    if (handled) this.wake();
    return handled;
  }
  tapBike(ray, distance, canDismount = false) {
    if (!this.riding) return false;
    let action = this.actor.controlAt(ray, distance);
    if (action === "stand") {
      if (canDismount) return this.changeTravelMode();
      action = null;
    }
    if (!action && this.rideEvents.hit(ray, distance)) {
      const kind = this.rideEvents.current.kind;
      action = kind === "crossing" ? "bell" : kind === "leaves" ? "gust" : null;
    }
    if (!action) return false;
    this.rideEvents.act(action);
    this.wake();
    return true;
  }
  setRideTrack(legs, destination, shoulder) {
    const current = this.actor.figure.position.clone();
    if (this.transferOffset) current.sub(this.transferOffset);
    const onShoulder = shoulderAtPoint(this.cursor, current.x, current.z);
    let track;
    let shoulderOffset = null;
    if (destination) {
      const [a, b, t] = destination;
      const same = this.cursor[0] === a && this.cursor[1] === b;
      const reverse = this.cursor[0] === b && this.cursor[1] === a;
      const from = same ? this.cursor[2] : 1 - this.cursor[2];
      const base = cycleSurface(destination);
      const targetPoint = shoulder && shoulderSurface(destination, shoulder);
      const end = targetPoint ? new T.Vector3(...targetPoint) : base;
      if (targetPoint) shoulderOffset = end.clone().sub(base);
      if ((same || reverse) && Math.abs(from - t) * this.network.links[a].get(b).length < 2.5 &&
          (shoulder || this.shoulderOffset || onShoulder) &&
          Math.hypot(end.x - current.x, end.z - current.z) > .06) {
        const [ax, az] = this.network.nodes[a], [bx, bz] = this.network.nodes[b];
        let exitHeading = Math.atan2(ax - bx, az - bz);
        const along = (t - from) * this.network.links[a].get(b).length;
        if (along < -.3 || (Math.abs(along) <= .3 && Math.cos(exitHeading - this.actor.figure.rotation.y) < 0)) exitHeading += Math.PI;
        track = shortShoulderTrack(current, end, this.actor.figure.rotation.y, exitHeading, a, b, from, t);
        shoulderOffset = null;
      }
    }
    // A rider already on the same paved strip follows it through survey
    // splits. A bridge or an entrance interrupts the strip and restores the
    // normal road route, with a new pull-over at the destination.
    let surface = cycleSurface;
    if (!track && shoulder && onShoulder && legs.every(([a, b, from, to]) => {
      const n = Math.max(1, Math.ceil(Math.abs(to - from) * this.network.links[a].get(b).length));
      for (let i = 0; i <= n; i++) {
        if (!shoulderSurface([a, b, from + (to - from) * i / n], shoulder)) return false;
      }
      return true;
    })) {
      surface = cursor => {
        const point = shoulderSurface(cursor, shoulder);
        return point ? new T.Vector3(...point) : cycleSurface(cursor);
      };
      shoulderOffset = null;
    }
    track ??= createRideTurns(this.network, legs, surface);
    if (track.length < .001) return false;
    const start = track.sample(0);
    this.reversal = createRideReversal(
      this.network, this.cursor, cycleSurface, current, this.actor.figure.rotation.y, start.heading,
    );
    this.reversalStation = 0;
    const join = current.clone().sub(start.position);
    join.y = 0;
    this.joinOffset = join.lengthSq() > .0001 ? join : null;
    this.joinDistance = Math.min(track.length, Math.max(5, join.length() * 3));
    this.shoulderOffset = shoulderOffset;
    this.changingShoulder = !!(shoulder || onShoulder);
    this.pullOverDistance = Math.min(8, track.length);
    this.rideTrack = track;
    this.rideStation = 0;
    return true;
  }
  ridePose(at) {
    const pose = this.rideTrack.sample(at);
    const end = this.rideTrack.length, pullOverAt = end - this.pullOverDistance;
    const blending = (this.joinOffset && at < this.joinDistance) || (this.shoulderOffset && at > pullOverAt);
    const truck = this.rideEvents?.truck;
    const bypass = truck?.affects(pose.cursor, pose.position);
    if (!blending && !this.rideTrack.shortTransfer && !bypass) return pose;
    const offsetPoint = (s, sample) => {
      const p = sample.position;
      if (this.joinOffset) p.addScaledVector(this.joinOffset, 1 - T.MathUtils.smoothstep(s, 0, this.joinDistance));
      if (this.shoulderOffset) p.addScaledVector(this.shoulderOffset, T.MathUtils.smoothstep(s, pullOverAt, end));
      truck?.offset(sample.cursor, p);
      return p;
    };
    offsetPoint(at, pose);
    if (this.changingShoulder || bypass) {
      const [a,b,t] = pose.cursor, edge = this.network.links[a].get(b);
      const profile = roadProfile(edge.kind, edge.bridge, edge.site);
      const p = pose.position;
      p.y = ridePavementHeight(a, b, t, p.x, p.z, profile) + .002;
      if (this.rideTrack.shortTransfer) return pose;
    }
    const lo = Math.max(0, at - .12), hi = Math.min(end, at + .12);
    const before = offsetPoint(lo, this.rideTrack.sample(lo));
    const after = offsetPoint(hi, this.rideTrack.sample(hi));
    pose.heading = Math.atan2(before.x - after.x, before.z - after.z);
    if (lo < at && hi > at) {
      const p = pose.position;
      pose.curvature = 2 * angleBetween(Math.atan2(before.x - p.x, before.z - p.z), Math.atan2(p.x - after.x, p.z - after.z)) /
        Math.max(.01, after.distanceTo(p) + before.distanceTo(p));
    }
    return pose;
  }
  screenDirection(right, forward, magnitude) {
    const dir = this.world.camera.getWorldDirection(new T.Vector3()).setY(0).normalize();
    return [
      (dir.x * forward - dir.z * right) / magnitude,
      (dir.z * forward + dir.x * right) / magnitude,
    ];
  }
  manualBicycle(right, forward, magnitude) {
    if (this.rideMap) this.setRideMap(false);
    if (this.parkedVisit) { this.parkedVisit = null; this.onStreetChange?.(); }
    if (this.legs) {
      const speed = this.rideSpeed;
      this.cancel("手动骑行", false, true);
      this.rideSpeed = speed;
    }
    let drive = this.manualDrive;
    if (!drive || drive.right !== right || drive.forward !== forward) {
      // Resolve the key chord once. The chase camera turning mustn't steer the bike back.
      const [dx, dz] = this.screenDirection(right, forward, magnitude);
      drive = {right, forward, dx, dz};
      this.manualDrive = drive;
    } else if (!drive.extend || this.rideTrack.length - this.rideStation > 12 || this.rideStation < 5) {
      return;
    }
    const plan = keyboardRideRoute(this.network, this.cursor, drive.dx, drive.dz, this.actor.figure.rotation.y);
    drive.movable = plan.legs.length > 0 && this.setRideTrack(plan.legs);
    drive.extend = drive.movable && plan.extend;
  }
  go(destination, name, onArrival, shoulder, itinerary) {
    this.tripRevision++;
    this.parkedVisit = null;
    this.pendingStation = null;
    this.onStreetChange?.();
    this.lookAround = false;
    const legs = itinerary || this.network.route(this.cursor, destination);
    if (!legs) {
      this.cancel(destination ? "当前道路与目的地尚未连通" : "请点道路或桥面");
      return;
    }
    if (this.rideMap) this.setRideMap(false);
    this.clearLine();
    this.destination = destination;
    this.approachingDining = this.riding && destination === rideEnd;
    this.legs = legs;
    this.onArrival = onArrival;
    this.step = 0;
    this.name = name;
    this.remaining = legs.reduce((n, leg) => n + this.network.length(leg), 0);
    this.manualDrive = null;
    const newTrack = this.riding && this.setRideTrack(legs, destination, shoulder);
    const shortTransfer = newTrack && this.rideTrack.shortTransfer;
    if (shortTransfer) this.remaining = this.rideTrack.length;
    this.stop.hidden = this.remaining < 0.02;
    const points = [];
    if (this.riding && this.reversal) {
      const count = Math.max(1, Math.ceil(this.reversal.length / .35));
      for (let i = 0; i <= count; i++) {
        const p = this.reversal.sample(this.reversal.length * i / count).position;
        p.y += .002;
        points.push(p);
      }
    }
    if (shortTransfer) {
      const count = Math.max(3, Math.ceil(this.remaining / .16));
      for (let i = 0; i <= count; i++) {
        const p = this.ridePose(this.remaining * i / count).position;
        p.y += .002;
        points.push(p);
      }
    }
    let station = 0;
    for (const [a, b, from, to] of shortTransfer ? [] : legs) {
      const length = this.network.length([a, b, from, to]);
      const n = Math.max(1, Math.ceil(length / (this.riding ? 1 : 5)));
      const stops = Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n);
      for (const t of gradeBreaks(a, b)) {
        if (t > Math.min(from, to) && t < Math.max(from, to)) stops.push(t);
      }
      stops.sort((u, v) => (to - from) * (u - v));
      for (const t of stops) {
        const p = this.riding && this.rideTrack
          ? this.ridePose(station + Math.abs(t - from) * this.network.links[a].get(b).length).position
          : this.surface([a, b, t]);
        p.y += this.riding ? 0.002 : 0.13;
        points.push(p);
      }
      station += length;
    }
    if (points.length > 1) {
      const vertices = [];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        const dx = b.x - a.x,
          dz = b.z - a.z,
          length = Math.hypot(dx, dz);
        if (length < 0.001) continue;
        const half = this.riding ? 0.038 : 0.11;
        const x = (-half * dz) / length,
          z = (half * dx) / length;
        vertices.push(
          a.x + x,
          a.y,
          a.z + z,
          a.x - x,
          a.y,
          a.z - z,
          b.x + x,
          b.y,
          b.z + z,
          b.x + x,
          b.y,
          b.z + z,
          a.x - x,
          a.y,
          a.z - z,
          b.x - x,
          b.y,
          b.z - z,
        );
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute(
        "position",
        new T.Float32BufferAttribute(vertices, 3),
      );
      this.line = new T.Mesh(
        geometry,
        new T.MeshBasicMaterial({ color: 0x20776b, side: T.DoubleSide }),
      );
      this.preview.add(this.line);
    }
    this.progress();
    this.wake();
  }
  progress() {
    if (this.remaining < 0.015) {
      const arrived = this.onArrival;
      const note = this.approachingDining && this.rideEvents?.rideNote;
      this.cancel("已到达" + this.name + (note ? " · " + note : ""), true);
      const revision = this.tripRevision;
      if (arrived)
        queueMicrotask(() => {
          if (this.active && revision === this.tripRevision && !this.legs) arrived();
        });
      return;
    }
    const cue = this.rideEvents?.message;
    this.say(cue ? this.name + " · " + cue : this.name + " · 还有 " + Math.ceil(this.remaining) + " 米");
  }
  advance(metres) {
    while (this.legs && this.step < this.legs.length && metres > 0) {
      const [a, b, from, to] = this.legs[this.step];
      const t =
        this.startedStep === this.legs[this.step] ? this.cursor[2] : from;
      this.startedStep = this.legs[this.step];
      const len = this.network.links[a].get(b).length;
      const take = Math.min(metres, Math.abs(to - t) * len);
      this.cursor = [a, b, t + (Math.sign(to - t) * take) / len];
      this.remaining -= take;
      if (this.riding) this.rideStation += take;
      metres -= take;
      if (Math.abs(to - this.cursor[2]) < 1e-8) {
        this.cursor[2] = to;
        this.step++;
      }
    }
    if (this.legs && this.step === this.legs.length) this.remaining = 0;
    if (this.riding && this.changingShoulder && this.remaining < .015) {
      this.rideStation = this.rideTrack.length;
      this.cursor = this.rideTrack.sample(this.rideStation).cursor;
      this.remaining = 0;
    }
    this.progress();
  }
  wake() {
    if (this.frame || this.inTravelTick || !this.active) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }
  followBicycle(pos, heading, speed, dt, exitHeading = heading) {
    if (this.rideMap) {
      this.rideMap.update(this.world, this.actor.figure);
      return;
    }
    const {camera, controls} = this.world;
    const arm = this.cameraOffset.copy(camera.position).sub(controls.target);
    // Turn the user's current orbit with the road. Keep independent user zoom,
    // pitch and azimuth, including any drag taking place through a bend.
    const blend = 1 - Math.exp(-dt * 3.4);
    heading += clamp(angleBetween(heading, exitHeading) * .55, -.42, .42);
    // From the bicycle parking edge the foot entrance lies across the forecourt.
    const arrival = this.approachingDining
      ? 1 - T.MathUtils.smoothstep(this.remaining, 0, 38)
      : 0;
    if (arrival) {
      const doorHeading = Math.atan2(pos.x - diningDoorX, pos.z - diningDoorZ);
      heading += arrival * clamp(angleBetween(heading, doorHeading), -0.56, 0.56);
    }
    const turn = angleBetween(this.cameraHeading, heading);
    if (this.orbiting) {
      this.cameraHeading = heading;
      this.cameraTurnRate = 0;
    } else if (speed > .01) {
      const targetRate = clamp(turn * 5, -1.35, 1.35);
      this.cameraTurnRate += clamp(targetRate - this.cameraTurnRate, -4 * dt, 4 * dt);
      let step = this.cameraTurnRate * dt;
      if (step * turn >= 0 && Math.abs(step) >= Math.abs(turn)) {
        step = turn;
        this.cameraTurnRate = 0;
      }
      arm.applyAxisAngle(up, step);
      this.cameraHeading += step;
    } else this.cameraTurnRate = 0;
    const lookAhead = this.rideEvents?.current?.status === "ready" ? 1.35 : .72;
    const lead = Math.min(lookAhead, speed * .17) + arrival * 0.55;
    this.rideTarget.set(-Math.sin(this.cameraHeading)*lead, 0, -Math.cos(this.cameraHeading)*lead);
    const truck = this.rideEvents?.truck;
    const z = truck?.direction && deliverySite.sameEdge(this.cursor)
      ? deliverySite.roadZ(pos) * truck.direction : Infinity;
    const framing = T.MathUtils.smoothstep(z, -30, -11) * (1 - T.MathUtils.smoothstep(z, 3, 23));
    const previousFrame = this.deliveryFrame;
    this.deliveryFrame += (framing - previousFrame) * (1 - Math.exp(-dt * 2.4));
    if (Math.abs(this.deliveryFrame - framing) < .0001) this.deliveryFrame = framing;
    // Compose just the change in framing with the current orbit, preserving the user's drag and zoom.
    const delta = this.deliveryFrame - previousFrame;
    if (delta && !this.orbiting) {
      const orbit = this.framingArm.setFromVector3(arm);
      orbit.radius = clamp(orbit.radius * 1.80 ** delta, controls.minDistance, controls.maxDistance);
      orbit.phi = clamp(orbit.phi - .32 * delta, controls.minPolarAngle, controls.maxPolarAngle);
      orbit.theta += (truck.direction > 0 ? 1.44 : -.24) * delta;
      arm.setFromSpherical(orbit);
    }
    this.rideTarget.x += this.deliveryFrame * deliverySite.dz * 1.34;
    this.rideTarget.z -= this.deliveryFrame * deliverySite.dx * 1.34;
    this.cameraLead.lerp(this.rideTarget, blend);
    controls.target.copy(pos).add(this.cameraLead);
    controls.target.y += 1.42 + arrival * 0.22;
    camera.position.copy(controls.target).add(arm);
    controls.update();
    // Use the eased route speed instead of frame-to-frame displacement. The
    // latter changes with curved-edge sampling and can read as camera shake.
    const targetFov = 54 + clamp(this.rideSpeed / ridingSpeed, 0, 1) * 2.4;
    const nextFov = T.MathUtils.damp(camera.fov, targetFov, 6, dt);
    if (Math.abs(nextFov - camera.fov) > 0.001) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }
  advanceBicycle(dt) {
    const manual = this.manualDrive?.movable;
    if (!manual && !this.legs) {
      this.rideSpeed = 0;
      this.rideGrade = 0;
      return false;
    }
    const routeLeft = manual ? this.rideTrack.length - this.rideStation : this.remaining;
    const turning = this.reversal;
    const remaining = routeLeft + (turning ? turning.length - this.reversalStation : 0);
    const cornerSpeed = turning
      ? Math.min(1.5, 2.1 / Math.max(.01, Math.abs(turning.sample(this.reversalStation).curvature)))
      : this.rideTrack.speedLimit(this.rideStation);
    const stoppingSpeed = manual && this.manualDrive.extend ? Infinity : Math.sqrt(2 * 4.8 * Math.max(0, remaining));
    const pullingOver = this.shoulderOffset && this.rideStation > this.rideTrack.length - this.pullOverDistance;
    const truck = this.rideEvents.truck;
    const sampleAhead = distance => turning
      ? turning.sample(Math.min(turning.length, this.reversalStation + distance)).position
      : this.ridePose(Math.min(this.rideTrack.length, this.rideStation + distance)).position;
    const currentPosition = turning
      ? turning.sample(this.reversalStation).position
      : this.ridePose(this.rideStation).position;
    const gradeLookAhead = Math.min(2.4, Math.max(0.9, this.rideSpeed * 0.34));
    const gradeAhead = sampleAhead(gradeLookAhead);
    const horizontalDistance = Math.hypot(
      gradeAhead.x - currentPosition.x,
      gradeAhead.z - currentPosition.z,
    );
    const measuredGrade = clamp(
      (gradeAhead.y - currentPosition.y) / Math.max(0.9, horizontalDistance),
      -0.2,
      0.2,
    );
    this.rideGrade = T.MathUtils.damp(this.rideGrade, measuredGrade, 5.5, dt);
    const origin = this.nextRoadPose?.position ?? this.actor.figure.position;
    const limit = truck.near && truck.animating ? truck.limits(this.cursor, origin, sampleAhead(.3)) : null;
    const bypassSpeed = truck.affects(this.cursor, origin) && !turning
      ? Math.min(4.1, Math.sqrt(2.7 / Math.max(.01, Math.abs(this.ridePose(this.rideStation).curvature)))) : Infinity;
    const uphill = clamp(this.rideGrade, 0, 0.16);
    const climbLimit = ridingSpeed * (1 - T.MathUtils.smoothstep(uphill, 0.008, 0.09) * 0.24);
    const sharedPlaza = this.network.links[this.cursor[0]].get(this.cursor[1]).site === "yuhu-court";
    const target = Math.min(this.rideEvents.speed(ridingSpeed), sharedPlaza ? 3.2 : Infinity, climbLimit, cornerSpeed, stoppingSpeed, bypassSpeed, pullingOver ? 3 : Infinity, limit?.speed ?? Infinity);
    if (turning || this.rideTrack.shortTransfer) this.rideSpeed = Math.min(cornerSpeed, this.rideSpeed);
    this.rideSpeed += clamp(target - this.rideSpeed, -4.8 * dt, 3.8 * dt);
    let metres = dt * this.rideSpeed;
    if (truck.animating && truck.near && metres > 0) {
      const wanted = metres;
      metres = Math.min(metres, limit?.room ?? Infinity);
      if (metres > 0) metres *= truck.travelFraction(this.cursor, origin, sampleAhead(metres));
      if (metres < wanted - .000001) this.rideSpeed = 0;
    }
    if (turning) {
      // Finishing an about-turn does not count as travel toward the selected destination.
      this.reversalStation = Math.min(turning.length, this.reversalStation + metres);
    } else if (manual || this.rideTrack.shortTransfer) {
      this.rideStation = Math.min(this.rideTrack.length, this.rideStation + metres);
      this.cursor = this.rideTrack.sample(this.rideStation).cursor;
      if (!manual) {
        this.remaining = this.rideTrack.length - this.rideStation;
        if (this.remaining < .015) {
          this.rideStation = this.rideTrack.length;
          this.cursor = this.rideTrack.sample(this.rideStation).cursor;
          this.remaining = 0;
        }
        this.progress();
      }
    } else this.advance(metres);
    return Boolean(turning);
  }
  rideFrame(dt, manual) {
    // The route, grade, braking and encounter windows share a 60 Hz clock. Only
    // the displayed road pose is interpolated; orbit input still updates every draw.
    if (!this.nextRoadPose) {
      this.lastRoadPose = this.nextRoadPose = {
        position: this.actor.figure.position.clone(), heading: this.actor.figure.rotation.y, curvature: 0,
      };
    }
    if (!this.legs && !this.manualDrive?.movable && this.displayRoadPose) {
      // Releasing the pedals stops at the visible position, not one simulation
      // sample farther into the turn. Keep the truck, gestures and foot-down clock alive.
      this.lastRoadPose = this.nextRoadPose = this.displayRoadPose;
    }
    this.rideRemainder += dt;
    while (this.rideRemainder >= rideStep - 1e-8) {
      this.rideRemainder = Math.max(0, this.rideRemainder - rideStep);
      this.lastRoadPose = this.nextRoadPose;
      const moving = !!(this.legs || this.manualDrive?.movable);
      this.advanceBicycle(rideStep);
      if (!moving) {
        this.nextRoadPose.pivot = false;
        this.rideEvents.update(this.cursor, rideStep, this.nextRoadPose.position);
        continue;
      }
      const turning = this.reversal;
      const next = turning?.sample(this.reversalStation) ??
        (this.rideTrack && this.ridePose(this.rideStation)) ??
        {position:this.surface(this.cursor), heading:this.actor.figure.rotation.y, curvature:0};
      if (this.transferOffset) {
        if (manual || this.legs) this.transferOffset.multiplyScalar(Math.exp(-rideStep * 2.8));
        next.position.add(this.transferOffset);
        if (this.transferOffset.lengthSq() < 1e-6) this.transferOffset = null;
      }
      next.pivot = !!turning?.pivot;
      this.nextRoadPose = next;
      if (!this.legs && !this.manualDrive?.movable) this.lastRoadPose = next;
      this.rideEvents.update(this.cursor, rideStep, next.position);
      if (turning && this.reversalStation >= turning.length) this.reversal = null;
    }
    const a = this.lastRoadPose, b = this.nextRoadPose;
    const alpha = this.rideRemainder / rideStep;
    this.displayRoadPose = { position:a.position.clone().lerp(b.position, alpha),
      heading:a.heading + angleBetween(a.heading, b.heading)*alpha,
      curvature:T.MathUtils.lerp(a.curvature, b.curvature, alpha), pivot:b.pivot };
    return this.displayRoadPose;
  }
  tick(now) {
    this.frame = 0;
    if (!this.active) return;
    this.inTravelTick = true;
    const dt = clamp((now - this.last) / 1000, 0, 0.25);
    this.last = now;
    let right = 0, forward = 0;
    for (const key of this.keys) {
      const direction = directions[key];
      if (!direction) continue;
      right += direction[0];
      forward += direction[1];
    }
    for (const direction of this.virtualSteers.values()) right += direction;
    const directionalInput = Math.abs(right) > .12 || Math.abs(forward) > .12;
    const keyboardForward = this.keys.has("Space");
    const touchForward = this.touchForwardPointers.size > 0;
    const automaticForward = this.riding && this.autoForward && this.autoDriveEnabled && !this.rideMap;
    if (!forward && (keyboardForward || touchForward || automaticForward)) forward = 1;
    const magnitude = Math.hypot(right, forward);
    const manual = magnitude > .12;
    let pose;
    if (this.riding) {
      const shouldPlanManual = manual && (directionalInput || !this.legs);
      if (shouldPlanManual) this.manualBicycle(right, forward, magnitude);
      else if (!manual && !automaticForward) this.manualDrive = null;
      if (automaticForward && !this.legs && !this.manualDrive?.movable)
        this.manualBicycle(0, 1, 1);
      pose = this.rideFrame(dt, manual);
    } else if (manual) {
      if (this.legs) this.cancel("手动步行");
      const [dx, dz] = this.screenDirection(right, forward, magnitude);
      this.cursor = this.network.steer(this.cursor, dx, dz, dt * walkingSpeed * Math.min(magnitude, 1));
    } else if (this.legs) this.advance(dt * walkingSpeed);
    const pos = pose?.position ?? this.surface(this.cursor);
    const old = this.actor.figure.position;
    if (!this.riding && this.transferOffset) {
      if (manual || this.legs) this.transferOffset.multiplyScalar(Math.exp(-dt * 2.8));
      pos.add(this.transferOffset);
      if (this.transferOffset.lengthSq() < 1e-6) this.transferOffset = null;
    }
    const delta = pos.clone().sub(old);
    const length = Math.hypot(delta.x, delta.z);
    if (length > .0001 || pose?.pivot) {
      if (this.riding) this.phase += length * 4.2;
      const heading = pose?.heading ?? Math.atan2(-delta.x, -delta.z);
      const angle = angleBetween(this.actor.figure.rotation.y, heading);
      this.actor.figure.rotation.y += this.riding
        ? clamp(angle * (1 - Math.exp(-dt * 22)), -2.4 * dt, 2.4 * dt)
        : clamp(angle, -13*dt, 13*dt);
      if (!this.riding) old.copy(pos);
      const actualSpeed = length / Math.max(dt, .001);
      this.actor.animate(this.legs || manual ? this.phase : 0, dt, actualSpeed, pose?.curvature ?? 0,
        this.riding ? this.rideGrade : 0);
      if (this.riding) {
        const cameraSpeed = pose.pivot ? this.rideSpeed : actualSpeed;
        const ahead = Math.min(3.3, cameraSpeed * .55);
        const exitHeading = this.reversal
          ? this.reversal.sample(Math.min(this.reversal.length, this.reversalStation + ahead)).heading
          : this.rideTrack && this.ridePose(Math.min(this.rideTrack.length, this.rideStation + ahead)).heading;
        this.followBicycle(pos, this.actor.figure.rotation.y, cameraSpeed, dt, exitHeading);
      } else {
        const w = this.world;
        w.controls.target.add(delta);
        w.camera.position.add(delta);
        if ((w.eyeLevel || this.followingStudent) && !manual && !this.orbiting && !this.lookAround) {
          const arm = this.cameraOffset.copy(w.camera.position).sub(w.controls.target);
          const yaw = Math.atan2(arm.x, arm.z);
          const toPath = angleBetween(yaw, Math.atan2(-delta.x, -delta.z));
          arm.applyAxisAngle(up, clamp(toPath * (1 - Math.exp(-dt * 3.5)), -1.6 * dt, 1.6 * dt));
          w.camera.position.copy(w.controls.target).add(arm);
        }
        if (w.eyeLevel) {
          const targetFov = 65 + clamp(actualSpeed / walkingSpeed, 0, 1) * 1.2;
          const nextFov = T.MathUtils.damp(w.camera.fov, targetFov, 7, dt);
          if (Math.abs(nextFov - w.camera.fov) > 0.001) {
            w.camera.fov = nextFov;
            w.camera.updateProjectionMatrix();
          }
        }
        this.world.controls.update();
      }
    } else {
      this.actor.animate(0, dt, 0, 0, this.riding && (this.legs || this.manualDrive?.movable) ? this.rideGrade : 0);
      if (this.riding) {
        if (!this.legs) this.rideSpeed = 0;
        this.followBicycle(pos, this.actor.figure.rotation.y, 0, dt);
      }
    }
    old.copy(pos);
    if (this.riding) {
      const encounter = this.rideEvents.current;
      const onRollers = encounter?.kind === "rollers" && encounter.distance <= 3;
      this.actor.fitRoad(pos, onRollers ? this.rideEvents.liftAt : null);
      this.rideEvents.readTyres();
      this.rideEvents.quality.sample(dt);
    }
    const sceneryMoving = this.riding && this.world.commute?.animate(this.actor, dt, length>.0001,
      this.rideEvents.quality.tier);
    this.world.invalidate();
    this.inTravelTick = false;
    if (
      this.legs ||
      magnitude > 0.12 ||
      automaticForward ||
      sceneryMoving ||
      this.rideEvents?.truck.animating ||
      this.actor.movingEffects || (!this.riding && this.walker.settling)
    )
      this.frame = requestAnimationFrame(this.tick);
  }
  resetInput() {
    this.keys.clear();
    this.manualDrive = null;
    this.virtualSteers.clear();
    this.touchForwardPointers.clear();
    this.rideEvents?.hold(false);
    this.actor.animate(0);
  }
  installRideTouchInput() {
    const canvas = this.world.renderer.domElement;
    const forwardDown = event => {
      if (!this.active || !this.riding || this.rideMap || event.pointerType === "mouse") return;
      this.touchForwardPointers.add(event.pointerId);
      this.autoDriveEnabled = true;
      this.wake();
    };
    const forwardUp = event => {
      this.touchForwardPointers.delete(event.pointerId);
    };
    canvas.addEventListener("pointerdown", forwardDown);
    canvas.addEventListener("pointerup", forwardUp);
    canvas.addEventListener("pointercancel", forwardUp);
    canvas.addEventListener("lostpointercapture", () => this.touchForwardPointers.clear());
    for (const [id, direction] of [["rideLeft", -1], ["rideRight", 1]]) {
      const button = document.getElementById(id);
      if (!button) continue;
      const press = event => {
        event.preventDefault();
        button.setPointerCapture?.(event.pointerId);
        this.virtualSteers.set(event.pointerId, direction);
        this.autoDriveEnabled = true;
        button.setAttribute("aria-pressed", "true");
        this.wake();
      };
      const release = event => {
        this.virtualSteers.delete(event.pointerId);
        button.setAttribute("aria-pressed", "false");
      };
      button.addEventListener("pointerdown", press);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
    }
  }
  installInput() {
    const unlock = event => {
      if (event.isTrusted && this.riding) this.rideEvents.sound.unlock();
    };
    const canvas = this.world.renderer.domElement;
    canvas.addEventListener("pointerdown", unlock);
    canvas.addEventListener("pointerup", unlock);
    const release = () => {
      if (!this.active) return;
      this.resetInput();
      if (this.riding) this.autoDriveEnabled = false;
      if (this.legs) this.cancel(this.riding ? "骑行已暂停" : "步行已暂停");
      this.world.invalidate();
    };
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) release();
    });
    document.addEventListener("focusin", (e) => {
      if (e.target.matches("input,select,textarea")) this.resetInput();
    });
    window.addEventListener("keydown", (e) => {
      if (this.riding && e.code === "Space" && !e.altKey && !e.metaKey && !e.ctrlKey &&
        !e.target.closest?.("button,input,select,textarea,a,[contenteditable=true]")) {
        const current = this.rideEvents.current;
        if (current?.status === "ready" || this.rideEvents.canPrepareStand) {
          e.preventDefault();
          if (e.repeat || this.keys.has("Space")) return;
          unlock(e);
          this.keys.add("Space");
          this.autoDriveEnabled = true;
          if (current.kind === "rollers") this.holdBike(true, "keyboard");
          else {
            this.rideEvents.act(current.kind === "crossing" ? "bell" : "gust");
            this.wake();
          }
          return;
        }
      }
      if (
        this.riding &&
        e.code === "Space" &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.target.closest?.("input,select,textarea,a,[contenteditable=true]")
      ) {
        e.preventDefault();
        if (!e.repeat) unlock(e);
        this.keys.add("Space");
        this.autoDriveEnabled = true;
        this.wake();
        return;
      }
      if (
        !this.active ||
        !directions[e.code] ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target.closest?.("input,select,textarea,[contenteditable=true]")
      )
        return;
      e.preventDefault();
      this.keys.add(e.code);
      if (this.riding) this.autoDriveEnabled = true;
      this.wake();
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (e.code === "Space") this.holdBike(false, "keyboard");
    });
  }
}
