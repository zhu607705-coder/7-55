// Instrument the same packaged page in a private browser. Nothing is injected into the public map.
const fs=require('node:fs'), path=require('node:path'), {pathToFileURL}=require('node:url');
const {observation}=require('../tools/verify_campus_lap.cjs');
const {samples,roadMarks,bridgeMarks,roadsideShots,sectionKey,libraryWindows}=require('./rules.cjs');
const root=path.resolve(__dirname,'..');
function targetFiles(target){
  const dir=target==='daylight'?'studies/daylight/':'';
  return {page:dir+'index.html',asset:dir+(dir?'study.bundle.js':'atlas.bundle.js'),builder:dir?dir+'build.mjs':'tools/build.mjs'};
}
const instrument=observation+'\nimport {streetProbe} from "./eval/scene.js"; window.streetProbe=streetProbe(world,walk);window.evalStation=()=>[walk.streetId,walk.streetStop];window.evalHeading=()=>walk.actor.figure.rotation.y;'+
  '\nwindow.evalStill=(lossless=false)=>{world.campusInk.render(world.scene,world.streetEye||world.camera,world.sun);return world.renderer.domElement.toDataURL(lossless?"image/png":"image/jpeg",.91).split(",")[1]};'+
  `\nwindow.evalMotion=(azimuth=0)=>{
    walk.tick(walk.last+80);cancelAnimationFrame(walk.frame);
    const cam=world.camera,pivot=world.controls.target;
    const p=cam.position.clone(),q=cam.quaternion.clone();
    if(azimuth){
      cam.position.sub(pivot).applyAxisAngle(new LapThree.Vector3(0,1,0),azimuth).add(pivot);
      cam.lookAt(pivot);cam.updateMatrixWorld();
    }
    const eye=world.rideArm.resolve(cam,pivot,performance.now(),!!azimuth);
    world.campusInk.render(world.scene,eye,world.sun);
    if(azimuth){cam.position.copy(p);cam.quaternion.copy(q);cam.updateMatrixWorld();}
    return walk.rideStation;
  };`;
