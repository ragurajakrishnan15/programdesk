import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getRulesDetail, previewRate } from "../api.js";
import { DECISION_LABEL, DECISION_TONE, money, words } from "../lib/format.js";
import { setPrefill } from "../lib/prefill.js";
import { bridgeSteps, createPreviewClient, diffFactors, inputOf, isAbort, previewBody, rankSensitivity, sensitivityVariants, signedMoney } from "../lib/preview.js";
import { Chip, ErrorNote, Field, Tween, useDebounced, useRules } from "../lib/ui.jsx";

export default function PricingLab({ submission, onClose }) {
  const ctxRules = useRules();
  const version = submission.rule_version;
  const original = useMemo(() => inputOf(submission), [submission]);
  const [input, setInput] = useState(original);
  const [rules, setRules] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [current, setCurrent] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [ranked, setRanked] = useState([]);
  const dialog = useRef(null);
  const client = useRef(null);
  if (!client.current) client.current = createPreviewClient(previewRate);
  const debounced = useDebounced(input, 250);
  const still = useDebounced(input, 600);
  const [currentFor, setCurrentFor] = useState(null);
  const [sensBusy, setSensBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const saveData = typeof navigator !== "undefined" && navigator.connection?.saveData === true;
  const pending = debounced !== input;

  // Cached by input JSON; stale requests are aborted when the input changes again.
  const rate = (inp, signal, opts) => client.current.rate(previewBody(inp, version), signal, opts);

  useEffect(() => {
    dialog.current?.focus();
    let live = true;
    const ctrl = new AbortController();
    // The stored version's own rule sheet gives the limits, tenure bands and states that version prices.
    getRulesDetail(version).then((d) => live && setRules(d.rules)).catch(() => live && setRules(ctxRules ? { ...ctxRules, footprint_states: ctxRules.states } : null));
    rate(original, ctrl.signal).then((r) => live && r && setBaseline(r)).catch(() => {});
    return () => { live = false; ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let live = true;
    const ctrl = new AbortController();
    setBusy(true);
    rate(debounced, ctrl.signal)
      .then((r) => { if (live && r) { setCurrent(r); setCurrentFor(debounced); setError(""); } })
      .catch((e) => { if (live && !isAbort(e)) setError(e.message); })
      .finally(() => live && setBusy(false));
    return () => { live = false; ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  // What moves this price most. It waits until the inputs have been still for 600ms, runs at most
  // 4 requests at a time, cancels stale ones, and does not run on its own when Data Saver is on.
  const wantSens = !saveData || manual;
  useEffect(() => {
    if (!wantSens || !rules || !current || currentFor !== still) return undefined;
    let live = true;
    const ctrl = new AbortController();
    setSensBusy(true);
    const variants = sensitivityVariants(still, rules);
    Promise.all(variants.map((variant) => rate({ ...still, ...variant.patch }, ctrl.signal, { background: true }).then((result) => ({ variant, result })).catch((e) => { if (isAbort(e)) throw e; return { variant, result: null }; })))
      .then((rs) => live && setRanked(rankSensitivity(current, rs)))
      .catch(() => {})
      .finally(() => live && setSensBusy(false));
    return () => { live = false; ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantSens, rules, current, currentFor, still]);

  useEffect(() => {
    const on = (e) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [onClose]);

  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setInput((f) => ({ ...f, [key]: value }));
  };
  const classes = rules?.classes ?? ctxRules?.classes ?? {};
  const states = rules?.footprint_states ?? ctxRules?.states ?? [input.state];
  const limits = (rules?.limits ?? Object.keys(rules?.limit_factors ?? {}).map(Number));
  const limitOptions = limits.length ? limits : [Number(input.limit)];
  const cls = classes[input.business_class];
  const valid = previewBody(input, version) != null;
  const rerating = busy || pending;
  const changed = JSON.stringify(input) !== JSON.stringify(original);

  function startNew() {
    setPrefill(input);
    location.hash = "#/new";
    onClose();
  }

  return createPortal(
    <div className="lab-overlay">
      <div className="lab" role="dialog" aria-modal="true" aria-labelledby="lab-title" ref={dialog} tabIndex={-1}>
        <header className="lab-head">
          <div>
            <h2 id="lab-title">Pricing lab: {submission.business_name}</h2>
            <p className="muted small">Exploring. Nothing is saved. Rated under rule version {version}.</p>
          </div>
          <div className="row gap">
            <button type="button" className="btn small" disabled={!changed} onClick={() => setInput(original)}>Reset to submitted inputs</button>
            <button type="button" className="btn small" onClick={startNew}>Start a new submission with these inputs</button>
            <button type="button" className="btn small" onClick={onClose}>Close</button>
          </div>
        </header>

        <div className="lab-grid">
          <form className="lab-inputs" onSubmit={(e) => e.preventDefault()}>
            <h3>Inputs</h3>
            <Field label="Class">
              <select value={input.business_class} onChange={set("business_class")}>
                {Object.entries(classes).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
              </select>
            </Field>
            <div className="row2">
              <Field label="State">
                <select value={input.state} onChange={set("state")}>
                  {[...new Set([input.state, ...states])].map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Limit">
                <select value={input.limit} onChange={set("limit")}>
                  {limitOptions.map((l) => <option key={l} value={l}>${Number(l).toLocaleString("en-US")}</option>)}
                </select>
              </Field>
            </div>
            <Field label={cls?.exposure_label ?? "Exposure"}>
              <input type="number" min="0" step="any" value={input.exposure} onChange={set("exposure")} />
            </Field>
            <div className="row2">
              <Field label="Losses, last 5 years">
                <input type="number" min="0" max="20" value={input.loss_count_5y} onChange={set("loss_count_5y")} />
              </Field>
              <Field label="Years in business">
                <input type="number" min="0" max="150" value={input.years_in_business} onChange={set("years_in_business")} />
              </Field>
            </div>
            <label className="check"><input type="checkbox" checked={input.fire_suppression} onChange={set("fire_suppression")} />Fire suppression system installed</label>
            <label className="check"><input type="checkbox" checked={input.alarm_monitored} onChange={set("alarm_monitored")} />Monitored alarm</label>
            {!valid && <p className="muted small">Enter an exposure above zero to re-rate.</p>}
          </form>

          <div className="lab-result" aria-busy={rerating}>
            <div className="lab-status">
              <Chip tone={DECISION_TONE[current?.decision]}>{current ? DECISION_LABEL[current.decision] : "Rating"}</Chip>
              <span className="muted small" role="status">{rerating && valid ? "Re-rating..." : ""}</span>
            </div>
            <ErrorNote>{error}</ErrorNote>
            {current && (
              <>
                <LabWorksheet baseline={baseline} current={current} />
                <Bridge result={current} />
                <Sensitivity items={ranked} busy={sensBusy} needsClick={!wantSens} onRun={() => setManual(true)} onApply={(patch) => setInput((f) => ({ ...f, ...patch }))} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  , document.body);
}

// The worksheet beside the inputs: a changed factor shows the old multiplier struck through,
// the new one, and the dollar change it caused.
export function LabWorksheet({ baseline, current }) {
  const rows = diffFactors(baseline, current);
  const baseChanged = baseline?.base_premium != null && current.base_premium != null && baseline.base_premium !== current.base_premium;
  const quoted = current.premium != null;
  return (
    <div className="lab-sheet">
      {rows.length > 0 && (
        <ol className="worksheet" aria-label="What-if rating worksheet">
          <li>
            <span className="ws-step">Base premium</span>
            <span className="fname">{current.exposure != null ? `Exposure ${Number(current.exposure).toLocaleString("en-US")}` : "Exposure and class rate"}</span>
            <span className="num">
              {baseChanged && <del className="was">{money(baseline.base_premium)}</del>} {money(current.base_premium)}
              {baseChanged && <span className="delta">{signedMoney(current.base_premium - baseline.base_premium)}</span>}
            </span>
          </li>
          {rows.map((f) => (
            <li key={`${f.name}:${f.multiplier}`} className={f.changed ? "changed" : undefined}>
              <span className="ws-step">
                <span className="op">×</span>{" "}
                {f.oldMultiplier != null && <del className="was">{f.oldMultiplier.toFixed(3)}</del>}{" "}
                <span className="mult">{f.removed ? "removed" : f.multiplier.toFixed(3)}</span>
              </span>
              <span className="fname">{words(f.name)}</span>
              <span className="num">{f.changed && <span className={`delta ${f.delta < 0 ? "credit" : "charge"}`}>{signedMoney(f.delta)}</span>}</span>
              <span className="freason">{f.reason}</span>
            </li>
          ))}
          {quoted && (
            <li className="ws-result">
              <span className="ws-step">= Annual premium</span>
              <span className="fname">Tier <b>{current.tier}</b></span>
              <span className="num ws-total"><Tween value={current.premium} format={money} /></span>
              <span className="freason">
                {baseline?.premium != null && baseline.premium !== current.premium
                  ? `${signedMoney(current.premium - baseline.premium)} against the submitted ${money(baseline.premium)}`
                  : `Composite factor ${current.composite}`}
              </span>
            </li>
          )}
        </ol>
      )}
      {!quoted && (
        <div className="lab-reasons">
          <h3 className="sub">{current.decision === "refer" ? "Why it would be referred" : "Why it would be declined"}</h3>
          <ul className="reasons">{current.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

// Premium bridge: base to final, one bar per factor. Credits step down in ledger green, surcharges
// step up in ink, and the base and final bars are solid. The visual is hidden from assistive tech
// and replaced by a table with the same numbers.
export function Bridge({ result }) {
  const bridge = bridgeSteps(result);
  if (!bridge) return null;
  const { base, steps, final } = bridge;
  const top = Math.max(base, final, ...steps.map((s) => Math.max(s.before, s.after))) * 1.05;
  const rows = [
    { id: "base", label: "Base", amount: money(base), lo: 0, hi: base, kind: "total" },
    ...steps.map((s) => ({
      id: s.name, label: words(s.name), amount: signedMoney(s.effect, 0), lo: Math.min(s.before, s.after), hi: Math.max(s.before, s.after),
      kind: s.effect < 0 ? "credit" : "charge", factor: true,
    })),
    { id: "final", label: "Premium", amount: money(final), lo: 0, hi: final, kind: "total" },
  ];
  return (
    <section className="bridge-wrap" aria-label="Premium bridge">
      <h3 className="sub">Premium bridge</h3>
      <ol className="bridge" aria-hidden="true">
        {rows.map((c, i) => (
          <li key={c.id}>
            <span className="bridge-label">{c.label}</span>
            <div className="bridge-track">
              <span
                className={`bridge-bar ${c.kind}`}
                data-testid={c.factor ? "bridge-bar" : undefined}
                style={{ "--x": `${(c.lo / top) * 100}%`, "--w": Math.max(0.004, (c.hi - c.lo) / top), "--i": i }}
              />
            </div>
            <span className="bridge-amount num">{c.amount}</span>
          </li>
        ))}
      </ol>
      <table className="sr-only">
        <caption>Premium bridge from base premium to annual premium</caption>
        <thead><tr><th>Step</th><th>Effect</th><th>Running total</th></tr></thead>
        <tbody>
          <tr><td>Base premium</td><td>{money(base)}</td><td>{money(base)}</td></tr>
          {steps.map((s) => <tr key={s.name}><td>{words(s.name)}</td><td>{signedMoney(s.effect)}</td><td>{money(s.after)}</td></tr>)}
          <tr><td>Annual premium</td><td>{money(final)}</td><td>{money(final)}</td></tr>
        </tbody>
      </table>
    </section>
  );
}

export function Sensitivity({ items, onApply, busy = false, needsClick = false, onRun }) {
  return (
    <section className="sens" aria-label="What moves this price most" aria-busy={busy}>
      <h3 className="sub">What moves this price most</h3>
      {needsClick ? (
        <button type="button" className="btn small" onClick={onRun}>Show what moves this price</button>
      ) : items.length === 0 ? (busy ? <p className="muted small">Working it out...</p> : <p className="muted small">No single change moves the price.</p>) : (
        <ol>
          {items.map((it) => (
            <li key={it.key}>
              <button type="button" className="sens-row" onClick={() => onApply(it.patch)}>
                <span>{it.label}</span>
                <span className={`num ${it.delta == null ? "" : it.delta < 0 ? "credit" : "charge"}`}>
                  {it.delta == null ? `Becomes ${DECISION_LABEL[it.decision] ?? it.decision}` : signedMoney(it.delta, 0)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
