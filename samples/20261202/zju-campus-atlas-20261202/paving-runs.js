// A ribbon keeps its own local cross-road axis through bends. Neighbouring
// records share that frame only when they describe one continuous brick walk.
const straightDot = -Math.cos(12 * Math.PI / 180);

// Subtract the through road's at-grade triangles in plan. Both road surveys
// keep their original extents outside the join and their own navigation axes.
// The resulting asphalt uses world-space UVs, including on newly cut edges.
export function trimRoadSurface(surface, through) {
  const triangles = buffer => {
    const faces = [];
    for (let i=0; i<buffer.length; i+=9)
      faces.push([buffer.slice(i,i+3), buffer.slice(i+3,i+6), buffer.slice(i+6,i+9)]);
    return faces;
  };
  const cross = (a,b,p) => (b[0]-a[0])*(p[2]-a[2]) - (b[2]-a[2])*(p[0]-a[0]);
  let faces = triangles(surface);
  for (const mask of triangles(through)) {
    const winding = Math.sign(cross(...mask));
    if (!winding) continue;
    const edges = mask.map((a,i) => p => winding*cross(a,mask[(i+1)%3],p));
    const remaining = [];
    for (let face of faces) {
      if (edges.some(side => face.every(p => side(p)<=0))) { remaining.push(face); continue; }
      // Each exterior slice is final; only the interior remainder can meet
      // the next clipping edge. Interpolate Y from the frontage, not the mask.
      for (const side of edges) {
        const outside=[], inside=[];
        for (let i=0; i<face.length; i++) {
          const a=face[i], b=face[(i+1)%face.length], da=side(a), db=side(b);
          if (da>=0) inside.push(a);
          if (da<=0) outside.push(a);
          if ((da<0 && db>0) || (da>0 && db<0)) {
            const t=da/(da-db), hit=a.map((value,k)=>value+t*(b[k]-value));
            inside.push(hit); outside.push(hit);
          }
        }
        if (outside.length>=3) remaining.push(outside);
        face=inside;
        if (face.length<3) break;
      }
    }
    faces = remaining;
  }
  const result=[];
  for (const face of faces) for (let i=1; i+1<face.length; i++)
    if (Math.abs(cross(face[0],face[i],face[i+1]))>1e-8) result.push(...face[0],...face[i],...face[i+1]);
  return result;
}

// A traced road can end on paper halfway round a bend. Two square mesh ends
// there leave a wedge of grass visible in the asphalt. Share the mitre only
// between the two through arms, never across an intersection or a bridge.
export function connectCarriageways(roads) {
  const ends=new Map(), blocked=new Set();
  for(const road of roads) {
    const {ids,points,profile}=road;
    if(profile.finish!=="asphalt" || profile.width<4) continue;
    for(const id of ids.slice(1,-1)) blocked.add(id);
    for(const side of [0,1]) {
      const id=side?ids.at(-1):ids[0];
      if(!ends.has(id)) ends.set(id,[]);
      ends.get(id).push({road,side,tip:points.at(side?-1:0),next:points.at(side?-2:1)});
    }
  }
  for(const [id,arms] of ends) {
    if(blocked.has(id) || arms.length!==2) continue;
    const [a,b]=arms, ap=a.road.profile,bp=b.road.profile;
    if(a.road.bridge || b.road.bridge || ap.width!==bp.width ||
       Math.abs(a.tip.y+ap.height-b.tip.y-bp.height)>.003) continue;
    const tangent=end=>end.next.clone().sub(end.tip).setY(0).normalize();
    if(tangent(a).dot(tangent(b))>.05) continue;
    for(const [end,mate] of [[a,b],[b,a]]) {
      end.road.neighbours??=[null,null];
      end.road.neighbours[end.side]=mate.next;
    }
  }
}

export function pavingFrame(points, terrainHeight) {
  const stations = [0];
  let previousY;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const y = p.y + (terrainHeight?.(p.x, p.z) ?? 0);
    if (i) {
      const before = points[i - 1];
      stations.push(stations[i - 1] + Math.hypot(p.x - before.x, y - previousY, p.z - before.z));
    }
    previousY = y;
  }
  return { stations, offset: 0, direction: 1, scale: 1, neighbours: [null, null], underlap: [0, 0] };
}

