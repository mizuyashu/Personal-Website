"use client";

import { useEffect, useRef } from "react";
import { useFrame, type RootState } from "@react-three/fiber";
import { ACESFilmicToneMapping, HalfFloatType, NoToneMapping, Object3D, Vector4, WebGLRenderTarget, type Mesh, type Scene, type WebGLRenderer } from "three";
import { loader } from "@/lib/loading";
import { frostIsComing } from "./scenes/textures";

// Gets everything ready before it comes on screen, so nothing hitches. three builds a material's
// shaders, and sends geometry and textures to the graphics card, the first time something is drawn:
// each scene used to stall the page as it appeared. Here, a few frames after the canvas starts:
//   1. what is on screen now is prepared, and then the loader may open;
//   2. everything else follows while the loader closes, a little each frame.
// To prepare is to build the shaders, wait for them and for the frost's pictures (textures.ts), and
// draw every object once, out of sight.
//
// A shader for the screen is not the same as one for the film pass's buffer (Film.tsx, Full only).
// World.tsx marks the scenes that only ever need one of the two, and only that one is built: it was
// both for everything, and 39 of the 91 were never used (2026-12-14). In development the console
// says so if a shader is still built later, which means a mark is wrong.
//
// World.tsx runs it again after a quality switch, and when a lost graphics context comes back.

/** Where an object is drawn: straight to the screen, or into the film pass's buffer. */
export type Way = "screen" | "film";
type Draw = { way: Way; object: Object3D };

/** How long one frame may spend on this: behind the loader, and once the visitor is looking. */
const COVERED_MS = 40;
const OPEN_MS = 4;
/** Objects drawn at once, between looks at the clock. */
const HANDFUL = 8;
/** Stop waiting after this long, and let the drawing wait for what is still missing. */
const MAX_WAIT_MS = 8000;

const isDrawn = (o: Object3D) => "isMesh" in o || "isPoints" in o || "isLine" in o || "isSprite" in o;

/** Everything there is to draw: what is on screen now, and all the rest. */
function plan(scene: Scene, film: boolean) {
  const now: Draw[] = [];
  const later: Draw[] = [];
  for (const way of film ? (["film", "screen"] as const) : (["screen"] as const)) {
    const visit = (object: Object3D, visible: boolean) => {
      if (film && object.userData.only && object.userData.only !== way) return;
      if (isDrawn(object)) (visible ? now : later).push({ way, object });
      for (const child of object.children) visit(child, visible && child.visible);
    };
    visit(scene, true); // (the scene itself is hidden behind the loader)
  }
  return { now, later };
}

/** One of each kind: objects of one material share its shader. */
function onePerShader(draws: Draw[]) {
  const kinds = new Map<string, Draw>();
  for (const draw of draws) {
    const { material, type } = draw.object as Mesh;
    const kind = [draw.way, type, "isInstancedMesh" in draw.object, ...[material].flat().map((m) => m.uuid)].join();
    if (!kinds.has(kind)) kinds.set(kind, draw);
  }
  return [...kinds.values()];
}

/** A few of the scene's objects, for `compile`, which wants a whole scene to walk through. */
class Handful extends Object3D {
  constructor(private readonly objects: Object3D[]) {
    super();
  }
  traverse(visit: (object: Object3D) => void) {
    this.objects.forEach(visit);
  }
  traverseVisible() {} // compile looks for lights this way; it already has the real scene's
}

/** Has the graphics card finished its shaders? (three has the method; its types leave it out.) */
const shadersReady = (gl: WebGLRenderer) => (gl.info.programs ?? []).every((p) => (p as unknown as { isReady: () => boolean }).isReady());

/** Run `work` with everything in the scene visible and nothing culled, but nothing drawn until it says so; then put it all back. */
function offstage(gl: WebGLRenderer, scene: Scene, work: () => void) {
  const before: [Object3D, boolean, boolean, number][] = [];
  scene.traverse((o) => {
    before.push([o, o.visible, o.frustumCulled, o.layers.mask]);
    o.visible = true;
    o.frustumCulled = false;
    // Kept out of the picture through their layers, not by hiding them: that would hide the
    // lights inside them too, and a different number of lights means different shaders.
    if (isDrawn(o)) o.layers.mask = 0;
  });
  const toneMapping = gl.toneMapping;
  const target = gl.getRenderTarget();
  const viewport = gl.getViewport(new Vector4());
  try {
    work();
  } finally {
    for (const [o, visible, culled, mask] of before) {
      o.visible = visible;
      o.frustumCulled = culled;
      o.layers.mask = mask;
    }
    gl.toneMapping = toneMapping;
    gl.setViewport(viewport);
    gl.setRenderTarget(target);
  }
}

