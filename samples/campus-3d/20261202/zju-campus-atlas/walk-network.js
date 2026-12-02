// Positions carry an edge and a fraction along it, including in the middle of a bridge.
export class WalkNetwork {
  constructor(data) {
    this.nodes = data.nodes;
    this.places = data.places;
    this.links = data.nodes.map(() => new Map());
    this.edges = [];
    for (const [kind, bridge, site, ids] of data.roads) {
      for (let i = 1; i < ids.length; i++) {
        const a = ids[i - 1],
          b = ids[i];
        if (a === b || this.links[a].has(b)) continue;
        const [ax, az] = this.nodes[a],
          [bx, bz] = this.nodes[b];
        const length = Math.hypot(bx - ax, bz - az);
        const edge = { a, b, length, kind, bridge, site };
        this.edges.push(edge);
        this.links[a].set(b, edge);
        this.links[b].set(a, edge);
      }
    }
  }
  position([a, b, t]) {
    const [x, z] = this.nodes[a],
      [u, v] = this.nodes[b];
    return [x + (u - x) * t, z + (v - z) * t];
  }
  nearestOnPath(x, z, limit, nodes) {
    const edges = [];
    for (let i = 1; i < nodes.length; i++) {
      const edge = this.links[nodes[i - 1]].get(nodes[i]);
      if (edge) edges.push(edge);
    }
    return this.nearest(x, z, limit, undefined, edges);
  }
  nearest(x, z, limit, filter, edges = this.edges) {
    let best = null,
      radius = limit;
    for (const edge of edges) {
      if (filter && !filter(edge)) continue;
      const { a, b, length } = edge;
      const [ax, az] = this.nodes[a],
        [bx, bz] = this.nodes[b];
      const t = Math.max(
        0,
        Math.min(
          1,
          ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (length * length),
        ),
      );
      const distance = Math.hypot(
        ax + (bx - ax) * t - x,
        az + (bz - az) * t - z,
      );
      if (distance <= radius) {
        best = [a, b, t];
        radius = distance;
      }
    }
    return best;
  }
  length([a, b, from, to]) {
    return this.links[a].get(b).length * Math.abs(to - from);
  }
  route(start, end) {
    if (!start || !end) return null;
    let [a, b, t] = start;
    const [u, v, s] = end;
    if ((a === u && b === v) || (a === v && b === u)) {
      return [[a, b, t, a === u ? s : 1 - s]];
    }
    const costs = new Float64Array(this.nodes.length).fill(Infinity);
    const prev = new Int32Array(this.nodes.length).fill(-1);
    const distance = this.links[a].get(b).length;
    costs[a] = t * distance;
    costs[b] = (1 - t) * distance;
    // A small open set keeps the search proportional to the local road frontier.
    const open = new Set([a, b]);
    const tail = this.links[u].get(v).length;
    let arrival = -1,
      total = Infinity;
    while (open.size) {
      let here = -1,
        best = Infinity;
      for (const n of open)
        if (costs[n] < best) {
          best = costs[n];
          here = n;
        }
      if (best >= total) break;
      open.delete(here);
      if (here === u || here === v) {
        const via = best + tail * (here === u ? s : 1 - s);
        if (via < total) {
          total = via;
          arrival = here;
        }
      }
      for (const [next, edge] of this.links[here]) {
        const cost = best + edge.length;
        if (cost >= costs[next]) continue;
        costs[next] = cost;
        prev[next] = here;
        open.add(next);
      }
    }
    if (arrival < 0) return null;
    const legs = [];
    let first = arrival;
    while (prev[first] !== -1) {
      legs.push([prev[first], first, 0, 1]);
      first = prev[first];
    }
    legs.reverse();
    legs.unshift([a, b, t, first === a ? 0 : 1]);
    legs.push([u, v, arrival === u ? 0 : 1, s]);
    return legs.filter((leg) => this.length(leg) > 1e-7);
  }
  steer(cursor, dx, dz, metres) {
    let [a, b, t] = cursor;
    const dot = (from, to) => {
      const [x, z] = this.nodes[from],
        [u, v] = this.nodes[to];
      return ((u - x) * dx + (v - z) * dz) / this.links[from].get(to).length;
    };
    while (metres > 1e-7) {
      let aim;
      if (t === 0 || t === 1) {
        const node = t === 0 ? a : b;
        let choice = -1;
        aim = 0.16;
        for (const to of this.links[node].keys()) {
          const score = dot(node, to);
          if (score > aim) {
            aim = score;
            choice = to;
          }
        }
        if (choice < 0) break;
        a = node;
        b = choice;
        t = 0;
      } else {
        aim = dot(a, b);
        if (Math.abs(aim) < 0.16) break;
      }
      const end = aim > 0 ? 1 : 0,
        length = this.links[a].get(b).length;
      const remaining = Math.abs(end - t) * length;
      if (metres < remaining) {
        t += (Math.sign(aim) * metres) / length;
        break;
      }
      t = end;
      metres -= remaining;
    }
    return [a, b, t];
  }
}
