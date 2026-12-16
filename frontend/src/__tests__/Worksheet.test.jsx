import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Worksheet from "../components/Worksheet.jsx";
import { RulesContext } from "../lib/ui.jsx";
import { referralLabel, subjectLabel } from "../lib/format.js";

const quote = (over) => ({ decision: "quote", rule_version: "2026.12.1", tier: "B", reasons: [], ...over });

describe("Worksheet", () => {
  // Hand-worked: base 10,800.00 (2,400,000 x 0.0045).
  //   x 1.35 -> 10,800 x 1.35 = 14,580.00
  //   x 1.12 -> 14,580 x 1.12 = 16,329.60
  //   x 0.92 -> composite = round(1.35 x 1.12 x 0.92, 4) = round(1.39104, 4) = 1.391,
  //             and the server rounds the composite first: 10,800 x 1.391 = 15,022.80
  // The last running total must equal the server premium, so no minimum-premium row appears.
  it("builds up running totals and ends on the server premium", () => {
    render(
      <Worksheet
        result={quote({
          base_premium: 10800,
          premium: 15022.8,
          reasons: ["Base premium $10,800.00: 2,400,000 annual revenue x rate 0.0045"],
          factors: [
            { name: "limit", multiplier: 1.35, reason: "$2,000,000 limit" },
            { name: "territory", multiplier: 1.12, reason: "NJ territory" },
            { name: "loss_history", multiplier: 0.92, reason: "0 losses in 5 years" },
          ],
        })}
      />
    );
    expect(screen.getByText("$2,400,000 revenue × 0.0045")).toBeInTheDocument();
    expect(screen.getByText("$14,580.00")).toBeInTheDocument();
    expect(screen.getByText("$16,329.60")).toBeInTheDocument();
    // Appears twice: the last running total and the final premium row.
    expect(screen.getAllByText("$15,022.80")).toHaveLength(2);
    expect(screen.queryByText("Minimum premium applies")).not.toBeInTheDocument();
  });

  // Hand-worked: base 1,000.00 x 1.0 x 1.2 = 1,200.00, which is below the 2,500 minimum,
  // so the server stores 2,500.00 and the sheet explains the gap.
  it("shows a minimum premium row when the server premium differs from the product", () => {
    render(
      <Worksheet
        result={quote({
          base_premium: 1000,
          premium: 2500,
          factors: [
            { name: "limit", multiplier: 1.0, reason: "$1,000,000 limit" },
            { name: "territory", multiplier: 1.2, reason: "NY territory" },
          ],
        })}
      />
    );
    expect(screen.getByText("Minimum premium applies")).toBeInTheDocument();
    expect(screen.getByText(/factor total of \$1,200.00/)).toBeInTheDocument();
    expect(screen.getByText("$2,500.00")).toBeInTheDocument();
  });

  // Hand-worked: 946 members x $38.00 = 35,948.00, rate derived as base / exposure = 38.
  it("names the exposure and rate in the base row from the submission's exposure", () => {
    const rules = { classes: { fitness_center: { exposure_label: "Members" }, power_generation: { exposure_label: "Capacity (MW)" } } };
    const { rerender } = render(
      <RulesContext.Provider value={rules}>
        <Worksheet result={quote({ business_class: "fitness_center", exposure: 946, base_premium: 35948, premium: 35948, factors: [{ name: "limit", multiplier: 1, reason: "$1,000,000 limit" }] })} />
      </RulesContext.Provider>
    );
    expect(screen.getByText("946 members × $38.00")).toBeInTheDocument();
    // 10 MW x $1,850.00 = 18,500.00
    rerender(
      <RulesContext.Provider value={rules}>
        <Worksheet result={quote({ business_class: "power_generation", exposure: 10, base_premium: 18500, premium: 18500, factors: [{ name: "limit", multiplier: 1, reason: "$1,000,000 limit" }] })} />
      </RulesContext.Provider>
    );
    expect(screen.getByText("10 MW × $1,850.00")).toBeInTheDocument();
  });

  it("labels referrals briefly and demo-key subjects in words", () => {
    expect(referralLabel(["Composite factor 2.1875 is above the C-tier ceiling; underwriter review required"])).toBe("Tier D (2.19)");
    expect(referralLabel(["4 losses in 5 years meets the referral threshold of 3"])).toBe("4 losses (limit 3)");
    expect(subjectLabel("api-key:underwriter")).toBe("Underwriter (demo key)");
    expect(subjectLabel("auth0|abc")).toBe("auth0|abc");
  });

  it("explains a referral without factors instead of drawing a build-up", () => {
    render(<Worksheet result={{ decision: "refer", rule_version: "2026.12.1", factors: [], reasons: ["3 losses in 5 years meets the referral threshold of 3"] }} />);
    expect(screen.getByText(/meets the referral threshold/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an underwriter-set premium with the reason and who decided when the engine had no factors", () => {
    render(
      <Worksheet
        result={{
          decision: "quote", rule_version: "2026.12.1", premium_source: "underwriter", premium: 8200, reasons: ["Referred: 3 losses in 5 years"],
          resolution: { decision: "quote", premium: 8200, reason: "Losses were one event, since repaired.", decided_by: "api-key:underwriter" },
        }}
      />
    );
    expect(screen.getByText("Premium set by an underwriter")).toBeInTheDocument();
    expect(screen.getByText("$8,200.00")).toBeInTheDocument();
    expect(screen.getByText("Losses were one event, since repaired.")).toBeInTheDocument();
    expect(screen.getByText("Decided by Underwriter (demo key)")).toBeInTheDocument();
  });
});
