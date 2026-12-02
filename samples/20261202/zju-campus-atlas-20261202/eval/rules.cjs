const guide=require('../details/campus-lap.json');
const stride=120, roadMarks=[2748,2756,2760,2764,2768,2772,2780,2790,2800], bridgeMarks=[3693,3704,3720,3736,3752];
const libraryWindows=[[120,124],[156,160]];
const sectionKey=i=>'section-'+String(i+1).padStart(2,'0');
const roadsideShots=[
  {at:300,view:'right',file:'park-edge.png',caption:'海纳苑 · 临园步道'},
  {at:1320,view:'left',file:'residence-edge.png',caption:'银泉 · 宿舍门前'},
  {at:2400,view:'right',file:'court-edge.png',caption:'紫云 · 球场路缘'},
  {at:5040,view:'left',file:'quad-edge.png',caption:'医学组团 · 庭前步道'},
];
const cases = target=>[
  {id:'lap',kind:'测量',title:'整圈通行与回到澄月',rule:'沿连续、无折返的环线实骑，十段都取景，到站自动停下，回到出发点 4 米内。'},
  {id:'road',kind:'测量',title:'青溪 · 路面没有被绿带盖住',rule:'在进出小广场的九个截面，轮下须有当前路段的路面。铺面上方不能盖有其他物件，轮与路面高差不超过 0.10 米。',files:['road.jpg']},
  {id:'bridge',kind:'测量',title:'阳明桥 · 车轮落在可见桥面上',rule:'五个截面都能在轮下识别阳明桥行车面，路网与桥面高差不超过 0.10 米；邻近悬空的另一块桥板不算。',files:['bridge.jpg']},
  ...guide.sections.map(({name},i)=>({id:sectionKey(i),kind:'看图',title:name,rule:'依次看正前和两侧：道路可循、沿途地点有可辨认的用途，建筑首层或岸线植被有前后层次。任一取样点明显不过线，记里程和朝向。',files:[sectionKey(i)+'.jpg']})),
  {id:'door',kind:'看图',title:'碧峰三幢 · 从街边找到宿舍入口',rule:'从骑行侧面认出楼体，步行时能指明铺面怎样接门；近看门厅与普通窗有明确区别，外廊、山墙与校图照片相符。鼠标和触屏点雨棚下的铺石，都要能走到那里。',files:['bifeng-ride.jpg','door-near.jpg','door-street.jpg'],ref:'https://map.zju.edu.cn/upload/entity/thumb/43_20160923102841%28DN-XB%29.jpg'},
  {id:'garden',kind:'看图',title:'潘方仁求是馆 · 南园景石与花境',rule:'从步道上先读到景石和白墙，走近才读到花叶。灌木、低花和裸露地面能分层，不是一排等高的硬片。',files:['garden.jpg'],ref:'https://zulg.zju.edu.cn/__local/7/CD/D6/A75C9A7E0767A3C8FD3DAB51F79_FB7E6461_4F858.jpg'},
  {id:'finish',kind:'看图',title:'三渲二 · 近柱、门洞和远景',rule:'同机位看铜门楼，前柱与后廊分开，门洞比远窗、叶缘更醒目。不能靠去光照或通通加黑边过线。',files:target==='daylight'?['gate.jpg','gate-ink.jpg','gate-off.jpg']:['gate.jpg']},
  {id:'noise',kind:'看回放',title:'街景噪点与柏油闪动',rule:'按原尺寸看窗面、树冠，再看侧望球场和转弯的录像。平墙不能起斜纹，远处场线不能闪成白点；近处仍要分得清篮架、车轮、围巾和门洞。主馆北侧另以 30 帧/秒推进骑行：在 120–124 米和 156–160 米，左侧灰车道须只有一层面层；框内相邻帧的逐像素亮度差平均值不得超过 3/255。',files:['library-road.png','door-detail.png','court-edge.png','court-pass.webm','rider.webm']},
  {id:'roadside',kind:'看图',title:'街沿 · 四处能否看出不同用途？',rule:'在四处原尺寸侧视图中看车道之外：宿舍的门前步道与绿篱、球场通透的围栏、林缘开放的空隙、教学庭前的停留空间。不能只有路面变色；入口不能被植池堵住，前后景应当能分开。每处都须说得出区别。侧骑经过 2,430 米时，柏油上不能冒出植床的叶片或缘石。',files:[...roadsideShots.map(s=>s.file),'court-pass.webm']},
  {id:'motion',kind:'看回放',title:'横屏骑行与竖屏经过青溪',rule:'按骑行视角看转弯、回到澄月停车、竖屏过青溪：前路不因转向或遮挡而丢失，停车后镜头不漂，竖屏上能沿路缘骑出。',files:['rider.webm','arrival.webm','portrait.webm','rider-strip.jpg','arrival-strip.jpg','portrait-strip.jpg']}
];
function samples(metres){
  if (!Number.isFinite(metres) || metres<=0 || metres>100000) return [];
  const marks=[];for(let m=0;m<metres;m+=stride) marks.push(m);
  return [...marks,metres];
}
function libraryRoadVerdict(windows) {
  for (const [i,[from,to]] of libraryWindows.entries()) {
    const rows=windows?.[i];
    if (!rows || rows.length<10 || Math.abs(rows[0].at-from)>.3 || Math.abs(rows.at(-1).at-to)>.4 ||
      rows.some((r,j)=>!Number.isFinite(r.at) || (j && !(r.at>rows[j-1].at && r.at-rows[j-1].at<.5 && Number.isFinite(r.delta)))))
      return {status:'pending',note:'缺少主馆北侧 '+from+'–'+to+' 米的连续骑行画面。'};
    for (const r of rows) {
      if (r.sites?.length!==1 || r.sites[0]!=='library-north')
        return {status:'failed',note:'主馆北侧 '+r.at.toFixed(1)+' 米：灰车道没有唯一的通行面。'};
      if (r.delta>3) return {status:'failed',note:'主馆北侧 '+r.at.toFixed(1)+' 米：灰车道相邻帧的亮度差为 '+r.delta.toFixed(1)+'/255，超过 3/255。'};
    }
  }
  return null;
}
function automatic(id,c) {
  const result=(ok,note)=>({status:ok?'passed':'failed',note});
  if (id==='lap'){
    const {course,end,separation,stations}=c, expected=samples(course?.metres);
    const complete=expected.length>=2 && stations?.length===expected.length && expected.every((m,i)=>{
      const s=stations[i];return s && s.target===m && Math.abs(s.at-m)<1 && s.angles===3;
    }) && guide.sections.every(({name},i)=>course.sections?.[i]?.name===name && stations.some(s=>s.section===i));
    const ok=complete && course.connected===true && course.legs>0 && end?.moving===false && end.autoDrive===false && end.notice?.includes('回到澄月') && Number.isFinite(separation) && separation<4 && Array.isArray(c.errors) && !c.errors.length;
    return result(ok,(course?.metres?.toFixed(1)??'—')+' 米；'+(stations?.length??0)+' 处三向取景；终点距起点 '+(separation?.toFixed(2)??'—')+' 米。'+(!ok?' 核对闭环、停车、分段覆盖和浏览器错误。':' 已自动停车。'));
  }
  const marks=id==='road'?roadMarks:bridgeMarks;
  const rows=c[id] || [], bad=[];
  for(const m of marks) {
    const r=rows.find(s=>s.target===m), top=r?.top, road=r?.road, deck=r?.deck;
    const finite=v=>Number.isFinite(v);
    const grounded=r && Math.abs(r.at-m)<1 && road?.onEdge===true && finite(r.foot) && finite(road.y) && finite(top?.y) && Math.abs(r.foot-road.y)<=.1;
    // Only a mapped road or the named deck may cover the network surface.
    const visible=top?.onEdge===true || (id==='bridge' && top?.namedDeck===true);
    if (!grounded || !visible || Math.abs(top.y-r.foot)>.1 || (id==='bridge' && !(deck?.namedDeck && deck.id==='993' && deck.id!==road.id && finite(deck.y) && Math.abs(deck.y-road.y)<=.1))) bad.push(m);
  }
  const exemplar=rows.find(r=>bad.includes(r.target));
  let note=(marks.length-bad.length)+' / '+marks.length+' 个截面满足门槛。';
  if(bad.length) note+=' 未过：'+bad.join('、')+' 米。';
  if(exemplar?.top && exemplar.road) note+=id==='road'?' 车下是「'+exemplar.top.part+'」（'+exemplar.top.y+' 米），路面 '+exemplar.road.y+' 米。':' 车行面 '+exemplar.road.y+' 米；'+(exemplar.deck?'桥面 '+exemplar.deck.y+' 米。':('车轮轴线未击中阳明桥桥面。'+(rows.find(r=>r.nearby)?.nearby?'旁侧测得桥板 '+rows.find(r=>r.nearby).nearby.y+' 米。':'')));
  return result(!bad.length,note);
}
function judge(c,review,{target,identity,exists}){
  const all=cases(target);
  if(!c || c.target!==target || c.identity!==identity || c.error || !c.complete)
    return {accepted:false,status:c?.error || (c && c.identity!==identity)?'error':'pending',reason:c?.error || (c && c.identity!==identity?'候选页面或验收规则已变，需要重新采集。':'尚无本版的完整采集。'),results:[]};
  const reviewed=!!c.runId && review?.runId===c.runId && review?.reviewer?.trim();
  const m=c.motion, route=c.course?.metres;
  const courtPass=m?.court?.start>=2393 && m.court.start<=2395 && m.court.end>=2435 && Math.abs(m.court.azimuth+.34*Math.PI)<.01;
  const motionReady=m?.desktop?.turnDegrees>=45 && m.desktop.end-m.desktop.start>=20 && m.desktop.viewport?.[0]>m.desktop.viewport?.[1]
    && m?.arrival?.stoppedFrames>=10 && Math.abs(m.arrival.end-route)<1
    && m?.portrait?.start<=2748 && m.portrait.end>=2800 && m.portrait.viewport?.[0]===390 && m.portrait.viewport?.[1]===844;
  const results=all.map(spec=>{
    let verdict;
    const files=spec.files||[], absent=files.filter(f=>!exists(f));
    const scores=reviewed ? review.items?.[spec.id] : null;
    const libraryIssue=spec.id==='noise' && libraryRoadVerdict(c.libraryAsphalt);
    if(spec.kind==='测量') verdict=automatic(spec.id,c);
    else if(libraryIssue) verdict=libraryIssue;
    else if(spec.id==='door' && (!c.doorApproach?.mouse || !c.doorApproach.touch)) verdict={status:'pending',note:'缺少鼠标或触屏走到门廊铺石的实测。'};
    else if(spec.id==='door' && [c.doorApproach.mouse,c.doorApproach.touch].some(p=>!p.stopped || p.site!=='bifeng-forecourt' || !(p.distanceToPaving<=.35))) verdict={status:'failed',note:'点碧峰三幢雨棚下的铺石，至少一端没有沿庭前步道走到所点之处。'};
    else if((spec.id==='noise' || spec.id==='roadside') && !courtPass) verdict={status:'pending',note:'缺少侧望紫云球场、连续骑过 2,430 米的片段。'};
    else if(spec.id==='noise' && !(m?.desktop?.turnDegrees>=45)) verdict={status:'pending',note:'缺少至少 45° 的宿舍街口转弯回放。'};
    else if(spec.id==='motion' && !motionReady) verdict={status:'pending',note:'本次回放未覆盖至少 45° 的转弯、到站后十帧或 390 × 844 竖屏完整过青溪。'};
    else if(reviewed && ['passed','failed'].includes(scores?.status) && scores.note?.trim()) verdict={status:scores.status,note:scores.note.trim()};
    else verdict={status:'pending',note:'等待查看本次取景，并填写判断及具体位置。'};
    if(absent.length && verdict.status!=='failed') verdict={status:'pending',note:'缺少本次证据：'+absent.join('、')};
    else if(absent.length) verdict.note+=' 缺少画面：'+absent.join('、');
    return {...spec,...verdict};
  });
  const status=results.some(r=>r.status==='failed')?'failed':results.some(r=>r.status!=='passed')?'pending':'passed';
  return {accepted:status==='passed',status,results};
}
module.exports={stride,roadMarks,bridgeMarks,roadsideShots,sectionKey,cases,samples,judge,libraryWindows};
