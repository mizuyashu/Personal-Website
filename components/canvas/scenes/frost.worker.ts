import { drawFrost, type FrostOrder } from "./frost";

// Draws the frost's pictures beside the page, on a thread of its own (frost.ts). textures.ts
// sends the orders and puts the pictures on their textures.

// Kept on the processor (`willReadFrequently`): the browser's graphics process draws thousands of
// tiny strokes so slowly that everything else waited 4–6 s behind them (measured 2026-12-13).
const newCanvas = (width: number, height: number) => new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true })!;

self.onmessage = ({ data }: MessageEvent<{ id: number; order: FrostOrder }>) => {
  const image = drawFrost(data.order, newCanvas);
  self.postMessage({ id: data.id, image }, { transfer: [image.data.buffer] });
};
