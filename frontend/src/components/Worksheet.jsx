import { exposureWord, money, rateText, subjectLabel, words } from "../lib/format.js";
import { RuleSeal, useRules } from "../lib/ui.jsx";

const BASE_RE = /^Base premium \$[\d,.]+:\s*(.*)$/;
const round2 = (n) => Math.round(n * 100) / 100;

// "946 members × $38.00", "$2,400,000 revenue × 0.0045": the base premium's exposure x rate.
function baseText(result, rules, reasonLine) {
  const { exposure, base_premium: base, business_class: cls } = result;
  if (exposure > 0 && base != null) {
    const word = exposureWord(rules?.classes?.[cls]?.exposure_label ?? "");
    const isMoney = /revenue/i.test(word);
    const amount = isMoney ? money(exposure).replace(/\.00$/, "") : Number(exposure).toLocaleString("en-US");
    return `${amount}${word ? ` ${word}` : ""} × ${rateText(base / exposure)}`;
  }
  if (reasonLine) {
    return reasonLine
      .replace(/ x rate /, " × ")
      .replace(/^([\d,.]+) annual revenue/i, "$$$1 revenue")
      .replace(/\((\w+)\)/g, (_, u) => u.toUpperCase())
      .replace(/^([\d,.]+) capacity /i, "$1 ");
  }
  return null;
}

// The vertical build-up an underwriter expects: base premium, each factor with a running total,
// then the premium the server stored. Running totals are for display only; the final row is
// always the server's number.
export default function Worksheet({ result }) {
  const rules = useRules();
  const { factors = [], reasons = [], base_premium: base, premium, tier, rule_version: version } = result;
  const baseLine = reasons.map((r) => r.match(BASE_RE)).find(Boolean);
  const notes = reasons.filter((r) => !BASE_RE.test(r));
  const quoted = result.decision === "quote" && premium != null;
  const basis = baseText(result, rules, baseLine?.[1]) ?? "Exposure and class rate";

  const setByUnderwriter = result.premium_source === "underwriter" || result.resolution?.premium != null;
  const decider = result.resolution?.decided_by ? subjectLabel(result.resolution.decided_by) : null;

  if (base == null || factors.length === 0) {
    // Refer or decline before pricing: there is no build-up, so say why.
    return (
      <div className="worksheet-plain">
        <h3 className="sub">Why</h3>
        <ul className="reasons">{notes.map((r, i) => <li key={i}>{r}</li>)}</ul>
        {setByUnderwriter && (
          <ol className="worksheet" aria-label="Underwriter premium">
            <li className="ws-result">
              <span className="ws-step">Premium set by an underwriter</span>
              <span className="fname">{decider ? `Decided by ${decider}` : "Decided by an underwriter"}</span>
              <span className="num ws-total">{money(result.resolution?.premium ?? premium)}</span>
              {result.resolution?.reason && <span className="freason">{result.resolution.reason}</span>}
            </li>
          </ol>
        )}
        {base != null && (
          <p className="muted">
            Base premium {money(base)} ({basis})
            {result.composite != null && `. Engine indicated ${money(round2(base * result.composite))} at composite ${result.composite}`}.
          </p>
        )}
        <Meta version={version} />
      </div>
    );
  }

  const product = factors.reduce((p, f) => p * f.multiplier, 1);
  const composite = result.composite ?? Math.round(product * 10000) / 10000;
  // The server rounds the composite to 4 places before multiplying, so the last step does the same.
  const computed = round2(base * composite);
  let running = base;
  const steps = factors.map((f, i) => {
    running = i === factors.length - 1 ? computed : running * f.multiplier;
    return { ...f, total: running };
  });
  const overridden = quoted && Math.abs(premium - computed) > 0.005;
  const source = result.premium_source === "underwriter" || result.resolution?.premium != null ? "underwriter" : "minimum";

  return (
    <div className="worksheet-wrap">
      <ol className="worksheet" aria-label="Rating worksheet">
        <li>
          <span className="ws-step">Base premium</span>
          <span className="fname">{basis}</span>
          <span className="num">{money(base)}</span>
        </li>
        {steps.map((f) => (
          <li key={f.name}>
            <span className="ws-step"><span className="op">×</span> <span className={`mult ${f.multiplier < 1 ? "credit" : f.multiplier > 1 ? "charge" : ""}`}>{f.multiplier.toFixed(3)}</span></span>
            <span className="fname">{words(f.name)}</span>
            <span className="num">{money(f.total)}</span>
            <span className="freason">{f.reason}</span>
          </li>
        ))}
        {overridden && (
          <li className="ws-adjust">
            <span className="ws-step wide">{source === "underwriter" ? "Underwriter premium" : "Minimum premium applies"}</span>
            <span className="freason">
              {source === "underwriter"
                ? `Replaces the engine premium of ${money(computed)}`
                : `The factor total of ${money(computed)} is below the minimum premium`}
            </span>
          </li>
        )}
        <li className="ws-result">
          <span className="ws-step">{quoted ? "= Annual premium" : "Indicated"}</span>
          <span className="fname">Tier <b>{tier}</b></span>
          <span className="num ws-total">{money(quoted ? premium : computed)}</span>
          <span className="freason">{quoted ? `Composite factor ${composite}` : "Referred to an underwriter, not quoted"}</span>
        </li>
      </ol>
      {notes.length > 0 && <ul className="reasons">{notes.map((r, i) => <li key={i}>{r}</li>)}</ul>}
      <Meta version={version} />
    </div>
  );
}

function Meta({ version }) {
  return version ? (
    <p className="meta"><RuleSeal version={version} /> <span className="muted small">Rule version {version}. Rerun with this version to reproduce the number.</span></p>
  ) : null;
}
