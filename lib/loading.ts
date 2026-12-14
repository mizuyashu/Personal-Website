"use client";

// Tells the loader when the 3D world is ready: started, and every shader compiled once
// (components/canvas/WarmUp.tsx). Asset progress (the 3D models, when they come) belongs here too.
let worldReady = false;
const waiting = new Set<() => void>();

export function markWorldReady() {
  if (worldReady) return;
  worldReady = true;
  waiting.forEach((resolve) => resolve());
  waiting.clear();
}

/**
 * Is the loader hiding the whole page? It sets this itself; a page without one (a sub-page opened
 * directly, the 404) never does. The canvas reads it every frame (WarmUp.tsx), and so does the
 * gamepad (GameControls.tsx).
 */
export const loader = { covering: false };

// The loader has begun to open and the page can scroll (it locks scrolling while it covers it).
let loaderDone = false;
const afterLoader = new Set<() => void>();

export function markLoaderDone() {
  if (loaderDone) return;
  loaderDone = true;
  afterLoader.forEach((resolve) => resolve());
  afterLoader.clear();
}

export function whenLoaderDone(): Promise<void> {
  if (loaderDone) return Promise.resolve();
  return new Promise((resolve) => afterLoader.add(resolve));
}

export function whenWorldReady(): Promise<void> {
  if (worldReady) return Promise.resolve();
  return new Promise((resolve) => waiting.add(resolve));
}
