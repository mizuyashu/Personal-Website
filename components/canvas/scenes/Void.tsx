"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { AdditiveBlending, Color, Vector2, type Group, type Mesh, type ShaderMaterial, type Texture } from "three";
import { INTRO, clamp01, kindleAmount, smoothstep } from "@/lib/intro";
import { palette } from "@/lib/palette";
import { journey } from "@/lib/scroll";
import snowVert from "@/shaders/snow.vert.glsl";
import snowFrag from "@/shaders/snow.frag.glsl";
import fullscreenVert from "@/shaders/fullscreen.vert.glsl";
import frostFrag from "@/shaders/frost.frag.glsl";
import haloFrag from "@/shaders/halo.frag.glsl";
import embersVert from "@/shaders/embers.vert.glsl";
import embersFrag from "@/shaders/embers.frag.glsl";
import dyingStarVert from "@/shaders/dyingstar.vert.glsl";
import dyingStarFrag from "@/shaders/dyingstar.frag.glsl";
import brokenLinesVert from "@/shaders/brokenlines.vert.glsl";
import brokenLinesFrag from "@/shaders/brokenlines.frag.glsl";
import planeVert from "@/shaders/plane.vert.glsl";
import eclipseFrag from "@/shaders/eclipse.frag.glsl";
import glowFrag from "@/shaders/glow.frag.glsl";
import { view } from "@/lib/view";
import { seededRandom } from "../layout";
import OwnStar from "./OwnStar";
import VoidRelics from "./VoidRelics";
import { FROST } from "./cold";
import { makeFrostTexture } from "./textures";

type Props = { lite: boolean; reducedMotion: boolean };

// Chapter I, the void: dying before the radiance (docs/vision.md §17), in the dead of a winter
// night (§20, 2026-11-27): so cold that frustration and feeling go to nothing. A huge dead sun
// hangs low (a black disc, its ring guttering, the cracked compass star with one point missing),
// a pale ring of ice round it with faint sun dogs; frozen stars in broken constellations, with
// one empty socket (yours); snow falls, slow and steady; frost grows in from the edges of the
// screen. The fire tries to catch three times (KINDLES in lib/intro.ts): each try is the only
// warmth in the cold, pushes the frost back a little, and dies; the fourth time it catches,
// rising with the dead sun into the flash, which rekindles it as the compass-star sun, and the
// frost melts away. No gold until the kindling (ivory only in the ice’s glints): the colour
// withheld is the contrast.
// Follows the camera.

const ECLIPSE_DISTANCE = 10;
const ECLIPSE_SIZE = 13;
const SKY_Z = [-28, -46] as const;
/** Where the final, successful kindling begins: as the last failed one dies. */
const KINDLE_FINAL = 0.3;

const mix = (a: string, b: string, t: number) => new Color(a).lerp(new Color(b), t);
const EMBER = new Color(palette.ember);
const ROSE = new Color(palette.rose);
const GOLD = new Color(palette.gold);
const IVORY = new Color(palette.ivory);

