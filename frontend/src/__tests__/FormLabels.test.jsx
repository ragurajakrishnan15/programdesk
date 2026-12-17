import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BindPanel from "../components/BindPanel.jsx";
import Claims from "../components/Claims.jsx";
import Underwriting from "../components/Underwriting.jsx";
import { RulesContext } from "../lib/ui.jsx";

vi.mock("../api.js", () => ({
  bindSubmission: vi.fn(), createSubmission: vi.fn(), createClaim: vi.fn(), listClaims: vi.fn().mockResolvedValue([]),
}));

const rules = {
  version: "2026.12.1",
  classes: { restaurant: { label: "Restaurant", exposure_label: "Annual revenue ($)" } },
  limits: [1000000],
  states: ["NJ"],
};

describe("form labels", () => {
  it("names every New submission field", () => {
    render(<RulesContext.Provider value={rules}><Underwriting /></RulesContext.Provider>);
    for (const label of ["Business name", "Class", "State", "Annual revenue ($)", "Limit",
      "Losses, last 5 years", "Years in business", "Fire suppression system installed", "Monitored alarm"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it("names the claims triage fields", () => {
    render(<Claims />);
    for (const label of ["Loss type", "Date of loss", "Reported", "Reported amount ($)", "Submission ID (optional)", "Description"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it("names the bind date field", () => {
    render(<BindPanel submissionId="abc" />);
    expect(screen.getByLabelText("Effective date")).toHaveAttribute("type", "date");
  });
});
