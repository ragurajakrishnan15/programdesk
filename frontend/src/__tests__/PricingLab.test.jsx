import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PricingLab from "../components/PricingLab.jsx";
import { WhatIf } from "../components/WhatIf.jsx";
import { getRulesDetail, previewRate } from "../api.js";
import { bridgeSteps, createPreviewClient, diffFactors, rankSensitivity, sensitivityVariants } from "../lib/preview.js";

vi.mock("../api.js", () => ({ previewRate: vi.fn(), getRulesDetail: vi.fn() }));

const RULES = {
  classes: { restaurant: { label: "Restaurant", exposure_label: "Annual revenue" } },
  footprint_states: ["NY", "NJ", "TX"],
  limit_factors: { 1000000: 1.0, 2000000: 1.35, 5000000: 1.8 },
  years_in_business: [{ min: 0, max: 1 }, { min: 2, max: 9 }, { min: 10, max: null }],
};

// A stand-in for the engine with hand-checkable numbers. Base is 10,000.00 and the factors are
//   limit 1M 1.00, 2M 1.35, 5M 1.80;  territory NY 1.15, others 1.00;  losses 1 + 0.1 each (3 or more: refer).
// composite = round(product, 4); premium = round(10,000 x composite, 2).
//   Submitted (1M, NY, 0 losses): 1.15 -> 11,500.00
//   Limit 2M:  1.15 x 1.35 = 1.5525 -> 15,525.00 (+4,025)
//   State TX:  1.00 -> 10,000.00 (-1,500)
//   Losses 1:  1.15 x 1.1 = 1.265 -> 12,650.00 (+1,150)
const LIMIT = { 1000000: 1.0, 2000000: 1.35, 5000000: 1.8 };
function engine(b) {
  if (b.loss_count_5y >= 3) {
    return { decision: "refer", premium: null, base_premium: null, composite: null, tier: null, factors: [], rule_version: "2026.12.1", exposure: b.exposure,
      reasons: [`${b.loss_count_5y} losses in 5 years meets the referral threshold of 3`] };
  }
  const factors = [
    { name: "limit", multiplier: LIMIT[b.limit], reason: `$${b.limit} limit` },
    { name: "territory", multiplier: b.state === "NY" ? 1.15 : 1.0, reason: `${b.state} territory` },
    { name: "loss_history", multiplier: Math.round((1 + 0.1 * b.loss_count_5y) * 100) / 100, reason: `${b.loss_count_5y} losses in 5 years` },
  ];
  const composite = Math.round(factors.reduce((p, f) => p * f.multiplier, 1) * 10000) / 10000;
  return { decision: "quote", premium: Math.round(10000 * composite * 100) / 100, base_premium: 10000, composite, tier: "B", factors, rule_version: "2026.12.1", exposure: b.exposure, reasons: [] };
}

const submission = {
  id: "s1", business_name: "Lab Diner", business_class: "restaurant", state: "NY", rule_version: "2026.12.1", decision: "quote",
  input: { state: "NY", business_class: "restaurant", exposure: 2000000, limit: 1000000, loss_count_5y: 0, years_in_business: 5, fire_suppression: false, alarm_monitored: false },
};

beforeEach(() => {
  vi.clearAllMocks();
  getRulesDetail.mockResolvedValue({ rules: RULES });
  previewRate.mockImplementation((b) => Promise.resolve(engine(b)));
});

const limitSelect = () => screen.getByLabelText("Limit");

describe("Pricing lab", () => {
  it("says nothing is saved and starts at the submitted premium", async () => {
    render(<PricingLab submission={submission} onClose={() => {}} />);
    expect(screen.getByText(/Exploring. Nothing is saved/)).toBeInTheDocument();
    expect((await screen.findAllByText("$11,500.00")).length).toBeGreaterThan(0);
    expect(previewRate.mock.calls[0][0].rule_version).toBe("2026.12.1");
  });

  it("shows the old multiplier struck through with a signed dollar delta", async () => {
    render(<PricingLab submission={submission} onClose={() => {}} />);
    await screen.findAllByText("$11,500.00");
    fireEvent.change(limitSelect(), { target: { value: "2000000" } });
    const sheet = await screen.findByRole("list", { name: "What-if rating worksheet" });
    await waitFor(() => expect(within(sheet).getByText("$15,525.00", { selector: ".ws-total" })).toBeInTheDocument());
    const old = sheet.querySelector("del");
    expect(old).toHaveTextContent("1.000");
    expect(within(sheet).getByText("1.350")).toBeInTheDocument();
    // the limit step went from 11,500 x 1.00 (+0) to 11,500 / 1.15 x 1.35 ... worked in the engine note: +4,025 in total
    expect(within(sheet).getAllByText(/^\+\$/).length).toBeGreaterThan(0);
    expect(sheet.querySelectorAll("del")).toHaveLength(1);
  });

  it("draws one bridge bar per factor and a table fallback", async () => {
    render(<PricingLab submission={submission} onClose={() => {}} />);
    const bars = await screen.findAllByTestId("bridge-bar");
    expect(bars).toHaveLength(3);
    const table = screen.getByRole("table", { name: /Premium bridge/ });
    expect(within(table).getAllByRole("row")).toHaveLength(1 + 1 + 3 + 1);
  });

  it("flips to Refer with the reason when losses reach the threshold", async () => {
    render(<PricingLab submission={submission} onClose={() => {}} />);
    await screen.findAllByText("$11,500.00");
    fireEvent.change(screen.getByLabelText("Losses, last 5 years"), { target: { value: "3" } });
    expect(await screen.findByText(/meets the referral threshold of 3/)).toBeInTheDocument();
    expect(screen.queryAllByTestId("bridge-bar")).toHaveLength(0);
    expect(screen.getAllByText("Refer").length).toBeGreaterThan(0);
  });

  it("ranks what moves the price most and applies a choice on click", async () => {
    render(<PricingLab submission={submission} onClose={() => {}} />);
    const rows = await screen.findAllByRole("button", { name: /Limit \$1M to \$2M/ }, { timeout: 12000 });
    expect(rows[0]).toHaveTextContent("+$4,025");
    const list = screen.getByRole("region", { name: "What moves this price most" });
    const amounts = within(list).getAllByRole("button").map((b) => Math.abs(Number(b.lastChild.textContent.replace(/[^0-9.-]/g, ""))));
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
    expect(within(list).getAllByRole("button")[0]).toHaveTextContent("Limit $1M to $2M");
    expect(previewRate.mock.calls.length).toBeLessThanOrEqual(14);
    expect(previewRate.mock.calls[0][1]).toBeInstanceOf(AbortSignal);
    fireEvent.click(rows[0]);
    await waitFor(() => expect(limitSelect()).toHaveValue("2000000"));
    // Real timers: a 250ms debounce, a 600ms stillness wait, then the ranked requests. CI runners
    // are slower than a laptop (this took just over 4s there), so allow generous headroom.
  }, 20000);

  it("resets to the submitted inputs", async () => {
    render(<PricingLab submission={submission} onClose={() => {}} />);
    await screen.findAllByText("$11,500.00");
    fireEvent.change(limitSelect(), { target: { value: "5000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset to submitted inputs" }));
    expect(limitSelect()).toHaveValue("1000000");
  });

  it("is offered only for a submission that carries its rating input", () => {
    const { rerender } = render(<WhatIf submission={{ ...submission, input: undefined }} />);
    expect(screen.queryByRole("button", { name: "What if" })).toBeNull();
    rerender(<WhatIf submission={submission} />);
    expect(screen.getByRole("button", { name: "What if" })).toBeInTheDocument();
  });
});

