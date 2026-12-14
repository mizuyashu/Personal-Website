import { Color } from "three";
import { palette } from "@/lib/palette";

// The cold (docs/vision.md §20, Michael 2026-11-27): the void and the cathedral are frozen. The
// void is the dead of a Canadian winter night, where frustration and feeling go to nothing; the
// cathedral is chill and frost as intelligence, calm, logical thought and review. Mixes of the
// palette's own tokens (no new colours), shared by the scenes. Copy them (`.clone()`) before
// changing one.

const mix = (a: string, b: string, t: number) => new Color(a).lerp(new Color(b), t);

/** Pale ice: frost, snow, rime. */
export const FROST = mix(palette.lavender, palette.sky, 0.45).lerp(new Color(palette.ivory), 0.25);
/** Cold daylight (or moonlight) through frosted glass: the cathedral's light. */
export const COLD_LIGHT = mix(palette.ivory, palette.sky, 0.35);
/** Glints of ice in the air (diamond dust): brighter than the hall's haze, so they show. */
export const ICE_GLINT = mix(palette.ivory, palette.sky, 0.18);
/** Marble gone cold. */
export const COLD_STONE = mix(palette.ivory, palette.lavender, 0.06).lerp(new Color(palette.sky), 0.06);
/** Walls and vaults in shade: lavender with the cold in it. */
export function coldWall(lavender: number) {
  return mix(palette.ivory, palette.lavender, lavender).lerp(new Color(palette.sky), 0.08);
}
