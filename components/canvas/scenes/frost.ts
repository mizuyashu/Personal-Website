import { mixStyle, palette } from "@/lib/palette";
import { seededRandom } from "../layout";

// Frost, drawn crystal by crystal (docs/vision.md §20, the cold): the void's ferns, and the
// cathedral's frosted walls, glass and floor. Tens of thousands of crystals: most of a second's
// work on a fast computer, three or more on a slow one. So a worker draws them beside the page
// (frost.worker.ts) while the rest of the world starts; textures.ts asks for them.
// A worker has no page and should not load three.js: plain drawing only in here.

/** A picture to draw. The void's is drawn at the screen's shape, the others are always the same. */
export type FrostOrder = { picture: "wall" | "glass" | "floor" } | { picture: "void"; width: number; height: number; density: number };

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Makes a canvas to draw on: the worker's kind, or the page's (textures.ts). */
export type NewCanvas = (width: number, height: number) => Context;

export function drawFrost(order: FrostOrder, newCanvas: NewCanvas): ImageData {
  if (order.picture === "void") return drawVoid(order.width, order.height, order.density);
  const { width, height, draw } = PICTURES[order.picture];
  const ctx = newCanvas(width, height);
  draw(ctx, width, height);
  return ctx.getImageData(0, 0, width, height);
}

/**
 * Ice grows in feathery branches at about 60°, in from the edges of a pane. Each fern is a stem
 * that walks inward in short steps and sprouts side branches both ways, shorter toward its tip;
 * those sprout needles of their own.
 * `arrival` is how far the frost has grown to reach a segment, as a share of `reach` (0 at the
 * edge): the void's frost shader reveals the ferns in that order, so they grow in.
 */
type FrostSegment = (x0: number, y0: number, x1: number, y1: number, width: number, brightness: number, arrival: number) => void;

function growFern(random: () => number, add: FrostSegment, x: number, y: number, angle: number, length: number, width: number, arrival: number, reach: number, level: number, curve = 0) {
  const step = Math.max(1.2, reach * (level === 0 ? 0.016 : 0.012));
  const steps = Math.max(1, Math.round(length / step));
  // Stems curve gently one way; fronds lean with the stem; needles run straight.
  const bend = level === 0 ? (random() - 0.5) * 0.03 : curve;
  const barbs = level === 0 ? 0.5 : level === 1 ? 0.8 : 0;
  let a = angle;
  for (let i = 0; i < steps; i++) {
    a += bend + (random() - 0.5) * (level === 0 ? 0.08 : 0.05);
    const nx = x + Math.cos(a) * step;
    const ny = y + Math.sin(a) * step;
    const k = i / steps;
    const next = arrival + step / reach;
    add(x, y, nx, ny, width * (1 - k * 0.6), (level === 2 ? 0.65 : 1) * (1 - k * 0.35), arrival);
    // Barbs both ways at ~60°, shorter toward the tip: a feather of ice, not a crack.
    if (i > 0 && random() < barbs) {
      const side = (length - i * step) * (level === 0 ? 0.42 : 0.38) * (0.6 + random() * 0.6);
      for (const s of [-1, 1]) {
        growFern(random, add, nx, ny, a + s * (Math.PI / 3) * (0.9 + random() * 0.2), side, width * (level === 0 ? 0.7 : 0.6), next, reach, level + 1, s * 0.012);
      }
    }
    x = nx;
    y = ny;
    arrival = next;
  }
}

/** Frost round the edges of a w × h pane: ferns from every edge (more and longer from the corners) and fine rime right at the edge. */
function frostPane(w: number, h: number, seed: number, density: number, add: FrostSegment) {
  const random = seededRandom(seed);
  const short = Math.min(w, h);
  const reach = short * 0.5;
  const spacing = (short * 0.07) / density;
  const width = Math.max(0.8, short * 0.0034);
  const edges = [
    { len: w, at: (u: number) => [u, 0], inward: Math.PI / 2 },
    { len: w, at: (u: number) => [u, h], inward: -Math.PI / 2 },
    { len: h, at: (u: number) => [0, u], inward: 0 },
    { len: h, at: (u: number) => [w, u], inward: Math.PI },
  ];
  for (const edge of edges) {
    const count = Math.round(edge.len / spacing);
    for (let i = 0; i < count; i++) {
      const [x, y] = edge.at(random() * edge.len);
      const length = reach * (0.12 + 0.62 * random() * random());
      growFern(random, add, x, y, edge.inward + (random() - 0.5) * 1.3, length, width * (0.7 + random() * 0.8), random() * 0.04, reach, 0);
    }
  }
  // The corners freeze first and deepest.
  const corners = [
    [0, 0, Math.PI / 4],
    [w, 0, (3 * Math.PI) / 4],
    [0, h, -Math.PI / 4],
    [w, h, (-3 * Math.PI) / 4],
  ];
  for (const [cx, cy, angle] of corners) {
    for (let k = 0; k < 4; k++) {
      growFern(random, add, cx, cy, angle + (random() - 0.5) * 0.9, reach * (0.45 + random() * 0.5), width * 1.4, 0, reach, 0);
    }
  }
  // Rime: a crust of tiny crystals hugging the edge.
  const band = short * 0.035;
  const rime = Math.round(((w + h) * 2 * density) / Math.max(1, short * 0.004));
  for (let i = 0; i < rime; i++) {
    const edge = edges[Math.floor(random() * 4)];
    const [ex, ey] = edge.at(random() * edge.len);
    const depth = band * random() * random();
    const x = ex + Math.cos(edge.inward) * depth;
    const y = ey + Math.sin(edge.inward) * depth;
    const a = random() * Math.PI * 2;
    const l = 1 + random() * short * 0.008;
    add(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, width * 0.7, 0.35 + random() * 0.4, (depth / reach) * 0.5);
  }
}

