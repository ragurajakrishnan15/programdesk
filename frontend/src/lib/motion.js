import { useEffect, useRef, useState } from "react";

// Motion helpers. Rule: state changes first, animation is cosmetic and can be interrupted.
export const DUR = { press: 90, quick: 140, base: 220, slow: 380 };

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

const easeOut = (t) => 1 - (1 - t) ** 3;

// The value counts from the previous number to the new one. Reduced motion, or no
// requestAnimationFrame, jumps straight there. Pass `from` to count up from it on first render.
export function useTweenedNumber(value, { duration = DUR.slow, from } = {}) {
  const [shown, setShown] = useState(from ?? value);
  const current = useRef(from ?? value);
  useEffect(() => {
    if (value == null || Number.isNaN(Number(value))) { current.current = value; setShown(value); return undefined; }
    const start = current.current;
    if (start == null || start === value || prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
      current.current = value;
      setShown(value);
      return undefined;
    }
    let raf;
    const t0 = performance.now();
    const step = () => {
      const now = performance.now();
      const t = Math.min(1, (now - t0) / duration);
      const v = start + (value - start) * easeOut(t);
      current.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return shown;
}

// A resolved row fades out in one short step before it leaves the list. The caller commits the
// state change either way: right away without the Web Animations API or with reduced motion,
// otherwise when the fade ends.
export function fadeOutRow(row, commit) {
  if (!row || typeof row.animate !== "function" || prefersReducedMotion()) { commit(); return; }
  let done = false;
  const finish = () => { if (!done) { done = true; commit(); } };
  try {
    row.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DUR.quick, easing: "linear", fill: "forwards" }).finished.then(finish, finish);
    setTimeout(finish, DUR.quick + 80); // never leave the row waiting on an animation
  } catch {
    finish();
  }
}
