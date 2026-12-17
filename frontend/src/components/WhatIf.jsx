import { Suspense, lazy, useRef, useState } from "react";

// The pricing lab is a separate chunk: it loads when someone first asks "what if".
const PricingLab = lazy(() => import("./PricingLab.jsx"));

// "What if" button for a rated submission's worksheet. Opens the pricing lab.
export function WhatIf({ submission }) {
  const [open, setOpen] = useState(false);
  const button = useRef(null);
  if (!submission?.input) return null;
  return (
    <>
      <button type="button" ref={button} className="btn small" onClick={() => setOpen(true)}>What if</button>
      {open && (
        <Suspense fallback={<div className="lab-overlay" role="status" aria-label="Loading the pricing lab" />}>
          <PricingLab submission={submission} onClose={() => { setOpen(false); button.current?.focus(); }} />
        </Suspense>
      )}
    </>
  );
}
