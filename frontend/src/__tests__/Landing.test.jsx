import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

  it("has one h1 and the hero mock shows the engine's rating", async () => {
    render(<Landing />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Program insurance, priced in the open." })).toBeInTheDocument();
    // jsdom has no matchMedia, so the mock renders its still, bound state.
    // 10,800.00 x 1.1798 = 12,741.84 (see backend/tests/test_landing_example.py)
    const mock = screen.getByRole("figure", { name: "Example submission" });
    expect(within(mock).getByText("$12,741.84")).toBeInTheDocument();
    expect(within(mock).getByText("Indicated premium, tier B")).toBeInTheDocument();
    expect(screen.getByText(/Stored with rule/)).toHaveTextContent("Stored with rule 2026.12.1");
    expect(screen.getByText(/A real rating from the engine/)).toHaveTextContent("on a $10,800.00 base");
    await screen.findByText("Live from rule version 2026.12.1");
  });

  it("swaps the hero copy with the audience toggle", () => {
    render(<Landing />);
    const broker = screen.getByRole("button", { name: "I'm a broker" });
    const carrier = screen.getByRole("button", { name: "I'm a carrier" });
    expect(broker).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(carrier);
    expect(carrier).toHaveAttribute("aria-pressed", "true");
    expect(broker).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(/Audit the book you back/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /See the engine/ })).toHaveAttribute("href", "#tech");
  });

  it("searches the live appetite from the rules endpoint", async () => {
    render(<Landing />);
    expect(await screen.findByText("Live from rule version 2026.12.1")).toBeInTheDocument();
    expect(screen.getByText("Fitness studio in PA")).toBeInTheDocument();
    expect(screen.getByText("Limits offered: $500,000, $1,000,000, $2,000,000")).toBeInTheDocument();
    const search = screen.getByLabelText("Search the appetite");
    fireEvent.change(search, { target: { value: "fitness new york" } });
    const results = screen.getAllByRole("listitem").filter((li) => li.textContent.includes("In appetite"));
    expect(results).toHaveLength(1);
    expect(results[0]).toHaveTextContent("Fitness studio in New York");
    fireEvent.change(search, { target: { value: "losses" } });
    expect(screen.getByText("Any class with 3 or more losses in 5 years")).toBeInTheDocument();
    expect(screen.getByText("Refer to UW")).toBeInTheDocument();
    fireEvent.change(search, { target: { value: "Florida" } });
    expect(screen.getByText(/No match for “Florida”/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Restaurant" }));
    expect(search).toHaveValue("Restaurant");
  });

  it("shows a quiet note when the API is unreachable", async () => {
    getRules.mockRejectedValue(new Error("Failed to fetch"));
    render(<Landing />);
    expect(await screen.findByText("Start the API to see the live appetite.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("runs the engine demos from real ratings, with arrow-key tabs", () => {
    render(<Landing />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    const pipeline = screen.getByRole("tabpanel");
    expect(within(pipeline).getByText("Harbor Street Diner")).toBeInTheDocument();
    expect(within(pipeline).getByText("Decline")).toBeInTheDocument();
    expect(within(pipeline).getByText("FL is outside the program footprint")).toBeInTheDocument();

    fireEvent.keyDown(tabs[0], { key: "ArrowDown" });
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(tabs[1]).toHaveFocus();
    // Default playground point: 2.5M revenue, 2M limit, no losses.
    // 2,500,000 x 0.0045 = 11,250.00; x composite 1.1798 = 13,272.75 (backend/tests/test_landing_samples.py)
    expect(screen.getByText("$13,272.75")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Losses in 5 years"), { target: { value: "3" } });
    expect(screen.getByText("Referred to an underwriter")).toBeInTheDocument();
    expect(screen.getByText("3 losses in 5 years meets the referral threshold of 3")).toBeInTheDocument();

    fireEvent.click(tabs[2]);
    expect(screen.getByRole("list", { name: "Premium by annual revenue at a $1,000,000 limit" }).children).toHaveLength(12);
  });

  it("opens and closes the phone menu", () => {
    render(<Landing />);
    const burger = screen.getByRole("button", { name: "Open menu" });
    expect(burger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(burger);
    expect(screen.getByRole("button", { name: "Close menu" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveAttribute("aria-expanded", "false");
  });

  it("sends a signed-out visitor from the landing page to sign-in", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: /priced in the open/ })).toBeInTheDocument();
    const [open] = screen.getAllByRole("link", { name: /Open the workstation/ });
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
    const links = screen.getAllByRole("link", { name: /Open desk/ });
    expect(links.length).toBeGreaterThan(0);
    links.forEach((l) => expect(l).toHaveAttribute("href", "#/desk"));
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
  });

  it("links only into the product, never to the source code", () => {
    const { unmount } = render(<Landing />);
    screen.getAllByRole("link").forEach((l) => expect(l.getAttribute("href")).toMatch(/^#/));
    expect(screen.getByRole("link", { name: "Rules sheet" })).toHaveAttribute("href", "#/signin");
    unmount();
    render(<Landing signedIn />);
    expect(screen.getByRole("link", { name: "Rules sheet" })).toHaveAttribute("href", "#/rules");
    expect(screen.getByRole("link", { name: "System status" })).toHaveAttribute("href", "#/system");
  });
});
