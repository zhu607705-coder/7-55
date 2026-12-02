import * as T from "three";

// A restrained tile supports the low-poly leaf clusters without becoming the
// crown's primary surface. The branch and crown geometry must carry the form at
// street height, while the tile only separates a few broad leaf groups.
const leafStyles = {
  broadleaf: { tile: "层叠叶簇", label: "阔叶树冠", palette: [0x789268, 0x74916d, 0x65865d, 0x879869] },
  deciduous: { tile: "层叠叶簇", label: "秋色阔叶树冠", palette: [0xbfa76a, 0xa9a16a, 0xc49661, 0xa98d52] },
  ginkgo: { tile: "银杏扇形叶", label: "银杏树冠", palette: [0xe8bb4e, 0xeac95a, 0xd0b14f, 0xc6b65e] },
  sweetgum: { tile: "枫香三裂叶", label: "枫香树冠", palette: [0xc4774f, 0xc48750, 0xae674c, 0xb79b5f] },
};

// Trace a single leaf with its base at the twig. A ginkgo fan has a notch
// between broad lobes; Chinese sweetgum has three pointed lobes.
function leafOutline(ctx, type, length) {
  ctx.moveTo(0, 0);
  if (type === "ginkgo") {
    ctx.bezierCurveTo(-.17*length, -.42*length, -.71*length, -.52*length, -.71*length, -.85*length);
    ctx.quadraticCurveTo(-.36*length, -1.2*length, 0, -.85*length);
    ctx.quadraticCurveTo(.36*length, -1.2*length, .71*length, -.85*length);
    ctx.bezierCurveTo(.71*length, -.52*length, .17*length, -.42*length, 0, 0);
  } else if (type === "sweetgum") {
    for (const [x,y] of [[-.27,-.23],[-.7,-.65],[-.21,-.52],[0,-1.16],[.24,-.52],[.7,-.67],[.26,-.22]])
      ctx.lineTo(x*length, y*length);
  } else {
    ctx.quadraticCurveTo(-.53*length, -.48*length, 0, -1.2*length);
    ctx.quadraticCurveTo(.48*length, -.55*length, 0, 0);
  }
  ctx.closePath();
}

function foliageTexture(type) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f0f3ea";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let state = 812;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  for (let i = 0; i < 48; i++) {
    const x = random() * canvas.width, y = random() * canvas.height;
    const direction = (random() - 0.5) * 2.1;
    const length = 4.8 + random() * 6.2;
    const tone = Math.round(211 + random() * 38);
    ctx.fillStyle = `rgb(${tone},${tone},${tone - 3})`;
    for (const dx of [-canvas.width, 0, canvas.width]) {
      for (const dy of [-canvas.height, 0, canvas.height]) {
        ctx.save();
        ctx.translate(x + dx, y + dy);
        ctx.rotate(direction);
        ctx.beginPath();
        for (let j = 0; j < 5; j++) {
          ctx.save();
          ctx.translate((j - 2) * length * .55, 0);
          ctx.rotate(j % 2 ? 2.55 : .68);
          leafOutline(ctx, type, length);
          ctx.restore();
        }
        ctx.fill();
        ctx.restore();
      }
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.name = leafStyles[type].tile;
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(3, 2);
  return texture;
}

function crownGeometry() {
  // A single tilted, scalloped mass shared by all outer sprays and the leader.
  const geometry = new T.SphereGeometry(1, 8, 4);
  const positions = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  function surface(angle, latitude, point) {
    const y = Math.sin(latitude), shoulder = Math.cos(latitude);
    const width = 1 + .11 * Math.sin(angle * 3 + y * 2) + .06 * Math.cos(angle * 5 - y);
    return point.set(Math.cos(angle) * shoulder * width + .14 * y,
      y * (y < 0 ? .72 : 1) + .13 * shoulder * Math.sin(angle * 3),
      Math.sin(angle) * shoulder * width);
  }
  const point = new T.Vector3(), around = new T.Vector3(), upwards = new T.Vector3();
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    const a = Math.atan2(positions.getZ(i),positions.getX(i)), latitude = Math.asin(y);
    surface(a,latitude,point);
    positions.setXYZ(i,point.x,point.y,point.z);
    if (Math.abs(y) < .999) {
      surface(a + .002,latitude,around).sub(surface(a - .002,latitude,point));
      surface(a,latitude + .002,upwards).sub(surface(a,latitude - .002,point));
      upwards.cross(around).normalize();
      normals.setXYZ(i,upwards.x,upwards.y,upwards.z);
    }
  }
  return geometry;
}

