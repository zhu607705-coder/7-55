const fs=require('node:fs'),path=require('node:path'),{randomUUID,createHash}=require('node:crypto');
const {capture,targetFiles}=require('./capture.cjs'),{cases,judge}=require('./rules.cjs'),{html,labels}=require('./report.cjs');
const root=path.resolve(__dirname,'..'),[action='judge',target='daylight']=process.argv.slice(2);
if(!['capture','judge'].includes(action) || !['daylight','map'].includes(target)){ console.error('用法：node eval/run.cjs capture|judge daylight|map');process.exit(2); }
const out=path.join(__dirname,'results',target);fs.mkdirSync(out,{recursive:true});
const load=name=>fs.existsSync(path.join(out,name))?JSON.parse(fs.readFileSync(path.join(out,name),'utf8')):null;
function write(name,value){const dest=path.join(out,name),tmp=dest+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,typeof value==='string'?value:JSON.stringify(value,null,2)+'\n');fs.renameSync(tmp,dest);}
// A decision follows the precise distributable and measurement recipe, not a mutable branch name or mtime.
function identity(){const t=targetFiles(target),h=createHash('sha256');
  for(const f of [t.page,t.asset,'style.css','details/campus-lap.json','tools/verify_campus_lap.cjs','eval/scene.js','eval/capture.cjs','eval/rules.cjs']){
    const b=fs.readFileSync(path.join(root,f));h.update(f+'\0'+b.length+'\0');h.update(b);
  }return h.digest('hex');
}
function publish(r,c,review) {
  const report={target,runId:c?.runId??null,identity:c?.identity??null,capturedAt:c?.capturedAt??null,scope:'澄月环校十段、主馆北侧骑行与碧峰、求是馆、铜门楼步行支线',
    coverage:c?.complete?{metres:c.course.metres,stations:c.stations.length,sections:c.course.sections.length,legs:c.course.legs}:null,
    reviewer:review?.runId===c?.runId?review?.reviewer||null:null,...r};
  write('index.html',html(report));write('report.json',report);
  const n=k=>r.results.filter(v=>v.status===k).length;
  console.log(labels[r.status]+' · '+target+'：'+n('passed')+' 项通过，'+n('failed')+' 项未通过，'+n('pending')+' 项待验。'+(r.reason||''));console.log(path.join(out,'index.html'));
  return r.status==='passed'?0:r.status==='failed'?1:2;
}
async function main(){
  let c;
  try {
    const rev=identity();let staging;
    if(action==='capture'){
      c={runId:randomUUID(),target,identity:rev,capturedAt:new Date().toISOString(),complete:false};write('capture.json',c);
      publish({accepted:false,status:'pending',reason:'正在采集本次骑行；上次标记已失效。',results:[]},c);
      staging=fs.mkdtempSync(path.join(out,'.collect-'));
      try {
        const raw=await capture(target,staging);
        if(identity()!==rev) throw Error('采集时页面或验收规则发生变化，请重新采集。');
        const evidence=path.join(out,'evidence'),old=staging+'-old';
        if(fs.existsSync(evidence)) fs.renameSync(evidence,old);
        try {fs.renameSync(staging,evidence);} catch(e){if(fs.existsSync(old))fs.renameSync(old,evidence);throw e;}
        fs.rmSync(old,{recursive:true,force:true});
        const files=Object.fromEntries(fs.readdirSync(evidence).map(f=>[f,fs.statSync(path.join(evidence,f)).size]));
        const items=Object.fromEntries(cases(target).filter(r=>r.kind!=='测量').map(r=>[r.id,{status:'pending',note:''}]));
        write('review-template.json',{runId:c.runId,reviewer:'',items});c={...c,...raw,files,complete:true};write('capture.json',c);
      } finally {fs.rmSync(staging,{recursive:true,force:true});}
    } else c=load('capture.json');
    const exists=f=>{const name=path.join(out,'evidence',f);return c?.files?.[f]>0 && fs.existsSync(name) && fs.statSync(name).size===c.files[f];};
    const review=load('review.json');return publish(judge(c,review,{target,identity:rev,exists}),c,review);
  } catch(e){
    if(c && !c.complete && action==='capture'){c.error=e.message;write('capture.json',c);}
    console.error(e.message);
    return publish({accepted:false,status:'error',reason:e.message,results:[]},c);
  }
}
main().then(code=>{process.exitCode=code});
