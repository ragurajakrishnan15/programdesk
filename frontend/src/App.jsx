import { useState } from "react";
import { getApiKey, isToken, setApiKey, tokenClaims } from "./api.js";
import Underwriting from "./components/Underwriting.jsx";
import Submissions from "./components/Submissions.jsx";
import Referrals from "./components/Referrals.jsx";
import Claims from "./components/Claims.jsx";
import Portfolio from "./components/Portfolio.jsx";

const TABS = [
  { id: "underwriting", label: "Underwriting", View: Underwriting },
  { id: "submissions", label: "Submissions", View: Submissions },
  { id: "referrals", label: "Referrals", View: Referrals },
  { id: "claims", label: "Claims triage", View: Claims },
  { id: "portfolio", label: "Portfolio", View: Portfolio },
];

const ROLE_HINT = {
  "dev-underwriter-key": "underwriter",
  "dev-adjuster-key": "adjuster",
  "dev-auditor-key": "auditor",
};

function whoAmI(value) {
  const v = value.trim();
  if (!v) return "not signed in";
  if (isToken(v)) {
    const c = tokenClaims(v);
    if (!c) return "token";
    const scope = c.broker_id === "*" ? "all brokers" : c.broker_id ?? "no broker";
    return `${c.role ?? "no role"} · ${scope}`;
  }
  return ROLE_HINT[v] ? `${ROLE_HINT[v]} · demo key` : "custom key";
}

export default function App() {
  const [tab, setTab] = useState("underwriting");
  const [key, setKey] = useState(getApiKey());
  const View = TABS.find((t) => t.id === tab).View;

  const save = (value) => {
    setApiKey(value);
    setKey(value.trim());
  };

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1>ProgramDesk</h1>
          <p className="muted">Program underwriting and claims triage, with an audit trail on every decision</p>
        </div>
        <div className="signin">
          <input
            placeholder="Demo key or access token"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            onBlur={(e) => save(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save(e.target.value)}
          />
          <span className="muted small">{whoAmI(key)}</span>
        </div>
        <nav>
          {TABS.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? "tab active" : "tab"}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <View />
      </main>
    </div>
  );
}
