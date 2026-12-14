// Snow in the void (docs/vision.md §20): it falls slowly and steadily, the way snow falls on a
// still winter night when there is nothing left to feel; now and then a gust lifts a band of it
// sideways (spindrift), then it settles again. Wraps bottom to top. With snow.frag.glsl.
uniform float uTime;
uniform float uSize;
uniform float uPixelRatio;

attribute float aSeed;

varying float vSeed;
varying float vTwinkle;

void main() {
  vec3 p = position;
  float speed = 0.16 + aSeed * 0.3;
  p.y = mod(p.y + 9.0 - uTime * speed, 18.0) - 9.0;
  // A slow tumble.
  p.x += sin(uTime * (0.25 + aSeed * 0.3) + aSeed * 30.0) * 0.3;
  p.z += cos(uTime * 0.2 + aSeed * 17.0) * 0.25;
  // Rare gusts: a band of snow blown sideways, then still again.
  float gust = pow(max(0.0, sin(uTime * 0.09 + p.y * 0.18 + aSeed * 0.8)), 14.0);
  p.x += gust * (1.2 + aSeed * 2.0);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPixelRatio * (0.35 + aSeed * aSeed * 1.1) / -mv.z;

  vSeed = aSeed;
  vTwinkle = 0.5 + 0.5 * sin(uTime * (1.2 + aSeed * 3.0) + aSeed * 60.0);
}
