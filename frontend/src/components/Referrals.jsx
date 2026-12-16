import { useCallback, useEffect, useState } from "react";
import { listReferrals, resolveReferral } from "../api.js";

const money = (n) => (n == null ? "n/a" : n.toLocaleString("en-US", { style: "currency", currency: "USD" }));
const EMPTY = { decision: "quote", premium: "", reason: "" };

export default function Referrals() {
  const [status, setStatus] = useState("open");
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError("");
    listReferrals(status)
      .then(setRows)
      .catch((e) => {
        setRows([]);
        setError(e.message);
      });
  }, [status]);

  useEffect(() => {
    setSelected(null);
    setDone(null);
    load();
  }, [load]);

  function pick(row) {
    setSelected(row);
    setForm(EMPTY);
    setError("");
    setDone(null);
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = { decision: form.decision, reason: form.reason };
      if (form.decision === "quote") body.premium = Number(form.premium);
      const res = await resolveReferral(selected.id, body);
      setDone({ name: selected.business_name, res });
      setSelected(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const resolved = status === "resolved";
  return (
    <div className="grid wide">
      <section className="card">
        <div className="row between">
          <h2>Referral queue</h2>
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: "auto" }}>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
        {error && <div className="error">{error}</div>}
        {done && (
          <p className="muted">
            {done.name}: {done.res.decision === "quote" ? `approved at ${money(done.res.premium)}` : "declined"}.
            Logged in the audit trail.
          </p>
        )}
        {rows.length === 0 ? (
          <p className="muted">{resolved ? "No resolved referrals yet." : "No open referrals."}</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Business</th><th>Broker</th><th>Class</th><th>State</th>
                <th>{resolved ? "Decision" : "Why referred"}</th>
                {resolved && <th className="num">Premium</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={`clickable ${selected?.id === r.id ? "selected" : ""}`} onClick={() => pick(r)}>
                  <td>{r.business_name}</td>
                  <td className="muted">{r.broker_id ?? "—"}</td>
                  <td>{r.business_class.replace(/_/g, " ")}</td>
                  <td>{r.state}</td>
                  <td>{resolved ? r.resolution?.decision : r.reasons[0]}</td>
                  {resolved && <td className="num">{money(r.resolution?.premium)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        {selected ? (
          <>
            <div className="card">
              <h2>{selected.business_name}</h2>
              <h3>Why referred</h3>
              <ul>{selected.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
              {selected.factors?.length > 0 && (
                <table>
                  <thead><tr><th>Factor</th><th>Reason</th><th className="num">Multiplier</th></tr></thead>
                  <tbody>
                    {selected.factors.map((f) => (
                      <tr key={f.name}>
                        <td>{f.name.replace(/_/g, " ")}</td>
                        <td>{f.reason}</td>
                        <td className="num">{f.multiplier.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {selected.base_premium != null && selected.composite != null && (
                <p>
                  Engine indicated {money(Math.round(selected.base_premium * selected.composite * 100) / 100)}{" "}
                  <span className="muted small">(base {money(selected.base_premium)} x composite {selected.composite})</span>
                </p>
              )}
              <p className="muted small">Submission {selected.id} · Rule version {selected.rule_version}</p>
            </div>

            {resolved ? (
              <div className="card">
                <h3>Underwriter decision</h3>
                <p>
                  {selected.resolution.decision}
                  {selected.resolution.premium != null && ` at ${money(selected.resolution.premium)}`}
                  {selected.resolution.indicated_premium != null &&
                    ` (engine indicated ${money(selected.resolution.indicated_premium)})`}
                </p>
                <p>{selected.resolution.reason}</p>
                <p className="muted small">Decided by {selected.resolution.decided_by}</p>
              </div>
            ) : (
              <form className="card" onSubmit={submit}>
                <h3>Underwriter decision</h3>
                <label>
                  Decision
                  <select value={form.decision} onChange={(e) => setForm({ ...form, decision: e.target.value })}>
                    <option value="quote">Approve with a premium</option>
                    <option value="decline">Decline</option>
                  </select>
                </label>
                {form.decision === "quote" && (
                  <label>
                    Premium (USD)
                    <input type="number" min="0.01" step="0.01" required value={form.premium}
                      onChange={(e) => setForm({ ...form, premium: e.target.value })} />
                  </label>
                )}
                <label>
                  Reason (at least 10 characters)
                  <textarea rows={3} required maxLength={500} value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                </label>
                <button className="primary" disabled={busy}>
                  {form.decision === "quote" ? "Approve referral" : "Decline referral"}
                </button>
              </form>
            )}
          </>
        ) : (
          <div className="card muted">Select a referral to review it and record a decision.</div>
        )}
      </section>
    </div>
  );
}