/**
 * Collects frost segments into shared paths (by width, brightness, arrival), then strokes each
 * path once: first wide and faint (the soft bloom round ice), then the crystal itself.
 */
function strokeFrost(ctx: Context, style: (brightness: number) => string, draw: (add: FrostSegment) => void) {
  const paths = new Map<string, { path: Path2D; width: number; brightness: number }>();
  draw((x0, y0, x1, y1, width, brightness, arrival) => {
    const w = Math.max(0.5, Math.round(width * 2) / 2);
    const b = Math.round(Math.min(1, Math.max(0, brightness)) * 6) / 6;
    const t = Math.round(Math.min(1, Math.max(0, arrival)) * 48) / 48;
    const key = `${w}|${b}|${t}`;
    let entry = paths.get(key);
    if (!entry) paths.set(key, (entry = { path: new Path2D(), width: w, brightness: b }));
    entry.path.moveTo(x0, y0);
    entry.path.lineTo(x1, y1);
  });
  ctx.lineCap = "round";
  for (const { path, width, brightness } of paths.values()) {
    ctx.lineWidth = width * 3.2;
    ctx.strokeStyle = style(brightness * 0.3);
    ctx.stroke(path);
  }
  for (const { path, width, brightness } of paths.values()) {
    ctx.lineWidth = width;
    ctx.strokeStyle = style(brightness);
    ctx.stroke(path);
  }
}

/**
 * The void's frost, for its shader (scenes/Void.tsx, shaders/frost.frag.glsl). Data, not colour:
 * red = how bright the crystal is, green = 1 − when the frost reaches it. Each keeps its maximum,
 * so where ferns cross the earliest arrival wins.
 * Written straight into the pixels: canvas strokes with "lighten" give the same picture, but as
 * 1,112 strokes that each span the whole screen, and the browser painted the screen that many
 * times (2026-12-13). Here a crystal costs only the few pixels it covers.
 */
function drawVoid(w: number, h: number, density: number) {
  const image = new ImageData(w, h);
  const pixels = image.data;
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  frostPane(w, h, 2611, density, (x0, y0, x1, y1, width, brightness, arrival) => {
    const red = Math.min(1, Math.max(0, brightness)) * 255;
    const green = (1 - Math.min(1, Math.max(0, arrival))) * 255;
    // A round-ended line, and the soft bloom round it: 3.2 times as wide, at 0.3 of its brightness.
    const thick = Math.max(0.5, width);
    const full = Math.min(1, thick);
    const ice = thick / 2 + 0.5;
    const bloom = (thick * 3.2) / 2 + 0.5;
    const left = Math.max(0, Math.floor(Math.min(x0, x1) - bloom));
    const right = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + bloom));
    const top = Math.max(0, Math.floor(Math.min(y0, y1) - bloom));
    const bottom = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + bloom));
    const dx = x1 - x0;
    const dy = y1 - y0;
    const lengthSquared = dx * dx + dy * dy || 1;
    for (let y = top; y <= bottom; y++) {
      const py = y + 0.5 - y0;
      for (let x = left; x <= right; x++) {
        const px = x + 0.5 - x0;
        // How far this pixel is from the line; the last one at its edge fades out (antialiasing).
        const along = Math.min(1, Math.max(0, (px * dx + py * dy) / lengthSquared));
        const ex = px - along * dx;
        const ey = py - along * dy;
        const squared = ex * ex + ey * ey;
        if (squared >= bloom * bloom) continue;
        const distance = Math.sqrt(squared);
        const bloomCover = Math.min(1, bloom - distance);
        const bright = Math.max(red * 0.3 * bloomCover, red * Math.min(full, ice - distance));
        const i = (y * w + x) * 4;
        if (bright > pixels[i]) pixels[i] = bright;
        if (green * bloomCover > pixels[i + 1]) pixels[i + 1] = green * bloomCover;
      }
    }
  });
  return image;
}

