// This itinerary uses the public cycle graph; it owns no road coordinates.
import circuit from "./details/campus-lap.json";

export function campusLap(network) {
  const legs = [];
  for (const {junctions} of circuit.sections) {
    for (let i = 1; i < junctions.length; i++) {
      const a = junctions[i - 1], b = junctions[i];
      if (!network.links[a]?.has(b)) throw new Error("环校骑行路段已断开：" + a + " → " + b);
      legs.push([a, b, 0, 1]);
    }
  }
  const last = legs[legs.length - 1];
  return {start:legs[0].slice(0, 3), end:[last[0], last[1], 1], legs};
}
