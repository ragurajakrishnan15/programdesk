import { useEffect, useRef, useState } from "react";
import { getAuditTrail, getSubmission, searchSubmissions } from "../api.js";
import { DECISION_LABEL, DECISION_TONE, classShort, money, subjectLabel } from "../lib/format.js";
import { Chip, DetailPane, Empty, ErrorNote, Loading, PageHead, Pager, useDebounced, useLoad, useRules, useSelectedBar } from "../lib/ui.jsx";
import AuditTrail from "./AuditTrail.jsx";
import BindPanel, { PolicyLink } from "./BindPanel.jsx";
import { WhatIf } from "./WhatIf.jsx";
import QuoteCard from "./QuoteCard.jsx";
import { useListCursor } from "../lib/keys.js";

const PAGE = 25;

export default function Submissions({ selectedId }) {
  const rules = useRules();
  const [q, setQ] = useState("");
  const [decision, setDecision] = useState("");
  const [cls, setCls] = useState("");
  const [state, setState] = useState("");
  const [offset, setOffset] = useState(0);
  const search = useDebounced(q);

  useEffect(() => setOffset(0), [search, decision, cls, state]);

  const list = useLoad(
    () => searchSubmissions({ q: search.trim(), decision, business_class: cls, state, limit: PAGE, offset }),
    [search, decision, cls, state, offset]
  );
  const rows = list.data?.rows ?? [];
  const filtered = Boolean(search || decision || cls || state);
  const wrap = useRef(null);
  useSelectedBar(wrap, `${selectedId}|${rows.length}`);
  const [cursor] = useListCursor({
    count: rows.length,
    initial: -1,
    onOpen: (i) => { location.hash = `#/submissions/${rows[i].id}`; },
    onEscape: () => { if (selectedId) location.hash = "#/submissions"; },
  });

  return (
    <>
      <PageHead title="Submissions" lead="Every risk rated, with the worksheet behind its premium and the rule version that priced it." />
      <div className={`split wide ${selectedId ? "has-detail" : ""}`}>
        <section className="panel flush">
          <div className="filters">
            <input type="search" aria-label="Search submissions" placeholder="Search business or ID" value={q} onChange={(e) => setQ(e.target.value)} />
            <select aria-label="Filter by decision" value={decision} onChange={(e) => setDecision(e.target.value)}>
              <option value="">All decisions</option>
              <option value="quote">Quote</option>
              <option value="refer">Refer</option>
              <option value="decline">Decline</option>
            </select>
            <select aria-label="Filter by class" value={cls} onChange={(e) => setCls(e.target.value)}>
              <option value="">All classes</option>
              {rules?.classes && Object.entries(rules.classes).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
            </select>
            <select aria-label="Filter by state" value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">All states</option>
              {rules?.states?.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <ErrorNote onRetry={list.reload}>{list.error}</ErrorNote>
          {list.loading && !list.data && <Loading rows={6} label="Loading submissions" />}
          {list.data && rows.length === 0 && (
            <Empty title={filtered ? "No submissions match these filters" : "No submissions yet"}>
              {filtered ? "Clear a filter or search for a different name." : "Rate a risk from New submission, or run scripts/seed_demo.py."}
            </Empty>
          )}
          {rows.length > 0 && (
            <div className="table-wrap" ref={wrap} aria-busy={list.loading}>
              <table className="table list stack">
                <thead>
                  <tr><th>Business</th><th>Class</th><th>State</th><th>Decision</th><th className="num">Premium</th></tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.id} data-cursor={cursor === i ? "true" : undefined} className={selectedId === r.id ? "selected" : ""} onClick={() => { location.hash = `#/submissions/${r.id}`; }}>
                      <td className="c-main">
                        <a href={`#/submissions/${r.id}`} className="row-link nowrap" aria-current={selectedId === r.id ? "true" : undefined}>{r.business_name}</a>
                        <div className="muted small">{r.broker_id ?? "No broker"}</div>
                      </td>
                      <td className="nowrap c-hide">{classShort(r.business_class)}</td>
                      <td className="c-hide">{r.state}</td>
                      <td className="c-chip">
                        {r.policy ? (
                          <a href={`#/policies/${r.policy.id}`} className="pill ledger" title={r.policy.policy_number} onClick={(e) => e.stopPropagation()}>Bound</a>
                        ) : (
                          <Chip tone={DECISION_TONE[r.decision]}>{DECISION_LABEL[r.decision]}</Chip>
                        )}
                      </td>
                      <td className="num c-num">{money(r.premium)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.data && <Pager offset={offset} limit={PAGE} total={list.data.total} onChange={setOffset} />}
        </section>

        <DetailPane active={selectedId} backHref="#/submissions">
          {selectedId ? <Detail id={selectedId} onChanged={list.reload} /> : (
            <section className="panel"><Empty title="Select a submission">Its rating worksheet, decision and audit trail appear here.</Empty></section>
          )}
        </DetailPane>
      </div>
    </>
  );
}

function Detail({ id, onChanged }) {
  const sub = useLoad(() => getSubmission(id), [id]);
  const [trail, setTrail] = useState(null);
  const [trailError, setTrailError] = useState("");

  useEffect(() => {
    let live = true;
    setTrail(null);
    setTrailError("");
    getAuditTrail(id).then((t) => live && setTrail(t)).catch((e) => live && (setTrail([]), setTrailError(e.message)));
    return () => { live = false; };
  }, [id, sub.data?.policy?.id]);

  if (sub.loading && !sub.data) return <section className="panel"><Loading rows={5} label="Loading submission" /></section>;
  if (sub.error) return <ErrorNote onRetry={sub.reload}>{sub.error}</ErrorNote>;
  const s = sub.data;
  return (
    <>
      <QuoteCard result={s} actions={<WhatIf submission={s} />}>
        {s.resolution && (
          <div className="decision-note">
            <h3 className="sub">Underwriter decision</h3>
            <p>
              {s.resolution.decision === "quote" ? "Approved" : "Declined"}
              {s.resolution.premium != null && ` at ${money(s.resolution.premium)}`}. {s.resolution.reason}
            </p>
            <p className="muted small">Decided by {subjectLabel(s.resolution.decided_by)}</p>
          </div>
        )}
        {s.policy ? (
          <p className="bind done">Bound as policy <PolicyLink policy={s.policy} />.</p>
        ) : (
          s.bindable && <BindPanel submissionId={s.id} onBound={() => { sub.reload(); onChanged(); }} />
        )}
      </QuoteCard>
      <ErrorNote>{trailError}</ErrorNote>
      <AuditTrail events={trail} />
    </>
  );
}