/**
 * Frost creeping up from the floor: ferns rising from the bottom edge, white on black, for an
 * emissive map on the cathedral's lower walls and column shafts (the frost glows faintly where the
 * stone is in shade). Repeats across (each fern drawn wrapped round the seam).
 */
function drawWall(ctx: Context, w: number, h: number) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  const random = seededRandom(1207);
  const reach = h * 0.5;
  strokeFrost(
    ctx,
    (b) => `rgba(255, 255, 255, ${(0.35 + 0.65 * b).toFixed(3)})`,
    (add) => {
      // Drawn three times across, so ferns crossing the seam continue on the other side.
      const wrapped: FrostSegment = (x0, y0, x1, y1, width, brightness, arrival) => {
        for (const dx of [-w, 0, w]) add(x0 + dx, y0, x1 + dx, y1, width, brightness, arrival);
      };
      for (let i = 0; i < 26; i++) {
        const length = h * (0.1 + 0.3 * random() * random());
        growFern(random, wrapped, random() * w, h, -Math.PI / 2 + (random() - 0.5) * 1.1, length, 1.6 + random() * 1.4, 0, reach, 0);
      }
      // Rime along the foot.
      for (let i = 0; i < 700; i++) {
        const x = random() * w;
        const y = h - h * 0.05 * random() * random();
        const a = random() * Math.PI * 2;
        const l = 1 + random() * 5;
        wrapped(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 1.2, 0.4 + random() * 0.4, 0);
      }
    },
  );
}

/**
 * Frosted glass for the cathedral's windows: cold light through panes iced over from their edges.
 * One tall pane, stretched onto every window (frost doesn't mind).
 */
function drawGlass(ctx: Context, w: number, h: number) {
  // Cold daylight: palest at the top of the window, a little bluer low down.
  const light = ctx.createLinearGradient(0, 0, 0, h);
  light.addColorStop(0, palette.ivory);
  light.addColorStop(1, mixStyle(palette.ivory, palette.sky, 0.32));
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
  // Where the glass is still clear, the cold sky shows through.
  const clear = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, w * 0.6);
  clear.addColorStop(0, mixStyle(palette.sky, palette.ivory, 0.5, 0.4));
  clear.addColorStop(1, mixStyle(palette.sky, palette.ivory, 0.5, 0));
  ctx.fillStyle = clear;
  ctx.fillRect(0, 0, w, h);
  strokeFrost(ctx, (b) => `rgba(255, 255, 255, ${(0.3 + 0.6 * b).toFixed(3)})`, (add) => frostPane(w, h, 77, 1.6, add));
}

/** One marble floor tile (repeats): ivory with a lavender diagonal inlay and gold studs. */
function drawFloor(ctx: Context, size: number) {
  // Cold marble: ivory, a breath of sky in it.
  ctx.fillStyle = mixStyle(palette.ivory, palette.sky, 0.07);
  ctx.fillRect(0, 0, size, size);
  // Faint veining.
  const random = seededRandom(5);
  ctx.strokeStyle = "rgba(185, 180, 232, 0.18)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    let x = random() * size;
    let y = random() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (random() - 0.3) * 60;
      y += (random() - 0.5) * 60;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Diamond inlay and tile joints.
  ctx.strokeStyle = palette.lavender;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size, size / 2);
  ctx.lineTo(size / 2, size);
  ctx.lineTo(0, size / 2);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = "rgba(11, 10, 10, 0.12)";
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, size, size);
  // Hoarfrost creeping in from the joints (the tile's edges); the centres stay polished.
  strokeFrost(
    ctx,
    (b) => mixStyle(palette.ivory, palette.sky, 0.12, 0.2 + 0.55 * b),
    (add) =>
      frostPane(size, size, 9, 0.7, (x0, y0, x1, y1, width, brightness, arrival) => {
        if (arrival < 0.5) add(x0, y0, x1, y1, width * 1.3, brightness, arrival);
      }),
  );
  ctx.fillStyle = palette.gold;
  for (const [x, y] of [[0, 0], [size, 0], [0, size], [size, size], [size / 2, size / 2]]) {
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
  }
}

const PICTURES = {
  wall: { width: 512, height: 512, draw: drawWall },
  glass: { width: 160, height: 448, draw: drawGlass },
  floor: { width: 256, height: 256, draw: drawFloor },
};
