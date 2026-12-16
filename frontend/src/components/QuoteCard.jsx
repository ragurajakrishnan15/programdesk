const money = (n) =>
  n == null ? "n/a" : n.toLocaleString("en-US", { style: "currency", currency: "USD" });

const TONE = { quote: "good", refer: "warn", decline: "bad" };

export default function QuoteCard({ result }) {
  return (
    <div className="card">
      <div className="row between">
        <h2>{result.business_name}</h2>
        <span className={`pill ${TONE[result.decision]}`}>{result.decision.toUpperCase()}</span>
      </div>

      {result.decision === "quote" && (
        <div className="stats">
          <Stat label="Annual premium" value={money(result.premium)} />
          <Stat label="Risk tier" value={result.tier} />
          <Stat label="Risk score" value={`${result.risk_score} / 100`} />
          <Stat label="Base premium" value={money(result.base_premium)} />
        </div>
      )}

      <h3>Rating factors</h3>
      {result.factors.length ? (
        <table>
          <thead>
            <tr><th>Factor</th><th>Reason</th><th className="num">Multiplier</th></tr>
          </thead>
          <tbody>
            {result.factors.map((f) => (
              <tr key={f.name}>
                <td>{f.name.replace(/_/g, " ")}</td>
                <td>{f.reason}</td>
                <td className="num">{f.multiplier.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">No rating factors applied.</p>
      )}

      <h3>Why</h3>
      <ul>
        {result.reasons.map((r, i) => <li key={i}>{r}</li>)}
      </ul>

      <p className="muted small">
        Submission {result.id} · Rule version {result.rule_version} · Every step is logged in the audit trail
      </p>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <div className="muted small">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}
