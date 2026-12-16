import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Referrals from "../components/Referrals.jsx";
import { listReferrals, resolveReferral } from "../api.js";

vi.mock("../api.js", () => ({ listReferrals: vi.fn(), resolveReferral: vi.fn() }));

const referral = {
  id: "abc123",
  business_name: "Tier D Diner",
  broker_id: "BRK-A",
  business_class: "restaurant",
  state: "TX",
  rule_version: "2026.12.1",
  reasons: ["Composite factor 2.5875 is above the C-tier ceiling; underwriter review required"],
  factors: [],
  base_premium: 4500,
  composite: 2.5875,
  resolution: null,
};
const REASON = "Strong loss controls on site";

async function openReferral() {
  render(<Referrals />);
  fireEvent.click(await screen.findByText("Tier D Diner"));
}

describe("Referrals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listReferrals.mockResolvedValue([referral]);
  });

  it("renders the open queue with the referral reason", async () => {
    render(<Referrals />);
    expect(await screen.findByText("Tier D Diner")).toBeInTheDocument();
    expect(screen.getByText(/above the C-tier ceiling/)).toBeInTheDocument();
    expect(listReferrals).toHaveBeenCalledWith("open");
  });

  it("approves with a premium and reloads the queue", async () => {
    resolveReferral.mockResolvedValue({ decision: "quote", premium: 9000 });
    await openReferral();
    fireEvent.change(screen.getByLabelText(/Premium/), { target: { value: "9000" } });
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: REASON } });
    fireEvent.click(screen.getByRole("button", { name: "Approve referral" }));

    await waitFor(() =>
      expect(resolveReferral).toHaveBeenCalledWith("abc123", { decision: "quote", premium: 9000, reason: REASON })
    );
    await waitFor(() => expect(listReferrals).toHaveBeenCalledTimes(2));
  });

  it("declines without sending a premium", async () => {
    resolveReferral.mockResolvedValue({ decision: "decline", premium: null });
    await openReferral();
    fireEvent.change(screen.getByLabelText(/Decision/), { target: { value: "decline" } });
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: REASON } });
    fireEvent.click(screen.getByRole("button", { name: "Decline referral" }));

    await waitFor(() => expect(resolveReferral).toHaveBeenCalledTimes(1));
    expect(resolveReferral.mock.calls[0][1]).toEqual({ decision: "decline", reason: REASON });
  });

  it("shows the server's message when resolving is refused", async () => {
    resolveReferral.mockRejectedValue(new Error("The adjuster role cannot referrals:resolve"));
    await openReferral();
    fireEvent.change(screen.getByLabelText(/Premium/), { target: { value: "9000" } });
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: REASON } });
    fireEvent.click(screen.getByRole("button", { name: "Approve referral" }));

    expect(await screen.findByText("The adjuster role cannot referrals:resolve")).toBeInTheDocument();
    expect(listReferrals).toHaveBeenCalledTimes(1);
  });

  it("shows load errors and clears stale rows", async () => {
    listReferrals.mockRejectedValue(new Error("Missing or invalid credentials"));
    render(<Referrals />);
    expect(await screen.findByText("Missing or invalid credentials")).toBeInTheDocument();
    expect(screen.queryByText("Tier D Diner")).not.toBeInTheDocument();
  });
});
