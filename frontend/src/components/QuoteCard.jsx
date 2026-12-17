import { Chip } from "../lib/ui.jsx";
import { DECISION_LABEL, DECISION_TONE } from "../lib/format.js";
import Worksheet from "./Worksheet.jsx";

// A submission as the worksheet panel: name, decision, build-up. Actions come in as children.
export default function QuoteCard({ result, actions, children }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>{result.business_name}</h2>
          <p className="muted small">Submission {result.id}</p>
        </div>
        <div className="row gap">
          {actions}
          <Chip tone={DECISION_TONE[result.decision]}>{DECISION_LABEL[result.decision]}</Chip>
        </div>
      </div>
      <Worksheet result={result} />
      {children}
    </section>
  );
}
