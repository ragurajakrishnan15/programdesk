import { useState } from "react";
import { bindSubmission } from "../api.js";
import { today } from "../lib/format.js";
import { canDecide, useRole } from "../lib/ui.jsx";
import { useToast } from "../toast.jsx";

export const policyHref = (id) => `#/policies/${id}`;

export function PolicyLink({ policy }) {
  return <a href={policyHref(policy.id)}>{policy.policy_number}</a>;
}

// Bind a quoted submission into a policy. Only underwriters can; the server enforces it too.
export default function BindPanel({ submissionId, onBound }) {
  const role = useRole();
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [policy, setPolicy] = useState(null);
  const toast = useToast();

  if (policy) {
    return (
      <div className="bind done">
        <p><strong>Policy bound.</strong> Policy number <PolicyLink policy={policy} />, effective {policy.effective_date}.</p>
      </div>
    );
  }
  if (!canDecide(role)) {
    return <p className="bind muted">Binding needs the underwriter role. Ask an underwriter to bind this quote.</p>;
  }

  async function bind(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const p = await bindSubmission(submissionId, date);
      setPolicy(p);
      toast.success("Policy bound");
      onBound?.(p);
    } catch (err) {
      setError(err.message);
      toast.error(`Could not bind the policy. ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="bind" onSubmit={bind}>
      <label className="field inline">
        <span className="field-label">Effective date</span>
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <button className="btn primary" disabled={busy}>{busy ? "Binding..." : "Bind policy"}</button>
      {error && <p className="field-error" role="alert">{error}</p>}
    </form>
  );
}
