import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BindPanel from "../components/BindPanel.jsx";
import { RoleContext } from "../lib/ui.jsx";
import { bindSubmission } from "../api.js";

vi.mock("../api.js", () => ({ bindSubmission: vi.fn() }));

describe("BindPanel", () => {
  beforeEach(() => vi.clearAllMocks());

  it("binds with the chosen effective date and shows the policy number", async () => {
    bindSubmission.mockResolvedValue({ id: 7, policy_number: "PD-2026-000007", effective_date: "2027-01-15" });
    render(<BindPanel submissionId="abc" />);
    fireEvent.change(screen.getByLabelText("Effective date"), { target: { value: "2027-01-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Bind policy" }));

    await waitFor(() => expect(bindSubmission).toHaveBeenCalledWith("abc", "2027-01-15"));
    const link = await screen.findByRole("link", { name: "PD-2026-000007" });
    expect(link).toHaveAttribute("href", "#/policies/7");
  });

  it("shows the server's reason when binding is refused", async () => {
    bindSubmission.mockRejectedValue(new Error("This submission is already bound"));
    render(<BindPanel submissionId="abc" />);
    fireEvent.click(screen.getByRole("button", { name: "Bind policy" }));
    expect(await screen.findByText("This submission is already bound")).toBeInTheDocument();
  });

  it("does not offer binding to a role that cannot bind", () => {
    render(<RoleContext.Provider value="auditor"><BindPanel submissionId="abc" /></RoleContext.Provider>);
    expect(screen.queryByRole("button", { name: "Bind policy" })).not.toBeInTheDocument();
    expect(screen.getByText(/needs the underwriter role/)).toBeInTheDocument();
  });
});
