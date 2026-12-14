import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Texture } from "three";
import { mixStyle, palette } from "@/lib/palette";
import { seededRandom } from "../layout";
import { drawFrost, type FrostOrder } from "./frost";

// Generated textures shared by the scenes (the cathedral, the void's frost). No image files.

// The frost's pictures (frost.ts) come from a worker, a thread beside the page: drawn on the
// page's own, they froze the loader for up to three seconds on a slow computer (2026-12-14).
type Waiting = { order: FrostOrder; arrived: (image: ImageData) => void };
const waiting = new Map<number, Waiting>();
let worker: Worker | null = null;
let orders = 0;

/** Is any frost (or this picture of it) still being drawn? The warm-up waits for it (WarmUp.tsx). */
export function frostIsComing(picture?: FrostOrder["picture"]) {
  return [...waiting.values()].some(({ order }) => !picture || order.picture === picture);
}

function orderFrost(order: FrostOrder) {
  return new Promise<ImageData>((arrived) => {
    const id = ++orders;
    waiting.set(id, { order, arrived });
    // Safari before 16.4 can't draw in a worker.
    if (typeof OffscreenCanvas === "undefined") return drawHere();
    if (!worker) {
      worker = new Worker(new URL("./frost.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<{ id: number; image: ImageData }>) => deliver(data.id, data.image);
      worker.onerror = (event) => {
        console.error("The frost's worker failed, so the page draws the frost itself.", event.message ?? "Its file did not load.");
        drawHere();
      };
    }
    worker.postMessage({ id, order });
  });
}

function deliver(id: number, image: ImageData) {
  waiting.get(id)?.arrived(image);
  waiting.delete(id);
  // Nothing left to draw: let the worker go (a new screen shape or quality starts another).
  if (!waiting.size) stopWorker();
}

function stopWorker() {
  worker?.terminate();
  worker = null;
}

/** Draw what is waiting on the page's own thread, as slow as that is. */
function drawHere() {
  stopWorker();
  for (const [id, { order }] of [...waiting]) deliver(id, drawFrost(order, pageCanvas));
}

function pageCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d", { willReadFrequently: true })!; // see frost.worker.ts
}

/** The void's frost (scenes/Void.tsx), drawn at the screen's shape so the crystals keep their angles. */
export async function makeFrostTexture(aspect: number, longSide: number) {
  const width = Math.round(aspect >= 1 ? longSide : longSide * aspect);
  const height = Math.round(aspect >= 1 ? longSide / aspect : longSide);
  const texture = new Texture(await orderFrost({ picture: "void", width, height, density: longSide >= 1000 ? 1 : 0.75 }));
  texture.needsUpdate = true;
  return texture;
}

/**
 * One of the cathedral's frost pictures: drawn the first time it is asked for, and shared. Each
 * call gives another texture of it. They can go on their materials at once, but they stay empty
 * until the picture arrives (behind the loader), and then go to the graphics card as one.
 */
function frostPicture(picture: "wall" | "glass" | "floor", look: (texture: Texture) => void) {
  let first: Texture | null = null;
  let empty: Texture[] | null = [];
  return () => {
    if (!first) {
      const texture = (first = new Texture());
      texture.colorSpace = SRGBColorSpace;
      look(texture);
      orderFrost({ picture }).then((image) => {
        texture.image = image; // every copy shares it
        empty?.forEach((copy) => (copy.needsUpdate = true));
        empty = null;
      });
    }
    const copy = first.clone();
    if (empty) {
      copy.version = 0; // (clone marks it for sending, and there is nothing to send yet)
      empty.push(copy);
    }
    return copy;
  };
}

const wallFrost = frostPicture("wall", (texture) => {
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 8;
});

/** Frost creeping up from the floor, for an emissive map, repeated this many times across. */
export function makeRisingFrostTexture(across: number) {
  const texture = wallFrost();
  texture.repeat.set(across, 1);
  return texture;
}

/** Frosted glass for the cathedral's windows. */
export const makeFrostGlassTexture = frostPicture("glass", (texture) => {
  texture.anisotropy = 4;
});

/** One marble floor tile, hoarfrost in its joints (repeats both ways). */
export const makeFloorTexture = frostPicture("floor", (texture) => {
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
});

export /** The lift's top face: an 8-point compass star in rings, gold on ivory stone. */
function makeLiftTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size / 2;
  ctx.fillStyle = palette.ivory;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = palette.gold;
  for (const [r, w] of [[c - 8, 8], [c - 34, 3], [c * 0.42, 3]] as const) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Compass star: four long points, four short.
  ctx.fillStyle = palette.gold;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8 - Math.PI / 2;
    const r = i % 2 === 1 ? c * 0.1 : i % 4 === 0 ? c * 0.86 : c * 0.5;
    const x = c + Math.cos(angle) * r;
    const y = c + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.globalAlpha = 1;
  // Ticks around the rim.
  ctx.lineWidth = 3;
  for (let i = 0; i < 64; i++) {
    const angle = (i * Math.PI * 2) / 64;
    const inner = i % 8 === 0 ? c - 60 : c - 46;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(angle) * inner, c + Math.sin(angle) * inner);
    ctx.lineTo(c + Math.cos(angle) * (c - 34), c + Math.sin(angle) * (c - 34));
    ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export /** Soft round sprite for the tower motes. */
function makeMoteMaterialMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.35, "rgba(255,255,255,0.55)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

/**
 * Carved band for the great lift's edge (repeats around it): a frieze of worn relief,
 * rings, compass-star medallions and invented glyphs, as if cut for giants.
 */
export function makeReliefTexture() {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  // Worn stone, gone cold (a warm grey before the frost pass, 2026-11-27).
  ctx.fillStyle = mixStyle("#e7e0d2", palette.lavender, 0.22);
  ctx.fillRect(0, 0, w, h);
  const shade = "rgba(60, 50, 80, 0.35)";
  const light = "rgba(255, 250, 235, 0.8)";
  // Moulded bands top and bottom.
  for (const [y, t] of [[18, 10], [44, 4], [h - 48, 4], [h - 22, 12]] as const) {
    ctx.fillStyle = shade;
    ctx.fillRect(0, y + 2, w, t);
    ctx.fillStyle = light;
    ctx.fillRect(0, y, w, t * 0.5);
  }
  // Medallions with compass stars, and glyph panels between them.
  const random = seededRandom(404);
  const cell = w / 4;
  for (let k = 0; k < 4; k++) {
    const cx = k * cell + cell / 2;
    const cy = h / 2;
    ctx.lineWidth = 6;
    ctx.strokeStyle = shade;
    ctx.beginPath();
    ctx.arc(cx + 2, cy + 3, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = light;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = shade;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8 - Math.PI / 2;
      const r = i % 2 === 1 ? 8 : i % 4 === 0 ? 46 : 26;
      const x = cx + 2 + Math.cos(a) * r;
      const y = cy + 3 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    // Invented glyph panel to the right of each medallion.
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    for (let g = 0; g < 3; g++) {
      const gx = cx + 80 + g * 26;
      ctx.beginPath();
      let x = gx + Math.floor(random() * 2) * 12;
      let y = cy - 40 + Math.floor(random() * 3) * 20;
      ctx.moveTo(x, y);
      for (let s2 = 0; s2 < 3; s2++) {
        x = gx + Math.floor(random() * 2) * 12;
        y = cy - 40 + Math.floor(random() * 5) * 20;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = shade;
      ctx.stroke();
    }
  }
  // Wear: faint cracks and grime.
  ctx.strokeStyle = "rgba(60, 50, 80, 0.18)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    let x = random() * w;
    let y = random() * h;
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (random() - 0.5) * 40;
      y += random() * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}
