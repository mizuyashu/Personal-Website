// Frost on the screen in the void (docs/vision.md §20): the dead of a winter night, so cold that
// feeling goes to nothing. Ferns of ice grow in from the edges and corners as you go deeper
// (uGrowth). Each failed kindling pushes them back a little, the melting edge glowing faintly
// warm (uMelt), and they freeze in again when it dies; the kindling that catches melts them away.
// uFrost (scenes/textures.ts makeFrostTexture): red = crystal brightness, green = 1 − arrival.
uniform sampler2D uFrost;
uniform float uGrowth;
uniform float uMelt;
uniform float uOpacity;
uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uColor;
uniform vec3 uGlint;
uniform vec3 uWarm;
// The first hint ("Scroll") stands low in the middle, and crystals ran right through it: while it is
// there (uHint 1) the frost comes later to that part of the bottom edge, this far to either side.
uniform float uHint;
uniform float uHintReach;

varying vec2 vUv;

// Sin-free hash (see flame.frag.glsl for why).
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec4 tex = texture2D(uFrost, vUv);
  float bright = tex.r;
  float reach = uGrowth * (1.0 - uMelt * 0.5);
  float late = uHint * (1.0 - smoothstep(0.35, 1.25, abs(vUv.x - 0.5) / uHintReach)) * step(vUv.y, 0.5);
  float arrival = 1.0 - tex.g + late * 0.65;

  // A milky rime along the edges, like frosted glass, deepest in the corners.
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  vec2 fromCorner = min(vUv, 1.0 - vUv);
  float corner = 1.0 - smoothstep(0.0, 0.22 * reach + 0.02, length(fromCorner));
  float rime = (1.0 - smoothstep(0.0, 0.015 + 0.08 * reach, edge)) * reach * 0.5 + corner * reach * 0.3;
  // The clear middle of the screen: nothing to draw.
  if (bright < 0.004 && rime < 0.004) discard;

  // The crystals the frost has reached: solid cores, a soft bloom round them.
  // (The last factor lets the first crystals, at arrival 0, melt away too.)
  float shown = smoothstep(arrival - 0.035, arrival, reach) * smoothstep(0.0, 0.05, reach);
  float crystal = smoothstep(0.02, 0.85, bright) * shown;

  // The melting edge: where a kindling pushes the frost back, its front glows faintly warm.
  float front = bright * (1.0 - smoothstep(0.0, 0.05, abs(arrival - reach))) * uMelt;

  // Ice catching the last of the light: sparse glints on the crystals, slowly twinkling.
  vec2 cell = floor(vUv * uResolution / 3.0);
  float h = hash(cell);
  float glint = step(0.962, h) * crystal * (0.45 + 0.55 * sin(uTime * (0.8 + h * 2.4) + h * 40.0));

  // The crystals' cores whiter than their bloom.
  vec3 colour = mix(uColor, uGlint, clamp(bright * bright * shown * 0.6 + glint * 1.6, 0.0, 1.0));
  colour = mix(colour, uWarm, clamp(front * 1.4, 0.0, 1.0));
  float alpha = clamp(crystal * 0.85 + rime + max(glint, 0.0) * 0.5 + front * 0.5, 0.0, 1.0);
  gl_FragColor = vec4(colour, alpha * uOpacity);
  #include <colorspace_fragment>
}
