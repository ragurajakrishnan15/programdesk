import { useState } from "react";
import { getRulesDetail } from "../api.js";
import { moneyWhole, words } from "../lib/format.js";
import { ErrorNote, Loading, PageHead, useLoad } from "../lib/ui.jsx";

const fx = (n) => Number(n).toFixed(3);

export default function Rules() {
  const [version, setVersion] = useState("");
  const rules = useLoad(() => getRulesDetail(version || undefined), [version]);
  const d = rules.data;

  return (
    <>
      <PageHead title="Rules" lead="Read-only. Rules change only by shipping a new version file. Every decision stores the version it used, so any past number can be reproduced.">
        {d && (
          <label className="inline-select">
            <span className="muted">Version</span>
            <select value={d.version} onChange={(e) => setVersion(e.target.value)} aria-label="Rule version">
              {d.versions.map((v) => <option key={v} value={v}>{v}{v === d.current ? " (current)" : ""}</option>)}
            </select>
          </label>
        )}
      </PageHead>
      <ErrorNote onRetry={rules.reload}>{rules.error}</ErrorNote>
      {rules.loading && !d && <Loading rows={6} label="Loading rules" />}
      {d && <Sheet r={d.rules} version={d.version} current={d.version === d.current} />}
    </>
  );
}

function Sheet({ r, version, current }) {
  const tiers = r.tiers ?? [];
  const last = tiers[tiers.length - 1];
  const limits = Object.entries(r.limit_factors ?? {});
  return (
    <div className="rule-sheet">
      <p><strong>Rule version {version}</strong> {current ? "is the current version and prices new submissions." : "is a past version. It stays available so old decisions can be reproduced."}</p>

      <Section title="Appetite" note="Classes the program writes. The base premium is exposure multiplied by the rate.">
        <Table head={["Class", "Exposure basis", "Rate per unit", "Fire suppression credit"]} num={[2, 3]}
          rows={Object.entries(r.classes ?? {}).map(([k, c]) => [c.label ?? words(k), c.exposure_label, c.rate_per_unit, c.fire_suppression_credit < 1 ? `x ${fx(c.fire_suppression_credit)}` : "None"])} />
      </Section>

      <Section title="Footprint states" note="Submissions from any other state are declined before pricing.">
        <p className="chips">{(r.footprint_states ?? []).map((s) => <span key={s} className="tag">{s}</span>)}</p>
      </Section>

      <Section title="Limit factors" note="Higher limits cost more. A limit not listed here is not offered.">
        <Table head={["Limit", "Factor"]} num={[1]} rows={limits.map(([k, v]) => [moneyWhole(Number(k)), fx(v)])} />
      </Section>

      <Section title="State factors" note="Territory adjustment by state. A state not listed is rated at 1.000.">
        <Table head={["State", "Factor"]} num={[1]} rows={Object.entries(r.state_factors ?? {}).map(([k, v]) => [k, fx(v)])} />
      </Section>

      <Section title="Loss history factors" note="Losses in the last five years.">
        <Table head={["Losses", "Factor"]} num={[1]} rows={Object.entries(r.loss_history_factors ?? {}).map(([k, v]) => [k, fx(v)])} />
      </Section>

      <Section title="Tenure bands" note="Years in business.">
        <Table head={["Band", "Factor"]} num={[1]} rows={(r.years_in_business ?? []).map((b) => [b.label, fx(b.factor)])} />
      </Section>

      <Section title="Tiers" note="The product of all factors is the composite. Its ceiling sets the tier.">
        <Table head={["Tier", "Composite up to"]} num={[1]}
          rows={[...tiers.map((t) => [t.tier, fx(t.max_composite)]), ...(last ? [["D", `above ${fx(last.max_composite)}, referred`]] : [])]} />
      </Section>

      <Section title="Referral threshold and minimum" note="Where the engine stops and an underwriter decides.">
        <Table head={["Rule", "Value"]} num={[]} rows={[
          ["Losses in 5 years that force a referral", `${r.max_loss_count_before_referral} or more`],
          ["Minimum premium", moneyWhole(r.minimum_premium)],
        ]} />
      </Section>

      <Section title="Credits" note="Multipliers below 1.000 that reduce the premium.">
        <Table head={["Credit", "Factor"]} num={[1]} rows={[
          ["Monitored alarm", fx(r.alarm_monitored_credit)],
          ...Object.entries(r.classes ?? {}).filter(([, c]) => c.fire_suppression_credit < 1).map(([k, c]) => [`Fire suppression, ${(c.label ?? words(k)).toLowerCase()}`, fx(c.fire_suppression_credit)]),
        ]} />
      </Section>
    </div>
  );
}

function Section({ title, note, children }) {
  return (
    <section className="panel flush rule-section">
      <div className="panel-head pad stack"><h2>{title}</h2><p className="muted">{note}</p></div>
      {children}
    </section>
  );
}

function Table({ head, rows, num }) {
  return (
    <div className="table-wrap">
      <table className={`table${head.length > 2 ? " cards one" : ""}`}>
        <thead><tr>{head.map((h, i) => <th key={h} className={num.includes(i) ? "num" : ""}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>{row.map((c, j) => <td key={j} className={num.includes(j) ? "num" : ""} data-label={head[j]}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
