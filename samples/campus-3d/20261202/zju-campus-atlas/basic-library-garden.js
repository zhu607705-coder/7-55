// Local metres, east/south from the northwest corner of the basic library.
// The north-up aerial resolves the tilted paving grid. IMAP resolves the lawn,
// lakeside crowns and road-side row. The heights and planting palettes are estimates.
import * as T from "three";
import { MeshDraft } from "./mesh-draft.js";
import { leafSpray } from "./chengjun-court-planting.js";
import { drawTree } from "./planting.js";
import { insideRing } from "./survey.js";
import { streetCasterLayer } from "./street-light.js";
import survey from "./details/basic-library-garden.json";

// Replace canopy from the ground survey inside the forecourt only. The four
// woodland patches stay over land and stop short of the bridge approach and the lake.
const northGardenBoundary = [
  [11,-11],[12,-27],[15,-31],[23,-42],[25,-49],[22,-57],[29,-62],
  [47,-66],[59,-65],[65,-61],[89,-33],[98,-22],[84,-9],[42,-7],
];
const woodland = [
  ["临湖柳下草地",survey.bankLawn,0x8d9e72],
  ["湖岸桥头草地",survey.bridgeBed,0x92a67b],
  ["馆北疏林草地",survey.frontageBed,0x96a878],
  ["路侧树列草地",survey.eastBorder,0x839969],
];
const eastBeds = [
  [[106,7],[109,5],[115,14],[119,23],[117,27],[111,26],[107,21]],
  [[111,33],[118,32],[125,39],[128,47],[126,52],[117,53],[112,48]],
];
const square = survey.northCourt, inset = survey.insetPanel;
const eastApron = [
  [0,-3.5],[49,-4.5],[55,-8.4],[70,-11],[84.5,-12.4],[89,-15],[92,-18],[96.4,-21.6],
  [104,-7.6],[110,3],[120,21],[133,46.5],[129,56],[108,61.5],[101,52],
  [94,44],[94,0],[0,0],
];


export function inBasicNorthGarden(x,z) {
  return insideRing([x,z], northGardenBoundary);
}

function turf(d, name, ring, height, color) {
  d.flat(name, color, ring, height);
  for (let i=0;i<ring.length;i++) {
    const [x,z] = ring[i], [u,v] = ring[(i+1)%ring.length];
    d.quad("植地矮石侧缘",0xaaa995,[x,.32,z],[u,.32,v],[u,height,v],[x,height,z]);
  }
}

function bilinear([a,b,c,e],u,v) {
  return a.map((v0,i) => (v0*(1-u)+b[i]*u)*(1-v)+(e[i]*(1-u)+c[i]*u)*v);
}

// Split the stone into adjoining faces. Even in the distant orthographic view
// there are no superimposed paving layers competing for the same depth.
export function buildBasicGardenTiles(group,ctx,f,frame) {
  const [a,b] = square;
  const axis = frame(b[0],0,b[1]).sub(frame(a[0],0,a[1])).normalize();
  const d = new MeshDraft(frame,axis);
  const u = [0,.425,.71,1], v = [0,.345,.695,1];
  const anchors = v.map(z => u.map(x => bilinear(square,x,z)));
  [anchors[1][1],anchors[1][2],anchors[2][2],anchors[2][1]] = inset;
  function point(x,z) {
    const i=x<u[1]?0:x<u[2]?1:2, j=z<v[1]?0:z<v[2]?1:2;
    return bilinear([anchors[j][i],anchors[j][i+1],anchors[j+1][i+1],anchors[j+1][i]],
      (x-u[i])/(u[i+1]-u[i]),(z-v[j])/(v[j+1]-v[j]));
  }
  function cuts(stones,half) {
    return [0,...stones.flatMap(s=>[s-half,s+half]),1];
  }
  const spans=cuts([.035,.18,.30,u[1],.56,u[2],.82,.963],.0045);
  const courses=cuts([.035,.18,v[1],.52,v[2],.84,.963],.005);
  const stoneColors=[0xb5a391,0xb2a08c,0xbaad98,0xac9f8d];
  for(let i=0;i<spans.length-1;i++) for(let j=0;j<courses.length-1;j++) {
    const left=spans[i],right=spans[i+1],top=courses[j],bottom=courses[j+1];
    const x=(left+right)/2,z=(top+bottom)/2;
    const center=x>u[1] && x<u[2] && z>v[1] && z<v[2];
    const pale = i%2===1 || j%2===1, rim=i===0 || j===0 || i===spans.length-2 || j===courses.length-2;
    const name=center?"方格园中心嵌石":pale?"方格园浅色石带":rim?"林间小庭花岗石铺地":"方格园方石拼花";
    const color=center?0x847e6e:pale?0xd3c8b4:rim?0xae9f8b:stoneColors[(i+3*j)%4];
    d.paved(name,color,[point(left,top),point(right,top),point(right,bottom),point(left,bottom)],.32);
  }
  d.finish(group,ctx,f);
}