/** The whole warm-up. Every `yield` hands the page a frame. */
function* warmUp({ gl, scene, camera }: RootState, film: boolean, onReady: () => void) {
  const buffer = new WebGLRenderTarget(4, 4, { type: HalfFloatType });

  function* prepare(draws: Draw[], size: number, work: (objects: Object3D[]) => void) {
    let next = 0;
    while (next < draws.length) {
      const until = performance.now() + (loader.covering ? COVERED_MS : OPEN_MS);
      offstage(gl, scene, () => {
        do {
          const { way } = draws[next];
          const objects: Object3D[] = [];
          while (objects.length < size && draws[next]?.way === way) objects.push(draws[next++].object);
          // To the screen means onto the canvas itself, one pixel of it: the frame's own picture
          // covers that.
          gl.toneMapping = way === "film" ? NoToneMapping : ACESFilmicToneMapping;
          gl.setRenderTarget(way === "film" ? buffer : null);
          if (way === "screen") gl.setViewport(0, 0, 1, 1);
          work(objects);
        } while (next < draws.length && performance.now() < until);
      });
      yield;
    }
  }
  const draw = (objects: Object3D[]) => {
    for (const o of objects) o.layers.mask = camera.layers.mask;
    gl.render(scene, camera);
    for (const o of objects) o.layers.mask = 0;
  };
  // Side by side on the graphics card, where the browser can. Firefox builds a shader only when
  // something is drawn with it, and the page waits: there, one at a time, and all of them before
  // the loader opens.
  const together = gl.extensions.has("KHR_parallel_shader_compile");
  const build = (draws: Draw[]) =>
    prepare(onePerShader(draws), together ? HANDFUL : 1, together ? (objects) => gl.compile(new Handful(objects), camera, scene) : draw);
  function* until(ready: () => boolean) {
    const from = performance.now();
    while (!ready() && performance.now() - from < MAX_WAIT_MS) yield;
  }

  try {
    const { now, later } = plan(scene, film);
    yield* build(now);
    if (!together) yield* build(later);
    yield* until(() => shadersReady(gl) && !frostIsComing("void"));
    yield* prepare(now, HANDFUL, draw);
    onReady();
    if (together) yield* build(later);
    yield* until(() => shadersReady(gl) && !frostIsComing());
    yield* prepare(later, HANDFUL, draw);
  } finally {
    buffer.dispose();
  }
}

/** `film`: there is a film pass (Full quality). `onReady`: what is on screen now can be shown. */
export default function WarmUp({ film, onReady }: { film: boolean; onReady: () => void }) {
  const frames = useRef(0);
  const work = useRef<Generator | null>(null);
  const done = useRef(false);
  const shaders = useRef(0);

  useEffect(() => () => void work.current?.return(undefined), []);

  useFrame((state) => {
    const { gl, scene } = state;
    if (done.current) {
      if (process.env.NODE_ENV === "development") {
        // (The film pass's own shaders have names. It builds them when it first draws.)
        const count = (gl.info.programs ?? []).filter((program) => !program.name).length;
        if (shaders.current && count > shaders.current) {
          console.warn(`WarmUp: ${count - shaders.current} shader(s) built late. Is a scene marked wrong in World.tsx?`);
        }
        shaders.current = count;
      }
      return;
    }
    if (gl.getContext().isContextLost()) return;
    // Behind the loader the scene waits, hidden: drawn now, its first frames would stop for one
    // shader after another (~1 s on a busy computer). A page without a loader shows it at once.
    scene.visible = !loader.covering;
    // The scenes decide what is visible in their own first frames.
    if (++frames.current < 3) return;
    try {
      work.current ??= warmUp(state, film, onReady);
      done.current = Boolean(work.current.next().done);
    } catch (error) {
      // Show the scene anyway and let the error be seen: a broken warm-up must not hide the world.
      done.current = true;
      onReady();
      throw error;
    } finally {
      if (done.current) scene.visible = true;
    }
  }, -10);

  return null;
}
