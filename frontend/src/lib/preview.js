import { compactMoney } from "./format.js";

const round2 = (n) => Math.round(n * 100) / 100;

export const signedMoney = (n, digits = 2) => {
  const abs = Math.abs(n).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (round2(n) === 0) return abs;
  return `${n > 0 ? "+" : "-"}${abs}`;
};

// The stored rating input of a rated submission, as the lab's editable form.
export function inputOf(sub) {
  const i = sub.input ?? {};
  return {
    business_name: sub.business_name,
    state: i.state ?? sub.state,
    business_class: i.business_class ?? sub.business_class,
    exposure: i.exposure ?? sub.exposure ?? "",
    limit: i.limit ?? 1000000,
    loss_count_5y: i.loss_count_5y ?? 0,
    years_in_business: i.years_in_business ?? 5,
    fire_suppression: Boolean(i.fire_suppression),
    alarm_monitored: Boolean(i.alarm_monitored),
  };
}

// The request body for the preview endpoint, or null while the form is not a rateable risk.
export function previewBody(input, ruleVersion) {
  const exposure = Number(input.exposure);
  if (!(exposure > 0) || String(input.business_name ?? "").length < 2) return null;
  const body = {
    ...input,
    exposure,
    limit: Number(input.limit),
    loss_count_5y: Math.min(20, Math.max(0, Math.trunc(Number(input.loss_count_5y) || 0))),
    years_in_business: Math.min(150, Math.max(0, Math.trunc(Number(input.years_in_business) || 0))),
  };
  if (ruleVersion) body.rule_version = ruleVersion;
  return body;
}

// The build-up from base to final: one step per factor with its dollar effect, plus a closing
// adjustment when the stored premium differs from the factor product (minimum premium).
// Running totals mirror the Worksheet: the last factor lands on round(base x composite).
export function bridgeSteps(result) {
  const base = result?.base_premium;
  const factors = result?.factors ?? [];
  if (base == null || factors.length === 0 || result.premium == null) return null;
  const composite = result.composite ?? factors.reduce((p, f) => p * f.multiplier, 1);
  let running = base;
  const steps = factors.map((f, i) => {
    const before = running;
    running = i === factors.length - 1 ? round2(base * composite) : running * f.multiplier;
    return { name: f.name, multiplier: f.multiplier, reason: f.reason, before, after: running, effect: round2(running - before) };
  });
  const last = steps[steps.length - 1].after;
  if (Math.abs(result.premium - last) > 0.005) {
    steps.push({ name: "minimum_premium", multiplier: null, reason: "Minimum premium applies", before: last, after: result.premium, effect: round2(result.premium - last), adjust: true });
  }
  return { base, steps, final: result.premium };
}

// Factor rows for the lab's worksheet, each compared with the submitted (baseline) rating.
export function diffFactors(baseline, current) {
  const was = new Map((baseline?.factors ?? []).map((f) => [f.name, f]));
  const now = new Map((current?.factors ?? []).map((f) => [f.name, f]));
  const effectsBefore = new Map((bridgeSteps(baseline)?.steps ?? []).map((s) => [s.name, s.effect]));
  const effectsNow = new Map((bridgeSteps(current)?.steps ?? []).map((s) => [s.name, s.effect]));
  const names = [...now.keys(), ...[...was.keys()].filter((n) => !now.has(n))];
  return names.map((name) => {
    const f = now.get(name);
    const old = was.get(name);
    const mult = f?.multiplier ?? null;
    const oldMult = old ? old.multiplier : null;
    const changed = baseline != null && mult !== oldMult;
    const delta = changed ? round2((effectsNow.get(name) ?? 0) - (effectsBefore.get(name) ?? 0)) : 0;
    return { name, reason: f?.reason ?? old?.reason, multiplier: mult, oldMultiplier: changed ? oldMult : null, changed, removed: !f, delta };
  });
}

const LIMIT = (n) => compactMoney(n);

