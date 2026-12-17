const USD = { style: "currency", currency: "USD" };

export const money = (n) => (n == null ? "n/a" : Number(n).toLocaleString("en-US", USD));
export const moneyWhole = (n) =>
  n == null ? "n/a" : Number(n).toLocaleString("en-US", { ...USD, maximumFractionDigits: 0 });
// minimumFractionDigits 0 is explicit: older ICU builds (Node 20, older browsers) otherwise keep
// the currency's two-digit minimum and print "$1.0M" where newer ones print "$1M".
export const compactMoney = (n) =>
  Number(n).toLocaleString("en-US", { ...USD, notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 });

export const words = (s) => String(s ?? "").replace(/_/g, " ");
export const sentence = (s) => {
  const w = words(s);
  return w.charAt(0).toUpperCase() + w.slice(1);
};

export const today = () => new Date().toISOString().slice(0, 10);

// Dates arrive as "YYYY-MM-DD" or ISO timestamps. Date-only values are shown without a timezone shift.
export function fmtDate(value) {
  if (!value) return "n/a";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

export const fmtDateTime = (value) =>
  new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

export function relativeTime(value, now = Date.now()) {
  const secs = Math.round((now - new Date(value).getTime()) / 1000);
  if (!Number.isFinite(secs)) return "";
  if (secs < 45) return "just now";
  const units = [["minute", 60], ["hour", 3600], ["day", 86400]];
  let out = "1 minute";
  for (const [name, size] of units) {
    if (secs >= size) {
      const n = Math.floor(secs / size);
      out = `${n} ${name}${n === 1 ? "" : "s"}`;
    }
  }
  if (secs >= 86400 * 30) return fmtDate(value);
  return `${out} ago`;
}

export const DECISION_TONE = { quote: "good", refer: "warn", decline: "bad" };
export const DECISION_LABEL = { quote: "Quote", refer: "Refer", decline: "Decline" };
export const POLICY_TONE = { in_force: "good", pending: "warn", expired: "neutral" };
export const POLICY_LABEL = { in_force: "In force", pending: "Pending", expired: "Expired" };
export const PRIORITY_TONE = { P1: "bad", P2: "warn", P3: "neutral" };

export const ROUTE_LABEL = {
  complex_claims: "Complex claims",
  siu_review: "SIU review",
  coverage_review: "Coverage review",
  standard_adjuster: "Standard adjuster",
};

export const LOSS_LABEL = {
  property_fire: "Property fire",
  business_interruption: "Business interruption",
  liability_slip_fall: "Liability, slip and fall",
  equipment_breakdown: "Equipment breakdown",
};
export const FLAG_LABEL = {
  suspicious_language: "Suspicious language",
  late_report: "Late report",
  exceeds_limit: "Over policy limit",
};
export const flagLabel = (f) => FLAG_LABEL[f] ?? sentence(f);

// Audit actions in plain words.
const ACTION_LABEL = {
  rated: "Rated",
  referral_approved: "Referral approved",
  referral_declined: "Referral declined",
  bound: "Bound",
  triaged: "Triaged",
};
export const actionLabel = (a) => ACTION_LABEL[a] ?? sentence(a);

// "api-key:underwriter" is a demo key; anything else is an OIDC subject and shown as is.
export function subjectLabel(subject) {
  const m = /^api-key:(\w+)$/.exec(subject ?? "");
  return m ? `${m[1].charAt(0).toUpperCase()}${m[1].slice(1)} (demo key)` : subject ?? "n/a";
}

// A short label for the referral queue, derived from the engine's reason text.
export function referralLabel(reasons = []) {
  const text = reasons[0] ?? "";
  const losses = /^(\d+) losses? in 5 years meets the referral threshold of (\d+)/.exec(text);
  if (losses) return `${losses[1]} losses (limit ${losses[2]})`;
  const tier = /Composite factor ([\d.]+) is above the (\w)-tier ceiling/.exec(text);
  if (tier) return `Tier D (${Number(tier[1]).toFixed(2)})`;
  return text.length > 40 ? `${text.slice(0, 37)}...` : text || "Referred";
}

// "Annual revenue" -> "revenue", "Capacity (MW)" -> "MW", "Members" -> "members".
export function exposureWord(label = "") {
  const paren = /\(([^)]+)\)/.exec(label);
  return paren ? paren[1] : label.replace(/^annual /i, "").toLowerCase();
}

export function rateText(rate) {
  if (rate >= 1) return money(rate);
  return String(Number(rate.toPrecision(6)));
}

// Short class names for list columns only; the full label stays in details.
export const CLASS_SHORT = { restaurant: "Restaurant", fitness_center: "Fitness", power_generation: "Power gen." };
export const classShort = (c) => CLASS_SHORT[c] ?? words(c);

// Numeric short date for dense lists, e.g. 11/24/26.
export function fmtShortDate(value) {
  if (!value) return "n/a";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return d.toLocaleDateString("en-US", { month: "numeric", day: "numeric", year: "2-digit" });
}
