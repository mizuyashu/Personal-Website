"use client";

import { useRef, useState } from "react";
import { ui } from "@/content/site";
import { gsap, useGSAP } from "@/lib/gsap";
import { loader, markLoaderDone, whenWorldReady } from "@/lib/loading";
import { useReducedMotion } from "@/lib/motion";
import CompassStar from "./CompassStar";
import styles from "./Loader.module.css";

// Leave anyway after this long on screen. A world that fails says so itself (WorldLoader.tsx), so
// this is for one that is very slow, or never comes. A tab opened in the background doesn't count:
// nothing starts there until it is looked at.
const FALLBACK_MS = 12000;
const TICK_MS = 500;

// 000% → 100% loader over the void. Counts while fonts load and the 3D world starts, then fades
// away. The page can't be scrolled until it begins to fade.
// TODO(content): the loader image is open (vision §16 Q9: blooming rose or small bonfire); compass star for now.
export default function Loader() {
  const [done, setDone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const reducedMotion = useReducedMotion();

  useGSAP(
    () => {
      const html = document.documentElement;
      html.style.overflow = "hidden";
      loader.covering = true;
      // The page's own controls scroll by script (lib/wheel.ts, GameControls.tsx), which "overflow"
      // doesn't stop: one flick of the wheel under the loader skipped the whole void (2026-12-14).
      const keepFromPage = (event: Event) => event.stopImmediatePropagation();
      window.addEventListener("wheel", keepFromPage, { capture: true, passive: true });
      window.addEventListener("keydown", keepFromPage, { capture: true });
      const open = () => {
        html.style.overflow = "";
        loader.covering = false;
        window.removeEventListener("wheel", keepFromPage, { capture: true });
        window.removeEventListener("keydown", keepFromPage, { capture: true });
      };
      let alive = true;
      let finished = false;
      const counter = { value: 0 };
      const render = () => {
        if (count.current) count.current.textContent = `${String(Math.round(counter.value)).padStart(3, "0")}%`;
      };
      const crawl = gsap.to(counter, { value: 90, duration: 4, ease: "power1.out", onUpdate: render });

      const finish = () => {
        if (!alive || finished) return;
        finished = true;
        crawl.kill();
        gsap
          .timeline({ onComplete: () => setDone(true) })
          .to(counter, { value: 100, duration: reducedMotion ? 0 : 0.5, ease: "power2.out", onUpdate: render })
          .call(
            () => {
              open();
              markLoaderDone();
            },
            undefined,
            "+=0.15",
          )
          .to(root.current, { autoAlpha: 0, duration: reducedMotion ? 0.2 : 0.9, ease: "power2.inOut" });
      };

      Promise.all([document.fonts.ready, whenWorldReady()]).then(finish);
      let waited = 0;
      const clock = window.setInterval(() => {
        if (!document.hidden && (waited += TICK_MS) >= FALLBACK_MS) finish();
      }, TICK_MS);
      return () => {
        alive = false;
        window.clearInterval(clock);
        open();
      };
    },
    { scope: root },
  );

  if (done) return null;
  return (
    <div ref={root} className={styles.loader} role="status" aria-label={ui.loading}>
      <CompassStar className={styles.star} />
      <span ref={count} className={styles.count}>
        000%
      </span>
    </div>
  );
}
