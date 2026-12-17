import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";
import Landing from "../landing/Landing.jsx";
import { getRules } from "../api.js";

vi.mock("../api.js", async (orig) => ({
  ...(await orig()),
  getRules: vi.fn(),
}));

const RULES = {
  version: "2026.12.1",
  classes: { restaurant: { label: "Restaurant", exposure_label: "Annual revenue" }, fitness: { label: "Fitness studio", exposure_label: "Members" } },
  limits: [500000, 1000000, 2000000],
  states: ["NJ", "NY", "PA"],
};

describe("landing page", () => {
  beforeEach(() => {
    localStorage.clear();
    location.hash = "";
    getRules.mockReset();
    getRules.mockResolvedValue(RULES);
  });

  it("has one h1 and the hero worksheet ends on the engine premium", async () => {
    render(<Landing />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Program insurance, priced in the open." })).toBeInTheDocument();
    const sheet = screen.getByRole("list", { name: /Rating worksheet/ });
    // 10,800.00 x 1.1798 = 12,741.84 (see backend/tests/test_landing_example.py)
    expect(sheet).toHaveTextContent("$12,741.84");
    expect(sheet).toHaveTextContent("Tier B");
    expect(screen.getByText("A real rating from the engine, rule version 2026.12.1.")).toBeInTheDocument();
    await screen.findByText("Live from rule version 2026.12.1");
  });

  it("shows the live appetite from the rules endpoint", async () => {
    render(<Landing />);
    expect(await screen.findByText("Live from rule version 2026.12.1")).toBeInTheDocument();
    expect(screen.getByText("Fitness studio")).toBeInTheDocument();
    expect(screen.getByText("Exposure: Members")).toBeInTheDocument();
    expect(screen.getByText("PA")).toBeInTheDocument();
    expect(screen.getByText("$2,000,000")).toBeInTheDocument();
  });

  it("shows a quiet note when the API is unreachable", async () => {
    getRules.mockRejectedValue(new Error("Failed to fetch"));
    render(<Landing />);
    expect(await screen.findByText("Start the API to see the live appetite.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sends a signed-out visitor from the landing page to sign-in", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: /priced in the open/ })).toBeInTheDocument();
    const [open] = screen.getAllByRole("link", { name: "Open the workstation" });
    expect(open).toHaveAttribute("href", "#/signin");
    await act(async () => {
      fireEvent.click(open);
      location.hash = "#/signin"; // jsdom does not follow anchor clicks
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    await waitFor(() => expect(getRules).toHaveBeenCalled());
  });

  it("offers Open desk to a signed-in user", () => {
    render(<Landing signedIn />);
    expect(screen.getByRole("link", { name: "Open desk" })).toHaveAttribute("href", "#/desk");
  });
});
