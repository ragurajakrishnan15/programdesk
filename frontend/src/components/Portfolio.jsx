import { useEffect, useState } from "react";
import { getBacktest, getPortfolio } from "../api.js";

const money = (n) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const CLASS_LABEL = { restaurant: "Restaurant", fitness_center: "Fitness center", power_generation: "Power generation" };
const ROUTE_LABEL = {
  complex_claims: "Complex claims",
  siu_review: "SIU review",
  coverage_review: "Coverage review",
  standard_adjuster: "Standard adjuster",
};

export default function Portfolio() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getPortfolio().then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="error">{error}</div>;
  if (!data) return <p className="muted">Loading portfolio...</p>;

  const classRows = Object.entries(data.by_class);
  const maxPremium = Math.max(1, ...classRows.map(([, v]) => v.written_premium));

  return (
    <div>
      <div className="kpis">
        <Kpi label="Written premium" value={money(data.written_premium)} />
        <Kpi label="Submissions" value={data.submissions} />
        <Kpi label="Quote rate" value={`${Math.round(data.quote_rate * 100)}%`} />
        <Kpi label="Claims" value={data.claims} />
        <Kpi label="Flagged claims" value={data.flagged_claims} />
      </div>

      <section className="card">
          <h2>By class</h2>
          <table>
            <thead>
              <tr><th>Class</th><th className="num">Submissions</th><th className="num">Quoted</th><th className="num">Referred</th><th className="num">Declined</th><th>Written premium</th></tr>
            </thead>
            <tbody>
              {classRows.map(([cls, v]) => (
                <tr key={cls}>
                  <td>{CLASS_LABEL[cls] ?? cls}</td>
                  <td className="num">{v.submissions}</td>
                  <td className="num">{v.quoted}</td>
                  <td className="num">{v.referred}</td>
                  <td className="num">{v.declined}</td>
                  <td>
                    <div className="bar"><span style={{ width: `${(v.written_premium / maxPremium) * 100}%` }} /></div>
                    <span className="small">{money(v.written_premium)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
      </section>

      <div className="grid wide">
        <section className="card">
          <h2>Risk tiers</h2>
          {Object.entries(data.by_tier).sort().map(([tier, n]) => (
            <div className="tier-row" key={tier}>
              <span>Tier {tier}</span>
              <div className="bar"><span style={{ width: `${(n / data.submissions) * 100}%` }} /></div>
              <span className="num">{n}</span>
            </div>
          ))}

          <h3>Claims by route</h3>
          {Object.keys(data.claims_by_route).length === 0 && <p className="muted">No claims yet.</p>}
          {Object.entries(data.claims_by_route).map(([route, n]) => (
            <div className="tier-row" key={route}>
              <span>{ROUTE_LABEL[route] ?? route}</span>
              <span className="num">{n}</span>
            </div>
          ))}
        </section>
      </div>

      <Backtest />
    </div>
  );
}

const SIGNAL = {
  above_book: ["bad", "above book"],
  below_book: ["warn", "below book"],
  in_line: ["good", "in line"],
  low_credibility: ["neutral", "low credibility"],
};
const DIMENSIONS = [
  ["by_tier", "Tier", (k) => `Tier ${k}`],
  ["by_business_class", "Class", (k) => CLASS_LABEL[k] ?? k],
  ["by_state", "State", (k) => k],
];

// Read-only pricing back-test on SYNTHETIC losses. It reports; it never changes a rate.
function Backtest() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getBacktest().then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="error">{error}</div>;
  if (!data) return null;

  return (
    <section className="card">
      <h2>Pricing back-test</h2>
      <p className="muted small">
        {data.label} Seed {data.seed}, rules {data.rule_versions.join(", ") || "none"}. Book loss ratio{" "}
        {data.book.loss_ratio.toFixed(3)} on {data.book.policies} quoted policies and {data.book.claims} claims.
        Relativity is the segment loss ratio divided by the book loss ratio. If pricing is right, it sits near 1.00.
        This report never changes a rate.
      </p>
      {data.book.policies === 0 ? (
        <p className="muted">No quoted policies yet. Rate some risks or run the seed script.</p>
      ) : (
        DIMENSIONS.map(([key, title, label]) => (
          <table key={key} className="backtest">
            <colgroup>
              <col style={{ width: "26%" }} /><col style={{ width: "13%" }} /><col style={{ width: "13%" }} />
              <col style={{ width: "15%" }} /><col style={{ width: "13%" }} /><col style={{ width: "20%" }} />
            </colgroup>
            <thead>
              <tr><th>{title}</th><th className="num">Policies</th><th className="num">Claims</th><th className="num">Loss ratio</th><th className="num">Relativity</th><th>Signal</th></tr>
            </thead>
            <tbody>
              {data[key].map((r) => (
                <tr key={r.segment}>
                  <td>{label(r.segment)}</td>
                  <td className="num">{r.policies}</td>
                  <td className="num">{r.claims}</td>
                  <td className="num">{r.loss_ratio.toFixed(3)}</td>
                  <td className="num">{r.relativity.toFixed(2)}</td>
                  <td><span className={`pill ${SIGNAL[r.signal][0]}`}>{SIGNAL[r.signal][1]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        ))
      )}
    </section>
  );
}

function Kpi({ label, value }) {
  return (
    <div className="kpi">
      <div className="muted small">{label}</div>
      <div className="kpi-value">{value}</div>
    </div>
  );
}