/** Broken constellations: a few groups of dying stars joined by lines, plus loose stars. */
function buildSky(dyingCount: number, glintCount: number) {
  const random = seededRandom(1733);
  const stars: { x: number; y: number; z: number; seed: number; scale: number; life: number }[] = [];
  const lines: number[] = [];
  const lineSeeds: number[] = [];
  const along: number[] = [];
  const link = (a: (typeof stars)[number], b: (typeof stars)[number]) => {
    lines.push(a.x, a.y, a.z, b.x, b.y, b.z);
    const seed = random();
    lineSeeds.push(seed, seed);
    along.push(0, 1);
  };

  const groups = [
    // Few, and far apart: broken stars, not a crowded sky (Michael, 2026-11-23). Index 1 holds your socket.
    [-22, 9], [7, 5], [24, -1], [-17, -4],
  ];
  let socket = { x: 0, y: 0, z: 0 };
  let socketFrom = { x: 0, y: 0, z: 0 };
  groups.forEach(([gx, gy], g) => {
    const z = SKY_Z[0] + (SKY_Z[1] - SKY_Z[0]) * random();
    const count = 3 + Math.floor(random() * 2);
    let x = gx;
    let y = gy;
    const members: (typeof stars)[number][] = [];
    for (let i = 0; i < count; i++) {
      x += (random() - 0.5) * 6;
      y += (random() - 0.5) * 4.5;
      const star = { x, y, z: z + (random() - 0.5) * 3, seed: random(), scale: 1.6 + random() * 2.2, life: random() * 0.6 };
      members.push(star);
      if (i > 0) link(members[i - 1], star);
    }
    // A branch, so they read as figures rather than chains.
    if (count > 4) link(members[1], members[count - 1]);
    // The group nearest the top centre has an empty socket at its end: yours.
    if (g === 1) {
      const last = members[members.length - 1];
      // Keep the socket in a clear patch of sky at the upper right (in frame, off the sun's disc).
      const d = -last.z;
      socket = {
        x: Math.min(0.6 * d, Math.max(0.3 * d, last.x + 4.5)),
        y: Math.min(0.3 * d, Math.max(0.14 * d, last.y + 2.5)),
        z: last.z,
      };
      socketFrom = { x: last.x, y: last.y, z: last.z };
      link(last, { ...socket, seed: 0, scale: 0, life: 0 });
    }
    stars.push(...members);
  });
  // Loose stars: a few dying rings, and many of the tiniest points of cold, distant starlight.
  for (let i = 0; i < dyingCount; i++) {
    stars.push({
      x: (random() - 0.5) * 70,
      y: (random() - 0.5) * 38,
      z: SKY_Z[0] + (SKY_Z[1] - SKY_Z[0]) * random(),
      seed: random(),
      scale: 0.9 + random() * 1.1,
      life: random() * 0.5,
    });
  }
  for (let i = 0; i < glintCount; i++) {
    stars.push({
      x: (random() - 0.5) * 80,
      y: (random() - 0.5) * 44,
      z: SKY_Z[0] + (SKY_Z[1] - SKY_Z[0]) * random(),
      seed: random(),
      scale: 0.45 + random() * 0.5,
      life: 0.9 + random() * 0.1,
    });
  }

  return {
    positions: new Float32Array(stars.flatMap((s) => [s.x, s.y, s.z])),
    seeds: new Float32Array(stars.map((s) => s.seed)),
    scales: new Float32Array(stars.map((s) => s.scale)),
    lives: new Float32Array(stars.map((s) => s.life)),
    lines: new Float32Array(lines),
    lineSeeds: new Float32Array(lineSeeds),
    along: new Float32Array(along),
    socket,
    socketFrom,
  };
}

/** Snow: spread through the dark, a few big soft flakes close by, most of it far and fine. */
function buildSnow(count: number) {
  const random = seededRandom(7);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const depth = random();
    positions.set([(random() - 0.5) * (12 + depth * 20), (random() - 0.5) * 18, -2.6 - depth * 15], i * 3);
    seeds[i] = random();
  }
  return { positions, seeds };
}

/** A few embers rising toward the light (the only things that do). */
function buildRisers(count: number) {
  const random = seededRandom(19);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions.set([(random() - 0.5) * 7, (random() - 0.5) * 16, -6 - random() * 5], i * 3);
    seeds[i] = random();
  }
  return { positions, seeds };
}

