import { useEffect, useState } from "react";
import { createSubmission, getRules } from "../api.js";
import QuoteCard from "./QuoteCard.jsx";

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
  const [rules, setRules] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getRules().then(setRules).catch((e) => setError(e.message));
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
      setResult(
        await createSubmission({
          ...form,
          exposure: Number(form.exposure),
          limit: Number(form.limit),
          loss_count_5y: Number(form.loss_count_5y),
          years_in_business: Number(form.years_in_business),
        })
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!rules) return <p className="muted">{error || "Loading rating rules..."}</p>;

  const cls = rules.classes[form.business_class];

  return (
    <div className="grid">
      <form className="card" onSubmit={submit}>
        <h2>New submission</h2>

        <label>
          Business name
          <input required minLength={2} value={form.business_name} onChange={set("business_name")} />
        </label>

        <div className="row">
          <label>
            Class
            <select value={form.business_class} onChange={set("business_class")}>
              {Object.entries(rules.classes).map(([key, c]) => (
                <option key={key} value={key}>{c.label}</option>
              ))}
            </select>
          </label>
          <label>
            State
            <select value={form.state} onChange={set("state")}>
              {rules.states.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>

        <div className="row">
          <label>
            {cls.exposure_label}
            <input type="number" min="0" step="any" required value={form.exposure} onChange={set("exposure")} />
          </label>
          <label>
            Limit
            <select value={form.limit} onChange={set("limit")}>
              {rules.limits.map((l) => <option key={l} value={l}>${l.toLocaleString("en-US")}</option>)}
            </select>
          </label>
        </div>

        <div className="row">
          <label>
            Losses, last 5 years
            <input type="number" min="0" max="20" value={form.loss_count_5y} onChange={set("loss_count_5y")} />
          </label>
          <label>
            Years in business
            <input type="number" min="0" max="150" value={form.years_in_business} onChange={set("years_in_business")} />
          </label>
        </div>

        <label className="check">
          <input type="checkbox" checked={form.fire_suppression} onChange={set("fire_suppression")} />
          Fire suppression system installed
        </label>
        <label className="check">
          <input type="checkbox" checked={form.alarm_monitored} onChange={set("alarm_monitored")} />
          Monitored alarm
        </label>

        <button className="primary" disabled={busy}>
          {busy ? "Rating..." : "Rate risk"}
        </button>
        <p className="muted small">Rule version {rules.version}</p>
      </form>

      <section>
        {error && <div className="error">{error}</div>}
        {result ? (
          <QuoteCard result={result} />
        ) : (
          <div className="card muted">Submit a risk to see the rating breakdown and audit reference.</div>
        )}
      </section>
    </div>
  );
}
