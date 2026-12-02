// The north approach crosses the existing research court at 0.44 m before the FLC platform.
export function flcFootHeight(x,z) {
  if(z>12.1 || x< -647) return .29;
  const rise=Math.max(0,Math.min(1,(x+647)/14));
  const threshold=x> -608 ? Math.max(0,Math.min(1,(z-9.4)/2)) : 0;
  return .29+.161*rise+.019*threshold;
}
