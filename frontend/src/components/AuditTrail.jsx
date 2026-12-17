import { actionLabel, fmtDateTime } from "../lib/format.js";
import { Loading } from "../lib/ui.jsx";

// events === null means still loading; [] means none recorded.
export default function AuditTrail({ events }) {
  return (
    <section className="panel">
      <h3>Audit trail</h3>
      {events === null && <Loading rows={2} label="Loading audit trail" />}
      {events?.length === 0 && <p className="muted">No events recorded for this record.</p>}
      <ol className="timeline">
        {events?.map((e, i) => (
          <li key={i}>
            <details className="event">
              <summary>
                <span className="event-action">{actionLabel(e.action)}</span>
                <span className="muted small">{fmtDateTime(e.created_at)} &middot; rule {e.rule_version}</span>
              </summary>
              <div className="json-cols">
                <div>
                  <div className="muted small">Input</div>
                  <pre>{JSON.stringify(e.input, null, 2)}</pre>
                </div>
                <div>
                  <div className="muted small">Output</div>
                  <pre>{JSON.stringify(e.output, null, 2)}</pre>
                </div>
              </div>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
