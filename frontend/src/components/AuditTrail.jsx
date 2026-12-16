export default function AuditTrail({ events }) {
  return (
    <div className="card">
      <h3>Audit trail</h3>
      {events.length === 0 && <p className="muted">Loading events...</p>}
      {events.map((e, i) => (
        <details key={i} className="event">
          <summary>
            <strong>{e.action}</strong>
            <span className="muted small"> · {new Date(e.created_at).toLocaleString("en-US")} · rule {e.rule_version}</span>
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
      ))}
    </div>
  );
}
