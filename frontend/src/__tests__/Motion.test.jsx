import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Referrals from "../components/Referrals.jsx";
import { listReferrals, resolveReferral } from "../api.js";
import { fadeOutRow, useTweenedNumber } from "../lib/motion.js";

vi.mock("../api.js", () => ({ listReferrals: vi.fn(), resolveReferral: vi.fn() }));

const reduced = (on) => {
  window.matchMedia = vi.fn().mockImplementation((q) => ({ matches: on && q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
};

afterEach(() => {
  delete window.matchMedia;
});

describe("useTweenedNumber", () => {
  it("jumps straight to the new value when reduced motion is set", () => {
    reduced(true);
    const { result, rerender } = renderHook(({ v }) => useTweenedNumber(v), { initialProps: { v: 100 } });
    expect(result.current).toBe(100);
    rerender({ v: 250 });
    expect(result.current).toBe(250);
  });

  it("counts toward the new value when motion is allowed and ends exactly on it", async () => {
    reduced(false);
    const { result, rerender } = renderHook(({ v }) => useTweenedNumber(v, { duration: 60 }), { initialProps: { v: 0 } });
    rerender({ v: 100 });
    await waitFor(() => expect(result.current).toBe(100));
  });
});

describe("queue removal", () => {
  const ref = (id, name) => ({ id, business_name: name, broker_id: "BRK-A", business_class: "restaurant", state: "TX", rule_version: "2026.12.1", reasons: ["x"], factors: [], base_premium: 1, composite: 1, resolution: null });
  beforeEach(() => {
    vi.clearAllMocks();
    listReferrals.mockResolvedValueOnce([ref("r1", "First Diner"), ref("r2", "Second Diner")]).mockResolvedValue([ref("r2", "Second Diner")]);
  });

  it("commits at once without the Web Animations API", () => {
    const commit = vi.fn();
    fadeOutRow(document.createElement("tr"), commit);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("fades first and commits once when animation is available", async () => {
    reduced(false);
    const commit = vi.fn();
    const row = document.createElement("tr");
    row.animate = vi.fn(() => ({ finished: Promise.resolve() }));
    fadeOutRow(row, commit);
    expect(row.animate).toHaveBeenCalled();
    await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
  });

  it("drops an approved referral from the list when animations are unavailable (jsdom)", async () => {
    resolveReferral.mockResolvedValue({ decision: "decline", premium: null });
    render(<Referrals />);
    fireEvent.click(await screen.findByText("First Diner"));
    fireEvent.change(screen.getByLabelText("Decision"), { target: { value: "decline" } });
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: "Outside our appetite today" } });
    fireEvent.click(screen.getByRole("button", { name: "Decline referral" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "First Diner" })).toBeNull());
    expect(screen.getByRole("button", { name: "Second Diner" })).toBeInTheDocument();
  });
});
