// A hand-off from the pricing lab to the New submission form. Held in memory, taken once.
let pending = null;
export const PREFILL_EVENT = "pd:prefill";

export function setPrefill(input) {
  pending = input;
  window.dispatchEvent(new Event(PREFILL_EVENT));
}

export function takePrefill() {
  const p = pending;
  pending = null;
  return p;
}
