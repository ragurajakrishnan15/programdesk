const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const KEY_STORAGE = "programdesk.apiKey";

export const getApiKey = () => localStorage.getItem(KEY_STORAGE) ?? "";
export const setApiKey = (key) => localStorage.setItem(KEY_STORAGE, key.trim());

// The sign-in box takes either a demo API key or an OIDC access token (a JWT).
export const isToken = (value) => /^eyJ[\w-]*\.[\w-]+\.[\w-]*$/.test(value.trim());

// Read the claims of a token for display only. The server verifies the signature.
export function tokenClaims(value) {
  try {
    const part = value.trim().split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), "=")));
  } catch {
    return null;
  }
}

function authHeader() {
  const cred = getApiKey();
  if (!cred) return {};
  return isToken(cred) ? { Authorization: `Bearer ${cred}` } : { "x-api-key": cred };
}

async function send(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...authHeader(),
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const detail = Array.isArray(err.detail)
      ? err.detail.map((d) => `${d.loc.slice(-1)[0]}: ${d.msg}`).join("; ")
      : err.detail;
    throw new Error(detail || res.statusText);
  }
  return res;
}

const request = async (path, options) => (await send(path, options)).json();

const post = (path, body, signal) => request(path, { method: "POST", body: JSON.stringify(body), signal });

export const getRules = () => request("/api/rules");
export const createSubmission = (body) => post("/api/submissions", body);
export const listSubmissions = () => request("/api/submissions");
export const getAuditTrail = (id) => request(`/api/audit/${id}`);
export const createClaim = (body) => post("/api/claims", body);
export const listClaims = () => request("/api/claims");
export const getPortfolio = () => request("/api/portfolio");
export const getBacktest = (seed = 7) => request(`/api/backtest?seed=${seed}`);
export const listReferrals = (status = "open") => request(`/api/referrals?status=${status}`);
export const resolveReferral = (id, body) => post(`/api/submissions/${id}/resolution`, body);

// Added for the workstation views.
export const DEMO_KEYS = {
  underwriter: "dev-underwriter-key",
  adjuster: "dev-adjuster-key",
  auditor: "dev-auditor-key",
};

export const clearApiKey = () => localStorage.removeItem(KEY_STORAGE);

const query = (params) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") qs.set(k, v);
  });
  const s = qs.toString();
  return s ? `?${s}` : "";
};

export const getSubmission = (id) => request(`/api/submissions/${id}`);

// Returns {rows, total}; total comes from the X-Total-Count header (falls back to the row count).
export async function searchSubmissions(params = {}) {
  const res = await send(`/api/submissions${query(params)}`);
  const rows = await res.json();
  const total = Number(res.headers?.get?.("X-Total-Count"));
  return { rows, total: Number.isFinite(total) && total > 0 ? total : rows.length };
}

export const bindSubmission = (id, effectiveDate) =>
  post(`/api/submissions/${id}/bind`, effectiveDate ? { effective_date: effectiveDate } : {});
export const listPolicies = (params = {}) => request(`/api/policies${query(params)}`);
export const getPolicy = (id) => request(`/api/policies/${id}`);
export const getDesk = () => request("/api/desk");
export const getRulesDetail = (version) => request(`/api/rules/detail${query({ version })}`);
export const getSystem = () => request("/api/system");

// What-if rating: the same engine as a submission, but nothing is saved and no audit event is written.
export const previewRate = (body, signal) => post("/api/rate/preview", body, signal);