// The neighbouring inputs worth pricing: next and previous limit, losses +/-1, the next and
// previous tenure band, fire suppression and alarm toggled, and a few other footprint states.
// At most 12 variants, so at most 12 preview calls.
export function sensitivityVariants(input, rules) {
  if (!rules) return [];
  const out = [];
  const limits = (rules.limits ?? Object.keys(rules.limit_factors ?? {}).map(Number)).map(Number).sort((a, b) => a - b);
  const li = limits.indexOf(Number(input.limit));
  if (li >= 0) {
    if (li < limits.length - 1) out.push({ key: "limit+", label: `Limit ${LIMIT(limits[li])} to ${LIMIT(limits[li + 1])}`, patch: { limit: limits[li + 1] } });
    if (li > 0) out.push({ key: "limit-", label: `Limit ${LIMIT(limits[li])} to ${LIMIT(limits[li - 1])}`, patch: { limit: limits[li - 1] } });
  }
  const losses = Number(input.loss_count_5y) || 0;
  if (losses < 20) out.push({ key: "loss+", label: `Losses ${losses} to ${losses + 1}`, patch: { loss_count_5y: losses + 1 } });
  if (losses > 0) out.push({ key: "loss-", label: `Losses ${losses} to ${losses - 1}`, patch: { loss_count_5y: losses - 1 } });

  const bands = rules.years_in_business ?? [];
  const years = Number(input.years_in_business) || 0;
  const bi = bands.findIndex((b) => years >= b.min && (b.max == null || years <= b.max));
  if (bi >= 0) {
    if (bi < bands.length - 1) out.push({ key: "years+", label: `Years in business ${years} to ${bands[bi + 1].min}`, patch: { years_in_business: bands[bi + 1].min } });
    if (bi > 0) out.push({ key: "years-", label: `Years in business ${years} to ${bands[bi - 1].max}`, patch: { years_in_business: bands[bi - 1].max } });
  }
  out.push({
    key: "fire", label: `Fire suppression ${input.fire_suppression ? "removed" : "added"}`, patch: { fire_suppression: !input.fire_suppression },
  });
  out.push({
    key: "alarm", label: `Monitored alarm ${input.alarm_monitored ? "removed" : "added"}`, patch: { alarm_monitored: !input.alarm_monitored },
  });
  const states = (rules.footprint_states ?? rules.states ?? []).filter((s) => s !== String(input.state).toUpperCase());
  const room = Math.max(0, 12 - out.length);
  states.slice(0, room).forEach((s) => out.push({ key: `state-${s}`, label: `State ${String(input.state).toUpperCase()} to ${s}`, patch: { state: s } }));
  return out.slice(0, 12);
}

// Rank by absolute dollar change from the current premium and keep the top few.
// Variants that stop being a quote (refer or decline) carry no dollar change; they follow the priced ones.
export function rankSensitivity(current, results, top = 5) {
  const base = current?.premium;
  const priced = [];
  const unpriced = [];
  for (const { variant, result } of results) {
    if (!result) continue;
    if (result.premium != null && base != null) {
      const delta = round2(result.premium - base);
      if (delta !== 0) priced.push({ ...variant, delta, premium: result.premium });
    } else if (result.decision !== current?.decision) {
      unpriced.push({ ...variant, delta: null, decision: result.decision, premium: result.premium });
    }
  }
  priced.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return [...priced, ...unpriced].slice(0, top);
}

const abortError = () => Object.assign(new Error("Request cancelled"), { name: "AbortError" });
export const isAbort = (e) => e?.name === "AbortError";

// Preview calls with a cache by input JSON, shared in-flight requests, cancellation of stale ones
// through AbortSignal, and a cap on how many background (sensitivity) requests run at once.
// `fetcher(body, signal)` does the actual request.
export function createPreviewClient(fetcher, { background = 4 } = {}) {
  const results = new Map();
  const inflight = new Map();
  const queue = [];
  let active = 0;

  const next = () => { while (active < background && queue.length) queue.shift()(); };
  const slot = (signal) => new Promise((resolve, reject) => {
    const go = () => {
      if (signal?.aborted) { reject(abortError()); return; }
      active += 1;
      resolve(() => { active -= 1; next(); });
    };
    if (active < background) go(); else queue.push(go);
  });

  function start(key, body, signal) {
    let e = inflight.get(key);
    // Never join a request that is already cancelled: start a fresh one instead.
    if (!e || e.ctrl.signal.aborted) {
      const ctrl = new AbortController();
      const entry = { ctrl, users: 0 };
      entry.promise = fetcher(body, ctrl.signal)
        .then((r) => { results.set(key, r); return r; })
        .finally(() => { if (inflight.get(key) === entry) inflight.delete(key); });
      inflight.set(key, entry);
      e = entry;
    }
    e.users += 1;
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        e.users -= 1;
        // Last user gone: cancel it and forget it now, so an identical request made straight
        // after (React StrictMode re-running an effect, or an input changed and changed back)
        // starts afresh instead of joining a cancelled one.
        if (e.users <= 0) { e.ctrl.abort(); if (inflight.get(key) === e) inflight.delete(key); }
        reject(abortError());
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      e.promise.then(
        (r) => { signal?.removeEventListener("abort", onAbort); resolve(r); },
        (err) => { signal?.removeEventListener("abort", onAbort); reject(err); }
      );
    });
  }

  return {
    rate(body, signal, { background: bg = false } = {}) {
      if (!body) return Promise.resolve(null);
      const key = JSON.stringify(body);
      if (results.has(key)) return Promise.resolve(results.get(key));
      if (signal?.aborted) return Promise.reject(abortError());
      if (!bg) return start(key, body, signal);
      return slot(signal).then((release) => start(key, body, signal).finally(release));
    },
  };
}
