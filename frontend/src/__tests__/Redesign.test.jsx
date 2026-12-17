import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import QuoteCard from "../components/QuoteCard.jsx";
import Desk from "../components/Desk.jsx";
import { getDesk, getPortfolio } from "../api.js";

vi.mock("../api.js", () => ({ getDesk: vi.fn(), getPortfolio: vi.fn() }));

// The redesign must keep the explainability on screen: the slip states the risk it priced,
// every worksheet carries the rule version seal, and the decision feed names the action and version.
describe("Redesign keeps the record visible", () => {
  const submission = {
    id: "abc123",
    business_name: "Harbor Street Diner",
    business_class: "restaurant",
    state: "NJ",
    decision: "quote",
    tier: "B",
    rule_version: "2026.12.1",
    exposure: 2400000,
    base_premium: 10800,
    composite: 1.35,
    premium: 14580,
    reasons: [],
    factors: [{ name: "limit", multiplier: 1.35, reason: "$2,000,000 limit" }],
    input: { limit: 2000000, loss_count_5y: 0, years_in_business: 12, fire_suppression: true, alarm_monitored: false },
  };

  it("shows the risk facts, every factor with its reason, and the rule seal on the slip", () => {
    render(<QuoteCard result={submission} />);
    expect(screen.getByRole("heading", { name: "Harbor Street Diner" })).toBeInTheDocument();
    expect(screen.getByText("Restaurant · NJ · $2,000,000 limit · 0 losses in 5 years · 12 years in business · fire suppression")).toBeInTheDocument();
    expect(screen.getByText("$2,000,000 limit", { selector: ".freason" })).toBeInTheDocument();
    expect(screen.getByText("rule 2026.12.1", { exact: false, selector: ".seal" })).toBeInTheDocument();
    expect(screen.getByText(/Rerun with this version to reproduce the number/)).toBeInTheDocument();
  });

  it("marks a credit multiplier with a class as well as the number below 1", () => {
    render(<QuoteCard result={{ ...submission, factors: [{ name: "alarm", multiplier: 0.96, reason: "Monitored alarm credit" }], composite: 0.96, premium: 10368 }} />);
    expect(screen.getByText("0.960")).toHaveClass("mult", "credit");
  });

  it("labels each decision in the desk feed with its action and rule version", async () => {
    getDesk.mockResolvedValue({
      open_referrals: 0, quotes_to_bind: 0, policies_in_force: 0, premium_in_force: 0, p1_claims: 0,
      recent: [{ created_at: new Date().toISOString(), entity_type: "submission", entity_id: "9", action: "referral_approved", rule_version: "2026.12.1", summary: "Referral approved for Granite Fitness at $76,700.00" }],
    });
    getPortfolio.mockResolvedValue({ quote_rate: 0.5 });
    render(<Desk />);
    expect(await screen.findByText("Referral approved", { selector: ".feed-kind" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Referral approved for Granite Fitness at $76,700.00" })).toHaveAttribute("href", "#/submissions/9");
    expect(screen.getByText("rule 2026.12.1", { exact: false, selector: ".seal" })).toBeInTheDocument();
  });
});
