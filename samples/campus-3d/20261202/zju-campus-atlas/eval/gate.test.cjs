const test=require('node:test'), assert=require('node:assert/strict');
const {judge,cases,samples,roadMarks,bridgeMarks,libraryWindows}=require('./rules.cjs');
const guide=require('../details/campus-lap.json');
function example() {
  const edge={id:'road',onEdge:true,y:.44,part:'车道'}, named={id:'993',onEdge:false,y:.426,namedDeck:true};
  const marks=(ms,deck)=>ms.map(m=>({target:m,at:m,foot:.442,road:edge,top:deck||edge,deck}));
  const metres=5917, stations=samples(metres).map((m,i)=>({target:m,at:m,angles:3,section:Math.min(9,Math.floor(i/5))}));
  const c={identity:'A',target:'daylight',runId:'trip-a',complete:true,course:{connected:true,metres,legs:173,sections:guide.sections},stations,
    end:{moving:false,autoDrive:false,notice:'回到澄月'},separation:.25,errors:[],road:marks(roadMarks),bridge:marks(bridgeMarks,named),
    libraryAsphalt:libraryWindows.map(([from,to])=>Array.from({length:17},(_,i)=>({at:from+i*(to-from)/16,delta:i ? .1 : null,sites:['library-north']}))),
    doorApproach:Object.fromEntries(['mouse','touch'].map(k=>[k,{stopped:true,site:'bifeng-forecourt',distanceToPaving:.10}])),
    motion:{court:{start:2394,end:2444,azimuth:-Math.PI*.34},desktop:{turnDegrees:70,start:2170,end:2250,viewport:[800,480]},arrival:{end:metres,stoppedFrames:14},portrait:{start:2742,end:2808,viewport:[390,844]}}};
  const review={runId:c.runId,reviewer:'判定器测试',items:Object.fromEntries(cases('daylight').filter(r=>r.kind!=='测量').map(r=>[r.id,{status:'passed',note:'单元测试输入'}]))};
  return {c,review,options:{target:'daylight',identity:'A',exists:()=>true}};
}
function run(edit=()=>{}){const f=example();edit(f);return judge(f.c,f.review,f.options);}
function status(r,id){return r.results.find(x=>x.id===id)?.status;}
test('所有实测、分段、重点复看与证据齐备才签发通过',()=>{
  const r=run();assert.equal(r.accepted,true);assert.equal(r.status,'passed');assert.equal(r.results.length,19);
});
test('闭环成功且绿带仅高数厘米，也必须拦下',()=>{
  const r=run(({c})=>{c.road[2].top={onEdge:false,y:.481,part:'绿带'};});
  assert.equal(status(r,'lap'),'passed');assert.equal(status(r,'road'),'failed');assert.equal(r.accepted,false);
});
test('有一条可骑的路或隔壁有桥，均不能替代车轮下的阳明桥',()=>{
  const r=run(({c})=>{c.bridge[1].deck=null;c.bridge[1].nearby={y:3.6};});
  assert.equal(status(r,'bridge'),'failed');
  assert.equal(status(run(({c})=>{c.bridge.forEach(s=>s.deck={...s.deck,y:3.6});}),'bridge'),'failed');
  assert.equal(status(run(({c})=>{c.bridge[0].deck={...c.bridge[0].road,namedDeck:true};}),'bridge'),'failed');
});
test('门廊看得见但点不到，门前步行不通过',()=>{
  assert.equal(status(run(f=>{f.c.doorApproach.touch.distanceToPaving=19;}),'door'),'failed');
  assert.equal(status(run(f=>{delete f.c.doorApproach.mouse;}),'door'),'pending');
});
test('缺测点、没到站、没有停、漏一侧视图，都不能以已跑完代替',()=>{
  for(const edit of [f=>f.c.stations.pop(),f=>f.c.end.autoDrive=true,f=>f.c.separation=4,f=>f.c.stations[3].angles=2,f=>f.c.errors.push('WebGL error')])assert.equal(status(run(edit),'lap'),'failed');
  assert.equal(status(run(({c})=>c.road.pop()),'road'),'failed');
});
test('缺少任何分区评语、没有判断理由或证据缺失，均为待验',()=>{
  for(const edit of [f=>delete f.review.items['section-04'],f=>f.review.items.door.note='  ',f=>f.options.exists=(file)=>file!=='garden.jpg',f=>f.review.reviewer='']) {
    const r=run(edit);assert.equal(r.status,'pending');assert.equal(r.accepted,false);
  }
});
test('一次视觉失败不能被其它项目抵消；同时缺证据也不能掩盖已测到的失败',()=>{
  const r=run(f=>{f.review.items.door.status='failed';delete f.review.items.finish;});
  assert.equal(r.status,'failed');assert.equal(status(r,'finish'),'pending');assert.equal(r.accepted,false);
});
test('旧版本页面、旧规则、另一趟复看和错误目标不能借用绿灯',()=>{
  assert.equal(run(f=>f.options.identity='B').status,'error');
  assert.equal(run(f=>f.c.error='未载入').status,'error');
  assert.equal(run(f=>f.review.runId='trip-b').status,'pending');
  assert.equal(run(f=>f.options.target='map').accepted,false);
  assert.equal(run(f=>f.c.complete=false).accepted,false);
});
test('转弯、停稳、完整竖屏片段缺一项就不能签发动态验收',()=>{
  for(const edit of [f=>f.c.motion.desktop.turnDegrees=2,f=>f.c.motion.arrival.stoppedFrames=0,f=>f.c.motion.portrait.end=2765,f=>f.c.motion.portrait.viewport=[800,480]])assert.equal(status(run(edit),'motion'),'pending');
});
test('没有侧向经过球场的录像或缺少临园取景，画面不能获准',()=>{
  assert.equal(status(run(f=>{delete f.c.motion.court}),'noise'),'pending');
  assert.equal(status(run(f=>{f.c.motion.court.azimuth=0}),'noise'),'pending');
  assert.equal(status(run(f=>{f.options.exists=file=>file!=='park-edge.png'}),'roadside'),'pending');
  assert.equal(status(run(f=>{f.c.motion.court.end=2428}),'roadside'),'pending');
});
test('主馆车道必须在运动中既无重面、也无亮度跳变，静帧不算',()=>{
  assert.equal(status(run(f=>f.c.libraryAsphalt.pop()),'noise'),'pending');
  assert.equal(status(run(f=>{f.c.libraryAsphalt[0][4].at=f.c.libraryAsphalt[0][3].at;}),'noise'),'pending');
  assert.equal(status(run(f=>f.c.libraryAsphalt[0][1].sites.push('library-frontage')),'noise'),'failed');
  assert.equal(status(run(f=>{f.c.libraryAsphalt[1][8].delta=21.9;}),'noise'),'failed');
});
