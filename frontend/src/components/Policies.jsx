import { useEffect, useRef, useState } from "react";
import { getAuditTrail, getPolicy, listPolicies } from "../api.js";
import { POLICY_LABEL, POLICY_TONE, fmtDate, fmtDateTime, fmtShortDate, money, subjectLabel, words } from "../lib/format.js";
import { Chip, DetailPane, Empty, ErrorNote, Loading, PAGE_SIZE, PageHead, Pager, useDebounced, useLoad, useSelectedBar } from "../lib/ui.jsx";
import AuditTrail from "./AuditTrail.jsx";
import { WhatIf } from "./WhatIf.jsx";
import Worksheet from "./Worksheet.jsx";
import { useListCursor } from "../lib/keys.js";

export default function Policies({ selectedId }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const search = useDebounced(q);
  const list = useLoad(() => listPolicies({ q: search.trim(), status }), [search, status]);
  const [offset, setOffset] = useState(0);
  useEffect(() => setOffset(0), [search, status]);
  const all = list.data ?? [];
  const rows = all.slice(offset, offset + PAGE_SIZE);
  const filtered = Boolean(search || status);
  const [cursor, setCursor] = useListCursor({
    count: rows.length,
    onOpen: (i) => { location.hash = `#/policies/${rows[i].id}`; },
    onEscape: () => { if (selectedId) location.hash = "#/policies"; },
  });
  useEffect(() => setCursor(-1), [offset, search, status]);
  const wrap = useRef(null);
  useSelectedBar(wrap, `${selectedId}|${rows.length}`);

  return (
    <>
      <PageHead title="Policies" lead="Bound business. Each policy keeps the worksheet it was bound on and its audit trail." />
      <div className={`split wide ${selectedId ? "has-detail" : ""}`}>
        <section className="panel flush">
          <div className="filters two">
            <input type="search" aria-label="Search policies" placeholder="Search policy number or insured" value={q} onChange={(e) => setQ(e.target.value)} />
            <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option value="in_force">In force</option>
              <option value="pending">Pending</option>
              <option value="expired">Expired</option>
            </select>
          </div>
          <ErrorNote onRetry={list.reload}>{list.error}</ErrorNote>
          {list.loading && !list.data && <Loading rows={6} label="Loading policies" />}
          {list.data && all.length === 0 && (
            <Empty title={filtered ? "No policies match these filters" : "No policies yet"}>
              {filtered ? "Clear a filter or search for a different name." : "Bind a quoted submission to issue the first policy."}
            </Empty>
          )}
          {rows.length > 0 && (
            <div className="table-wrap" ref={wrap} aria-busy={list.loading}>
              <table className="table list stack">
                <thead>
                  <tr><th>Policy</th><th>State</th><th>Effective</th><th className="num">Premium</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {rows.map((p, i) => (
                    <tr key={p.id} data-cursor={cursor === i ? "true" : undefined} className={selectedId === String(p.id) ? "selected" : ""} onClick={() => { location.hash = `#/policies/${p.id}`; }}>
                      <td className="c-main">
                        <a href={`#/policies/${p.id}`} className="row-link nowrap" aria-current={selectedId === String(p.id) ? "true" : undefined}>{p.policy_number}</a>
                        <div className="muted small ellipsis">{p.business_name}</div>
                      </td>
                      <td className="c-hide">{p.state}</td>
                      <td className="nowrap c-hide">{fmtShortDate(p.effective_date)}</td>
                      <td className="num c-num">{money(p.premium)}</td>
                      <td className="c-chip"><Chip tone={POLICY_TONE[p.status]}>{POLICY_LABEL[p.status] ?? p.status}</Chip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.data && <Pager offset={offset} limit={PAGE_SIZE} total={all.length} onChange={setOffset} />}
        </section>

        <DetailPane active={selectedId} backHref="#/policies">
          {selectedId ? <Detail id={selectedId} /> : (
            <section className="panel"><Empty title="Select a policy">The declarations, rating worksheet and audit trail appear here.</Empty></section>
          )}
        </DetailPane>
      </div>
    </>
  );
}

function Detail({ id }) {
  const pol = useLoad(() => getPolicy(id), [id]);
  const [trail, setTrail] = useState(null);

  useEffect(() => {
    const p = pol.data;
    if (!p) return undefined;
    let live = true;
    setTrail(null);
    Promise.allSettled([getAuditTrail(p.id), getAuditTrail(p.submission_id)]).then((rs) => {
      if (!live) return;
      const seen = new Set();
      // Binding writes one event to the policy and one to the submission; show it once.
      const events = rs.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).filter((e) => {
        const k = `${e.action}|${String(e.created_at).slice(0, 19)}`;
        return seen.has(k) ? false : (seen.add(k), true);
      });
      setTrail(events.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
    });
    return () => { live = false; };
  }, [pol.data]);

  if (pol.loading && !pol.data) return <section className="panel"><Loading rows={6} label="Loading policy" /></section>;
  if (pol.error) return <ErrorNote onRetry={pol.reload}>{pol.error}</ErrorNote>;
  const p = pol.data;
  const rows = [
    ["Policy number", p.policy_number],
    ["Named insured", p.business_name],
    ["Class", words(p.business_class)],
    ["State", p.state],
    ["Broker", p.broker_id ?? "None"],
    ["Policy period", `${fmtDate(p.effective_date)} to ${fmtDate(p.expiration_date)}`],
    ["Annual premium", money(p.premium)],
    ["Premium source", p.premium_source === "underwriter" ? "Set by an underwriter" : "Rated by the engine"],
    ["Risk tier", p.tier ?? "n/a"],
    ["Rule version", p.rule_version],
    ["Bound by", `${subjectLabel(p.bound_by)}, ${fmtDateTime(p.created_at)}`],
  ];
  return (
    <>
      <section className="panel declarations">
        <div className="panel-head">
          <div>
            <p className="muted small">Declarations</p>
            <h2>{p.policy_number}</h2>
          </div>
          <Chip tone={POLICY_TONE[p.status]}>{POLICY_LABEL[p.status] ?? p.status}</Chip>
        </div>
        <dl className="decl">
          {rows.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd className={k === "Annual premium" ? "num-inline strong" : ""}>{v}</dd></div>
          ))}
        </dl>
      </section>
      <section className="panel">
        <div className="panel-head">
          <h3>Rating worksheet</h3>
          {p.submission?.input && <WhatIf submission={p.submission} />}
        </div>
        {p.submission ? <Worksheet result={{ ...p.submission, premium_source: p.premium_source }} /> : <p className="muted">The underlying submission is not available.</p>}
        <p className="muted small meta"><a href={`#/submissions/${p.submission_id}`}>Open the submission</a></p>
      </section>
      <AuditTrail events={trail} />
    </>
  );
}
