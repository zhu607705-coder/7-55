// Construct the sidewalk once, for both navigation and geometry. The cross ties
// at existing public junctions lead back to the road; cyclists stay on it.
import survey from "./details/ride-street-edges.json";
const key = (a,b) => Math.min(a,b)+":"+Math.max(a,b);
export function addFrontagePaths(data) {
  const axes=new Map(), exits=data.nodes.map(()=>new Set());
  for(const [kind,bridge,site,ids] of data.roads) {
    if(kind==="stream") continue;
    for(let i=1;i<ids.length;i++) {
      const a=ids[i-1], b=ids[i];
      axes.set(key(a,b),{kind,bridge,site}); exits[a].add(b); exits[b].add(a);
    }
  }
  const fronts=[];
  for(const f of survey.fronts) {
    const normal=(a,b)=>{const [x,z]=data.nodes[a], [X,Z]=data.nodes[b];const l=Math.hypot(X-x,Z-z);return [-(Z-z)/l,(X-x)/l];};
    let part=[];
    function close() {
      if(part.length<2){part=[];return;}
      const spine=part, stations=[], crossings=[], nodes=[];
      let t=0;
      for(let i=0;i<spine.length;i++) {
        const id=spine[i], [x,z]=data.nodes[id];
        if(i) t+=Math.hypot(x-data.nodes[spine[i-1]][0],z-data.nodes[spine[i-1]][1]);
        stations.push(t);
        const a=i ? normal(spine[i-1],id) : normal(id,spine[1]);
        const b=i+1<spine.length ? normal(id,spine[i+1]) : a;
        const m=Math.max(.67,1+a[0]*b[0]+a[1]*b[1]);
        const p=[x+(a[0]+b[0])*f.offset/m,z+(a[1]+b[1])*f.offset/m];
        nodes.push(data.nodes.length); data.nodes.push(p);
        if(i===0 || i===spine.length-1 || [...exits[id]].some(n=>n!==spine[i-1] && n!==spine[i+1])) {
          crossings.push(t);
          data.roads.push(["footway",0,"frontage-crossing",[id,nodes[i]]]);
        }
      }
      const site="frontage-walk/"+f.name;
      data.roads.push(["footway",0,site,nodes]);
      fronts.push({...f,site,spine,nodes,stations,crossings});
      part=[];
    }
    for(let i=1;i<f.nodes.length;i++) {
      const a=f.nodes[i-1], b=f.nodes[i], edge=axes.get(key(a,b));
      if(!edge) throw Error("街沿找不到道路："+f.name+" "+a+"—"+b);
      if(edge.bridge) { close();continue; }
      if(!part.length) part.push(a);
      part.push(b);
    }
    close();
  }
  return fronts;
}
