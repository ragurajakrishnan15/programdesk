import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Desk from "../components/Desk.jsx";
import { getDesk, getPortfolio } from "../api.js";

vi.mock("../api.js", () => ({ getDesk: vi.fn(), getPortfolio: vi.fn() }));

describe("Desk", () => {
  beforeEach(() => {
    getDesk.mockResolvedValue({
      open_referrals: 34,
      quotes_to_bind: 12,
      policies_in_force: 41,
      premium_in_force: 10600000,
      p1_claims: 1,
      recent: [{ created_at: new Date().toISOString(), entity_type: "policy", entity_id: "7", action: "policy_bound", rule_version: "2026.12.1", summary: "Policy bound for Harbor Diner" }],
    });
    getPortfolio.mockResolvedValue({ quote_rate: 0.64 });
  });

  it("shows the queues, the book and the latest decisions", async () => {
    render(<Desk />);
    expect(await screen.findByText("34")).toBeInTheDocument();
    expect(screen.getByText("referrals to decide").closest("a")).toHaveAttribute("href", "#/referrals");
    expect(screen.getByText("quotes ready to bind")).toBeInTheDocument();
    expect(screen.getByText("P1 claim")).toBeInTheDocument(); // singular for one
    expect(await screen.findByText("$10,600,000")).toBeInTheDocument();
    expect(await screen.findByText("41")).toBeInTheDocument();
    expect(await screen.findByText("64%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Policy bound for Harbor Diner" })).toHaveAttribute("href", "#/policies/7");
    expect(screen.getByText("just now")).toBeInTheDocument();
  });

  it("still shows the queues when the portfolio is not allowed for this role", async () => {
    getPortfolio.mockRejectedValue(new Error("The adjuster role cannot portfolio:read"));
    render(<Desk />);
    expect(await screen.findByText("34")).toBeInTheDocument();
    expect(screen.getByText("n/a")).toBeInTheDocument();
  });
});
