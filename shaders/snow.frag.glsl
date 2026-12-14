// One snowflake: a soft pale point; a few are ice crystals that catch the light in a faint cross.
uniform vec3 uColor;
uniform vec3 uGlint;
uniform float uOpacity;

varying float vSeed;
varying float vTwinkle;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  float flake = exp(-d * d * 5.0) * (1.0 - smoothstep(0.8, 1.0, d));
  float crystal = step(0.9, vSeed);
  float sparkle = (exp(-abs(c.x) * 40.0) + exp(-abs(c.y) * 40.0)) * (1.0 - smoothstep(0.15, 0.5, d)) * crystal * vTwinkle;
  vec3 colour = mix(uColor, uGlint, clamp(sparkle, 0.0, 1.0));
  float alpha = (flake * (0.8 + 0.2 * vTwinkle * crystal) + sparkle * 0.6) * uOpacity;
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(colour, alpha);
  #include <colorspace_fragment>
}