// Add vertices at the apron and its 1 m return to grade. This keeps a 2 mm
// terminal underlap local even when the next surveyed node is 70 m away.
export function samplePavingApron(points, paving) {
  const [start, end] = paving.underlap;
  const source = paving.stations, length = source.at(-1);
  const breaks = [...new Set([
    ...(start ? [start, start + 1, length - 1] : []),
    ...(end ? [length - end, length - end - 1, 1] : []),
  ])].filter(d => d > 0 && d < length).sort((a, b) => a - b);
  const sampled = [points[0]], stations = [0];
  let next = 0;
  for (let i = 1; i < points.length; i++) {
    while (next < breaks.length && breaks[next] <= source[i]) {
      const d = breaks[next++];
      if (d - source[i - 1] <= .0001 || source[i] - d <= .0001) continue;
      const t = (d - source[i - 1]) / (source[i] - source[i - 1]);
      sampled.push(points[i - 1].clone().lerp(points[i], t));
      stations.push(d);
    }
    sampled.push(points[i]);
    stations.push(source[i]);
  }
  return { points: sampled, paving: { ...paving, stations } };
}

export function pavingInset(reach, distance, remaining) {
  return reach > 0 ? Math.min(1, remaining, Math.max(0, reach + 1 - distance)) * .002 : 0;
}

function sameSurface(a, b) {
  return a.profile.width === b.profile.width && a.profile.color === b.profile.color &&
    a.profile.finish === b.profile.finish && Math.abs(a.y - b.y) < .0001;
}

export function connectPaving(records, repeatDepth) {
  const byNode = new Map(), ends = [];
  for (const { ids, points, profile, paving, terrainHeight } of records) {
    if (!paving) continue;
    const pair = [];
    for (const side of [0, 1]) {
      const node = side ? ids.at(-1) : ids[0];
      const p = side ? points.at(-1) : points[0];
      const inside = side ? points.at(-2) : points[1];
      const tangent = inside.clone().sub(p).setY(0).normalize();
      const y = profile.height + p.y + (terrainHeight?.(p.x, p.z) ?? 0);
      const end = { side, pair, paving, profile, y, inside, tangent, candidates: [] };
      pair.push(end);
      ends.push(end);
      if (!byNode.has(node)) byNode.set(node, []);
      byNode.get(node).push(end);
    }
  }
  for (const group of byNode.values()) {
    for (const a of group) {
      a.candidates = group.filter(b => a !== b && sameSurface(a, b) &&
        a.tangent.dot(b.tangent) <= straightDot);
    }
    for (const a of group) {
      const [b] = a.candidates;
      if (a.candidates.length !== 1 || b.candidates.length !== 1) continue;
      a.peer = b;
      a.paving.neighbours[a.side] = b.inside;
    }
    // A lateral arm at a T ends beneath the continuous walk. Lower its cap
    // by 2 mm so the two different brick directions cannot fight for depth.
    if (group.length === 3) {
      const through = group.find(end => end.peer);
      const arm = group.find(end => !end.peer);
      if (through && arm && sameSurface(arm, through)) {
        const cosine = Math.abs(through.tangent.dot(arm.tangent));
        const sine = Math.sqrt(Math.max(0, 1 - cosine*cosine));
        if (sine >= .5) arm.paving.underlap[arm.side] = arm.profile.width * (1 + cosine) / (2 * sine);
      }
    }
  }

  const visited = new Set();
  function follow(end) {
    const first = end, run = [];
    let distance = 0;
    while (end && !visited.has(end.paving)) {
      const { paving, side } = end;
      const length = paving.stations.at(-1);
      paving.direction = side ? -1 : 1;
      paving.offset = side ? distance + length : distance;
      distance += length;
      visited.add(paving);
      run.push(paving);
      end = end.pair[1 - side].peer;
    }
    if (end === first && distance > 0) {
      // Fit whole texture repeats around long loops. In a short loop where
      // that would stretch courses by over 0.5%, leave one cut at its origin.
      const scale = Math.round(distance / repeatDepth) * repeatDepth / distance;
      if (Math.abs(scale - 1) <= .005) for (const paving of run) paving.scale = scale;
    }
  }
  for (const end of ends) if (!end.peer && !visited.has(end.paving)) follow(end);
  // Closed runs have no natural origin. Start at the first listed end.
  for (const end of ends) if (!visited.has(end.paving)) follow(end);
}
