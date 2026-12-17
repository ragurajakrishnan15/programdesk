import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { DUR, prefersReducedMotion } from "./lib/motion.js";

const ToastContext = createContext({ success: () => {}, error: () => {} });
export const useToast = () => useContext(ToastContext);

// Anything that changes shared data (a bind, a decision) emits this so counts in the shell refresh.
export const DATA_CHANGED = "programdesk:changed";

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const next = useRef(1);

  // A toast leaves with a short exit animation; it is removed right away when motion is reduced.
  const dismiss = useCallback((id) => {
    const remove = () => setItems((xs) => xs.filter((x) => x.id !== id));
    if (prefersReducedMotion()) return remove();
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(remove, DUR.quick);
  }, []);
  const push = useCallback((kind, text, ms) => {
    const id = next.current++;
    setItems((xs) => [...xs.slice(-3), { id, kind, text }]);
    setTimeout(() => dismiss(id), ms);
    if (kind === "success") window.dispatchEvent(new Event(DATA_CHANGED));
  }, [dismiss]);

  const api = useMemo(
    () => ({ success: (t) => push("success", t, 5000), error: (t) => push("error", t, 9000) }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind}${t.leaving ? " leaving" : ""}`}>
            <span>{t.text}</span>
            <button type="button" className="toast-x" aria-label="Dismiss" onClick={() => dismiss(t.id)}>&times;</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
