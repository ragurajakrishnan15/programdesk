import { Children, cloneElement, createContext, useContext, useEffect, useId, useRef, useState } from "react";

export const RulesContext = createContext(null);
export const useRules = () => useContext(RulesContext);

// The signed-in role, provided by App. Null when unknown (custom key or no provider).
export const RoleContext = createContext(null);
export const useRole = () => useContext(RoleContext);
// Decision buttons are shown unless we positively know the role cannot use them. The server enforces it anyway.
export const canDecide = (role) => role == null || role === "underwriter";

export function Chip({ tone = "neutral", children }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

export function Loading({ rows = 4, label = "Loading" }) {
  return (
    <div className="loading" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => <span key={i} className="skeleton" style={{ width: `${92 - i * 11}%` }} />)}
    </div>
  );
}

export function ErrorNote({ children, onRetry }) {
  if (!children) return null;
  return (
    <div className="error" role="alert">
      <span>{children}</span>
      {onRetry && <button type="button" className="btn small" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children && <p className="muted">{children}</p>}
    </div>
  );
}

// A label tied to its control by id, so assistive tech names the field (and the hint describes it).
export function Field({ label, hint, inline = false, children }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const control = Children.only(children);
  return (
    <div className={inline ? "field inline" : "field"}>
      <label className="field-label" htmlFor={id}>{label}</label>
      {cloneElement(control, { id, ...(hint ? { "aria-describedby": hintId } : {}) })}
      {hint && <span id={hintId} className="muted small">{hint}</span>}
    </div>
  );
}

export function PageHead({ title, children }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

export const PAGE_SIZE = 25;

export function Pager({ offset, limit, total, onChange }) {
  if (!total) return null;
  const first = offset + 1;
  const last = Math.min(offset + limit, total);
  return (
    <div className="pager">
      <span className="muted">{first}-{last} of {total}</span>
      <div className="row gap">
        <button type="button" className="btn small" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>Previous</button>
        <button type="button" className="btn small" disabled={last >= total} onClick={() => onChange(offset + limit)}>Next</button>
      </div>
    </div>
  );
}

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// Runs fn on mount and whenever deps change; ignores results from superseded calls.
export function useLoad(fn, deps) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    Promise.resolve()
      .then(fn)
      .then((data) => live && setState({ data, error: "", loading: false }))
      .catch((e) => live && setState({ data: null, error: e.message, loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

// The detail column. Beside the list on wide screens; below it on narrow ones, where selecting a
// row scrolls here and a "Back to list" link returns to the list.
export function DetailPane({ active, backHref, onBack, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (active && window.matchMedia?.("(max-width: 1199px)").matches) ref.current?.scrollIntoView?.({ block: "start" });
  }, [active]);
  return (
    <div className="detail" ref={ref}>
      {active && (backHref
        ? <a className="back" href={backHref}>Back to list</a>
        : <button type="button" className="back" onClick={onBack}>Back to list</button>)}
      {children}
    </div>
  );
}
