import { useState } from "react";
import { DEMO_KEYS } from "../api.js";
import { Mark } from "../lib/ui.jsx";

const ROLES = [
  ["underwriter", "Underwriter", "Rate, decide referrals, bind policies"],
  ["adjuster", "Adjuster", "Triage and review claims"],
  ["auditor", "Auditor", "Read-only access to decisions and audit trails"],
];

export default function SignIn({ onSignIn }) {
  const [token, setToken] = useState("");
  return (
    <main className="signin">
      <div className="signin-card">
        <p className="wordmark"><Mark />ProgramDesk</p>
        <h1>Sign in</h1>
        <p className="lede">
          A working demo of a specialty insurance program: intake, explainable rating, referrals, binding and claims, with an audit trail on every decision.
        </p>

        <h2 className="signin-h">Continue as a demo identity</h2>
        <div className="role-list">
          {ROLES.map(([role, name, blurb]) => (
            <button key={role} type="button" className="role-btn" onClick={() => onSignIn(DEMO_KEYS[role])}>
              <span className="role-name">{name}</span>
              <span className="muted">{blurb}</span>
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
