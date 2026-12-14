"use client";

import { useEffect } from "react";
import { chapters } from "@/content/chapters";
import { CORRIDOR } from "@/lib/corridor";
import { INTRO } from "@/lib/intro";
import { cssVar } from "@/lib/palette";
import { onJourneyPosition } from "@/lib/scroll";
import { useView } from "@/lib/view";

/** Where a chapter's ground gives way to the next one's (the canvas blends there: Backdrop.tsx). */
const HANDOVER = 0.95;
const CATHEDRAL = `color-mix(in oklab, ${cssVar("lavender")}, ${cssVar("ivory")} 30%)`;

function groundAt(position: number) {
  const last = chapters.length - 1;
  const whole = Math.min(last, Math.floor(position));
  const chapter = Math.min(last, position - whole > HANDOVER ? whole + 1 : whole);
  const local = position - chapter;
  if (chapter === 0 && local < INTRO.flashPeak) return cssVar("ink");
  if (chapter === 1 && local < CORRIDOR.riseEnd) return CATHEDRAL;
  return cssVar(chapters[chapter].background);
}

// The page's own ground follows the chapters too, plainly, behind the canvas. Normally the canvas
// covers it. It shows when there is no 3D world, when its code is slow to come, and when the
// graphics context is lost: without it the dark text of chapters II and III sat on near-black.
// No three.js in here on purpose: its code may be the very thing that is missing.
export default function PageGround() {
  const sub = useView();
  useEffect(() => {
    let shown = "";
    const show = (ground: string) => {
      if (ground === shown) return;
      shown = ground;
      document.body.style.backgroundColor = ground;
    };
    if (sub) return show(`var(--ground-${sub.kind})`);
    return onJourneyPosition((position) => show(groundAt(position)));
  }, [sub]);
  return null;
}
