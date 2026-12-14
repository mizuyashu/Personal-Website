"use client";

import { Component, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { markWorldReady } from "@/lib/loading";
import { openGate } from "@/lib/medallion";
import PageGround from "./PageGround";

// WebGL is client-only: load the world without server rendering.
const World = dynamic(() => import("./World"), { ssr: false });

// The 3D world can fail: no WebGL (a locked-down work computer, a remote desktop), or its code
// didn't download. Uncaught, that replaced the whole site with Next's "This page couldn't load"
// (found 2026-12-13). Caught here, the site goes on without the canvas: the same text on plain
// chapter grounds (PageGround). React still logs the error to the console.
class WorldBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    // Hide what only works with the world (globals.css), and don't make visitors wait for a lift
    // that isn't there.
    document.body.dataset.world = "none";
    openGate();
    // Nothing left to wait for: let the loader go.
    markWorldReady();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function WorldLoader() {
  return (
    <>
      <PageGround />
      <WorldBoundary>
        <World />
      </WorldBoundary>
    </>
  );
}
