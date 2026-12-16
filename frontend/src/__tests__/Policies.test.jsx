import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Policies from "../components/Policies.jsx";
import { RulesContext } from "../lib/ui.jsx";
import { getAuditTrail, getPolicy, listPolicies } from "../api.js";

vi.mock("../api.js", () => ({ listPolicies: vi.fn(), getPolicy: vi.fn(), getAuditTrail: vi.fn() }));

const policy = {
  id: 7,
  policy_number: "PD-2026-000007",
  submission_id: "abc",
  business_name: "Harbor Diner",
  business_class: "restaurant",
  state: "NJ",
  broker_id: "BRK-001",
  premium: 15022.8,
  premium_source: "rated",
  tier: "B",
  effective_date: "2027-01-15",
  expiration_date: "2028-01-15",
  status: "in_force",
  rule_version: "2026.12.1",
  bound_by: "underwriter",
  created_at: "2026-12-16T10:00:00Z",
};

describe("Policies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listPolicies.mockResolvedValue([policy]);
  });

  it("lists policies with status chips and refetches when the status filter changes", async () => {
    render(<RulesContext.Provider value={null}><Policies /></RulesContext.Provider>);
    expect(await screen.findByText("PD-2026-000007")).toBeInTheDocument();
    expect(screen.getByText("Harbor Diner")).toBeInTheDocument();
    expect(screen.getByText("$15,022.80")).toBeInTheDocument();
    expect(screen.getByText("In force", { selector: ".pill" })).toHaveClass("good");

    listPolicies.mockResolvedValue([]);
    fireEvent.change(screen.getByLabelText("Filter by status"), { target: { value: "expired" } });
    await waitFor(() => expect(listPolicies).toHaveBeenLastCalledWith({ q: "", status: "expired" }));
    expect(await screen.findByText("No policies match these filters")).toBeInTheDocument();
  });

  it("searches after a pause, not on every keystroke", async () => {
    render(<Policies />);
    await screen.findByText("PD-2026-000007");
    fireEvent.change(screen.getByLabelText("Search policies"), { target: { value: "Harbor" } });
    await waitFor(() => expect(listPolicies).toHaveBeenLastCalledWith({ q: "Harbor", status: "" }));
  });

  it("shows the declarations page for the selected policy", async () => {
    getPolicy.mockResolvedValue({ ...policy, submission: { id: "abc", decision: "quote", base_premium: 1000, premium: 15022.8, factors: [], reasons: [] } });
    getAuditTrail.mockResolvedValue([]);
    render(<Policies selectedId="7" />);
    expect(await screen.findByText("Declarations")).toBeInTheDocument();
    expect(screen.getByText("Rated by the engine")).toBeInTheDocument();
    expect(screen.getByText("Jan 15, 2027 to Jan 15, 2028", { selector: "dd" })).toBeInTheDocument();
  });

  it("tells the user what to do when the list fails", async () => {
    listPolicies.mockRejectedValue(new Error("Missing or invalid credentials"));
    render(<Policies />);
    expect(await screen.findByText("Missing or invalid credentials")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