// The campus illustration locates crowns but does not identify individual trees.
// Tree dimensions below are visual proportions relative to the existing planting radius.
const crownForms = [
  { // Rounded, with a slightly higher central leader.
    trunkHeight: 1.55, forkHeight: .74, branchReach: .54, branchLift: 1.31,
    sideWidth: .52, sideHeight: .49, leaderLift: 1.70, leaderWidth: .67, leaderHeight: .52,
  },
  { // Spreading: outer limbs finish close to the height of a low, full crown.
    trunkHeight: 1.39, forkHeight: .74, branchReach: .53, branchLift: 1.32,
    sideWidth: .53, sideHeight: .38, leaderLift: 1.49, leaderWidth: .75, leaderHeight: .38,
  },
  { // Upright: a higher fork, ascending limbs and a prominent narrow leader.
    trunkHeight: 1.81, forkHeight: .88, branchReach: .31, branchLift: 1.52,
    sideWidth: .42, sideHeight: .58, leaderLift: 1.94, leaderWidth: .47, leaderHeight: .62,
  },
];

export function streetTreeMeshes(planted, elevation) {
  const count = planted.length;
  const counts = new Map();
  for (const { leafType = "broadleaf" } of planted)
    counts.set(leafType, (counts.get(leafType) ?? 0) + 1);
  const crown = crownGeometry(), textures = new Map(), canopy = new Map();
  for (const [type, trees] of counts) {
    const { tile, label, palette } = leafStyles[type];
    if (!textures.has(tile)) textures.set(tile, foliageTexture(type));
    const foliage = new T.InstancedMesh(crown,
      new T.MeshStandardMaterial({
        name: label,
        color: palette[0],
        map: textures.get(tile),
        roughness: 1,
      }), trees * 5);
    foliage.name = "绿地 · " + label;
    foliage.userData = { leafType: type, treeCount: trees };
    canopy.set(type, { foliage, next: 0 });
  }
  const trunkProfile = [[.43,0],[.28,.08],[.225,.28],[.165,.70],[.065,1]];
  const stems = new T.InstancedMesh(
    new T.LatheGeometry(trunkProfile.map(([x,y]) => new T.Vector2(x,y)), 7),
    new T.MeshStandardMaterial({ color: 0x786b59, roughness: 1 }), count);
  const limbs = new T.InstancedMesh(new T.CylinderGeometry(.06,.15,1,5),
    new T.MeshStandardMaterial({ color: 0x72634f, roughness: 1 }), count * 4);
  const dummy = new T.Object3D();
  const start = new T.Vector3(), end = new T.Vector3(), axis = new T.Vector3();
  const up = new T.Vector3(0,1,0);
  planted.forEach(({base,seed,r,leafType = "broadleaf"}, i) => {
    const batch = canopy.get(leafType), treeIndex = batch.next++;
    // Hash the planting index so neighbouring radii and colours do not prescribe a crown form.
    const bits = Math.imul(seed, 0x9e3779b1);
    const variant = (bits ^ (bits >>> 16)) >>> 0;
    const form = crownForms[leafType === "ginkgo" && variant % 3 ? 2 : variant % crownForms.length];
    const rise = elevation(base), angle = seed * 2.4;
    const thickness = .68 + .095 * r;
    dummy.rotation.set(0,angle,0);
    dummy.position.set(base.x,rise,base.z);
    dummy.scale.set(thickness,r * form.trunkHeight,thickness);
    dummy.updateMatrix();
    stems.setMatrixAt(i,dummy.matrix);

    for (let j = 0; j < 5; j++) {
      const top = j === 4;
      const phase = angle * 3.1 + j * 2.3;
      const a = angle + j * Math.PI / 2 + .27 * Math.sin(phase);
      const reach = r * (top ? .12 : form.branchReach + .09 * Math.cos(phase));
      const lift = r * (top ? form.leaderLift : form.branchLift + .14 * Math.sin(phase));
      end.set(base.x + Math.cos(a) * reach, rise + lift, base.z + Math.sin(a) * reach);
      if (!top) {
        start.set(base.x, rise + r * (form.forkHeight + j * .075), base.z);
        axis.subVectors(end,start);
        dummy.position.copy(start).lerp(end,.5);
        dummy.scale.set(thickness,axis.length(),thickness);
        dummy.quaternion.setFromUnitVectors(up,axis.normalize());
        dummy.updateMatrix();
        limbs.setMatrixAt(i * 4 + j,dummy.matrix);
      }
      dummy.rotation.set(.14 * Math.cos(phase), -a, .19 * Math.sin(phase));
      dummy.position.copy(end);
      const width = top ? form.leaderWidth : form.sideWidth + .05 * Math.sin(phase);
      dummy.scale.set(r * width, r * (top ? form.leaderHeight : form.sideHeight), r * width * .81);
      dummy.updateMatrix();
      batch.foliage.setMatrixAt(treeIndex * 5 + j,dummy.matrix);
    }
  });
  stems.name = "绿地 · 树干";
  limbs.name = "绿地 · 冠下分枝";
  return [stems, limbs, ...Array.from(canopy.values(), b => b.foliage)];
}
