// Shared by the playable street and the same-camera finish study.
export const streetPaint = `
vec3 daylight(vec3 base, float facing, float shade, float pixel, float z,
              vec4 steps, float orthoFar) {
  float value = lightness(base);
  float foliage = smoothstep(.015,.085,sqrt(base.g)-sqrt(base.r))
                * smoothstep(.03,.13,sqrt(base.g)-sqrt(base.b));
  // A shadow removes direct sun, never the skylight. On an almost tangential
  // wall the window reveals cast long shadows but intercept very little light.
  // Darkening the whole wall gave every sill a diagonal comb on a moving frame.
  vec3 bounce = mix(vec3(.75,.84,.94),vec3(.87,.91,.94),smoothstep(-.4,.32,facing));
  float incidence = smoothstep(.07,.90,facing);
  vec3 sun = vec3(.32,.255,.16)*incidence;
  vec3 c = base * (bounce + (1.-shade)*sun);
  c *= mix(vec3(1.),vec3(.98,1.075,1.035),foliage);
  // A little reflected skylight lifts very dark surfaces without bleaching
  // the shadow behind a porch or altering a student's coat colour.
  c += vec3(.007,.009,.013)*(1.-smoothstep(.18,.60,value));
  float air = perspective>.5 ? smoothstep(35.,190.,z) : orthoFar;
  c = mix(c,vec3(.56,.64,.67),air*.075);
  // Ink only the foreground lip of substantial occlusions. Both directions
  // on a slanted flat face cancel; coplanar window colours do not participate.
  float convex = max(steps.x+steps.y,steps.z+steps.w);
  float gap = smoothstep(max(.22,pixel*4.5),max(.7,pixel*16.),convex);
  float separation = mix(.40,.09,air) * gap;
  return mix(c,c*vec3(.50,.59,.66),separation);
}

vec3 daylightSky(vec3 gaze) {
  return mix(vec3(.82,.85,.795),vec3(.365,.615,.79),smoothstep(-.025,.58,gaze.y));
}
`;
