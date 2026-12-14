// A ring of ice round the dead sun of the void (docs/vision.md §20): on the coldest nights the air
// fills with ice crystals and a pale halo stands round the sun or moon, with a faint bright spot
// on each side of it (sun dogs). Faint and a little broken, like everything in the void; it fades
// as the fire finally catches. Plane uv, the sun at the centre.
uniform float uTime;
uniform float uOpacity;
uniform float uRadius;
uniform vec3 uFrost;
uniform vec3 uInner;

varying vec2 vUv;

// Sin-free hash (see flame.frag.glsl for why).
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  vec2 c = vUv - 0.5;
  float d = length(c);
  // Only the band round the ring does any work (the plane is mostly empty sky). It starts far
  // enough inside the ring for the sun dogs to fade out on their own.
  if (d < uRadius - 0.045 || d > uRadius + 0.12) discard;
  float angle = atan(c.y, c.x);
  vec2 around = vec2(cos(angle), sin(angle));

  // The halo: a sharp inner edge, fading softly outward; faintly broken where the crystals thin.
  float inner = smoothstep(uRadius - 0.004, uRadius, d);
  float ring = inner * exp(-max(d - uRadius, 0.0) / 0.022);
  float broken = 0.5 + 0.5 * noise(around * 3.2 + vec2(uTime * 0.015, 0.0));
  ring *= broken;

  // Sun dogs: a bright spot on the ring at each side, taller than wide, a tail running outward.
  float dogs = 0.0;
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? -1.0 : 1.0;
    vec2 q = c - vec2(side * uRadius * 1.03, 0.0);
    float tail = max(0.0, q.x * side);
    dogs += exp(-(q.x * q.x) / 0.00035 - (q.y * q.y) / 0.0022);
    dogs += exp(-(q.y * q.y) / 0.0006) * exp(-tail / 0.04) * step(0.0, q.x * side) * 0.25;
  }

  // Ice bends the light: a faint warm inner edge, cold and pale outward.
  vec3 colour = mix(uInner, uFrost, smoothstep(uRadius, uRadius + 0.018, d));
  float alpha = ring * 0.2 + dogs * 0.3;
  alpha *= 1.0 - smoothstep(0.44, 0.5, d);
  gl_FragColor = vec4(colour, alpha * uOpacity);
  #include <colorspace_fragment>
}
