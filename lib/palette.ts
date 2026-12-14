// Palette tokens (docs/vision.md §5). Mirrored as CSS variables in app/globals.css;
// change both together. Use these in 3D/shader code; use the CSS variables in styles.
export const palette = {
  cobalt: "#2342C8", // STEM, interactive (Projects)
  gold: "#F2C45A", // radiance, titles, the sun
  ivory: "#FFF6E3", // light ground, endings
  ink: "#0B0A0A", // suspense, the void
  sky: "#7CC8F2", // calm, learning (Education)
  ember: "#C8231E", // souls fire; RARE accent
  crimsonViolet: "#4A1630", // bridge fire <-> blue
  violet: "#6B4FD8", // energy, cathedral at night
  lavender: "#B9B4E8",
  navy: "#1B2340", // depth in blue scenes
  rose: "#F2A7B8", // personal accent, sparing
  teal: "#3FB8B0", // rest, crystal glow
} as const;

export type PaletteName = keyof typeof palette;

/** The CSS variable for a palette colour, e.g. "crimsonViolet" → "var(--crimson-violet)". */
export function cssVar(name: PaletteName) {
  return `var(--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)})`;
}

const toLinear = (c: number) => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** Two hex colours mixed as light mixes (the way three.js does it), as a CSS colour with an optional alpha. */
export function mixStyle(a: string, b: string, t: number, alpha = 1) {
  const mixed = [1, 3, 5].map((i) => {
    const [from, to] = [a, b].map((hex) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
    return Math.round(toSrgb(from + (to - from) * t) * 255);
  });
  return `rgba(${mixed.join(", ")}, ${alpha})`;
}
