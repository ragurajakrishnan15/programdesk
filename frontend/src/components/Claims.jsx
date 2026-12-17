import { useEffect, useState } from "react";
import { createClaim, listClaims } from "../api.js";
import { LOSS_LABEL, PRIORITY_TONE, ROUTE_LABEL, flagLabel, money, today } from "../lib/format.js";
import { Chip, Empty, ErrorNote, Field, Loading, PAGE_SIZE, PageHead, Pager } from "../lib/ui.jsx";
import { useToast } from "../toast.jsx";

const LOSS_TYPES = [
  ["property_fire", "Property fire"],
  ["business_interruption", "Business interruption"],
  ["liability_slip_fall", "Liability: slip and fall"],
  ["equipment_breakdown", "Equipment breakdown"],
];

const EMPTY = {
  submission_id: "",
  loss_type: "property_fire",
  date_of_loss: today(),
  reported_date: today(),
  reported_amount: "",
  description: "",
};

export default function Claims() {
  const [form, setForm] = useState(EMPTY);
  const [queue, setQueue] = useState(null);
  const [latest, setLatest] = useState(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const toast = useToast();

  const refresh = () =>
    listClaims().then((q) => { setQueue(q); setLoadError(""); }).catch((e) => { setQueue([]); setLoadError(e.message); });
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
      toast.success("Claim triaged");
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Claims" lead="First notice of loss in, priority and route out. Triage stores its rule version like any rating." />
      <div className="split claims-split">
        <div>
          <form className="panel form" onSubmit={submit}>
            <h2>Triage a claim</h2>
            <Field label="Loss type">
              <select value={form.loss_type} onChange={set("loss_type")}>
                {LOSS_TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
            </Field>
            <div className="row2">
              <Field label="Date of loss">
                <input type="date" required value={form.date_of_loss} onChange={set("date_of_loss")} />
              </Field>
              <Field label="Reported">
                <input type="date" required value={form.reported_date} onChange={set("reported_date")} />
              </Field>
            </div>
            <Field label="Reported amount ($)">
              <input type="number" min="1" step="any" required value={form.reported_amount} onChange={set("reported_amount")} />
            </Field>
            <Field label="Submission ID (optional)" hint="Checks the loss against the policy limit.">
              <input value={form.submission_id} onChange={set("submission_id")} placeholder="From the submission page" />
            </Field>
            <Field label="Description">
              <textarea rows={4} required minLength={10} value={form.description} onChange={set("description")} />
            </Field>
            <ErrorNote>{error}</ErrorNote>
            <div className="form-foot">
              <button className="btn primary" disabled={busy}>{busy ? "Triaging..." : "Triage claim"}</button>
            </div>
          </form>

          {latest && (
            <section className="panel">
              <div className="panel-head">
                <h3>Latest triage</h3>
                <Chip tone={PRIORITY_TONE[latest.priority]}>{latest.priority}</Chip>
              </div>
              <p><strong>Route:</strong> {ROUTE_LABEL[latest.route] ?? latest.route}</p>
              <ul className="reasons">{latest.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </section>
          )}
        </div>

        <section className="panel flush">
          <div className="panel-head pad"><h2>Claims queue</h2></div>
          <ErrorNote onRetry={refresh}>{loadError}</ErrorNote>
          {queue === null && <Loading rows={5} label="Loading claims" />}
          {queue?.length === 0 && !loadError && <Empty title="No claims yet">Triage a claim and it joins the queue here.</Empty>}
          {queue?.length > 0 && (
            <div className="table-wrap">
              <table className="table stack claims">
                <thead>
                  <tr><th>Claim</th><th>Priority</th><th>Insured</th><th className="num">Amount</th><th>Route</th><th>Flags</th></tr>
                </thead>
                <tbody>
                  {queue.slice(offset, offset + PAGE_SIZE).map((c) => (
                    <tr key={c.id}>
                      <td className="nowrap c-main">CLM-{c.id.slice(0, 6).toUpperCase()}<div className="muted small m-hide">{LOSS_LABEL[c.loss_type] ?? c.loss_type}</div></td>
                      <td className="c-chip"><Chip tone={PRIORITY_TONE[c.priority]}>{c.priority}</Chip></td>
                      <td className="c-sub">
                        {c.business_name ? (
                          <>
                            <div>{c.business_name}</div>
                            {c.policy_id && <a className="small nowrap" href={`#/policies/${c.policy_id}`}>{c.policy_number}</a>}
                          </>
                        ) : <span className="muted">Not linked</span>}
                      </td>
                      <td className="num c-num">{money(c.reported_amount)}</td>
                      <td className="c-hide nowrap">{ROUTE_LABEL[c.route] ?? c.route}</td>
                      <td className="small c-hide flags">{c.flags.map(flagLabel).join(", ") || "None"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {queue?.length > 0 && <Pager offset={offset} limit={PAGE_SIZE} total={queue.length} onChange={setOffset} />}
        </section>
      </div>
    </>
  );
}
