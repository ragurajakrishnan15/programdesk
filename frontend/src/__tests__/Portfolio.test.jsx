import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Portfolio from "../components/Portfolio.jsx";
import { getBacktest, getPortfolio } from "../api.js";

vi.mock("../api.js", () => ({ getPortfolio: vi.fn(), getBacktest: vi.fn() }));

const portfolio = {
  written_premium: 10000,
  submissions: 4,
  quote_rate: 0.5,
  claims: 1,
  flagged_claims: 0,
  by_class: {},
  by_tier: { A: 2, B: 2 },
  claims_by_route: {},
};

const row = (segment, signal) => ({ segment, policies: 10, claims: 2, loss_ratio: 0.5, relativity: 1, signal });

const backtest = {
  label: "Synthetic losses, not real claims.",
  seed: 7,
  rule_versions: ["2026.12.1"],
  book: { loss_ratio: 0.5, policies: 40, claims: 8 },
  by_tier: [row("A", "above_book"), row("B", "below_book"), row("C", "in_line"), row("D", "low_credibility")],
  by_business_class: [],
  by_state: [],
};

describe("Portfolio back-test panel", () => {
  beforeEach(() => {
    getPortfolio.mockResolvedValue(portfolio);
  });

  it("labels the data as synthetic and renders each signal with its class", async () => {
    getBacktest.mockResolvedValue(backtest);
    render(<Portfolio />);

    expect(await screen.findByText(/Synthetic losses/)).toBeInTheDocument();
    expect(screen.getByText("above book")).toHaveClass("pill", "bad");
    expect(screen.getByText("below book")).toHaveClass("pill", "warn");
    expect(screen.getByText("in line")).toHaveClass("pill", "good");
    // Regression: low credibility once rendered white on white.
    expect(screen.getByText("low credibility")).toHaveClass("pill", "neutral");
  });

  it("shows the error message when the back-test fails", async () => {
    getBacktest.mockRejectedValue(new Error("Backtest unavailable"));
    render(<Portfolio />);

    expect(await screen.findByText("Backtest unavailable")).toBeInTheDocument();
  });
});
