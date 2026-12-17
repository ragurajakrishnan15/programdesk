import { useEffect, useState } from "react";
import { createSubmission } from "../api.js";
import { Empty, ErrorNote, Field, Loading, PageHead, useRules } from "../lib/ui.jsx";
import BindPanel from "./BindPanel.jsx";
import QuoteCard from "./QuoteCard.jsx";
import { useToast } from "../toast.jsx";
import { PREFILL_EVENT, takePrefill } from "../lib/prefill.js";
import { WhatIf } from "./WhatIf.jsx";

const EMPTY = {
  business_name: "",
  state: "NY",
  business_class: "restaurant",
  exposure: "",
  limit: 1000000,
  loss_count_5y: 0,
  years_in_business: 5,
  fire_suppression: false,
  alarm_monitored: false,
};

export default function Underwriting() {
  const rules = useRules();
  const [form, setForm] = useState(() => ({ ...EMPTY, ...(takePrefill() ?? {}) }));
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  // The pricing lab hands its inputs over here, also when this view is already open.
  useEffect(() => {
    const on = () => {
      const p = takePrefill();
      if (p) { setForm({ ...EMPTY, ...p }); setResult(null); }
    };
    window.addEventListener(PREFILL_EVENT, on);
    return () => window.removeEventListener(PREFILL_EVENT, on);
  }, []);

  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await createSubmission({
        ...form,
        exposure: Number(form.exposure),
        limit: Number(form.limit),
        loss_count_5y: Number(form.loss_count_5y),
        years_in_business: Number(form.years_in_business),
      });
      setResult(res);
      toast.success(res.decision === "quote" ? "Submission rated" : `Submission ${res.decision === "refer" ? "referred" : "declined"}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (rules?.error) return <><PageHead title="New submission" lead="Enter a risk and rate it. The premium builds up factor by factor as you read it." /><ErrorNote>{`Could not load the rating rules. ${rules.error}`}</ErrorNote></>;
  if (!rules) return <><PageHead title="New submission" lead="Enter a risk and rate it. The premium builds up factor by factor as you read it." /><Loading label="Loading rating rules" /></>;
  const cls = rules.classes[form.business_class];

  return (
    <>
      <PageHead title="New submission" lead="Enter a risk and rate it. The premium builds up factor by factor as you read it." />
      <div className="split">
        <form className="panel form" onSubmit={submit}>
          <h2>Risk details</h2>
          <Field label="Business name">
            <input required minLength={2} value={form.business_name} onChange={set("business_name")} />
          </Field>
          <div className="row2">
            <Field label="Class">
              <select value={form.business_class} onChange={set("business_class")}>
                {Object.entries(rules.classes).map(([key, c]) => <option key={key} value={key}>{c.label}</option>)}
              </select>
            </Field>
            <Field label="State">
              <select value={form.state} onChange={set("state")}>
                {rules.states.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <div className="row2">
            <Field label={cls.exposure_label}>
              <input type="number" min="0" step="any" required value={form.exposure} onChange={set("exposure")} />
            </Field>
            <Field label="Limit">
              <select value={form.limit} onChange={set("limit")}>
                {rules.limits.map((l) => <option key={l} value={l}>${l.toLocaleString("en-US")}</option>)}
              </select>
            </Field>
          </div>
          <div className="row2">
            <Field label="Losses, last 5 years">
              <input type="number" min="0" max="20" value={form.loss_count_5y} onChange={set("loss_count_5y")} />
            </Field>
            <Field label="Years in business">
              <input type="number" min="0" max="150" value={form.years_in_business} onChange={set("years_in_business")} />
            </Field>
          </div>
          <label className="check">
            <input type="checkbox" checked={form.fire_suppression} onChange={set("fire_suppression")} />
            Fire suppression system installed
          </label>
          <label className="check">
            <input type="checkbox" checked={form.alarm_monitored} onChange={set("alarm_monitored")} />
            Monitored alarm
          </label>
          <div className="form-foot">
            <button className="btn primary" disabled={busy}>{busy ? "Rating..." : "Rate risk"}</button>
            <span className="muted small">Rule version {rules.version}</span>
          </div>
        </form>

        <div>
          <ErrorNote>{error}</ErrorNote>
          {busy && <Loading rows={5} label="Rating risk" />}
          {result ? (
            <QuoteCard result={result} actions={<WhatIf submission={result} />}>
              {result.bindable && (
                <BindPanel submissionId={result.id} />
              )}
            </QuoteCard>
          ) : (
            !busy && !error && (
              <section className="panel">
                <Empty title="No rating yet">Fill in the risk and choose Rate risk. The build-up of the premium appears here, with the rule version it used.</Empty>
              </section>
            )
          )}
        </div>
      </div>
    </>
  );
}