export default function Void({ lite, reducedMotion }: Props) {
  const group = useRef<Group>(null);
  const drift = useRef<Group>(null);
  const eclipseMesh = useRef<Mesh>(null);
  const eclipse = useRef<ShaderMaterial>(null);
  const glowMesh = useRef<Mesh>(null);
  const glow = useRef<ShaderMaterial>(null);
  const stars = useRef<ShaderMaterial>(null);
  const lines = useRef<ShaderMaterial>(null);
  const snow = useRef<ShaderMaterial>(null);
  const risers = useRef<ShaderMaterial>(null);
  const haloMesh = useRef<Mesh>(null);
  const halo = useRef<ShaderMaterial>(null);
  const frostMesh = useRef<Mesh>(null);
  const frost = useRef<ShaderMaterial>(null);

  const sky = useMemo(() => (lite ? buildSky(10, 110) : buildSky(22, 260)), [lite]);
  const snowField = useMemo(() => buildSnow(lite ? 170 : 380), [lite]);
  const riserField = useMemo(() => buildRisers(lite ? 12 : 28), [lite]);

  // The frost is drawn at the screen's shape (so the crystals keep their angles): redrawn when
  // the shape really changes, a moment after a resize settles.
  const { width, height } = useThree((state) => state.size);
  const [frostAspect, setFrostAspect] = useState(() => width / Math.max(1, height));
  useEffect(() => {
    const next = width / Math.max(1, height);
    if (Math.abs(next / frostAspect - 1) < 0.04) return;
    const timer = window.setTimeout(() => setFrostAspect(next), 300);
    return () => window.clearTimeout(timer);
  }, [width, height, frostAspect]);
  // Another thread draws it (textures.ts), so it comes a little later; until then the last one
  // stays (none at first: the shader then shows only the rime along the edges). Asked for while
  // rendering, ahead of the cathedral's: the loader waits for this one.
  const comingFrost = useMemo(() => makeFrostTexture(frostAspect, lite ? 768 : 1280), [frostAspect, lite]);
  const shownFrost = useRef<Texture | null>(null);
  useEffect(() => {
    let wanted = true;
    comingFrost.then((texture) => {
      if (!wanted || !frost.current) return;
      frost.current.uniforms.uFrost.value = texture;
      shownFrost.current?.dispose();
      shownFrost.current = texture;
    });
    return () => {
      wanted = false;
    };
  }, [comingFrost]);
  useEffect(() => () => shownFrost.current?.dispose(), []);

  const uniforms = useMemo(() => {
    const paleEmber = mix(palette.ember, palette.rose, 0.35);
    return {
      eclipse: {
        uTime: { value: 0 },
        uLife: { value: 0.2 },
        uKindle: { value: 0 },
        uOpacity: { value: 1 },
        // Blacker than the sky around it: a hole.
        uDisc: { value: new Color(palette.ink).multiplyScalar(0.35) },
        // Its ring has gone cold; only a kindling warms it (toward uHot).
        uCorona: { value: mix(palette.lavender, palette.sky, 0.4).lerp(new Color(palette.ivory), 0.1) },
        uHot: { value: new Color(palette.gold) },
        // A faint cold haze, kept dark so the ring of ice round it reads.
        uHaze: { value: mix(palette.navy, palette.lavender, 0.12) },
      },
      halo: {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
        uRadius: { value: 0.31 },
        uFrost: { value: FROST.clone() },
        // Ice bends the light: the halo's inner edge a breath warmer (rose, sparingly).
        uInner: { value: mix(palette.rose, palette.lavender, 0.55) },
      },
      frost: {
        uFrost: { value: null as unknown },
        uGrowth: { value: 0.4 },
        uMelt: { value: 0 },
        uOpacity: { value: 1 },
        uTime: { value: 0 },
        uResolution: { value: new Vector2(1, 1) },
        uColor: { value: FROST.clone() },
        uGlint: { value: new Color(palette.ivory) },
        uWarm: { value: paleEmber.clone() },
        uHint: { value: 1 },
        uHintReach: { value: 0.06 },
      },
      glow: { uOpacity: { value: 0 }, uGold: { value: new Color(palette.ember) }, uIvory: { value: new Color(palette.rose) } },
      stars: {
        uTime: { value: 0 },
        uSize: { value: 220 },
        uPixelRatio: { value: 1 },
        uOpacity: { value: 1 },
        // Frozen stars: their rings gone pale and cold.
        uRing: { value: mix(palette.lavender, palette.sky, 0.5) },
        uCold: { value: mix(palette.sky, palette.lavender, 0.5) },
        uDisc: { value: new Color(palette.ink) },
      },
      lines: { uTime: { value: 0 }, uOpacity: { value: 0.38 }, uColor: { value: mix(palette.navy, palette.lavender, 0.6).lerp(new Color(palette.sky), 0.15) } },
      snow: {
        uTime: { value: 0 },
        uSize: { value: 70 },
        uPixelRatio: { value: 1 },
        uOpacity: { value: 0.9 },
        uColor: { value: mix(palette.ivory, palette.sky, 0.3).lerp(new Color(palette.lavender), 0.15) },
        uGlint: { value: new Color(palette.ivory) },
      },
      risers: {
        uTime: { value: 0 },
        uSize: { value: 70 },
        uPixelRatio: { value: 1 },
        uOpacity: { value: 1 },
        uEmberShare: { value: 0.6 },
        uGold: { value: paleEmber },
        uEmber: { value: new Color(palette.ember) },
      },
    };
  }, []);

  useFrame((state, delta) => {
    if (!group.current) return;
    const p = journey.position;
    // Not behind an open sub-page either (one opened directly has no journey: p stays 0).
    const visible = p < INTRO.flashPeak && view.t < 1;
    group.current.visible = visible;
    if (!visible) return;
    group.current.position.z = state.camera.position.z;

    const time = reducedMotion ? 4 : (stars.current?.uniforms.uTime.value ?? 0) + delta;
    const pixelRatio = state.gl.getPixelRatio();
    for (const material of [stars.current, lines.current, snow.current, risers.current, halo.current, frost.current]) {
      if (!material) continue;
      material.uniforms.uTime.value = time;
      if (material.uniforms.uPixelRatio) material.uniforms.uPixelRatio.value = pixelRatio;
    }

    // The fire tries and fails (no flashes with reduced motion), then catches for real.
    const kindle = reducedMotion ? 0 : kindleAmount(p);
    const rise = smoothstep(KINDLE_FINAL, INTRO.voidEnd, p);
    const burst = clamp01((p - INTRO.voidEnd) / (INTRO.flashPeak - INTRO.voidEnd));

    // The dead sun: low and nearly out; each kindling flares it; the final one lifts it into place.
    if (eclipse.current && eclipseMesh.current) {
      eclipse.current.uniforms.uTime.value = time;
      eclipse.current.uniforms.uKindle.value = kindle + burst;
      eclipse.current.uniforms.uLife.value = 0.15 + rise * 0.85;
      eclipseMesh.current.position.y = -2.6 + rise * 2.6;
    }
    // The ring of ice round it: it stands while the sun is dead and fades as the fire catches.
    if (halo.current && haloMesh.current) {
      haloMesh.current.position.y = -2.6 + rise * 2.6;
      halo.current.uniforms.uOpacity.value = (1 - rise) * (1 - kindle * 0.6);
    }
    // The frost on the screen: it creeps in as you go deeper into the night; each kindling
    // pushes it back and it freezes in again; the one that catches melts it away. Reduced
    // motion: it holds still at a middle depth, and only melts as the fire catches.
    // It lies on the screen wherever the camera is, so it clears as you fly to a sub-page (one
    // opened directly has no journey behind it: the position stays 0, in the void).
    if (frost.current && frostMesh.current) {
      const u = frost.current.uniforms;
      u.uOpacity.value = clamp01(1 - view.t * 4);
      frostMesh.current.visible = u.uOpacity.value > 0;
      u.uGrowth.value = (reducedMotion ? 0.6 : 0.24 + 0.6 * smoothstep(0, 0.28, p)) * (1 - rise);
      u.uMelt.value = reducedMotion ? 0 : clamp01(kindle / 0.75);
      (u.uResolution.value as Vector2).set(state.size.width * pixelRatio, state.size.height * pixelRatio);
      // The word "Scroll" (components/chapters/ScrollHint.tsx) keeps the glass clear round it, and
      // it freezes over once you set off.
      u.uHint.value = 1 - smoothstep(0.01, 0.06, p);
      u.uHintReach.value = 85 / state.size.width;
    }
    // The light inside it: a faint ember that swells with each try, then becomes the flash.
    if (glowMesh.current && glow.current) {
      const scale = 0.5 + kindle * 2.2 + rise * 1.8 + burst * burst * 16;
      glowMesh.current.position.y = -2.6 + rise * 2.6;
      glowMesh.current.scale.setScalar(scale);
      glow.current.uniforms.uOpacity.value = 0.25 + kindle * 0.9 + rise * 0.75;
      // Ember-red until it catches; gold and ivory only as the radiance comes.
      const catching = Math.max(rise, burst);
      glow.current.uniforms.uGold.value.lerpColors(EMBER, GOLD, catching);
      glow.current.uniforms.uIvory.value.lerpColors(ROSE, IVORY, catching);
    }

    // Uneasy drift: the whole sky slowly tilts and sways (not with reduced motion).
    if (drift.current && !reducedMotion) {
      const t = state.clock.elapsedTime;
      drift.current.rotation.z = Math.sin(t * 0.05) * 0.05 + Math.sin(t * 0.13 + 1.3) * 0.02;
      drift.current.position.x = Math.sin(t * 0.07) * 0.4;
      drift.current.position.y = Math.sin(t * 0.09 + 0.7) * 0.25;
    }
  });

  return (
    <group ref={group}>
      <group ref={drift}>
        {/* Dead planets, seen only by their rims */}
        <VoidRelics reducedMotion={reducedMotion} />
        {/* The sky of dying stars and their broken constellations */}
        <points key={`stars-${lite}`} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[sky.positions, 3]} />
            <bufferAttribute attach="attributes-aSeed" args={[sky.seeds, 1]} />
            <bufferAttribute attach="attributes-aScale" args={[sky.scales, 1]} />
            <bufferAttribute attach="attributes-aLife" args={[sky.lives, 1]} />
          </bufferGeometry>
          <shaderMaterial ref={stars} vertexShader={dyingStarVert} fragmentShader={dyingStarFrag} uniforms={uniforms.stars} transparent depthWrite={false} />
        </points>
        <lineSegments key={`lines-${lite}`} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[sky.lines, 3]} />
            <bufferAttribute attach="attributes-aSeed" args={[sky.lineSeeds, 1]} />
            <bufferAttribute attach="attributes-aAlong" args={[sky.along, 1]} />
          </bufferGeometry>
          <shaderMaterial ref={lines} vertexShader={brokenLinesVert} fragmentShader={brokenLinesFrag} uniforms={uniforms.lines} transparent depthWrite={false} blending={AdditiveBlending} />
        </lineSegments>
        {/* The empty socket: a place in the sky where a star should be. Yours. */}
        <mesh position={[sky.socket.x, sky.socket.y, sky.socket.z]}>
          <ringGeometry args={[0.55, 0.62, 48]} />
          <meshBasicMaterial color={palette.rose} transparent opacity={0.28} depthWrite={false} fog={false} />
        </mesh>
        {/* Your star, once earned (lib/ownStar.ts): cold starlight after chapter III, gold and
            joined to its constellation after the ending. */}
        <OwnStar socket={sky.socket} from={sky.socketFrom} reducedMotion={reducedMotion} />

        {/* Falling snow, and the few embers that still rise */}
        <points key={`snow-${lite}`} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[snowField.positions, 3]} />
            <bufferAttribute attach="attributes-aSeed" args={[snowField.seeds, 1]} />
          </bufferGeometry>
          <shaderMaterial ref={snow} vertexShader={snowVert} fragmentShader={snowFrag} uniforms={uniforms.snow} transparent depthWrite={false} />
        </points>
        <points key={`risers-${lite}`} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[riserField.positions, 3]} />
            <bufferAttribute attach="attributes-aSeed" args={[riserField.seeds, 1]} />
          </bufferGeometry>
          <shaderMaterial ref={risers} vertexShader={embersVert} fragmentShader={embersFrag} uniforms={uniforms.risers} transparent depthWrite={false} blending={AdditiveBlending} />
        </points>
      </group>

      {/* The ring of ice round the dead sun, behind it */}
      <mesh ref={haloMesh} position={[0, -2.6, -ECLIPSE_DISTANCE - 0.05]} renderOrder={0}>
        <planeGeometry args={[ECLIPSE_SIZE * 1.45, ECLIPSE_SIZE * 1.45]} />
        <shaderMaterial ref={halo} vertexShader={planeVert} fragmentShader={haloFrag} uniforms={uniforms.halo} transparent depthWrite={false} blending={AdditiveBlending} fog={false} />
      </mesh>
      {/* The dying sun, low in the frame, and the light trying to catch inside it */}
      <mesh ref={eclipseMesh} position={[0, -2.6, -ECLIPSE_DISTANCE]} renderOrder={1}>
        <planeGeometry args={[ECLIPSE_SIZE, ECLIPSE_SIZE]} />
        <shaderMaterial ref={eclipse} vertexShader={planeVert} fragmentShader={eclipseFrag} uniforms={uniforms.eclipse} transparent depthWrite={false} fog={false} />
      </mesh>
      <mesh ref={glowMesh} position={[0, -2.6, -ECLIPSE_DISTANCE + 0.1]} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial ref={glow} vertexShader={planeVert} fragmentShader={glowFrag} uniforms={uniforms.glow} transparent depthWrite={false} blending={AdditiveBlending} fog={false} />
      </mesh>
      {/* Frost on the screen itself, in front of everything in the void */}
      <mesh ref={frostMesh} renderOrder={20} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial ref={frost} vertexShader={fullscreenVert} fragmentShader={frostFrag} uniforms={uniforms.frost} transparent depthTest={false} depthWrite={false} fog={false} />
      </mesh>
    </group>
  );
}
