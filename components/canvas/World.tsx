"use client";

import { useState } from "react";

import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { chapters } from "@/content/chapters";
import { markWorldReady } from "@/lib/loading";
import { useReducedMotion } from "@/lib/motion";
import { stepDownAuto, useQuality } from "@/lib/quality";
import Backdrop from "./Backdrop";
import CameraRig from "./CameraRig";
import Dust from "./Dust";
import FilmComposer from "./Film";
import FlightStreaks from "./FlightStreaks";
import WarmUp, { type Way } from "./WarmUp";
import Arches from "./scenes/Arches";
import Blueprint from "./scenes/Blueprint";
import Dawn from "./scenes/Dawn";
import Bonfire from "./scenes/Bonfire";
import Embers from "./scenes/Embers";
import Sun from "./scenes/Sun";
import Narthex from "./scenes/Narthex";
import Reveals from "./scenes/Reveals";
import Rotunda from "./scenes/Rotunda";
import SubpageSpace from "./scenes/SubpageSpace";
import Void from "./scenes/Void";
import { CAMERA_START_Z } from "./layout";
import styles from "./World.module.css";

// Marks for the warm-up (WarmUp.tsx), which builds only the shaders a scene needs: in Full, these
// are only ever drawn through the film pass (Film.tsx), or only without it. Unmarked: both.
const FILM_ONLY: { only: Way } = { only: "film" };
const SCREEN_ONLY: { only: Way } = { only: "screen" };

// The one <Canvas> for the whole site, fixed behind the HTML. Load it via WorldLoader (no SSR).
export default function World() {
  const { quality } = useQuality();
  const reducedMotion = useReducedMotion();
  const lite = quality === "lite";
  // Full's highest pixel density right now (the performance monitor moves it between 1 and 1.5).
  const [maxDpr, setMaxDpr] = useState(1.5);
  // How often the browser has lost the graphics context and given it back (a driver reset, sleep).
  const [restarts, setRestarts] = useState(0);

  return (
    <Canvas
      className={styles.canvas}
      // A range, so it never goes above the screen's own density (a 1× monitor draws at 1×).
      dpr={lite ? 1 : [1, maxDpr]}
      camera={{ position: [0, 0, CAMERA_START_Z], fov: 50, near: 0.1, far: 200 }}
      gl={{ antialias: !lite, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextrestored", () => setRestarts((n) => n + 1))}
      aria-hidden
    >
      {/* Full: pixel density adapts between 1× and 1.5× to hold the frame rate (Retina screens at 2×
          would draw 4× the pixels). Each slow 2.5 s takes a quarter off `factor`, each smooth one
          gives it back; at 0 (about 10 s of struggling) Auto steps down to Lite. Not drei's
          `flipflops` / `onFallback`: those count the smooth stretches too, so a machine holding a
          steady 60 fps was sent to Lite after ~15 s. Nor `onChange`: it misses the step to 0,
          which left a hand-picked Full at 1.125×. */}
      <PerformanceMonitor
        factor={1}
        step={0.25}
        onIncline={({ factor }) => setMaxDpr(1 + 0.5 * factor)}
        onDecline={({ factor }) => {
          setMaxDpr(1 + 0.5 * factor);
          if (factor === 0) stepDownAuto();
        }}
      />
      <Backdrop />
      <ambientLight intensity={0.6} />
      <directionalLight position={[4, 6, 5]} intensity={2} />
      {!lite && <directionalLight position={[-6, -2, -4]} intensity={0.8} />}
      <group userData={FILM_ONLY}>
        <Void lite={lite} reducedMotion={reducedMotion} />
      </group>
      <Sun reducedMotion={reducedMotion} />
      <group userData={SCREEN_ONLY}>
        <Arches lite={lite} reducedMotion={reducedMotion} />
        <Narthex lite={lite} reducedMotion={reducedMotion} />
        <Rotunda lite={lite} />
        <Blueprint reducedMotion={reducedMotion} />
        <Reveals lite={lite} reducedMotion={reducedMotion} />
        <Dawn reducedMotion={reducedMotion} />
      </group>
      <group userData={FILM_ONLY}>
        <Embers lite={lite} reducedMotion={reducedMotion} />
        <Bonfire lite={lite} reducedMotion={reducedMotion} />
      </group>
      <SubpageSpace reducedMotion={reducedMotion} />
      <FlightStreaks reducedMotion={reducedMotion} />
      {/* Re-run after a quality switch (Full ↔ Lite, also Auto's own step-down): the light count
          and particle counts change, so every lit material needs new shaders. Build them all at
          the switch, not one by one as each scene comes on screen (the lift froze that way). The
          same after a lost graphics context: everything on the card is gone. The first run also
          tells the loader the world is ready. */}
      <WarmUp key={`${quality} ${restarts}`} film={!lite} onReady={markWorldReady} />
      <Dust count={lite ? 600 : 4000} chapterCount={chapters.length} />
      <CameraRig chapterCount={chapters.length} reducedMotion={reducedMotion} />
      {!lite && <FilmComposer key={restarts} reducedMotion={reducedMotion} />}
    </Canvas>
  );
}