describe("preview helpers", () => {
  it("builds a bridge whose last step lands on the premium", () => {
    const b = bridgeSteps(engine({ limit: 2000000, state: "NY", loss_count_5y: 0, exposure: 1 }));
    expect(b.steps).toHaveLength(3);
    expect(b.steps.reduce((s, x) => s + x.effect, b.base)).toBeCloseTo(15525, 2);
  });

  it("diffs factors by name", () => {
    const rows = diffFactors(engine({ limit: 1000000, state: "NY", loss_count_5y: 0 }), engine({ limit: 2000000, state: "NY", loss_count_5y: 0 }));
    expect(rows.find((r) => r.name === "limit")).toMatchObject({ changed: true, oldMultiplier: 1, multiplier: 1.35, delta: 3500 });
    expect(rows.find((r) => r.name === "territory").changed).toBe(false);
  });

  it("keeps the variants to 12 and ranks by absolute change", () => {
    const input = { limit: 2000000, loss_count_5y: 1, years_in_business: 5, fire_suppression: true, alarm_monitored: false, state: "NY" };
    expect(sensitivityVariants(input, RULES).length).toBeLessThanOrEqual(12);
    const cur = { decision: "quote", premium: 100 };
    const out = rankSensitivity(cur, [
      { variant: { key: "a", label: "A" }, result: { decision: "quote", premium: 110 } },
      { variant: { key: "b", label: "B" }, result: { decision: "quote", premium: 60 } },
      { variant: { key: "c", label: "C" }, result: { decision: "quote", premium: 100 } },
    ]);
    expect(out.map((o) => o.key)).toEqual(["b", "a"]);
  });
});

describe("preview client", () => {
  const body = (n) => ({ n });

  it("caches by input JSON", async () => {
    const fetcher = vi.fn(async (b) => ({ got: b.n }));
    const c = createPreviewClient(fetcher);
    await c.rate(body(1));
    await c.rate(body(1));
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("runs at most 4 background requests at a time", async () => {
    let live = 0;
    let peak = 0;
    const fetcher = (b) => new Promise((res) => {
      live += 1; peak = Math.max(peak, live);
      setTimeout(() => { live -= 1; res({ got: b.n }); }, 10);
    });
    const c = createPreviewClient(fetcher, { background: 4 });
    await Promise.all(Array.from({ length: 12 }, (_, i) => c.rate(body(i), undefined, { background: true })));
    expect(peak).toBe(4);
  });

  it("aborts a stale request and rejects with AbortError", async () => {
    let seen;
    const fetcher = (b, signal) => new Promise((res, rej) => { seen = signal; signal.addEventListener("abort", () => rej(new Error("x"))); });
    const c = createPreviewClient(fetcher);
    const ctrl = new AbortController();
    const p = c.rate(body(1), ctrl.signal);
    ctrl.abort();
    await expect(p).rejects.toMatchObject({ name: "AbortError" });
    expect(seen.aborted).toBe(true);
  });

  // Regression: React StrictMode runs an effect, cancels it, and runs it again at once with the
  // same input. The second request must start afresh, not join the cancelled one and never settle.
  it("re-requesting the same input right after a cancel gets a real result", async () => {
    const fetcher = vi.fn((b, signal) => new Promise((res, rej) => {
      signal.addEventListener("abort", () => rej(Object.assign(new Error("x"), { name: "AbortError" })));
      setTimeout(() => res({ got: b.n }), 5);
    }));
    const c = createPreviewClient(fetcher);
    const first = new AbortController();
    const p1 = c.rate(body(7), first.signal);
    first.abort();
    const p2 = c.rate(body(7), new AbortController().signal); // same tick, as StrictMode does
    await expect(p1).rejects.toMatchObject({ name: "AbortError" });
    await expect(p2).resolves.toEqual({ got: 7 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
