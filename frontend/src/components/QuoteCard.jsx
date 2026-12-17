import { Chip } from "../lib/ui.jsx";
import { DECISION_LABEL, DECISION_TONE, moneyWhole, sentence } from "../lib/format.js";
import Worksheet from "./Worksheet.jsx";

// The risk as an underwriter reads it on a slip: class, state, limit, loss history, tenure, protections.
function facts(result) {
  const i = result.input ?? {};
  const cls = result.business_class ?? i.business_class;
  return [
    cls && sentence(cls),
    result.state ?? i.state,
    i.limit != null && `${moneyWhole(i.limit)} limit`,
    i.loss_count_5y != null && `${i.loss_count_5y} ${i.loss_count_5y === 1 ? "loss" : "losses"} in 5 years`,
    i.years_in_business != null && `${i.years_in_business} years in business`,
    i.fire_suppression && "fire suppression",
    i.alarm_monitored && "monitored alarm",
  ].filter(Boolean);
}

// A submission as the worksheet panel: name, decision, build-up. Actions come in as children.
export default function QuoteCard({ result, actions, children }) {
  const f = facts(result);
  return (
    <section className="panel slip">
      <div className="slip-head">
        <div className="slip-title">
          <h2>{result.business_name}</h2>
          {f.length > 0 && <p className="slip-facts">{f.join(" · ")}</p>}
          <p className="muted small">Submission <span className="mono">{result.id}</span></p>
        </div>
        <div className="slip-actions">
          <Chip tone={DECISION_TONE[result.decision]}>{DECISION_LABEL[result.decision]}</Chip>
          {actions}
        </div>
      </div>
      <Worksheet result={result} />
      {children}
    </section>
  );
}
