import { DEMO_KEYS, isToken, tokenClaims } from "../api.js";

const ROLE_OF_KEY = Object.fromEntries(Object.entries(DEMO_KEYS).map(([role, key]) => [key, role]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Who the stored credential says you are. Display only: the server enforces roles.
export function identityOf(value) {
  const v = (value ?? "").trim();
  if (!v) return { role: null, scope: null, label: "Not signed in" };
  if (isToken(v)) {
    const c = tokenClaims(v);
    if (!c) return { role: null, scope: null, label: "Signed in with a token" };
    const all = c.broker_id === "*";
    const scope = all ? "all brokers" : c.broker_id ? `broker ${c.broker_id}` : "no broker";
    return { role: c.role ?? null, scope, label: `${c.role ? cap(c.role) : "No role"}, ${scope}` };
  }
  const role = ROLE_OF_KEY[v];
  if (role) return { role, scope: "all brokers", label: `${cap(role)}, all brokers` };
  return { role: null, scope: null, label: "Custom key" };
}
