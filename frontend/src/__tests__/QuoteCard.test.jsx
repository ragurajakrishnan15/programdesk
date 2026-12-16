import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import QuoteCard from "../components/QuoteCard.jsx";

const base = {
  id: 12,
  business_name: "Corner Cafe",
  rule_version: "2026.12.1",
  factors: [],
  reasons: [],
};

describe("QuoteCard", () => {
  it("shows premium, tier and each factor with reason and multiplier", () => {
    render(
      <QuoteCard
        result={{
          ...base,
          decision: "quote",
          premium: 4321.5,
          base_premium: 3000,
          tier: "B",
          risk_score: 42,
          factors: [
            { name: "years_in_business", reason: "Established 12 years", multiplier: 0.95 },
            { name: "prior_claims", reason: "Two claims in 5 years", multiplier: 1.2 },
          ],
          reasons: ["Within appetite"],
        }}
      />
    );
    expect(screen.getByText("$4,321.50")).toBeInTheDocument();
    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.getByText("years in business")).toBeInTheDocument();
    expect(screen.getByText("Established 12 years")).toBeInTheDocument();
    expect(screen.getByText("0.950")).toBeInTheDocument();
    expect(screen.getByText("prior claims")).toBeInTheDocument();
    expect(screen.getByText("1.200")).toBeInTheDocument();
    expect(screen.getByText("Within appetite")).toBeInTheDocument();
  });

  it("shows decline reasons and no premium", () => {
    render(
      <QuoteCard
        result={{ ...base, decision: "decline", reasons: ["State is outside footprint", "Class not in appetite"] }}
      />
    );
    expect(screen.getByText("Decline")).toBeInTheDocument();
    expect(screen.getByText("State is outside footprint")).toBeInTheDocument();
    expect(screen.getByText("Class not in appetite")).toBeInTheDocument();
    expect(screen.queryByText("Annual premium")).not.toBeInTheDocument();
  });
});
