// A quad that covers the whole screen, whatever the camera does (a PlaneGeometry(1, 1) placed in
// clip space): for layers that sit on the screen itself, like the void's frost.
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}
