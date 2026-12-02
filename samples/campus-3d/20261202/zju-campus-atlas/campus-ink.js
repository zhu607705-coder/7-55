// The model is drawn once. A screen-space cel pass also shades the atlas' unlit, vertex-painted architecture.
import * as T from "three";

import { streetPaint } from "./street-paint.js";
import { streetLight } from "./street-light.js";

export function createCampusInk(renderer) {
  const streetSun = streetLight(renderer);
  const size = new T.Vector2();
  const floating = renderer.extensions.has("EXT_color_buffer_float");
  const target = new T.WebGLRenderTarget(1, 1, {
    type: floating ? T.HalfFloatType : T.UnsignedByteType,
    colorSpace: floating ? T.LinearSRGBColorSpace : T.SRGBColorSpace,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    samples: Math.min(2, renderer.capabilities.maxSamples),
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const uniforms = {
    finish: {value: -1}, streetDepth: {value: null}, streetMatrix: {value: streetSun.matrix},
    eyeToWorld: {value: new T.Matrix4()},
    paint: {value: target.texture}, depthMap: {value: target.depthTexture},
    texel: {value: new T.Vector2()}, clip: {value: new T.Vector2()},
    filmOffset: {value:new T.Vector2()}, shadowTexel: {value:streetSun.texel},
    lens: {value: new T.Vector2()}, lightView: {value: new T.Vector3()},
    perspective: {value: 0}, stroke: {value: 1}, illustrated: {value: 0},
  };
  const material = new T.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, uniforms,
    vertexShader: `
      varying vec2 uvScreen;
      void main() { uvScreen = position.xy * .5 + .5; gl_Position = vec4(position,1.); }
    `,
    fragmentShader: `
      uniform sampler2D paint, depthMap, streetDepth;
      uniform mat4 eyeToWorld, streetMatrix;
      uniform vec2 texel, clip, lens, filmOffset;
      uniform float shadowTexel;
      uniform vec3 lightView;
      uniform float perspective, stroke, illustrated, finish;
      varying vec2 uvScreen;
      float eyeZ(float d) {
        return clip.x * clip.y / max(clip.x, clip.y - d * (clip.y-clip.x));
      }
      float depthStep(vec2 off, float center, float z) {
        float d = texture2D(depthMap,uvScreen+off).r;
        if (perspective > .5) return eyeZ(d)-z;
        // Subtract before expanding to metres. An ortho detail view can be 6.5 km from its subject.
        return (d-center)*(clip.y-clip.x);
      }
      float lightness(vec3 c) { return sqrt(max(.0001,dot(c,vec3(.2126,.7152,.0722)))); }
      ${streetPaint}
      void main() {
        vec3 c = texture2D(paint, uvScreen).rgb;
        vec3 base = c;
        float shadow = 0.;
        // Keep the overview and the two explicit study controls in their own finishes.
        float mode = finish < 0. ? (perspective * illustrated > .5 ? 2. : 0.) : finish;
        float d = texture2D(depthMap,uvScreen).r;
        if (d < .9999999) {
          float z = perspective > .5 ? eyeZ(d) : 1.;
          vec2 brush = mode > 1.5 ? texel : texel*stroke*mix(1.,1.20,illustrated);
          float pixel = max(.00001, 2.*lens.y*z*brush.y);
          float farMap = smoothstep(.12, 3.4, pixel);
          float l=depthStep(vec2(-brush.x,0.),d,z), r=depthStep(vec2(brush.x,0.),d,z);
          float b=depthStep(vec2(0.,-brush.y),d,z), t=depthStep(vec2(0.,brush.y),d,z);
          // Use the same face on each axis at silhouettes. With a perspective lens, off-axis rays diverge.
          float dx = abs(l)<abs(r) ? -l : r, dy = abs(b)<abs(t) ? -b : t;
          if (mode > 1.5) {
            // On continuous faces use both sides of the depth slope. A single
            // nearest-depth sample alternates under subpixel camera movement.
            if (abs(l+r) < pixel*.45) dx = (r-l)*.5;
            if (abs(b+t) < pixel*.45) dy = (t-b)*.5;
          }
          vec3 ray = vec3((uvScreen*2.-1.+filmOffset)*lens*perspective,-1.);
          vec3 normal = normalize(cross(vec3(pixel,0.,0.)+ray*dx,vec3(0.,pixel,0.)+ray*dy));
          float facing = dot(normal,lightView);
          float light = lightness(c);
          float band = .33+.18*smoothstep(.34,.43,light)+.19*smoothstep(.53,.64,light)
                          +.18*smoothstep(.73,.82,light)+.12*smoothstep(.90,.97,light);
          c *= mix(1., clamp(band*band/(light*light),.72,1.27), .56);
          vec3 dye = sqrt(max(vec3(0.),c));
          float foliage = smoothstep(.005,.065,dye.g-dye.r) * smoothstep(.025,.10,dye.g-dye.b);
          float water = smoothstep(.025,.13,dye.g-dye.r) * smoothstep(-.06,.025,dye.b-dye.g);
          c *= mix(vec3(1.),vec3(.91,1.055,1.08),foliage);
          c *= mix(vec3(1.),vec3(.85,1.03,1.11),water);
          if (perspective > .5) {
            vec3 position = (eyeToWorld * vec4(ray*z, 1.)).xyz;
            vec3 lightSpace = (streetMatrix * vec4(position,1.)).xyz*.5+.5;
            // Compare each shadow texel at its own position on the receiving
            // plane. A fixed depth bias made diagonal patches crawl over tall
            // windows and stone columns as the bicycle passed them.
            vec3 sx=dFdx(lightSpace), sy=dFdy(lightSpace);
            float determinant=sx.x*sy.y-sx.y*sy.x;
            vec2 slope=abs(determinant)>1.e-12 ?
              vec2(sx.z*sy.y-sx.y*sy.z,sx.x*sy.z-sx.z*sy.x)/determinant : vec2(0.);
            slope=clamp(slope,vec2(-12.),vec2(12.));
            float margin = .5-max(abs(lightSpace.x-.5),abs(lightSpace.y-.5));
            if (margin>0. && lightSpace.z>0. && lightSpace.z<1.) {
              float shade=0.;
              vec2 grid=lightSpace.xy/shadowTexel-.5, blend=fract(grid);
              for (int i=0;i<4;i++) {
                vec2 corner=vec2(float(i%2),float(i/2));
                vec2 tap=(floor(grid)+corner+.5)*shadowTexel;
                float blocker=texture2D(streetDepth,tap).r;
                float receiver=lightSpace.z+dot(slope,tap-lightSpace.xy);
                vec2 weight=mix(1.-blend,blend,corner);
                float bias = mode > 1.5 ? .00032 + min(.00035, .15*shadowTexel*length(slope)) : .00023;
                shade+=smoothstep(bias,bias+.00035,receiver-blocker)*weight.x*weight.y;
              }
              shadow = shade*smoothstep(.0,.10,margin);
              c*=mix(vec3(1.),vec3(.64,.71,.80),shadow);
            }
          }
          float lit = smoothstep(-.28,-.06,facing)*.46 + smoothstep(.33,.57,facing)*.54;
          c *= mix(vec3(.72,.82,.97),vec3(1.09,1.055,1.005),mix(lit,.72,farMap*.32));
          // Straight slopes have zero second difference. At campus scale keep the large silhouettes
          // and let subpixel furniture, tree facets and windows recede.
          float ridge = max(max(l+r,b+t), -.34*min(l+r,b+t))/pixel;
          float edge = smoothstep(mix(.78,1.26,farMap),mix(3.3,5.4,farMap),ridge);
          float line = edge*mix(.64,.43,farMap);
          // A thin accent on the darker side of an inlaid shoreline or paving seam respects flat ground.
          float neighbour = max(lightness(texture2D(paint,uvScreen+vec2(brush.x,0.)).rgb),
                                lightness(texture2D(paint,uvScreen+vec2(0.,brush.y)).rgb));
          line = max(line,smoothstep(.10,.30,neighbour-light)*mix(.23,.13,farMap));
          vec3 ink = mix(vec3(.038,.065,.085), c, .20);
          if (illustrated > .5) {
            // Broad ink washes, with fewer small seams in the distance. Preserve the
            // local pigment, including a student's coat and the Guantong brickwork.
            vec3 pigment = sqrt(max(c,vec3(0.)));
            float value = dot(pigment,vec3(.28,.56,.16));
            float wash = .25 + .18*smoothstep(.18,.23,value)
                           + .22*smoothstep(.38,.45,value) + .17*smoothstep(.60,.67,value)
                           + .11*smoothstep(.81,.89,value);
            vec3 col = pigment - value + mix(value,wash,.66);
            col = mix(col,vec3(.39,.59,.61), (1.-smoothstep(.21,.75,value))*.20);
            col = mix(col,vec3(.98,.94,.81), smoothstep(.52,.93,value)*.15);
            col = mix(col,vec3(.36,.69,.66),water*.32);
            c = max(vec3(0.),col)*max(vec3(0.),col);
            ink = vec3(.021,.032,.040);
            line = max(edge*mix(.92,.51,farMap),
                       smoothstep(.15,.32,neighbour-light)*mix(.53,.11,farMap));
          }
          if (mode < .5) c = mix(c,ink,line);
          else if (mode > 1.5) c = daylight(base,facing,shadow,pixel,z,vec4(l,r,b,t),farMap);
        }
        if (perspective > .5 && d >= .9999999) {
          vec3 gaze=normalize(mat3(eyeToWorld)*vec3((uvScreen*2.-1.+filmOffset)*lens,-1.));
          c=mix(vec3(.75,.82,.80),vec3(.37,.63,.81),smoothstep(-.035,.56,gaze.y));
          if (mode > 1.5) c = daylightSky(gaze);
          else if (illustrated > .5) {
            c=mix(vec3(.57,.81,.75),vec3(.23,.58,.61),smoothstep(-.015,.32,gaze.y));
          }
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const sheet = new T.Scene(), screenCamera = new T.Camera();
  const triangle = new T.Mesh(geometry, material);
  triangle.frustumCulled = false;
  sheet.add(triangle);
  function resize() {
    renderer.getDrawingBufferSize(size);
    if (!size.x || !size.y) return;
    target.setSize(size.x,size.y);
    uniforms.texel.value.set(1/size.x,1/size.y);
    uniforms.stroke.value = Math.max(1, renderer.getPixelRatio()*.89);
  }
  resize();
  return {
    resize,
    warm(object, scene, camera) {
      // Use the same color space and lights as the real cel pass. Do not render
      // a throwaway frame, change visibility or block the first input on readiness.
      const output = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      try {
        if (object.isSprite && object.material.map) renderer.initTexture(object.material.map);
        renderer.compile(object, camera, scene);
      }
      finally { renderer.setRenderTarget(output); }
    },
    setFinish(n) { uniforms.finish.value = n; },
    setIllustrated(on) { uniforms.illustrated.value = on ? 1 : 0; },
    render(scene, camera, sun) {
      const output = renderer.getRenderTarget();
      if (camera.isPerspectiveCamera) {
        uniforms.streetDepth.value = streetSun.update(scene, camera, sun);
      } else streetSun.reset();
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      if (camera.isPerspectiveCamera) uniforms.eyeToWorld.value.copy(camera.matrixWorld);
      // Orbit, zoom, campus changes and ortho near/far tightening can all change these this frame.
      uniforms.clip.value.set(camera.near,camera.far);
      const p = camera.projectionMatrix.elements;
      uniforms.lens.value.set(1/p[0],1/p[5]);
      uniforms.filmOffset.value.set(p[8],p[9]);
      uniforms.perspective.value = camera.isPerspectiveCamera ? 1 : 0;
      uniforms.lightView.value.subVectors(sun.position,sun.target.position).transformDirection(camera.matrixWorldInverse);
      renderer.setRenderTarget(output);
      renderer.render(sheet,screenCamera);
    },
    dispose() { streetSun.dispose(); target.dispose(); geometry.dispose(); material.dispose(); },
  };
}
