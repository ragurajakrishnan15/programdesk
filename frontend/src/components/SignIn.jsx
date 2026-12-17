import { useState } from "react";
import { DEMO_KEYS } from "../api.js";
import { Mark } from "../lib/ui.jsx";
import { Icon } from "../lib/icons.jsx";

const ROLES = [
  ["underwriter", "Underwriter", "Rate, decide referrals, bind policies", "policies"],
  ["adjuster", "Adjuster", "Triage and review claims", "claims"],
  ["auditor", "Auditor", "Read-only access to decisions and audit trails", "rules"],
];

const RECORD = [
  ["Every premium", "traces to named factors with a reason"],
  ["Every decision", "stores the rule version that made it"],
  ["Every rule", "lives in a versioned file a reviewer can read"],
];

export default function SignIn({ onSignIn }) {
  const [token, setToken] = useState("");
  return (
    <main className="signin">
      <div className="signin-side">
        <a className="wordmark" href="#/"><Mark />ProgramDesk</a>
        <p className="signin-pitch">
          A working demo of a specialty insurance program: intake, explainable rating, referrals, binding and claims, with an audit trail on every decision.
        </p>
        <dl className="signin-record">
          {RECORD.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </div>
      <div className="signin-card">
        <h1>Sign in</h1>
        <p className="lede muted">Pick a demo identity. Each one sees what its role allows; the server enforces it.</p>

        <h2 className="signin-h">Continue as a demo identity</h2>
        <div className="role-list">
          {ROLES.map(([role, name, blurb, icon]) => (
            <button key={role} type="button" className="role-btn" onClick={() => onSignIn(DEMO_KEYS[role])}>
              <span className="role-icon"><Icon name={icon} size={18} /></span>
              <span className="role-text">
                <span className="role-name">{name}</span>
                <span className="muted">{blurb}</span>
              </span>
              <span className="role-go"><Icon name="arrow" /></span>
            </button>
          ))}
        </div>

        <form
          className="token-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (token.trim()) onSignIn(token.trim());
          }}
        >
          <label className="field">
            <span className="field-label">Or paste an OIDC access token</span>
            <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="eyJ..." autoComplete="off" spellCheck={false} />
            <span className="muted small">Run scripts/demo_token.py to mint one for a role and broker.</span>
          </label>
          <button className="btn" disabled={!token.trim()}>Sign in with token</button>
        </form>
      </div>
    </main>
  );
}
