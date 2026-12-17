import { useEffect, useState } from "react";
import { getBacktest, getPortfolio } from "../api.js";
import { ROUTE_LABEL, moneyWhole } from "../lib/format.js";
import { Empty, ErrorNote, Loading, PageHead } from "../lib/ui.jsx";

const CLASS_LABEL = { restaurant: "Restaurant", fitness_center: "Fitness center", power_generation: "Power generation" };

export default function Portfolio() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getPortfolio().then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <><PageHead title="Portfolio" lead="The book by class, tier and route, and a back-test of the rates against synthetic losses." /><ErrorNote>{error}</ErrorNote></>;
  if (!data) return <><PageHead title="Portfolio" lead="The book by class, tier and route, and a back-test of the rates against synthetic losses." /><Loading rows={5} label="Loading portfolio" /></>;

  const classRows = Object.entries(data.by_class);
  const maxPremium = Math.max(1, ...classRows.map(([, v]) => v.written_premium));

  return (
    <>
      <PageHead title="Portfolio" lead="The book by class, tier and route, and a back-test of the rates against synthetic losses." />
      <div className="kpis">
        <Kpi label="Written premium" value={moneyWhole(data.written_premium)} />
        <Kpi label="Submissions" value={data.submissions} />
        <Kpi label="Quote rate" value={`${Math.round(data.quote_rate * 100)}%`} />
        <Kpi label="Claims" value={data.claims} />
        <Kpi label="Flagged claims" value={data.flagged_claims} />
      </div>

      <section className="panel flush">
        <div className="panel-head pad"><h2>By class</h2></div>
        <div className="table-wrap">
          <table className="table cards">
            <thead>
              <tr><th>Class</th><th className="num">Submissions</th><th className="num">Quoted</th><th className="num">Referred</th><th className="num">Declined</th><th>Written premium</th></tr>
            </thead>
            <tbody>
              {classRows.map(([cls, v]) => (
                <tr key={cls}>
                  <td>{CLASS_LABEL[cls] ?? cls}</td>
                  <td className="num" data-label="Submissions">{v.submissions}</td>
                  <td className="num" data-label="Quoted">{v.quoted}</td>
                  <td className="num" data-label="Referred">{v.referred}</td>
                  <td className="num" data-label="Declined">{v.declined}</td>
                  <td className="span" data-label="Written premium">
                    <div className="bar"><span style={{ width: `${(v.written_premium / maxPremium) * 100}%` }} /></div>
                    <span className="small num-inline">{moneyWhole(v.written_premium)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="split even">
        <section className="panel">
          <h2>Risk tiers</h2>
          {Object.entries(data.by_tier).sort().map(([tier, n]) => (
            <div className="tier-row" key={tier}>
              <span>Tier {tier}</span>
              <div className="bar"><span style={{ width: `${(n / Math.max(1, data.submissions)) * 100}%` }} /></div>
              <span className="num">{n}</span>
            </div>
          ))}
        </section>
        <section className="panel">
          <h2>Claims by route</h2>
          {Object.keys(data.claims_by_route).length === 0 && <Empty title="No claims yet" />}
          {Object.entries(data.claims_by_route).map(([route, n]) => (
            <div className="tier-row routes" key={route}>
              <span>{ROUTE_LABEL[route] ?? route}</span>
              <span className="num">{n}</span>
            </div>
          ))}
        </section>
      </div>

      <Backtest />
    </>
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

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <section className="panel"><Loading rows={3} label="Loading back-test" /></section>;

  return (
    <section className="panel">
      <h2>Pricing back-test</h2>
      <p className="muted small lede">
        {data.label} Seed {data.seed}, rules {data.rule_versions.join(", ") || "none"}. Book loss ratio{" "}
        {data.book.loss_ratio.toFixed(3)} on {data.book.policies} quoted policies and {data.book.claims} claims.
        Relativity is the segment loss ratio divided by the book loss ratio. If pricing is right, it sits near 1.00.
        This report never changes a rate.
      </p>
      {data.book.policies === 0 ? (
        <Empty title="No quoted policies yet">Rate some risks or run the seed script.</Empty>
      ) : (
        DIMENSIONS.map(([key, title, label]) => (
          <div className="table-wrap" key={key}>
            <table className="table backtest cards">
              <caption className="cards-caption">By {title.toLowerCase()}</caption>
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
                    <td className="num" data-label="Policies">{r.policies}</td>
                    <td className="num" data-label="Claims">{r.claims}</td>
                    <td className="num" data-label="Loss ratio">{r.loss_ratio.toFixed(3)}</td>
                    <td className="num" data-label="Relativity">{r.relativity.toFixed(2)}</td>
                    <td data-label="Signal"><span className={`pill ${SIGNAL[r.signal][0]}`}>{SIGNAL[r.signal][1]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
