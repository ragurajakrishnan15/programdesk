import { useCallback, useEffect, useRef, useState } from "react";
import { listReferrals, resolveReferral } from "../api.js";
import { classShort, money, referralLabel, subjectLabel } from "../lib/format.js";
import { Chip, DetailPane, Empty, ErrorNote, Field, Loading, PageHead, PAGE_SIZE, Pager, canDecide, useRole, useSelectedBar } from "../lib/ui.jsx";
import { useToast } from "../toast.jsx";
import BindPanel from "./BindPanel.jsx";
import { WhatIf } from "./WhatIf.jsx";
import Worksheet from "./Worksheet.jsx";
import { useListCursor } from "../lib/keys.js";
import { fadeOutRow } from "../lib/motion.js";

const EMPTY = { decision: "quote", premium: "", reason: "" };

export default function Referrals() {
  const [status, setStatus] = useState("open");
  const [rows, setRows] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const role = useRole();
  const premiumRef = useRef(null);
  const reasonRef = useRef(null);
  const [focusReq, setFocusReq] = useState(0);
  const wrap = useRef(null);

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
    setRows(null);
    setOffset(0);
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
      const gone = selected.id;
      setDone({ id: gone, name: selected.business_name, res });
      toast.success(form.decision === "quote" ? "Referral approved" : "Referral declined");
      setSelected(null);
      // The resolved row fades out, then leaves the queue.
      const row = wrap.current?.querySelector(`tr[data-key="${gone}"]`);
      fadeOutRow(row, () => setRows((rs) => (rs ? rs.filter((r) => r.id !== gone) : rs)));
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const resolved = status === "resolved";
  const visible = rows ? rows.slice(offset, offset + PAGE_SIZE) : [];
  const [cursor, setCursor] = useListCursor({
    count: visible.length,
    onOpen: (i) => pick(visible[i]),
    onEscape: () => setSelected(null),
    extra: {
      // a and d jump to the decision form with that outcome chosen.
      a: () => { if (selected && !resolved && canDecide(role)) { setForm((f) => ({ ...f, decision: "quote" })); setFocusReq((n) => n + 1); } },
      d: () => { if (selected && !resolved && canDecide(role)) { setForm((f) => ({ ...f, decision: "decline" })); setFocusReq((n) => n + 1); } },
    },
  });
  useEffect(() => setCursor(-1), [offset, status, setCursor]);
  useSelectedBar(wrap, `${selected?.id}|${visible.length}`);
  useEffect(() => {
    if (focusReq === 0) return;
    (form.decision === "quote" ? premiumRef : reasonRef).current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusReq]);
  return (
    <>
      <PageHead title="Referrals" lead="Risks the engine would not quote alone. Each decision needs an underwriter and a written reason.">
        <select aria-label="Referral status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="open">Open</option>
          <option value="resolved">Resolved</option>
        </select>
      </PageHead>
      <div className={`split wide ${selected ? "has-detail" : ""}`}>
        <section className="panel flush">
          <ErrorNote onRetry={load}>{!selected && error}</ErrorNote>
          {done && (
            <div className="bind done">
              <p>
                <strong>{done.name}</strong>: {done.res.decision === "quote" ? `approved at ${money(done.res.premium)}` : "declined"}.
                Logged in the audit trail.
              </p>
              {done.res.decision === "quote" && <BindPanel submissionId={done.id} />}
            </div>
          )}
          {rows === null && <Loading rows={5} label="Loading referrals" />}
          {rows?.length === 0 && !error && (
            <Empty title={resolved ? "No resolved referrals yet" : "No open referrals"}>
              {resolved ? "Decisions you record on referrals are listed here." : "Risks the engine cannot price on its own land here for an underwriter."}
            </Empty>
          )}
          {rows?.length > 0 && (
            <div className="table-wrap" ref={wrap}>
              <table className="table list stack">
                <thead>
                  <tr>
                    <th>Business</th><th>Class</th><th>State</th>
                    <th>{resolved ? "Decision" : "Why referred"}</th>
                    {resolved && <th className="num">Premium</th>}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r, i) => (
                    <tr key={r.id} data-key={r.id} data-cursor={cursor === i ? "true" : undefined} className={selected?.id === r.id ? "selected" : ""} onClick={() => pick(r)}>
                      <td className="c-main">
                        <button type="button" className="row-link nowrap" aria-current={selected?.id === r.id ? "true" : undefined}>{r.business_name}</button>
                        <div className="muted small">{r.broker_id ?? "No broker"}</div>
                      </td>
                      <td className="nowrap c-hide">{classShort(r.business_class)}</td>
                      <td className="c-hide">{r.state}</td>
                      <td className="c-chip nowrap">{resolved ? r.resolution?.decision : referralLabel(r.reasons)}</td>
                      {resolved && <td className="num c-num">{money(r.resolution?.premium)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows?.length > 0 && <Pager offset={offset} limit={PAGE_SIZE} total={rows.length} onChange={setOffset} />}
        </section>

        <DetailPane active={selected?.id} onBack={() => setSelected(null)}>
          {selected ? (
            <>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>{selected.business_name}</h2>
                    <p className="muted small">Submission {selected.id}</p>
                  </div>
                  <div className="row gap">
                    <WhatIf submission={selected} />
                    <Chip tone="warn">Refer</Chip>
                  </div>
                </div>
                <Worksheet result={selected} />
              </section>

              {resolved ? (
                <section className="panel">
                  <h3>Underwriter decision</h3>
                  <p>
                    {selected.resolution.decision}
                    {selected.resolution.premium != null && ` at ${money(selected.resolution.premium)}`}
                    {selected.resolution.indicated_premium != null &&
                      ` (engine indicated ${money(selected.resolution.indicated_premium)})`}
                  </p>
                  <p>{selected.resolution.reason}</p>
                  <p className="muted small">Decided by {subjectLabel(selected.resolution.decided_by)}</p>
                </section>
              ) : !canDecide(role) ? (
                <section className="panel"><p className="muted">Deciding referrals needs the underwriter role.</p></section>
              ) : (
                <form className="panel form" onSubmit={submit}>
                  <h3>Underwriter decision</h3>
                  <Field label="Decision">
                    <select value={form.decision} onChange={(e) => setForm({ ...form, decision: e.target.value })}>
                      <option value="quote">Approve with a premium</option>
                      <option value="decline">Decline</option>
                    </select>
                  </Field>
                  {form.decision === "quote" && (
                    <Field label="Premium (USD)">
                      <input ref={premiumRef} type="number" min="0.01" step="0.01" required value={form.premium}
                        onChange={(e) => setForm({ ...form, premium: e.target.value })} />
                    </Field>
                  )}
                  <Field label="Reason (at least 10 characters)" hint="Recorded in the audit trail with the rule version.">
                    <textarea ref={reasonRef} rows={3} required maxLength={500} value={form.reason}
                      onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                  </Field>
                  <ErrorNote>{error}</ErrorNote>
                  <div className="form-foot">
                    <button className="btn primary" disabled={busy}>
                      {form.decision === "quote" ? "Approve referral" : "Decline referral"}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <section className="panel"><Empty title="Select a referral">Review why it was referred, then record your decision.</Empty></section>
          )}
        </DetailPane>
      </div>
    </>
  );
}
