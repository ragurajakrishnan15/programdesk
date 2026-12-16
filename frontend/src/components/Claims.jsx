import { useEffect, useState } from "react";
import { createClaim, listClaims } from "../api.js";

const LOSS_TYPES = [
  ["property_fire", "Property fire"],
  ["business_interruption", "Business interruption"],
  ["liability_slip_fall", "Liability: slip and fall"],
  ["equipment_breakdown", "Equipment breakdown"],
];

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY = {
  submission_id: "",
  loss_type: "property_fire",
  date_of_loss: today(),
  reported_date: today(),
  reported_amount: "",
  description: "",
};

const ROUTE_LABEL = {
  complex_claims: "Complex claims",
  siu_review: "SIU review",
  coverage_review: "Coverage review",
  standard_adjuster: "Standard adjuster",
};

export default function Claims() {
  const [form, setForm] = useState(EMPTY);
  const [queue, setQueue] = useState([]);
  const [latest, setLatest] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = () => listClaims().then(setQueue).catch((e) => setError(e.message));
  useEffect(() => { refresh(); }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const claim = await createClaim({
        ...form,
        submission_id: form.submission_id.trim() || null,
        reported_amount: Number(form.reported_amount),
      });
      setLatest(claim);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid">
      <div>
        <form className="card" onSubmit={submit}>
          <h2>Triage a claim</h2>
          <label>
            Loss type
            <select value={form.loss_type} onChange={set("loss_type")}>
              {LOSS_TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <div className="row">
            <label>
              Date of loss
              <input type="date" required value={form.date_of_loss} onChange={set("date_of_loss")} />
            </label>
            <label>
              Reported
              <input type="date" required value={form.reported_date} onChange={set("reported_date")} />
            </label>
          </div>
          <label>
            Reported amount ($)
            <input type="number" min="1" step="any" required value={form.reported_amount} onChange={set("reported_amount")} />
          </label>
          <label>
            Submission ID (optional, checks the policy limit)
            <input value={form.submission_id} onChange={set("submission_id")} placeholder="from underwriting" />
          </label>
          <label>
            Description
            <textarea rows={4} required minLength={10} value={form.description} onChange={set("description")} />
          </label>
          <button className="primary" disabled={busy}>{busy ? "Triaging..." : "Triage claim"}</button>
        </form>

        {error && <div className="error">{error}</div>}

        {latest && (
          <div className="card">
            <div className="row between">
              <h3>Latest triage</h3>
              <span className={`pill ${latest.priority === "P1" ? "bad" : latest.priority === "P2" ? "warn" : "good"}`}>
                {latest.priority}
              </span>
            </div>
            <p><strong>Route:</strong> {ROUTE_LABEL[latest.route] ?? latest.route}</p>
            <ul>{latest.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
          </div>
        )}
      </div>

      <section className="card">
        <h2>Claims queue</h2>
        {queue.length === 0 ? (
          <p className="muted">No claims yet. Triage one to see it here.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Priority</th><th>Type</th><th className="num">Amount</th><th>Route</th><th>Flags</th></tr>
            </thead>
            <tbody>
              {queue.map((c) => (
                <tr key={c.id}>
                  <td><span className={`pill ${c.priority === "P1" ? "bad" : c.priority === "P2" ? "warn" : "good"}`}>{c.priority}</span></td>
                  <td>{c.loss_type.replace(/_/g, " ")}</td>
                  <td className="num">${c.reported_amount.toLocaleString("en-US")}</td>
                  <td>{ROUTE_LABEL[c.route] ?? c.route}</td>
                  <td className="small">{c.flags.join(", ") || "none"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
