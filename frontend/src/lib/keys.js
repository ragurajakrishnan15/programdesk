import { useEffect, useRef, useState } from "react";

export const OPEN_PALETTE = "pd:open-palette";
export const OPEN_SHORTCUTS = "pd:open-shortcuts";

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform ?? "");
export const paletteShortcut = () => (isMac() ? "⌘K" : "Ctrl K");

// True while the user is typing, so single-letter shortcuts must stay out of the way.
export function isTyping(target) {
  const el = target;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable === true;
}

const modalOpen = () => Boolean(document.querySelector('[aria-modal="true"]'));
const onInteractive = (t) => Boolean(t?.closest?.("a, button, summary, [role=combobox]"));

// Single-key shortcuts on the whole page. `map` is { key: handler }. Ignored while typing, with a
// modifier held, or while a dialog is open. "Enter" is also ignored on links and buttons, which
// handle it themselves.
export function useShortcuts(map, enabled = true) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    if (!enabled) return undefined;
    const on = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (isTyping(e.target) || modalOpen()) return;
      const fn = ref.current[e.key];
      if (!fn) return;
      if (e.key === "Enter" && onInteractive(e.target)) return;
      fn(e);
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [enabled]);
}

// j/k move a cursor over a list, Enter opens the row under it, Escape closes the open detail.
// Returns the cursor index (-1 when none) and a setter.
export function useListCursor({ count, initial = -1, onOpen, onEscape, extra = {} }) {
  const [cursor, setCursor] = useState(initial);
  useEffect(() => { setCursor((c) => (c >= count ? count - 1 : c)); }, [count]);
  const latest = useRef({ cursor, onOpen });
  latest.current = { cursor, onOpen };
  useEffect(() => {
    if (cursor < 0) return;
    document.querySelector('[data-cursor="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [cursor]);
  useShortcuts({
    j: () => setCursor((c) => Math.min(count - 1, c + 1)),
    k: () => setCursor((c) => Math.max(0, c - 1)),
    Enter: () => { const { cursor: c, onOpen: open } = latest.current; if (c >= 0) open?.(c); },
    Escape: () => onEscape?.(),
    ...extra,
  }, count > 0);
  return [cursor, setCursor];
}
