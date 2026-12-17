import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { OPEN_SHORTCUTS, paletteShortcut, useShortcuts } from "../lib/keys.js";

const ROWS = [
  [paletteShortcut(), "Search views, actions, submissions and policies"],
  ["j / k", "Move down / up a list"],
  ["Enter", "Open the highlighted row"],
  ["Escape", "Close the open detail, dialog or palette"],
  ["a", "Referrals: approve the open referral"],
  ["d", "Referrals: decline the open referral"],
  ["?", "Show this sheet"],
];

export default function ShortcutSheet() {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const returnTo = useRef(null);
  const show = () => { returnTo.current = document.activeElement; setOpen(true); };
  const close = () => { setOpen(false); returnTo.current?.focus?.(); };

  useShortcuts({ "?": show });
  useEffect(() => {
    window.addEventListener(OPEN_SHORTCUTS, show);
    return () => window.removeEventListener(OPEN_SHORTCUTS, show);
  }, []);
  useEffect(() => { if (open) box.current?.focus(); }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="palette-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="palette sheet" role="dialog" aria-modal="true" aria-labelledby="keys-title" tabIndex={-1} ref={box}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
        <h2 id="keys-title">Keyboard shortcuts</h2>
        <dl className="keys">
          {ROWS.map(([k, d]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{d}</dd></div>)}
        </dl>
        <p className="muted small">Single-key shortcuts are ignored while you type in a field.</p>
        <button type="button" className="btn small" onClick={close}>Close</button>
      </div>
    </div>
  , document.body);
}