async function contact(page,rows) {
  return page.evaluate(async rows=>{
    const w=400,h=240,header=25, canvas=document.createElement('canvas');
    canvas.width=3*w;canvas.height=header+rows.length*(h+header);
    const ctx=canvas.getContext('2d');ctx.fillStyle='#203b36';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='white';ctx.font='16px sans-serif';['前方','左侧','右侧'].forEach((s,j)=>ctx.fillText(s,j*w+8,18));
    for (let i=0;i<rows.length;i++) {
      const y=header+i*(h+header);for(const [j,key] of ['front','left','right'].entries()){
        const img=new Image();img.src='data:image/jpeg;base64,'+rows[i].views[key];await img.decode();ctx.drawImage(img,j*w,y,w,h);
        ctx.fillText(Math.round(rows[i].at)+' m',j*w+8,y+h+18);
      }
    }
    return canvas.toDataURL('image/jpeg',.9).split(',')[1];
  },rows);
}
async function capture(target,evidence) {
  const {chromium}=require('playwright'), t=targetFiles(target);
  const {bundle}=await import(pathToFileURL(path.join(root,t.builder)).href);
  if(!Buffer.from(await bundle()).equals(fs.readFileSync(path.join(root,t.asset))))
    throw Error('源码与页面正在加载的包不同，请先按该版本说明重新构建。');
  const script=Buffer.from(await bundle(instrument));
  const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader',...(process.platform==='darwin'?['--use-angle=metal']:[])]});
  const base=pathToFileURL(path.join(root,t.page)).href, errors=[];
  const save=(f,data)=>fs.writeFileSync(path.join(evidence,f),Buffer.from(data,'base64'));
  async function open(viewport,touch=false) {
    const p=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/'+path.basename(t.asset)+'*',r=>r.fulfill({contentType:'text/javascript',body:script}));
    return p;
  }
  async function begin(p) {
    await p.goto(base+'?activity=cycle&route=campus-loop',{timeout:120000});
    await p.waitForFunction(()=>window.lapAudit);
    if(target==='daylight' && await p.locator('#finishStudy').inputValue()!=='2') throw Error('本次采集没有使用淡彩留线。');
    return p.evaluate(()=>lapAudit.begin());
  }
  async function street(p,place,side='near'){
    await p.goto(base+'?activity=street&place='+place+'&side='+side,{timeout:120000});
    await p.waitForFunction(()=>window.evalStill && document.querySelector('#walkToggle')?.getAttribute('aria-pressed')==='true');
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const [id,stop]=await p.evaluate(()=>evalStation());
    if(id!==place || stop!==side) throw Error('步行取景地点不符：'+[id,stop].join('/'));
    return p.evaluate(()=>evalStill());
  }
  async function walkOntoPorch(p,touch) {
    const point=await p.evaluate(()=>streetProbe.porchPoint());
    if(point) {
      if(touch) await p.touchscreen.tap(...point); else await p.mouse.click(...point);
    }
    return p.evaluate(()=>streetProbe.finishPorchWalk());
  }
  async function record(p,from,frames,file,azimuth=0){
    await begin(p);
    const r=await p.evaluate(async ({from,frames,azimuth})=>{
      // Long approaches are broken into measured legs: advance() also detects a stalled rider.
      for(let m=1000;m<from;m+=1000) lapAudit.advance(m);
      const start=lapAudit.advance(from).at, src=document.querySelector('#stage canvas');
      const cap=document.createElement('canvas');cap.width=src.width;cap.height=src.height;
      const cc=cap.getContext('2d',{alpha:false}), stream=cap.captureStream(0), track=stream.getVideoTracks()[0];
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2000000});
      const chunks=[],done=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=resolve;recorder.onerror=e=>reject(e.error);});
      const strip=document.createElement('canvas'), w=Math.round(200*cap.width/cap.height);
      strip.width=w*6;strip.height=223;const ctx=strip.getContext('2d');ctx.fillStyle='#203b36';ctx.fillRect(0,0,strip.width,strip.height);
      ctx.fillStyle='#fff';ctx.font='14px sans-serif';let col=0,end=start,first=evalHeading(),turn=0,stoppedFrames=0;recorder.start();
      try {
        for(let i=0;i<frames;i++){
          const clock=performance.now();end=evalMotion(azimuth);cc.drawImage(src,0,0);track.requestFrame();
          const angle=evalHeading()-first;turn=Math.max(turn,Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle))));
          if(!lapAudit.ended().moving) stoppedFrames++;
          if(i===Math.round(col*(frames-1)/5)){ctx.drawImage(cap,w*col,0,w,200);ctx.fillText(Math.round(end)+' m',w*col+2,217);col++;}
          await new Promise(r=>setTimeout(r,Math.max(0,80-(performance.now()-clock))));
        }
      } finally {recorder.stop();await done;stream.getTracks().forEach(t=>t.stop());}
      const blob=new Blob(chunks,{type:'video/webm'}), v=document.createElement('video'), url=URL.createObjectURL(blob);
      try {
        v.src=url; await new Promise((yes,no)=>{v.onloadeddata=yes;v.onerror=()=>no(Error('骑行回放无法解码'))});
        if(!v.videoWidth || !blob.size || end-start<12) throw Error('未录到连续前进的骑行画面');
      } finally {v.removeAttribute('src');v.load();URL.revokeObjectURL(url);}
      const video=await new Promise((r,j)=>{const b=new FileReader();b.onload=()=>r(b.result.split(',')[1]);b.onerror=j;b.readAsDataURL(blob);});
      return {video,strip:strip.toDataURL('image/jpeg',.9).split(',')[1],start,end,frames,azimuth,turnDegrees:turn*180/Math.PI,stoppedFrames,viewport:[innerWidth,innerHeight]};
    },{from,frames,azimuth});
    save(file+'.webm',r.video);save(file+'-strip.jpg',r.strip);delete r.video;delete r.strip;return r;
  }
  try {
    const p=await open({width:800,height:480}), course=await begin(p), grid=samples(course.metres);
    const stations=[],road=[],bridge=[], all=[...new Set([...grid,...roadMarks,...bridgeMarks,...roadsideShots.map(s=>s.at),2205])].sort((a,b)=>a-b);
    let prev=-1,rows=[],last=null;
    for(const m of all) {
      const section=course.sections.findLastIndex(s=>m>=s.from);
      if(prev!==section && rows.length){save(sectionKey(prev)+'.jpg',await contact(p,rows));rows=[];}
      prev=section;
      const s=await p.evaluate(m=>lapAudit.advance(m),m===course.metres?m+1:m);
      const edge=roadsideShots.find(shot=>shot.at===m);
      if(edge) save(edge.file,await p.evaluate(view=>lapAudit.views(false,true)[view],edge.view));
      if(grid.includes(m) || [2205,2760,3720].includes(m)) {
        const views=await p.evaluate(()=>lapAudit.views(false));
        if(grid.includes(m)){rows.push({at:s.at,views});stations.push({target:m,at:s.at,section,angles:Object.keys(views).length});}
        if(m===2205)save('bifeng-ride.jpg',views.right);
        if(m===2760)save('road.jpg',views.front);
        if(m===3720)save('bridge.jpg',views.front);
      }
      if(roadMarks.includes(m)||bridgeMarks.includes(m)){
        const isBridge=bridgeMarks.includes(m);
        (isBridge?bridge:road).push({target:m,...await p.evaluate(b=>streetProbe.crossSection(b),isBridge)});
      }
      last=s;
    }
    if(rows.length)save(sectionKey(prev)+'.jpg',await contact(p,rows));
    const end=await p.evaluate(()=>lapAudit.ended()), separation=Math.hypot(last.position[0]-course.start.position[0],last.position[2]-course.start.position[2]);
    const motion={desktop:await record(p,2170,180,'rider'),court:await record(p,2394,78,'court-pass',-Math.PI*.34),
      arrival:await record(p,course.metres-26,85,'arrival')};await p.close();
    const library=await open({width:960,height:540}), libraryAsphalt=[];
    await library.goto(base+'?activity=ride&place=1222',{timeout:120000});
    await library.waitForFunction(()=>window.streetProbe && document.querySelector('#rideToggle')?.getAttribute('aria-pressed')==='true');
    for (const [from,to] of libraryWindows) {
      const {rows,image}=await library.evaluate(([a,b])=>streetProbe.libraryAsphalt(a,b),[from,to]);
      libraryAsphalt.push(rows);
      if (to===libraryWindows.at(-1)[1]) save('library-road.png',image);
    }
    await library.close();
    const phone=await open({width:390,height:844},true);motion.portrait=await record(phone,2742,103,'portrait');
    await street(phone,'927');const doorApproach={touch:await walkOntoPorch(phone,true)};await phone.close();
    const foot=await open({width:1024,height:640});
    save('door-near.jpg',await street(foot,'927'));
    save('door-detail.png',await foot.evaluate(()=>evalStill(true)));
    doorApproach.mouse=await walkOntoPorch(foot,false);
    save('door-street.jpg',await street(foot,'927','street'));
    save('garden.jpg',await street(foot,'70000063','street'));save('gate.jpg',await street(foot,'zjg-qiushi-gate'));
    if(target==='daylight')for(const [value,name] of [['0','ink'],['1','off']]){
      await foot.locator('#finishStudy').selectOption(value);
      save('gate-'+name+'.jpg',await foot.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(evalStill())))));
    }
    return {course:{...course,connected:true},stations,end,separation,road,bridge,motion,doorApproach,libraryAsphalt,errors};
  } finally {await browser.close();}
}
module.exports={targetFiles,capture};
