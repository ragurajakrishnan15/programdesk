const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const KEY_STORAGE = "programdesk.apiKey";

export const getApiKey = () => localStorage.getItem(KEY_STORAGE) ?? "";
export const setApiKey = (key) => localStorage.setItem(KEY_STORAGE, key.trim());

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": getApiKey(),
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
  return res.json();
}

const post = (path, body) => request(path, { method: "POST", body: JSON.stringify(body) });

export const getRules = () => request("/api/rules");
export const createSubmission = (body) => post("/api/submissions", body);
export const listSubmissions = () => request("/api/submissions");
export const getAuditTrail = (id) => request(`/api/audit/${id}`);
export const createClaim = (body) => post("/api/claims", body);
export const listClaims = () => request("/api/claims");
export const getPortfolio = () => request("/api/portfolio");