export function basicForecourtPaving(d) {
  for (const [name,ring,color] of woodland) d.flat(name,color,ring,.26);
  d.paved("基础馆前广场石铺地",0xc5bdac,eastApron,.32);
  // Outline of the 2.65 m path along survey.eastAccess, mitered at the bends
  // and trimmed against both the tilted square and the apron at junction 795.
  const path = [
    [70.738,-36.473],[67.418,-45.325],[62.705,-45.325],[61.844,-44.921],
    [62.227,-42.174],[63.295,-42.675],[65.582,-42.675],[68.262,-35.527],
    [72.004,-25.905],[86.817,-21.703],[94.986,-20.443],[96.4,-21.6],
    [97.215,-20.099],[97.498,-20.055],[97.902,-22.675],[87.383,-24.297],[73.996,-28.095],
  ];
  d.paved("林间小庭入口石径",0xbab3a0,path,.32);
  for(const ring of eastBeds) turf(d,"藕舫路一侧树池",ring,.47,0x88976d);
  for(const x of [60.1,69.0,77.9,86.8]) {
    d.flat("前庭横向分仓石带",0xab9f8f,[[x,-8.6],[x+.18,-8.6],[x+.18,-5.2],[x,-5.2]],.334);
  }
  for(const z of [5,15,25,35])
    d.flat("前庭横向分仓石带",0xab9f8f,[[99.2,z],[105,z],[105,z+.17],[99.2,z+.17]],.334);
}

// The existing pedestrian route passes around the grove, keeping the marked
// inner square open. No species or commemorative use is assigned to it.
const eastTrees=[[111.4,13,3.4],[114.6,21,3.0],[118.4,40,3.6],[122.4,46,3.2]];
const colors = [[0x566d4a,0x6d835a,0x829669,0x97a778],[0x63784d,0x7f8d54,0x95a069,0xa4ad76],
  [0x794f43,0x986555,0xb07d61,0xbb8c6c]];

function tree(d,x,z,h,i,palette) {
  const theta=i*2.39996, trunk=0x7f7160;
  const fork=[x,.32+h*.38,z];
  d.rod("前庭分枝乔木主干",trunk,[x,.3,z],fork,Math.max(.115,h*.028),7);
  for(let j=0;j<5;j++) {
    const angle=theta+j*2.39996, spread=h*(.265-.033*j), y=.32+h*(.58+j*.077);
    const dx=spread*Math.cos(angle), dz=spread*Math.sin(angle);
    d.rod("前庭斜枝",trunk,fork,[x+dx,y,z+dz],h*(.019-.0016*j),6);
    leafSpray(d,"基础馆树庭分层叶簇",x+dx,y,z+dz,h*(.285-.015*j),h*.27,angle,palette);
  }
}

export function buildBasicGardenTrees(ctx,f,frame) {
  const canopy=new T.Group();
  canopy.name="基础馆北侧树庭与路边树池";
  canopy.userData={id:f.id,kind:f.kind,ownerBuildingId:"830",upperLayer:true};
  const d=new MeshDraft(frame);
  const beds=[...Object.entries(survey.canopy),["eastCourt",eastTrees]];
  for (const [bed,trees] of beds) trees.forEach(([x,z,r],i)=>{
    const willowy=bed==="bankLawn" && [0,3,5].includes(i) || bed==="frontageBed" && i===0;
    if(willowy) drawTree(d,x,z,.26,r*2.23,true,i*.91);
    else {
      const autumn=bed==="eastBorder" && i===1 || bed==="bridgeBed" && i===0;
      tree(d,x,z,Math.max(4.2,r*1.98),i+Math.abs(x*.12),colors[autumn?2:i%2]);
    }
  });
  d.finish(canopy,ctx,f);
  for(const mesh of canopy.children) mesh.layers.enable(streetCasterLayer);
  ctx.root.add(canopy);
}
